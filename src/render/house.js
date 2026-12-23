import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random } from '../game/course.js'
import { built } from './built.js'
import { mesh } from './common.js'

// Building kit for the homes beside the course. A house is one mesh. Colours
// sit in its vertices and `built.js` lays tiles, shingles and plaster on it.
const clay=0xb36b46,glass=0x222825,stone=0xbeb7a3,gutter=0x9a968a
const plain=()=>new T.MeshStandardMaterial({vertexColors:true})

export function raise(parent,[x,y,z],yaw,build,{scale,tint,rng=random(17)}={}){
  const parts=[]
  let spin=0
  const add=(geo,color,x,y,z)=>{
    const geom=geo.index?geo.toNonIndexed():geo
    if(!geom.attributes.uv)geom.setAttribute('uv',new T.Float32BufferAttribute(2*geom.attributes.position.count,2))
    geom.translate(x,y,z)
    if(spin)geom.rotateY(spin)
    const colors=new Float32Array(3*geom.attributes.position.count)
    const paint=new T.Color(color)
    for(let i=0;i<colors.length;i+=3)paint.toArray(colors,i)
    geom.setAttribute('color',new T.BufferAttribute(colors,3))
    parts.push(geom)
  }
  const block=(color,x,y,z,w,h,d)=>add(new T.BoxGeometry(w,h,d),color,x,y,z)
  // Flat faces from corner points, the first two along the lower edge. Texture
  // coordinates run along that edge and up the slope.
  function faces(color,x,y,z,...polygons){
    const position=[],uv=[],o=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),p=new T.Vector3()
    for(const corners of polygons){
      o.set(...corners[0])
      u.set(...corners[1]).sub(o)
      const wide=u.length()
      u.divideScalar(wide)
      v.set(...corners.at(-1)).sub(o)
      v.addScaledVector(u,-v.dot(u))
      const tall=v.length()
      v.divideScalar(tall)
      for(let i=2;i<corners.length;i++)for(const c of [corners[0],corners[i-1],corners[i]]){
        position.push(...c)
        p.set(...c).sub(o)
        uv.push(p.dot(u)/wide,p.dot(v)/tall)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(position,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.computeVertexNormals()
    add(geo,color,x,y,z)
  }
  function roof(x,y,z,w,d,h,{color=clay,trim=0x402f26,cap=0xc28255}={}){
    const r=w/2,b=d/2,u=Math.max(.12,r-.8*b)
    const a=[-r,0,b],e=[r,0,b],f=[r,0,-b],g=[-r,0,-b]
    const i=[-u,h,0],j=[u,h,0]
    faces(color,x,y,z,[a,e,j,i],[e,f,j],[f,g,i,j],[g,a,i])
    block(trim,x,y-.084,z,w,.178,d)
    block(cap,x,y+h,z,u*2+.19,.16,.17)
    if(color!==clay)return
    // Individual pantile ridges on the sun-facing side of each hip.
    for(let k=-r+.09;k<r;k+=.175){
      const length=Math.min(1,(r-Math.abs(k))/(r-u))
      const ridge=new T.CylinderGeometry(.049,.067,length*Math.hypot(b,h),5)
      ridge.rotateX(-Math.atan2(b,h))
      add(ridge,rng()<.57?0xbf8053:0xa96d52,x+k,y+h*length*.5,z+b*(1-.5*length))
    }
  }
  // A saddle roof along x with walls up to the ridge under an overhang.
  function gable(x,y,z,w,d,h,{color,trim,wall,over=.5}){
    const r=w/2+over*.7,b=d/2,s=h/b,low=-over*s,B=b+over
    const slab=.13
    for(const lift of [0,slab])faces(color,x,y+lift,z,
      lift?[[-r,low,B],[r,low,B],[r,h,0],[-r,h,0]]:[[r,low,B],[-r,low,B],[-r,h,0],[r,h,0]],
      lift?[[r,low,-B],[-r,low,-B],[-r,h,0],[r,h,0]]:[[-r,low,-B],[r,low,-B],[r,h,0],[-r,h,0]])
    faces(wall,x,y,z,[[w/2,0,b],[w/2,0,-b],[w/2,h,0]],[[-w/2,0,-b],[-w/2,0,b],[-w/2,h,0]])
    const length=Math.hypot(B,h-low),pitch=Math.atan2(h-low,B)
    for(const side of [-1,1])for(const end of [-1,1]){
      const barge=new T.BoxGeometry(.07,.24,length)
      barge.rotateX(side*pitch)
      add(barge,trim,x+end*r,y+(h+low)/2+slab*.2,z+side*B/2)
    }
    for(const side of [-1,1]){
      block(trim,x,y+low+.02,z+side*(B-.02),2*r-.08,.2,.05)
      block(gutter,x,y+low+.1,z+side*(B+.06),2*r,.1,.12)
    }
    block(color,x,y+h+slab-.01,z,2*r,.09,.24)
  }
  function pane(x,y,z,w,h,n=2,{wood=0x402f26,bar=0x817a66,rows=4}={}){
    block(wood,x,y,z,w+.13,h+.14,.093)
    block(glass,x,y,z+.067,w,h,.047)
    for(let j=1;j<n;j++)block(bar,x+w*(j/n-.5),y,z+.106,.038,h,.04)
    for(let j=1;j<rows;j++)block(bar,x,y+h*(j/rows-.5),z+.104,w,.034,.04)
    block(stone,x,y-h/2-.1,z,w+.34,.11,.33)
  }
  function hedge(x,y,z,width,detail=3){
    for(let a=-width*.48;a<width*.49;a+=.33*(4-detail)){
      const size=(.32+.49*rng())*(detail<3?1.25:1),shrub=new T.IcosahedronGeometry(size,detail)
      // Clumps of new growth break up the clipped outline.
      const p=shrub.attributes.position,v=new T.Vector3(),turn=size*40+a*9
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i)
        const q=v.clone().multiplyScalar(9)
        v.multiplyScalar(1+.09*Math.sin(q.x+turn)*Math.sin(q.y*1.3-turn)+.07*Math.sin(q.z*2.1+turn+q.x)*Math.sin(q.y*2.7))
        p.setXYZ(i,v.x,v.y,v.z)
      }
      shrub.computeVertexNormals()
      shrub.scale(1,.64+.57*rng(),.82)
      add(shrub,[0x3c4019,0x4a5826,0x303a16,0x4f5222][Math.floor(4*rng())],x+a,y+.15*rng(),z+rng()*.3)
    }
  }
  function shrubs(x,z,width,wall=0xd1ccbd){
    block(wall,x,.02,z,width,1.08,1.18)
    block(stone,x,.59,z,width+.11,.108,1.28)
    hedge(x,.64,z,width)
  }
  // Everything `draw` adds is turned about the middle of the house.
  function facing(yaw,draw){
    spin=yaw
    draw()
    spin=0
  }
  build({block,roof,gable,pane,hedge,shrubs,facing})
  const building=mesh(parent,mergeGeometries(parts),built(plain(),'STUCCO'),x,y,z)
  for(const part of parts)part.dispose()
  if(tint)building.material.color.setRGB(...tint)
  building.rotation.y=yaw
  if(scale)building.scale.set(...scale)
  return building
}

