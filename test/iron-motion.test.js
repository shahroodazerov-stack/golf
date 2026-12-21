import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Line3,PerspectiveCamera,Scene,Vector3} from 'three'
import {clubs,RADIUS} from '../src/game/physics.js'
import {Round} from '../src/game/round.js'
import {Replay} from '../src/game/replay.js'
import {cameraPose} from '../src/render/director.js'
import {Golfer} from '../src/render/golfer.js'
import {shotPose,swingPose} from '../src/render/swing.js'

const rig=JSON.parse(readFileSync(new URL('../public/assets/player.json',import.meta.url)))
const v=(...xyz)=>new Vector3(...xyz)

test('the long and middle irons lower together while the nine iron turns in the glove',()=>{
  const r=new Round(),replay=new Replay(r)
  const actor=new Golfer(new Scene(),{rig,geometry:{}},true)
  const lens=new PerspectiveCamera(36,16/9,.04,3000)
  // Cap, glove and either hosel or butt, measured at 640 x 360.
  // The hand obscures the head as the player changes his hold.
  const marks=[
    [6631,293,148,246,135],
    [6669,281,164,246,166,338,190],
    [6707,279,178,241,193,309,126],
    [6755,275,190,214,267],
    [10879,291,145,245,136,222,80],
    [10926,300,178,263,185,354,201],
    [10976,293,191,249,241,248,154],
    [37416,291,145,245,137,223,78],
    [37440,280,165,242,171,336,191],
    [37467,285,197,247,201,341,222],
    [37485,278,198,232,224,239,140],
    [37503,266,197,210,235,206,185],
    [37512,263,198,216,272,220,351],
    [37520,262,198,227,303,218,222],
    [37540,257,193,227,296,157,297],
    [37562,255,188,221,292,147,333]
  ]
  for(const [f,x,y,u,w,tx,ty] of marks){
    replay.seek(f)
    assert.equal(cameraPose(lens,r),true)
    const height=r.course.height(r.origin.x,r.origin.z)
    const p=swingPose(r.swingTime,r.club,r.type,r.power,r.origin.y-height,false,
      r.predicted.launchSpeed,r.predicted.launchLoft,r.predicted.launchYaw)
    actor.update(r.origin,r.aim,r.club,r.type,r.swingTime,r.power,height,p,r.course)
    actor.root.updateMatrixWorld(true)
    const check=(object,local,a,b,limit)=>{
      const q=object.localToWorld(local).project(lens)
      const error=Math.hypot(320*(1+q.x)-a,180*(1-q.y)-b)
      assert.ok(error<limit,'frame '+f+', '+error.toFixed(2)+' pixels')
    }
    check(actor.bones.head,v(0,.141,.017),x,y,12)
    check(actor.bones.handL,v(),u,w,10)
    if(tx!=null)check(actor.club,v(0,f>=37512?-.132:.722,0),tx,ty,19)
    if(f===6707||f===10976)assert.equal(p.release,0)
    if(f>=37485)assert.equal(p.release,1)
  }
})

test('the club stays on the palm and clears the head and hip throughout the carry',()=>{
  const actor=new Golfer(new Scene(),{rig,geometry:{}},true)
  const ball=v(0,RADIUS,0)
  for(const i of [2,4,5,6,8,9,10,11]){
    const club=clubs[i]
    const loc=k=>actor.bones[k].getWorldPosition(v())
    let old
    for(let tick=0;tick<=158*8;tick++){
      const time=tick/240
      const p=swingPose(time,club,'Full',.98,RADIUS)
      actor.update(ball,Math.PI/2,club,'Full',time,.98,0,p)
      actor.root.updateMatrixWorld(true)
      const shaft=new Line3(actor.club.localToWorld(v(0,-.132,0)),actor.club.localToWorld(v(0,.72,0)))
      const distance=x=>shaft.closestPointToPoint(x,true,v()).distanceTo(x)
      assert.ok(distance(loc('head'))>.124)
      assert.ok(distance(loc('pelvis'))>.142)
      assert.ok(distance(loc('handL'))<.011)
      if(!p.release)assert.ok(distance(loc('handR'))<.011)
      if(i!==8&&tick>=85*8){
        assert.ok(shaft.start.y>.085,'handle clearance on club '+i)
        assert.ok(shaft.end.y>shaft.start.y+.46,'blade stays above the grip')
        if(tick>=116*8){
          assert.ok(distance(loc('handR'))>.19)
          assert.ok(loc('handL').distanceTo(shaft.end)<.13)
          assert.ok(p.clubRoll>1.5,'toe rolls away from thigh')
        }
      }
      if(i===8&&tick>=96*8)assert.ok(loc('handL').distanceTo(shaft.end)<.124)
      if(old){
        assert.ok(old.start.distanceTo(shaft.start)*240<15)
        assert.ok(old.end.distanceTo(shaft.end)*240<53)
      }
      old=shaft
    }
  }
})

