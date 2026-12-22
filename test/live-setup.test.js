import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Quaternion,Scene,Texture,Vector3} from 'three'
import {buildPlayer,Golfer} from '../src/render/golfer.js'
import {LiveStroke} from '../src/render/stroke.js'
import {Footwork,lean} from '../src/render/footwork.js'
import {playedPose} from '../src/render/swing.js'
import {enliven} from '../src/render/life.js'
import {clearTrunk} from '../src/render/ribs.js'
import {ballAhead} from '../src/render/stance.js'
import {clubs,RADIUS} from '../src/game/physics.js'
import {Round} from '../src/game/round.js'

const source=new URL('../public/assets/',import.meta.url)
const rig=JSON.parse(readFileSync(new URL('player.json',source)))
const bin=readFileSync(new URL('player.bin',source))
const asset=buildPlayer(rig,bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),new Texture())
const pivot=n=>new Vector3(...rig.pivots[rig.names.indexOf(n)])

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

// Everything measured along the line of play, in the root's own space, where
// the ball lies at zero and the target is ahead.
function film(r,{setup=true}={}){
  const actor=new Golfer(new Scene(),asset),hand=new LiveStroke(),feet=new Footwork(),rows=[]
  const step=()=>{
    r.tick(1/60)
    const h=r.course.height(r.origin.x,r.origin.z)
    const pose=hand.pose(r,r.swingTime,h)??playedPose(r,r.swingTime,h,1)
    enliven(pose,r,{live:true,ball:r.ball?r.current:null,root:actor.root})
    if(setup)feet.update(pose,r,h,2.2)
    actor.update(r.origin,r.aim,r.club,r.type,hand.clock(r.swingTime),r.power,h,pose,r.course)
    actor.root.updateMatrixWorld(true)
    const at=n=>actor.root.worldToLocal(new Vector3().setFromMatrixPosition(actor.bones[n].matrixWorld))
    // How deep either forearm's bone lies behind the surface of the shirt.
    let inside=-1
    for(const s of ['L','R']){
      const elbow=new Vector3().setFromMatrixPosition(actor.bones['lower'+s].matrixWorld),wrist=new Vector3().setFromMatrixPosition(actor.bones['hand'+s].matrixWorld)
      for(let k=0;k<=8;k++){
        const q=actor.bones.torso.worldToLocal(elbow.clone().lerp(wrist,k/8)).add(pivot('torso'))
        if(q.y<1.12||q.y>1.42)continue
        const l=Math.hypot(q.x/.15,(q.z-.028)/.105)
        inside=Math.max(inside,(1-l)*Math.hypot(q.x,q.z-.028)/Math.max(l,.05))
      }
    }
    rows.push({state:r.state,t:r.state==='aim'?r.elapsed:r.swingTime,left:at('footL'),right:at('footR'),pelvis:at('pelvis'),head:at('head'),grip:pose.grip.clone(),shaft:pose.shaft.clone().normalize(),inside})
  }
  for(let i=0;i<2.4*60;i++)step()
  r.begin()
  for(let i=0;i<.86*60;i++)step()
  r.release(0,0)
  while(r.state==='swing'||r.state==='flight'&&r.swingTime<1.2)step()
  return rows
}
const address=rows=>rows.filter(w=>w.state==='aim').at(-1)
// How far ahead of the middle of the stance the ball lies.
const ahead=w=>-(w.left.x+w.right.x)/2

test('the ball lies further forward the longer the club',()=>{
  const at=index=>ballAhead(clubs[index],'Full')
  for(let i=1;i<13;i++)assert.ok(at(i)<=at(i-1),clubs[i].name)
  assert.ok(at(0)>.18&&at(12)<.02)
  // A chip is struck down on, a splash slides under.
  assert.ok(ballAhead(clubs[12],'Chip')<0&&ballAhead(clubs[12],'Splash')>.05)
})

const drive=film(new Round(2,{seed:3}))
test('a driver is set up off the leading heel with the head behind the ball',()=>{
  const w=address(drive)
  assert.ok(ahead(w)>.16&&ahead(w)<.24,ahead(w))
  assert.ok(w.left.x>.05&&w.left.x<.2,'the leading ankle is just ahead of the ball')
  assert.ok(w.head.x<-.12,'the head is behind the ball')
  const impact=drive.filter(w=>w.state==='swing').at(-1)
  assert.ok(impact.head.x<-.1,'and stays there through impact')
  assert.ok(impact.pelvis.x>w.pelvis.x+.08,'while the hips have moved on')
})

