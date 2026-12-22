import * as T from 'three'
import { clamp, smooth } from '../game/physics.js'
import { cullGrid } from './visibility.js'
import { material as scan } from './materials.js'
import { texture } from './common.js'
import { triplanar } from './stone.js'

// The ground is a grid seen from above, so a cliff of twenty metres is two
// or three triangles tall and hangs like a curtain. Here the bluffs get a
// skin of their own: columns that run from the turf down to the sea, broken
// into soil, joints, ledges and gullies.
const REACH=44,STEP=.5,INLAND=4.5,SPIKE=.34

function hash(i,j,k){
  let n=Math.imul(i,374761393)+Math.imul(j,668265263)+Math.imul(k,2147483647-1274126177)|0
  n=Math.imul(n^n>>>13,1274126177)
  return ((n^n>>>16)>>>0)/4294967295
}
// Smooth noise in space, from -1 to 1.
export function noise3(x,y,z){
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z)
  let u=x-i,v=y-j,w=z-k
  u*=u*(3-2*u);v*=v*(3-2*v);w*=w*(3-2*w)
  const row=(b,c)=>hash(i,j+b,k+c)*(1-u)+hash(i+1,j+b,k+c)*u
  return 2*((row(0,0)*(1-v)+row(1,0)*v)*(1-w)+(row(0,1)*(1-v)+row(1,1)*v)*w)-1
}
// The nearest of the scattered block centres: which block, and where in it.
const block={id:0,x:0,y:0,z:0,gap:0}
function joints(x,y,z){
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z)
  let near=1e9,second=1e9
  for(let c=-1;c<2;c++)for(let b=-1;b<2;b++)for(let a=-1;a<2;a++){
    const p=i+a,q=j+b,r=k+c,h=hash(p,q,r)
    const dx=p+.15+.7*h-x,dy=q+.15+.7*(h*7.3%1)-y,dz=r+.15+.7*(h*31.7%1)-z
    const d=dx*dx+dy*dy+dz*dz
    if(d>=near){second=Math.min(second,d);continue}
    second=near
    near=d
    block.id=h
    block.x=-dx
    block.y=-dy
    block.z=-dz
  }
  // How far off the crack towards the next block is.
  block.gap=Math.sqrt(second)-Math.sqrt(near)
  return block
}

// How far the rock stands out from the smooth face, in metres. The bluffs
// are granite with a bed of brown soil on top.
export function relief(x,y,z,depth,tall,out){
  const size=clamp(tall/13,.32,1.15)
  const warp=noise3(x*.071,y*.05,z*.071),warp2=noise3(x*.071+9,y*.05,z*.071-4)
  const wx=x+3.4*warp,wz=z+3.4*warp2
  // Buttresses with a gully where two of them meet.
  const rib=Math.abs(noise3(wx*.1,y*.034,wz*.1)),spur=Math.abs(noise3(wx*.23+5,y*.11,wz*.23))
  const mass=2.1*Math.pow(rib,.8)+.6*spur+.9*noise3(wx*.031+2,y*.02,wz*.031)
  // Some of the face is sound and some of it shattered.
  const broken=smooth(-.3,.42,noise3(wx*.052-7,y*.07,wz*.052+3))
  // Joints part the face into blocks, each with a plane of its own.
  // The great joints come first. They cut the face into buttresses of six to
  // twelve metres, each of them sound or shattered as a whole.
  const a=joints(wx*.118+11,y*.062+.16*warp2,wz*.118-6),cleft=smooth(.13,0,a.gap)
  const sound=smooth(.3,.72,a.id*13.7%1)*(1-.6*broken),loose=1-sound
  const great=2.3*(a.id-.45)+2.1*(a.x*(a.id*5.1%1-.5)+a.z*(a.id*9.7%1-.5))-.7*a.y-.85*cleft
  const b=joints(wx*.31,y*.25+.12*warp,wz*.31),crack=smooth(.16,0,b.gap)
  const slab=(.28+.95*loose)*((.6+.8*broken)*(b.id-.35)+(1.5-.3*broken)*(b.x*(b.id*5.1%1-.5)+b.z*(b.id*9.7%1-.5)-.55*b.y))-(.1+.4*loose)*crack
  const c=joints(wx*.98+3,y*.71,wz*.98)
  const split=smooth(.2,0,c.gap)
  const chip=(.08+.95*loose*(.4+.6*broken))*(.42*(c.id-.4)+.4*(c.x*(c.id*5.1%1-.5)+c.z*(c.id*9.7%1-.5)-.5*c.y)-.12*split)
    +.1*(1+loose)*noise3(x*1.6,y*1.3,z*1.6)
  // Beds of unequal hardness weather back by different amounts.
  const bed=(y+.055*x-.03*z+.7*warp)/1.9,layer=Math.floor(bed),f=bed-layer
  const hard=hash(layer,17,3),ledge=.95*hard*(1-.55*f)*smooth(0,.12,f)
  const soil=1-smooth(.75,1.35,depth/(1.5+1.1*warp2+.5*warp))
  const rock=size*(mass+great+slab+chip+ledge*(.45+.75*loose))
  // Rain cuts narrow rills into the soil.
  const rill=.42*Math.abs(noise3(wx*.62,y*.09,wz*.62))+.12*noise3(x*1.7,y*.9,z*1.7)
  const earth=size*(.62*mass+.3*slab)+rill+.25
  if(out){
    out.soil=soil
    out.crack=(1-soil)*Math.max(.95*cleft,(.25+.65*loose)*crack,.55*loose*split)
  }
  const face=rock+(earth-rock)*soil+.35
  // The ground lies close behind, so the deepest clefts are cut short.
  return (face<0?.26*face:face)*smooth(0,.55,depth)
}

