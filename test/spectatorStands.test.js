import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {Course,random} from '../src/game/course.js'
import {Round} from '../src/game/round.js'
import {people} from '../src/render/gallery.js'
import {lowerSeats} from '../src/render/spectatorChairs.js'
import {Tracer} from '../src/render/guide.js'
import {backBank,fifteenthSeats,seatedStand,teeSeats} from '../src/render/spectatorStands.js'
import {seatDrop} from '../src/render/spectatorMotion.js'
import {grandstandCamera} from '../src/render/highlight.js'
import {aceCamera} from '../src/render/turn.js'

const v=(...a)=>new T.Vector3(...a)
const lens=()=>new T.PerspectiveCamera(36,16/9,.04,3000)
function project(camera,p){
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const q=p.clone().project(camera)
  return v(320+q.x*320,180-q.y*180,q.z)
}
function seats(plan){
  const scene=new T.Scene(),fans=[]
  const stand=seatedStand(scene,fans,random(82),plan,new T.MeshBasicMaterial())
  scene.add(stand)
  return fans
}
function separated(fans,threshold){
  for(let i=0;i<fans.length;i++)for(let j=i+1;j<fans.length;j++){
    const a=fans[i],b=fans[j]
    assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>=threshold)
  }
}

test('the 15th gallery follows the bank, leaving the chip camera a clear view',()=>{
  const c=new Course(15),camera=lens()
  camera.position.set(c.turn+2.37,c.rise+1.46,-c.length-10.51)
  camera.lookAt(v(c.turn+1.38,c.rise+1.27,-c.length-6.07))
  camera.updateMatrixWorld()
  const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  for(let seed=0;seed<12;seed++){
    const fans=backBank(c,random(seed))
    assert.ok(fans.length>=80 && fans.length<=120)
    separated(fans,.55)
    for(const p of fans){
      assert.equal(p.y,c.height(p.x,p.z))
      assert.ok(c.green(p.x,-p.z)>1.24 && c.sand(p.x,-p.z)>.84)
      assert.equal(frustum.intersectsSphere(new T.Sphere(v(p.x,p.y+1.48,p.z),.5)),false)
    }
    const front=fans.slice(0,44)
    assert.ok(front.every((p,i)=>!i||p.x-front[i-1].x<.78))
  }
})

test('the two stands have clear stairs, staggered seats and both seated and standing observers',()=>{
  const plain=JSON.parse(readFileSync(new URL('../public/assets/fan.json',import.meta.url)))
  for(const spec of [teeSeats,fifteenthSeats(new Course(15))]){
    const fans=seats(spec)
    separated(fans,.58)
    assert.ok(fans.some(p=>!p.seated))
    assert.ok(fans.filter(p=>p.seated).length>fans.length*.62)
    const scene=new T.Scene()
    people(scene,fans,plain,random(7),{value:0},{value:1})
    const [crowd]=scene.children
    crowd.onBeforeRender()
    const {wardrobe,trousers}=crowd.geometry.attributes
    for(const [i,p] of fans.entries()){
      assert.equal(wardrobe.getY(i)>=2,p.seated)
      if(p.seated)assert.ok(trousers.getW(i)<=1)
      if(spec===teeSeats)assert.ok(Math.abs(p.x-spec.x)>spec.aisle*.5)
    }
    crowd.dispose()
  }
})

test('the camera pans from the aisle to seated heads behind the front rail',()=>{
  const r=new Round(17),camera=lens()
  camera.rotation.order='YXZ'
  const fans=seats(teeSeats)
  for(const [frame,min,max] of [[37734,0,3],[37841,3,7]]){
    aceCamera(camera,r,frame)
    const visible=fans.filter(p=>p.y===teeSeats.y && p.seated).filter(p=>{
      const q=project(camera,v(p.x,p.y+(1.71-seatDrop)*.94,p.z))
      return q.x>0 && q.x<640 && q.y>0 && q.y<110
    })
    assert.ok(visible.length>=min && visible.length<=max)
  }
})