// A home of its own shape for every seed. It looks towards +z; `width` and
// `depth` are those of the main walls and `eave` their height above y=0.
const styles={
  // Plaster under clay tiles, as most of the shore is built.
  mission:{walls:[0xd9d0bd,0xd2c5ac,0xe0dacb],color:clay,trim:0x4a3628,frame:0x3b2c24,bar:0x6f6552,shutter:0x4e4438,hip:true},
  // A low ranch house: pale boards, white joinery and weathered shakes.
  ranch:{walls:[0xcfcabb,0xc3beae,0xd8d6cc],color:0x6d675e,trim:0xd6d3c8,frame:0xd6d3c8,bar:0xc9c6bb,shutter:0x45545c},
  // Dark slate over cream plaster.
  slate:{walls:[0xddd8ca,0xd0cbbd],color:0x4b4f54,trim:0x3a3c3b,frame:0xcfccc0,bar:0xbab7ab,shutter:0x3c4340,hip:true},
}
export function cottage(parent,at,yaw,{width:w,depth:d,eave=2.9,style='ranch',seed=1,garden=true,tint}){
  // Tall houses have a second row of windows.
  const floors=Math.max(1,Math.round(eave/3.2)),storey=eave/floors
  const levels=Array.from({length:floors},(_,l)=>l*storey+storey*.55)
  const rng=random(seed*613+29),s=styles[style],wall=s.walls[Math.floor(rng()*s.walls.length)]
  return raise(parent,at,yaw,({block,roof,gable,pane,hedge,facing})=>{
    const look={color:s.color,trim:s.trim,wall,cap:s.color===clay?0xc28255:s.color}
    const joinery={wood:s.frame,bar:s.bar,rows:3},rise=d*(s.hip?.17:.21),front=d/2
    const cover=(x,y,z,w,d,h)=>s.hip?roof(x,y+.16,z,w+1.1,d+1.1,h,look):gable(x,y,z,w,d,h,look)
    // Walls stand on a stone course that follows the ground down.
    block(wall,0,eave/2-.02,0,w,eave+.02,d)
    block(0x8f8778,0,-.62,0,w+.12,1.4,d+.12)
    cover(0,eave,0,w,d,rise)
    // A wing comes forward at one end and shows its own gable.
    const side=rng()<.5?-1:1,long=w>11,wide=long?w*(.27+.07*rng()):0,reach=1.4+1.3*rng()
    const wing=side*(w/2-wide/2-.35)
    if(long){
      block(wall,wing,eave/2-.02,front+reach/2-.3,wide,eave+.02,reach+.6)
      block(0x8f8778,wing,-.62,front+reach/2-.3,wide+.12,1.4,reach+.72)
      facing(-Math.PI/2,()=>cover(front+reach/2-1.4,eave-.02,-wing,reach+2.8,wide,wide*(s.hip?.19:.23)))
      for(const y of levels)pane(wing,y,front+reach+.03,wide*.52,storey*.48,3,joinery)
      for(const u of [-1,1])for(const y of levels)block(s.shutter,wing+u*(wide*.26+.36),y,front+reach+.05,.42,storey*.48+.1,.06)
    }
    const from=long&&side<0?-w/2+wide+.5:-w/2,to=long&&side>0?w/2-wide-.5:w/2
    const bays=Math.max(2,Math.floor((to-from)/2.55)),bay=(to-from)/bays,entrance=Math.floor(rng()*bays)
    for(let i=0;i<bays;i++){
      const x=from+(i+.5)*bay
      for(const y of levels)if(i!==entrance||y>storey)pane(x,y,front+.03,Math.min(1.55,bay*.62),storey*.47,2,joinery)
      if(i!==entrance)continue
      // Panelled door behind a small porch on two posts.
      block(s.frame,x,1.06,front+.03,1.22,2.3,.1)
      block([0x5b3524,0x2f4540,0x3a2a22][Math.floor(3*rng())],x,1.03,front+.09,1.0,2.12,.07)
      for(const [u,v] of [[-.24,1.5],[.24,1.5],[-.24,.62],[.24,.62]])block(0x2d211b,x+u,v,front+.12,.34,.66,.03)
      block(stone,x,-.12,front+.75,2.1,.22,1.5)
      block(stone,x,-.34,front+1.35,2.3,.24,1.3)
      for(const u of [-.92,.92])block(s.trim,x+u,1.15,front+1.35,.13,2.3,.13)
      block(s.trim,x,2.36,front+.76,2.2,.14,1.42)
      block(s.color,x,2.5,front+.76,2.5,.13,1.62)
    }
    facing(Math.PI,()=>{
      for(let x=-w/2+1.6;x<w/2-1.2;x+=2.9+1.1*rng())for(const y of levels)pane(x,y,front+.03,1.3,storey*.42,2,joinery)
    })
    for(const turn of [1,-1])facing(turn*Math.PI/2,()=>{
      for(let x=-d/2+1.7;x<d/2-1.3;x+=2.7)for(const y of levels)pane(x,y,w/2+.03,1.1,storey*.42,2,joinery)
    })
    for(const x of [-w/2+.09,w/2-.09])block(gutter,x,eave/2-.1,front+.07,.085,eave-.1,.085)
    // The stack rises through the roof on the far side from the wing.
    const cx=-side*w*(.18+.16*rng()),cz=-d*.12,top=eave+rise+.75
    const brick=rng()<.5?0x8b6a55:0x958d7e
    block(brick,cx,(eave+top)/2-.3,cz,1.15,top-eave+.6,.85)
    block(0xa39b8b,cx,top+.06,cz,1.32,.13,1.02)
    for(const u of [-.27,.27])block(0x8a5a42,cx+u,top+.27,cz,.24,.34,.24)
    if(garden)for(let x=from+.9;x<to-.8;x+=1.7+2*rng()){
      if(Math.abs(x-from-(entrance+.5)*bay)>1.9)hedge(x,.05,front+.85,1.4,2)
    }
  },{rng,tint})
}

// Houses that share one draw. `tint` still belongs to each of them.
export function hamlet(scene,c){
  const homes=new T.Group()
  return {
    cottage:(x,d,yaw,{y=c.height(x,-d),...options})=>cottage(homes,[x,y,-d],yaw,{seed:Math.round(Math.abs(x*31+d*7)),...options}),
    finish(){
      homes.updateMatrixWorld(true)
      const parts=homes.children.map(({geometry,material,matrixWorld})=>{
        const {color:paint}=geometry.attributes,{r,g,b}=material.color
        for(let i=0;i<paint.count;i++)paint.setXYZ(i,paint.getX(i)*r,paint.getY(i)*g,paint.getZ(i)*b)
        material.dispose()
        return geometry.applyMatrix4(matrixWorld)
      })
      const all=mesh(scene,mergeGeometries(parts),built(plain(),'STUCCO'))
      for(const part of parts)part.dispose()
      return all
    },
  }
}
