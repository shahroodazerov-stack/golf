// Drape the shirt and trousers over the moving rig and record the folds.
//
//   node tools/offline/drape.mjs <out dir> [polo|pants] [levels]
//
// Each garment is welded, subdivided and simulated with small-step position
// based dynamics while the skeleton walks through the same poses the game
// plays. The tailored mesh, drawn in by a few millimetres, stands in for the
// body. For every key pose this writes the settled shape in bind space:
//   <garment>.json       layout and key poses
//   <garment>-shape.bin  offsets of the tailored vertices, tenths of a mm
//   <garment>-<n>.bin    a square map of normal differences and occlusion
// tools/offline/drape.py packs those for the renderer.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {Matrix4,Quaternion,Scene,Texture,Vector3} from 'three'
import {buildPlayer,Golfer} from '../../src/render/golfer.js'
import {describe,charts} from '../../src/render/drape.js'
import {swingPose} from '../../src/render/swing.js'
import {shoeForm} from '../../src/render/footwear.js'
import {walkIn} from '../../src/render/opening.js'
import {aceSalute} from '../../src/render/turn.js'
import {Round} from '../../src/game/round.js'
import {Replay} from '../../src/game/replay.js'
import {clubs} from '../../src/game/physics.js'

const [,,out,only,levels=2,size=768]=process.argv
mkdirSync(out,{recursive:true})
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
const dir=new URL('../../public/assets/',import.meta.url)
const rig=JSON.parse(readFileSync(new URL('player.json',dir)))
const bin=readFileSync(new URL('player.bin',dir))
const asset=buildPlayer(rig,bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),new Texture())
const actor=new Golfer(new Scene(),asset)

// Bone placements for one moment, relative to the bind pose.
function capture(pose,club=clubs[0],type='Normal',time=-1){
  actor.update(new Vector3(),0,club,type,time,1,0,pose)
  return {
    bones:rig.names.map((name,i)=>({p:actor.bones[name].position.clone(),q:actor.bones[name].quaternion.clone(),o:new Vector3(...rig.pivots[i])})),
    yoke:[...actor.yoke].slice(0,2),pose:describe(actor.bones)
  }
}
const rest={bones:rig.pivots.map(p=>({p:new Vector3(...p),q:new Quaternion(),o:new Vector3(...p)})),yoke:[0,0]}
const swing=(time,club=clubs[0],type='Normal')=>capture(swingPose(time,club,type,1,0),club,type,time)
const round=new Round(1)
const replay=new Replay(round)
function scene(frame,make){
  replay.seek(frame)
  const r=replay.view??round
  return capture(make(r,frame),r.club??clubs[0],'Normal',-1)
}
// Seconds to travel from the previous state, then seconds to settle.
const address=swing(-1.2)
const routine=[
  {name:'address',from:rest,to:address,travel:1.1,settle:1.3},
  // The swing at its own pace. Nothing settles on the way through, so these
  // keep the drag of the cloth behind the turning chest.
  {name:'away',steps:[-1,-.9,-.8,-.7].map(t=>swing(t)),travel:.4,settle:0},
  {name:'top',steps:[-.6,-.5,-.42].map(t=>swing(t)),travel:.35,settle:.45},
  {name:'down',steps:[-.3,-.25,-.2,-.15,-.1,-.05].map(t=>swing(t)),travel:.32,settle:0},
  {name:'through',steps:[0,.03,.06,.1,.14,.18].map(t=>swing(t)),travel:.22,settle:0},
  {name:'finish',steps:[.24,.34,.5,.8,1.4].map(t=>swing(t)),travel:1.1,settle:1.1},
  {name:'stand',from:rest,to:scene(96,walkIn),travel:1.1,settle:1.3},
  {name:'raised',to:scene(37800,aceSalute),travel:.9,settle:1.1}
]

