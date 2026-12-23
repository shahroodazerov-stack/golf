import {BufferAttribute,BufferGeometry,MathUtils} from 'three'

const fade=(a,b,t)=>MathUtils.smoothstep(t,a,b)

// Refine the garment once in its bind pose. A shared edge has just one
// midpoint even when its two ends use different sets of bone indices.
function refine(geo){
  const {position,uv,skinIndex,skinWeight}=geo.attributes
  const vertices=Array.from(position.array),texels=Array.from(uv.array)
  const bones=Array.from(skinIndex.array),weights=Array.from(skinWeight.array)
  const shared=new Map()
  function midpoint(a,b){
    const id=Math.min(a,b)*position.count+Math.max(a,b)
    if(shared.has(id))return shared.get(id)
    const i=vertices.length/3
    for(let k=0;k<3;k++)vertices.push((position.getComponent(a,k)+position.getComponent(b,k))*.5)
    for(let k=0;k<2;k++)texels.push((uv.getComponent(a,k)+uv.getComponent(b,k))*.5)
    const links=new Map()
    for(const v of [a,b])for(let k=0;k<4;k++){
      const bone=skinIndex.getComponent(v,k)
      links.set(bone,(links.get(bone)??0)+skinWeight.getComponent(v,k))
    }
    const top=[...links].sort((a,b)=>b[1]-a[1]).slice(0,4)
    const total=top.reduce((sum,link)=>sum+link[1],0)
    for(let k=0;k<4;k++){
      bones.push(top[k]?.[0]??0)
      weights.push((top[k]?.[1]??0)/total)
    }
    shared.set(id,i)
    return i
  }
  const index=geo.index.array,faces=[]
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2]
    const ab=midpoint(a,b),bc=midpoint(b,c),ca=midpoint(c,a)
    faces.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca)
  }
  geo.setAttribute('position',new BufferAttribute(new Float32Array(vertices),3))
  geo.setAttribute('uv',new BufferAttribute(new Float32Array(texels),2))
  geo.setAttribute('skinIndex',new BufferAttribute(new Uint8Array(bones),4))
  geo.setAttribute('skinWeight',new BufferAttribute(new Float32Array(weights),4))
  geo.setIndex(faces)
}

// The original sleeve cuts across two rings of the source topology.
// Project the cut onto a common cross section of the upper arm. The two
// coincident pairs on the outside of the cuff need room for the turnback.
const shoulderX=.197251,shoulderY=1.457957
const ax=.65765,ay=.753324
function poloEdges({index,attributes:{position}}){
  const open=new Set(),count=position.count
  for(let j=0;j<index.count;j++){
    const a=index.getX(j),b=index.getX(j%3===2?j-2:j+1)
    const id=Math.min(a,b)*count+Math.max(a,b)
    if(open.has(id))open.delete(id)
    else open.add(id)
  }
  const border=new Set()
  for(const id of open){
    border.add(Math.floor(id/count))
    border.add(id%count)
  }
  for(const i of border){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    if(y>1.55){
      // Slip the raw edge under the folded collar and cut the throat lower.
      position.setXYZ(i,.93*x,1.556,.019+.942*(z-.019))
      continue
    }
    if(Math.abs(x)<.21||y>1.43||y<1.2)continue
    const dx=Math.abs(x)-shoulderX,dy=y-shoulderY
    const u=ay*dx+ax*dy,d=ax*dx-ay*dy
    let a=Math.atan2(z-.017,u)
    if(d>.207)a+=a<1?.12:-.16
    const cross=.058*Math.cos(a)-.004
    const length=.211+.002*Math.sin(2*a)
    position.setXYZ(i,Math.sign(x)*(shoulderX+ax*length+ay*cross),
      shoulderY-ay*length+ax*cross,.019+.062*Math.sin(a))
  }
}

