import {cullInstances} from './visibility.js'
import { smooth } from '../game/physics.js'
import * as T from 'three'
import { mergeGeometries,mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { random, secondPoint, GREEN_TURN } from '../game/course.js'
import { villa } from './villa.js'
import { cypress } from './cypress.js'
import { mesh, box } from './common.js'

const clothes=[0x132f57,0x244069,0xffffff,0xe7ecf3,0xb5cede,0x202028,0xc8443a,0xe9b5a4,0x1d795f,0x2382ad,0x808aa4,0x652746,0xddd6b1,0xf1f1ec]
const pants=[0x404956,0x968d74,0xe3d2b2,0xc9ad7d,0x30323a,0x18191b,0x7d8798,0xffffff]
const skins=[0xebb597,0x9a654c,0xc08966,0xdd9f73,0x634030,0xecbf9c]
const hair=[0x432e24,0x211e1b,0x78523a,0x31302c,0xa36a42,0xe9d1ad]
const pick=(a,rng)=>a[Math.floor(rng()*a.length)]

const fanTemplates=new WeakMap()
function fanGeometry(data) {
  if(fanTemplates.has(data))return fanTemplates.get(data).clone()
  const raw=new T.BufferGeometry()
  raw.setAttribute('position',new T.Float32BufferAttribute(data.v,3))
  raw.setIndex(data.f)
  raw.computeVertexNormals()
  const head=new T.SphereGeometry(1,8,4,0,Math.PI*2,0,Math.PI*.57)
  head.scale(.101,.108,.128)
  head.translate(0,1.739,.047)
  const brim=new T.SphereGeometry(1,8,4)
  brim.scale(.092,.011,.094)
  brim.translate(0,1.733,.162)
  raw.deleteAttribute('uv')
  head.deleteAttribute('uv')
  brim.deleteAttribute('uv')
  const geo=mergeGeometries([raw,head,brim]).toNonIndexed()
  const pos=geo.attributes.position
  const regions=[]
  for(let j=0;j<pos.count;j+=3) {
    let x=0,y=0,z=0
    for(let i=j;i<j+3;i++){
      x+=Math.abs(pos.getX(i))/3
      y+=pos.getY(i)/3
      z+=pos.getZ(i)/3
    }
    let label=0
    if(j>=data.f.length)label=6
    else if(y>1.564)label=y>1.77||z<.005?4:2
    else if(y>1.029||x>.204&&y>.72)label=x>.197&&y<1.301?2:0
    else if(y<.102)label=3
    else if(y<.557)label=5
    else label=1
    regions.push(label,label,label)
  }
  geo.setAttribute('region',new T.Float32BufferAttribute(regions,1))
  // Adjacent triangles can reuse a transformed vertex only when the
  // surface normal and the clothing region agree as well as the position.
  const indexed=mergeVertices(geo,1e-6)
  fanTemplates.set(data,indexed)
  return indexed.clone()
}

export async function loadFans(){
  const fetchPart=async name=>(await fetch(import.meta.env.BASE_URL+'assets/'+name+'.json')).json()
  return Promise.all([fetchPart('fan'),fetchPart('near')])
}

export function people(scene,items,model,rng,time,cheer,castShadow=false){
  if(!items.length)return
  const geo=fanGeometry(model)
  const material=new T.MeshLambertMaterial()
  const audience=new T.InstancedMesh(geo,material,items.length)
  const colors=[],faces=[],hats=[],motion=[]
  const dummy=new T.Object3D()
  const shade=new T.Color()
  items.forEach(({x,y,z,yaw},i)=>{
    const w=.83+rng()*.395,h=.846+rng()*.218
    dummy.position.set(x,y-.018,z)
    dummy.scale.set(w,h,w)
    dummy.rotation.set(0,yaw+.56*(rng()-.5),.074*(rng()-.5),'YXZ')
    dummy.updateMatrix()
    audience.setMatrixAt(i,dummy.matrix)
    audience.setColorAt(i,shade.set(pick(clothes,rng)))
    colors.push(...shade.set(pick(pants,rng)).toArray())
    faces.push(...shade.set(pick(skins,rng)).toArray())
    hats.push(...shade.set(pick(rng()<.59?clothes:hair,rng)).toArray())
    motion.push(rng()*6.283,rng(),rng(),rng())
  })
  for(const [key,value] of Object.entries({trousers:colors,faceColor:faces,hat:hats,motion})){
    geo.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(value),key==='motion'?4:3))
  }
  material.onBeforeCompile=s=>{
    s.uniforms.time=time
    s.uniforms.cheer=cheer
    s.vertexShader=`
      uniform float time;
      uniform float cheer;
      attribute float region;
      attribute vec3 trousers;
      attribute vec3 faceColor;
      attribute vec3 hat;
      attribute vec4 motion;
    `+s.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      if(region==1. || region==5.)vColor.rgb=trousers;
      if(region==2. || (region==5. && motion.z>.5))vColor.rgb=faceColor;
      if(region==3.)vColor.rgb=mix(trousers*.11,vec3(.81),step(.62,motion.y));
      if(region==4.)vColor.rgb=vec3(.033,.023,.017);
      if(region==6.)vColor.rgb=hat;
      float sunlit=smoothstep(25.,92.,-instanceMatrix[3].z);
      float light=mix(.13+.15*motion.z,.64+.24*motion.y,sunlit);
      vColor.rgb*=(.65+.22*position.y)*light;
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      if(region==6. && motion.w<.49)transformed=vec3(0.,1.73,.04);
      float phase=motion.x+time*(.7+motion.y);
      float upper=smoothstep(.72,1.68,position.y);
      transformed.x+=upper*.024*sin(phase);
      transformed.z+=upper*(.034*cos(phase*.61)+.027*motion.y);
      float arm=smoothstep(.161,.207,abs(position.x))*smoothstep(.72,1.04,position.y)*(1.-smoothstep(1.32,1.445,position.y));
      float raise=step(.48,motion.y)*(.39+.15*motion.z)+cheer*.62;
      transformed.z+=arm*(1.43-position.y)*raise;
      transformed.y+=arm*pow(max(0.,1.43-position.y),1.4)*raise*1.52;
      transformed.x-=arm*position.x*min(1.,raise)*(.75+.18*sin(phase*10.)*cheer);
      transformed.y+=cheer*.049*max(0.,sin(phase*5.));
    `)
  }
  audience.castShadow=castShadow
  audience.receiveShadow=true
  audience.frustumCulled=true
  cullInstances(audience,.56)
  scene.add(audience)
}

export function signage(w,h,draw) {
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  const ctx=canvas.getContext('2d')
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  draw(ctx,w,h)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return new T.MeshLambertMaterial({map,side:T.DoubleSide})
}

export function emblem(g,x,y,r){
  g.save()
  g.translate(x,y)
  g.beginPath()
  g.arc(0,0,r,0,2*Math.PI)
  g.clip()
  g.fillStyle='#fff'
  g.fillRect(-r,-r,2*r,2*r)
  for(let i=0;i<7;i++){
    g.beginPath()
    g.ellipse(-.48*r,-.99*r,r*1.42,r*(.14+i*.267),-.15,0,Math.PI)
    g.lineWidth=r*.10
    g.strokeStyle='#60b9d6'
    g.stroke()
  }
  g.restore()
}

function signTexture(c,marker=false) {
  return signage(384,marker?384:840,(g,w,h)=>{
    const grad=g.createLinearGradient(0,0,0,h)
    grad.addColorStop(0,'#69c5df')
    grad.addColorStop(1,'#188ebd')
    g.fillStyle=grad
    g.fillRect(0,0,w,h)
    const top=marker?160:102
    emblem(g,marker?190:95,top,marker?80:37)
    g.fillStyle='white'
    g.font='600 57px Arial'
    g.fillText('AT&T',marker?191:236,marker?289:102)
    if(!marker){
      g.font='bold 215px Arial'
      g.fillText(c.number,192,298)
      g.font='bold 36px Arial'
      g.fillText('PAR '+c.par,192,473)
      g.fillText((c.number===10?495:c.number===16?403:Math.round(c.yards))+' YARDS',192,520)
      g.fillStyle='#f5eee1'
      g.fillRect(0,589,w,251)
      g.fillStyle='#279dc2'
      g.beginPath();g.arc(192,729,96,0,Math.PI*2);g.fill()
      g.fillStyle='#1f4330'
      g.beginPath();g.ellipse(195,715,69,24,-.22,0,Math.PI*2);g.fill()
      g.fillRect(189,730,9,54)
      g.fillStyle='#ebe5ba'
      g.beginPath();g.ellipse(186,795,82,17,0,0,Math.PI*2);g.fill()
    }
  })
}

function hospitality(scene,c,x,d,width,levels=1) {
  const base=c.height(x,-d)
  const y=base+levels*3
  const wall=0xf1eee6
  box(scene,wall,x,base+levels*1.4-.35,-d,width,levels*3+.7,8)
  for(let l=0;l<levels;l++){
    box(scene,0x243743,x,base+1.8+3*l,-d+4.04,width-.4,1.89,.12)
    box(scene,wall,x,base+.7+3*l,-d+4.74,width+.55,.18,1.91)
  }
  for(let j=-width/2;j<=width/2;j+=2.5)box(scene,wall,x+j,base+levels*1.5,-d+4.18,.14,levels*3,.21)
  for(let side of [-1,1]){
    const roof=box(scene,wall,x,y+.61,-d+side*2.22,width+.5,.14,4.87)
    roof.rotation.x=side*.29
  }
}

// Spectators form two ropes behind the green. Limit dynamic shadows to
// this group so the low sun reaches the turf between the spectators.
function fifteenthGallery(scene,c,models,rng,far,time,cheer){
  const crowd=[]
  for(let j=0;j<3;j++){
    for(let i=0;i<45;i++){
      const u=-13.05+.653*i+rng()*.11
      const x=c.turn+u,d=c.length+10.33+.287*u-.014*u*u+.797*j+rng()*.34+2.16*smooth(2.62,.16,Math.abs(u-2.23))
      if(rng()<.09+j*.18||c.sand(x,d)<.8)continue
      crowd.push({x,y:c.height(x,-d),z:-d,yaw:-.125*u+.17})
    }
    for(let i=0;i<54;i++){
      const x=c.turn+19.29+j*.71+.44*rng(),d=c.length-27.7+.65*i
      if(rng()>.27)far.push({x,y:c.height(x,-d),z:-d,yaw:-1.46})
    }
    for(let i=0;i<92;i++){
      const x=c.turn-24.8-j*.71-rng()*.28,d=246+.664*i
      if(rng()>.21)far.push({x,y:c.height(x,-d),z:-d,yaw:1.4})
    }
    for(let i=0;i<75;i++){
      const x=c.turn-19.2+i*.64,d=c.length+29.28+j*.82+rng()*.57
      if(rng()>.17)far.push({x,y:c.height(x,-d),z:-d,yaw:.17})
    }
  }
  people(scene,crowd,models[1],rng,time,cheer,true)
  const structures=new T.Group()
  const white=0xf3f1ea,steel=0x9ba6ad,glass=0x424d57
  const board=standBoard()
  function pavilion(x,d,length,base){
    const frame=new T.Group()
    frame.position.set(x,base,-d)
    structures.add(frame)
    box(frame,white,-5,.34,0,10,4.26,length)
    box(frame,glass,-6,4.62,0,7.84,4.54,length-2)
    for(const side of [-1,1]){
      const roof=box(frame,white,-6+side*2.09,7.39,0,4.57,.17,length-1.34)
      roof.rotation.z=-side*.276
      box(frame,white,-6,6.92,side*(length*.5-1),7.92,.31,.09)
      for(let k=0;k<5;k++)box(frame,white,-6,7.13+k*.18,side*(length*.5-1),7.64-1.48*k,.21,.072)
      for(let i=0;i<5;i++)box(frame,white,-2.14-i*1.94,4.63,side*(length*.5-.98),.113,4.55,.11)
    }
    for(let i=0;i<=length;i++){
      const z=i-length/2
      if(i>0&&i<length&&i%3===1)box(frame,white,-2.07,4.63,z,.12,4.64,.12)
      box(frame,steel,-.08,3.019,z,.053,1.12,.056)
      if(rng()<.83)far.push({x:x-.51-rng()*.39,y:base+2.47,z:z-d,yaw:1.52})
    }
    for(const y of [2.62,3.55])box(frame,steel,-.08,y,0,.068,.063,length)
    for(const y of [3.78,4.57,6.83])box(frame,white,-2.05,y,0,.11,.078,length-2)
    const wall=mesh(scene,new T.PlaneGeometry(length,2.34),board,x+.017,base+1.23,-d)
    wall.rotation.y=Math.PI/2
  }
  pavilion(c.turn-22.7,319.1,32,-7.43)
  pavilion(c.turn-26.6,229.1,36,-6.77)
  grandstand(scene,far,rng,c.turn-17.71,c.rise-.54,-c.length+6.69,1.674,33.78,7,board)
  cypress(scene,c.turn+18.96,c.height(c.turn+18.96,-355.21),-355.21,14.3,6.2,151)
  for(const [u,v,w,k] of [[-12,40,9,0],[2,47,12,0],[14,41,17,1],[27,43,18,1],[-34,39,12,0]]){
    const x=c.turn+u,d=c.length+v,y=c.height(x,-d)
    box(structures,white,x,y+1,-d,w,3.81,7)
    for(const side of [-1,1]){
      const roof=box(structures,k?0x854838:0x4a545e,x,y+3.31,-d+1.87*side,w+.49,.27,4.08)
      roof.rotation.x=.26*side
    }
    for(let i=1;i<w;i+=2.9)box(structures,glass,x+i-w*.5,y+1.35,-d+3.53,1.53,1.46,.076)
  }
  mergeStructures(scene,structures)
}

function standBoard(){
  return signage(2048,160,(g,w,h)=>{
    g.fillStyle='#f3f7fa'
    g.fillRect(0,0,w,h)
    for(let x=158;x<w;x+=665){
      emblem(g,x-83,80,36)
      g.fillStyle='#14252c'
      g.font='bold 55px Arial'
      g.fillText('AT&T',x+17,83)
      emblem(g,x+142,80,36)
      g.font='bold 19px Arial'
      g.fillText('AT&T',x+210,62)
      g.fillText('PEBBLE BEACH',x+256,81)
      g.fillText('PRO-AM',x+231,100)
      g.font='bold 48px Arial'
      g.fillText('FedEx',x+426,82)
      g.fillRect(x+506,65,24,6)
      g.fillRect(x+515,65,6,31)
    }
  })
}

function sixteenthGallery(scene,c,far,rng){
  const board=standBoard(),point=(u,v)=>[c.turn+.84*u+.543*v,c.length-.543*u+.84*v]
  function fan(u,v){
    const [x,d]=point(u,v)
    if(c.sand(x,d)<.55)return
    far.push({x,y:c.height(x,-d),z:-d,yaw:Math.atan2(-u,v)-.574})
  }
  for(let j=0;j<3;j++){
    for(let i=0;i<67;i++){
      const v=-28+i*.666
      if(rng()<.12+j*.2)continue
      fan(14.73+.008*v*v+j*.75+rng()*.34,v)
    }
    for(let i=0;i<27;i++){
      if(rng()<.13+j*.21)continue
      const u=-17+i*.682
      fan(u,18.52+j*.79+.16*u+rng()*.35)
    }
  }
  for(let i=0;i<84;i++){
    const u=-23+i*.58
    if(rng()>.26)fan(u,30+.304*u+rng()*.32)
  }
  const [x,d]=point(20.45,-9.3)
  grandstand(scene,far,rng,x,c.rise-.53,-d,-2.139,33.45,7,board)
  const [tx,td]=point(-5.68,24.47)
  scoringTower(scene,c,tx,td,-.48,16,1.04)
  const logo=sponsorSign()
  const [lx,ld]=point(-10.81,-28.03)
  const letters=mesh(scene,new T.PlaneGeometry(7.42,2.13),logo,lx,c.rise+.47,-ld)
  letters.rotation.y=2.423
  logo.side=T.FrontSide
  const back=logo.clone()
  back.side=T.BackSide
  back.color.setScalar(.55)
  mesh(scene,letters.geometry,back,lx,c.rise+.47,-ld).rotation.y=2.423
  logo.emissive.setScalar(.78)
  back.emissive.setScalar(.12)
  for(let i=0;i<5;i++){
    const post=box(scene,0xc6c6bb,lx-2.7+i*1.33,c.rise-1.43,-ld-2.17+i*1.16,.069,3.82,.08)
    post.rotation.y=2.423
  }
  hospitality(scene,c,c.turn-24.6,c.length+47.3,13)
  hospitality(scene,c,c.turn+57.7,c.length+6.1,17.1)
  hospitality(scene,c,c.turn+58.63,c.length-1.39,13.7)
}

export function teeSign(c){
  const x=c.number===2?2.32:c.number===1?4.528:4.84
  const z=c.number===2?-3.46:c.number===1?-4.612:-5.77
  const y=c.number===2?1.02:c.height(x,z)+(c.number===1?.915:.784)
  const height=1.58*(c.number===2?1.29:c.number===1?1.106:1)
  return {x,y,z,height}
}

// Sample the physics clock so a replay seek produces the same response as
// watching a shot. The solver stops at rest but the applause can continue.
export function galleryReaction(r){
  const b=r.ball
  if(!b)return 0
  const age=b.time+(r.state==='result'?r.elapsed:0)
  const swell=(t,hold,end)=>smooth(.16,.76,t)*smooth(end,hold,t)
  let amount=r.lie==='Tee Box'?.65*swell(age,1.58,3.22):0
  if(b.firstBounce!==undefined){
    const p=r.course.pin
    const distance=Math.hypot(p.x-b.position.x,p.z-b.position.z)
    const near=smooth(12,1.3,distance)
    amount=Math.max(amount,.71*near*swell(age-b.firstBounce,1.42,3.68))
  }
  if(b.sinkTime!==undefined){
    const delta=r.strokes-r.course.par
    const level=delta<0?1:delta===0?.75:.4
    amount=Math.max(amount,level*swell(age-b.sinkTime,delta<0?2.85:1.52,delta<0?5.26:3.64))
  }
  return amount
}

// Front rope in metres across and along the approach, relative to the pin.
// Follow the same contour all the way from the back bank to the dogleg.
const firstRope=new T.SplineCurve([
  [-11.65,21.2],[-6,21.3],[1.6,19.8],[6.8,18.5],[10.4,16.4],
  [13.4,12],[15.84,8.4],[18.4,3.1],[19.36,-3],[18.1,-9.8],
  [16.36,-14.2],[14.5,-19.4],[12.14,-26.5],[12.4,-32.5],
  [16.6,-41.5],[18.6,-46.2],[19.85,-52.7],[17.34,-62],
  [14.2,-73.7],[11.7,-81.4],[10.5,-88.14],[10.7,-96.7],[11.5,-100.1]
].map(([a,b])=>new T.Vector2(a,b)))

export function firstApproachGallery(c){
  const rng=random(121635)
  const fans=[]
  const length=firstRope.getLength()
  // Behind the green a walkway separates the spectators along the rope
  // from a looser row of groups standing higher on the bank.
  for(let row=0;row<5;row++){
    for(let m=rng()*1.25;m<length;m+=.617+rng()*.178){
      const s=m/length
      const p=firstRope.getPointAt(s)
      const bank=smooth(-14,11,p.y)
      const thin=smooth(-71,-92,p.y)
      const skip=[.058,.186,.34,.42,.79][row]+thin*row*.158
      if(rng()<skip)continue
      const n=firstRope.getTangentAt(s)
      const gap=smooth(-10,-21,p.y)*smooth(-72,-40,p.y)
      const aisle=row<2?0:bank*(2.46+.52*Math.sin(m*.61))+gap*(2.14+.81*Math.cos(m*.58))
      const offset=row*.787+aisle+rng()*.202
      const a=p.x-n.y*offset,b=p.y+n.x*offset
      const x=c.turn+.844*a+.537*b,d=c.length-.537*a+.844*b
      if(c.sand(x,d)<.55||c.green(x,d)<2.1||c.cut(x,d)<.6)continue
      // The inner arc compresses offset curves. Keep enough space for
      // the shoulders of two neighbouring spectators on these bends.
      if(fans.some(p=>(p.x-x)**2+(p.d-d)**2<.556**2))continue
      const yaw=Math.atan2(n.y,n.x)-.566
      fans.push({x,d,yaw})
    }
  }
  return fans
}

export function gallery(scene,c,models,shade){
  const rng=random(c.number*19223)
  const time={value:0},cheer={value:0,target:{value:new T.Vector3()}}
  const far=[],near=[]
  function fan(x,d,yaw){
    if(c.number===18&&(d>325||x<c.center(d)+4||d<19))return
    if(c.number===17&&(d>93||x<0))return
    if(c.number===16&&(d>289||d>90&&d<208||d>206&&x<c.center(d)+1))return
    if(c.number===15&&(d>92||x>0))return
    if(c.number===13&&d>266&&d<293&&x<c.center(d))return
    if(c.number===14){
      if(d<90&&x>0||d>108&&d<387&&x>c.center(d))return
      if(d>=387&&x>c.center(d)-17)return
    }
    if(c.number===13&&(d>c.length-24&&x>c.turn+1.75||d<94&&x<0||d>=94&&d<c.length-24&&x>c.center(d)))return
    if(c.number===12&&d<c.length-13&&(x>0||d>74))return
    if(c.number===11){
      if(x>c.center(d)-1 || d>104&&d<219&&x>-36)return
      if(d>c.length-21 && d<c.length+3 && x>c.turn-33)return
    }
    if(c.number===10&&d>c.length-74&&x>c.turn-23)return
    if(c.number===9&&(d<41&&x>0||d>226&&d<379&&x>-24))return
    if(c.number===7||c.number===8&&(x>0&&d<124||d>241&&d<335&&x>-39))return
    const y=c.height(x,-d)
    if(c.shore(x,d)<1.2||c.sand(x,d)<.45||c.green(x,d)<2.1)return
    if(c.number===6 && (x>0&&d<120||d>180&&d<405&&x>c.center(d)-24||d>c.length-47))return
    if(c.number===5 && (x>0 || d<33 || d>c.length-36 && x>-19 && d<c.length+5))return
    if(c.number===4 && (x>0&&d<135||d>c.length-10||d>170&&x>c.center(d)-28))return
    if(c.number===2 && d<121 && x>0)return
    if(c.number===3 && (d<115 && x<0 || d>115 && d<285 && x>-60))return
    const target=d<31?near:far
    target.push({x,y,z:-d,yaw})
    shade.shadow(x,-d,1.62,.45)
  }
  // Galleries follow the ropes down both sides of the tee and outside the turn.
  for(const side of [-1,1]) {
    for(let j=0;j<2;j++){
      for(let d=11.7;d<111;d+=.63+rng()*.34){
        if(c.number===1&&d<(side<0?12:28)||c.number===7&&d>33||c.number===17&&side===-1||side===1&&d<28||rng()<.23||d>58&&d<72)continue
        const margin=c.number===1?(side<0?7.07:4.47):c.number===3?3.2:c.number===2?4.66:6.4
        const row=c.number===3?d*.018:c.number===1?d*.019+Math.max(0,d-51)*.41:Math.min(1,d/81)*14.5
        const x=side*(margin+row+j*.69+rng()*.28)
        if(c.number===1&&(d>55||side>0&&x>c.path(d)-1.68))continue
        fan(x,d,-side*(c.number===1?.41:.86))
      }
    }
  }
  for(let d=126;d<c.length-10;d+=.71+rng()*.37){
    if(rng()<.27)continue
    if(c.number===1&&d>226||c.number===2&&d>c.length-30)break
    const side=c.coast===1 || c.number===13?-1:1
    const rope=c.number===1?c.path(d)-2.3-rng()*.89:c.center(d)+side*(c.width(d)+4.9+rng()*1.8)
    fan(rope,d,-side*1.73)
    if(c.number===1 && d>190){
      if(rng()>.19)fan(rope-.64,d+.34,-1.32)
      if(rng()>.42)fan(rope-1.27,d+.13,-1.18)
    }
  }
  if(c.number===1){
    villa(scene,c)
    for(let d=56;d<126;d+=.65+rng()*.3){
      if(rng()>.13)fan(c.path(d)-2.1-rng()*.46,d,-1.4)
      const x=-10.7-22*smooth(56,113,d)
      if(rng()>.23)fan(x+rng()*.55,d,.93)
    }
    for(const p of firstApproachGallery(c))fan(p.x,p.d,p.yaw)
  }else if(c.number===2){
    for(let row=0;row<3;row++){
      for(let i=0;i<68;i++){
        const u=-23+i*.69
        const v=22+row*.81+rng()*.42-.007*u*u
        const [dx,dd]=secondPoint(u,v)
        if(rng()>.14)fan(c.turn+dx,c.length+dd,-Math.atan2(u,v)-GREEN_TURN)
      }
    }
  }else if(c.number===3){
    for(let i=0;i<115;i++)fan(-86+i*.39,206+i*.18+rng()*2,.84)
    // The dogleg brings the gallery around the outside, well away from
    // the fairway landing camera. Continue the rope down the left of the green.
    for(let j=0;j<3;j++){
      for(let i=0;i<102;i++){
        const d=c.length-59+i*.77
        const x=c.turn-17.5-j*.89+rng()*.52
        if(rng()<.16)continue
        fan(x,d,1.48)
      }
      for(let i=0;i<72;i++){
        const d=c.length+21+j*.79+rng()*.35
        const x=c.turn-17+i*.64
        if(rng()<.21)continue
        fan(x,d,.13)
      }
    }
  }else if(c.number===6){
    for(let row=0;row<3;row++){
      for(let i=0;i<91;i++){
        const d=4+i*.61,x=-3.74-.074*d-row*.72
        fan(x,d,1.31)
      }
      for(let i=0;i<88;i++){
        const d=201+i*1.21
        fan(c.center(d)-25.8-row*.77-rng(),d,1.49)
      }
      for(let i=0;i<100;i++){
        const v=-44+i*.58,x=c.turn-16.8-row*.63+rng()*.43+6.5*Math.min(1,Math.max(0,(v-5)/8))
        const d=c.length+v
        if(c.sand(x,d)<.5||c.green(x,d)<2||rng()<.18)continue
        far.push({x,y:c.height(x,-d),z:-d,yaw:1.21})
        shade.shadow(x,-d,1.66,.48)
      }
    }
  }else if(c.number===5){
    for(let row=0;row<3;row++){
      for(let j=0;j<26;j++){
        const x=-10.4-.58*j
        fan(x,c.length+6.1+.65*row+rng()*.43,.68)
      }
      for(let j=0;j<48;j++){
        const d=c.length-7-j*.64
        fan(-25-.62*row-rng()*.46,d,1.82)
      }
    }
  }else if(c.number===12){
    for(let row=0;row<3;row++){
      for(let i=0;i<85;i++){
        const a=-1.96+i*.046
        const x=4.21+(19.4+row*.82)*Math.sin(a)
        const d=c.length+(17.9+row*.71)*Math.cos(a)+rng()*.86
        if(rng()>.17&&(x<5.1||x>15.9||a<-.8||a>.8))fan(x,d,-a)
      }
    }
  }else if(c.number===11){
    for(let j=0;j<2;j++){
      for(let d=8.75;d<72;d+=.65+.16*rng()){
        const x=-4.6-j*.64-.12*d-rng()*.33
        fan(x,d,1.56)
      }
      for(let i=0;i<38;i++){
        const x=c.turn-18+i*.628
        const d=c.length+10.7+3.98*Math.sin(i*.063)+j*.83+rng()*.64
        fan(x,d,.21)
      }
      for(let d=91;d<c.length+10.4;d+=.64+.16*rng()){
        const bend=smooth(c.length-24,c.length+11,d)
        const x=c.center(d)-24.8-j*.76+16.3*bend-rng()*.47
        if(rng()>.1)fan(x,d,1.46-.94*bend)
      }
    }
  }else if(c.number===9){
    for(let j=0;j<4;j++){
      for(let i=0;i<44;i++){
        const d=c.length+6-i*.62
        fan(c.turn-10.2-j*.74-.18*(c.length-d)-rng()*.37,d,1.36)
      }
    }
    grandstand(scene,far,rng,-16.41,c.height(-16.41,-253),-253,1.61,18.6,8,sponsorSign())
    grandstand(scene,near,rng,12.2,c.height(12.2,-39),-39,-1.43,17.3,8,sponsorSign())
  }else if(c.number!==7 && c.number!==17 && c.number!==4){
    for(let j=0;j<2;j++){
      for(let a=-1.9;a<1.88;a+=.029+rng()*.012){
        const x=c.turn+(c.rx+11+j*.72+rng()*.4)*Math.sin(a)
        const d=c.length+(c.rz+9+j*.78+rng()*.4)*Math.cos(a)
        if(rng()<.07||c.coast===1&&x>c.turn+4)continue
        fan(x,d,-a)
      }
    }
  }
  if(c.number===4){
    for(let row=0;row<4;row++){
      for(let i=0;i<125;i++){
        const d=-3+i*.78
        const x=c.path(d)-.18-row*.72-rng()*.28
        if(rng()>.08)fan(x,d,1.27)
      }
    }
    for(let j=0;j<135;j++){
      const d=201+j*.76
      const x=c.center(d)-32-rng()*1.6
      fan(x,d,1.6)
      fan(x-.68,d+.18,1.6)
    }
    for(let j=0;j<17;j++)far.push({x:6.6+rng()*1.5,y:3.43,z:-1+.68*j,yaw:-1.33})
  }
  if(c.number===6){
    for(let i=0;i<21;i++){
      const x=c.turn+(i<16?-12.5+.49*i:.52+.47*(i-16))
      const d=c.length+15.2+1.14*rng()
      near.push({x,z:-d,y:c.height(x,-d),yaw:.12-.23*rng()})
    }
  }
  if(c.number===7){
    for(let j=0;j<2;j++)for(let d=21;d<71;d+=.65+.21*rng()){
      const x=c.path(d)-1.79-j*.61-rng()*.2
      const row=d>31?far:near
      row.push({x,y:c.height(x,-d),z:-d,yaw:1.48+rng()*.76})
      shade.shadow(x,-d,1.71,.38)
    }
    for(let j=0;j<4;j++)for(let d=11;d<27;d+=.62+.11*rng()){
      near.push({x:-14.8-j*.76,y:2.87+j*.39,z:-d,yaw:1.61+rng()*.66})
    }
  }
  if(c.number===8){
    grandstand(scene,far,rng,c.turn+14,-4,-c.length-20.23,-.17,13.2,8,sponsorSign())
    for(let j=0;j<3;j++)for(let i=0;i<71;i++){
      const x=c.turn-39+i*.54,d=c.length+19+j*.74+1.34*rng()
      if(x<c.turn-21||x>c.turn-2)continue
      fan(x,d,.34)
    }
    for(let i=0;i<105;i++)fan(-32+1.16*i,c.length+16+rng()*1.18,.37)
  }
  if(c.number===10){
    for(let j=0;j<112;j++){
      const x=-37-j*.67,d=193+Math.cos(j*.07)*4+rng()*.69
      if(x<c.center(d)-c.width(d)-1)fan(x,d,2.24)
    }
    for(let j=0;j<2;j++){
      for(let i=0;i<101;i++){
        const d=9+i*.61,x=7.73+7*smooth(10,76,d)+.73*j+rng()*.47
        fan(x,d,-1.44)
      }
      for(let i=0;i<88;i++){
        const x=c.turn-23-.76*j-rng()*.61,d=c.length-63+i*.74
        fan(x,d,1.3)
      }
    }
  }
  if(c.number===13){
    for(let row=0;row<3;row++){
      for(let j=0;j<72;j++){
        const a=-1.91+j*.031
        const x=c.turn+(19.54+.87*row)*Math.sin(a)+rng()*.34
        const d=c.length+(19.7+row*.86)*Math.cos(a)+rng()*.77
        if(rng()>.13&&x<c.turn+1.75)fan(x,d,-a)
      }
      for(let j=0;j<42;j++){
        const d=249+j*.84
        fan(c.center(d)-24.35-row*.72-rng()*.43,d,1.49)
      }
      for(let j=0;j<33;j++){
        const d=10+j*.69
        fan(5.47+d*.16+row*.68+rng()*.27,d,-1.28)
      }
    }
    grandstand(scene,far,rng,c.turn+18.7,c.rise+.67,-c.length-15.32,-.61,15.44,8,tournamentBanner())
  }
  if(c.number===14){
    for(let j=0;j<3;j++){
      for(let i=0;i<147;i++){
        const d=326+i*.69
        const x=81+.45*(d-326)-.83*j+rng()*.31
        if(rng()>.13)far.push({x,y:c.height(x,-d),z:-d,yaw:.96})
      }
      for(let i=0;i<55;i++){
        const d=9.7+i*.67
        const x=4.01-.056*d+j*.68+rng()*.24
        if(d>12&&rng()>.21)near.push({x,y:c.height(x,-d),z:-d,yaw:-1.31})
        const left=-5.49-.166*d-j*.64
        if(rng()>.09)fan(left,d,1.1)
      }
      for(let i=0;i<198;i++){
        const d=272+i*.86
        const x=c.center(d)-23.81-j*.72-11*smooth(354,299,d)
        if(rng()>.16)fan(x,d,.75)
      }
      for(let i=0;i<42;i++){
        const x=115+j*.69+i*.39,d=456+i*.62
        if(rng()>.08)far.push({x,y:c.height(x,-d),z:-d,yaw:.94})
      }
    }
  }
  if(c.number===18)finalGallery(scene,c,far,rng)
  if(c.number===16)sixteenthGallery(scene,c,far,rng)
  if(c.number===15)fifteenthGallery(scene,c,models,rng,far,time,cheer)
  let teeStand,greenStand
  if(c.number===17){
    const seated=[]
    teeStand=new T.Group()
    greenStand=new T.Group()
    scene.add(teeStand,greenStand)
    const rows=[]
    peninsula(greenStand,c,rows,rng)
    people(greenStand,rows,models[0],rng,time,cheer)
    grandstand(teeStand,seated,rng,1.24,-.48,10.13,Math.PI,16.26,7,standBoard())
    people(teeStand,seated.filter(p=>Math.abs(p.x-1.2)>2.72||p.z>13.1),models[1],rng,time,cheer)
    const stair=new T.Group()
    for(let i=0;i<9;i++)box(stair,0x374255,1.2,1.37+i*.201,9.88+i*.396,5.31,.205,.38)
    mergeStructures(teeStand,stair)
    for(let row=0;row<3;row++){
      for(let i=0;i<56;i++){
        const d=8.27+i*.71,x=9.23+row*.63+d*.053+.23*rng()
        if(rng()>.14)fan(x,d,-1.35)
      }
    }
  }
  people(scene,near,models[1],rng,time,cheer)
  people(scene,far,models[0],rng,time,cheer)
  const sign=[3,5,6,17].includes(c.number)?null:signTexture(c),cube=signTexture(c,true)
  for(const x of [-1.72,1.665]){
    const marker=box(scene,cube,x,.094,0,.188,.188,.188)
    marker.rotation.y=x<0?.53:-.47
  }
  if(c.number===18){
    for(const d of [7.42,21.5])for(const side of [-1,1]){
      const x=side*1.64+1.88+.08*d
      box(scene,cube,x,c.height(x,-d)+.084,-d,.185,.175,.18)
    }
    return {time,cheer}
  }
  if(c.number===16){
    scoringTower(scene,c,8.16,32.18,-.13,16,.87)
    const placard=mesh(scene,new T.PlaneGeometry(.85,2),sign,3.04,1.02,-5.43)
    placard.rotation.y=-.36
    for(const side of [-1,1]){
      const board=mesh(scene,new T.PlaneGeometry(4.24,.84),tournamentBanner(),3.38*side,.443,-.86)
      board.rotation.y=-1.37*side
      for(const d of [11.55,23.81,39.36]){
        const x=side*1.61+.017*d
        box(scene,cube,x,c.height(x,-d)+.084,-d,.18,.18,.18)
      }
    }
    return {time,cheer}
  }
  if(c.number===15){
    scoringTower(scene,c,-7.65,45.2,.86,14,.735)
    scoringTower(scene,c,c.turn+7.97,c.length+37.98,-.11,15,1.192)
    const sign=sponsorSign()
    const letters=mesh(scene,new T.PlaneGeometry(7.91,2.87),sign,12.03,c.height(12.03,-30.46)+1.67,-30.46)
    letters.rotation.y=-1.08
    sign.emissive.setScalar(.226)
    for(const side of [-1,1]){
      const panel=mesh(scene,new T.PlaneGeometry(4.12,.94),tournamentBanner(),3.64*side,.49,-.63)
      panel.rotation.y=-1.39*side
      for(const d of [17.4,28.43,47.11]){
        const x=side*1.54-d*.024
        box(scene,cube,x,c.height(x,-d)+.09,-d,.19,.18,.19)
      }
    }
    return {time,cheer}
  }
  if(c.number===14){
    scoringTower(scene,c,138.23,484.76,-.28,14,.901)
    const letters=sponsorSign()
    letters.color.setScalar(1.16)
    letters.emissive.setScalar(.29)
    const board=mesh(scene,new T.PlaneGeometry(8.98,2.63),letters,165.9,c.height(165.9,-489)+1.59,-489)
    board.rotation.y=-.57
    const placard=mesh(scene,new T.PlaneGeometry(.88,1.96),sign,2.56,.99,-10.01)
    placard.rotation.y=-.36
    const pieces=new T.Group()
    for(const [x,d,w] of [[7.75,18.31,5.87],[6.74,25.96,5.96],[4.29,31.6,6.22],[85,323,9.3],[77,318,10.12]]){
      const y=c.height(x,-d)
      const roof=mesh(pieces,new T.ConeGeometry(w*.79,w*.334,4),0xf9f7ed,x,y+2.3+w*.167,-d)
      roof.rotation.y=.78
      for(const sx of [-1,1])for(const sz of [-1,1])box(pieces,0xe1e0d5,x+sx*w*.49,y+1.11,-d+sz*w*.49,.067,2.54,.067)
    }
    for(const [x,d,w,yaw] of [[39.5,250.74,18,-3.74],[166,388,15.1,3.23],[180,389,12.3,3.02],[174,407,13.14,3.44],[20,41,15.7,-.57]]){
      const y=c.height(x,-d)
      const house=new T.Group()
      pieces.add(house)
      house.position.set(x,y,-d)
      house.rotation.y=yaw
      box(house,0xe9e7db,0,.83,0,w,6.33,8)
      for(const k of [-1,1]){
        const roof=box(house,0x4c4b40,0,4.54,k*2.14,w+.7,.24,4.63)
        roof.rotation.x=k*.284
      }
      for(const q of [-.38,-.16,.08,.34]){
        box(house,0x414944,w*q,2.69,4.01,1.77,1.44,.11)
        for(const k of [-1,1])box(house,0x8daba5,w*q+k*.42,2.71,4.08,.73,1.21,.05)
      }
      box(house,0x7e3a27,w*.19,.34,4.05,2.14,2.4,.067)
      box(house,0xccc3a8,w*.26,5,.63,1.2,2.5,1.48)
    }
    for(const side of [-1,1]){
      const panel=mesh(scene,new T.PlaneGeometry(4.26,.91),tournamentBanner(),3.82*side,.49,-.53)
      panel.rotation.y=-1.48*side
      for(const d of [17.3,27.31,43.29]){
        const x=-d*.118+side*1.41
        box(scene,cube,x,c.height(x,-d)+.09,-d,.18,.18,.18)
      }
    }
    mergeStructures(scene,pieces)
    return {time,cheer}
  }
  if(c.number===13){
    scoringTower(scene,c,c.turn+4.18,c.length+24.14,-.2,13,.823)
    scoringTower(scene,c,19.75,29.9,-.34,12,.57)
    const pieces=new T.Group()
    for(const [dx,dz,w] of [[11,29,10.13],[32,-54,15.7]]){
      const x=c.turn+dx,z=-c.length-dz,y=c.height(x,z)
      box(pieces,0xdddace,x,y+1.13,z,w,4.38,7.8)
      const roof=mesh(pieces,new T.ConeGeometry(1,2.24,4),0x4c4a47,x,y+4.38,z)
      roof.rotation.y=Math.PI/4
      roof.scale.set((w+.68)*.707,1,6.15)
      box(pieces,0xc6b7a1,x+w*.27,y+4.82,z,1.04,2.21,1.1)
      for(const offset of [-.32,-.06,.16,.37]){
        box(pieces,0x293130,x+w*offset,y+2.11,z+3.91,1.54,1.13,.075)
        for(const side of [-1,1])box(pieces,0xc3d3cc,x+w*offset+side*.35,y+2.11,z+3.96,.64,.94,.049)
      }
    }
    for(const [dx,dz] of [[-.2,43.7],[-14.4,32.9]]){
      const x=c.turn+dx,z=-c.length-dz,y=c.height(x,z)
      const shade=mesh(pieces,new T.ConeGeometry(2.75,1.36,4),0xeeeeee,x,y+3.07,z)
      shade.rotation.y=.41
      shade.position.y-=.87
      for(const a of [-1,1])for(const b of [-1,1])box(pieces,0x9da09e,x+a*1.61,y+.97,z+b*1.6,.07,2.3,.07)
    }
    mergeStructures(scene,pieces)
    for(const side of [-1,1]){
      const board=mesh(scene,new T.PlaneGeometry(4.12,1.11),tournamentBanner(),3.88*side,.49,-.22)
      board.rotation.y=-1.41*side
      for(const d of [22.71,39.2]){
        const x=side*1.49+.041*d
        box(scene,cube,x,c.height(x,-d)+.091,-d,.18,.18,.18)
      }
    }
    return {time,cheer}
  }
  if(c.number===12){
    scoringTower(scene,c,14.12,c.length+18.36,-.31,12,.94)
    scoringTower(scene,c,11.43,c.length+19.24,-.31,0,.94)
    scoringTower(scene,c,-8.72,25.2,.24,0,.81)
    const panel=mesh(scene,new T.PlaneGeometry(1.13,1.91),sign,3.58,.99,-1.87)
    panel.rotation.y=-.73
    for(const [x,d] of [[.68,9.63],[1.46,21.6]]){
      for(const side of [-1,1]){
        const u=x+side*1.32
        box(scene,cube,u,c.height(u,-d)+.084,-d,.17,.17,.17)
      }
    }
    for(const z of [-15.91,-16.48]){
      const y=c.height(6.27,z)
      box(scene,0x39322a,6.27,y+.49,z,.081,.98,.092)
      box(scene,0x413d2b,6.27,y+.51,z,.52,.08,.83)
    }
    const board=signage(512,164,g=>{
      g.fillStyle='#f0eee1'
      g.fillRect(0,0,512,164)
      emblem(g,100,82,76)
      g.textAlign='left'
      g.fillStyle='#313d4c'
      g.font='900 28px Arial'
      for(const [i,title] of ['AT&T','PEBBLE BEACH','PRO-AM'].entries())g.fillText(title,190,62+i*28)
    })
    mesh(scene,new T.PlaneGeometry(5.32,1.52),board,-4.72,.31,-2.24).rotation.y=1.27
    return {time,cheer}
  }
  if(c.number===11){
    scoringTower(scene,c,c.turn+10.18,c.length+20.84,-.54,11,.84)
    const panel=mesh(scene,new T.PlaneGeometry(.84,1.84),sign,3.38,1.02,-3.19)
    panel.rotation.y=-.83
    const board=signage(512,145,g=>{
      g.fillStyle='#eee8d4'
      g.fillRect(0,0,512,145)
      g.fillStyle='#228ab6'
      g.fillRect(0,0,512,38)
      g.beginPath()
      g.arc(156,93,47,0,Math.PI*2)
      g.fill()
      g.fillStyle='#283018'
      g.beginPath()
      g.ellipse(157,84,43,14,-.18,0,Math.PI*2)
      g.fill()
      g.fillRect(154,94,9,42)
      g.textAlign='left'
      g.font='900 24px Arial'
      for(const [i,line] of ['AT&T','PEBBLE BEACH','PRO-AM'].entries())g.fillText(line,222,67+24*i)
    })
    for(const s of [-1,1]){
      const wall=mesh(scene,new T.PlaneGeometry(4.9,1.02),board,3.67*s,.51,-2.41)
      wall.rotation.y=-s*1.48
    }
    villa(scene,c)
    return {time,cheer}
  }
  if(c.number===10){
    scoringTower(scene,c,c.turn-16.22,c.length+19.81,.16,10)
    scoringTower(scene,c,12.87,76,.12,0,1.1)
    for(const d of [9.66,21.66])for(const x of [-1.51,1.52]){
      box(scene,cube,x,c.height(x,-d)+.09,-d,.18,.18,.18)
    }
    const panel=mesh(scene,new T.PlaneGeometry(.83,1.73),sign,2.94,.95,-1.91)
    panel.rotation.y=-.72
    for(let j=0;j<2;j++)hospitality(scene,c,c.turn-12+j*8,c.length+34+j*9,8.1)
    return {time,cheer}
  }
  if(c.number===9){
    scoringTower(scene,c,c.turn-5.87,c.length+10.41,.11,9)
    scoringTower(scene,c,11.36,27.56,-.25,0,.76)
    for(const d of [13.2,23.32])for(const x of [-1.5,1.53]){
      box(scene,cube,x,c.height(x,-d)+.09,-d,.18,.18,.18)
    }
    const panel=mesh(scene,new T.PlaneGeometry(.87,1.55),sign,5.48,.31,-4.61)
    panel.rotation.y=-.86
    return {time,cheer}
  }
  if(c.number===8){
    eighthGallery(scene,c,cube,sign)
    return {time,cheer}
  }
  if(c.number===7){
    seventhGallery(scene,c,cube,sign)
    return {time,cheer}
  }
  if(c.number===6){
    sixthGallery(scene,c,cube)
    return {time,cheer}
  }
  if(c.number===17){
    const panel=mesh(scene,new T.PlaneGeometry(.89,1.93),signTexture(c),9.24,.985,-12.18)
    panel.rotation.y=-.4
    for(const side of [-1,1])for(const d of [3.27,7.37]){
      box(scene,cube,side*1.63,c.height(side*1.63,-d)+.086,-d,.177,.172,.177)
    }
    const wall=signage(1024,512,(g,w,h)=>{
      g.fillStyle='#fcfdfc'
      g.fillRect(0,0,w,h)
      g.fillStyle='#67a6c7'
      g.fillRect(0,364,w,148)
      emblem(g,788,247,216)
      g.fillStyle='white'
      g.font='bold 26px Arial'
      g.fillText('PEBBLE BEACH PRO-AM',795,493)
    })
    const board=mesh(scene,new T.PlaneGeometry(14.2,7.1),wall,-15.78,3.52,-6.18)
    board.rotation.y=.81
    const groundSign=mesh(scene,new T.PlaneGeometry(5.15,1.14),tournamentBanner(),-8.22,.51,-4.11)
    groundSign.rotation.set(-.21,1.14,0,'YXZ')
    hospitality(scene,c,19.4,73,7.37,2)
    const lodge=new T.Group()
    lodge.rotation.y=2.67
    lodge.position.set(-27,c.height(-27,-91),-91)
    scene.add(lodge)
    hospitality(lodge,{height:()=>0},0,0,17.48)
    const mark=sponsorSign()
    mark.emissive.setScalar(.36)
    const letters=mesh(scene,new T.PlaneGeometry(7.34,2.15),mark,-25.41,-.44,-118.34)
    letters.rotation.y=2.64
    const rail=new T.Group()
    box(rail,0x444d2a,-37.65,-3.43,-118.32,27,2.8,2.4)
    for(let i=0;i<=19;i++)box(rail,0xaaa891,-27.1-i*1.26,-1.88,-119.35,.078,2.15,.076)
    for(const h of [-.84,-1.33])box(rail,0xc6c1af,-39.1,h,-119.35,24.5,.067,.079)
    mergeStructures(scene,rail)
    return {time,cheer,teeStand,greenStand,seats:seatDetail(scene,c,rng)}
  }
  if(c.number===3){
    thirdGallery(scene,c,cube)
    return {time,cheer}
  }
  if(c.number===4){
    fourthGallery(scene,c,cube,sign)
    return {time,cheer}
  }
  if(c.number===5){
    fifthGallery(scene,c)
    return {time,cheer}
  }
  const at=teeSign(c)
  const panel=mesh(scene,new T.PlaneGeometry(.81,at.height),sign,at.x,at.y,at.z)
  panel.rotation.y=-.34
  if(c.number===1){
    panel.scale.x=.92
    sign.color.setRGB(.81,.8,.69)
    sign.emissive.setRGB(.27,.164,.196)
    panel.castShadow=false
  }
  if(c.number===2){
    sign.color.setScalar(.65)
  }
  for(let i=0;i<3;i++)for(let side of [-1,1]){
    if(c.number===1){
      const at=22+i*8,sideX=side*(2.53+i*.18)-1.32*i
      box(scene,0x084a81,sideX,c.height(sideX,-at)+.072,-at,.154,.15,.154)
    }else{
      const d=(c.number===2?33:14)+i*9,x=side*1.46
      box(scene,cube,x,c.height(x,-d)+.09,-d,.18,.18,.18)
    }
  }
  if(c.number===1){
    const stool=0x281e13,y=c.height(-3.74,-10.6)+.05
    box(scene,stool,-3.74,y+.251,-10.6,.43,.07,.24)
    for(const s of [-1,1])box(scene,stool,-3.74+s*.186,y+.101,-10.6,.053,.24,.17)
    const cup=signage(1024,182,(g,w,h)=>{
      g.fillStyle='#fffefb'
      g.font='italic 900 166px Arial'
      g.fillText('#FEDEXCUP',w*.5,h*.51)
    })
    cup.alphaTest=.36
    cup.emissive.setScalar(.096)
    const board=mesh(scene,new T.PlaneGeometry(3.05,.54),cup,-5.3,.925,-77)
    board.rotation.y=.22
    const letters=mesh(scene,new T.PlaneGeometry(14.5,2.58),cup,-34.5,c.height(-34.5,-229)+1.42,-229)
    letters.rotation.y=.41
    const wall=box(scene,0x62665e,-6.74,-.92,-9.1,.19,2.08,5.08)
    wall.rotation.y=.055
    // Shaded terrace behind the gallery on the left of the opening tee.
    const terrace=new T.Group()
    const dark=0x22272f,awning=0x404148,trim=0x958f80
    box(terrace,dark,-12.94,.58,-60,4.68,3.32,12.31)
    box(terrace,awning,-12.53,2.1,-60,6.25,.25,12.54)
    box(terrace,0xbcbcb6,-13.21,2.14,-55.71,1.87,1.85,3.54)
    box(terrace,dark,-13.21,2.24,-53.92,1.58,.91,.09)
    for(let i=0;i<=6;i++){
      box(terrace,trim,-9.74,.96,-54.11-1.94*i,.087,2.1,.089)
      box(terrace,trim,-11.46-i*.48,1.14,-53.71,.059,1.88,.067)
    }
    box(terrace,trim,-9.74,.93,-59.97,.098,.059,11.75)
    mergeStructures(scene,terrace)
    const suites=new T.Group()
    for(let i=0;i<5;i++)hospitality(suites,c,-31-i*3.37,93+i*10,9)
    mergeStructures(scene,suites)
  }
  if(c.number===2){
    secondGreen(scene,c)
    return {time,cheer}
  }
  if([11,15,16,18].includes(c.number))hospitality(scene,c,c.turn+9,c.length+42,39,2)

  if(c.number===7 || c.number===1)return {time,cheer}
  const side=c.coast===1?-1:1
  const towerX=c.turn+side*5,towerD=c.length+c.rz+5
  const y=c.height(towerX,-towerD)
  const wall=0xfffcf6
  box(scene,wall,towerX,y+2.75,-towerD,3.5,5.7,3.5)
  box(scene,wall,towerX,y+7.35,-towerD,4.24,.21,4.24)
  box(scene,0x233547,towerX,y+6.1,-towerD,3.28,1.1,3.28)
  for(let x of [-1.62,1.62])for(let z of [-1.62,1.62])box(scene,wall,towerX+x,y+6.39,-towerD+z,.091,1.9,.091)
  mesh(scene,new T.PlaneGeometry(1.97,4.28),sign,towerX,y+3.28,-towerD+1.76)
  return {time,cheer}
}

// The long open bleachers run diagonally above the two green-side
// bunkers. The covered stand faces the approach from across the fairway.
export function peninsula(scene,c,far,rng){
  const structures=new T.Group()
  const white=0xe1e4df,metal=0x81858c,chair=0x343f4d
  const y=c.rise+.21,z=-c.length
  scoringTower(scene,c,-20.71,c.length+17.81,.19,17,.81)
  scoringTower(scene,c,-17.81,c.length+17.98,.19,0,.81)
  function bleachers(x,v,a,length,rows,roof){
    const tier=new T.Group()
    tier.position.set(x,y,z+v)
    tier.rotation.y=a
    structures.add(tier)
    const depth=rows*.87,height=1.6+rows*.425
    box(tier,white,depth*.5,.15,0,depth,2.67,length)
    for(let j=0;j<rows;j++){
      const h=1.54+j*.425,edge=j*.87+.43
      box(tier,metal,edge,h-.22,0,.89,.44,length)
      box(tier,chair,edge+.12,h+.18,0,.4,.36,length-.11)
      for(let k=-length*.5+.55;k<length*.5;k+=.695){
        if(Math.floor((k+length)*1.42)%12===1||rng()<.1)continue
        far.push({x:x+edge*Math.cos(a)+k*Math.sin(a),y:y+h+.01,z:z+v+k*Math.cos(a)-edge*Math.sin(a),yaw:-Math.PI*.5+a})
      }
    }
    box(tier,white,depth,height*.5,0,.13,height,length)
    for(let k=0;k<=length;k+=2){
      box(tier,metal,depth,height+.55,k-length*.5,.05,1.19,.05)
      if(roof&&k%6===0)box(tier,white,0,height*.5+2,k-length*.5,.15,height+2.6,.15)
    }
    box(tier,metal,depth,height+1.12,0,.08,.075,length)
    if(roof){
      box(tier,white,depth*.5,height+3.09,0,depth+1.52,.23,length+.38)
      const sign=signage(1024,256,(g,w,h)=>{
        g.fillStyle='#e2e8e8'
        g.fillRect(0,0,w,h)
        emblem(g,136,128,112)
        g.fillStyle='#192129'
        g.font='bold 207px Arial'
        g.fillText('AT&T',631,145)
      })
      sign.color.setScalar(c.aerial?.91:.66)
      const top=mesh(scene,new T.PlaneGeometry(length*.85,depth*.62),sign,
        x+depth*.5*Math.cos(a),y+height+3.23,z+v-depth*.5*Math.sin(a))
      top.rotation.set(-Math.PI*.5,a-Math.PI*.5,0,'YXZ')
    }
  }
  bleachers(17.61,-1.06,.88,35,c.aerial?5:7,false)
  const board=mesh(scene,new T.PlaneGeometry(34.8,1.71),standBoard(),17.59,y+.63,z-1.04)
  board.rotation.y=.88-Math.PI*.5
  if(c.aerial)bleachers(24.92,28.42,-.169,28.3,12,true)
  else bleachers(24.63,20.76,-.034,22,10,true)
  // The narrow next tee sits on the point beyond the towers.
  for(const side of [-1,1]){
    const marker=box(structures,0x277baa,-11+side*1.8,c.rise+.42,z-24,.22,.21,.22)
    marker.rotation.y=.32
    box(structures,0x1662a2,-11+side*3,c.rise+.59,z-21,2.96,.48,.094)
  }
  mergeStructures(scene,structures)
}

function scoringTower(scene,c,x,d,angle,number,scale=1){
  const tower=new T.Group()
  tower.rotation.y=angle
  tower.scale.y=scale
  tower.position.set(x,c.height(x,-d)-.08,-d)
  scene.add(tower)
  const offWhite=0xdad6cc,rail=0x414347
  box(tower,offWhite,0,2.96,0,2.75,5.99,2.75)
  if(number){
    const board=signage(384,768,(g,w,h)=>{
      g.fillStyle='#fffef7'
      g.fillRect(0,0,w,h)
      g.font='bold 150px Arial'
      g.fillStyle=number>=12&&number<=16?'#185ba2':'#59a5b0'
      g.fillText(String(number),290,143)
      g.beginPath()
      g.arc(192,395,117,0,Math.PI*2)
      g.clip()
      g.fillStyle=number>=12&&number<=16?'#1a76bb':'#64bdd9'
      g.fillRect(0,0,w,h)
      g.fillStyle='#ece1a9'
      g.beginPath()
      g.ellipse(205,509,125,45,-.21,0,2*Math.PI)
      g.fill()
      g.fillStyle='#234038'
      g.fillRect(179,386,13,86)
      for(const [x,y,r] of [[141,389,50],[211,391,72],[192,370,50],[162,373,39]]){
        g.beginPath()
        g.ellipse(x,y,r,22,.11,0,Math.PI*2)
        g.fill()
      }
    })
    board.color.setScalar(.53)
    const face=mesh(tower,new T.PlaneGeometry(2.76,5.64),board,0,3.07,1.381)
    face.castShadow=false
  }
  box(tower,rail,0,5.99,0,2.91,.11,2.83)
  box(tower,offWhite,0,7.42,0,3.14,.12,3.14)
  const roof=mesh(tower,new T.ConeGeometry(2.21,.36,4),offWhite,0,7.65,0)
  roof.rotation.y=Math.PI/4
  for(const sx of [-1.33,1.33])for(const z of [-1.33,1.33]){
    box(tower,rail,sx,6.72,z,.062,1.59,.062)
  }
  for(const h of [6.31,6.73])box(tower,rail,0,h,1.32,2.66,.041,.041)
  box(tower,rail,1.47,7.1,1.47,.03,2.54,.03)
  if(c.number===12||c.number===13||c.number===14||c.number===15||c.number===16){
    // The distant tower shadow is included in the baked turf shade.
    tower.traverse(piece=>{
      if(!piece.isMesh)return
      piece.castShadow=false
      if(piece.material.color){
        piece.material.color.multiplyScalar(1.29)
        if(piece.material.map){
          piece.material.color.setScalar(c.number>=14?.98:c.number===13?1.39:2.16)
        }else piece.material.emissive.setRGB(.328,.413,.473).multiplyScalar(c.number>=14?.51:c.number===13?.63:1)
      }
    })
  }
}

function sponsorSign(){
  const logo=signage(1024,300,g=>{
    g.fillStyle='#fffcf4'
    for(let i=-3;i<=3;i++){
      const w=Math.sqrt(141**2-(i*39)**2)
      g.beginPath()
      g.ellipse(146,150+i*39,w,13,-.045,0,Math.PI*2)
      g.fill()
    }
    g.font='bold 246px Arial'
    g.fillText('AT&T',656,163)
  })
  logo.alphaTest=.56
  logo.color.setScalar(.47)
  return logo
}

// The striped ball, scoring tower and fence are visible from both sides of
// the second green. Position them in course space so they parallax on the cut.
function secondGreen(parent,course){
  const scene=new T.Group()
  parent.add(scene)
  scene.position.set(course.turn,0,-course.length)
  scene.rotation.y=-GREEN_TURN
  const c={turn:0,length:0,height(x,z){
    const [dx,dd]=secondPoint(x,-z)
    return course.height(course.turn+dx,-course.length-dd)
  }}
  scoringTower(scene,c,c.turn-24.2,c.length+15.4,1.06,2)
  const logo=sponsorSign()
  const bx=c.turn-26.1,bd=c.length-1.52
  const letters=mesh(scene,new T.PlaneGeometry(10.68,3.12),logo,bx,c.height(bx,-bd)+1.98,-bd)
  letters.rotation.y=1.61
  const fence=signage(1024,256,(g,w,h)=>{
    for(let i=0;i<w;i+=16){
      g.fillStyle='hsl(35,19%,'+(33+11*Math.sin(i*1.34))+'%)'
      g.fillRect(i,0,16,h)
      g.fillStyle='rgba(0,0,0,.42)'
      g.fillRect(i,0,2,h)
    }
  })
  fence.map.wrapS=T.RepeatWrapping
  fence.map.repeat.x=5.6
  const wall=mesh(scene,new T.PlaneGeometry(53,1.82),fence,c.turn-31.6,-6.52,-c.length-2.9)
  wall.rotation.y=Math.PI/2
  // Low houses along the fairway beyond the putting surface.
  for(const [u,v,angle] of [[-40,4,1.57],[-46,-7,1.51],[7,-50,-2.53],[-6,-48,-2.83]]){
    const house=new T.Group()
    const x=c.turn+u,d=c.length+v
    house.position.set(x,c.height(x,-d)-.54,-d)
    house.rotation.y=angle
    scene.add(house)
    box(house,0xd1c8af,0,1.82,0,13.9,3.8,8.2)
    for(const sign of [-1,1]){
      const roof=box(house,v< -20?0x844e3c:0x414349,0,4.22,sign*2.24,14.8,.26,4.98)
      roof.rotation.x=.26*sign
    }
    for(let i=-2;i<=2;i++)box(house,0x25343a,i*2.6,2.11,4.12,1.71,1.56,.07)
  }
}

// The white canvas roofs are visible from the short dogleg and again at
// the green. Batch the static architecture by material for the wide shots.
function tournamentBanner(){
  return signage(930,252,(g,w,h)=>{
    g.fillStyle='#127bbb'
    g.fillRect(0,0,w,h)
    g.fillStyle='#f7f2e2'
    g.beginPath()
    g.moveTo(466,38)
    g.lineTo(930,38)
    g.lineTo(930,252)
    g.lineTo(400,252)
    g.fill()
    emblem(g,109,103,63)
    g.fillStyle='white'
    g.font='bold 79px Arial'
    g.fillText('AT&T',310,114)
    g.fillStyle='#153748'
    g.font='bold 29px Arial'
    g.fillText('PEBBLE BEACH',685,119)
    g.fillText('PRO-AM',649,154)
  })
}

function thirdGallery(scene,c,cube){
  const structures=new T.Group()
  const cream=0xfffbed,dark=0x26333a,gray=0x888b87
  const banner=tournamentBanner()
  const board=mesh(scene,new T.PlaneGeometry(4.12,1.05),banner,-3.71,.487,-1.68)
  board.rotation.y=1.09
  board.rotation.x=-.1
  banner.color.setScalar(.29)
  for(let i=0;i<11;i++){
    const d=4.6+i*2.56,x=3.0+d*.02,y=c.height(x,-d)
    box(structures,gray,x,y+.44,-d,.083,.88,.083)
    for(let h of [.087,.81])box(structures,gray,x,y+h,-d-1.27,.062,.063,2.56)
  }
  for(const x of [-1.81,.77])box(scene,cube,x,.09,-11.4,.18,.18,.18)
  function tent(x,d,w){
    const y=c.height(x,-d)
    box(structures,cream,x,y+1.6,-d,w,4,w)
    const roof=mesh(structures,new T.ConeGeometry(w*.762,w*.31,4),cream,x,y+3.53+w*.155,-d)
    roof.rotation.y=Math.PI*.25
    box(structures,gray,x,y+1.4,-d+w*.504,.28*w,2.8,.09)
  }
  for(let i=0;i<5;i++)tent(-8+6*i,195,6)
  for(let i=0;i<4;i++)tent(c.turn-21-i*6.2,c.length-22,6.1)
  for(let i=0;i<5;i++)tent(c.turn+51+i*8,c.length-27,8)
  function stand(x,d,angle){
    const stage=new T.Group()
    structures.add(stage)
    stage.position.set(x,c.height(x,-d),-d)
    stage.rotation.y=angle
    for(let i=0;i<7;i++){
      const level=1+i*.54
      box(stage,cream,0,level*.5-.35,-i,14,level+.7,1.07)
      box(stage,gray,0,level+.053,-i,13.9,.091,1)
      for(let s of [-1,1])box(stage,gray,6.92*s,level+.52,-i,.041,1,.041)
    }
    box(stage,dark,0,4.74,-6.47,14,.064,.064)
    for(let i=-6;i<=6;i++)box(stage,gray,i,4.42,-6.47,.036,.72,.036)
  }
  stand(-66,229,2.94)
  stand(c.turn-28,c.length-32,1.7)
  const x=c.turn+27,d=c.length+11,y=c.height(x,-d)
  box(structures,0xc9cabe,x,y+1.34,-d,11,3.5,25)
  box(structures,dark,x,y+3.24,-d,12.3,.34,26)
  for(let i=-4;i<=4;i++)box(structures,dark,x-5.51,y+1.56,-d+i*2.6,.081,1.93,1.91)
  mergeStructures(scene,structures)
}

function mergeStructures(scene,structures){
  structures.updateMatrixWorld(true)
  const batches=new Map()
  structures.traverse(o=>{
    if(!o.isMesh)return
    const col=o.material.color.getHex()
    if(!batches.has(col))batches.set(col,[])
    batches.get(col).push(o.geometry.applyMatrix4(o.matrixWorld))
    o.material.dispose()
  })
  for(const [color,pieces] of batches){
    mesh(scene,mergeGeometries(pieces),color)
    for(const geometry of pieces)geometry.dispose()
  }
}

function fourthGallery(scene,c,cube,sign){
  const pieces=new T.Group()
  const cream=0x979998,rail=0x909397
  const panel=mesh(scene,new T.PlaneGeometry(.66,1.68),sign,-2.46,.804,-8.85)
  panel.rotation.y=.26
  for(const [d,dist] of [[14.5,1.31],[19.8,1.24]])for(const side of [-1,1]){
    const x=dist*side
    box(scene,cube,x,c.height(x,-d)+.09,-d,.186,.18,.18)
  }
  for(const s of [-1,1]){
    const banner=tournamentBanner()
    const board=mesh(scene,new T.PlaneGeometry(3.38,1.05),banner,s*3.48,.475,-2.55)
    board.rotation.set(-.21,-s*1.21,0,'YXZ')
    banner.color.setScalar(s>0?.31:.84)
    const support=box(pieces,0x1888ba,s*3.74,.46,-2.7,3.38,1.05,.11)
    support.rotation.set(.39,-s*1.21,0,'YXZ')
  }
  // Concrete stair and its two runs of steel balustrade on the right.
  box(pieces,cream,8.83,1.45,4.11,5.89,3.92,12)
  for(let j=0;j<19;j++){
    const h=3.4*(1-j/19),z=-2.01-j*.241
    box(pieces,cream,8.83,.5*h-.16,z,5.89,h+.32,.249)
    box(pieces,rail,5.92,h+.54,z,.033,1.08,.037)
  }
  const slope=box(pieces,rail,5.92,2.84,-4.14,.065,.051,5.74)
  slope.rotation.x=-.639
  for(let j=0;j<=48;j++)box(pieces,rail,5.92,3.98,-1.91+j*.245,.033,1.09,.033)
  for(const h of [3.56,4.48])box(pieces,rail,5.92,h,4.12,.062,.061,12.11)
  // Slatted wood boundary follows the trees beyond the tee.
  const rng=random(19461)
  for(let j=0;j<340;j++){
    const d=25+j*.22,x=7.71+d*.14,h=1.64+rng()*.09
    box(pieces,j%3===1?0x746751:0x655644,x,c.height(x,-d)+h*.45,-d,.083,h,.214)
  }
  mergeStructures(scene,pieces)

  // The tee for five, its marshals' sign and the houses across the cove
  // are visible again from the putting line.
  const next=signTexture({number:5,par:3,yards:203})
  mesh(scene,new T.PlaneGeometry(.94,2.23),next,6.02,-1.28,-344)
  for(const [x,d] of [[14,349],[17,349]])box(scene,cube,x,c.height(x,-d)+.096,-d,.18,.194,.18)
  for(const [x,d,width] of [[-3,385,17],[11,394,23],[34,398,11],[81,435,19],[-27,209,16]]){
    hospitality(scene,c,x,d,width)
  }
  for(const [x,d,h,w] of [[33,356,8.17,5.9],[36,361,6.74,6.3],[3,345,5.42,4.59]]){
    cypress(scene,x,c.height(x,-d),-d,h,w,d,.082)
  }
}


function fifthGallery(scene,c){
  const banner=tournamentBanner()
  const board=mesh(scene,new T.PlaneGeometry(3.86,1.04),banner,-3.18,.477,-3.15)
  board.rotation.set(-.22,1.03,0,'YXZ')
  banner.color.setScalar(.47)
  scoringTower(scene,c,-6.93,c.length+9.59,.13,5)
  scoringTower(scene,c,-4.04,c.length+9.95,.13,0,.8)
  for(const [x,v,h,w] of [[2.2,12.4,17.4,15.7],[4.18,15.2,13.8,5.5],[6.4,17.7,14.1,5.83]]){
    const z=-c.length-v
    cypress(scene,x,c.height(x,z),z,h,w,7283+Math.floor(x*140),-.039)
  }
  const logo=sponsorSign()
  logo.emissiveMap=logo.map
  logo.emissive.setHex(0xeeeef4)
  const x=-25.62,d=c.length-5.9
  const sign=mesh(scene,new T.PlaneGeometry(9.23,3.16),logo,x,c.height(x,-d)+2.05,-d)
  sign.rotation.y=1.55
  // Wind-stripped snag between the booth and the three live trees.
  const limbs=[]
  const up=new T.Vector3(0,1,0),rng=random(74292)
  const fork=(base,angle,length,radius,level)=>{
    const dir=new T.Vector3(Math.sin(angle),Math.cos(angle),rng()*.66-.33).normalize()
    const piece=new T.CylinderGeometry(radius*.66,radius,length+radius*.91,6)
    piece.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,dir))
    piece.translate(...base.clone().addScaledVector(dir,length*.5).toArray())
    limbs.push(piece)
    if(!level)return
    const next=base.clone().addScaledVector(dir,length)
    fork(next,.65*angle+.75*rng()-.39,length*.8,radius*.68,level-1)
    if(level>1)fork(next,angle*.6+(rng()>.5?1:-1)*.8,length*.63,radius*.55,level-2)
  }
  const base=new T.Vector3(-1.83,c.height(-1.83,-c.length-10)-.13,-c.length-10)
  fork(base,-1.06,1.24,.124,6)
  fork(base,.65,1.01,.102,6)
  mesh(scene,mergeGeometries(limbs),0xb8bcb3)
  for(const limb of limbs)limb.dispose()
  const pieces=new T.Group()
  for(let j=-4;j<=4;j++)box(pieces,0x4e564a,x-.18,c.height(x,-d)+1.64,-d+j,.06,3.32,.06)
  for(const [x,d] of [[-48,c.length+9],[-47,c.length-22],[-51,c.length+24]]){
    const y=c.rise-1.2
    box(pieces,0xded7c3,x,y+1.45,-d,7.8,3.26,14.1)
    for(const side of [-1,1]){
      const roof=box(pieces,0xab624c,x+side*2.3,y+3.58,-d,4.89,.31,15)
      roof.rotation.z=-.24*side
    }
    box(pieces,0xd8cfbd,x+2.57,y+3.42,-d+5.1,.82,2.14,.74)
    for(let j=-2;j<=2;j++)box(pieces,0x253637,x+3.96,y+1.66,-d+j*2.6,.08,1.62,1.9)
  }
  mergeStructures(scene,pieces)
}


function sixthGallery(scene,c,cube){
  const pieces=new T.Group()
  for(const side of [-1,1]){
    const banner=tournamentBanner()
    const face=mesh(scene,new T.PlaneGeometry(3.83,1.07),banner,side*3.21,.47,-2.61)
    face.rotation.set(-.235,-side*1.092,0,'YXZ')
    banner.color.setScalar(side>0?.25:.32)
    box(scene,cube,side*1.24,c.height(side*1.24,-14.5)+.09,-14.5,.18,.18,.18)
  }
  const frost=0xdfe6e6,rail=0x949799
  // A run of canvas hospitality suites is visible across the drive.
  for(let j=0;j<4;j++){
    const d=234+j*6.66,x=c.center(d)-36,y=c.height(x,-d)-1.31
    box(pieces,frost,x,y+2.27,-d,12.2,4.73,6.62)
    for(const s of [-1,1]){
      const top=box(pieces,frost,x,y+5.24,-d+s*1.71,12.66,.18,3.74)
      top.rotation.x=s*.388
    }
  }
  // Terrace and access ramp beyond the green, behind the flag.
  const z=-c.length-18.38
  const base=c.rise+.066
  for(const [x,w] of [[-1.19,2.79],[8.21,10.9]]){
    const wall=box(pieces,0x969ea6,c.turn+x,base+.92,z,w,4.16,3.1)
    wall.rotation.y=.21
    for(let j=0;j<w;j++){
      box(pieces,rail,c.turn+x-w*.5+j,base+3.51,z+.83,.038,1.11,.038)
    }
    box(pieces,rail,c.turn+x,base+4.04,z+.83,w,.052,.055)
  }
  for(let j=0;j<18;j++){
    const y=base+j*.052,d=z+5.91-j*.312
    box(pieces,rail,c.turn-3.46,(y+c.rise-.7)*.5,d,1.55,y-c.rise+.71,.32)
    for(const side of [-1,1])box(pieces,frost,c.turn-3.46+side*.75,y+.393,d,.03,.786,.03)
  }
  for(const side of [-1,1]){
    const bar=box(pieces,frost,c.turn-3.46+side*.75,base+1.226,z+3.27,.048,.048,5.82)
    bar.rotation.x=.165
  }
  mergeStructures(scene,pieces)
  hospitality(scene,c,c.turn-22,c.length+18.25,12,2)
}

// Back rail, tee banners, first gallery and the pavilion on the cart path.
// A single structure is visible in the crane, address and reverse views.
function seventhGallery(scene,c,cube,sign){
  const wood=0x776346,pieces=new T.Group(),cream=0xe4e3d9
  const panel=mesh(scene,new T.PlaneGeometry(.73,1.95),sign,3.95,.94,5.6)
  panel.rotation.y=-.32
  const banner=tournamentBanner()
  const board=mesh(scene,new T.PlaneGeometry(3.81,1.02),banner,0,.46,5.51)
  board.rotation.x=-.24
  banner.map.repeat.x=-1
  banner.map.offset.x=1
  for(const d of [7.9,13.5,18.7])for(const x of [-1.68,1.68]){
    box(scene,cube,x,c.height(x,-d)+.087,-d,.182,.174,.182)
  }
  const rail=(x,z,dx,dz,n)=>{
    const length=Math.hypot(dx,dz)
    for(let j=0;j<=n;j++){
      const a=x+dx*j,b=z+dz*j,y=c.height(a,b)
      box(pieces,wood,a,y+.43,b,.083,1.02,.091)
      if(j===n)continue
      const rise=c.height(a+dx,b+dz)-y
      for(const h of [.31,.81]){
        const bar=box(pieces,wood,a+.5*dx,y+.5*rise+h,b+.5*dz,length+.09,.071,.057)
        bar.rotation.set(0,-Math.atan2(dz,dx),Math.atan2(rise,length),'YXZ')
      }
    }
  }
  rail(-5.14,6.37,1.92,0,5)
  rail(4.46,6.37,0,-2.24,13)
  box(pieces,cream,-17.79,1.01,-19,7,3.68,17.2)
  const steel=0x7b8182
  for(let j=0;j<4;j++)box(pieces,cream,-14.96-j*.76,2.74+j*.39,-19,.81,.27,16.93)
  for(let j=0;j<44;j++){
    box(pieces,steel,-14.29,3.23,-10.53-j*.393,.044,1.03,.049)
  }
  for(let j=0;j<3;j++)box(pieces,steel,-14.29,3.02+j*.35,-19,.067,.05,17.14)
  const roof=(x,d,y,w,l)=>{
    const dark=0x252727
    box(pieces,dark,x,y-2,-d,w,4,l)
    box(pieces,steel,x,y,-d,w+.16,.21,l+.16)
    for(let j=0;j<=4;j++){
      const a=x-w/2+j*w/4
      for(const side of [-1,1])box(pieces,cream,a,y+1.64,-d+side*l/2,.1,3.28,.1)
    }
    for(let j=0;j<=5;j++)for(const side of [-1,1]){
      box(pieces,cream,x+side*w/2,y+1.64,-d-l/2+j*l/5,.11,3.28,.11)
    }
    for(const side of [-1,1]){
      box(pieces,cream,x+side*w*.25,y+3.67,-d,w*.527,.13,l+.5).rotation.z=-side*.24
      box(pieces,steel,x,y+.82,-d+side*l/2,w,.081,.07)
    }
  }
  roof(-18.1,32.6,1.3,8.3,10)
  const floor=c.height(-29,-58)+3.42
  box(pieces,0x252727,-29,floor-4.21,-58,10.83,6.93,11.2)
  roof(-29,58,floor,10.83,11.2)
  scoringTower(scene,c,-16.9,41.67,.22,0,.87)
  mergeStructures(scene,pieces)
}

// Steel-framed seating shared by the aerial inserts and greens. The local
// front of each stand faces +Z. The seats and fan origins use the same rise.
export function grandstand(scene,fans,rng,x,y,z,yaw,width,rows,board){
  const frame=new T.Group(),structure=new T.Group()
  frame.position.set(x,y,z)
  frame.rotation.y=yaw
  structure.add(frame)
  const ivory=0xe0e1d8,steel=0x909892,depth=.85,rise=.42
  for(let j=0;j<rows;j++){
    const top=1.76+rise*j,back=-depth*j
    box(frame,ivory,0,(top-1.1)/2,back,width,top+1.1,depth+.03)
    box(frame,steel,0,top-.05,back+.31,width,.091,.17)
    for(let side of [-1,1]){
      const end=side*(width/2-.09)
      box(frame,steel,end,top+.49,back,.049,1.09,.057)
      const bar=box(frame,steel,end,top+1.04,back,.048,.048,.995)
      bar.rotation.x=Math.atan(rise/depth)
    }
    for(let s=-width*.5+.46;s<width*.5-.3;s+=.61){
      if(rng()<.24||Math.abs(s)<.61)continue
      fans.push({x:x+Math.cos(yaw)*s+Math.sin(yaw)*back,y:y+top,z:z+Math.cos(yaw)*back-Math.sin(yaw)*s,yaw:yaw+rng()*.21-.1})
    }
  }
  for(let k=0;k<2;k++){
    const d=k?depth*(.5-rows):.46,top=k?1.76+rise*(rows-1):1.76
    for(let j=-width/2;j<=width/2;j+=.29)box(frame,steel,j,top+.51,d,.033,1.04,.034)
    for(const h of [.17,1.05])box(frame,steel,0,top+h,d,width+.09,.055,.048)
  }
  if(board){
    const flag=mesh(scene,new T.PlaneGeometry(width-.13,1.56),board,x+.47*Math.sin(yaw),y+.87,z+.47*Math.cos(yaw))
    flag.rotation.y=yaw
  }
  mergeStructures(scene,structure)
}

function eighthGallery(scene,c,cube,sign){
  const board=mesh(scene,new T.PlaneGeometry(3.14,1.03),tournamentBanner(),3.01,.504,.04)
  board.rotation.set(-.15,-1.33,0,'YXZ')
  const panel=mesh(scene,new T.PlaneGeometry(.89,1.71),sign,2.73,.852,2.51)
  panel.rotation.y=-2.48
  const pieces=new T.Group()
  box(pieces,0x133947,2.81,.848,2.63,.88,1.67,.19).rotation.y=-2.48
  for(const x of [-1.61,1.61])box(scene,cube,x,c.height(x,-19)+.092,-19,.18,.18,.18)
  const dark=0x222324,cream=0xe9e7dd
  box(pieces,dark,-18.56,2.08,-20.2,13.5,5.53,11.32)
  box(pieces,0x3f494d,-18.56,6.22,-20.2,12.1,3.7,9.22)
  for(let j=0;j<8;j++){
    box(pieces,cream,-25.04+1.85*j,6.59,-14.55,.089,3.89,.11)
    box(pieces,cream,-11.87,6.59,-14.55-j*1.57,.11,3.89,.089)
  }
  for(const side of [-1,1]){
    box(pieces,cream,-18.56+3.42*side,9.04,-20.2,7.06,.18,11.86).rotation.z=-.21*side
  }
  scoringTower(scene,c,c.turn+3.54,c.length+20.68,-.09,8,1.26)
  for(let j=0;j<3;j++){
    const x=c.turn-9-j*6.7,d=c.length+32+1.23*j,y=c.height(x,-d)
    box(pieces,cream,x,y+.86,-d,6.26,2.24,4.56)
    for(const side of [-1,1])box(pieces,cream,x+side*1.6,y+2.74,-d,3.74,.12,5.12).rotation.z=-side*.38
  }
  mergeStructures(scene,pieces)
}

// The reverse replay camera is below the first rows, which are above
// its line of sight to the cup. Model the underside of the chairs and
// rails in place of the solid, distant model of the grandstand.
function seatDetail(scene,c,rng){
  const group=new T.Group(),frame=new T.Group()
  const legs=[],shoes=[],shells=[]
  const steel=0xaab3b8
  const make=(list,color,x,y,z,w,h,d,angle=0)=>list.push({color,x,y,z,w,h,d,angle})
  for(let row=0;row<4;row++){
    const z=.76+row*.94,y=1.03-.134*row
    for(let i=-6;i<=6;i++){
      const x=i*.69+.07
      const shade=pick([0x24282e,0x383d47,0x505661],rng)
      const fabric=pick(pants,rng)
      make(shells,shade,x,y,z,.332,.064,.281)
      make(shells,shade,x,y+.24,z-.235,.328,.334,.056,-.16)
      make(shells,pick(clothes,rng),x,y+.41,z,.244,.374,.183)
      for(const side of [-1,1]){
        const ankle=x+side*(.118+.048*rng())
        const foot=.081*rng()
        make(legs,fabric,ankle,y-.112,z+.32,.081,.265,.079,.1)
        make(legs,fabric,x+side*.107,y+.104,z+.144,.104,.105,.237)
        make(shoes,pick([0x312f2d,0x16171c,0xa7a9ac],rng),ankle,y-.342,z+.392,.073,.071,.15,foot)
        make(shoes,0x131419,ankle,y-.38,z+.392,.076,.034,.15,foot)
        box(frame,steel,x+.303*side,y-.21,z,.031,.47,.029)
        box(frame,steel,x+.303*side,y-.422,z,.027,.031,.72)
      }
      box(frame,steel,x,y-.422,z-.34,.68,.036,.034)
      box(frame,steel,x,y-.063,z+.13,.66,.027,.038)
    }
  }
  mergeStructures(group,frame)
  const dummy=new T.Object3D()
  for(const list of [shells,shoes,legs]){
    const geo=new T.SphereGeometry(1,14,10)
    const batch=new T.InstancedMesh(geo,new T.MeshStandardMaterial({roughness:.81}),list.length)
    list.forEach(({x,y,z,w,h,d,angle,color},i)=>{
      dummy.position.set(x,y,z)
      dummy.rotation.x=angle
      dummy.scale.set(w,h,d)
      dummy.updateMatrix()
      batch.setMatrixAt(i,dummy.matrix)
      batch.setColorAt(i,new T.Color(color))
    })
    group.add(batch)
  }
  group.position.copy(c.pin).add(new T.Vector3(1.12,2.27,-17.94))
  group.rotation.y=-.062
  group.visible=false
  scene.add(group)
  return group
}

// Local +Z points back down the fairway. The two storeys of seating,
// timing tower and recording booth wrap around the landward side.
function finalGallery(scene,c,far,rng){
  const root=new T.Group(),pieces=new T.Group(),crowd=[]
  const white=0xf3f1e9,steel=0x434c52,slate=0x313e46
  for(const [x,d,h,w] of [[10.09,236.2,12.7,12.54],[c.turn+22.3,c.length+2.2,11.97,10.08]]){
    cypress(scene,x,c.height(x,-d),-d,h,w,18)
  }
  root.rotation.y=.587
  root.position.copy(c.pin)
  scene.add(root)
  const base={height:()=>0}
  const board=standBoard()
  for(const [x,z,angle,width] of [[11.4,-18.61,-.14,15.66],[25.41,-14.35,-.49,15.2],[36.44,-5.86,-.82,13.2]]){
    grandstand(root,crowd,rng,x,0,z,angle,width,6,board)
    const back=new T.Group()
    back.position.set(x,4,z)
    back.rotation.y=angle
    pieces.add(back)
    box(back,white,0,3.39,-10.9,width,7.21,1.5)
    box(back,slate,0,5.07,-10.07,width-.58,2.73,.15)
    for(let a=-width/2;a<=width/2;a+=2.31){
      box(back,white,a,5.17,-5.88,.115,3.6,.114)
      box(back,steel,a,7.37,-8.36,.07,.061,8.44).rotation.x=-.18
    }
    box(back,white,0,7.33,-8.36,width+.22,.12,8.54).rotation.x=-.18
    grandstand(root,crowd,rng,x-5.33*Math.sin(angle),3.96,z-5.33*Math.cos(angle),angle,width,5,board)
  }
  for(let row=0;row<2;row++){
    for(let j=0;j<62;j++){
      const x=32.8+row*.66+.21*rng(),z=-4.46+.67*j
      const world=new T.Vector3(x,0,z).applyQuaternion(root.quaternion).add(root.position)
      if(rng()>.21)crowd.push({x,y:c.height(world.x,world.z)-c.rise,z,yaw:-1.37})
    }
  }
  for(const fan of crowd){
    const pos=new T.Vector3(fan.x,fan.y,fan.z).applyQuaternion(root.quaternion).add(root.position)
    far.push({...pos,yaw:fan.yaw+root.rotation.y})
  }
  scoringTower(root,base,2.8,18.75,.01,18,.99)
  box(pieces,white,-1.76,2.74,-20.3,6.84,6.36,5.77)
  box(pieces,slate,-1.56,4.4,-17.388,4.35,.57,.13)
  box(pieces,white,-1.56,4.81,-17.31,5.12,.15,.52)
  box(pieces,0x6c7570,-1.72,6,-20.31,7.11,.2,6.1)
  const screen=new T.Group()
  screen.position.set(-7.58,0,-18.52)
  screen.rotation.y=.743
  screen.scale.set(.91,.819,1)
  root.add(screen)
  box(screen,white,0,3.84,-1.72,11.31,8.39,3.2)
  box(screen,slate,0,4.41,-.06,11.41,9.18,.11)
  for(const side of [-1,1]){
    box(screen,steel,5.64*side,6.27,-1.31,.106,5.41,.115)
    for(let j=0;j<6;j++)box(screen,steel,5.64*side,3.35+.96*j,-.61,.09,.082,1.28)
  }
  const logo=signage(1024,820,(g,w,h)=>{
    g.fillStyle='#fffdf4'
    g.fillRect(0,0,w,h)
    g.fillStyle='#123e72'
    g.fillRect(0,548,w,272)
    g.save()
    g.beginPath()
    g.arc(512,274,233,0,Math.PI*2)
    g.clip()
    g.fillStyle='#25669c'
    g.fillRect(0,0,w,531)
    g.fillStyle='#8ac8f1'
    g.fillRect(0,254,w,255)
    g.fillStyle='#174c70'
    g.fillRect(0,355,w,204)
    g.fillStyle='#315b25'
    g.beginPath()
    g.ellipse(432,490,175,58,.16,0,Math.PI*2)
    g.fill()
    g.fillStyle='#21372c'
    g.fillRect(499,300,23,167)
    for(const [x,y,rx,ry] of [[458,324,70,26],[549,292,81,29],[487,291,57,22]]){
      g.beginPath()
      g.ellipse(x,y,rx,ry,-.13,0,Math.PI*2)
      g.fill()
    }
    g.fillStyle='white'
    g.font='bold 39px Arial'
    g.fillText('AT&T',512,116)
    g.fillText('PEBBLE BEACH',512,162)
    g.fillText('PRO-AM',512,207)
    g.restore()
    emblem(g,374,677,88)
    g.fillStyle='white'
    g.font='bold 39px Arial'
    g.textAlign='left'
    for(const [i,s] of ['AT&T','PEBBLE BEACH','PRO-AM'].entries())g.fillText(s,490,628+i*46)
  })
  mesh(screen,new T.PlaneGeometry(11.33,9.02),logo,0,4.45,.01)
  for(let i=0;i<6;i++)hospitality(pieces,base,-16+11.93*i,38.8,11.7,3)
  for(let j=0;j<3;j++){
    for(let i=0;i<105;i++){
      const d=333+i*.89,x=c.center(d)+28.21+.73*j+.7*Math.sin(d*.16)
      if(rng()>.13)far.push({x,y:c.height(x,-d),z:-d,yaw:-1.16+.32*rng()})
    }
  }
  for(let j=0;j<6;j++){
    const wing=new T.Group()
    wing.position.set(48,0,9+j*11.71)
    wing.rotation.y=-1.44
    pieces.add(wing)
    hospitality(wing,base,0,0,11.5,2)
  }
  mergeStructures(root,pieces)
  // The baked stand shadow also covers distant terrain outside
  // the small dynamic map used for the player and pine.
  root.traverse(part=>{part.castShadow=false})
  const villas=new T.Group()
  for(const d of [169,203,229,261,283,345,389]){
    const wing=new T.Group()
    const x=c.center(d)+42.62
    wing.position.set(x,c.height(x,-d)-.62,-d)
    wing.rotation.y=-1.23+.42*rng()
    villas.add(wing)
    hospitality(wing,base,0,0,21.43,1)
  }
  hospitality(villas,base,3,-17,33.82,2)
  hospitality(villas,base,28,-21,18.18,2)
  mergeStructures(scene,villas)
  box(scene,white,10.76,1.64,-7.1,5.7,4.68,11.2)
  for(let j=0;j<4;j++){
    const x=18.7+.85*j,d=25.8+j*6.6
    box(scene,white,x,1.08,-d,6,3.62,6.2)
    mesh(scene,new T.ConeGeometry(4.46,1.83,4),white,x,3.8,-d).rotation.y=Math.PI/4
  }
}
