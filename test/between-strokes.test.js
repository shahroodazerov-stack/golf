import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PerspectiveCamera,Scene,Texture,Vector3} from 'three'
import {buildPlayer,Golfer} from '../src/render/golfer.js'
import {LiveStroke} from '../src/render/stroke.js'
import {Footwork,STEP_IN,lean} from '../src/render/footwork.js'
import {CUT,Moments} from '../src/render/moments.js'
import {playedPose} from '../src/render/swing.js'
import {enliven} from '../src/render/life.js'
import {Round} from '../src/game/round.js'
import {RADIUS} from '../src/game/physics.js'

const source=new URL('../public/assets/',import.meta.url)
const rig=JSON.parse(readFileSync(new URL('player.json',source)))
const bin=readFileSync(new URL('player.bin',source))
const asset=buildPlayer(rig,bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),new Texture())
const names=['pelvis','head','handL','handR','footL','footR','shinL','shinR','lowerL','lowerR']

// Put the ball on the first gentle lie of a kind at about this distance.
function place(r,lie,d){
  const c=r.course
  for(let k=0;k<9000;k++,d*=1.0004){
    const a=k*2.399963,x=c.pin.x+d*Math.cos(a),z=c.pin.z+d*Math.sin(a)
    if(c.surface(x,z)!==lie||c.normal(x,z).y<.96)continue
    r.origin.set(x,c.height(x,z)+RADIUS,z)
    r.strokes=1
    r.prepare()
    return r
  }
  assert.fail('no '+lie)
}

function film(r,{charge=.86,after=4.6,wait=2.2}={}){
  const actor=new Golfer(new Scene(),asset),hand=new LiveStroke(),feet=new Footwork(),rows=[]
  const step=()=>{
    r.tick(1/60)
    const h=r.course.height(r.origin.x,r.origin.z)
    const pose=hand.pose(r,r.swingTime,h)??playedPose(r,r.swingTime,h,1)
    enliven(pose,r,{live:true,ball:r.ball?r.current:null,root:actor.root})
    feet.update(pose,r,h,2.2)
    actor.update(r.origin,r.aim,r.club,r.type,hand.clock(r.swingTime),r.power,h,pose,r.course)
    actor.root.updateMatrixWorld(true)
    const at=Object.fromEntries(names.map(n=>[n,new Vector3().setFromMatrixPosition(actor.bones[n].matrixWorld)]))
    const soles=['L','R'].flatMap(s=>[-.045,.165].map(z=>{
      const p=actor.bones['foot'+s].localToWorld(new Vector3(0,-.078,z))
      return {p,gap:p.y-r.course.height(p.x,p.z)}
    }))
    rows.push({state:r.state,t:r.state==='aim'?r.elapsed:r.swingTime,at,soles})
  }
  for(let i=0;i<wait*60;i++)step()
  r.begin()
  for(let i=0;i<charge*60;i++)step()
  r.release(0,0)
  while(r.state==='swing'||r.state==='flight'&&r.swingTime<after)step()
  return rows
}
const jolt=(rows,i,n)=>rows[i+1].at[n].clone().add(rows[i-1].at[n]).addScaledVector(rows[i].at[n],-2).length()*3600

for(const [name,lie,d,options,hole=2] of [['a drive'],['an iron','Fairway',162],['a short wedge','Fairway',50,{charge:.6}],
  ['an iron above the feet on a downslope','Rough',110,{},3],['a nine iron at three quarters','Rough',120,{},9],['a wedge on a steep rise','Rough',75,{},13]])
test('from the walk in to the finish of '+name+' no joint jumps and no planted shoe slides',()=>{
  const r=new Round(hole,{seed:3})
  if(lie)place(r,lie,d)
  const rows=film(r,options)
  for(let i=1;i<rows.length-1;i++){
    const {state,t}=rows[i]
    if(state==='swing'||t>-.75&&t<.6&&state!=='aim')continue
    // The film itself whips the hands down after the finish.
    for(const n of names)assert.ok(jolt(rows,i,n)<(/hand|lower/.test(n)?115:85),`${n} ${jolt(rows,i,n).toFixed(0)} m/s² in ${state} at ${t.toFixed(2)}`)
    for(let k=0;k<4;k++){
      const a=rows[i-1].soles[k],b=rows[i].soles[k]
      if(a.gap<.002&&b.gap<.002)assert.ok(Math.hypot(a.p.x-b.p.x,a.p.z-b.p.z)*60<1.2,`sole ${k} slides in ${state} at ${t.toFixed(2)}`)
    }
  }
})

test('the player walks into the measured address and stands up after the shot',()=>{
  const r=new Round(2,{seed:3}),actor=new Golfer(new Scene(),asset),feet=new Footwork()
  const h=r.course.height(r.origin.x,r.origin.z),joints=[]
  const stand=()=>{
    const pose=playedPose(r,-1,h,1)
    feet.update(pose,r,h,2.2)
    actor.update(r.origin,r.aim,r.club,r.type,-1,r.power,h,pose,r.course)
    actor.root.updateMatrixWorld(true)
    return names.map(n=>new Vector3().setFromMatrixPosition(actor.bones[n].matrixWorld))
  }
  joints.push(stand())
  r.time=STEP_IN-1e-6
  joints.push(stand())
  r.time=STEP_IN+.1
  joints.push(stand())
  // The walk begins upright, behind the ball, and ends without a seam.
  assert.ok(joints[0][1].y-joints[2][1].y>.12)
  assert.ok(joints[0][0].distanceTo(joints[2][0])>.25)
  joints[1].forEach((p,i)=>assert.ok(p.distanceTo(joints[2][i])<.004,names[i]))

  const rows=film(new Round(2,{seed:3}))
  const finish=rows.find(w=>w.t>1.5&&w.state==='flight'),last=rows.at(-1)
  const spread=w=>w.at.footL.distanceTo(w.at.footR)
  assert.ok(spread(finish)>.6&&spread(last)<.36)
  assert.ok(last.at.head.y-finish.at.head.y>.03)
  for(const {gap} of last.soles)assert.ok(Math.abs(gap)<.02,'both shoes stand flat')
})