// Give both sides of the contact between a sleeve and its bicep the same
// rigid motion at the hem. Blend back to the original elbow weights below.
function fitSleeve({position,skinIndex,skinWeight},i,skin){
  const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
  if(Math.abs(x)<.205||y<1.17||y>1.454)return
  const dx=Math.abs(x)-shoulderX,dy=y-shoulderY
  const u=ay*dx+ax*dy,d=ax*dx-ay*dy,w=z-.016
  const side=x>0?7:13
  if(Math.hypot(u,w)>.092||d<.08||d>.256)return
  const rigid=fade(.095,.15,d)*(1-fade(.214,.255,d))
  for(let j=0;j<4;j++){
    const bone=skinIndex.getComponent(i,j)
    const weight=skinWeight.getComponent(i,j)
    skinWeight.setComponent(i,j,weight*(1-rigid)+(bone===side?rigid:0))
  }
  if(skin){
    // Hide the open upper-arm cut under the sleeve even at full extension.
    const tuck=1-.22*(1-fade(.087,.167,d))-.09*(1-fade(.172,.21,d))
    position.setXYZ(i,Math.sign(x)*(shoulderX+ax*d+ay*u*tuck),
      shoulderY-ay*d+ax*u*tuck,.016+w*tuck)
  }else{
    const gather=fade(.081,.126,d)*(1-fade(.164,.19,d))
    const crush=.019*Math.sin(194*d+21*u+16*w)*gather
    const width=1-.061*fade(.084,.155,d)-.05*gather+crush
    position.setXYZ(i,Math.sign(x)*(shoulderX+ax*d+ay*u*width),
      shoulderY-ay*d+ax*u*width,.016+w*width)
  }
}

// How far the seat and the front of the trousers stand out at the hips, by
// height. Cloth under tension spans the hollows between the two sides.
const hull=[[.8,-.047,.119],[.84,-.056,.12],[.86,-.062,.12],[.88,-.069,.119],[.9,-.078,.119],[.92,-.084,.119],[.94,-.088,.12],[.98,-.092,.127],[1.02,-.085,.134]]
function span(y,back){
  let i=0
  while(i<hull.length-2&&y>hull[i+1][0])i++
  const [a,b]=[hull[i],hull[i+1]],t=MathUtils.clamp((y-a[0])/(b[0]-a[0]),0,1),k=back?1:2
  return a[k]+(b[k]-a[k])*t
}
function bridge({position}){
  for(let i=0;i<position.count;i++){
    const x=Math.abs(position.getX(i)),y=position.getY(i),z=position.getZ(i)
    const near=1-fade(.018,.078,x),back=z<.02
    const amount=near*(back?.86*fade(.8,.87,y)*(1-fade(.99,1.03,y)):.74*fade(.79,.86,y)*(1-fade(.95,1,y)))
    if(amount<=0)continue
    const goal=span(y,back)
    if(back?z>goal:z<goal)position.setZ(i,z+(goal-z)*amount*fade(.02,.06,Math.abs(z-.02)))
  }
}

// A straight leg opens towards the hem, which covers the back of the shoe
// and rests on the laces in front.
const hemline=z=>.052+.32*(z+.075)
function hem(geo){
  const {position}=geo.attributes,index=geo.index.array
  const key=i=>[position.getX(i),position.getY(i),position.getZ(i)].map(v=>Math.round(v*2e4)).join()
  const names=Array.from({length:position.count},(_,i)=>key(i)),sides=new Map()
  for(let i=0;i<index.length;i+=3)for(let k=0;k<3;k++){
    const a=names[index[i+k]],b=names[index[i+(k+1)%3]],id=a<b?a+'|'+b:b+'|'+a
    sides.set(id,(sides.get(id)??0)+1)
  }
  const border=new Set()
  for(const [id,count] of sides)if(count===1)for(const name of id.split('|'))border.add(name)
  for(let i=0;i<position.count;i++){
    let x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    if(y>.34)continue
    const side=Math.sign(x),open=1-fade(.06,.34,y),wide=open**1.35
    x=side*(.2055+.0045*wide+(Math.abs(x)-.2055)*(1+.17*wide))
    z=.018-.013*wide+(z-.018)*(1+.44*wide)
    const line=hemline(z)
    y=border.has(names[i])?line:Math.max(line+.004,y+(line-.068)*(1-fade(.07,.26,y)))
    position.setXYZ(i,x,y,z)
  }
}

