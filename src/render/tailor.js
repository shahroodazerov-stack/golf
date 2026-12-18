import {BufferAttribute,MathUtils} from 'three'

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
// Bring the open boundary onto one plane per arm before subdividing.
function sleeveEdges({index,attributes:{position}}){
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
    if(Math.abs(x)<.21||y>1.43||y<1.2)continue
    const d=.819*(y-1.307)-.574*(Math.abs(x)-.321)-.03*(z-.02)
    position.setXYZ(i,x+.574*d*Math.sign(x),y-.819*d,z+.03*d)
  }
}

// Taper each leg around its own axis. Above the inseam the two sides
// share vertices, so narrow the seat around the centre of the pelvis.
export function tailor(geo,part){
  if(part==='polo')sleeveEdges(geo)
  if(part!=='skin')refine(geo)
  const {position}=geo.attributes
  for(let i=0;i<position.count;i++){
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
    }else if(part==='polo'){
      const torso=1-fade(.166,.267,Math.abs(x))
      const waist=1-fade(1.069,1.256,y)
      x*=1-torso*(.023+.076*waist)
      z=.027+(z-.027)*(1-torso*(.115+.038*waist))
      const drape=fade(1.043,1.12,y)*(1-fade(1.21,1.39,y))
      const fold=Math.sin(76*y+23*x+3*Math.sin(13*x))+.57*Math.sin(43*x-37*y)
      z+=Math.sign(z-.027)*.0042*fold*torso*drape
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
}