// Where the coast lies, on a grid fine enough for its ripples. The corners
// where two shores meet are rounded so that the columns can fan out.
export function survey(c){
  const cell=1.5,x0=Math.min(0,c.turn??0)-190,x1=Math.max(0,c.turn??0)+190,d0=-94,d1=c.length+140
  const w=Math.ceil((x1-x0)/cell)+1,h=Math.ceil((d1-d0)/cell)+1,raw=new Float32Array(w*h).fill(99),skip=6
  for(let j=0;j<h;j+=skip)for(let i=0;i<w;i+=skip){
    const value=c.shore(x0+i*cell,d0+j*cell)
    if(value>-40&&value<48)for(let b=0;b<skip&&j+b<h;b++)for(let a=0;a<skip&&i+a<w;a++){
      raw[(j+b)*w+i+a]=a||b?c.shore(x0+(i+a)*cell,d0+(j+b)*cell):value
    }else for(let b=0;b<skip&&j+b<h;b++)for(let a=0;a<skip&&i+a<w;a++)raw[(j+b)*w+i+a]=clamp(value,-50,50)
  }
  const field=raw.slice()
  for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
    const n=j*w+i
    field[n]=.25*raw[n]+.125*(raw[n-1]+raw[n+1]+raw[n-w]+raw[n+w])+.0625*(raw[n-w-1]+raw[n-w+1]+raw[n+w-1]+raw[n+w+1])
  }
  const at=(x,d)=>{
    const u=clamp((x-x0)/cell,0,w-1.001),v=clamp((d-d0)/cell,0,h-1.001),i=Math.floor(u),j=Math.floor(v),n=j*w+i
    return (field[n]*(1-u+i)+field[n+1]*(u-i))*(1-v+j)+(field[n+w]*(1-u+i)+field[n+w+1]*(u-i))*(v-j)
  }
  return {field,w,h,cell,x0,d0,at}
}

// Chains of points along the line where the shore is a given way inland.
export function contour({field,w,h,cell,x0,d0},level){
  const next=new Map(),ends=new Set()
  const cut=(i,j,vertical)=>{
    const n=j*w+i,a=field[n],b=field[vertical?n+w:n+1],t=(level-a)/(b-a)
    return {key:2*n+Number(vertical),x:x0+cell*(i+(vertical?0:t)),d:d0+cell*(j+(vertical?t:0))}
  }
  const link=(a,b)=>{
    next.set(a.key,{...a,to:b.key,end:b})
    ends.add(b.key)
  }
  for(let j=0;j<h-1;j++)for(let i=0;i<w-1;i++){
    const n=j*w+i,a=field[n]>level,b=field[n+1]>level,c=field[n+w+1]>level,e=field[n+w]>level
    const code=a+2*b+4*c+8*e
    if(!code||code===15)continue
    const south=()=>cut(i,j,false),north=()=>cut(i,j+1,false),west=()=>cut(i,j,true),east=()=>cut(i+1,j,true)
    // The land stays on the same side of every link.
    if(code===1)link(west(),south())
    else if(code===2)link(south(),east())
    else if(code===3)link(west(),east())
    else if(code===4)link(east(),north())
    else if(code===5){link(west(),south());link(east(),north())}
    else if(code===6)link(south(),north())
    else if(code===7)link(west(),north())
    else if(code===8)link(north(),west())
    else if(code===9)link(north(),south())
    else if(code===10){link(south(),east());link(north(),west())}
    else if(code===11)link(north(),east())
    else if(code===12)link(east(),west())
    else if(code===13)link(east(),south())
    else link(south(),west())
  }
  const chains=[]
  const walk=start=>{
    const chain=[]
    for(let key=start;next.has(key);){
      const {x,d,to,end}=next.get(key)
      next.delete(key)
      chain.push([x,d])
      if(!next.has(to))chain.push([end.x,end.d])
      key=to
    }
    if(chain.length>4)chains.push(chain)
  }
  for(const key of [...next.keys()])if(!ends.has(key))walk(key)
  for(const key of [...next.keys()])if(next.has(key))walk(key)
  return chains
}

