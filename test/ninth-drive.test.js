import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { BallFlight, DT, RADIUS, YARD } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay, shots } from '../src/game/replay.js'
import { cameraPose, cutTime } from '../src/render/director.js'
import { Tracer } from '../src/render/guide.js'

const drive=shots[29]
const near=(a,b,t)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)

test('the ninth drive skips down the bank and rolls off the first cut',()=>{
  const r=new Round(9)
  r.aim=drive.aim
  r.fire()
  assert.equal(r.power,drive.power)
  assert.equal(r.loft,drive.loft)
  const b=new BallFlight(r.origin,r.shot(),r.course)
  const peaks=[]
  while(!b.done){
    const previous=b.bounces
    b.step()
    if(!b.bounces)continue
    const p=b.position,clearance=p.y-r.course.height(p.x,p.z)-RADIUS
    assert.ok(clearance> -1e-8)
    if(!previous){
      const up=r.course.normal(b.landing.x,b.landing.z)
      near(b.velocity.dot(up),6.45,.05)
      near(b.velocity.clone().projectOnPlane(up).length(),8.28,.05)
      assert.ok(b.rim.dot(b.velocity)<0)
    }
    const i=b.bounces-1
    peaks[i]=Math.max(peaks[i]??0,clearance)
  }
  // Local changes of vertical velocity at 30 fps. The low hops
  // near the first cut lift the centre by just a few pixels.
  const observed=[18499.1,18539.65,18562.63,18582.44,18599.56,18616.39,18628.71,
    18636.47,18644.76,18652.28,18659.69,18667.24,18674.47,18681.16,18688.27,
    18694.95,18701.45,18707.69,18713.54,18718.91,18725.23]
  const impacts=b.events.filter(e=>e.type==='bounce')
  assert.equal(impacts.length,observed.length)
  for(const [i,f] of observed.entries())near(drive.contact+30*impacts[i].time,f,.55)
  for(const [i,h] of [2.10,.706,.546,.456,.387,.197,.098].entries())near(peaks[i],h,.009)
  for(let i=1;i<peaks.length;i++)assert.ok(peaks[i]<peaks[i-1])
  near(peaks[19],.043,.005)
  near(peaks[20],0,.00001)
  assert.equal(b.lie,'Rough')
  assert.equal(b.phase,'rest')
  assert.ok(b.position.distanceTo(r.predicted.position)<1e-8)
  assert.ok(b.position.distanceTo(new Vector3(30.146658,-14.865665,-317.680307))<.001)
})

test('small changes in line do not switch the ninth from a skip to a plugged drive',()=>{
  const r=new Round(9)
  // Sample both sides of the first cut, the filmed line, and the
  // point where the ball stops skipping before the verge.
  for(const aim of [.12214,.105764,.117687,.09215]){
    let prior
    for(let i=-6;i<=6;i++){
      r.aim=aim+i*.000003
      r.predict()
      const b=r.predicted
      assert.equal(b.phase,'rest')
      assert.ok(b.time<26)
      if(prior)assert.ok(b.position.distanceTo(prior)<.084)
      prior=b.position
    }
  }
})

test('the camera reveals the skips, then pans onto the ball in the rough',()=>{
  const r=new Round(9),replay=new Replay(r)
  const lens=new PerspectiveCamera(36,16/9,.04,3000),tracer=new Tracer(new Scene())
  for(const [f,x,y] of [
    [18448,320.1,234.5],[18465,323.8,195.3],[18499,321,198.9],[18510,325.3,146.6],
    [18522,328.9,120.6],[18552,351.1,180.1],[18562,357.6,217.2],[18576,368.9,206.3],
    [18616,392.7,230.8],[18653,418.4,240.9],[18690,437.9,238.3],[18719,446.8,242],
    [18749,434.7,246.7],[18775,385.9,269.5],[18804,324.6,277.7]
  ]){
    replay.seek(f)
    cameraPose(lens,r)
    tracer.update(r,lens)
    assert.equal(tracer.mesh.visible,f<18499)
    const p=r.current.clone().project(lens)
    assert.ok(Math.hypot((1+p.x)*320-x,(1-p.y)*180-y)<1.4,'frame '+f)
    if(f===18522){
      const eye=lens.position.clone()
      r.current.y-=.4
      cameraPose(lens,r)
      assert.ok(lens.position.distanceTo(eye)<1e-8)
      assert.ok(r.current.clone().project(lens).y<p.y-.04)
      r.current.y+=.4
    }
  }
})

