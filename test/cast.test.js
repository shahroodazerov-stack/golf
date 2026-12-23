import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {random} from '../src/game/course.js'
import {people} from '../src/render/gallery.js'
import {readCast,packing} from '../src/render/cast.js'
import {castBones} from '../src/render/castFigure.js'
import {outfits,outfitFor,faceFor} from '../src/render/wardrobe.js'
import {spectatorGeometry} from '../src/render/spectatorGeometry.js'
import {portraitLimit} from '../src/render/spectatorLOD.js'
import {rests} from '../src/render/spectatorMotion.js'
import {crowdCaster} from '../src/render/shade.js'

const asset=name=>readFileSync(new URL('../public/assets/'+name,import.meta.url))
const cast=readCast(Uint8Array.from(asset('cast.bin')).buffer)
cast.atlas={colour:new T.Texture(),relief:new T.Texture()}
const model={...JSON.parse(asset('fan.json')),cast}
const texels=3*castBones

test('ten dressed people keep sound joints, weights and seams at three levels',()=>{
  assert.deepEqual(cast.people.map(p=>[p.name,!!p.woman]),outfits.map(o=>[o.name,!!o.woman]))
  for(const {name,geometries,joints} of cast.people){
    const size=geometries.map(g=>g.index.count/3)
    assert.ok(size[0]<8500 && size[1]<.3*size[0] && size[2]<.25*size[1],`${name} ${size}`)
    for(const g of geometries){
      const {position,normal,uv,joints:joint,grip}=g.attributes,box=new T.Box3().setFromBufferAttribute(position)
      assert.ok(box.min.y>-.03 && box.min.y<.03,name)
      assert.ok(box.max.y>1.6 && box.max.y<1.95,name)
      assert.ok(joints.skull[1]<box.max.y && joints.ankle[1]>0)
      for(let i=0;i<position.count;i++){
        // The fourth weight is the rest of three. Hair grows in its place.
        const sum=grip.array.slice(i*4,i*4+3).reduce((a,b)=>a+b,0)
        assert.ok(sum>0&&sum<=256,`${name} weights ${sum}`)
        for(let k=0;k<4;k++)assert.ok(joint.array[i*4+k]%packing<castBones)
        assert.ok(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>.8)
        assert.ok(uv.getX(i)>=0 && uv.getX(i)<=1 && uv.getY(i)>=0 && uv.getY(i)<=1)
      }
      for(const i of g.index.array)assert.ok(i<position.count)
    }
  }
})

function gallery(items,{shadow=false,level=.75}={}){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,16/9,.05,800)
  const time={value:4.1},cheer={value:level,target:{value:new T.Vector3(0,0,0)}}
  people(scene,items.map(p=>({y:0,yaw:0,...p})),model,random(549),time,cheer,shadow)
  scene.updateMatrixWorld()
  const [group]=scene.children
  const pan=(x,z,y=1)=>{
    camera.position.set(x,y,z)
    camera.updateMatrixWorld()
    group.update(camera)
    return group.children.filter(m=>m.count)
  }
  return {pan,group,time,cheer}
}
function pose(mesh){
  const shader={...T.ShaderLib.lambert,uniforms:{}}
  mesh.material.onBeforeCompile(shader)
  mesh.onBeforeRender()
  return shader.uniforms.fanPose.value.image.data
}
const worn=mesh=>['trousers','complexion','hat','wardrobe','motion','look']
  .map(name=>Array.from(mesh.geometry.attributes[name].array.slice(0,4)))
  .concat([Array.from(mesh.instanceColor.array.slice(0,3))])

test('hair thins out over the skin beside it and no other skin grows any',()=>{
  for(const {name,geometries:[g],joints} of cast.people){
    const {position:p,joints:j,grip}=g.attributes
    let hairline=0,bald=0
    for(let i=0;i<p.count;i++)if(Math.floor(j.array[i*4]/packing)===0){
      const growth=grip.array[i*4+3]/255
      if(growth>.1&&growth<.9)hairline++
      if(p.getY(i)<joints.neck[1]-.12){bald++;assert.equal(growth,0,`${name} hair on the body`)}
    }
    assert.ok(hairline>20&&bald>200,`${name} ${hairline} ${bald}`)
  }
})

