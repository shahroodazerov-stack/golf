import test from 'node:test'
import assert from 'node:assert/strict'
import {Round} from '../src/game/round.js'
import {Replay,shots,lastFrame} from '../src/game/replay.js'

test('rewind, seek and playback agree at impact, camera cuts and result holds',()=>{
  const a=new Round(),b=new Round(),linear=new Replay(a),random=new Replay(b)
  linear.seek(0)
  for(const frame of [343,449,473,498,499,659,900,920,946,1273,1319,1320,1469,1680,1686,1817,1858,2140,2273,2408,2480,2520,2599,2600,3166,3167,3330,3622,3848,4100,4276,4738,4776,5050,5315,5541,5701,5930,6040,6084,6107,6427,6428,6639,6640,6801,7114,7320,7452,7767,7959,8005,lastFrame]){
    while(linear.frame<frame)linear.tick(Math.min(.023,(frame-linear.frame)/30))
    random.seek(frame)
    assert.equal(a.state,b.state,'frame '+frame)
    assert.equal(a.scout,b.scout)
    assert.equal(a.strokes,b.strokes)
    assert.ok(a.current.distanceTo(b.current)<1e-7,'frame '+frame)
    assert.deepEqual(a.scores,b.scores)
    random.seek(0)
  }
  assert.deepEqual(a.scores.slice(0,3),[4,6,3])
  assert.equal(a.history.length,shots.length)
  assert.equal(b.history.length,0)
  assert.ok(linear.paused)
})

test('every replay setup follows the previous ball to rest',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const next of shots.slice(1)){
    replay.seek(next.start-1)
    const hole=r.hole,phase=r.ball.phase,point=r.current.clone()
    replay.seek(next.start)
    assert.equal(r.state,'aim')
    if(hole!==r.hole){
      assert.equal(phase,'holed')
      assert.equal(r.hole,hole+1)
      assert.ok(r.course.tee.equals(r.origin))
    }else{
      assert.equal(phase,'rest')
      assert.ok(point.distanceTo(r.origin)<1e-8)
    }
  }
  replay.seek(2488)
  assert.equal(r.ball.phase,'holed')
  replay.seek(1319)
  assert.equal(r.state,'swing')
  assert.equal(r.history.length,1)
  assert.equal(r.scores.length,0)
})

test('the approach cuts at 1469 and the two short shots keep the golfer in view',async()=>{
  const {PerspectiveCamera}=await import('three')
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const r=new Round(),replay=new Replay(r)
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [frame,visible] of [[465,true],[659,false],[1468,true],[1469,false],
    [1515,false],[1590,false],[1935,true],[2445,true]]){
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),visible,'frame '+frame)
    if(frame===1590 || frame===1515){
      const p=toScreen(r.current,camera)
      const [x,y]=frame===1515?[320.4,213.8]:[294.4,294.8]
      assert.ok(Math.hypot(p.x*6.4-x,p.y*3.6-y)<3)
    }
  }
})

test('opening dolly keeps the ball in place and frames the caddie and tee sign',async()=>{
  const {Vector3,PerspectiveCamera}=await import('three')
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const {walkIn}=await import('../src/render/opening.js')
  const {teeSign}=await import('../src/render/gallery.js')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [frame,x,y] of [[15,561,188],[65,570,185],[150,606,168],[240,658,150]]){
    replay.seek(frame)
    cameraPose(camera,r)
    const ball=toScreen(r.current,camera)
    const top=teeSign(r.course)
    const sign=toScreen(new Vector3(top.x,top.y+top.height/2,top.z),camera)
    assert.ok(Math.abs(ball.x*6.4-315)<3 && Math.abs(ball.y*3.6-295)<1)
    assert.ok(Math.hypot(sign.x*6.4-x,sign.y*3.6-y)<14)
    assert.ok(walkIn(r,frame,true).origin.x>0)
    assert.ok(walkIn(r,frame,false).origin.x<0)
  }
  assert.ok(walkIn(r,176).origin.distanceTo(walkIn(r,177).origin)<.001)
})

test('second hole runs through the measured 317-yard drive, 6 iron and four putts',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const [i,[distance,travel,lie]] of [
    [508,317,'Fairway'],[191,194,'Green'],[11,30,'Green'],
    [22,15,'Green'],[7,5,'Green'],[2,2,'Green']
  ].entries()){
    replay.seek((shots[5+i]?.start??lastFrame)-1)
    assert.equal(r.hole,2)
    assert.equal(Math.round(r.target),distance)
    assert.equal(Math.round(r.ball.distance/(r.putt?.3048:.9144)),travel)
    assert.equal(r.ball.lie,lie)
  }
  assert.equal(r.ball.phase,'holed')
  assert.equal(r.resultName,'Bogey')
  assert.equal(r.score,1)
})

test('downhill reverse angle follows the putt past the cup into the overhead view',async()=>{
  const {PerspectiveCamera}=await import('three')
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [f,x,y] of [[4776,320,238],[4815,316,254],[4920,319,306],[5130,324,311]]){
    replay.seek(f)
    cameraPose(camera,r)
    const screen=toScreen(r.current,camera)
    assert.ok(Math.hypot(screen.x*6.4-x,screen.y*3.6-y)<1,'ball at frame '+f)
    const cup=toScreen(r.course.pin,camera)
    if(f===4815)assert.ok(Math.hypot(cup.x*6.4-363,cup.y*3.6-240)<6)
    assert.ok(camera.position.y>r.course.height(camera.position.x,camera.position.z)+.5)
  }
})

test('the 6 iron cuts behind the cup and pans across the flag',async()=>{
  const {PerspectiveCamera}=await import('three')
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  replay.seek(4009)
  assert.equal(cameraPose(camera,r),true)
  replay.seek(4010)
  assert.equal(cameraPose(camera,r),false)
  for(const [f,x,y] of [[4065,490,268],[4095,417,257],[4140,331,246],[4200,245,237]]){
    replay.seek(f)
    cameraPose(camera,r)
    const cup=toScreen(r.course.pin,camera)
    assert.ok(Math.hypot(cup.x*6.4-x,cup.y*3.6-y)<14,'pin at frame '+f)
  }
  const ball=toScreen(r.current,camera)
  assert.ok(Math.hypot(ball.x*6.4-323,ball.y*3.6-286)<12)
})