export function resample(chain,spacing){
  const list=[chain[0]]
  let rest=spacing
  for(let i=1;i<chain.length;i++){
    let [x,d]=chain[i-1]
    const [u,v]=chain[i]
    for(let far=Math.hypot(u-x,v-d);far>=rest;){
      x+=(u-x)*rest/far
      d+=(v-d)*rest/far
      far-=rest
      rest=spacing
      list.push([x,d])
    }
    rest-=Math.hypot(u-x,v-d)
  }
  return list
}

// One column: walk from the turf out to sea the steepest way, and keep the
// part that is too steep for grass.
export function descend(c,sea,x,d){
  const line=[],eps=.6
  let first=-1,last=-1
  const uphill=()=>{
    const gx=sea.at(x+eps,d)-sea.at(x-eps,d),gd=sea.at(x,d+eps)-sea.at(x,d-eps),g=Math.hypot(gx,gd)
    return g<1e-4?null:[gx/g,gd/g]
  }
  // Two shores can meet in a step, where the grid between them says little.
  // Back away from it before looking over the edge.
  for(let k=0;k<12&&c.shore(x,d)<INLAND-.6;k++){
    const up=uphill()
    if(!up)break
    x+=STEP*up[0]
    d+=STEP*up[1]
  }
  for(let s=0;s<=REACH;s+=STEP){
    const up=uphill()
    if(!up)break
    const y=c.height(x,-d),n=line.length
    line.push({x,d,y,ox:-up[0],od:-up[1]})
    if(n){
      const fall=(line[n-1].y-y)/STEP
      if(fall>.6&&first<0&&y>c.sea)first=n-1
      if(fall>.38&&first>=0)last=n
    }
    if(y<c.sea-1)break
    // Past the foot of the face there is only the bed of the sea.
    if(first>=0&&n-last>8)break
    x-=STEP*up[0]
    d-=STEP*up[1]
  }
  if(first<0||line[first].y-line[last].y<2.4)return null
  return {line:line.slice(Math.max(0,first-1),last+2),tall:line[first].y-Math.max(c.sea,line[last].y)}
}

function columns(c,sea,spacing){
  const runs=[]
  for(const chain of contour(sea,INLAND)){
    let run=[]
    const close=()=>{
      if(run.length>5)runs.push(run)
      run=[]
    }
    const add=(point,depth=0)=>{
      const column=descend(c,sea,...point)
      if(!column){close();return}
      column.from=point
      const before=run.at(-1)
      if(before&&depth<5){
        // Around a point the columns fan out. Fill the gap.
        const a=before.line.at(-1),b=column.line.at(-1),m=before.line[before.line.length>>1],o=column.line[column.line.length>>1]
        if(Math.max(Math.hypot(a.x-b.x,a.d-b.d),Math.hypot(m.x-o.x,m.d-o.d))>1.9*spacing){
          add([(before.from[0]+point[0])/2,(before.from[1]+point[1])/2],depth+1)
          if(!run.length){run.push(column);return}
        }
      }
      run.push(column)
    }
    for(const point of resample(chain,spacing))add(point)
    close()
  }
  return runs
}