test('an iron stands between the driver and a wedge',()=>{
  const [iron,wedge]=[150,80].map(d=>ahead(address(film(place(new Round(2,{seed:3}),'Fairway',d)))))
  assert.ok(iron>wedge+.015&&iron<.12,iron)
  assert.ok(Math.abs(wedge)<.03,wedge)
})

test('the club still reaches the ball where the film had it',()=>{
  // The figure moves, but at address and at impact the hands do not.
  const plain=film(new Round(2,{seed:3}),{setup:false})
  const a=address(drive),b=address(plain)
  assert.ok(a.grip.distanceTo(b.grip)<.012,a.grip.distanceTo(b.grip))
  const hit=rows=>rows.filter(w=>w.state==='swing').at(-1)
  assert.ok(hit(drive).grip.distanceTo(hit(plain).grip)<.02,hit(drive).grip.distanceTo(hit(plain).grip))
  assert.ok(hit(drive).shaft.distanceTo(hit(plain).shaft)<1e-6)
})

test('no forearm passes through the shirt from address to impact',()=>{
  for(const [lie,d] of [[],['Fairway',220],['Fairway',150],['Fairway',80]]){
    const rows=lie?film(place(new Round(2,{seed:3}),lie,d)):drive
    // The bone runs four centimetres under the skin.
    for(const w of rows)if(w.state!=='flight')assert.ok(w.inside<-.04,`${lie??'tee'} ${d??''} ${w.state} ${w.t.toFixed(2)} ${w.inside.toFixed(3)}`)
  }
})

test('an elbow inside the ribs turns out without changing the length of the arm',()=>{
  const pose={pelvis:new Vector3(0,.95,0),torsoQ:new Quaternion(),hipQ:new Quaternion()}
  const shoulder=new Vector3(.19,1.43,.02),wrist=new Vector3(.12,1.0,.32),elbow=new Vector3(.1,1.2,.09)
  const upper=elbow.distanceTo(shoulder),lower=elbow.distanceTo(wrist),was=elbow.clone()
  clearTrunk(1,shoulder,elbow,wrist,pose)
  assert.ok(elbow.distanceTo(was)>.02)
  assert.ok(Math.abs(elbow.distanceTo(shoulder)-upper)<1e-9&&Math.abs(elbow.distanceTo(wrist)-lower)<1e-9)
  // One that is already clear stays where it is.
  const free=new Vector3(.36,1.22,.2),still=free.clone()
  clearTrunk(1,shoulder,free,new Vector3(.3,1.05,.42),pose)
  assert.ok(free.distanceTo(still)<1e-9)
})

test('hips and shoulders follow the line of the feet on a hill',()=>{
  const pose=(climb,t=-.6)=>{
    const level={stance:.28,reach:.8,pelvis:new Vector3(0,.93,0),grip:new Vector3(0,.8,.4),hipQ:new Quaternion(),torsoQ:new Quaternion(),neckQ:new Quaternion(),headQ:new Quaternion()}
    const r={origin:new Vector3(),aim:0,swingTime:t,course:{height:(x,z)=>-z*climb}}
    return lean(level,r,0)
  }
  // A player with an aim of zero faces +x and plays towards -z.
  // In root space the target is at +x.
  const tip=p=>{
    const across=new Vector3(1,0,0).applyQuaternion(p.torsoQ)
    return Math.atan2(across.y,across.x)*180/Math.PI
  }
  assert.ok(Math.abs(tip(pose(0)))<1e-6)
  assert.ok(tip(pose(.2))>4&&tip(pose(.2))<9)
  assert.ok(tip(pose(-.2))<-4)
  assert.ok(Math.abs(tip(pose(.2))+tip(pose(-.2)))<1e-6)
  // However steep the bank, nobody lies down on it, and the finish is upright.
  assert.ok(tip(pose(2))<9)
  assert.ok(Math.abs(tip(pose(.2,1.2)))<1e-6)
})