test('third-hole carry, roll and birdie match the footage at half-second intervals',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const [frame,samples,limit] of [
    [6645,[13,41,65,87,106,124,140,156,170,184,197,210,222,235,
      246,250,253,257,260,263,266,268,271,272,274,275,275,276,276,276,276],1.5],
    [7335,[15,28,39,49,59,67,76,85,94,103,113,120,121,123,123,123,123,123],.8],
    [7965,[1,3,4],.7]
  ]){
    for(const [j,distance] of samples.entries()){
      replay.seek(frame+j*15)
      const actual=r.ball.distance/(r.putt?.3048:.9144)
      assert.ok(Math.abs(actual-distance)<limit,'frame '+replay.frame+' measured '+distance+', simulated '+actual)
    }
  }
  replay.seek(8005)
  assert.equal(r.ball.phase,'holed')
  assert.equal(r.resultName,'Birdie')
  assert.equal(r.score,0)
})

test('fourth-hole physics reproduce the coastal pitch and two putts',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const [first,samples,tolerance] of [
    [8835,[17,54,86,113,138,159,178,195,211,226,240,252,264,275,281,285,289,292,295,298,300,302,303,304,305,305,305],1.9],
    [9465,[4,10,16,21,25,27,29,30,31,32,33,34,34,34,34,34,34],1.1],
    [9990,[0,4,7,9,11,13,14,14,14,14],.75],
    [10335,[1,4,6],.5]
  ]){
    for(const [j,d] of samples.entries()){
      replay.seek(first+j*15)
      const dist=r.ball.distance/(r.putt?.3048:.9144)
      assert.ok(Math.abs(dist-d)<tolerance,'frame '+replay.frame+' distance '+dist+' vs '+d)
    }
  }
  replay.seek(10375)
  assert.deepEqual(r.scores,[4,6,3,4])
  assert.equal(r.resultName,'Par')
  assert.equal(r.score,0)
})

test('the fourth lag stops left, the ninth runs past on the right and the fourteenth stops right',()=>{
  const r=new Round(),replay=new Replay(r)
  // Measure stopped balls across the line of play. On the long downhill
  // ninth, measure across the direction of motion as it passes the cup.
  for(const [frame,miss] of [[10094,-.131],[19841,.067],[31560.125,.109]]){
    replay.seek(frame)
    const {x,z}=r.current.clone().sub(r.course.pin)
    const v=frame===19841 ? r.ball.velocity : r.course.pin.clone().sub(r.origin)
    const right=(z*v.x-x*v.z)/Math.hypot(v.x,v.z)
    assert.ok(Math.abs(right-miss)<.015,'line at '+frame)
    assert.equal(r.ball.phase,frame===19841?'roll':'rest')
  }
  for(const frame of [10374,20606,31740.125]){
    replay.seek(frame-.125)
    assert.equal(r.ball.phase,'sink')
    replay.seek(frame)
    assert.equal(r.ball.phase,'holed')
  }
})

test('fourth green orbit and pitch use the flag as a fixed reference',async()=>{
  const {PerspectiveCamera}=await import('three')
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [frame,x,y,u,v] of [[8040,247,182],[8220,267,207],[9510,334,159,320,282],[9525,335,114,315,201],[9600,368,171,318,222],[9690,385,189,320,235]]){
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),false)
    const pin=toScreen(r.course.pin,camera)
    assert.ok(Math.hypot(pin.x*6.4-x,pin.y*3.6-y)<3)
    if(u){
      const b=toScreen(r.current,camera)
      assert.ok(Math.hypot(b.x*6.4-u,b.y*3.6-v)<3,'ball at '+frame)
    }
  }
})

test('the fifth-hole 6 iron and birdie putt follow the half-second distance readings',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const [first,samples,tolerance] of [
    [10890,[7,31,51,69,85,99,112,124,135,145,156,166,176,186,
      194,196,198,199,200,201,202,203,203,203,204,204,204,204,204],.85],
    [11475,[2,4,6,7,8],.45]
  ]){
    for(const [j,d] of samples.entries()){
      replay.seek(first+j*15)
      const dist=r.ball.distance/(r.putt?.3048:.9144)
      assert.ok(Math.abs(dist-d)<tolerance,'frame '+replay.frame+' distance '+dist+' vs '+d)
    }
  }
  assert.equal(r.ball.phase,'holed')
  assert.equal(r.score,-1)
  assert.deepEqual(r.scores,[4,6,3,4,2])
})

test('the descending camera follows the fifth green from scout to rollout',async()=>{
  const {PerspectiveCamera}=await import('three')
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [frame,x,y,u,v] of [[10830,332,185],[11055,341,174,329,211],[11085,316,127,322,201],
    [11130,294,149,329,212],[11190,231,229,333,257],[11295,113,299,320,278]]){
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),false)
    const pin=toScreen(r.course.pin,camera)
    assert.ok(Math.hypot(pin.x*6.4-x,pin.y*3.6-y)<2)
    if(u){
      const b=toScreen(r.current,camera)
      assert.ok(Math.hypot(b.x*6.4-u,b.y*3.6-v)<4,'ball at '+frame)
    }
  }
})

test('sixth hole leaves the drive on the bank and holes the third from light rough',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const [first,samples,tolerance,lie,contact] of [
    [12090,[24,59,89,116,141,162,182,201,218,234,249,263,277,290,300,304,308,312,
      316,320,323,326,329,331,333,335,336,336,337,337,337,337],1.65,'Tee Box',12295],
    [12795,[13,37,58,77,93,108,122,135,147,159,170,181,186,189,191,193,194,195,195,196,196],1.1,'Fairway',12964],
    [13275,[.667,2,3,4,5,6,6],.86,'Light Rough',13287]
  ]){
    for(const [j,d] of samples.entries()){
      replay.seek(first+j*15)
      assert.equal(r.lie,lie)
      const dist=r.ball.distance/.9144
      assert.ok(Math.abs(dist-d)<tolerance,'frame '+replay.frame+' distance '+dist+' vs '+d)
    }
    assert.ok(Math.abs(replay.shot.contact+r.ball.firstBounce*30-contact)<1.1)
  }
  assert.equal(r.resultName,'Eagle')
  assert.equal(r.ball.phase,'holed')
  assert.equal(r.score,-3)
  assert.deepEqual(r.scores,[4,6,3,4,2,3])
})