test('the reverse tee angle holds through impact and keeps the swing clear of the gallery',()=>{
  const camera=lens(),course=new Course(17),fans=seats(teeSeats)
  const observer=fans.find(p=>p.style?.cap===0x182331)
  let start
  for(const [frame,x,y] of [[38058,300,331],[38112,300,331],[38168,302,314],[38186,303,312],[38230,302,314]]){
    grandstandCamera(camera,{course,replay:{frame}})
    const marker=project(camera,v(1.665,.094,0))
    assert.ok(Math.hypot(marker.x-x,marker.y-y)<6)
    if(frame===38058)start=marker
    if(frame===38112)assert.ok(start.equals(marker))
    const head=project(camera,v(observer.x,observer.y+1.83*observer.style.height,observer.z))
    assert.ok(head.x>440 && head.x<535 && head.y>253 && head.y<319)
    for(const fan of fans){
      const height=fan.style?.height??(fan.seated?1:1.064)
      const top=project(camera,v(fan.x,fan.y+height*(1.84-(fan.seated?seatDrop:0)),fan.z))
      if(top.x>183 && top.x<296 && top.z<1)assert.ok(top.y>333)
    }
  }
})

test('the under-stand camera clears all three rows of seats and their deck above the cup',()=>{
  const scene=new T.Scene(),course=new Course(17),camera=lens()
  const fans=[]
  const group=lowerSeats(scene,course,fans)
  group.updateMatrixWorld()
  assert.equal(group.visible,false)
  assert.ok(fans.every(p=>p.seated))
  // One batch per material of the chairs, then the planks and beams under them.
  const seats=group.children.filter(part=>part.isInstancedMesh),deck=group.children.filter(part=>!part.isInstancedMesh)
  assert.ok(seats.length>=2 && seats.every(batch=>batch.count===fans.length))
  assert.equal(deck.length,2)
  const rail=seats[0]
  const matrix=new T.Matrix4()
  const points=[]
  for(let seat=0;seat<rail.count;seat++){
    rail.getMatrixAt(seat,matrix)
    for(let i=0;i<rail.geometry.attributes.position.count;i++){
      points.push(v().fromBufferAttribute(rail.geometry.attributes.position,i).applyMatrix4(matrix).applyMatrix4(group.matrixWorld))
    }
  }
  for(const part of deck){
    const position=part.geometry.attributes.position
    for(let i=0;i<position.count;i++)points.push(v().fromBufferAttribute(position,i).applyMatrix4(part.matrixWorld))
  }
  for(const frame of [38320,38360,38410]){
    grandstandCamera(camera,{course,replay:{frame}})
    const cup=project(camera,course.pin)
    const projected=points.map(p=>p.clone().project(camera)).filter(q=>Math.abs(q.x)<1 && Math.abs(q.z)<1)
    const bottom=180-180*Math.min(...projected.map(q=>q.y))
    assert.ok(bottom>88 && bottom<155)
    assert.ok(bottom<cup.y-72)
  }
})

test('only the first 17th retake angle gets a thin tracer, always centred on the flight',()=>{
  const tracer=new Tracer(new T.Scene()),camera=lens()
  const replay={frame:38169,shot:{contact:37408,cut:37570},highlight:{scene:'retake'}}
  const r={course:new Course(17),hole:17,replay,type:'Full',state:'flight',ball:{time:1.9},
    trail:[v(0,.054,0),v(1,6,-21),v(2,18,-51)]}
  grandstandCamera(camera,r)
  const sample=()=>{
    tracer.update(r,camera)
    const ribbon=[]
    for(let i=0;i<r.trail.length;i++){
      const a=v().fromArray(tracer.vertices,i*6),b=v().fromArray(tracer.vertices,i*6+3)
      ribbon.push([a.distanceTo(b),tracer.colors[i*8+3]])
      assert.ok(a.lerp(b,.5).distanceTo(r.trail[i])<1e-5)
    }
    return ribbon
  }
  const retake=sample()
  replay.alternate=true
  const original=sample()
  replay.alternate=false
  replay.frame=38233
  assert.deepEqual(sample(),original)
  assert.ok(retake.every(([width,alpha],i)=>width<original[i][0] && alpha<original[i][1]))
})