function bladeCentre(actor,project){
  const low=v(Infinity,Infinity,0),high=v(-Infinity,-Infinity,0)
  for(const part of actor.club.children.slice(-2)){
    const position=part.geometry.attributes.position
    for(let i=0;i<position.count;i++){
      const p=project(part.localToWorld(v().fromBufferAttribute(position,i)))
      low.min(p)
      high.max(p)
    }
  }
  return low.lerp(high,.5)
}

test('the bare hand releases the steel as the handle drops below the glove',()=>{
  const r=new Round(),replay=new Replay(r)
  const actor=new Golfer(new Scene(),{rig,geometry:{}},true)
  const lens=new PerspectiveCamera(36,16/9,.04,3000)
  const project=p=>{
    p.project(lens)
    return v(320*(1+p.x),180*(1-p.y),0)
  }
  // Glove, blade and end of the grip where visible at 640 x 360.
  // The catch moves with time in the air, even on the same club.
  for(const [frame,x,y,u,w,a,b] of [
    [1414,263,305,270,250],[3945,253,246,260,193,250,292],
    [6739,232,228,null,null,225,287],[10985,242,246,251,197,235,300],
    [12878,247,234,255,176,243,280],[16979,236,258,246,215,231,320],
    [19156,254,230,263,178,250,274],[25465,222,239,233,208,213,309],
    [39808,219,245,229,197,215,299]
  ]){
    replay.seek(frame)
    assert.ok(cameraPose(lens,r))
    const {origin,aim,club,type,swingTime,power,course}=r
    const g=course.height(origin.x,origin.z)
    const p=shotPose(r,swingTime,g)
    actor.update(origin,aim,club,type,swingTime,power,g,p,course)
    actor.root.updateMatrixWorld(true)
    const glove=project(actor.bones.handL.getWorldPosition(v()))
    const end=project(actor.club.localToWorld(v(0,-.132,0)))
    assert.ok(glove.distanceTo(v(x,y,0))<9,'glove at '+frame)
    if(u)assert.ok(bladeCentre(actor,project).distanceTo(v(u,w,0))<9,'blade at '+frame)
    if(a)assert.ok(end.distanceTo(v(a,b,0))<10,'grip at '+frame)
  }
})

test('the pitching wedge hinges late and finishes over the shoulder from the ninth bank',()=>{
  const r=new Round(),replay=new Replay(r)
  const actor=new Golfer(new Scene(),{rig,geometry:{}},true)
  const lens=new PerspectiveCamera(36,16/9,.04,3000)
  const project=p=>{
    p.project(lens)
    return v(320*(1+p.x),180*(1-p.y),0)
  }
  // Grip and blade centres. The grass obscures the head near impact.
  for(const [frame,x,y,u,w] of [
    [19053,284,224,309,308],[19054,284,219,292,295],[19055,281,211,286,255],
    [19057,274,188,226,121],[19060,256,134,215,51],[19061,254,126,226,61],
    [19064,260,162,195,93],[19066,285,222,244,253],[19068,286,227],
    [19071,267,140,244,67],[19073,257,123,264,59],[19075,251,125,315,122],
    [19077,251,134,340,159],[19081,264,149,353,172],[19105,281,184,370,207]
  ]){
    replay.seek(frame)
    assert.ok(cameraPose(lens,r))
    const {origin,aim,club,type,swingTime,power,course,predicted}=r
    const g=course.height(origin.x,origin.z)
    const p=swingPose(swingTime,club,type,power,origin.y-g,false,
      predicted.launchSpeed,predicted.launchLoft,predicted.launchYaw)
    actor.update(origin,aim,club,type,swingTime,power,g,p,course)
    actor.root.updateMatrixWorld(true)
    const grip=project(actor.club.getWorldPosition(v()))
    assert.ok(grip.distanceTo(v(x,y,0))<5,'grip at '+frame)
    if(u)assert.ok(bladeCentre(actor,project).distanceTo(v(u,w,0))<8,'blade at '+frame)
  }
})