test('sixth-hole landing cameras cut on the drive and the uphill 5 iron',async()=>{
  const {PerspectiveCamera}=await import('three')
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const frame of [12240,12929]){
    replay.seek(frame-1)
    assert.equal(cameraPose(camera,r),true)
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),false)
  }
  for(const [frame,x,y] of [[12300,344,225],[12330,372,206],[12360,338,251],
    [12960,414,287],[12990,338,229],[13095,189,227]]){
    replay.seek(frame)
    cameraPose(camera,r)
    const p=toScreen(frame<12929?r.current:r.course.pin,camera)
    assert.ok(Math.hypot(p.x*6.4-x,p.y*3.6-y)<2)
  }
})

test('the eagle highlight uses a separate ball without replaying a scoring event',()=>{
  const r=new Round(),replay=new Replay(r)
  replay.seek(13361)
  const score=r.scores.slice(),history=r.history.slice(),result=r.ball.position.clone()
  r.events.length=0
  for(const frame of [13399,13533,13609,13660,13661,13694,13750,13782,13910]){
    replay.seek(frame)
    assert.deepEqual(r.scores,score)
    assert.deepEqual(r.history,history)
    assert.ok(r.current.equals(result))
    assert.equal(r.events.length,0)
    if(frame>=13608&&frame<13751){
      const view=replay.view
      assert.notEqual(view,r)
      assert.equal(view.course,r.course)
      assert.notEqual(view.history,r.history)
      if(frame===13660)assert.equal(view.state,'swing')
      if(frame===13661)assert.equal(view.ball.phase,'flight')
      if(frame===13750)assert.equal(view.ball.phase,'holed')
    }else assert.equal(replay.view,r)
  }
  for(const frame of [13683,13734,13669]){
    replay.seek(frame)
    const view=replay.view,original=replay.shot.contact+replay.highlight.offset
    replay.seek(original)
    assert.ok(view.current.distanceTo(r.current)<1e-7)
  }
})

test('the eagle zoom and both views of the walk track the reference framing',async()=>{
  const {PerspectiveCamera}=await import('three')
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const {eagleWalk}=await import('../src/render/highlight.js')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [frame,x,y] of [[13620,429,270],[13695,333,245],[13740,298,234]]){
    replay.seek(frame)
    const echo=replay.view
    assert.ok(cameraPose(camera,echo))
    const ball=toScreen(echo.current,camera)
    assert.ok(Math.hypot(ball.x*6.4-x,ball.y*3.6-y)<6)
  }
  for(const frame of [13380,13410,13440,13785,13830]){
    replay.seek(frame)
    assert.ok(cameraPose(camera,r))
    const actor=eagleWalk(r,replay.highlight.age)
    const {x,y}=toScreen(actor.origin,camera)
    assert.ok(Math.abs(x*6.4-350)<19)
    assert.ok(y*3.6>300 && y*3.6<345)
    assert.equal(actor.origin.y,r.course.height(actor.origin.x,actor.origin.z))
  }
})

test('seventh wedge checks on the front, first putt breaks left and second saves par',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const [first,samples,unit] of [
    [14595,[10,21,31,39,47,55,63,70,78,86,95,101,102,103,103,103],.9144],
    [15030,[3,7,10,13,16,18,20,22,24,25,26,27,27,27],.3048],
    [15390,[1,3,3],.3048]
  ]){
    for(const [j,d] of samples.entries()){
      replay.seek(first+j*15)
      const distance=r.ball.distance/unit
      assert.ok(Math.abs(distance-d)<1,'frame '+replay.frame+' distance '+distance+' vs '+d)
    }
    if(first===14595)assert.ok(Math.abs(replay.shot.contact+r.ball.firstBounce*30-14757)<.5)
  }
  for(const [frame,feet] of [[14865,28],[15255,4]]){
    replay.seek(frame)
    assert.equal(r.lie,'Green')
    assert.ok(Math.abs(r.target-feet)<.05)
  }
  replay.seek(15434)
  assert.equal(r.ball.phase,'holed')
  assert.equal(r.resultName,'Par')
  assert.equal(r.score,-3)
  assert.deepEqual(r.scores,[4,6,3,4,2,3,3])
})

test('seventh reverse angle holds both the pin and the wedge landing',async()=>{
  const {PerspectiveCamera}=await import('three')
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [frame,x,y,bx,by] of [[14757,526,312,326,231],[14760,517,290,323,203],[14835,499,281,320,210]]){
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),false)
    const pin=toScreen(r.course.pin,camera),ball=toScreen(r.current,camera)
    assert.ok(Math.hypot(pin.x*6.4-x,pin.y*3.6-y)<2)
    assert.ok(Math.hypot(ball.x*6.4-bx,ball.y*3.6-by)<6)
  }
})

test('the eighth crosses the ravine and ends with a six-inch tap-in',()=>{
  const r=new Round(),replay=new Replay(r)
  const distances=[
    [16245,[9,41,69,93,114,133,149,165,178,191,203,214,222,226,229,233,236,238,241,243,244,245,246,246,246,246],1.64,413],
    [16890,[21,41,58,73,86,97,107,116,125,133,141,149,157,165,173,176,177,177,177,178,178,178],.71,179],
    [17595,[1,3,5,6,6,7,7,7],.71,7]
  ]
  for(const [first,samples,tolerance,target] of distances){
    for(const [j,reading] of samples.entries()){
      replay.seek(first+j*15)
      assert.equal(Math.round(r.target),target)
      const distance=r.ball.distance/(r.putt?.3048:.9144)
      assert.ok(Math.abs(distance-reading)<tolerance,'frame '+replay.frame+' distance '+distance)
    }
  }
  replay.seek(17730)
  assert.ok(r.tapIn)
  assert.ok(Math.abs(r.target*12-6)<.01)
  replay.seek(17751)
  assert.equal(r.ball.phase,'holed')
  assert.equal(r.resultName,'Par')
  assert.equal(r.history.length,29)
  assert.equal(r.score,-3)
})