// Spread each column over the same number of rows, dense below the turf.
function spread(column,rows,out){
  const {line}=column
  let foot=line.at(-1).y
  for(let i=1;i<line.length;i++)line[i].y=Math.min(line[i].y,line[i-1].y+.02)
  foot=Math.min(foot,line.at(-1).y)
  const along=[0]
  for(let i=1;i<line.length;i++)along.push(along[i-1]+Math.hypot(STEP,line[i].y-line[i-1].y))
  const total=along.at(-1)
  for(let k=0,i=1;k<rows;k++){
    const t=k/(rows-1),s=total*(.62*t+.38*t*t)
    while(i<line.length-1&&along[i]<s)i++
    const a=line[i-1],b=line[i],u=clamp((s-along[i-1])/Math.max(1e-6,along[i]-along[i-1]))
    out.push({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,d:a.d+(b.d-a.d)*u,ox:a.ox+(b.ox-a.ox)*u,od:a.od+(b.od-a.od)*u,depth:s})
  }
}

// Positions, and per vertex the light that finds its way in: how far it lies
// in a hollow, whether the sun reaches it, and how much of it is soil.
export function cliffSheet(c,run,sun){
  const tall=run.reduce((a,b)=>Math.max(a,b.tall),0),cols=run.length
  const rows=Math.round(clamp(tall/.48,8,50)),n=cols*rows
  const points=[]
  for(const column of run)spread(column,rows,points)
  const xyz=new Float32Array(n*3),rock=new Float32Array(n*4),bulge=new Float32Array(n),mark={}
  for(let i=0;i<cols;i++)for(let k=0;k<rows;k++){
    const p=points[i*rows+k],v=k*cols+i
    // Fade the ends of a run into the bank.
    const end=smooth(0,5,Math.min(i,cols-1-i)+.01)
    bulge[v]=relief(p.x,p.y,-p.d,p.depth,run[i].tall,mark)*end
    rock[v*4]=1-.55*mark.crack*end
    rock[v*4+2]=mark.soil
    rock[v*4+3]=p.depth
  }
  // Compare each point with the mean around it, near and far.
  const mean=reach=>{
    const wide=new Float32Array(n),both=new Float32Array(n)
    for(let k=0;k<rows;k++)for(let i=0;i<cols;i++){
      let sum=0,count=0
      for(let a=-reach;a<=reach;a++)if(i+a>=0&&i+a<cols){sum+=bulge[k*cols+i+a];count++}
      wide[k*cols+i]=sum/count
    }
    for(let k=0;k<rows;k++)for(let i=0;i<cols;i++){
      let sum=0,count=0
      for(let a=-reach;a<=reach;a++)if(k+a>=0&&k+a<rows){sum+=wide[(k+a)*cols+i];count++}
      both[k*cols+i]=sum/count
    }
    return both
  }
  // A single point that stands out alone would draw a spike on the sky.
  const about=mean(1)
  for(let i=0;i<cols;i++)for(let k=0;k<rows;k++){
    const p=points[i*rows+k],v=k*cols+i
    // The rim keeps its place under the turf.
    const out=bulge[v]+=(clamp(bulge[v],about[v]-SPIKE,about[v]+SPIKE)-bulge[v])*smooth(.3,1.4,p.depth)
    // The first row stays under the turf.
    xyz[v*3]=p.x+p.ox*out
    xyz[v*3+1]=p.y-.3*(1-smooth(0,.5,p.depth))-.06+.1*out*smooth(.5,2,p.depth)
    xyz[v*3+2]=-p.d-p.od*out
  }
  const close=mean(3),far=mean(9)
  for(let v=0;v<n;v++){
    const hollow=clamp(.8+.5*(bulge[v]-close[v])+.3*(bulge[v]-far[v]),.14,1.1)*rock[v*4]
    // Nothing hangs over the edge of the turf.
    rock[v*4]=1+(hollow-1)*smooth(.4,2.2,rock[v*4+3])
  }
  // Follow the sun out of each hollow, over the sheet itself.
  const at=v=>v*3
  for(let k=0;k<rows;k++)for(let i=0;i<cols;i++){
    const v=k*cols+i,p=points[i*rows+k],side=i+1<cols?1:-1
    const w=v+side,ax=xyz[at(w)]-xyz[at(v)],az=xyz[at(w)+2]-xyz[at(v)+2]
    const across=Math.hypot(ax,az)*side||1,out=sun.x*p.ox-sun.z*p.od
    // Along the shore, square to the way out.
    const slide=sun.x*-p.od*Math.sign(ax*-p.od-az*p.ox)*side-sun.z*p.ox*Math.sign(ax*-p.od-az*p.ox)*side
    const drop=Math.max(.15,Math.abs(p.y-points[i*rows+Math.min(rows-1,k+1)].y)||Math.abs(p.y-points[i*rows+Math.max(0,k-1)].y))
    let seen=smooth(-.06,.12,out+.5*sun.y)
    for(let s=1;s<=14&&seen>0;s++){
      const t=.55*s,a=Math.round(i+slide*t/Math.abs(across)),b=Math.round(k-sun.y*t/drop)
      if(a<0||a>=cols||b<0)break
      const over=bulge[b*cols+a]-(bulge[v]+out*t+.3*sun.y*t)
      seen=Math.min(seen,1-smooth(.04,.3+.04*t,over))
    }
    rock[v*4+1]=seen+(smooth(-.05,.2,Math.max(out,sun.y))-seen)*smooth(1.6,.4,p.depth)
  }
  const index=new (n>65535?Uint32Array:Uint16Array)((cols-1)*(rows-1)*6)
  for(let k=0,o=0;k<rows-1;k++)for(let i=0;i<cols-1;i++){
    const a=k*cols+i,b=a+1,e=a+cols,f=e+1
    // Fold each square the way that keeps the sharper edge.
    if(Math.abs(bulge[a]-bulge[f])<Math.abs(bulge[b]-bulge[e]))index.set([a,f,e,a,b,f],o)
    else index.set([a,b,e,b,f,e],o)
    o+=6
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(xyz,3))
  geometry.setAttribute('rock',new T.BufferAttribute(rock,4))
  geometry.setIndex(new T.BufferAttribute(index,1))
  geometry.computeVertexNormals()
  return {geometry,cols,rows,tall}
}