function weld(geo){
  const {position,skinIndex,skinWeight}=geo.attributes
  const ids=new Map(),map=[],points=[],bones=[]
  for(let i=0;i<position.count;i++){
    const p=[position.getX(i),position.getY(i),position.getZ(i)]
    const key=p.map(v=>Math.round(v*2e5)).join()
    if(!ids.has(key)){
      ids.set(key,points.length)
      points.push(p)
      const w=new Float64Array(rig.names.length)
      for(let j=0;j<4;j++)w[skinIndex.getComponent(i,j)]+=skinWeight.getComponent(i,j)
      bones.push(w)
    }
    map.push(ids.get(key))
  }
  const faces=[]
  for(let i=0;i<geo.index.count;i+=3){
    const f=[0,1,2].map(k=>map[geo.index.array[i+k]])
    if(f[0]!==f[1]&&f[1]!==f[2]&&f[2]!==f[0])faces.push(f)
  }
  return {points,bones,faces,map}
}
const mix=(list,terms)=>{
  const v=new list[0].constructor(list[0].length).fill(0)
  for(const [i,w] of terms)for(let k=0;k<v.length;k++)v[k]+=w*list[i][k]
  return v
}
// One level of Loop subdivision. Linear fields keep their flat interpolation
// so that they agree with what the rasterizer sees on the drawn mesh.
function subdivide(m){
  const n=m.points.length,edges=new Map(),rings=Array.from({length:n},()=>new Set()),open=Array.from({length:n},()=>[])
  const key=(a,b)=>a<b?a*n+b:b*n+a
  for(const f of m.faces)for(let k=0;k<3;k++){
    const a=f[k],b=f[(k+1)%3],c=f[(k+2)%3],id=key(a,b)
    if(!edges.has(id))edges.set(id,{a,b,far:[],i:n+edges.size})
    edges.get(id).far.push(c)
    rings[a].add(b);rings[b].add(a)
  }
  for(const e of edges.values())if(e.far.length===1){open[e.a].push(e.b);open[e.b].push(e.a)}
  const points=m.points.map((p,i)=>{
    if(open[i].length)return open[i].length===2?mix(m.points,[[i,.75],[open[i][0],.125],[open[i][1],.125]]):[...p]
    const k=rings[i].size,b=k===3?3/16:3/(8*k)
    return mix(m.points,[[i,1-k*b],...[...rings[i]].map(j=>[j,b])])
  })
  const flat=m.flat.map(p=>[...p]),normal=m.normal.map(p=>[...p]),bones=m.bones.map(p=>p.slice())
  for(const {a,b,far} of edges.values()){
    points.push(mix(m.points,far.length===2?[[a,.375],[b,.375],[far[0],.125],[far[1],.125]]:[[a,.5],[b,.5]]))
    flat.push(mix(m.flat,[[a,.5],[b,.5]]))
    normal.push(mix(m.normal,[[a,.5],[b,.5]]))
    bones.push(mix(m.bones,[[a,.5],[b,.5]]))
  }
  const faces=[]
  for(const [a,b,c] of m.faces){
    const ab=edges.get(key(a,b)).i,bc=edges.get(key(b,c)).i,ca=edges.get(key(c,a)).i
    faces.push([a,ab,ca],[ab,b,bc],[ca,bc,c],[ab,bc,ca])
  }
  return {points,flat,normal,bones,faces}
}
function relax(m,times){
  const n=m.points.length,rings=Array.from({length:n},()=>new Set()),count=new Map()
  for(const f of m.faces)for(let k=0;k<3;k++){
    const a=f[k],b=f[(k+1)%3]
    rings[a].add(b);rings[b].add(a)
    const id=Math.min(a,b)*n+Math.max(a,b)
    count.set(id,(count.get(id)??0)+1)
  }
  const edge=new Set()
  for(const [id,c] of count)if(c===1){edge.add(Math.floor(id/n));edge.add(id%n)}
  for(let t=0;t<times;t++)for(const step of [.5,-.52])m.points=m.points.map((p,i)=>{
    if(edge.has(i))return p
    const ring=[...rings[i]],mean=mix(m.points,ring.map(j=>[j,1/ring.length]))
    return p.map((v,k)=>v+step*(mean[k]-v))
  })
}
function normals(x,faces,out){
  out.fill(0)
  for(let i=0;i<faces.length;i+=3){
    const a=3*faces[i],b=3*faces[i+1],c=3*faces[i+2]
    const ux=x[b]-x[a],uy=x[b+1]-x[a+1],uz=x[b+2]-x[a+2]
    const vx=x[c]-x[a],vy=x[c+1]-x[a+1],vz=x[c+2]-x[a+2]
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
    for(const p of [a,b,c]){out[p]+=nx;out[p+1]+=ny;out[p+2]+=nz}
  }
  for(let i=0;i<out.length;i+=3){
    const l=Math.hypot(out[i],out[i+1],out[i+2])||1
    out[i]/=l;out[i+1]/=l;out[i+2]/=l
  }
}