test('both skeletons make hand contact at the eighth without changing the shot',async()=>{
  const {handoff}=await import('../src/render/opening.js')
  const {Vector3}=await import('three')
  const r=new Round(),replay=new Replay(r)
  const axis=new Vector3(0,1,0)
  for(const frame of [17279,17281,17285]){
    replay.seek(frame)
    const positions=[false,true].map(caddie=>{
      const pose=handoff(r,frame,caddie)
      const hand=new Vector3()
      pose.palm(-1,hand)
      return hand.multiply(pose.scale).applyAxisAngle(axis,pose.yaw).add(pose.origin)
    })
    assert.ok(positions[0].distanceTo(positions[1])<.025)
    assert.equal(r.history.length,27)
    assert.equal(r.ball.phase,'rest')
  }
})

test('ninth drive finishes in the rough, wedge reverses and three putts close the front nine',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const [start,readings,tolerance] of [
    [18300,[42,76,105,130,153,173,191,208,223,238,251,264,276,287,293,298,302,306,310,314,318,322,325,328,331,334,337,340,342,344,346,348,349,349,349],.72],
    [19080,[16,34,49,63,75,87,97,108,117,127,136,138,140,142,143,144,144,145,145,145,145,145,145,145,144,144,144,144,144,144,144,144,144,144,144],1],
    [19770,[.67,3,5,8,10,12,13,15,17,18,19,21,22,23,23,24,25,26,26,27,27,27,27,28,28,28],1.19],
    [20400,[3,6,9,11,13,14,15,16,16,16],1.57]
  ]){
    for(const [i,value] of readings.entries()){
      replay.seek(start+15*i)
      const d=r.ball.distance/(r.putt?.3048:.9144)
      assert.ok(Math.abs(d-value)<tolerance,'frame '+replay.frame+' distance '+d)
    }
  }
  replay.seek(18840)
  assert.equal(r.lie,'Rough')
  assert.equal(r.club.name,'PW')
  assert.equal(Math.round(r.target),140)
  replay.seek(19365)
  const high=r.ball.distance
  replay.seek(19590)
  assert.ok(r.ball.distance<high-.32)
  for(const [frame,feet] of [[19650,11],[20205,17],[20565,1]]){
    replay.seek(frame)
    assert.equal(Math.round(r.target),feet)
  }
  replay.seek(20820)
  assert.deepEqual(r.scores,[4,6,3,4,2,3,3,4,5])
  assert.equal(r.history.length,34)
  assert.equal(r.score,-2)
})

test('the ninth chase, downhill push and gallery salute are seekable',async()=>{
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const {PerspectiveCamera,Vector3}=await import('three')
  const {turnPose}=await import('../src/render/turn.js')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  // The ball crosses to the left of the pin at 19275. At 19590 the
  // staff masks most of it, with a sliver and its shadow still visible.
  for(const [frame,x,y] of [[18465,324,195],[18555,354,187],[18690,438,238],[19275,325,233],[19395,320,281],[19515,320,282],[19590,320,279]]){
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),false)
    const point=toScreen(r.current,camera)
    assert.ok(Math.hypot(point.x*6.4-x,point.y*3.6-y)<2)
  }
  for(const frame of [20025,20070,20730,20645,20730]){
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),frame!==20070)
    if(frame<20635)continue
    const actor=turnPose(r,frame)
    const hand=new Vector3()
    actor.palm(-1,hand)
    assert.equal(actor.retrieved,frame===20730)
    assert.equal(hand.y>1.65,frame===20730)
    assert.equal(actor.origin.y,r.course.height(actor.origin.x,actor.origin.z))
  }
})

test('tenth drive stops in the fairway, 60 degree approach hops and leaves a birdie putt',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const [frame,readings,tolerance] of [
    [21375,[18,56,88,116,141,164,184,203,220,237,252,266,280,293,303,307,311,315,319,322,326,329,331,334,336,338,340,342,343,344,345,345,345,346,346,346,346],1.12],
    [22125,[4,16,26,35,43,51,59,67,75,83,89,90,91,91,91,91,91,91],.57],
    [22680,[.42,2,3,3],.35]
  ]){
    for(const [j,d] of readings.entries()){
      replay.seek(frame+j*15)
      const distance=r.ball.distance/(r.putt?.3048:.9144)
      assert.ok(Math.abs(distance-d)<tolerance,'frame '+replay.frame+' distance '+distance)
    }
  }
  replay.seek(21942)
  assert.equal(r.lie,'Fairway')
  assert.equal(Math.round(r.target),91)
  assert.equal(r.club.index,12)
  replay.seek(22290)
  assert.equal(r.ball.bounces,1)
  assert.ok(r.ball.position.y-r.course.pin.y>.53)
  replay.seek(22620)
  assert.equal(Math.round(r.target),3)
  replay.seek(22727)
  assert.equal(r.ball.phase,'holed')
  assert.equal(r.score,-3)
  assert.equal(r.history.length,37)
})

test('the tenth camera pans with the drive and the wedge then frames the post-shot reaction',async()=>{
  const {PerspectiveCamera,Vector3}=await import('three')
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const {fistPump}=await import('../src/render/turn.js')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [frame,x,y] of [[21780,301,253],[21885,319,256],[22245,324,198],[22290,322,182],[22335,320,277]]){
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),false)
    const p=toScreen(r.current,camera)
    assert.ok(Math.hypot(p.x*6.4-x,p.y*3.6-y)<6.5)
  }
  for(const frame of [22410,22485,22410]){
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),true)
    const pose=fistPump(r,frame-22374)
    const right=new Vector3(),left=new Vector3()
    pose.palm(-1,right)
    pose.palm(1,left)
    assert.equal(right.y>1.4,frame===22410)
    assert.ok(left.equals(pose.grip))
    assert.equal(r.history.length,36)
  }
})