function granite(sea){
  const material=new T.MeshStandardMaterial({roughness:.9,side:T.DoubleSide})
  material.customProgramCacheKey=()=>'cliff'
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{cragMap:scan('crag'),sandMap:scan('sand'),leaves:{value:texture('turf.webp',false)},tide:{value:sea}})
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 rock;varying vec4 vRock;varying vec3 vStone,vFace;')
      .replace('#include <project_vertex>','#include <project_vertex>\nvRock=rock;vStone=(modelMatrix*vec4(transformed,1.)).xyz;vFace=objectNormal;')
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec4 vRock;varying vec3 vStone,vFace;
      uniform sampler2D cragMap,sandMap,leaves;
      uniform float tide;
      ${triplanar}`)
      .replace('#include <color_fragment>',`
        // Rock breaks along planes, so each triangle keeps part of its own.
        vec3 plane=normalize(cross(dFdx(vStone),dFdy(vStone)));
        vec3 round=normalize(vFace);
        plane*=sign(dot(plane,round)+1e-4);
        vec3 rise=normalize(mix(round,plane,.24*(1.-smoothstep(.3,.8,vRock.z))));
        // The scan is seven metres wide. A second copy three times the size
        // breaks up the tiles and splits the great faces.
        vec4 face=stoneFace(cragMap,vStone*.147,rise);
        vec4 rough=stoneFace(cragMap,vStone.zyx*.049+.4,rise.zyx),dirt=stoneFace(sandMap,vStone*.62,rise);
        // Seen along the wall, each edge hides the crack behind it. A flat
        // map would show them all, squeezed into strands.
        float facing=smoothstep(.1,.8,abs(dot(normalize(cameraPosition-vStone),rise)));
        face=mix(vec4(face.xyz*.22,1.+.3*(face.w-1.)),face,facing);
        rough=mix(vec4(rough.xyz*.7,1.+.7*(rough.w-1.)),rough,facing);
        vec3 patchy=texture2D(leaves,vec2(vStone.x+vStone.z*.6,vStone.y*1.7+vStone.z*.31)*.021).rgb-vec3(.431,.378,.2);
        vec3 spots=texture2D(leaves,vec2(vStone.x-vStone.z*.7,vStone.y*1.2+vStone.z*.4)*.13).rgb-vec3(.431,.378,.2);
        float bed=sin(vStone.y*1.9+.11*vStone.x+5.*patchy.g+1.3*sin(vStone.y*.61));
        // Weathered granite: buff where it is dry and sound, grey where the
        // spray keeps it raw, with rust along the joints.
        float grey=smoothstep(-.09,.12,patchy.g+.03*bed+.05*(rough.w-1.));
        vec3 stone=mix(vec3(.262,.213,.152),vec3(.158,.149,.135),grey);
        stone=mix(stone,vec3(.205,.128,.068),.5*smoothstep(.03,.13,spots.r-spots.g*.4+.05*bed)*(1.-vRock.x*.5));
        stone*=(1.+.09*bed)*mix(1.,face.w,.9)*mix(1.,rough.w*rough.w,.62);
        vec3 earth=mix(vec3(.205,.137,.077),vec3(.262,.196,.122),smoothstep(-.06,.09,spots.g+.6*patchy.g))*mix(1.,dirt.w,.6)*mix(1.,rough.w,.5);
        float soil=smoothstep(.28,.72,vRock.z+.8*spots.g+.12*(rough.w-1.));
        vec3 bare=mix(stone,earth,soil);
        // Buckwheat, fescue and ice plant take the ledges and hang from the rim.
        float high=vStone.y-tide;
        float hold=rise.y+.55*spots.g+1.1*patchy.g+.32*smoothstep(1.7,.2,vRock.w+6.*spots.g);
        float green=smoothstep(.5,.72,hold)*smoothstep(3.6,6.,high+9.*patchy.g);
        vec3 bush=texture2D(leaves,vStone.xz*.41+vStone.y*.23).rgb;
        vec3 plants=mix(vec3(.058,.074,.024),vec3(.168,.142,.062),smoothstep(-.07,.1,patchy.g*1.4+spots.r))*(.45+1.5*bush.g);
        vec3 cover=mix(bare,plants,green);
        // Black lichen and weed mark how high the sea reaches.
        float splash=high+2.2*patchy.g+1.2*spots.g+.4*(rough.w-1.);
        cover*=mix(vec3(.44,.43,.40),vec3(1.),smoothstep(1.9,4.4,splash));
        float wet=1.-smoothstep(.5,1.9,splash);
        cover=mix(cover,cover*vec3(.5,.52,.48)+vec3(.001,.003,0.),wet);
        cover=mix(cover,vec3(.022,.026,.010)*face.w,(1.-smoothstep(0.,.7,splash))*.7*smoothstep(-.2,.6,rise.y));
        diffuseColor.rgb=cover*mix(.72,1.,smoothstep(.2,.8,vRock.x));`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(mix(.88,.97,max(soil,green)),.34,wet);')
      .replace('#include <normal_fragment_maps>',`
        vec3 grain=mix(face.xyz*1.1+rough.zyx*.9+dirt.xyz*.35,dirt.xyz*.5+face.xyz*.3+rough.zyx*.4,soil);
        grain=mix(grain,vec3(bush.r-.43,.0,bush.b-.2)*5.,green);
        vec3 chipped=normalize(rise+grain);
        normal=normalize(mat3(viewMatrix)*chipped);
        #ifdef STANDARD
          vec3 acrossX=dFdx(normal),acrossY=dFdy(normal);
          roughnessFactor=min(1.,sqrt(roughnessFactor*roughnessFactor+min(.7,.6*(dot(acrossX,acrossX)+dot(acrossY,acrossY)))));
        #endif`)
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        reflectedLight.directDiffuse*=vRock.y;
        reflectedLight.directSpecular*=vRock.y;
        reflectedLight.indirectDiffuse*=vRock.x;
        reflectedLight.indirectSpecular*=vRock.x*vRock.x;`)
  }
  return material
}

export function cliffs(scene,c,{spacing=.66}={}){
  if(!c.coast)return []
  const list=[],material=granite(c.sea)
  for(const run of columns(c,survey(c),spacing)){
    const {geometry,cols,rows}=cliffSheet(c,run,c.sun)
    const mesh=new T.Mesh(geometry,material)
    mesh.name='cliff'
    mesh.userData.reef=true
    cullGrid(mesh,cols,rows,24)
    scene.add(mesh)
    list.push(mesh)
  }
  return list
}

// The ground behind the skin steps back so that its coarse triangles never
// show through. Used for the picture only: the ball meets the real height.
export function behindCliff(c,x,d,y,edge){
  if(!c.coast||edge>.4||y-c.sea<3)return y
  return y-(2.2+.3*(y-c.sea))*smooth(.4,-2.2,edge)*smooth(3,6,y-c.sea)
}