// Taper each leg around its own axis. Above the inseam the two sides
// share vertices, so narrow the seat around the centre of the pelvis.
export function tailor(geo,part){
  if(part==='polo')poloEdges(geo)
  if(part!=='skin')refine(geo)
  const {position}=geo.attributes
  for(let i=0;i<position.count;i++){
    if(part==='polo'||part==='skin')fitSleeve(geo.attributes,i,part==='skin')
    let x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    const side=Math.sign(x)
    if(part==='pants'||part==='skin'&&y<.93){
      const axis=side*(.219-.109*y-.022*fade(.45,.83,y))
      const seat=fade(.62,.796,y)
      const width=.79+.084*fade(.5,.8,y)
      x=x*seat*.905+(axis+(x-axis)*width)*(1-seat)
      const cz=.014+.014*fade(.44,.62,y)
      z=cz+(z-cz)*(.718+.158*fade(.63,.99,y))
      if(part==='pants'){
        const calf=.0043*Math.sin(102*y+33*x+25*z)*(1-fade(.12,.244,y))
        const knee=.0036*Math.sin(98*y+27*z-32*x)*(1-fade(.025,.106,Math.abs(y-.515)))
        const seam=.0048*Math.sin(38*x+17*z+12*y)*(1-seat)
        const crease=calf+knee+seam
        const dx=x-axis*(1-seat),dz=z-cz
        const r=Math.max(.03,Math.hypot(dx,dz))
        x+=crease*dx/r
        z+=crease*dz/r
      }
    }else if(part==='skin'&&y>1.47&&y<1.562){
      // Extend the existing front of the neck down behind the shirt's
      // open V. Retain the original atlas and neck-to-chest skin weights.
      const throat=(1-fade(1.522,1.562,y))*fade(.041,.073,z)*(1-fade(.034,.064,Math.abs(x)))
      y-=.052*throat
      z+=.003*throat
    }else if(part==='polo'){
      const torso=1-fade(.166,.267,Math.abs(x))
      const throat=fade(.032,.074,z)*Math.max(0,1-Math.abs(x)/.058)
      y-=.054*fade(1.451,1.556,y)*throat
      z+=.003*fade(1.489,1.523,y)*throat
      const waist=1-fade(1.069,1.256,y)
      x*=1-torso*(.023+.076*waist)
      z=.027+(z-.027)*(1-torso*(.115+.038*waist))
      // The cloth hangs from the clavicle, bridging the hollow between
      // the pecs. Leave some ease around the ribcage above the belt.
      const loose=fade(1.056,1.152,y)*(1-fade(1.237,1.375,y))
      x*=1+(.018*loose-.066*fade(1.078,1.174,y)*(1-fade(1.45,1.561,y)))*torso
      const chest=fade(.041,.107,z)*(1-fade(.14,.205,Math.abs(x)))*
        fade(1.094,1.223,y)*(1-fade(1.463,1.506,y))
      const front=.143-.047*fade(1.353,1.513,y)-.073*(Math.abs(x)/.196)**2.8
      z+=.67*(front-z)*chest
      const drape=fade(1.043,1.12,y)*(1-fade(1.21,1.39,y))
      const fold=Math.sin(76*y+23*x+3*Math.sin(13*x))+.57*Math.sin(43*x-37*y)
      z+=Math.sign(z-.027)*.0032*fold*torso*drape
      // Keep the inside of the shirt above the gap between the thighs
      // when the torso and pelvis rotate in opposite directions.
      if(y<1.036){
        const tuck=1-fade(1.007,1.036,y)
        y=Math.max(y,1.015)
        x*=1-.34*tuck
        z=.024+(z-.024)*(1-.34*tuck)
      }
    }
    position.setXYZ(i,x,y,z)
  }
  if(part==='pants'){
    bridge(geo.attributes)
    hem(geo)
  }
}