test('eleventh plays uphill from the shaded fairway and leaves ten inches for par',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const [frame,readings,tolerance] of [
    [23220,[28,64,94,120,143,163,181,198,212,226,238,250,258,262,265,269,272,275,277,280,281,283,283,283,283,283],1.01],
    [23820,[7,20,32,41,49,55,62,67,73,79,84,91,97,100,101,101,101,101,101,101,101],.87],
    [24570,[3,5,7,9,10,11,12,12,12,12],.66]
  ]){
    for(const [i,value] of readings.entries()){
      replay.seek(frame+15*i)
      const d=r.ball.distance/(r.putt?.3048:.9144)
      assert.ok(Math.abs(d-value)<tolerance,'frame '+replay.frame+' distance '+d)
    }
  }
  replay.seek(23660)
  assert.equal(r.lie,'Fairway')
  assert.equal(r.club.name,'56° Wedge')
  assert.equal(Math.round(r.target),104)
  replay.seek(24480)
  assert.equal(Math.round(r.target),11)
  replay.seek(24750)
  assert.ok(r.tapIn)
  assert.equal(Math.round(r.target*12),10)
  replay.seek(24792)
  assert.equal(r.history.length,41)
  assert.equal(r.score,-3)
  assert.equal(r.resultName,'Par')
})

test('eleventh reverse views follow the ball and keep the cup in the overhead shot',async()=>{
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const {PerspectiveCamera}=await import('three')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [frame,x,y] of [[23400,318,201],[23535,326,252],[23595,320,255],
    [24000,305,249],[24015,319,186],[24030,316,220],[24135,320,225]]){
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),false)
    // At 23400 the bright mark is fixed to the touchdown point.
    // The ball itself is already above the slowly fading tracer.
    const ball=toScreen(frame===23400?r.ball.landing:r.current,camera)
    if(frame===23400)assert.ok(toScreen(r.current,camera).y<ball.y-3)
    assert.ok(Math.hypot(ball.x*6.4-x,ball.y*3.6-y)<6)
  }
  for(const [frame,x,y] of [[22755,254,246],[24165,274,261],[24420,255,260]]){
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),frame>=24143)
    const pin=toScreen(r.course.pin,camera)
    assert.ok(Math.hypot(pin.x*6.4-x,pin.y*3.6-y)<2)
  }
})

test('the twelfth plays two splashes from the same bunker and records one par',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const [frame,readings] of [
    [25380,[24,44,63,79,93,107,119,131,142,153,164,174,185,192,192,192]],
    [25770,[.31,1,1,1,1,1]],
    [25965,[.36,3,6,8,9,10,11,11,12]]
  ]){
    for(const [i,value] of readings.entries()){
      replay.seek(frame+15*i)
      const d=r.ball.distance/.9144
      assert.ok(Math.abs(d-value)<.67,'frame '+replay.frame+' distance '+d)
    }
  }
  for(const [frame,yards] of [[25755,13.16],[25950,11.98]]){
    replay.seek(frame)
    assert.equal(r.lie,'Bunker')
    assert.equal(r.type,'Splash')
    assert.ok(Math.abs(r.target-yards)<.01)
  }
  replay.seek(26092)
  assert.equal(r.ball.phase,'sink')
  replay.seek(26100)
  assert.equal(r.ball.phase,'holed')
  assert.equal(r.history.length,44)
  assert.equal(r.resultName,'Par')
  assert.equal(r.score,-3)
})

test('the twelfth replay uses the scoring trajectory under a zoom lens without adding a stroke',async()=>{
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const {PerspectiveCamera}=await import('three')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  const samples=[[26310,233,171],[26370,261,250],[26400,279,261],[26445,289,261],[26460,293,261],[26505,307,261]]
  const track=samples.map(([frame])=>{
    replay.seek(frame-367)
    return r.current.clone()
  })
  let fov=90
  for(const [i,[frame,x,y]] of samples.entries()){
    replay.seek(frame)
    assert.equal(replay.highlight.scene,'retake')
    assert.notEqual(replay.view,r)
    assert.ok(replay.view.current.distanceTo(track[i])<1e-7)
    cameraPose(camera,replay.view)
    const pin=toScreen(r.course.pin,camera)
    assert.ok(Math.hypot(pin.x*6.4-x,pin.y*3.6-y)<1.4)
    assert.ok(camera.fov<fov)
    fov=camera.fov
    assert.equal(r.history.length,44)
    assert.equal(r.scores[11],3)
  }
  replay.seek(26512)
  assert.equal(replay.highlight.scene,'wipe')
  assert.equal(replay.view,r)
})

test('the thirteenth threads the drive between bunkers and two putts save par',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const [frame,readings,tolerance] of [
    [27135,[33,68,98,125,149,170,190,207,224,239,254,267,280,293,298,302,306,309,312,315,318,320,322,323,324,324,325,325,325],2.35],
    [27780,[12,24,35,45,53,61,68,76,83,90,98,106,108,110,110,110,110],1.02],
    [28335,[3,5,7,8,10,10,11,11,11,11],.91],
    [28590,[1,2,2],.46]
  ]){
    for(const [i,value] of readings.entries()){
      replay.seek(frame+15*i)
      const d=r.ball.distance/(r.putt?.3048:.9144)
      assert.ok(Math.abs(d-value)<tolerance,'frame '+replay.frame+' distance '+d)
    }
  }
  for(const [frame,lie,range] of [[27585,'Fairway',115],[28260,'Green',13],[28545,'Green',2]]){
    replay.seek(frame)
    assert.equal(r.lie,lie)
    assert.equal(Math.round(r.target),range)
  }
  replay.seek(28622)
  assert.equal(r.ball.phase,'holed')
  assert.equal(r.resultName,'Par')
  assert.equal(r.history.length,48)
  assert.equal(r.score,-3)
})

test('thirteenth landing cameras track the roll and pick up the flag before the player reacts',async()=>{
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const {salute}=await import('../src/render/turn.js')
  const {PerspectiveCamera,Vector3}=await import('three')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [frame,x,y] of [[27330,319,197],[27390,273,205],[27465,251,238],[27525,298,271],
    [27915,320,232],[27945,320,209],[27960,319,182],[27975,316,240],[28020,319,278]]){
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),false)
    const ball=toScreen(r.current,camera)
    assert.ok(Math.hypot(ball.x*6.4-x,ball.y*3.6-y)<5)
  }
  for(const [frame,waving] of [[28755,true],[28797,false],[28830,true],[28875,false]]){
    replay.seek(frame)
    assert.ok(cameraPose(camera,r))
    const pose=salute(r,frame-28625),left=new Vector3(),right=new Vector3()
    pose.palm(1,left)
    pose.palm(-1,right)
    assert.equal(left.y>1.5,waving)
    assert.equal(pose.ballHand,'handL')
    assert.ok(pose.retrieved)
    assert.ok(right.equals(pose.grip))
  }
})

