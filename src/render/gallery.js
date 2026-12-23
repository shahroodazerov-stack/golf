import {peakedTent,studio,suite} from './marquee.js'
import {cullInstances} from './visibility.js'
import { smooth } from '../game/physics.js'
import * as T from 'three'
import {markerPairs, teeRope, clubhouse} from './peninsula.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { built, SCRIM } from './built.js'
import { random, secondPoint, GREEN_TURN, closingPine } from '../game/course.js'
import { cornerGallery } from './firstBank.js'
import { teeSpectators, retainingWall } from './firstTeeGallery.js'
import { hamlet } from './house.js'
import { villa } from './villa.js'
import { cypress } from './trees.js'
import { mesh, box, texture } from './common.js'
import { galleryLOD,portraitLimit } from './spectatorLOD.js'
import { readCast } from './cast.js'
import { dressCast } from './castMaterial.js'
import { rests,seatDrop } from './spectatorMotion.js'
import { outfits,outfitFor,faceFor,stature } from './wardrobe.js'
import { spectatorGeometry } from './spectatorGeometry.js'
import { spectatorMotion } from './spectatorMotion.js'
import { dressSpectators } from './spectatorMaterial.js'
import { lowerSeats } from './spectatorChairs.js'
import { tournamentSeal, drawTeeWall, drawTeeMat, drawSaluteBoard } from './teeSigns.js'
import { backBank, seatedStand, teeSeats, fifteenthSeats } from './spectatorStands.js'

const clothes=[0x132f57,0x244069,0xffffff,0xe7ecf3,0xb5cede,0x202028,0xc8443a,0xe9b5a4,0x1d795f,0x2382ad,0x808aa4,0x501f2c,0xddd6b1,0xf1f1ec]
const pants=[0x404956,0x968d74,0xe3d2b2,0xc9ad7d,0x30323a,0x18191b,0x7d8798,0xffffff]
const skins=[0xe3ac8d,0xa17054,0xc48b6d,0xd7946d,0x704631,0xe6bc9b,0xb5795c,0xf1c5a6]
const denim=[0x3d5478,0x2c3d5c,0x5f7ca0,0x1f2a40,0x7f95ae,0x2a2c33]
const summer=[0x9dd8ec,0xf2a9c2,0x376f84,0x245547,0x4155a0,0xe8dcca,0xf4f4ed,0x323342]
const caps=[0xeeeeea,0xebe2d3,0x283c55,0x242527,0x4276a4,0xb7343f,0xe7e8e1]
const pick=(a,rng)=>a[Math.floor(rng()*a.length)]

// One set of figures: the ten dressed people for those near enough to have a
// face, and one plain figure for the rest.
export async function loadFans(){
  const path=import.meta.env.BASE_URL+'assets/'
  const [plain,cast]=await Promise.all([fetch(path+'fan.json').then(r=>r.json()),fetch(path+'cast.bin')])
  if(cast.ok){
    plain.cast=readCast(await cast.arrayBuffer())
    plain.cast.atlas={colour:texture('cast-albedo.webp',true,false),relief:texture('cast-normal.webp',false,false)}
    for(const map of Object.values(plain.cast.atlas))map.flipY=false
  }
  return plain
}

// People come in pairs and small parties. Some stand half turned to whoever is
// beside them, and only their heads follow the play.
function company(items,i,yaw){
  const roll=k=>{const v=Math.sin(items[k].x*91.7+items[k].z*47.3)*43758.5453;return v-Math.floor(v)}
  for(const k of [i+1,i-1]){
    const other=items[k]
    if(!other||other.seated||roll(Math.min(i,k))>.2)continue
    const dx=other.x-items[i].x,dz=other.z-items[i].z
    if(Math.hypot(dx,dz)>1.5)continue
    const turn=Math.atan2(dx,dz)-yaw
    return Math.max(-.95,Math.min(.95,.62*Math.atan2(Math.sin(turn),Math.cos(turn))))
  }
  return 0
}

export function people(scene,items,model,rng,time,cheer,castShadow=false){
  if(!items.length)return
  const {cast}=model
  const geometry=spectatorGeometry(model)
  const audience=new T.InstancedMesh(geometry,new T.MeshLambertMaterial(),items.length)
  const attributes={trousers:[],complexion:[],hat:[],wardrobe:[],motion:[],look:[]},who=[],crowd=[]
  const dummy=new T.Object3D(),color=new T.Color()
  items.forEach(({x,y,z,yaw,exposure=1,seated=false,style={}},i)=>{
    // Keep the course generator on the same 13 samples per person. Draw
    // extra wardrobe choices from the spectator's own stream.
    const width=rng(),height=rng(),turn=rng(),stance=rng()
    const shirt=pick(clothes,rng),bottom=pick(pants,rng),skin=pick(skins,rng)
    const capped=rng()<.47,hat=pick(caps,rng)
    const phase=rng(),rest=rng(),reaction=rng(),pace=rng()
    const detail=random(Math.imul((phase*4294967296)^0x73a46fb1,0x9e3779b1))
    const outfit=outfits[who[i]=style.outfit??outfitFor(style,seated,detail)],woman=!!outfit.woman
    // The real figures have their own build. Vary it only a little.
    const own=!Object.keys(style).length
    const h=(style.height??.9+.1*height)*(cast?1.83/stature(woman):1)*(seated&&!style.height?.99:1)*(own?woman?.95:1.025:1)
    const w=cast?h*(.95+.1*width):(.872+.282*width)*(1-.105*outfit.shape)
    crowd.push({x,y,z,tall:h*(cast?stature(woman):1.83),drop:seated?seatDrop*h:0})
    dummy.position.set(x,y-.017,z)
    dummy.scale.set(w,h,w)
    dummy.rotation.set(0,yaw+(seated?.22:.52)*(turn-.5)+(own&&!seated?company(items,i,yaw):0),0)
    dummy.updateMatrix()
    audience.setMatrixAt(i,dummy.matrix)
    audience.setColorAt(i,color.set(style.shirt??(woman && detail()<.6?pick(summer,detail):shirt)))
    // Fourth channels carry hem style, hair shade, exposure and shirt
    // pattern. Their signs select sunglasses, a cap and dark shoes.
    attributes.trousers.push(...color.set(style.trousers??(outfit.denim?pick(denim,detail):bottom)).toArray(),outfit.hem)
    let shade=detail(),tone=color.set(style.skin??skin).toArray(),look=[0,0,1]
    if(cast){
      const faces=cast.faces[woman?'woman':'man'],face=faces[faceFor(faces,style.skin===undefined?null:tone,detail)]
      const light=.9+.2*detail()
      tone=face.tone.map(v=>v*light)
      shade=face.hair[0]+(face.hair[1]-face.hair[0])*shade
      look=[...face.at,light]
    }
    attributes.complexion.push(...tone,Math.max(.001,shade)*(detail()<.24?-1:1))
    const wearsCap=style.cap===undefined?capped:style.cap!==null
    attributes.hat.push(...color.set(style.cap??hat).toArray(),wearsCap?exposure:-exposure)
    // Values 2–4 encode the seated version of the -1 to 1 stance.
    const pattern=style.shirt===undefined?detail():.6
    attributes.wardrobe.push(outfit.shape,stance*2-1+(seated?3:0),outfit.sleeve,pattern*(detail()<.31?-1:1))
    const shoes=detail(),idle=own&&!seated?detail():1
    attributes.motion.push(phase*2-1,style.rest??(idle<.22?outfit.hem===3?rest:rests.pockets:idle<.32?rests.cup:idle<.38?rests.reading:idle<.405?rests.binoculars:rest),style.reaction??reaction,pace)
    attributes.look.push(...look,shoes+(own&&!seated&&detail()<.13?2:0))
  })
  const wear=(geometry,size,values)=>{
    for(const name of Object.keys(attributes)){
      geometry.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(values?attributes[name]:size*4),4))
    }
  }
  wear(geometry,items.length,true)
  audience.castShadow=castShadow
  audience.receiveShadow=true
  dressSpectators(audience,spectatorMotion(audience,time,cheer))
  if(!cast){
    cullInstances(audience,.57)
    audience.userData.crowd=crowd
    scene.add(audience)
    return
  }
  const figures=cast.people.map((person,k)=>{
    const size=who.filter(w=>w===k).length
    if(!size)return []
    return person.geometries.map((shape,level)=>{
      const geometry=shape.clone(),n=level?size:Math.min(size,portraitLimit)
      wear(geometry,n)
      const mesh=new T.InstancedMesh(geometry,new T.MeshLambertMaterial(),n)
      mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(n*3),3)
      mesh.castShadow=castShadow
      mesh.receiveShadow=true
      dressCast(mesh,spectatorMotion(mesh,time,cheer,person.figure),cast.atlas,person)
      return mesh
    })
  })
  const standing=galleryLOD(audience,who,figures)
  standing.userData.crowd=crowd
  scene.add(standing)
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
  return built(new T.MeshLambertMaterial({map,side:T.DoubleSide}),'PRINT')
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
    if(c.number===1&&!marker){
      grad.addColorStop(0,'#57b6d0')
      grad.addColorStop(.51,'#bbe5ed')
      grad.addColorStop(.74,'#d8eff1')
      grad.addColorStop(1,'#edf3ec')
    }else{
      grad.addColorStop(0,'#69c5df')
      grad.addColorStop(1,'#188ebd')
    }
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

// Suites wait here with the places of their guests until the whole gallery
// stands. Then a hole draws all of them at once.
let guests=[],village=new T.Group()
function invite(scene,places,site){
  scene.updateWorldMatrix(true,false)
  site.updateMatrix()
  const at=scene.matrixWorld.clone().multiply(site.matrix),turn=Math.atan2(at.elements[8],at.elements[10])
  for(const {x,y,z,yaw} of places){
    const p=new T.Vector3(x,y,z).applyMatrix4(at)
    guests.push({x:p.x,y:p.y,z:p.z,yaw:yaw+turn})
  }
}
function hospitality(scene,c,x,d,width,levels=1,yaw=0,yard=scene.isScene&&scene) {
  const parts=new T.Group()
  parts.position.set(x,c.height(x,-d),-d)
  parts.rotation.y=yaw
  const places=suite((color,geometry)=>mesh(parts,geometry,color),{width,levels,seed:Math.round(x*37+d*101+width)})
  if(yard)invite(yard,places,parts)
  if(scene.isScene)village.add(parts)
  else mergeStructures(scene,parts)
}