test('a cap closes on its band and both eyes carry their own drawing',()=>{
  for(const {name,geometries:[g],joints} of cast.people){
    const {position:p,uv,joints:j}=g.attributes,eyes=[],side=[]
    for(let i=0;i<p.count;i++){
      const part=Math.floor(j.array[i*4]/packing),x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      if(part===12)eyes.push([x,uv.getX(i),uv.getY(i)])
      // The old peak hung down like a wall in front of the temples.
      if(part===5&&Math.abs(x)>.07&&z>joints.skull[2]&&z<joints.skull[2]+.05)side.push(y)
    }
    assert.ok(eyes.some(e=>e[0]>0)&&eyes.some(e=>e[0]<0),name)
    assert.ok(eyes.some(e=>Math.hypot(e[1]-.5,e[2]-.5)<.12),`${name} looks nowhere`)
    assert.ok(Math.min(...side)>joints.skull[1]+.055,`${name} peak at ${Math.min(...side)-joints.skull[1]}`)
  }
})

test('stepping back changes the figure but nothing the person wears or does',()=>{
  const {pan,time}=gallery([{x:0,z:0,style:{height:1}}])
  const seen=[5,25,55].map(z=>{
    const shown=pan(0,z)
    assert.equal(shown.length,1,`one figure at ${z} m`)
    return [shown[0].geometry.index.count/3,worn(shown[0]),shown[0]]
  })
  for(let i=1;i<3;i++){
    assert.ok(seen[i][0]<.3*seen[i-1][0],'each step back is plainer')
    assert.deepEqual(seen[i][1],seen[0][1])
  }
  // Farther still, everybody shares a single draw of the plain figure.
  const [far]=pan(0,90)
  assert.equal(far.geometry.index.count,spectatorGeometry(model).index.count)
  assert.deepEqual(worn(far),seen[0][1])
  const [near]=pan(0,5),before=pose(near).slice()
  time.value+=.3
  assert.notDeepEqual(pose(near),before)
  time.value=4.1
  assert.deepEqual(pose(near),before)
})

test('the nearest people are the finest, and casters behind the lens stay in the shadow pass',()=>{
  const items=Array.from({length:portraitLimit+8},(_,i)=>({x:(i%8-3.5)*.7,z:Math.floor(i/8)}))
  items.push({x:120,z:0})
  for(const shadow of [true,false]){
    const {pan,group}=gallery(items,{shadow})
    const finest=new Set(cast.people.map(p=>p.geometries[0].index.count))
    const shown=pan(0,9),fine=shown.filter(m=>finest.has(m.geometry.index.count))
    const total=list=>list.reduce((sum,m)=>sum+m.count,0)
    assert.equal(total(fine),portraitLimit)
    assert.equal(total(shown),items.length-(shadow?0:1))
    for(const mesh of fine)for(let i=0;i<mesh.count;i++)assert.ok(mesh.instanceMatrix.array[i*16+14]>=1)
    for(const mesh of shown){
      if(!shadow)continue
      const depth={...T.ShaderLib.depth,uniforms:{}}
      mesh.customDepthMaterial.onBeforeCompile(depth)
      mesh.onBeforeShadow()
      const {value}=depth.uniforms.fanPose,version=value.version
      pose(mesh)
      assert.equal(value.version,version,'one pose serves shadow and picture')
    }
    pan(60,2)
    assert.equal(total(group.children.filter(m=>m.visible)),shadow?items.length:0)
  }
})

test('a figure fits the attributes every WebGL 2 device offers and shares one program',()=>{
  const {pan}=gallery([...Array(60)].map((_,i)=>({x:(i%10-4.5)*.7,z:-Math.floor(i/10)})))
  const slots=a=>a.isInstancedBufferAttribute&&a.itemSize===16?4:1,keys=new Set()
  for(const mesh of [...pan(0,9),...pan(0,90)]){
    const used=Object.values(mesh.geometry.attributes).reduce((n,a)=>n+slots(a),0)+slots(mesh.instanceMatrix)+1
    assert.ok(used<=(mesh.geometry.attributes.joints?16:15),`${used} attributes`)
    if(mesh.geometry.attributes.joints)keys.add(mesh.material.customProgramCacheKey())
  }
  assert.equal(keys.size,1)
})