const garments={
  polo:{
    stiff:.08,
    // Room between the cloth and the body, metres. Close on the shoulders
    // and chest, generous over the small of the back and above the belt.
    ease:([x,y,z])=>{
      const arm=smooth(.2,.25,Math.abs(x))
      const torso=.0035+.007*smooth(1.42,1.26,y)+.009*smooth(1.24,1.1,y)
        +.007*smooth(.02,-.05,z)*smooth(1.42,1.3,y)*smooth(1.05,1.12,y)
      return torso*(1-arm)+.0032*arm
    },
    // Extra length above the belt lets the shirt blouse over it.
    length:y=>1+.085*smooth(1.33,1.2,y)*smooth(1.05,1.075,y)+.01*smooth(1.2,1.4,y),
    // A polo is cut five centimetres wider than the chest and falls almost
    // straight from there, so there is more of it at the waist.
    width:y=>1+.05*smooth(1.47,1.38,y)+.045*smooth(1.36,1.2,y)*smooth(1.05,1.1,y)-.03*smooth(1.1,1.05,y),
    // How far it may hang from where the tailored shirt would be, metres.
    leash:([x,y])=>.03+.055*smooth(1.42,1.3,y)*smooth(1.06,1.14,y)*smooth(.24,.18,Math.abs(x)),
    pin:([x,y])=>y<1.07||y>1.518&&Math.abs(x)<.1,
    drag:([x,y])=>smooth(1.1,1.07,y)
  },
  pants:{
    stiff:.05,
    ease:([,y])=>.0045+.0085*smooth(.93,.72,y)+.005*smooth(.45,.2,y)+.007*smooth(.96,.8,y),
    // Slack in the length gathers in front of the hip, behind the knee and
    // where the hem meets the shoe.
    length:y=>1+1.3*(.016*smooth(.34,.2,y)*smooth(.09,.13,y)+.035*smooth(.68,.58,y)*smooth(.42,.5,y)+.03*smooth(.99,.95,y)*smooth(.74,.84,y)),
    // Straight golf trousers are cut wider than the leg from the seat down.
    width:y=>1.012+.07*smooth(.985,.9,y),
    leash:([,y])=>.03+.02*smooth(.95,.85,y)-.029*smooth(.24,.1,y),
    shoes:true,
    // Only the shin and the ankle fill the wide end of the leg.
    slim:p=>{
      const [x,y,z]=p,k=1-.42*smooth(.36,.13,y),open=smooth(.34,.06,y)**1.35
      const cx=Math.sign(x)*(.2055+.0045*open),cz=.018-.013*open
      if(y<.36){p[0]=cx+(x-cx)*k;p[2]=cz+(z-cz)*k}
    },
    pin:([,y])=>y>.985,
    drag:([,y])=>smooth(.95,.985,y)
  }
}

function build(name){
  const geo=asset.geometry[name],first=weld(geo),{normal}=geo.attributes
  first.flat=first.points.map(p=>[...p])
  first.normal=[]
  first.map.forEach((j,i)=>{first.normal[j]=[normal.getX(i),normal.getY(i),normal.getZ(i)]})
  relax(first,9)
  let m=first
  const frames=[]
  for(let i=0;i<+levels;i++){frames.push(m.faces);m=subdivide(m)}
  relax(m,3)
  return {...m,frames,coarse:first,map:first.map}
}