test('the fourteenth follows both wood shots, the uphill pitch and the two putts',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const [start,readings,tolerance] of [
    [29445,[39,68,94,116,136,154,170,185,199,212,224,236,247,257,261,264,268,271,274,277,280,282,284,285,286,287,287,287],1.31],
    [30060,[28,58,84,107,128,145,162,177,191,203,215,227,237,243,246,249,252,254,256,257,258,259,259],1.27],
    [30645,[2,8,14,19,23,25,26,27,27,28,28,28,28,28],.87],
    [31470,[2,5,7,9,11,12,12,12,12],.56],
    [31710,[2,3,4],.4]
  ]){
    for(const [i,distance] of readings.entries()){
      replay.seek(start+i*15)
      const actual=r.ball.distance/(r.putt?.3048:.9144)
      assert.ok(Math.abs(actual-distance)<tolerance,'frame '+replay.frame+' distance '+actual)
    }
  }
  for(const [frame,lie,range,type] of [
    [29385,'Tee Box',529,'Full'],[30030,'Fairway',291,'Full'],[30615,'Fairway',33,'Pitch'],
    [31335,'Green',16,'Putt'],[31650,'Green',4,'Putt']
  ]){
    replay.seek(frame)
    assert.equal(r.lie,lie)
    assert.equal(Math.round(r.target),range)
    assert.equal(r.type,type)
  }
  replay.seek(31742)
  assert.equal(r.ball.phase,'holed')
  assert.equal(r.score,-3)
  assert.equal(r.resultName,'Par')
  assert.equal(r.history.length,53)
})

test('fourteenth reverse angles follow each wood and zoom from the cup toward the player',async()=>{
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const {PerspectiveCamera}=await import('three')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [frame,x,y] of [
    [29595,320,173],[29640,318,201],[29760,316,230],[29835,319,254],
    // Follow the moving ball above the fading mark at the first bounce.
    [30210,320,176],[30252,316.67,194.1],[30360,319,245],[30405,320,255],
    [30690,321,277],[30705,324,225],[30765,329,230],[30840,324,249],[30975,320,279]
  ]){
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),false)
    const pos=toScreen(r.current,camera)
    assert.ok(Math.hypot(pos.x*6.4-x,pos.y*3.6-y)<5,'frame '+frame)
  }
  for(const [frame,x,y] of [[31035,319,288],[31290,335,295]]){
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),true)
    const pin=toScreen(r.course.pin,camera)
    assert.ok(Math.hypot(pin.x*6.4-x,pin.y*3.6-y)<3)
  }
})

test('terrain stays below the line of sight during all three landings on fourteen',async()=>{
  const {cameraPose}=await import('../src/render/director.js')
  const {PerspectiveCamera,Vector3}=await import('three')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  const sample=new Vector3()
  for(const [from,to] of [[29590,29890],[30204,30445],[30687,31018]]){
    for(let f=from;f<to;f++){
      replay.seek(f)
      cameraPose(camera,r)
      const steps=Math.ceil(camera.position.distanceTo(r.current)/.25)
      for(let j=0;j<=steps;j++){
        sample.lerpVectors(camera.position,r.current,j/steps)
        assert.ok(sample.y>r.course.height(sample.x,sample.z),'terrain obscures the ball at '+f)
      }
    }
  }
})

test('the fifteenth runs through the green and saves par from light rough',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const [start,readings,tolerance] of [
    [32250,[15,53,85,114,139,161,182,200,217,233,248,262,276,288,301,309,313,316,320,323,327,330,333,336,338,339,341,342,342,342],1.16],
    [32955,[2,11,20,27,35,42,49,54,56,58,59,60,61,62,62,62,62,63,63,63,63,63,62,62,62,63,63,63],.86],
    [33780,[1,2,3,4,5,5,6,6,7,7,7,8,8,8,8,8],.88],
    [34170,[2,3,4],.44]
  ]){
    for(const [i,distance] of readings.entries()){
      replay.seek(start+i*15)
      const actual=r.ball.distance/(r.putt?.3048:.9144)
      assert.ok(Math.abs(actual-distance)<tolerance,'frame '+replay.frame+' distance '+actual)
    }
  }
  for(const [frame,lie,range,type] of [
    [32220,'Tee Box',399,'Full'],[32910,'Fairway',56,'Pitch'],
    [33750,'Light Rough',7,'Chip'],[34095,'Green',4,'Putt']
  ]){
    replay.seek(frame)
    assert.equal(r.lie,lie)
    assert.equal(Math.round(r.target),range)
    assert.equal(r.type,type)
  }
  replay.seek(34215)
  assert.equal(r.ball.phase,'holed')
  assert.equal(r.score,-3)
  assert.equal(r.resultName,'Par')
  assert.equal(r.history.length,57)
})

test('the fifteenth tracks three landings, then holds the camera behind the putt',async()=>{
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const {PerspectiveCamera,Vector3}=await import('three')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  const sample=new Vector3()
  for(const [from,to] of [[32412,32724],[33030,33444],[33879,34053],[34158,34200]]){
    for(let f=from;f<to;f++){
      replay.seek(f)
      assert.equal(cameraPose(camera,r),f>=33879)
      const pos=toScreen(r.current,camera)
      assert.ok(pos.inFront&&pos.x>42&&pos.x<58&&pos.y>37&&pos.y<94,'framing at '+f)
      if(r.ball.phase==='sink')continue
      const steps=Math.ceil(camera.position.distanceTo(r.current)/.25)
      for(let j=0;j<=steps;j++){
        sample.lerpVectors(camera.position,r.current,j/steps)
        assert.ok(sample.y>r.course.height(sample.x,sample.z),'terrain obscures the ball at '+f)
      }
    }
  }
  for(const [frame,x,y] of [[33030,320,242],[33075,319,196],[33195,308,275],[33300,305,279]]){
    replay.seek(frame)
    cameraPose(camera,r)
    const pos=toScreen(r.current,camera)
    assert.ok(Math.hypot(pos.x*6.4-x,pos.y*3.6-y)<3,'frame '+frame)
  }
})