test('an early swing hurries the walk instead of cutting it short',()=>{
  const rows=film(new Round(2,{seed:3}),{wait:.25,after:.1})
  for(let i=2;i<rows.length;i++){
    if(rows[i].t>-.12&&rows[i].state!=='aim')break
    for(const n of ['pelvis','footL','footR'])assert.ok(rows[i].at[n].distanceTo(rows[i-1].at[n])<.12,`${n} at ${rows[i].t.toFixed(2)}`)
  }
})

test('the result decides what the player shows, and only in live play',()=>{
  const r=place(new Round(2,{seed:3}),'Green',4)
  const says=(phase,strokes,distance,type='Putt')=>{
    r.ball={phase}
    r.strokes=strokes
    r.type=type
    r.scores=[]
    if(phase==='holed')r.scores[r.hole-1]=strokes
    const d=r.course.pin.clone()
    r.origin.set(d.x+distance,d.y,d.z)
    return r.feeling()
  }
  const {par}=r.course
  assert.equal(says('holed',par-1,3),'fist')
  assert.equal(says('holed',par-1,.5),'wave')
  assert.equal(says('holed',par,1),'wave')
  assert.equal(says('holed',par,9),'fist')
  assert.equal(says('holed',par,20,'Chip'),'fist')
  assert.equal(says('holed',par+1,1),'rue')
  assert.equal(says('rest',3,2),'rue')
  assert.equal(says('rest',3,9),null)
  assert.equal(says('rest',2,150,'Full'),null)
  assert.equal(says('penalty',3,150,'Full'),'rue')
  // Without weather and lies there is no live round.
  const plain=place(new Round(2),'Green',2)
  plain.begin()
  plain.release(0,0)
  for(let i=0;i<60*30&&plain.state!=='result';i++)plain.tick(1/60)
  assert.equal(plain.moment,null)
  assert.equal(plain.pause===2||plain.pause===4.5,true)
})

test('every reaction keeps the player in the picture and the lens clear of the ground',()=>{
  const sun=new Vector3(.6,.4,.5).normalize(),camera=new PerspectiveCamera(36,16/9,.1,900)
  for(const hole of [1,7,8,14,18])for(const kind of ['fist','wave','rue']){
    const r=place(new Round(hole,{seed:3}),'Green',4),moments=new Moments()
    r.moment=kind
    r.ball={phase:'rest',time:3}
    r.state='result'
    r.elapsed=CUT-.01
    assert.equal(moments.update(r,camera,sun),null)
    for(const late of [.4,1.2,2.2,3.1]){
      r.elapsed=CUT+late
      const pose=moments.update(r,camera,sun),c=r.course
      const head=pose.origin.clone().add(new Vector3(0,1.45,0)).project(camera)
      assert.ok(Math.abs(head.x)<.75&&head.y>-.2&&head.y<1.1&&head.z<1,`${kind} on ${hole}: ${head.toArray().map(v=>v.toFixed(2))}`)
      for(let k=0;k<20;k++){
        const p=camera.position.clone().lerp(pose.origin.clone().add(new Vector3(0,1.3,0)),k/20)
        assert.ok(p.y>c.height(p.x,p.z)+.2,`${kind} on ${hole}: a bank is in the way`)
      }
      assert.ok(Math.abs(pose.origin.y-c.height(pose.origin.x,pose.origin.z))<1e-9)
    }
  }
})

test('the hips follow shoes that stand below the ball',()=>{
  const r=place(new Round(3,{seed:3}),'Rough',110),h=r.course.height(r.origin.x,r.origin.z)
  assert.ok(r.slope.above>.1)
  const flat={...r,origin:r.origin,aim:r.aim,course:{height:()=>h}}
  const [level,slope]=[flat,r].map(on=>lean(playedPose(r,-1,h,1),on,h))
  const plain=playedPose(r,-1,h,1)
  assert.equal(level.pelvis.y,plain.pelvis.y)
  assert.ok(plain.pelvis.y-slope.pelvis.y>.03&&plain.pelvis.y-slope.pelvis.y<.2)
  // The hands stay with the ball.
  assert.ok(Math.abs(slope.grip.y-plain.grip.y)<.01)
})

test('the club comes down round the shoulders after a wood or a short iron',()=>{
  for(const [club,charge] of [[1,.5],[1,.7],[0,.6],[3,.4],[4,.4]]){
    const r=place(new Round(2,{seed:4}),'Fairway',170)
    r.changeClub(club-r.club.index)
    const rows=film(r,{charge})
    // On the straight way down the left elbow of the woods flipped with 400.
    for(let i=1;i<rows.length-1;i++)if(rows[i].t>1.2&&rows[i].state!=='aim'&&rows[i].state!=='charge')for(const n of ['lowerL','lowerR','handL','handR']){
      assert.ok(jolt(rows,i,n)<115,`${r.club.name} ${charge}: ${n} ${jolt(rows,i,n).toFixed(0)} m/s² at ${rows[i].t.toFixed(2)}`)
    }
  }
})
