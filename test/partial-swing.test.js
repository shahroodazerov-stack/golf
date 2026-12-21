import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Quaternion, Scene, Triangle, Vector3 } from 'three'
import { BallFlight, clubs, DT, RADIUS, launch } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { Golfer } from '../src/render/golfer.js'
import { swingPose } from '../src/render/swing.js'

const rig=JSON.parse(readFileSync(new URL('../public/assets/player.json',import.meta.url)))
const golfer=()=>new Golfer(new Scene(),{rig,geometry:{}},true)
const v=(...a)=>new Vector3(...a)
const scale=v(1,.906,1)
const tip=p=>p.grip.clone().addScaledVector(p.shaft,p.shaftLength).multiply(scale)

function surface(name,slope=0){
  return {
    pin:v(1000,0,0),height:x=>x*slope,surface:()=>name,
    normal:(x,z,n)=>n.set(-slope,1,0).normalize()
  }
}

// Test contact against the fitted head, including the trailing part of
// the sole. Measuring the point initially touching the ball can miss a
// second strike by another part of the head a few milliseconds later.
function clearance(actor,ball){
  let nearest=Infinity
  const point=v(),triangle=new Triangle()
  for(const mesh of actor.club.children.slice(-2)){
    const {attributes:{position},index}=mesh.geometry
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
    const bounds=mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld)
    if(bounds.distanceToPoint(ball)>RADIUS+.001)continue
    const vertex=(target,i)=>target.fromBufferAttribute(position,index?index.getX(i):i)
      .applyMatrix4(mesh.matrixWorld)
    for(let i=0;i<(index?.count??position.count);i+=3){
      vertex(triangle.a,i)
      vertex(triangle.b,i+1)
      vertex(triangle.c,i+2)
      triangle.closestPointToPoint(ball,point)
      nearest=Math.min(nearest,point.distanceToSquared(ball))
    }
  }
  return Math.sqrt(nearest)-RADIUS
}

function checkStrike(actor,club,type,power,shot,origin,course,ticks,aim=Math.PI/2,ground=0){
  const ball=new BallFlight(origin,shot,course)
  const speed=shot.v.length()
  const label=club.name+' '+type+' at '+power
  for(let i=0;i<=ticks;i++){
    if(i)ball.step()
    const pose=swingPose(i*DT,club,type,power,origin.y-ground,false,speed,ball.launchLoft,ball.launchYaw)
    actor.update(origin,aim,club,type,i*DT,power,ground,pose)
    actor.root.updateMatrixWorld(true)
    const gap=clearance(actor,ball.position)
    if(!i)assert.ok(Math.abs(gap)<.00001,label+' contact')
    else assert.ok(gap>0,label+' overlap on tick '+i+' by '+(-gap*1000)+' mm')
    if(ball.done||ball.distance>.65)break
  }
}

test('all full clubs separate from the ball on short strokes',()=>{
  const actor=golfer(),course=surface('Fairway')
  for(const club of clubs.slice(0,13)){
    const h=RADIUS+(club.index<2?.033:0)
    for(const power of [.001,.05,.19,.45]){
      const shot=launch({club,power,aim:Math.PI/2})
      checkStrike(actor,club,'Full',power,shot,v(0,h,0),course,15)
    }
  }
})

test('a checked stroke stays clear in sand and on uphill rough',()=>{
  const actor=golfer()
  for(const [index,type,power,lie,slope,loft,ticks] of [
    [8,'Full',.70,.78,.10,-8,12],[9,'Full',.09,.78,.10,12,30],
    [9,'Full',.72,.78,-.075,-8,12],[10,'Full',.95,.78,.03,-6,12],
    [12,'Pitch',.035,.78,.10,-8,120],[12,'Chip',.02,.97,-.035,3,120],
    [12,'Splash',.005,.72,.075,8,120],[12,'Splash',.45,.72,.075,8,120],
    [12,'Splash',.67,.72,.075,8,60]
  ]){
    const club=clubs[index],course=surface(lie===.72?'Bunker':lie===.78?'Rough':'Fringe',slope)
    const shot=launch({club,type,power,lie,loft,aim:Math.PI/2})
    checkStrike(actor,club,type,power,shot,v(0,RADIUS,0),course,ticks)
  }
})