function simulate(name){
  const spec=garments[name],m=build(name),n=m.points.length
  const faces=Int32Array.from(m.faces.flat()),base=Float64Array.from(m.points.flat())
  const facing=new Float64Array(3*n)
  normals(base,faces,facing)
  // The body underneath, in bind space.
  const core=new Float64Array(3*n)
  m.points.forEach((p,i)=>{
    const e=spec.ease(p)
    const inner=[0,1,2].map(k=>base[3*i+k]-e*facing[3*i+k])
    spec.slim?.(inner)
    core.set(inner,3*i)
  })
  const pairs=new Map(),neighbours=Array.from({length:n},()=>[])
  for(let i=0;i<faces.length;i+=3)for(let k=0;k<3;k++){
    const a=faces[i+k],b=faces[i+(k+1)%3],c=faces[i+(k+2)%3],id=Math.min(a,b)*n+Math.max(a,b)
    if(!pairs.has(id)){pairs.set(id,{a,b,far:[c]});neighbours[a].push(b);neighbours[b].push(a)}
    else pairs.get(id).far.push(c)
  }
  const measure=(a,b)=>{
    const y=(base[3*a+1]+base[3*b+1])/2
    const dy=(base[3*a+1]-base[3*b+1])*spec.length(y)
    const w=spec.width(y)
    return Math.hypot((base[3*a]-base[3*b])*w,dy,(base[3*a+2]-base[3*b+2])*w)
  }
  const list=[...pairs.values()]
  // Shuffle once so the solver has no preferred direction across the cloth.
  let seed=7
  const rng=()=>(seed=(seed*16807)%2147483647)/2147483647
  for(let i=list.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[list[i],list[j]]=[list[j],list[i]]}
  const ends=new Int32Array(4*list.length),span=new Float64Array(2*list.length)
  list.forEach(({a,b,far},i)=>{
    ends.set([a,b,far[0],far[1]??-1],4*i)
    span[2*i]=measure(a,b)
    span[2*i+1]=far.length>1?measure(far[0],far[1]):0
  })
  const leash=m.points.map(p=>spec.leash(p))
  // Knit bends in broad folds. The points of the coarser meshes, which are the
  // first ones here, carry stiffness over two and four times the distance.
  const stays=[]
  m.frames.forEach((faces,level)=>{
    const seen=new Map(),N=1e6
    for(const f of faces)for(let k=0;k<3;k++){
      const a=f[k],b=f[(k+1)%3],c=f[(k+2)%3],id=Math.min(a,b)*N+Math.max(a,b)
      if(seen.has(id)){
        // A hem is sewn double and keeps its round shape.
        const hem=name==='pants'?.3*smooth(.13,.1,base[3*c+1]):0
        stays.push([seen.get(id),c,measure(seen.get(id),c),spec.stiff*(level?1:.6)+hem])
      }
      else seen.set(id,c)
    }
  })
  const held=m.points.map(p=>spec.pin(p)?1:0),pull=m.points.map(p=>spec.drag(p))
  const x=base.slice(),was=base.slice(),v=new Float64Array(3*n)
  const body=core.slice(),bodyN=facing.slice(),target=base.slice(),touch=Int32Array.from({length:n},(_,i)=>i)
  const names=rig.names.length
  const weights=m.bones.map(w=>[...w].map((q,j)=>[j,q]).filter(e=>e[1]>1e-4))
  // Raise the yoke under the lifted arm as the drawn shirt does.
  const lift=name==='polo'?asset.geometry.polo.morphAttributes.position.slice(0,2):[]
  let lifts=lift.map(a=>{
    const l=m.coarse.points.map(()=>[0,0,0])
    m.map.forEach((j,i)=>{l[j]=[a.getX(i),a.getY(i),a.getZ(i)]})
    return l
  })
  if(lifts.length){
    let c=m.coarse
    for(let i=0;i<+levels;i++){
      const [a,b]=[{...c,flat:lifts[0],normal:lifts[1]}].map(q=>subdivide(q))
      lifts=[a.flat,a.normal]
      c={...a}
    }
    lifts=lifts.map(l=>Float64Array.from(l.flat()))
  }
  const mats=Array.from({length:names},()=>new Matrix4()),q=new Quaternion(),p=new Vector3(),one=new Vector3(1,1,1)
  function pose(a,b,t){
    for(let j=0;j<names;j++){
      const s=a.bones[j],e=b.bones[j]
      q.slerpQuaternions(s.q,e.q,t)
      p.lerpVectors(s.p,e.p,t)
      mats[j].compose(p,q,one).multiply(new Matrix4().makeTranslation(-s.o.x,-s.o.y,-s.o.z))
    }
    const yoke=[0,1].map(k=>a.yoke[k]+(b.yoke[k]-a.yoke[k])*t)
    return yoke
  }
  const blend=new Float64Array(12)
  function skin(i){
    blend.fill(0)
    for(const [j,w] of weights[i]){
      const e=mats[j].elements
      for(let c=0;c<4;c++)for(let r=0;r<3;r++)blend[3*c+r]+=w*e[4*c+r]
    }
    return blend
  }
  function dress(yoke){
    for(let i=0;i<n;i++){
      const b=skin(i),k=3*i
      let ax=0,ay=0,az=0
      for(let s=0;s<lifts.length;s++){ax+=yoke[s]*lifts[s][k];ay+=yoke[s]*lifts[s][k+1];az+=yoke[s]*lifts[s][k+2]}
      for(let r=0;r<3;r++){
        body[k+r]=b[r]*(core[k]+ax)+b[3+r]*(core[k+1]+ay)+b[6+r]*(core[k+2]+az)+b[9+r]
        target[k+r]=b[r]*(base[k]+ax)+b[3+r]*(base[k+1]+ay)+b[6+r]*(base[k+2]+az)+b[9+r]
      }
    }
    normals(body,faces,bodyN)
  }
  // Follow each point across the body as the cloth slides over it.
  function track(){
    for(let i=0;i<n;i++){
      let j=touch[i],best=1e9
      const d=k=>(x[3*i]-body[3*k])**2+(x[3*i+1]-body[3*k+1])**2+(x[3*i+2]-body[3*k+2])**2
      best=d(j)
      for(let hop=0;hop<6;hop++){
        let next=j
        for(const k of neighbours[j]){const e=d(k);if(e<best){best=e;next=k}}
        if(next===j)break
        j=next
      }
      if(best>.0016){j=i}
      touch[i]=j
    }
  }
  // The arms press on the cloth of the trunk.
  const arms=name==='polo'?['L','R'].flatMap(side=>[['upper','lower',.053],['lower','hand',.043]].map(([a,b,r])=>
    ({from:rig.names.indexOf(a+side),to:rig.names.indexOf(b+side),r,start:a==='upper'?.38:0,a:new Vector3(),b:new Vector3()}))):[]
  const chest=rig.names.indexOf('torso'),trunk=m.bones.map(w=>w[chest]+w[0]>.92)
  function reach(a,b,t){
    for(const arm of arms){
      arm.a.lerpVectors(a.bones[arm.from].p,b.bones[arm.from].p,t)
      arm.b.lerpVectors(a.bones[arm.to].p,b.bones[arm.to].p,t)
    }
  }
  function press(k){
    for(const {a,b,r,start} of arms){
      const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,px=x[k]-a.x,py=x[k+1]-a.y,pz=x[k+2]-a.z
      const t=Math.max(start,Math.min(1,(px*dx+py*dy+pz*dz)/(dx*dx+dy*dy+dz*dz)))
      const ox=px-t*dx,oy=py-t*dy,oz=pz-t*dz,d=Math.sqrt(ox*ox+oy*oy+oz*oz)
      if(d>r||d<1e-5)continue
      const g=.6*(r-d)/d
      x[k]+=g*ox;x[k+1]+=g*oy;x[k+2]+=g*oz
    }
  }
  // The hem rests on the shoes. Follow the nearest point of the one below.
  const low=[],boots=spec.shoes?['L','R'].map((side,k)=>{
    const form=shoeForm(k?-1:1),count=form.attributes.position.count
    return {bone:rig.names.indexOf('foot'+side),rest:form.attributes.position.array,out:form.attributes.normal.array,count,
      at:new Float64Array(3*count),n:new Float64Array(3*count),move:new Float64Array(3*count),fresh:true}
  }):[]
  if(boots.length)m.points.forEach((p,i)=>{if(p[1]<.3)low.push(i)})
  const over=new Int32Array(n).fill(-1)
  function step(){
    for(const boot of boots){
      const e=mats[boot.bone].elements,o=rig.pivots[boot.bone]
      for(let i=0;i<boot.count;i++){
        const k=3*i,[px,py,pz]=[boot.rest[k]+o[0],boot.rest[k+1]+o[1],boot.rest[k+2]+o[2]],[nx,ny,nz]=[boot.out[k],boot.out[k+1],boot.out[k+2]]
        for(let r=0;r<3;r++){
          const to=e[r]*px+e[4+r]*py+e[8+r]*pz+e[12+r]
          boot.move[k+r]=boot.fresh?0:to-boot.at[k+r]
          boot.at[k+r]=to
          boot.n[k+r]=e[r]*nx+e[4+r]*ny+e[8+r]*nz
        }
      }
      boot.fresh=false
    }
    for(const i of low){
      const {at,count}=boots[base[3*i]>0?0:1]
      let best=.0016,j=-1
      for(let k=0;k<count;k++){
        const d=(x[3*i]-at[3*k])**2+(x[3*i+1]-at[3*k+1])**2+(x[3*i+2]-at[3*k+2])**2
        if(d<best){best=d;j=k}
      }
      over[i]=j
    }
  }
  function tread(i){
    const boot=boots[base[3*i]>0?0:1],k=3*i,j=3*over[i],{at,n:N,move}=boot
    const depth=(x[k]-at[j])*N[j]+(x[k+1]-at[j+1])*N[j+1]+(x[k+2]-at[j+2])*N[j+2]-.0018
    if(depth>=0)return
    for(let r=0;r<3;r++)x[k+r]-=depth*N[j+r]
    for(let r=0;r<3;r++)x[k+r]-=.2*(x[k+r]-was[k+r]-move[j+r]/SUB)
  }
  const SUB=14,FPS=90,dt=1/(FPS*SUB)
  function frame(calm){
    const damp=Math.exp(-calm*dt)
    for(let s=0;s<SUB;s++){
      for(let i=0;i<n;i++){
        const k=3*i
        if(held[i]){
          for(let r=0;r<3;r++){was[k+r]=x[k+r];x[k+r]+=(target[k+r]-x[k+r])/(SUB-s)}
          continue
        }
        v[k+1]-=9.81*dt
        for(let r=0;r<3;r++){was[k+r]=x[k+r];x[k+r]+=v[k+r]*damp*dt}
      }
      for(let i=0;i<span.length/2;i++){
        const a=ends[4*i],b=ends[4*i+1],wa=1-held[a],wb=1-held[b]
        if(wa+wb){
          const l=span[2*i],dx=x[3*b]-x[3*a],dy=x[3*b+1]-x[3*a+1],dz=x[3*b+2]-x[3*a+2]
          const d=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-12
          // Cloth resists stretching far more than it resists buckling.
          const g=(d>l?.92:.34)*(d-l)/d/(wa+wb)
          x[3*a]+=wa*g*dx;x[3*a+1]+=wa*g*dy;x[3*a+2]+=wa*g*dz
          x[3*b]-=wb*g*dx;x[3*b+1]-=wb*g*dy;x[3*b+2]-=wb*g*dz
        }
        const c=ends[4*i+2],e=ends[4*i+3]
        if(e<0)continue
        const wc=1-held[c],we=1-held[e]
        if(!(wc+we))continue
        const l=span[2*i+1],dx=x[3*e]-x[3*c],dy=x[3*e+1]-x[3*c+1],dz=x[3*e+2]-x[3*c+2]
        const d=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-12
        const g=(d<l?.11:.2)*(d-l)/d/(wc+we)
        x[3*c]+=wc*g*dx;x[3*c+1]+=wc*g*dy;x[3*c+2]+=wc*g*dz
        x[3*e]-=we*g*dx;x[3*e+1]-=we*g*dy;x[3*e+2]-=we*g*dz
      }
      for(const [c,e,l,k] of stays){
        const wc=1-held[c],we=1-held[e]
        if(!(wc+we))continue
        const dx=x[3*e]-x[3*c],dy=x[3*e+1]-x[3*c+1],dz=x[3*e+2]-x[3*c+2]
        const d=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-12
        if(d>l)continue
        const g=k*(d-l)/d/(wc+we)
        x[3*c]+=wc*g*dx;x[3*c+1]+=wc*g*dy;x[3*c+2]+=wc*g*dz
        x[3*e]-=we*g*dx;x[3*e+1]-=we*g*dy;x[3*e+2]-=we*g*dz
      }
      for(let i=0;i<n;i++){
        if(held[i])continue
        const k=3*i
        if(trunk[i])press(k)
        const j=3*touch[i],nx=bodyN[j],ny=bodyN[j+1],nz=bodyN[j+2]
        const depth=(x[k]-body[j])*nx+(x[k+1]-body[j+1])*ny+(x[k+2]-body[j+2])*nz
        if(depth<0){
          x[k]-=depth*nx;x[k+1]-=depth*ny;x[k+2]-=depth*nz
          // Skin and an undershirt hold the cloth where it rests.
          const f=.09
          for(let r=0;r<3;r++)x[k+r]-=f*(x[k+r]-was[k+r]-drift[k+r]/SUB)
        }
        // Nothing strays far from where the tailored garment would be.
        const ex=x[k]-target[k],ey=x[k+1]-target[k+1],ez=x[k+2]-target[k+2],far=Math.sqrt(ex*ex+ey*ey+ez*ez)
        const free=leash[i]
        if(far>free){
          const g=Math.min(1,(far-free)/.03)*(far-free)/far*.5
          x[k]-=g*ex;x[k+1]-=g*ey;x[k+2]-=g*ez
        }
        if(over[i]>=0)tread(i)
        const w=pull[i]*.2
        if(w)for(let r=0;r<3;r++)x[k+r]+=w*(target[k+r]-x[k+r])
        for(let r=0;r<3;r++)v[k+r]=(x[k+r]-was[k+r])/dt
      }
    }
  }
  const drift=new Float64Array(3*n),before=new Float64Array(3*n)
  function advance(a,b,t,calm){
    before.set(body)
    dress(pose(a,b,t))
    reach(a,b,t)
    for(let i=0;i<n;i++){const j=3*touch[i];for(let r=0;r<3;r++)drift[3*i+r]=body[j+r]-before[j+r]}
    track()
    if(boots.length)step()
    frame(calm)
  }
  const results=[]
  let now=rest
  dress(pose(rest,rest,0))
  for(const act of routine){
    if(act.from){
      now=act.from
      x.set(base);v.fill(0);touch.forEach((_,i)=>{touch[i]=i})
      dress(pose(now,now,0))
      for(const boot of boots)boot.fresh=true
    }
    const steps=act.steps??[act.to],frames=Math.round(act.travel*FPS/steps.length)
    for(const step of steps){
      for(let f=1;f<=frames;f++)advance(now,step,steps.length===1?smooth(0,1,f/frames):f/frames,3)
      now=step
    }
    const calm=Math.round(act.settle*FPS)
    for(let f=0;f<calm;f++)advance(now,now,0,3+14*f/calm)
    // Carry the settled cloth back through the skin into the bind pose.
    const N=new Float64Array(3*n),shape=new Float32Array(3*n),bent=new Float32Array(3*n)
    // Caught in flight, the cloth still shivers at the scale of its mesh.
    if(!act.settle)for(let pass=0;pass<(name==='pants'?14:4);pass++){
      const was=x.slice()
      for(let i=0;i<n;i++)for(let r=0;r<3;r++){
        let sum=0
        for(const j of neighbours[i])sum+=was[3*j+r]
        x[3*i+r]=.4*was[3*i+r]+.6*sum/neighbours[i].length
      }
    }
    normals(x,faces,N)
    const yoke=now.yoke,M=new Matrix4(),pt=new Vector3(),nn=new Vector3()
    for(let i=0;i<n;i++){
      const b=skin(i),k=3*i
      M.set(b[0],b[3],b[6],b[9],b[1],b[4],b[7],b[10],b[2],b[5],b[8],b[11],0,0,0,1)
      nn.set(N[k],N[k+1],N[k+2]).transformDirection(M.clone().invert())
      pt.set(x[k],x[k+1],x[k+2]).applyMatrix4(M.invert())
      for(let s=0;s<lifts.length;s++){pt.x-=yoke[s]*lifts[s][k];pt.y-=yoke[s]*lifts[s][k+1];pt.z-=yoke[s]*lifts[s][k+2]}
      shape.set([pt.x,pt.y,pt.z],k)
      bent.set([nn.x,nn.y,nn.z],k)
    }
    let far=0
    for(let i=0;i<n;i++)far=Math.max(far,Math.hypot(...[0,1,2].map(r=>x[3*i+r]-target[3*i+r])))
    console.log(name,act.name,'furthest',(far*1000).toFixed(1),'mm')
    results.push({name:act.name,pose:now.pose,shape,bent,posed:Float32Array.from(x),shoes:boots.flatMap(b=>[...b.at])})
  }
  return {m,n,faces,results,neighbours}
}