// Spectators form two ropes behind the green. Limit dynamic shadows to
// this group so the low sun reaches the turf between the spectators.
// Leave one metre of grass along the scalloped bunker edge. Calculate
// the outer rows from the same rope so they never converge inside a bay.
export function fifteenthRope(c,d,row){
  let x=c.turn-23.4
  for(let k=0;k<20&&c.sand(x,d)<1.05;k++)x-=.38
  return x-row*.76
}

function fifteenthGallery(scene,c,model,rng,far,time,cheer,shade){
  const crowd=backBank(c,rng)
  function addFan(x,d,yaw){
    far.push({x,y:c.height(x,-d),z:-d,yaw,exposure:.72})
    shade.shadow(x,-d,1.64,.42)
  }
  for(let j=0;j<3;j++){
    for(let i=0;i<54;i++){
      const x=c.turn+19.29+j*.71+.44*rng(),d=c.length-27.7+.65*i
      if(rng()>.27)addFan(x,d,-1.46)
    }
    for(let i=0;i<124;i++){
      const d=218.4+.665*i
      const x=fifteenthRope(c,d,j)-rng()*.18
      if(rng()>.21)addFan(x,d,1.4)
    }
    for(let i=0;i<75;i++){
      const x=c.turn-19.2+i*.64,d=c.length+29.28+j*.82+rng()*.57
      if(rng()>.57)addFan(x,d,.17)
    }
  }
  people(scene,crowd,model,rng,time,cheer,true)
  const structures=new T.Group()
  const white=0xd8e0e8,steel=0x9ba6ad,glass=0x4d6271
  const board=standBoard()
  board.color.setRGB(.69,.8,.95)
  function pavilion(x,d,length,base,lower=false){
    const angle=lower?.26:0
    const scale=lower?1.22:1.19
    const reach=lower?1:4.45
    const span=length-2*reach
    const frame=new T.Group()
    frame.position.set(x,base,-d)
    frame.rotation.y=angle
    frame.scale.y=scale
    structures.add(frame)
    box(frame,white,-5,.16,0,10,4.62,length)
    box(frame,glass,-6,4.42,0,7.84,4.06,span)
    // Cross ribs and end walls under a low pitched canvas roof.
    for(const side of [-1,1]){
      const roof=box(frame,white,-6+side*2.09,7.13,0,4.61,.135,span+.56)
      roof.rotation.z=-side*.344
      for(let z=-span/2;z<=span/2+.01;z+=span/Math.ceil(span/4.54)){
        const rib=box(frame,steel,-6+side*2.09,7.216,z,4.61,.086,.143)
        rib.rotation.z=-side*.344
      }
      const end=side*(span*.5+.07)
      for(let k=0;k<9;k++)box(frame,white,-6,6.46+k*.166,end,8.39-.912*k,.19,.072)
      box(frame,white,-6,4.47,end,7.93,4.11,.084)
      if(!lower)box(frame,glass,-3.42,4.33,end+.07*side,2.57,3.78,.087)
    }
    for(let i=0;i<=length;i++){
      const z=i-length/2
      if(Math.abs(z)<span/2&&i%3===1)box(frame,white,-2.07,4.42,z,.12,4.12,.12)
      box(frame,steel,-.08,3.019,z,.053,1.12,.056)
      if(rng()<.67){
        const p=frame.localToWorld(new T.Vector3(-.51-rng()*.39,2.47,z))
        far.push({x:p.x,y:p.y,z:p.z,yaw:1.52+angle,exposure:lower?.86:.5})
      }
    }
    for(const y of [2.62,3.55])box(frame,steel,-.08,y,0,.068,.063,length)
    for(const y of [2.88,4.65,6.39])box(frame,white,-2.05,y,0,.11,.078,span)
    if(lower){
      for(let i=0;i<length;i+=6.38)box(frame,steel,.01,1.24,i-length/2,.062,2.4,.123)
    }else{
      const wall=mesh(scene,new T.PlaneGeometry(length,2.35),board,x+.017,base+1.69,-d)
      wall.rotation.y=Math.PI/2
    }
  }
  pavilion(-32.05,321.19,35,-9.11)
  pavilion(-31.77,186.59,54,-5.57,true)
  const banner=built(board.clone(),'PRINT')
  banner.color.setRGB(.326,.416,.54)
  structures.add(seatedStand(scene,far,rng,fifteenthSeats(c),banner))
  cypress(scene,c.turn+18.45,c.height(c.turn+18.45,-355.21),-355.21,11.9,6.2,151)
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
  // The pier and shoreline fence sit behind the row of pines on
  // the left. Batch the timbers and rails into the same two draws.
  const coast=new T.Group()
  const pier=new T.Group()
  coast.add(pier)
  pier.position.set(-118,-17.5,-475)
  pier.rotation.y=.626
  const wood=0x766e5d,rail=0xafafa6
  box(pier,wood,0,-.5,53,6.5,1,106)
  for(const side of [-1,1]){
    box(pier,rail,side*3.1,1,53,.16,.14,106)
    for(let d=0;d<=106;d+=4.25){
      box(pier,wood,side*2.94,-3.31,d,.57,7.8,.57)
      box(pier,rail,side*3.1,.5,d,.12,1,.12)
    }
  }
  box(pier,rail,0,1.57,4,4.3,3.14,3.7)
  box(pier,wood,0,3.12,4,5.7,.31,4.7)
  box(pier,rail,-2.9,4.21,1,.23,8.5,.26)
  for(let x=-61;x<16;x+=2.5){
    const d=309+.43*(x+40)+3.8*smooth(-5,18,x),y=c.height(x,-d)
    box(coast,wood,x,y+.22,-d,2.91,1.37,.27).rotation.y=.406
    box(coast,rail,x,y+.924,-d,2.91,.071,.35).rotation.y=.406
    box(coast,rail,x,y+.43,-d+.153,.145,1.23,.14)
  }
  const homes=hamlet(scene,c)
  for(const [x,d,width,yaw] of [[-18,423,19,.1],[6,429,25,-.07],[81,407,28,-.16],[91,390,25,-.3]]){
    homes.cottage(x,d,yaw,{width,depth:11,eave:3.7,style:'mission'})
  }
  homes.finish()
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
  const [tx,td]=point(-3.87,23.6)
  scoringTower(scene,c,tx,td,-.48,16,1.04)
  const logo=sponsorSign(true)
  const [lx,ld]=point(-10.81,-28.03)
  const letters=mesh(scene,new T.PlaneGeometry(7.42,2.13),logo,lx,c.rise+.47,-ld)
  letters.rotation.y=2.423
  logo.side=T.FrontSide
  const back=built(logo.clone(),'PRINT')
  back.side=T.BackSide
  back.color.setScalar(.55)
  mesh(scene,letters.geometry,back,lx,c.rise+.47,-ld).rotation.y=2.423
  logo.emissive.setScalar(.78)
  back.emissive.setScalar(.12)
  for(let i=0;i<5;i++){
    const post=box(scene,0xc6c6bb,lx-2.7+i*1.33,c.rise-1.43,-ld-2.17+i*1.16,.069,3.82,.08)
    post.rotation.y=2.423
    const brace=box(coast,rail,lx-3.15+i*1.33,c.rise-1.36,-ld-1.62+i*1.16,.062,3.87,.082)
    brace.rotation.set(.36,2.423,0,'YXZ')
  }
  mergeStructures(scene,coast)
  hospitality(scene,c,c.turn-24.6,c.length+47.3,13)
  hospitality(scene,c,c.turn+57.7,c.length+6.1,17.1)
  hospitality(scene,c,c.turn+58.63,c.length-1.39,13.7)
}

export const openingMarkers=[[-1.755,.016,.78],[1.66,-.065,-.78]]

export function teeSign(c){
  // The board's edge just touches the path. The walk and address see
  // it from different distances, so a horizontal screen offset drifts.
  if(c.number===1){
    const x=4.768,z=-5.65,height=1.79
    return {x,y:c.height(x,z)+height/2-.022,z,height}
  }
  const x=c.number===2?2.32:4.84
  const z=c.number===2?-3.46:-5.77
  const y=c.number===2?1.02:c.height(x,z)+.784
  const height=1.58*(c.number===2?1.29:1)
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
  [-.35,28.56],[2.6,28.94],[7.8,25.66],[12.81,20.47],[17.38,16.9],
  [20.28,10.7],[20.7,4.8],[19.36,-3],[18.1,-9.8],
  [16.36,-14.2],[14.5,-19.4],[12.14,-26.5],[12.4,-32.5],
  [16.6,-41.5],[18.6,-46.2],[19.85,-52.7],[17.34,-62],
  [14.2,-73.7],[11.7,-81.4],[10.5,-88.14],[10.7,-96.7],[11.5,-100.1]
].map(([a,b])=>new T.Vector2(a,b)))