test('the blade misses a descending chip and a falling tee ball',()=>{
  const actor=golfer(),club=clubs[12],aim=Math.PI/2
  const chip=launch({club,type:'Chip',power:.118,lie:.78,aim,face:-9.7,path:9.3})
  checkStrike(actor,club,'Chip',.118,chip,v(0,RADIUS,0),surface('Rough'),60)
  const power=(3.09/11.182)**(1/.67)
  const pull=launch({club,type:'Chip',power,aim,face:-12,path:-18,loft:-8})
  checkStrike(actor,club,'Chip',power,pull,v(0,RADIUS+.033,0),surface('Tee Box'),60)
  for(const type of ['Chip','Splash']){
    const shot=launch({club,type,power:.001,aim})
    checkStrike(actor,club,type,.001,shot,v(0,RADIUS+.033,0),surface('Tee Box'),24)
  }
})

test('the two filmed bunker shots clear the face including the weak first escape',()=>{
  const actor=golfer(),r=new Round(),replay=new Replay(r)
  for(const frame of [25766,25963]){
    replay.seek(frame)
    const ground=r.origin.y-RADIUS-.27
    checkStrike(actor,r.club,r.type,r.power,r.shot(),r.origin,r.course,12,r.aim,ground)
  }
})

test('shortening the backswing preserves address, continuity and shaft length',()=>{
  for(const club of clubs.slice(0,13)){
    const h=RADIUS+(club.index<2?.033:0)
    const rest=swingPose(-1,club,'Full',1,h)
    for(const power of [.001,.15,.25,.36,.42,.5]){
      const start=swingPose(-25.125/30,club,'Full',power,h)
      assert.ok(start.grip.distanceTo(rest.grip)<1e-8)
      const span=tip(start).distanceTo(start.grip.clone().multiply(scale))
      let peak=0,prev=start
      for(let i=-200;i<0;i++){
        const p=swingPose(i*DT,club,'Full',power,h)
        const d=tip(p)
        // The 56° keys use a variable aim ray. Its physical shaft is
        // measured directly in appearance.test.js.
        if(club.index!==11)assert.ok(Math.abs(d.distanceTo(p.grip.clone().multiply(scale))-span)<1e-8)
        assert.ok(p.clubQ.angleTo(prev.clubQ)<.25,club.name+' at '+i/8)
        peak=Math.max(peak,d.y)
        prev=p
      }
      if(power===.001)assert.ok(peak<.19,club.name+' backswing')
    }
  }
})

test('the lightest direct strike keeps the trailing foot down and scales with ball speed',()=>{
  for(const club of clubs.slice(0,13)){
    const h=RADIUS+(club.index<2?.033:0)
    const speed=power=>{
      const pose=t=>swingPose(t,club,'Full',power,h)
      return tip(pose(1e-6)).sub(tip(pose(-1e-6))).x/2e-6
    }
    const fraction=speed(.001)/speed(1)
    const expected=launch({club,power:.001}).v.length()/club.speed
    assert.ok(Math.abs(fraction-expected)<.0001,club.name)
    const pose=swingPose(0,club,'Full',.001,h)
    assert.ok(pose.heel<.01,club.name)
  }
})

test('the launch speed used in the strike stays fixed after the ball starts slowing down',()=>{
  const r=new Round()
  r.fire(.19)
  const speed=r.shot().v.length()
  assert.equal(r.predicted.launchSpeed,speed)
  r.tick(.95)
  assert.equal(r.ball.launchSpeed,speed)
  assert.ok(r.ball.velocity.length()<speed)
})