test('the nine-iron blade passes the ball, settles behind the neck and turns in the hand',()=>{
  const r=new Round(),replay=new Replay(r)
  const actor=new Golfer(new Scene(),{rig,geometry:{}},true)
  const lens=new PerspectiveCamera(36,16/9,.04,3000)
  // Centres of the visible blade and ends of the black grip, respectively.
  const blade=[
    [37407,320,316],[37409,289,282],[37412,205,115],
    [37414,198,64],[37415,209,67],[37416,223,78],[37419,190,107],
    [37421,199,207],[37423,317,310],[37427,231,58],[37430,294,118],
    [37434,333,179],[37437,336,186],[37440,338,193],
    [37446,340,208],[37455,342,220],[37467,343,224],[37473,328,192]
  ]
  const handle=[
    [37542,161,325],[37545,160,337],[37548,160,345],[37553,163,349],
    [37557,159,347],[37562,147,333],[37569,141,329]
  ]
  for(const [frame,x,y] of [...blade,...handle]){
    replay.seek(frame)
    assert.ok(cameraPose(lens,r))
    const {origin,club,type,swingTime,power,course}=r
    const ground=course.height(origin.x,origin.z)
    // Measure the actual blade, including the delofted delivery.
    const pose=swingPose(swingTime,club,type,power,origin.y-ground,false,
      r.predicted.launchSpeed,r.predicted.launchLoft,r.predicted.launchYaw)
    actor.update(origin,r.aim,club,type,swingTime,power,ground,pose,course)
    actor.root.updateMatrixWorld(true)
    const project=p=>{
      p.project(lens)
      return v(320*(1+p.x),180*(1-p.y),0)
    }
    const mark=frame<37500?bladeCentre(actor,project):project(actor.club.localToWorld(v(0,-.132,0)))
    const error=mark.distanceTo(v(x,y,0))
    assert.ok(error<(frame===37423?4.2:3),'frame '+frame+', '+error.toFixed(2)+' pixels')
  }
})

test('the elbow follows the shoulder through a full turn without reversing the sleeve',()=>{
  const r=new Round(),replay=new Replay(r)
  const actor=new Golfer(new Scene(),{rig,geometry:{}},true)
  // Include the high backswing on the first wedge, both arms folded
  // after impact, the long iron, driver and the one-handed release.
  for(const frame of [491,506,525,1312,1325,3160,6656,6683,7312,10893,14595,19062,19072,19080,23203,23806,27815,37512,37520]){
    replay.seek(frame)
    const {origin,aim,club,type,swingTime,power,course}=r
    const ground=course.height(origin.x,origin.z)
    actor.update(origin,aim,club,type,swingTime,power,ground,undefined,course)
    const {bones}=actor
    for(const side of ['L','R']){
      const upper=bones['upper'+side].quaternion
      const lower=bones['lower'+side].quaternion
      assert.ok(bones.torso.quaternion.angleTo(upper)<160*Math.PI/180)
      assert.ok(upper.angleTo(lower)<140*Math.PI/180)
    }
  }
})

test('the high 56° approaches keep their own takeaway timing and follow the ball up',()=>{
  const r=new Round(),replay=new Replay(r)
  const actor=new Golfer(new Scene(),{rig,geometry:{}},true)
  const lens=new PerspectiveCamera(36,16/9,.04,3000)
  const project=p=>{
    p.project(lens)
    return v(320*(1+p.x),180*(1-p.y),0)
  }
  // Hand and blade centres at 640 × 360. On eleven the player
  // starts earlier and holds the top of the swing a little longer.
  for(const [frame,x,y,u,w] of [
    [7298,272,236,320,316],[7305,272,236,312,317],[7309,259,201,208,126],
    [7314,241,137,220,80],[7319,275,235,288,319],[7327,238,140,298,130],
    [7364,248,235,339,256],[7400,230,281,237,194],
    [23803,247,156,198,61],[23805,244,138,223,76],[23813,276,238,296,325],
    [23818,247,139,234,55],[23894,240,296,245,212],
    [27747,271,238,320,316],[27755,271,236,307,307],[27756,271,233,286,284],
    [27763,241,140,213,75],[27765,247,189,184,110],[27849,211,292,215,204]
  ]){
    replay.seek(frame)
    assert.ok(cameraPose(lens,r))
    const {origin,aim,club,type,swingTime,power,course}=r
    const g=course.height(origin.x,origin.z)
    const p=shotPose(r,swingTime,g)
    actor.update(origin,aim,club,type,swingTime,power,g,p,course)
    actor.root.updateMatrixWorld(true)
    const hands=project(actor.club.getWorldPosition(v()))
    assert.ok(hands.distanceTo(v(x,y,0))<9,'hands at '+frame)
    assert.ok(bladeCentre(actor,project).distanceTo(v(u,w,0))<10,'blade at '+frame)
  }
})