export function firstApproachGallery(c){
  const rng=random(121635)
  const fans=cornerGallery(c)
  const length=firstRope.getLength()
  // Behind the green a walkway separates the spectators along the rope
  // from a looser row of groups standing higher on the bank.
  for(let row=0;row<5;row++){
    for(let m=rng()*1.25;m<length;m+=.617+rng()*.178){
      const s=m/length
      const p=firstRope.getPointAt(s)
      const bank=smooth(-14,11,p.y)
      const thin=smooth(-71,-92,p.y)
      const skip=[.058,.186,.34,.42,.79][row]+thin*row*.158+bank*row*.141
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

export function doglegRope(c,d,row){
  return c.center(d)-c.width(d)-2.16-row*.72-4.48*smooth(354,299,d)
}

export function gallery(scene,c,model,shade){
  guests=[]
  village=new T.Group()
  const crowd=spectators(scene,c,model,shade)
  mergeStructures(scene,village)
  // They draw from their own stream, so nobody else on the course changes.
  people(scene,guests,model,random(c.number*977+5),crowd.time,crowd.cheer)
  return crowd
}

function spectators(scene,c,model,shade){
  const rng=random(c.number*19223)
  const time={value:0},cheer={value:0,target:{value:new T.Vector3()}}
  const far=[],near=[]
  function fan(x,d,yaw,style,exposure){
    if(c.number===18&&(x<c.center(d)+4||d<29||d>38))return
    if(c.number===18)x+=3.28
    if(c.number===17&&(d>93||x<0))return
    if(c.number===16&&(d>289||d>90&&d<208||d>206&&x<c.center(d)+1))return
    if(c.number===15&&(d>92||x>0||d<25))return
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
    if(c.number===9&&(d<41&&x>0||d>211))return
    if(c.number===7||c.number===8&&(x>0&&d<124||d>142&&d<378))return
    const y=c.height(x,-d)
    if(c.shore(x,d)<1.2||c.sand(x,d)<.45||c.green(x,d)<2.1)return
    if(c.number===6 && (x>0&&d<120||d>180&&d<405&&x>c.center(d)-24||d>c.length-47))return
    if(c.number===5 && (x>0 || d<33 || d>c.length-36 && x>-19 && d<c.length+5))return
    if(c.number===4 && (x>0&&d<135||d>c.length-10||d>170&&x>c.center(d)-28))return
    if(c.number===2 && d<121 && x>0)return
    if(c.number===3 && (d<115 && x<0 || d>115 && d<285 && x>-60 &&
      !(x< -48&&d>=213&&d<254||x>20&&d<192)))return
    const target=d<31?near:far
    target.push({x,y,z:-d,yaw,style,exposure})
    shade.shadow(x,-d,1.62,.45)
  }
  // Galleries follow the ropes down both sides of the tee and outside the turn.
  if(c.number===1){
    for(const p of teeSpectators(c))fan(p.x,p.d,p.yaw,p.style,p.exposure)
  }else for(const side of [-1,1]) {
    for(let j=0;j<2;j++){
      for(let d=11.7;d<111;d+=.63+rng()*.34){
        if(c.number===7&&d>33||c.number===17&&side===-1||side===1&&d<28||rng()<.23||d>58&&d<72)continue
        if(c.number===3||c.number===17||c.number===10)continue
        const margin=c.number===2?4.66:6.4
        const row=Math.min(1,d/81)*14.5
        const x=side*(margin+row+j*.69+rng()*.28)
        fan(x,d,-side*.86)
      }
    }
  }
  for(let d=126;d<c.length-10;d+=.71+rng()*.37){
    if(rng()<.27)continue
    if(c.number===1&&d>226||c.number===2&&d>c.length-30||c.number===6&&d>200)break
    const side=c.coast===1 || c.number===13?-1:1
    const rope=c.number===1?c.path(d)-2.3-rng()*.89:c.center(d)+side*(c.width(d)+4.9+rng()*1.8)
    if(c.number===2&&d>170&&d<311)continue
    if(c.number===16&&d>190||c.number===10&&d<321||c.number===13&&d>233)continue
    fan(rope,d,-side*1.73)
    if(c.number===1 && d>190){
      if(rng()>.19)fan(rope-.64,d+.34,-1.32)
      if(rng()>.42)fan(rope-1.27,d+.13,-1.18)
    }
  }
  if(c.number===1){
    villa(scene,c)
    // One suite looks over the gallery at the tee shots. The others stand in a
    // row down the path.
    hospitality(scene,c,-15.4,60,12.3,1,Math.PI/2-.06)
    hospitality(scene,c,-21.3,73.6,7.36,1,.128)
    for(let j=0;j<5;j++)hospitality(scene,c,-25.83-j*5.21,83.3+j*10.14,8.77,1,.232)
    for(const p of firstApproachGallery(c)){
      const along=.537*(p.x-c.turn)+.844*(p.d-c.length)
      fan(p.x,p.d,p.yaw,p.style,1+.25*smooth(-4,17,along))
    }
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
    const corner=random(16540)
    for(let row=0;row<2;row++)for(let i=0;i<34;i++){
      const d=9.02+i*.79+corner()*.17
      const x=6.99+.039*d+.72*row+corner()*.12
      if(corner()>.11)fan(x,d,-.89+.47*corner(),undefined,.48)
    }
    for(let row=0;row<2;row++)for(let i=0;i<57;i++){
      const d=218+i*.59+.23*corner(),x=-49.36-.535*(d-218)-.689*row+.54*Math.sin(.41*d)
      if(corner()>.17&&c.cut(x,d)>1.6)fan(x,d,1.11+corner()*.44,undefined,1.37)
    }
    for(let i=0;i<108;i++){
      const x=24+.56*i,d=172+corner()*2
      if(corner()>.22)fan(x,d,-2.65,undefined,1.04)
    }
    for(let i=0;i<87;i++){
      const x=-21+i*.62,d=314-.36*x+corner()
      if(corner()>.26)fan(x,d,.15,undefined,.87)
    }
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
      for(let i=0;i<231;i++){
        const d=200+i*.72+rng()*.13
        const gaps=Math.sin(.51*d)+.57*Math.cos(1.23*d)+rng()*.71
        if(d>242&&d<291&&(row>0||gaps<.38))continue
        if(d>=291&&d<310&&rng()<.41)continue
        if(d>310&&rng()<(row===0?.15:.6))continue
        const x=-13.12-10.6*smooth(224,252,d)+12.4*smooth(281,298,d)-row*.82-rng()*.29
        fan(x,d,1.18+rng()*.6,undefined,1.31)
      }
      // Follow the edge of the greenside trap, turning the
      // spectators towards the chip as they reach the first cut.
      const rope=[[-30,-47],[-24.64,-28],[-17.29,-21],[-16.89,-11],[-15.84,-4],
        [-13.34,1.47],[-10.18,6.58],[-7.73,9.56],[-5.26,11.45]]
      for(let k=1;k<rope.length;k++){
        const [x0,v0]=rope[k-1],dx=rope[k][0]-x0,dv=rope[k][1]-v0
        const n=Math.ceil(Math.hypot(dx,dv)/.68)
        for(let i=0;i<n;i++){
          if(rng()<(row===0?.048:.21))continue
          const t=(i+rng()*.25)/n
          const x=c.turn+x0+t*dx-.73*row-.31*rng()
          const d=c.length+v0+t*dv+.21*row
          if(c.sand(x,d)<.44||c.green(x,d)<2.1)continue
          const yaw=Math.atan2(c.turn-x,d-c.length)+.41*(rng()-.5)
          const target=d>c.length+3?near:far
          target.push({x,y:c.height(x,-d),z:-d,yaw})
          shade.shadow(x,-d,1.66,.48)
        }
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
    // The rope bends around the narrow shoulder of the ninth. Keep a
    // clear gap for the scorer and the path behind the back row.
    const rope=new T.SplineCurve([
      [-5.1,429.1],[-3.4,434.74],[-.92,440.36],[.9,445.4],[2.39,449.73],[5.51,453.2],[9.98,458.28]
    ].map(([x,d])=>new T.Vector2(x,d)))
    const gallery=[],row=random(91393)
    for(let j=0;j<9;j++){
      for(let m=0;m<=42;m++){
        const t=(m+.36*row())/42.41
        const p=rope.getPointAt(t),n=rope.getTangentAt(t)
        const depth=j*.79+.19*row()
        const x=p.x-depth*n.y,d=p.y+depth*n.x
        if(row()<.049+.032*j||d>462.3||d<429.1+.25*j)continue
        if(gallery.some(v=>(v.x-x)**2+(v.z+d)**2<.596**2))continue
        const yaw=Math.atan2(c.turn-x,d-c.length)
        gallery.push({x,y:c.height(x,-d),z:-d,yaw,exposure:.61+.34*row()})
      }
    }
    for(const p of gallery){
      far.push(p)
      shade.shadow(p.x,p.z,1.64,.41)
    }
    const side=random(9331)
    for(let j=0;j<3;j++){
      for(let i=0;i<219;i++){
        const d=255+i*.71+j*.19+side()*.36
        const x=-36.8+7.8*smooth(259,329,d)+18.7*smooth(342,403,d)
          +2.43*Math.sin(.158*d)-j*.87+side()*.56
        if(side()<.22||j>0&&d>342&&d<354)continue
        const y=c.height(x,-d)
        far.push({x,y,z:-d,yaw:1.36+side()*.47})
        shade.shadow(x,-d,1.62,.45)
      }
    }
    for(let j=0;j<166;j++){
      const d=258+j*.47
      const x=c.path(d)-2.9+side()*.81
      if(side()>.27)far.push({x,z:-d,y:c.height(x,-d),yaw:1.64})
    }
    for(let j=0;j<4;j++){
      for(let i=0;i<39;i++){
        const d=400+i*.73+side()*.22,x=-4.81-j*.86+side()*.33+.14*(d-412)
        far.push({x,z:-d,y:c.height(x,-d),yaw:1.36})
        shade.shadow(x,-d,1.57,.52)
      }
    }
    grandstand(scene,far,side,-54.8,c.height(-54.8,-358),-358,1.34,23.3,10,sponsorSign())
    hospitality(scene,c,-48.8,331,10)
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
    eighthRopes(scene,c,far,shade)
    grandstand(scene,far,rng,c.turn+14,-4,-c.length-20.23,-.17,13.2,8,sponsorSign())
    for(let j=0;j<3;j++)for(let i=0;i<71;i++){
      const x=c.turn-39+i*.54,d=c.length+19+j*.74+1.34*rng()
      if(x<c.turn-21||x>c.turn-2)continue
      fan(x,d,.34)
    }
    for(let i=0;i<105;i++)fan(-32+1.16*i,c.length+16+rng()*1.18,.37)
  }
  if(c.number===10){
    for(let j=0;j<2;j++){
      for(let i=0;i<128;i++){
        const x=-53-i*.643,d=236+2.74*Math.cos(i*.076)+j*.86+rng()*.32
        fan(x,d,2.24)
      }
      for(let i=0;i<37;i++){
        const x=-11.42-i*.61,d=18.1+.74*j+rng()*.43
        fan(x,d,1.57)
      }
      for(let i=0;i<94;i++){
        const d=8.93+i*.63,x=3.37-4.61*smooth(14,51,d)+.83*j+rng()*.47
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
      // Follow the outside of the long bunker, then turn in
      // towards the gallery by the scoring tower.
      for(let j=0;j<184;j++){
        const d=236+j*.817
        const edge=-20.77+.159*(d-255)+15*smooth(308,386,d)
        if(rng()<.09+.15*row)continue
        fan(edge-row*.74-rng()*.38,d,1.32,undefined,.71)
      }
      for(let j=0;j<33;j++){
        const d=5.72+j*.69
        fan(4.36+d*.091+row*.69+rng()*.23,d,-1.34)
      }
    }
    grandstand(scene,far,rng,c.turn+18.7,c.rise+.67,-c.length-15.32,-.61,15.44,8,tournamentBanner())
  }
  if(c.number===14){
    for(let j=0;j<3;j++){
      for(let i=0;i<55;i++){
        const d=9.7+i*.67
        const x=5.13-.108*d+j*.69+rng()*.29
        if(d>12&&rng()>.21)near.push({x,y:c.height(x,-d),z:-d,yaw:-1.31})
        const left=-5.73-.212*d-j*.64
        if(rng()>.09)fan(left,d,1.1)
      }
      // Follow the outside of the dogleg. A straight row would
      // cut through the fairway below the green.
      for(let i=0;i<198;i++){
        const d=272+i*.86
        const x=doglegRope(c,d,j)+rng()*.43
        if(rng()>.16)fan(x,d,.75)
      }
      for(let i=0;i<42;i++){
        const x=115+j*.69+i*.39,d=456+i*.62
        if(rng()>.08)far.push({x,y:c.height(x,-d),z:-d,yaw:.94})
      }
    }
  }
  if(c.number===18)finalGallery(scene,c,far,rng)
  if(c.number===16){
    const pick=random(16509)
    for(let j=0;j<3;j++){
      for(let d=238.8;d<290;d+=.56+.31*pick()){
        if(pick()<.2+.17*j||d>256&&d<259||d>270&&d<272)continue
        const x=29.8+1.41*Math.cos(.24*d)+.9*j+.46*pick()+6.8*smooth(257,279,d)
        if(c.sand(x,d)<.47)continue
        fan(x,d,-1.53+.56*pick())
      }
    }
    sixteenthGallery(scene,c,far,rng)
  }
  if(c.number===15)fifteenthGallery(scene,c,model,rng,far,time,cheer,shade)
  let teeStand,greenStand
  if(c.number===17){
    const seated=[]
    teeStand=new T.Group()
    greenStand=new T.Group()
    scene.add(teeStand,greenStand)
    const rows=[]
    peninsula(greenStand,c,rows,rng)
    people(greenStand,rows,model,rng,time,cheer)
    mergeStructures(teeStand,seatedStand(teeStand,seated,rng,teeSeats,signage(2048,292,drawSaluteBoard)))
    people(teeStand,seated,model,rng,time,cheer)
    for(const {x,d,yaw} of teeRope())fan(x,d,yaw,undefined,1.11)
  }
  if(c.number===2){
    // The rope steps back behind the shoulder of the long bunker.
    const fans=random(2257)
    for(let row=0;row<3;row++){
      for(let d=247.5+row*.18;d<308;d+=.65+.18*fans()){
        const front=4.26+3.1*smooth(263,287,d)+.48*Math.sin(.25*d)
        const x=front+.75*row+.36*fans()
        const density=d<268?.16:d<279?.49:.8
        if(fans()>density||d>262&&d<266)continue
        fan(x,d,-1.43+.27*(fans()-.5),undefined,.36+.23*fans())
      }
    }
  }
  people(scene,[...near,...far],model,rng,time,cheer)
  const sign=[3,5,6,17].includes(c.number)?null:signTexture(c),cube=signTexture(c,true)
  if(c.number===1){
    const shape=new RoundedBoxGeometry(.188,.188,.188,2,.003)
    cube.color.setRGB(.8,.84,.87)
    for(const [x,z,yaw] of openingMarkers){
      const marker=mesh(scene,shape,cube,x,c.height(x,z)+.094,z)
      marker.rotation.y=yaw
    }
  }else if(c.number===17){
    cube.color.setRGB(.189,.237,.341)
    cube.emissiveMap=cube.map
    cube.emissive.setRGB(.094,.116,.175)
    const shape=new RoundedBoxGeometry(.188,.188,.188,2,.004)
    for(const [x,d,angle] of markerPairs){
      const marker=mesh(scene,shape,cube,x,c.height(x,-d)+.094,-d)
      marker.rotation.y=angle
    }
  }else if(c.number===15||c.number===18){
    cube.color.setScalar(.47)
    for(const [x,d,yaw] of [[-1.79,.07,.42],[1.81,.056,-.32]]){
      const marker=box(scene,cube,x,c.height(x,-d)+.096,-d,.195,.194,.195)
      marker.rotation.y=yaw
    }
  }else if(c.number===14){
    cube.color.setScalar(.49)
    for(const [x,d,angle] of [[-1.734,-.1,.32],[1.66,.28,-.34]]){
      const marker=box(scene,cube,x,c.height(x,-d)+.104,-d,.207,.207,.207)
      marker.rotation.y=angle
    }
  }else for(const x of [-1.72,1.665]){
    const marker=box(scene,cube,x,c.height(x,0)+.094,0,.188,.188,.188)
    marker.rotation.y=x<0?.53:-.47
  }
  if(c.number===18){
    cube.color.setScalar(.61)
    for(const [first,d] of [[2.29,5.68],[8.39,22.42]]){
      for(const x of [first,first+3.71]){
        const block=box(scene,cube,x,c.height(x,-d)+.095,-d,.192,.19,.19)
        block.rotation.y=-.29
      }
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
    // Two decks look down the fairway from behind the tee.
    hospitality(scene,c,-6.64,-34.6,18,2,.128-Math.PI)
    scoringTower(scene,c,-7.01,44.6,.39,15,.647)
    scoringTower(scene,c,c.turn+7.97,c.length+37.98,.15,15,1.186)
    const sign=sponsorSign(true)
    const letters=mesh(scene,new T.PlaneGeometry(6.73,2.17),sign,11.46,c.height(11.46,-29.46)+1.17,-29.46)
    letters.rotation.y=-1.42
    sign.emissive.setScalar(.37)
    const bin=0x252923
    for(const [x,w,h] of [[3.73,.19,.27],[3.99,.23,.34],[4.39,.41,.52]]){
      const y=c.height(x,-18.54)
      box(scene,bin,x,y+h/2,-18.54,w,h,w)
      box(scene,0x394442,x,y+h+.012,-18.54,w+.034,.047,w+.034)
    }
    for(const side of [-1,1]){
      const banner=tournamentBanner(side)
      if(side<0)banner.color.setRGB(.31,.32,.34)
      else{
        banner.emissiveMap=banner.map
        banner.emissive.setScalar(.48)
      }
      const panel=mesh(scene,new T.PlaneGeometry(4.31,1.01),banner,(side<0?3.68:4.09)*side,.621,-1.17)
      panel.rotation.set(.56,-1.31*side,0,'YXZ')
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
    const placard=mesh(scene,new T.PlaneGeometry(.88,1.74),sign,2.56,1.29,-10.01)
    placard.rotation.y=-.36
    const pieces=new T.Group()
    for(const [x,d,w] of [[5.9,21.51,5.17],[4.99,27.4,5.07],[2.48,36.1,4.99]]){
      const y=c.height(x,-d)
      // Stretched fabric slopes more steeply beside the mast.
      const top=new T.ConeGeometry(w*.758,w*.34,4,9)
      const p=top.attributes.position
      for(let i=0;i<p.count;i++){
        const t=Math.max(0,.5+p.getY(i)/(w*.34))
        p.setY(i,w*.34*t**1.71)
      }
      top.computeVertexNormals()
      const roof=mesh(pieces,top,0xfffef5,x,y+2.27,-d)
      roof.rotation.y=Math.PI*.25
      for(const sx of [-1,1])for(const sz of [-1,1])box(pieces,0xe1e0d5,x+sx*w*.49,y+1.11,-d+sz*w*.49,.067,2.54,.067)
    }
    for(const [x,d,w,yaw,tall] of [
      [29.88,238.89,10.32,-1.91],[29.22,251.29,9.47,-1.78],
      [154,395,14.1,-2.65,true],[83.6,345.6,15.47,-.76],[95,334.6,12.53,-.68],
      [136,385,10.2,-2.89],[144,389,7.42,-2.67],[166,388,15.1,3.23],
      [180,389,12.3,3.02],[174,407,13.14,3.44],[20,41,15.7,-.57]
    ]){
      const y=c.height(x,-d)
      const house=new T.Group()
      pieces.add(house)
      house.position.set(x,y,-d)
      house.rotation.y=yaw
      const facade=tall?0x999f9a:x<100?0xb6b9b4:0x909493
      house.scale.y=tall?1.23:x<100?.61:.56
      box(house,facade,0,.63,0,w,6.93,8)
      const gable=new T.CylinderGeometry(4.62,4.62,w,3)
        .rotateX(-Math.PI*.5).rotateY(Math.PI*.5).scale(1,.173,1)
      mesh(house,gable,facade,0,4.3,0)
      for(const k of [-1,1]){
        const roof=box(house,0x4c4b40,0,4.54,k*2.14,w+.7,.24,4.63)
        roof.rotation.x=k*.284
      }
      for(const side of [-1,1]){
        const z=4*side
        for(const q of [-.38,-.16,.08,.34]){
          const width=w*.168
          box(house,0x354344,w*q,2.83,z*1.01,width,1.49,.11)
          for(const k of [-1,1])box(house,0x274657,w*q+k*width*.236,2.85,z*1.02,width*.43,1.27,.05)
          box(house,facade,w*q,2.02,z*1.036,width+.12,.098,.31)
        }
        box(house,0x423d35,0,3.87,z*1.042,w+.28,.14,.36)
        for(const k of [-1,1])box(house,0x5a3329,w*k*.219,.62,z*1.015,2.41,2.54,.067)
      }
      box(house,0xccc3a8,w*.26,5,.63,1.2,2.5,1.48)
    }
    for(const side of [-1,1]){
      const right=side>0
      const banner=tournamentBanner()
      banner.color.setScalar(right?.69:.54)
      if(right){
        banner.emissiveMap=banner.map
        banner.emissive.setRGB(.38,.41,.48)
      }
      const panel=mesh(scene,new T.PlaneGeometry(right?5.31:6.08,.94),banner,right?3.47:-5.63,.479,right?-4.55:-4.61)
      panel.rotation.set(-.21,right?-1.46:1.96,0,'YXZ')
      for(const d of [17.3,27.31,43.29]){
        const x=-d*.118+side*1.41
        box(scene,cube,x,c.height(x,-d)+.09,-d,.18,.18,.18)
      }
    }
    // Fence on the right boundary, above the trap at the dogleg.
    let previousPost
    for(let j=0;j<=18;j++){
      const x=67+.79*j,d=322.3-3.61*j
      const h=c.height(x,-d)
      box(pieces,0xc2bca7,x,h+.72,-d,.205,1.88,.23)
      const p=new T.Vector3(x,h+.12,-d)
      if(previousPost){
        const mid=p.clone().lerp(previousPost,.5)
        for(const up of [.17,1.34]){
          const rail=box(pieces,0xb9b49f,mid.x,mid.y+up,mid.z,.13,.13,p.distanceTo(previousPost)+.09)
          rail.lookAt(p.x,p.y+up,p.z)
        }
      }
      previousPost=p
    }
    mergeStructures(scene,pieces)
    return {time,cheer}
  }
  if(c.number===13){
    scoringTower(scene,c,c.turn+4.18,c.length+24.14,-.2,13,.823)
    scoringTower(scene,c,19.75,29.9,-.34,12,.57)
    const pieces=new T.Group()
    for(const [dx,dz,w] of [[11,29,10.13],[41,-40,19.8]]){
      const x=c.turn+dx,z=-c.length-dz,y=c.height(x,z)
      box(pieces,0xdddace,x,y+.11,z,w,6.42,7.8)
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
    scoringTower(scene,c,6.77,87,.12,0,.687)
    scoringTower(scene,c,1.63,210,2.93,0,.783)
    for(const d of [6.82,14.41])for(const x of [-5.53,-2.78]){
      box(scene,cube,x,c.height(x,-d)+.09,-d,.18,.18,.18)
    }
    const panel=mesh(scene,new T.PlaneGeometry(.83,1.73),sign,3.08,.95,-1.91)
    panel.rotation.y=-.72
    for(let j=0;j<2;j++)hospitality(scene,c,c.turn-12+j*8,c.length+34+j*9,8.1)
    return {time,cheer}
  }
  if(c.number===9){
    scoringTower(scene,c,14.895,c.length+11.68,.208,9,1.321)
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
    const post=signTexture(c)
    post.color.setRGB(.83,1.86,3.86)
    const panel=mesh(scene,new T.PlaneGeometry(1.02,2.22),post,9.86,c.height(9.86,-18.31)+1.11,-18.31)
    panel.rotation.y=-.46
    const wall=signage(1536,768,drawTeeWall)
    wall.color.setRGB(.52,.68,.74)
    const board=mesh(scene,new T.PlaneGeometry(14.2,7.68),wall,-16.19,3.78,-5.74)
    board.rotation.y=.81
    const mat=signage(768,768,(g,w,h)=>drawTeeMat(g,w,h,emblem))
    const banner=new T.PlaneGeometry(3.64,4.13)
    for(let i=2;i<4;i++)banner.attributes.position.setX(i,banner.attributes.position.getX(i)+2.49)
    const welcome=mesh(scene,banner,mat,-1.89,.012,3.56,false)
    welcome.rotation.set(-Math.PI*.5,.347,0,'YXZ')
    const groundSign=mesh(scene,new T.PlaneGeometry(2.88,1.14),tournamentBanner(),-11.85,.51,-8.61)
    groundSign.rotation.set(-.21,.81,0,'YXZ')
    // The low white cabin peeks over the hedge on the inland side.
    const annex=new T.Group()
    const white=0xe9efed
    box(annex,white,-13.61,-.025,-29.71,6.92,3.93,14.47)
    box(annex,white,-14.05,2.67,-23.82,.75,1.65,.69)
    for(let i of [-1,1]){
      const roof=box(annex,white,-13.61+i*1.76,2.12,-29.71,3.94,.18,14.96)
      roof.rotation.z=-.311*i
      const trim=box(annex,0x8e958b,-13.61+i*1.76,2.11,-22.186,3.94,.161,.074)
      trim.rotation.z=-.311*i
    }
    for(let i=0;i<7;i++)box(annex,white,-13.61,1.937+.122*i,-22.44,4.57-.64*i,.13,.102)
    box(annex,0x121923,-8.93,-.65,-36.45,3.72,2.63,.36)
    const cabin=new T.Group()
    mergeStructures(cabin,annex)
    for(const child of cabin.children){
      if(child.material.color.getHex()===white)child.material.emissive.setRGB(.77,.79,.71)
      if(child.material.color.getHex()===0x8e958b)child.material.emissive.setRGB(.156,.181,.147)
    }
    scene.add(cabin)
    const back=new T.Group()
    clubhouse(back)
    mergeStructures(scene,back)
    const mark=sponsorSign()
    mark.emissiveMap=mark.map
    mark.emissive.setScalar(.74)
    const letters=mesh(scene,new T.PlaneGeometry(8.53,2.53),mark,-26.34,.19,-119.96)
    letters.rotation.y=2.64
    const low=new T.Group()
    const boardMat=signage(528,164,(g,w,h)=>{
      g.fillStyle='#d5dad1'
      g.fillRect(0,0,w,h)
      emblem(g,256,84,79)
      g.fillStyle='#af4c2f'
      g.fillRect(w-54,0,54,h)
    })
    boardMat.emissiveMap=boardMat.map
    boardMat.color.setScalar(.29)
    boardMat.emissive.setScalar(.376)
    const backing=box(low,0x353a2f,-20.86,1.26,-62.73,8.74,4.13,2.43)
    backing.rotation.y=2.77
    backing.material.emissive.setRGB(.037,.044,.019)
    mesh(low,new T.PlaneGeometry(6.77,2.07),boardMat,-20.41,2.29,-63.948).rotation.y=2.77
    scene.add(low)
    return {time,cheer,teeStand,greenStand,seats:seatDetail(scene,c,rng,model,time,cheer)}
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
    panel.rotation.y=-.45
    sign.color.setRGB(.73,.77,.75)
    sign.emissive.setRGB(.068,.071,.083)
    panel.castShadow=false
    // A sealed rim catches the light as the camera walks in from
    // the left. The printed front sits just clear of the backing.
    const backing=mesh(scene,new RoundedBoxGeometry(.818,at.height+.008,.047,2,.005),
      new T.MeshStandardMaterial({color:0xbdced1,roughness:.78}),at.x,at.y,at.z,false)
    backing.rotation.y=panel.rotation.y
    backing.translateZ(-.027)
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
    const stool=0x211913,y=c.height(-4.02,-10.6)+.05
    box(scene,stool,-4.02,y+.251,-10.6,.43,.07,.24)
    for(const s of [-1,1])box(scene,stool,-4.02+s*.186,y+.101,-10.6,.053,.24,.17)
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
    mesh(scene,retainingWall(),0x637071)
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
  const white=0xe1e4df,glass=0x4a5864
  const y=c.rise+.21,z=-c.length
  scoringTower(scene,c,-21.19,c.length+17.81,.19,17,.81)
  scoringTower(scene,c,-18.29,c.length+17.98,.19,0,.81)

  const coast={x:c.aerial?17.61:17.78,y:y+(c.aerial?1.54:1.06),z:z-(c.aerial?1.06:4.74),
    yaw:c.aerial?.88-Math.PI*.5:-.465,rows:c.aerial?5:4,
    sections:[11,11,10,10],aisle:2.01,pitch:.686,rise:.405,depth:.87,rail:.99}
  const suite={x:c.aerial?24.92:21.52,y:y+(c.aerial?1.61:1.29),z:z+(c.aerial?28.42:20.76),
    yaw:c.aerial?-.169-Math.PI*.5:-1.416,rows:4,sections:c.aerial?[12,12,12]:[9,9,9],
    aisle:1.62,pitch:.685,rise:.31,depth:.863,rail:.978}
  const board=standBoard()
  if(!c.aerial){
    board.emissiveMap=board.map
    board.emissive.setRGB(.19,.241,.29)
  }
  structures.add(seatedStand(scene,far,rng,coast,board))
  const pavilion=seatedStand(scene,far,rng,suite,board)
  structures.add(pavilion)

  // Two glass-fronted floors rise behind a four-row hospitality terrace.
  const width=c.aerial?27.96:21.74,front=-suite.rows*suite.depth,roof=8.55
  box(pavilion,white,0,2.55,front-3.74,width,10.1,7.5)
  for(const level of [2.69,5.84]){
    box(pavilion,glass,0,level,front+.04,width-.53,2.7,.084)
    for(let col=-8;col<=8;col++)box(pavilion,white,col*width/17.22,level,front+.115,.132,2.78,.131)
    for(const side of [-1,1]){
      const end=side*width*.5
      box(pavilion,glass,end,level,front-3.62,.075,2.7,6.86)
      if(!c.aerial){
        for(let i=0;i<=6;i++)box(pavilion,white,end+side*.06,level,front-.24-i*1.135,.16,2.76,.115)
        box(pavilion,white,end+side*.34,level-1.32,front-3.62,.94,.17,6.9)
        for(let i=0;i<=15;i++)box(pavilion,white,end+side*.76,level-.809,front-.24-i*.454,.08,1.062,.063)
        box(pavilion,white,end+side*.76,level-.28,front-3.62,.081,.077,6.9)
      }
    }
    if(!c.aerial){
      box(pavilion,white,0,level-1.417,front+.47,width+.16,.18,1.67)
      for(let i=-23;i<=23;i++)box(pavilion,white,.47*i,level-.791,front+1.24,.064,1.076,.079)
      box(pavilion,white,0,level-.26,front+1.24,width,.093,.075)
      for(let i=-5;i<6;i++){
        const u=1.91*i,d=front+.66
        far.push({x:suite.x+Math.cos(suite.yaw)*u+Math.sin(suite.yaw)*d,
          y:suite.y+level-1.29,z:suite.z+Math.cos(suite.yaw)*d-Math.sin(suite.yaw)*u,yaw:suite.yaw,exposure:1.43})
      }
    }
    for(const bar of [-.66,.88])box(pavilion,white,0,level+bar,front+.112,width-.12,.08,.103)
  }
  for(const end of [-1,1]){
    const pane=box(pavilion,white,0,7.995,front-3.735+end*1.98,width+.38,.154,4.15)
    pane.rotation.x=end*.244
    for(let i=0;i<=5;i++)box(pavilion,white,end*width*.5,7.65+i*.143,front-3.74,.09,.153,7.43-i*1.12)
  }
  const sign=signage(1024,256,(g,w,h)=>{
    g.fillStyle='#e2e8e8'
    g.fillRect(0,0,w,h)
    emblem(g,136,128,112)
    g.fillStyle='#192129'
    g.font='bold 207px Arial'
    g.fillText('AT&T',631,145)
  })
  sign.color.setScalar(c.aerial?.91:.66)
  const top=mesh(scene,new T.PlaneGeometry(width*.75,3.57),sign,
    suite.x+(front-1.75)*Math.sin(suite.yaw),suite.y+roof-.47,suite.z+(front-1.75)*Math.cos(suite.yaw))
  top.rotation.set(-Math.PI*.5+.244,suite.yaw,0,'YXZ')

  // The narrow next tee sits on the point beyond the towers.
  for(const side of [-1,1]){
    const marker=box(structures,0x277baa,-11+side*1.8,c.rise+.42,z-24,.22,.21,.22)
    marker.rotation.y=.32
    box(structures,0x1662a2,-11+side*3,c.rise+.59,z-21,2.96,.48,.094)
  }
  const batch=new T.Group()
  mergeStructures(batch,structures)
  if(!c.aerial){
    for(const child of batch.children){
      child.castShadow=false
      const mat=child.material
      mat.emissive.setRGB(.199,.263,.287).multiplyScalar(mat.color.getHex()===glass?.239:mat.color.g)
    }
  }
  scene.add(batch)
}

// What the sides of a tower show: the bay under a pale sky.
function drawBay(g,w,h,deep){
  const sky=g.createLinearGradient(0,0,0,h)
  sky.addColorStop(0,'#fdfdf6')
  sky.addColorStop(.55,'#f3f7f4')
  sky.addColorStop(.79,deep?'#a9c9e0':'#bfe2e8')
  g.fillStyle=sky
  g.fillRect(0,0,w,h)
  g.fillStyle=deep?'#1a76bb':'#4fb0c6'
  g.fillRect(0,.79*h,w,.21*h)
  const k=w/192
  for(const [y,a,tone] of [[.825,3,deep?'#2f83c4':'#63bccf'],[.875,4,deep?'#2773b3':'#4ea9c0'],[.935,5,deep?'#2064a0':'#3f97b1']]){
    g.fillStyle=tone
    g.beginPath()
    g.moveTo(0,h)
    for(let x=0;x<=w;x+=4)g.lineTo(x,y*h+k*(a*Math.sin(x/k*.051+y*31)+.4*a*Math.sin(x/k*.13+y*9)))
    g.lineTo(w,h)
    g.fill()
  }
  g.fillStyle='#2b4a3f'
  g.beginPath()
  g.moveTo(0,.752*h)
  g.quadraticCurveTo(.22*w,.735*h,.4*w,.782*h)
  g.lineTo(.46*w,.792*h)
  g.lineTo(0,.792*h)
  g.fill()
}
function towerPrint(deep){
  return signage(192,384,(g,w,h)=>drawBay(g,w,h,deep))
}

function scoringTower(scene,c,x,d,angle,number,scale=1){
  const tower=new T.Group()
  tower.rotation.y=angle
  tower.scale.y=scale
  if(number===9)tower.scale.x=tower.scale.z=1.184
  tower.position.set(x,c.height(x,-d)-.08,-d)
  scene.add(tower)
  const offWhite=number===9?0xbec6d2:0xdad6cc,rail=0x414347
  box(tower,offWhite,0,2.96,0,2.75,5.99,2.75)
  if(number){
    const board=signage(384,768,(g,w,h)=>{
      if(number===9){
        g.fillStyle='#fffef7'
        g.fillRect(0,0,w,h)
      }else drawBay(g,w,h,number>=12&&number<=16)
      g.font='bold 150px Arial'
      g.fillStyle=number>=12&&number<=16?'#185ba2':'#59a5b0'
      g.fillText(String(number),number===9?290:270,143)
      if(number===9){
        tournamentSeal(g,192,398,117,110)
        return
      }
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
    if(number===9)board.color.setRGB(.341,.392,.512)
    else board.color.setScalar(.53)
    const face=mesh(tower,new T.PlaneGeometry(2.76,number===9?5.98:5.64),board,0,number===9?2.97:3.07,1.381)
    face.castShadow=false
  }
  // Printed sheets on the other sides, scaffold tubes at the corners and a
  // ladder up the back.
  const print=towerPrint(number>=12&&number<=16)
  if(number===9)print.color.setRGB(.341,.392,.512)
  else print.color.setScalar(.53)
  for(const turn of number?[1,2,3]:[0,1,2,3]){
    const sheet=mesh(tower,new T.PlaneGeometry(2.7,5.5),print,Math.sin(turn*Math.PI/2)*1.381,3.03,Math.cos(turn*Math.PI/2)*1.381)
    sheet.rotation.y=turn*Math.PI/2
    sheet.castShadow=false
  }
  for(const sx of [-1,1])for(const sz of [-1,1]){
    box(tower,0x9aa0a2,sx*1.41,2.98,sz*1.41,.052,6.02,.052)
    box(tower,0x55595a,sx*1.41,.1,sz*1.41,.3,.05,.3)
  }
  for(const sx of [-.23,.23])box(tower,0x9aa0a2,sx,3.3,-1.5,.04,6.5,.04)
  for(let h=.4;h<6.5;h+=.3)box(tower,0x9aa0a2,0,h,-1.5,.46,.026,.026)
  box(tower,rail,0,5.99,0,2.91,.11,2.83)
  box(tower,offWhite,0,7.42,0,3.14,.12,3.14)
  const roof=mesh(tower,new T.ConeGeometry(2.21,.36,4),offWhite,0,7.65,0)
  roof.rotation.y=Math.PI/4
  for(const sx of [-1.33,1.33])for(const z of [-1.33,1.33]){
    box(tower,rail,sx,6.72,z,.062,1.59,.062)
  }
  for(const h of [6.31,6.73])box(tower,rail,0,h,1.32,2.66,.041,.041)
  box(tower,rail,1.47,7.1,1.47,.03,2.54,.03)
  if(number===9){
    box(tower,rail,0,6.46,.59,.11,.9,.11)
    box(tower,0x232527,0,6.89,.56,.36,.32,.58)
    box(tower,0x444444,0,6.97,1.03,.42,.35,.37)
    box(tower,0x1d2b27,0,6.97,1.23,.36,.27,.06)
  }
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

function sponsorSign(curved=false){
  const logo=signage(1024,300,g=>{
    g.fillStyle='#fffcf4'
    if(curved){
      g.save()
      g.beginPath()
      g.arc(146,150,142,0,2*Math.PI)
      g.clip()
      g.fillRect(0,0,291,300)
      g.globalCompositeOperation='destination-out'
      for(let j=0;j<6;j++){
        g.beginPath()
        g.ellipse(164,-141,333,182+j*47,-.161,0,Math.PI)
        g.lineWidth=18+j*1.4
        g.stroke()
      }
      g.restore()
    }else for(let i=-3;i<=3;i++){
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
  const homes=hamlet(scene,c)
  for(const [u,v,angle] of [[-40,4,1.57],[-46,-7,1.51],[7,-50,-2.53],[-6,-48,-2.83]]){
    homes.cottage(c.turn+u,c.length+v,angle,{width:13.9,depth:8.2,eave:3.1,style:v< -20?'mission':'ranch'})
  }
  homes.finish()
}

// The white canvas roofs are visible from the short dogleg and again at
// the green. Batch the static architecture by material for the wide shots.
function tournamentBanner(side=0){
  return signage(930,252,(g,w,h)=>{
    if(side){
      g.fillStyle=side>0?'#80bcd8':'#127bbb'
      g.fillRect(0,0,w,h)
      g.fillStyle='#f7f2e2'
      g.fillRect(0,53,w,h-53)
      const x=side<0?678:225
      emblem(g,x-89,152,37)
      g.fillStyle='#153748'
      g.font='bold 22px Arial'
      g.fillText('AT&T',x-13,124)
      g.fillText('PEBBLE BEACH',x+45,151)
      g.fillText('PRO-AM',x+6,178)
      return
    }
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
  const board=mesh(scene,new T.PlaneGeometry(3.16,1.19),banner,-3.12,.572,-2.78)
  board.rotation.set(.41,1.51,0,'YXZ')
  board.receiveShadow=false
  banner.color.setScalar(.41)
  banner.emissiveMap=banner.map
  banner.emissive.setScalar(.34)
  for(let i=0;i<11;i++){
    const d=7.9+i*2.56,x=6.21+d*.039,y=c.height(x,-d)
    box(structures,gray,x,y+.44,-d,.083,.88,.083)
    for(let h of [.087,.81])box(structures,gray,x,y+h,-d-1.27,.062,.063,2.56)
  }
  for(const x of [.76,4.42])box(scene,cube,x,.107,-16.3,.212,.214,.212)
  function tent(x,d,w,yaw=0){
    const site=new T.Group()
    site.position.set(x,c.height(x,-d),-d)
    site.rotation.y=yaw
    structures.add(site)
    const seed=Math.round(x*53+d*17)
    peakedTent((color,geometry)=>mesh(site,geometry,color),{width:w-.12,open:seed%4>0,seed,foot:1})
  }
  for(let i=0;i<5;i++)tent(32+9.3*i,289,9.2)
  for(let i=0;i<5;i++)tent(19.5+6.15*i,216.5,6.11)
  for(let i=0;i<4;i++)tent(c.turn-21-i*6.2,c.length-22,6.1)
  const homes=hamlet(scene,c)
  for(let i=0;i<2;i++)homes.cottage(-53+i*17,333+i*5.5,.12-.2*i,{width:13,depth:8.4,eave:3.2,style:'ranch'})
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
    wrap(stage,14,.535,-.7,Array.from({length:7},(_,i)=>[-i-.535,1+i*.54]))
    box(stage,dark,0,5.47,-6.47,14,.064,.064)
    for(let side of [-1,1]){
      box(stage,gray,6.92*side,5.47,-6.03,.057,.081,.92)
      const rail=box(stage,gray,6.92*side,3.66,-2.51,.057,.086,6.96)
      rail.rotation.x=.494
    }
    for(let i=-6;i<=6;i++)box(stage,gray,i,5.03,-6.47,.036,.92,.036)
  }
  stand(-59.9,220.17,-1.905)
  stand(c.turn-28,c.length-32,1.7)
  homes.cottage(c.turn+27,c.length+11,-Math.PI/2,{width:25,depth:10,eave:3.1,style:'mission'})
  homes.finish()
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
    const d=245.6+j*5.97,x=-38.64,y=4.42
    box(pieces,0xffffff,x,y+2.33,-d,12.2,4.79,5.84)
    // Vertical canvas gable behind the overhang.
    const gable=new T.PlaneGeometry(5.84,1.33,2,1)
    gable.attributes.position.setY(0,-.665)
    gable.attributes.position.setY(2,-.665)
    mesh(pieces,gable,0xffffff,x+6.1,y+5.21,-d).rotation.y=Math.PI*.5
    for(let k=0;k<3;k++)box(pieces,rail,x+6.12,y+2.33,-d+1.43-.47*k,.061,.51,.31)
    if(j<3)box(pieces,0x59616a,x+6.01,y+3.61,-d-2.98,.11,2.31,.19)
    for(const s of [-1,1]){
      const top=box(pieces,0xffffff,x,y+5.24,-d+s*1.49,12.35,.18,3.28)
      top.rotation.x=s*.388
    }
  }
  const mark=signage(1024,182,(g,w,h)=>{
    g.fillStyle='#fff'
    g.font='bold 158px Arial'
    g.fillText('#FEDEXCUP',w*.5,h*.52)
  })
  mark.alphaTest=.26
  mark.emissive.setScalar(.24)
  const x=-20,d=329,y=c.height(x,-d)+2.18
  const letters=mesh(scene,new T.PlaneGeometry(8.6,1.56),mark,x,y,-d)
  letters.rotation.y=.68
  for(let j=-3;j<=3;j++){
    const sx=x+.958*j,sd=d+.775*j
    const base=c.height(sx,-sd)-.15
    box(pieces,rail,sx,(base+y)*.5,-sd,.058,y-base,.059)
  }
  // Terrace and access ramp beyond the green, behind the flag.
  const z=-c.length-18.38
  const base=c.rise+.066
  const watch=random(6113)
  for(const [x,w] of [[-1.19,2.79],[8.21,10.9]]){
    const deck=new T.Group()
    deck.position.set(c.turn+x,base,z)
    deck.rotation.y=.21
    pieces.add(deck)
    // Scaffold in windscreen cloth, a floor of planks and a white fascia.
    mesh(deck,new T.PlaneGeometry(w,4.16),SCRIM,0,.92,1.55)
    for(const side of [-1,1])mesh(deck,new T.PlaneGeometry(3.1,4.16),SCRIM,side*w/2,.92,0).rotation.y=side*Math.PI/2
    mesh(deck,new T.PlaneGeometry(w,4.16),SCRIM,0,.92,-1.55).rotation.y=Math.PI
    box(deck,0x84745c,0,2.96,0,w+.1,.1,3.2)
    for(const side of [-1,1])box(deck,frost,0,2.83,side*1.6,w+.16,.31,.06)
    for(const side of [-1,1])box(deck,frost,side*(w/2+.05),2.83,0,.06,.31,3.2)
    const bays=Math.round(w/1.8)
    for(let j=0;j<=bays;j++)for(const side of [-1,1])box(deck,rail,-w/2+w*j/bays,3.53,side*1.5,.05,1.1,.05)
    for(const h of [.55,1.08])for(const side of [-1,1]){
      box(deck,rail,0,3+h,side*1.5,w,.045,.05)
      box(deck,rail,side*w/2,3+h,0,.05,.045,3)
    }
    for(let u=-w/2+.4+.4*watch();u<w/2-.3;u+=.58+1.1*watch()**2){
      const back=watch()<.3?-.7:0,at=1.1-.3*watch()+back
      guests.push({x:c.turn+x+Math.cos(.21)*u+Math.sin(.21)*at,y:base+3.01,z:z+Math.cos(.21)*at-Math.sin(.21)*u,yaw:.21+(watch()-.5)*.6})
    }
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
  // White tent and clubhouse across the valley.
  const remote=new T.Group()
  const tx=c.turn-30,td=c.length-69,ty=c.height(tx,-td)+2.57
  remote.position.set(tx,ty,-td)
  remote.rotation.y=2.99
  // Facing up the fairway, with a glazed rail under the eaves.
  box(remote,0xdadfe5,0,-1.32,0,12.36,6.42,7.42)
  box(remote,0x303b45,0,1.19,3.73,11.58,1.07,.06)
  for(let i=-3;i<=3;i++)box(remote,frost,i*1.91,1.16,3.815,.091,1.29,.17)
  box(remote,frost,0,.686,3.85,12.2,.16,.31)
  for(const side of [-1,1]){
    const top=box(remote,0xe1e7e9,0,2.53,side*2.11,12.58,.167,4.61)
    top.rotation.x=side*.32
    box(remote,rail,side*5.21,1.16,-.64,.35,.48,6.4)
    box(remote,frost,side*6.18,-.086,1.23,.21,4.12,.17)
  }
  for(let i=0;i<3;i++)box(remote,rail,6.21,1.38,-2.67+.76*i,.22,.31,.47)
  for(let i=0;i<4;i++)box(remote,rail,-4.85+1.8*i,2.03,-1.29,.16,1.13,.16)
  pieces.add(remote)
  const hut=new T.Group()
  hut.position.set(c.turn-64,c.height(c.turn-64,-c.length+56)-.74,-c.length+56)
  hut.rotation.y=2.26
  hospitality(hut,{height:()=>0},0,0,8.1)
  pieces.add(hut)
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
// The back and the two stepped sides of a stand, wrapped in windscreen. The
// profile runs from the front row to the last: how far back each row ends and
// how high it is there.
function wrap(frame,width,front,foot,profile){
  const tall=profile.at(-1)[1]-foot,deep=front-profile.at(-1)[0]
  const back=mesh(frame,new T.PlaneGeometry(width+.06,tall),SCRIM,0,foot+tall/2,front-deep-.025)
  back.rotation.y=Math.PI
  for(const side of [-1,1]){
    let from=front
    for(const [to,top] of profile){
      const geo=new T.PlaneGeometry(from-to,top-foot),uv=geo.attributes.uv
      // One sheet, cut to the steps.
      for(let i=0;i<4;i++){
        const u=side>0?front-from+uv.getX(i)*(from-to):to-front+deep+uv.getX(i)*(from-to)
        uv.setXY(i,u/deep,uv.getY(i)*(top-foot)/tall)
      }
      const part=mesh(frame,geo,SCRIM,side*(width/2+.03),foot+(top-foot)/2,(from+to)/2)
      part.rotation.y=side*Math.PI/2
      from=to
    }
  }
}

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
  wrap(frame,width,.44,-1.1,Array.from({length:rows},(_,j)=>[-depth*j-.44,1.66+rise*j]))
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

// The gallery follows the inside of the dogleg along the bluff, then
// wraps behind the second stand toward the traps on the far bank.
function eighthRopes(scene,c,far,shade){
  const rng=random(8131)
  function spectator(x,d,yaw,exposure=.78){
    if(c.shore(x,d)<3||c.sand(x,d)<.57||c.green(x,d)<2.36)return
    far.push({x,y:c.height(x,-d),z:-d,yaw,exposure})
    shade.shadow(x,-d,1.97,.49)
  }
  for(let row=0;row<3;row++){
    for(let d=142;d<292;d+=.594+.147*rng()){
      const turn=smooth(197,268,d)
      const x=-26.94+9.43*turn-.76*row-.54*rng()+1.61*smooth(207,231,d)*smooth(263,243,d)
      if(row===0||row===1&&rng()<.84||row===2&&rng()<.32){
        spectator(x,d,1.33+.48*rng(),.59)
      }
    }
  }
  for(let row=0;row<2;row++){
    for(let d=226;d<289;d+=.68+.32*rng()){
      const x=-31.84+9.18*smooth(205,281,d)-.79*row-.28*rng()
      if(rng()<.46)continue
      spectator(x,d,1.62+.58*rng())
    }
  }
  grandstand(scene,far,rng,9.32,1.52,-362.1,.72,13.2,5)
  for(let row=0;row<3;row++){
    for(let i=0;i<169;i++){
      if(rng()<.21+.19*row)continue
      const u=i/168
      const x=-18+78*Math.sin(1.4*u)
      const d=296+87*Math.sin(1.56*u)+row*.74+rng()*.26
      if(x>-1&&x<17||x>23&&x<56)continue
      spectator(x,d,1.14-.96*u,.61)
    }
  }
}

function eighthGallery(scene,c,cube,sign){
  const ground=c.height(0,0)
  const board=mesh(scene,new T.PlaneGeometry(3.14,1.03),tournamentBanner(),3.01,ground+.504,.04)
  board.rotation.set(-.15,-1.33,0,'YXZ')
  const panel=mesh(scene,new T.PlaneGeometry(.89,1.71),sign,2.73,ground+.852,2.51)
  panel.rotation.y=-2.48
  const pieces=new T.Group()
  box(pieces,0x133947,2.81,ground+.848,2.63,.88,1.67,.19).rotation.y=-2.48
  for(const x of [-1.61,1.61])box(scene,cube,x,c.height(x,-19)+.092,-19,.18,.18,.18)
  const dark=0x222324,cream=0xe9e7dd
  box(pieces,dark,-18.56,ground+2.08,-20.2,13.5,5.53,11.32)
  box(pieces,0x3f494d,-18.56,ground+6.22,-20.2,12.1,3.7,9.22)
  for(let j=0;j<8;j++){
    box(pieces,cream,-25.04+1.85*j,ground+6.59,-14.55,.089,3.89,.11)
    box(pieces,cream,-11.87,ground+6.59,-14.55-j*1.57,.11,3.89,.089)
  }
  for(const side of [-1,1]){
    box(pieces,cream,-18.56+3.42*side,ground+9.04,-20.2,7.06,.18,11.86).rotation.z=-.21*side
  }
  // White canvas and a glazed facade on the cart-path side.
  const suites=new T.Group()
  for(let j=0;j<4;j++){
    const x=-50.8+3.17*j,d=301+.24*j
    const y=c.height(x,-d)
    box(suites,0x555e63,x,y+1.47,-d,3.2,4.2,10.1)
    for(let side of [-1,1]){
      box(suites,0xd7d9d6,x+side*.82,y+3.72,-d,1.79,.16,10.26).rotation.z=-side*.31
      box(suites,0x899095,x+side*1.54,y+1.61,-d+5.12,.12,3.66,.11)
      box(suites,0x43484c,x+side*.62,y+2.19,-d+5.08,.54,.84,.1)
    }
  }
  const x=-28.81,d=310.3,y=c.height(x,-d)
  box(suites,0x848789,x,y+1.61,-d,11.83,4.58,11)
  box(suites,0x283c4e,x,y+1.52,-d+5.54,10.69,1.72,.14)
  box(suites,0x21374e,x,y+3.19,-d+5.54,10.69,.72,.14)
  for(let j=0;j<6;j++)box(suites,0xa7adb1,x-5.39+2.16*j,y+1.78,-d+5.63,.19,3.56,.22)
  for(let side of [-1,1]){
    box(suites,0xcdccca,x+side*3,y+4.02,-d,6.34,.21,11.27).rotation.z=-side*.148
  }
  hospitality(suites,c,-31.2,323.8,11.6)
  mergeStructures(scene,suites)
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
function seatDetail(scene,c,rng,model,time,cheer){
  const fans=[]
  const group=lowerSeats(scene,c,fans)
  people(group,fans,model,rng,time,cheer)
  return group
}

// Local +Z points back down the fairway. The two storeys of seating,
// timing tower and recording booth wrap around the landward side.
function finalGallery(scene,c,far,rng){
  const root=new T.Group(),pieces=new T.Group(),crowd=[]
  const white=0xf3f1e9,steel=0x434c52,slate=0x313e46
  for(const [x,d,h,w] of [closingPine,[c.turn+22.3,c.length+2.2,11.97,10.08]]){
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
  const booth=new T.Group()
  booth.position.set(-1.76,0,-18.4)
  const crew=studio((color,geometry)=>mesh(booth,geometry,color),{width:6.84,depth:4.6,floor:2.9,seed:18})
  invite(root,crew,booth)
  pieces.add(booth)
  const screen=new T.Group()
  screen.position.set(-7.58,0,-18.52)
  screen.rotation.y=.743
  screen.scale.set(.91,.819,1)
  root.add(screen)
  // The printed sheet hangs on scaffold in windscreen cloth.
  for(const side of [-1,1]){
    mesh(screen,new T.PlaneGeometry(3.2,9.1),SCRIM,5.6*side,4.38,-1.66).rotation.y=side*Math.PI/2
    for(const z of [-.06,-1.66,-3.26])box(screen,steel,5.62*side,4.45,z,.07,9.3,.07)
  }
  mesh(screen,new T.PlaneGeometry(11.2,9.1),SCRIM,0,4.38,-3.26).rotation.y=Math.PI
  box(screen,slate,0,4.41,-.06,11.41,9.18,.06)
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
  for(let i=0;i<6;i++)hospitality(pieces,base,-16+11.93*i,38.8,11.7,3,0,root)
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
  for(const d of [345,389]){
    const wing=new T.Group()
    const x=c.center(d)+42.62
    wing.position.set(x,c.height(x,-d)-.62,-d)
    wing.rotation.y=-1.23+.42*rng()
    villas.add(wing)
    hospitality(wing,base,0,0,21.43,1)
  }
  const stand=random(77618)
  for(let row=0;row<3;row++){
    for(let d=151+stand();d<307;d+=.58+.31*stand()){
      if(stand()<.26+row*.14)continue
      const x=26.47+1.86*Math.sin(d*.083)+.71*row+.35*stand()
      far.push({x,y:c.height(x,-d),z:-d,yaw:-1.47+.52*stand(),exposure:.82})
    }
  }
  // Low, shaded gallery beside the back of the second fairway bunker.
  const wing=new T.Group()
  wing.position.set(39.56,.27,-289.32)
  wing.rotation.y=-1.57
  villas.add(wing)
  box(wing,0x364340,0,1.4,0,31.2,4.1,9.1)
  for(let j=-14;j<=14;j+=2){
    box(wing,0xbdb9a8,j,1.65,5.85,.13,3.61,.13)
    box(wing,0x192b34,j,1.85,4.62,1.92,2.19,.16)
  }
  for(const side of [-1,1]){
    const roof=box(wing,0x999e94,0,4.04,3.4*side,32.4,.17,7.31)
    roof.rotation.x=side*.15
  }
  for(const j of [-12,0,12]){
    box(wing,0x52605d,j,3.67,5.46,4.6,.54,4.78)
    for(const side of [-1,1]){
      box(wing,0x9ba497,j+side*2.11,1.76,7.61,.31,3.81,.37)
      box(wing,0xe6e4db,j+side*1.1,4.34,5.42,2.64,.118,5.01).rotation.z=-side*.31
    }
  }
  const tower=new T.Group()
  tower.position.set(34.3,1.06,-121)
  tower.rotation.y=Math.PI-.28
  villas.add(tower)
  box(tower,0xa4aabe,0,3.2,0,19,8.9,8.62)
  for(let j=0;j<8;j++){
    box(tower,slate,-7.64+j*2.21,6.29,4.33,1.33,.51,.087)
    box(tower,0xbdc6ce,-7.64+j*2.21,7.7,4.21,.078,1.13,.08)
  }
  box(tower,0x8e9fae,0,7.88,4.21,18.99,.063,.075)
  box(tower,0x324354,3.51,2.7,4.44,8.27,.21,.46).rotation.z=.66
  box(tower,0xb7c6d4,3.46,3.38,4.62,8.27,.69,.35).rotation.z=.66
  for(let j=0;j<16;j++){
    const x=.35+.402*j
    box(tower,0x75818a,x,.48+j*.31,4.92,.399,.14,.82)
    box(tower,slate,x-7.24,5.91,4.31,.17,.16,.11)
    if(j%4===0)box(tower,steel,x,.99+j*.31,5.14,.052,1.09,.044)
  }
  for(const side of [-1,1]){
    box(tower,0x75818a,side*9.41,5.87,0,.24,.946,7.83)
    box(tower,0x617177,side*9.43,6.76,0,.32,.28,8.53)
  }
  for(let j=-8;j<=8;j+=2){
    box(tower,slate,j,5.82,-4.37,1.84,1.62,.24)
    box(tower,0x617177,j,3.47,-4.32,1.81,1.51,.36)
  }
  box(tower,0x75818a,0,6.94,-4.43,19.61,.17,1.16)
  // Stagger the low shelters along the strip of rough.
  for(const [x,d] of [[23.61,110],[18.62,100],[15.83,90],[13.08,80]]){
    const y=c.height(x,-d)
    box(villas,0xa4aabe,x,y+1.32,-d,7.71,3.03,9.41)
    box(villas,0x75818a,x,y+2.86,-d,7.78,.174,9.72)
    box(villas,0x36434b,x,y+1.39,-d-4.81,3.93,.335,.24).rotation.z=.73
    for(const side of [-1,1]){
      box(villas,0x36434b,x+1.84*side,y+1.3,-d+4.76,3.16,1.94,.19)
      for(let j=-3;j<=3;j+=2){
        box(villas,slate,x+side*3.88,y+1.32,-d+j,.19,1.91,1.79)
      }
    }
    box(villas,0x75818a,x,y+2.48,-d+4.82,7.78,.18,.47)
  }
  // White tee-side scoring platform and the marquees beyond it.
  box(villas,0xe4eced,13.26,1.57,-12.4,3.94,4.23,10.9)
  box(villas,0xc6d0d3,13.26,3.73,-12.4,4.12,.14,11.14)
  box(villas,0x839398,11.27,1.62,-16.97,.129,4.07,2.44)
  box(villas,0x617177,11.21,1.22,-16.95,.104,.055,2.59)
  for(const y of [4.23,4.62])box(villas,steel,11.31,y,-12.4,.052,.056,10.9)
  for(let j=0;j<9;j++){
    box(villas,steel,11.31,4.22,-7.28-1.32*j,.05,.92,.057)
  }
  for(let j=0;j<3;j++){
    const x=17.69+1.93*j,d=26.52+j*5.8
    box(villas,white,x,.87,-d,5.41,2.96,5.62)
    box(villas,0x36434b,x-2.74,1.08,-d,.084,2.35,4.97)
    for(const side of [-1,1]){
      box(villas,white,x,2.79,-d+1.44*side,5.67,.117,3.15).rotation.x=side*.35
    }
  }
  mergeStructures(scene,villas)
}