test('the live ninth chase keeps the line of sight over the bank',()=>{
  const lens=new PerspectiveCamera(36,16/9,.04,3000)
  const q=new Vector3()
  for(const [angle,power,loft] of [[0,1,0],[-.05,.93,0],[.025,.85,8],[.059,1,2.52],[.065,1,-4]]){
    const r=new Round(9)
    r.aim+=angle
    r.loft=loft
    r.fire(power)
    r.tick(r.windup+cutTime(r)+DT)
    while(r.state==='flight'){
      for(const aspect of [16/9,9/19.5]){
        lens.aspect=aspect
        cameraPose(lens,r)
        const p=r.current.clone().project(lens)
        assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<.8)
      }
      for(let j=1;j<35;j++){
        q.lerpVectors(lens.position,r.current,j/35)
        assert.ok(q.y>r.course.height(q.x,q.z))
      }
      r.tick(8*DT)
    }
    assert.equal(r.ball.phase,'rest')
  }
})

test('a pitch mark at either mowing line loses energy smoothly even with backspin',()=>{
  const r=new Round(9),c=r.course,d=265
  const edge=c.center(d)+c.width(d)
  for(const down of [1.1,6,23])for(const spin of [0,450,900]){
    let previous
    for(let i=-125;i<=550;i++){
      const x=edge+i*.005,n=c.normal(x,-d)
      const shot=r.shot()
      shot.spin=spin
      shot.v.set(0,0,-1).projectOnPlane(n).setLength(14).addScaledVector(n,-down)
      const incoming=shot.v.lengthSq()+.4*(spin*RADIUS)**2
      const b=new BallFlight(new Vector3(x,c.height(x,-d)+RADIUS,-d),shot,c)
      b.bounce()
      assert.ok(b.velocity.lengthSq()+.4*(b.spin*RADIUS)**2<=incoming+.00001)
      if(previous)assert.ok(previous.distanceTo(b.velocity)<.12)
      previous=b.velocity
    }
  }
})

test('the ninth flyovers rise past the two towers and reveal the fairway bunkers',()=>{
  const r=new Round(9),replay=new Replay(r)
  const lens=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [from,end] of shots.slice(29,31).map(s=>s.scout)){
    let previous,rotation
    for(let f=from;f<end;f++){
      replay.seek(f)
      cameraPose(lens,r)
      const p=lens.position,c=r.course
      assert.ok(p.y>c.height(p.x,p.z)+.86)
      if(previous){
        assert.ok(p.distanceTo(previous)<7.1)
        assert.ok(lens.quaternion.angleTo(rotation)<.021)
      }
      previous=p.clone()
      rotation=lens.quaternion.clone()
      const target=r.targetPoint.clone().project(lens)
      assert.ok(Math.max(Math.abs(target.x),Math.abs(target.y))<.6)
    }
  }
  for(const [f,x,d,h,u,v] of [
    [18189,-12,230,0,110,248],[18210,.5,356,0,293,111],
    [18210,14.895,r.course.length+11.68,3.6,377,50],
    [18890,14.895,r.course.length+11.68,3.6,296,193],
    [18920,21,r.course.length,0,329,214]
  ]){
    replay.seek(f)
    cameraPose(lens,r)
    const mark=new Vector3(x,r.course.height(x,-d)+h,-d).project(lens)
    assert.ok(Math.hypot(320*(1+mark.x)-u,180*(1-mark.y)-v)<7)
  }
})