// Follow a point of the bind pose through a bone of the pose texture.
const move=(data,who,bone,p)=>{
  const m=data.subarray((who*texels+bone*3)*4)
  return new T.Vector3(...[0,4,8].map(r=>m[r]*p.x+m[r+1]*p.y+m[r+2]*p.z+m[r+3]))
}
test('legs, arms and shoes hold together standing, seated and cheering',()=>{
  for(const seated of [false,true]){
    const {pan,time,cheer}=gallery([...Array(40)].map((_,i)=>({x:(i%8-3.5)*.7,z:-Math.floor(i/8),seated})))
    for(const level of [0,.4,1]){
      cheer.value=level
      time.value+=.21
      for(const mesh of pan(0,8)){
        const person=cast.people.find(p=>p.geometries.some(g=>g.index.count===mesh.geometry.index.count))
        const data=pose(mesh),{joints:J}=person
        for(let i=0;i<mesh.count;i++)for(const s of [1,-1]){
          const at=(bone,p)=>move(data,i,bone,new T.Vector3(p[0]*s,p[1],p[2]))
          const arm=s>0?2:5,leg=s>0?9:12
          const meets=(a,b,p,what)=>assert.ok(at(a,p).distanceTo(at(b,p))<.004,`${person.name} ${what} ${seated} ${level}`)
          meets(arm,arm+1,J.elbow,'elbow')
          meets(arm+1,arm+2,J.wrist,'wrist')
          meets(leg,leg+1,J.knee,'knee')
          meets(leg+1,leg+2,J.ankle,'ankle')
          meets(8,leg,J.hip,'hip')
          assert.ok(Math.abs(at(leg+2,J.ankle).y-J.ankle[1])<.004,'the shoe stays on the ground')
          if(seated)assert.ok(at(leg,J.knee).z>at(leg,J.hip).z+.25,'the thigh reaches forward')
        }
      }
    }
  }
})

test('clothes agree with the film and with sitting down',()=>{
  const detail=random(91),pickMany=(style,seated)=>Array.from({length:300},()=>outfits[outfitFor(style,seated,detail)])
  const free=pickMany({},false)
  assert.equal(new Set(free.map(o=>o.name)).size,outfits.length)
  assert.ok(pickMany({},true).every(o=>o.hem<2),'nobody sits in the dress')
  assert.ok(pickMany({fitted:true},false).every(o=>o.woman))
  assert.ok(pickMany({hem:1},false).every(o=>o.hem===1))
  assert.ok(pickMany({sleeve:.95,fitted:false},false).every(o=>!o.woman && o.sleeve>.84))
  for(const faces of Object.values(cast.faces)){
    for(const f of faces)assert.ok(faces.indexOf(f)===faceFor(faces,f.tone,()=>0),'a known complexion finds its face')
    for(const {at} of faces)assert.ok(at.every(v=>v>-1 && v<1))
  }
})

test('a large crowd shares its movement between two frames and stays whole after a cut',()=>{
  const {pan,time}=gallery([...Array(90)].map((_,i)=>({x:i%15-7,z:-Math.floor(i/15)})))
  const [base,...others]=pan(0,90)
  assert.equal(others.length,0)
  assert.equal(base.count,90)
  assert.equal(base.geometry.index.count,spectatorGeometry(model).index.count)
  const size=4*3*8,poses=()=>{const data=pose(base);return Array.from({length:90},(_,i)=>data.slice(i*size,(i+1)*size).join())}
  let last=poses()
  const next=dt=>{time.value+=dt;const now=poses(),n=now.filter((p,i)=>p!==last[i]).length;last=now;return n}
  assert.equal(next(1/60),45)
  assert.equal(next(1/60),45)
  assert.equal(next(.5),90)
  // Both halves together are what a single pass would give, a frame apart.
  assert.equal(next(-.2),90)
})

