import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PerspectiveCamera, Vector3 } from 'three'
import { Round } from '../src/game/round.js'
import { Grove, Timber } from '../src/game/grove.js'
import { random } from '../src/game/course.js'
import { RADIUS } from '../src/game/physics.js'
import { cameraPose } from '../src/render/director.js'

const conditions={wind:'breezy',ground:'normal',green:'normal',seed:3}

function lie(r,x,z){
  r.origin.set(x,r.course.height(x,z)+RADIUS,z)
  r.strokes=1
  r.ball=null
  r.prepare()
  return r
}

test('from any lie the live camera stands above the turf and sees the ball',()=>{
  const camera=new PerspectiveCamera(36,16/9,.05,2000),rand=random(515),p=new Vector3()
  let bunkers=0,shots=0
  for(let hole=1;hole<=18;hole++){
    const r=new Round(hole,conditions),c=r.course
    for(let tries=0,found=0;tries<4000&&found<9;tries++){
      const d=20+rand()*(c.length-20),x=c.center(d)+(rand()-.5)*70,surface=c.surface(x,-d)
      if(!['Bunker','Rough','Light Rough','Fairway'].includes(surface))continue
      // Look for sand first. Its lips are what gets in the way.
      if(tries<3000&&surface!=='Bunker')continue
      found++
      bunkers+=surface==='Bunker'
      lie(r,x,-d)
      if(r.putt)continue
      shots++
      const where=`hole ${hole} ${surface} ${x.toFixed(1)},${(-d).toFixed(1)}`
      cameraPose(camera,r)
      const eye=camera.position
      assert.ok(eye.y>c.height(eye.x,eye.z)+.25,'buried '+where)
      p.copy(r.origin).project(camera)
      assert.ok(Math.abs(p.x)<.7&&Math.abs(p.y)<1,`ball at ${p.x.toFixed(2)},${p.y.toFixed(2)} ${where}`)
      for(let j=1;j<40;j++){
        p.lerpVectors(eye,r.origin,j/40)
        assert.ok(p.y+.02>c.height(p.x,p.z),'hidden '+where)
      }
    }
  }
  assert.ok(bunkers>90,'too few bunkers: '+bunkers)
  assert.ok(shots>130)
})

// A square post, one unit tall.
function post(half){
  const position=[],index=[]
  for(const y of [0,1])for(const [x,z] of [[-1,-1],[1,-1],[1,1],[-1,1]])position.push(x*half,y,z*half)
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    index.push(i,j,i+4,j,j+4,i+4)
  }
  return new Timber({position:Float32Array.from(position),index:Uint16Array.from(index),sprigs:new Float32Array()})
}

test('a trunk behind the player is walked around, once for each lie',()=>{
  const r=new Round(2,conditions),camera=new PerspectiveCamera(36,16/9,.05,2000)
  const c=r.course,d=c.length*.45,x=c.center(d)
  lie(r,x,-d)
  cameraPose(camera,r)
  const plain=camera.position.clone()
  const middle=plain.clone().lerp(r.origin,.42)
  middle.x-=.18*Math.cos(r.aim)
  middle.z-=.18*Math.sin(r.aim)
  r.plant(new Grove([post(.03)],[{x:middle.x,y:c.height(middle.x,middle.z)-.3,z:middle.z,row:0,across:8,tall:9,yaw:.4,side:1}]))
  // The choice belongs to the lie, so it is made again for the next one.
  lie(r,x+.01,-d)
  const grove=r.day.grove,chest=new Vector3(r.origin.x-.45*Math.cos(r.aim),r.origin.y+1.35,r.origin.z-.45*Math.sin(r.aim))
  assert.ok(grove.blocked(plain,chest)>.3)
  cameraPose(camera,r)
  assert.ok(camera.position.distanceTo(plain)>.4)
  assert.equal(grove.blocked(camera.position,chest),0)
  assert.equal(grove.blocked(camera.position,r.origin.clone().setY(r.origin.y+.1)),0)
  const seen=r.origin.clone().project(camera)
  assert.ok(Math.abs(seen.x)<.35&&Math.abs(seen.y)<1)
  const at=camera.position.clone()
  r.aim+=.02
  cameraPose(camera,r)
  assert.ok(at.distanceTo(camera.position)<.2,'the camera must not jump while the player aims')
})

test('every tree is one closed skin that goes on into the ground',()=>{
  const read=name=>readFileSync(new URL('../public/assets/'+name,import.meta.url))
  const table=JSON.parse(read('grove.json')),bin=read('grove.bin')
  const data=bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.length)
  for(const [name,t] of Object.entries(table)){
    const p=new Int16Array(data,t.position,t.vertices*3),index=new Uint16Array(data,t.index,t.triangles*3)
    const y=i=>p[i*3+1]/32767*1.2
    assert.ok(t.triangles>6000&&t.vertices<65536,name)
    const edges=new Set()
    for(let i=0;i<index.length;i+=3)for(let k=0;k<3;k++)edges.add(index[i+k]*65536+index[i+(k+1)%3])
    let open=0,above=0
    for(const e of edges){
      const a=Math.floor(e/65536),b=e%65536
      if(edges.has(b*65536+a))continue
      open++
      // Broken twigs may end open. The foot of the tree may not.
      if(Math.max(y(a),y(b))<.03&&Math.max(y(a),y(b))>-.06)above++
    }
    assert.ok(open/edges.size<.12,`${name}: ${open} of ${edges.size} edges are open`)
    assert.ok(name==='scrub'||above<=6,`${name}: ${above} open edges at the foot`)
    assert.ok(Math.min(...Array.from({length:t.vertices},(_,i)=>y(i)))<-.06,name)
  }
})