test('the two traps cut into the bank and a live tee shot can plug in the nearer bunker',()=>{
  const r=new Round(9),c=r.course
  for(const [x,d] of [[-12,230],[0,356],[2,368]])assert.equal(c.surface(x,-d),'Bunker')
  for(const [x,d] of [[-12,281],[1,362],[12,355]])assert.ok(c.sand(x,d)>0)
  r.aim=-.05
  r.loft=5
  r.fire(.85)
  const b=r.predicted
  assert.equal(b.phase,'rest')
  assert.equal(b.lie,'Bunker')
  assert.equal(b.bounces,1)
  near(b.position.y,c.height(b.position.x,b.position.z)+RADIUS,1e-6)
})

test('the ninth lens swings past the flag while the approach checks and trickles back',()=>{
  const r=new Round(9),replay=new Replay(r)
  const lens=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [f,x,y] of [[19365,228,278],[19385,226,297],[19440,285,219],[19590,322,148]]){
    replay.seek(f)
    cameraPose(lens,r)
    const fly=r.course.pin.clone()
    fly.y+=2.275
    fly.project(lens)
    assert.ok(Math.hypot(320*(1+fly.x)-x,180*(1-fly.y)-y)<3)
    if(f===19365){
      const ball=r.current.clone().project(lens)
      assert.ok(fly.x<ball.x-.24&&fly.y<ball.y)
    }
  }
})

test('the ninth headland holds steady through the check and rollback',()=>{
  const r=new Round(9),replay=new Replay(r)
  const lens=new PerspectiveCamera(36,16/9,.04,3000)
  const tower=new Vector3(14.895,0,-r.course.length-11.68)
  tower.y=r.course.height(tower.x,tower.z)
  const project=p=>{
    const point=p.clone().project(lens)
    return new Vector3(320*(1+point.x),180*(1-point.y),0)
  }
  const anchors=[new Vector3(21,-14,-582),new Vector3(63.5,-22,-567)]
  let start
  for(let f=19325;f<=19605;f+=5){
    replay.seek(f)
    cameraPose(lens,r)
    start??=anchors.map(project)
    for(const [j,p] of anchors.entries())assert.ok(project(p).distanceTo(start[j])<18)
  }
  // Base of the scorer's tower on approach, on the return putt and tap-in.
  for(const [f,x,y] of [[19193,299,159],[19259,170,104],[20225,218,186],[20584,177,192]]){
    replay.seek(f)
    cameraPose(lens,r)
    assert.ok(project(tower).distanceTo(new Vector3(x,y,0))<23,'tower at '+f)
  }
})

test('the ninth green falls smoothly across the shoulder and the uphill return line',()=>{
  const c=new Round(9).course
  for(const u of [-1,-.5,-.23,-.14,0,.2,.55,1]){
    for(let i=-102;i<=94;i++){
      const x=c.pin.x+u,z=c.pin.z-i*.05
      const n=c.normal(x,z)
      // The normal should rotate less than .15 degrees over 5 mm.
      assert.ok(n.z>0&&n.z/n.y<.13)
      assert.ok(n.angleTo(c.normal(x+.005,z))<Math.PI/1200)
      assert.ok(n.angleTo(c.normal(x,z+.005))<Math.PI/1200)
    }
  }
})

function fromBank(){
  const r=new Round(9)
  r.aim=drive.aim
  r.fire(drive.power)
  r.tick(30)
  assert.equal(r.state,'result')
  r.advance()
  assert.equal(r.lie,'Rough')
  assert.equal(r.club.name,'PW')
  return r
}