test('hands go where a pocket, a cup, a telephone or binoculars are',()=>{
  const men=[0,1,2,3,4,5]
  for(const [name,rest] of Object.entries(rests)){
    const {pan,cheer}=gallery(men.map(i=>({x:i*.7-1.75,z:0,style:{rest,outfit:i,reaction:.4,height:1}})),{level:0})
    let first
    for(const level of [0,1]){
      cheer.value=level
      for(const mesh of pan(0,5)){
        const {joints:J,name:who}=cast.people.find(p=>p.geometries.some(g=>g.index.count===mesh.geometry.index.count))
        const data=pose(mesh),hand=new T.Vector3(...J.knuckle),palm=move(data,0,4,hand),eyes=move(data,0,1,new T.Vector3(0,J.skull[1]+.04,J.skull[2]+.09))
        if(level)continue
        // The trunk leans over one leg, so measure from the hip.
        const hip=move(data,0,9,new T.Vector3(...J.hip))
        if(name==='pockets')assert.ok(palm.y<.95&&palm.y>.72&&palm.x-hip.x<.13&&palm.x>hip.x,`${who} ${palm.x-hip.x}`)
        if(name==='cup'||name==='reading')assert.ok(palm.z>.22&&palm.y>.98&&palm.y<1.42,`${who} ${name} ${palm.toArray()}`)
        if(name==='binoculars')assert.ok(palm.distanceTo(eyes)<.16,`${who} ${palm.distanceTo(eyes)}`)
        first??=palm
      }
    }
    // Whoever holds something keeps holding it. Empty hands applaud.
    const [mesh]=pan(0,5),J=cast.people.find(p=>p.geometries.some(g=>g.index.count===mesh.geometry.index.count)).joints
    const moved=move(pose(mesh),0,4,new T.Vector3(...J.knuckle)).distanceTo(first)
    assert.ok(name==='pockets'?moved>.3:moved<.08,`${name} moved ${moved}`)
  }
})

test('some people carry something, in pieces that belong to one bone',()=>{
  for(const {geometries} of cast.people){
    const [near,middle,far]=geometries.map(g=>new Set(Array.from({length:g.attributes.position.count},(_,i)=>Math.floor(g.attributes.joints.getX(i)/packing))))
    for(const region of [8,9,10,11]){
      assert.ok(near.has(region)&&middle.has(region))
      assert.ok(!far.has(region))
    }
  }
  const {group}=gallery([...Array(400)].map((_,i)=>({x:i%20*.7-7,z:-Math.floor(i/20)})))
  const {motion,look}=group.children[0].geometry.attributes,count=n=>[...Array(400)].filter((_,i)=>Math.round(motion.getY(i)*10)/10===n&&motion.getY(i)>1).length
  assert.ok(count(rests.pockets)>40&&count(rests.cup)>15&&count(rests.reading)>8)
  const packs=[...Array(400)].filter((_,i)=>look.getW(i)>=2).length
  assert.ok(packs>25&&packs<90,`${packs} backpacks`)
})

test('every spectator throws a shadow from where they stand, turned to the sun',()=>{
  const {group}=gallery([{x:3,z:-4,y:1.2,style:{height:1}},{x:5,z:-4,y:1.2,seated:true,style:{height:1}}])
  const scene=group.parent
  scene.position.set(10,0,0)
  const crowd=crowdCaster(scene)
  assert.equal(crowd.count,2)
  let stage
  crowd.cast({render:s=>{stage=s}},null,new T.Vector3(.6,.8,0))
  const {person,position}=stage.children[0].geometry.attributes
  assert.deepEqual([person.getX(0),person.getZ(0)],[13,-4])
  assert.ok(Math.abs(person.getY(0)-1.2)<1e-6&&person.getY(1)<.9,'a seated person is lower')
  assert.ok(Math.abs(person.getW(0)-1)<1e-6)
  const top=Math.max(...Array.from({length:position.count},(_,i)=>position.getY(i)))
  assert.ok(Math.abs(top-1.83)<1e-6)
  crowd.dispose()
})