test('partial lob shots start without an elbow jump and the opened blade clears the grass',()=>{
  const actor=golfer(),club=clubs[12],aim=Math.PI/2,course=surface('Fairway')
  const origin=v(0,RADIUS,0)
  for(const [type,power,loft,shape,face] of [
    ['Full',.001,12,0,0],['Full',.12,12,-18,0],['Full',.21,12,0,0],
    ['Full',.35,-8,-36,-12],['Pitch',.001,0,0,0],['Pitch',.35,-8,36,12]
  ]){
    const shot=launch({club,type,power,aim,loft,shape,face,path:-1.5*face})
    checkStrike(actor,club,type,power,shot,origin,course,36)
    const b=new BallFlight(origin,shot,course)
    function apply(f){
      const p=swingPose(f/30,club,type,power,RADIUS,false,b.launchSpeed,b.launchLoft,b.launchYaw)
      actor.update(origin,aim,club,type,f/30,power,0,p)
      actor.root.updateMatrixWorld(true)
    }
    apply(-25.125)
    const arms=['upperL','upperR','lowerL','lowerR'].map(k=>actor.bones[k])
    const start=arms.map(a=>a.position.clone())
    apply(-25.12499)
    arms.forEach((a,i)=>assert.ok(start[i].distanceTo(a.position)<.00001))
    const point=v()
    for(const frame of [-21,-17,-14.5,-1,-.67,-.5,-.125,-.06,0,.06,.125]){
      apply(frame)
      for(const part of actor.club.children.slice(-2)){
        const pos=part.geometry.attributes.position
        for(let i=0;i<pos.count;i++){
          point.fromBufferAttribute(pos,i).applyMatrix4(part.matrixWorld)
          assert.ok(point.y>0,type+' at '+power+' frame '+frame)
        }
      }
    }
  }
})

test('live lob strokes blend the full and compact turns without snapping the shaft or overstretching the arms',()=>{
  const actor=golfer(),club=clubs[12],aim=Math.PI/2,type='Full',course=surface('Fairway')
  const origin=v(0,RADIUS,0)
  // Include intermediate powers and both extreme open and closed misses.
  for(const [power,loft,shape,face] of [
    [.28,-8,-36,-12],[.41,-8,-36,2],[.49,-8,36,12],[.66,0,0,12],[.78,12,0,0],
    [.78,6,36,12],[.49,-8,-36,0],[.80,0,-12,0],[.82,6,0,5],
    [.84,-5,16,0],[.86,-8,0,0],[1.075,-8,36,12]
  ]){
    const shot=launch({club,type,power,aim,loft,shape,face,path:-1.5*face})
    const b=new BallFlight(origin,shot,course)
    let previous
    for(let i=-16*8;i<=8*8;i++){
      const t=i*DT
      const p=swingPose(t,club,type,power,RADIUS,false,b.launchSpeed,b.launchLoft,b.launchYaw)
      actor.update(origin,aim,club,type,t,power,0,p)
      const q=actor.club.getWorldQuaternion(new Quaternion())
      if(previous)assert.ok(q.angleTo(previous)<.18,'turn at '+power+' + '+i/8)
      previous=q
      for(const side of ['L','R']){
        const span=actor.bones['hand'+side].position.distanceTo(actor.bones['upper'+side].position)
        assert.ok(span<.695,'arm at '+power+' + '+i/8)
        if(i>=-24&&i<0){
          const hand=actor.bones['hand'+side].getWorldPosition(v())
          // Allow for the width of the folded fingers, the knee and
          // the lower part of the trouser leg above it.
          for(const leg of ['L','R']){
            const hip=actor.bones['thigh'+leg].getWorldPosition(v())
            const knee=actor.bones['shin'+leg].getWorldPosition(v())
            for(const along of [0,.2,.4]){
              const d=hand.distanceTo(knee.clone().lerp(hip,along))
              assert.ok(d>.11+.035*along,'knee at '+power+' + '+i/8)
            }
          }
        }
      }
    }
  }
})