test('sixteen runs down into heavy rough, then takes a wedge, fringe chip and putt for par',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const [first,readings,tolerance] of [
    [34770,[31,61,88,112,133,153,171,188,204,219,233,247,260,273,285,290,294,299,303,307,311,314,318,321,325,328,329],1.78],
    [35400,[10,20,29,38,46,55,63,69,72,74,75,76,77,78,78,79,79,79,79],.91],
    [35895,[1,3,4,5,5,6,7,7,8,8,8,8],.75],
    [36300,[2,4,5,6,7],.97]
  ]){
    for(const [i,distance] of readings.entries()){
      replay.seek(first+i*15)
      const actual=r.ball.distance/(r.putt?.3048:.9144)
      assert.ok(Math.abs(actual-distance)<tolerance,'frame '+replay.frame+' distance '+actual)
    }
  }
  for(const [frame,lie,range,type] of [
    [34716,'Tee Box',393,'Full'],[35350,'Rough',73,'Full'],
    [35850,'Fringe',6,'Chip'],[36240,'Green',7,'Putt']
  ]){
    replay.seek(frame)
    assert.equal(r.lie,lie)
    assert.equal(Math.round(r.target),range)
    assert.equal(r.type,type)
  }
  replay.seek(36435)
  assert.equal(r.ball.phase,'holed')
  assert.equal(r.score,-3)
  assert.equal(r.resultName,'Par')
  assert.equal(r.history.length,61)
})

test('sixteenth camera descends over the flag and turns to watch the chip',async()=>{
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const {PerspectiveCamera,Vector3}=await import('three')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  const sample=new Vector3()
  for(const [from,to] of [[34921,35201],[35474,35693],[35935,36128],[36286,36358]]){
    for(let f=from;f<to;f++){
      replay.seek(f)
      assert.equal(cameraPose(camera,r),f>=35935)
      const pos=toScreen(r.current,camera)
      // At frame 35005 the filmed ball is at y=126 on a 360 px frame.
      const firstHop=f>=34997&&f<=35012
      assert.ok(pos.inFront&&pos.x>42&&pos.x<58&&pos.y>(firstHop?34:37)&&pos.y<94,'framing at '+f)
      if(r.ball.phase==='sink')continue
      const steps=Math.ceil(camera.position.distanceTo(r.current)/.2)
      for(let j=0;j<=steps;j++){
        sample.lerpVectors(camera.position,r.current,j/steps)
        assert.ok(sample.y>r.course.height(sample.x,sample.z),'terrain obscures the ball at '+f)
      }
    }
  }
  for(const [frame,x,y] of [[34260,441,130],[35505,276,53],[35535,263,101],[35565,268,111],[35610,340,165],[35955,320,124],[36075,256,106]]){
    replay.seek(frame)
    cameraPose(camera,r)
    const tip=r.course.pin.clone()
    tip.y+=2.31
    const pos=toScreen(tip,camera)
    assert.ok(Math.hypot(pos.x*6.4-x,pos.y*3.6-y)<9,'flag at '+frame)
  }
})

test('the sixteenth pickup and caddie walk share one camera and stay seekable',async()=>{
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const {finishWalk}=await import('../src/render/turn.js')
  const {PerspectiveCamera}=await import('three')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const frame of [36600,36390,36435,36495,36510,36555,36600]){
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),true)
    const p=finishWalk(r,frame),partner=finishWalk(r,frame,true)
    assert.equal(p.ballHand,'handL')
    assert.ok(p.origin.distanceTo(partner.origin)>.59)
    assert.ok(p.retrieved)
    assert.equal(r.history.length,61)
    const pos=toScreen(p.origin.clone().setY(p.origin.y+1.32),camera)
    if(frame>36435)assert.ok(Math.abs(pos.x-50)<5)
  }
})

test('the nine iron follows the hand and clubhead measurements at the seventeenth',async()=>{
  const {PerspectiveCamera,Vector3}=await import('three')
  const {swingPose}=await import('../src/render/swing.js')
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  const up=new Vector3(0,1,0)
  for(const [frame,gx,gy,cx,cy] of [
    [37407,275,235,320,316],[37409,273,229,289,282],[37412,261,195,205,115],
    [37414,250,160,198,64],[37416,244,138,223,78],[37419,252,178,190,107],
    [37421,273,225,199,207],[37423,278,234,317,310],[37427,254,141,231,58],
    [37430,239,134,294,118]
  ]){
    replay.seek(frame)
    cameraPose(camera,r)
    const pose=swingPose(r.swingTime,r.club,r.type,r.power,r.origin.y)
    const error=(point,u,v)=>{
      point.y*=.906
      point.z-=pose.reach
      point.applyAxisAngle(up,Math.PI/2-r.aim)
      const {x,y}=toScreen(point,camera)
      return Math.hypot(6.4*x-u,3.6*y-v)
    }
    assert.ok(error(pose.grip.clone(),gx,gy)<3,'grip '+frame)
    assert.ok(error(pose.grip.clone().addScaledVector(pose.shaft,pose.shaftLength),cx,cy)<7,'clubhead '+frame)
    assert.equal(r.state,frame<37423.5?'swing':'flight')
  }
})

test('the seventeenth lands at 166 yards and drops for a hole in one',()=>{
  const r=new Round(),replay=new Replay(r)
  const readings=[23,40,56,69,82,93,105,115,126,137,147,158,167,169,170,171,172]
  for(const [i,d] of readings.entries()){
    replay.seek(37440+15*i)
    assert.equal(Math.round(r.ball.distance/.9144),d,'frame '+replay.frame)
  }
  assert.equal(r.club.name,'9 Iron')
  assert.equal(r.power,.98)
  assert.ok(Math.abs(r.ball.firstBounce*30+37423.5-37616.13)<.25)
  assert.equal(Math.round(r.ball.carry/.9144),166)
  replay.seek(37685)
  assert.ok(Math.abs(r.ball.sinkTime*30+37423.5-37683.5)<.75)
  replay.seek(37694)
  assert.equal(r.resultName,'Hole in One')
  assert.equal(r.ball.phase,'holed')
  assert.equal(r.score,-5)
  assert.equal(r.history.length,62)
})