// Occlusion from the folds: how far a point sits below its surroundings.
function hollow({n,neighbours},{posed},faces){
  const N=new Float64Array(3*n)
  normals(posed,faces,N)
  const depth=new Float32Array(n)
  let mean=Float64Array.from(posed)
  for(let pass=0;pass<26;pass++){
    const next=new Float64Array(3*n)
    for(let i=0;i<n;i++){
      const ring=neighbours[i]
      for(let r=0;r<3;r++){let s=mean[3*i+r];for(const j of ring)s+=mean[3*j+r];next[3*i+r]=s/(ring.length+1)}
    }
    mean=next
    if(pass===5||pass===25)for(let i=0;i<n;i++){
      let d=0
      for(let r=0;r<3;r++)d+=(mean[3*i+r]-posed[3*i+r])*N[3*i+r]
      depth[i]+=Math.max(0,d)*(pass===5?170:85)
    }
  }
  return depth.map(d=>1/(1+d))
}

function bake(name,sim){
  const {m,faces,results}=sim,S=+size
  const chart=charts[name]
  results.forEach((result,index)=>{
    const map=new Float32Array(4*S*S),filled=new Uint8Array(S*S)
    const shade=hollow(sim,result,faces)
    for(let c=0;c<chart.length;c++)for(let i=0;i<faces.length;i+=3){
      const ids=[faces[i],faces[i+1],faces[i+2]]
      const uv=ids.map(j=>chart[c].project(m.flat[j]))
      if(uv.every(p=>p[2]<=0))continue
      const [x0,y0,w,h]=chart[c].area
      // Turn a face that straddles the seam so that it stays in one piece.
      const u=uv.map(p=>p[0]),ref=u[0]
      for(let k=1;k<3;k++)u[k]-=Math.round(u[k]-ref)
      const px=u.map(a=>a*w*S),py=uv.map(p=>(p[1]*h+y0)*S)
      const area=(px[1]-px[0])*(py[2]-py[0])-(px[2]-px[0])*(py[1]-py[0])
      if(Math.abs(area)<1e-9)continue
      for(let py0=Math.max(Math.ceil(y0*S),Math.floor(Math.min(...py)-.5));py0<=Math.min((y0+h)*S-1,Math.ceil(Math.max(...py)));py0++)
        for(let qx=Math.floor(Math.min(...px)-.5);qx<=Math.ceil(Math.max(...px));qx++){
          const X=qx+.5,Y=py0+.5
          const a=((px[1]-X)*(py[2]-Y)-(px[2]-X)*(py[1]-Y))/area
          const b=((px[2]-X)*(py[0]-Y)-(px[0]-X)*(py[2]-Y))/area
          const e=1-a-b
          if(a<-.02||b<-.02||e<-.02)continue
          const tx=Math.round(x0*S)+((qx%Math.round(w*S))+Math.round(w*S))%Math.round(w*S)
          const at=py0*S+tx
          const bend=[0,1,2].map(r=>a*result.bent[3*ids[0]+r]+b*result.bent[3*ids[1]+r]+e*result.bent[3*ids[2]+r])
          const l=Math.hypot(...bend)
          for(let r=0;r<3;r++)map[4*at+r]=bend[r]/l-(a*m.normal[ids[0]][r]+b*m.normal[ids[1]][r]+e*m.normal[ids[2]][r])
          map[4*at+3]=a*shade[ids[0]]+b*shade[ids[1]]+e*shade[ids[2]]
          filled[at]=1
        }
    }
    // Spread the edges outward for the smaller mip levels.
    for(let pass=0;pass<12;pass++){
      const add=[]
      for(let y=0;y<S;y++)for(let x=0;x<S;x++){
        const at=y*S+x
        if(filled[at])continue
        let c=0,sum=[0,0,0,0]
        for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
          const X=x+dx,Y=y+dy
          if(X<0||Y<0||X>=S||Y>=S||!filled[Y*S+X])continue
          c++
          for(let r=0;r<4;r++)sum[r]+=map[4*(Y*S+X)+r]
        }
        if(c)add.push([at,sum.map(v=>v/c)])
      }
      for(const [at,v] of add){map.set(v,4*at);filled[at]=1}
    }
    writeFileSync(`${out}/${name}-${index}.bin`,Buffer.from(map.buffer))
  })
  // Offsets for the drawn mesh, whose vertices are the first ones here. Its
  // triangles are coarser than the folds, so give them a smoothed surface.
  // Sliding along the body matters less than depth and would bend the seams.
  for(const r of results){
    const move=Float64Array.from(r.shape,(v,k)=>v-m.flat[Math.floor(k/3)][k%3])
    const blur=(from,times)=>{
      let now=from
      for(let t=0;t<times;t++){
        const next=new Float64Array(now.length)
        for(let i=0;i<sim.n;i++)for(let k=0;k<3;k++){
          let s=now[3*i+k]
          for(const j of sim.neighbours[i])s+=now[3*j+k]
          next[3*i+k]=s/(sim.neighbours[i].length+1)
        }
        now=next
      }
      return now
    }
    const close=blur(move,6),near=blur(close,5*4**(levels-1)-6),far=blur(near,22*4**(levels-1))
    for(let i=0;i<sim.n;i++){
      const N=m.normal[i]
      let d=0
      for(let k=0;k<3;k++)d+=(near[3*i+k]-far[3*i+k])*N[k]
      // The hem has to clear the shoe, so it keeps its own shape.
      const shoe=name==='pants'?smooth(.26,.14,m.flat[i][1]):0
      for(let k=0;k<3;k++)r.shape[3*i+k]=m.flat[i][k]+(1-shoe)*(far[3*i+k]+d*N[k])+shoe*close[3*i+k]
    }
  }
  const count=m.map.length,delta=new Int16Array(3*count*results.length)
  results.forEach((r,index)=>{
    for(let i=0;i<count;i++)for(let k=0;k<3;k++){
      const j=m.map[i]
      delta[3*(index*count+i)+k]=Math.max(-32767,Math.min(32767,Math.round((r.shape[3*j+k]-m.flat[j][k])*1e4)))
    }
  })
  writeFileSync(`${out}/${name}-shape.bin`,Buffer.from(delta.buffer))
  writeFileSync(`${out}/${name}.json`,JSON.stringify({size:S,vertices:count,poses:results.map(({name,pose})=>({name,pose:pose.map(v=>+v.toFixed(4))}))}))
  if(process.env.PREVIEW){
    writeFileSync(`${out}/${name}-preview.json`,JSON.stringify({
      faces:[...faces,...(garments[name].shoes?[1,-1].flatMap((side,k)=>{
        const form=shoeForm(side)
        return [...form.index.array].map(i=>i+m.points.length+k*form.attributes.position.count)
      }):[])],
      shapes:results.map(r=>[...r.posed,...r.shoes].map(v=>+v.toFixed(5)))}))
  }
}

for(const name of Object.keys(garments)){
  if(only&&only!==name)continue
  console.time(name)
  const sim=simulate(name)
  console.log(name,sim.n,'points')
  bake(name,sim)
  console.timeEnd(name)
}