// Skinning averages the rotations of the torso and upper arm. At full
// elevation that pulls the shared cloth between the two pivots inward.
// Lift the yoke before skinning so it spans the shoulder as a shirt does.
export function shoulderTargets(geo){
  const {position,normal,skinIndex,skinWeight}=geo.attributes
  geo.morphTargetsRelative=true
  const targets=geo.morphAttributes
  targets.position=[]
  targets.normal=[]
  for(const sign of [1,-1]){
    const shape=new BufferGeometry()
    const lifted=position.clone()
    const upper=sign===1?7:13
    for(let i=0;i<position.count;i++){
      const x=position.getX(i)*sign,y=position.getY(i)
      const side=fade(.094,.16,x)*(1-fade(.22,.305,x))
      const rise=.04*side*fade(1.344,1.53,y)
      if(!rise)continue
      let bend=0
      for(let j=0;j<4;j++)if(skinIndex.getComponent(i,j)===upper)bend+=skinWeight.getComponent(i,j)
      const tilt=.8*bend
      lifted.setXY(i,sign*(x+rise*Math.sin(tilt)),y+rise*Math.cos(tilt))
    }
    shape.setIndex(geo.index)
    shape.setAttribute('position',lifted)
    shape.computeVertexNormals()
    const facing=shape.attributes.normal
    for(let i=0;i<lifted.array.length;i++){
      lifted.array[i]-=position.array[i]
      facing.array[i]-=normal.array[i]
    }
    targets.position.push(lifted)
    targets.normal.push(facing)
  }
}

// A tucked shirt hangs from the shoulder blades to the belt. The figure
// underneath hollows out in between, which would leave the trousers standing
// open behind a player who bends over. Fill that hollow and let the tail
// follow the hips a little further up the back.
export function hangShirt(geo){
  const {position,skinIndex,skinWeight}=geo.attributes
  const belt=a=>Math.sign(a)*Math.abs(a)**.834
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)-.019
    if(y>1.25||Math.abs(x)>.2)continue
    const back=1-fade(-.02,.07,z)
    const length=Math.hypot(x/.158,z/.108),sin=x/.158/length,cos=z/.108/length
    const reach=Math.hypot(.158*belt(sin),.108*belt(cos)),radius=Math.hypot(x,z)
    // Over the hips it bulges out as far as the belt that holds it.
    const flank=fade(.07,.13,Math.abs(x))
    const amount=Math.max(back*(1-fade(1.08,1.235,y)),flank*(1-fade(1.07,1.16,y)))*fade(1.026,1.052,y)
    const swell=1+amount*Math.max(0,reach*(1+.034*flank)/radius-1)
    position.setX(i,x*swell)
    position.setZ(i,.019+z*swell)
    const hips=(1-fade(1.075,1.158+.075*back,y))*back
    let slot=0,own=0
    for(let j=0;j<4;j++){
      if(skinIndex.getComponent(i,j)===0&&skinWeight.getComponent(i,j)>0){slot=j;own=skinWeight.getComponent(i,j);break}
      if(skinWeight.getComponent(i,j)<skinWeight.getComponent(i,slot))slot=j
    }
    if(hips<=own)continue
    let others=0
    for(let j=0;j<4;j++)if(j!==slot)others+=skinWeight.getComponent(i,j)
    for(let j=0;j<4;j++)if(j!==slot)skinWeight.setComponent(i,j,skinWeight.getComponent(i,j)*(1-hips)/others)
    skinIndex.setComponent(i,slot,0)
    skinWeight.setComponent(i,slot,hips)
  }
}