test('the grandstand cut replays the ace without changing the score or the original ball',async()=>{
  const {PerspectiveCamera}=await import('three')
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const {aceSalute}=await import('../src/render/turn.js')
  const {highlightRange}=await import('../src/game/replay.js')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  const original=[]
  for(const f of [37570,37617,37635,37665,37680]){
    replay.seek(f)
    assert.equal(cameraPose(camera,r),false)
    const {x,y,inFront}=toScreen(r.current,camera)
    assert.ok(inFront&&x>46&&x<55&&y>42&&y<75)
    original.push([f+688,r.current.clone()])
  }
  replay.seek(37725)
  const salute=aceSalute(r,37725)
  assert.ok(salute.grip.clone().addScaledVector(salute.shaft,.78).y>1.9)
  assert.deepEqual(highlightRange(38110),{first:38058,last:38427,exit:38541})
  replay.seek(37960)
  assert.equal(replay.highlight.scene,'wipe')
  for(const [f,ball] of original.reverse()){
    replay.seek(f)
    assert.equal(replay.highlight.scene,'retake')
    assert.notEqual(replay.view.ball,r.ball)
    assert.ok(replay.view.current.distanceTo(ball)<1e-7)
    assert.equal(r.history.length,62)
    assert.equal(r.ball.phase,'holed')
    assert.equal(r.score,-5)
  }
  replay.seek(38058)
  assert.equal(replay.view.address,true)
  replay.seek(38112)
  assert.equal(replay.view.state,'flight')
  replay.alternate=true
  replay.speed=2
  replay.seek(38429)
  assert.equal(replay.alternate,false)
  assert.equal(replay.speed,1)
  assert.equal(replay.view,r)
})

test('the last drive and six iron match the distance counters down the coast',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const [frame,club,bounce,readings] of [
    [39060,'Driver',39260,[10,48,81,110,136,158,179,198,215,231,246,260,273,286,293,297,301,305,308,312,315,318,320,322,324,325,325]],
    [39720,'6 Iron',39907,[14,36,56,74,90,104,117,130,141,153,164,175,186,192,195,197,198,199,200,200,200,201,201]]
  ]){
    for(const [i,d] of readings.entries()){
      replay.seek(frame+15*i)
      assert.ok(Math.abs(r.ball.distance/.9144-d)<.97,'yards at '+replay.frame)
    }
    assert.equal(r.club.name,club)
    assert.ok(Math.abs(replay.shot.contact+30*r.ball.firstBounce-bounce)<1)
  }
  replay.seek(39506)
  assert.equal(r.ball.lie,'Fairway')
  assert.equal(Math.round(r.ball.distance/.9144),325)
  replay.seek(40125)
  assert.equal(r.ball.lie,'Green')
  assert.equal(Math.round(r.ball.distance/.9144),201)
})

test('the eagle attempt rolls through, the return leaves ten inches and the par closes a 67',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const [frame,feet,readings] of [
    [40245,22,[2,5,9,12,15,18,21,23,26,28,30,31,32,34,34,35,36,36,36]],
    [40695,15,[.75,4,7,9,11,13,14,15,15,15]]
  ]){
    for(const [i,d] of readings.entries()){
      replay.seek(frame+15*i)
      assert.equal(Math.round(r.target),feet)
      assert.ok(Math.abs(r.ball.distance/.3048-d)<.62,'feet at '+replay.frame)
    }
    replay.seek(frame===40245?40530:40845)
    assert.equal(r.ball.phase,'rest')
    assert.ok(r.ball.position.clone().sub(r.course.pin).dot(r.origin.clone().sub(r.course.pin))<0)
  }
  // In the two views from behind the player the ball passes about
  // 5.6 and 4 pixels to the right of the cup, respectively.
  for(const [frame,miss,stop] of [[40338,.1135,40515.375],[40789,.0635,40818.5]]){
    replay.seek(frame)
    const {x,z}=r.current.clone().sub(r.course.pin),v=r.ball.velocity
    const right=(z*v.x-x*v.z)/Math.hypot(v.x,v.z)
    assert.ok(Math.abs(right-miss)<.005)
    replay.seek(stop-.125)
    assert.equal(r.ball.phase,'roll')
    replay.seek(stop)
    assert.equal(r.ball.phase,'rest')
  }
  replay.seek(40875)
  assert.ok(r.tapIn)
  assert.equal(Math.round(12*r.target),10)
  replay.seek(40904.125)
  assert.equal(r.ball.phase,'sink')
  replay.seek(40911.75)
  assert.equal(r.ball.phase,'holed')
  replay.seek(40912)
  assert.equal(r.ball.phase,'holed')
  assert.equal(r.history.length,67)
  assert.equal(r.score,-5)
  assert.deepEqual(r.scores,[4,6,3,4,2,3,3,4,5,3,4,3,4,5,4,4,1,5])
})

test('the final cameras follow the drive, six iron and eagle putt from three positions',async()=>{
  const {PerspectiveCamera}=await import('three')
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [frame,x,y] of [
    [39315,318,198],[39390,316,231],[39465,320,256],
    [39915,313,201],[39945,324,226],[39990,323,246],[40050,321,252],
    [40365,315,233],[40440,317,244],[40515,320,246]
  ]){
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),false)
    camera.updateMatrixWorld()
    const point=toScreen(r.current,camera)
    assert.ok(Math.hypot(6.4*point.x-x,3.6*point.y-y)<7,'screen error at '+frame)
  }
})

test('results and lobby preserve all strokes across a rewind to the last cup',()=>{
  const r=new Round(),replay=new Replay(r)
  assert.equal(lastFrame,41935)
  for(const frame of [40912,41520,41652,41826,41935,41733,40912,41935,42000]){
    replay.seek(frame)
    assert.equal(r.history.length,67)
    assert.equal(r.score,-5)
    assert.equal(r.ball.phase,'holed')
    assert.equal(r.scores.length,18)
  }
  replay.tick(.5)
  assert.equal(replay.frame,lastFrame)
  assert.equal(replay.paused,true)
})