test('the low wedge checks left of the ninth pin and rolls back off the bank',()=>{
  const r=fromBank(),wedge=shots[30]
  const loft=r.loft
  r.adjust(0,wedge.power-r.power)
  assert.equal(r.loft,loft)
  assert.equal(r.loft,wedge.loft)
  const b=r.predicted
  near(b.launchSpeed,45.29,.02)
  near(b.launchLoft*180/Math.PI,25.41,.02)
  near(b.launchYaw*180/Math.PI,-3.47,.02)
  near(r.shot().spin*30/Math.PI,7584,2)
  r.fire()
  r.tick(r.windup)
  const peaks=[],crossings=[]
  let furthest=0,reading=0
  while(r.state==='flight'){
    const previous=r.ball.bounces
    r.tick(DT)
    const {bounces,position:p,velocity:v,rim,distance}=r.ball
    if(!bounces)continue
    if(!previous){
      const n=r.course.normal(b.landing.x,b.landing.z)
      near(v.clone().projectOnPlane(n).length(),4.584,.04)
      assert.ok(rim.dot(v)>0)
    }
    if(previous===1&&bounces===2){
      assert.ok(p.x<r.course.pin.x-.17)
      assert.ok(rim.dot(v)<0)
    }
    const yards=Math.round(distance/YARD)
    if(yards!==reading)crossings.push([yards,wedge.contact+30*r.ball.time])
    reading=yards
    if(distance>furthest)furthest=distance
    const height=p.y-r.course.height(p.x,p.z)-RADIUS
    assert.ok(height>=-1e-8)
    peaks[bounces-1]=Math.max(peaks[bounces-1]??0,height)
  }
  // Changes of direction and shadow separations on the green.
  const observed=[19229.9,19259,19271,19277.4,19281]
  const touches=r.events.filter(e=>e.type==='bounce'&&e.position.z< -400)
  assert.equal(r.ball.bounces,5)
  for(const [i,f] of observed.entries())near(wedge.contact+30*touches[i].time,f,.38)
  for(const [i,h] of [1.136,.198,.054,.018,0].entries())near(peaks[i],h,.004)
  near(furthest-b.distance,.538,.015)
  // Yard transitions in the corner of the screen give a second
  // timing reference independent of zoom and the moving camera.
  const end=crossings.slice(-6)
  for(const [i,f] of [19263,19274,19288,19304,19330,19436].entries()){
    assert.equal(end[i][0],[141,142,143,144,145,144][i])
    near(end[i][1],f,2)
  }
  assert.equal(r.ball.phase,'rest')
  assert.ok(r.current.distanceTo(b.position)<1e-8)
  assert.ok(b.position.distanceTo(new Vector3(21.13409,-19.624484,-449.150298))<.0001)
  r.advance()
  assert.equal(r.type,'Putt')
})

test('the live ninth wedge traces the fade and lets the ball rise against the flag',()=>{
  const r=fromBank(),wedge=shots[30]
  r.fire(wedge.power)
  near(cutTime(r)*30+wedge.contact,wedge.cut,.01)
  const lens=new PerspectiveCamera(36,16/9,.04,3000)
  const pin=r.course.pin.clone()
  pin.y+=2.275
  const project=p=>{
    const u=p.clone().project(lens)
    return [320*(u.x+1),180*(1-u.y)]
  }
  let prev=0
  for(const [frame,x,y,fx,fy] of [
    [19080,300,98],[19103,318,109],[19178,322,143],
    [19193,321,232,355,192],[19230,322,203,331,102],[19245,324,152,334,82],
    [19259,325,214,334,96],[19275,325,233,333,109],[19320,324,258,304,140]
  ]){
    const time=r.windup+(frame-wedge.contact)/30
    r.tick(time-prev)
    prev=time
    cameraPose(lens,r)
    const [bx,by]=project(r.current)
    assert.ok(Math.hypot(bx-x,by-y)<3,'ball at '+frame)
    if(frame===19103){
      const [u,v]=r.trail.map(project).reduce((a,b)=>a[1]<b[1]?a:b)
      assert.ok(Math.hypot(u-318,v-109)<2)
    }
    if(fx){
      const [u,v]=project(pin)
      assert.ok(Math.hypot(u-fx,v-fy)<3,'flag at '+frame)
    }
  }
})
