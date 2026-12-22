import * as T from 'three'
import { tournamentSeal } from './teeSigns.js'
import { mesh } from './common.js'

const across=24,down=12
const width=.493,height=.327

// Integrate tangents along the weft rather than stretching a plane. Each
// horizontal edge keeps its length as a gust travels away from the luff.
// The phase is absolute, so winding the replay back restores every fold.
export function waveCloth(geometry,time,breeze){
  const data=geometry.attributes.position
  const gust=.7*Math.sin(2.63*time)+.3*Math.sin(4.52*time+.82)
  const slack=.55/(.56+breeze)*(1-.29*gust)
  for(let row=0;row<=down;row++){
    const v=row/down
    let x=0,y=-v*height,z=0
    let index=row*(across+1)
    data.setXYZ(index++,x,y,z)
    for(let col=1;col<=across;col++){
      const u=(col-.5)/across
      const ripple=9.86*u+1.04*v-6.77*time
      const curl=1.73*ripple+.8*Math.sin(11*u-2.6*time)-4.1*v
      const twist=(.26+.23*u)*Math.sin(ripple)+.19*Math.sin(curl)
      const fall=slack*(.61+.71*u-.49*v)+.09*Math.sin(ripple+.51)+.064*Math.sin(curl+1)
      const reach=width/across*Math.cos(fall)
      x+=reach*Math.cos(twist)
      y-=width/across*Math.sin(fall)
      z+=reach*Math.sin(twist)
      data.setXYZ(index++,x,y,z)
    }
  }
  data.needsUpdate=true
  geometry.computeVertexNormals()
}

function fabric(ninth){
  const canvas=document.createElement('canvas')
  canvas.width=384
  canvas.height=256
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#fffffa'
  ctx.fillRect(0,0,384,256)
  ctx.strokeStyle='#dbcdb4'
  ctx.lineWidth=3
  ctx.strokeRect(6,6,372,244)
  if(ninth){
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    tournamentSeal(ctx,192,134,87,88)
    ctx.fillStyle='#2c4486'
    ctx.font='bold 24px Arial'
    ctx.fillText('9',345,224)
  }else{
    ctx.beginPath()
    ctx.arc(196,126,83,0,Math.PI*2)
    ctx.fillStyle='#63afcc'
    ctx.fill()
    ctx.clip()
    ctx.fillStyle='#284734'
    ctx.fillRect(178,109,12,78)
    for(const [x,y,r] of [[165,117,42],[201,106,58],[191,128,25]]){
      ctx.beginPath()
      ctx.ellipse(x,y,r,17,-.095,0,Math.PI*2)
      ctx.fill()
    }
    ctx.fillStyle='#e7d2a0'
    ctx.beginPath()
    ctx.ellipse(209,207,89,36,-.16,0,Math.PI*2)
    ctx.fill()
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.89,emissiveMap:map,emissive:0x454545})
}

export class PinFlag {
  constructor(scene,c,material=fabric(c.number===9)){
    this.root=new T.Group()
    this.root.position.copy(c.pin)
    scene.add(this.root)
    const ninth=c.number===9
    const pole=ninth?2.28:2.31
    const tube=new T.CylinderGeometry(ninth?.00635:.011,ninth?.009:.013,pole,10,10)
    const colors=[],stripe=new T.Color()
    for(let i=0;i<tube.attributes.position.count;i++){
      const y=tube.attributes.position.getY(i)+pole/2
      stripe.set(Math.floor(y/.462)%2 ? 0x177c85 : 0xfaf6e9)
      colors.push(stripe.r,stripe.g,stripe.b)
    }
    tube.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    mesh(this.root,tube,new T.MeshStandardMaterial({vertexColors:true}),0,pole/2,0)
    if(!ninth)mesh(this.root,new T.SphereGeometry(.017,10,6),0xdad9d5,0,2.31,0)
    const cloth=new T.PlaneGeometry(width,height,across,down)
    cloth.attributes.position.setUsage(T.DynamicDrawUsage)
    this.flag=mesh(this.root,cloth,material,0,2.275,0)
    if(c.number===6||c.number===9||c.number===17)for(const part of this.root.children)part.castShadow=false
    if(c.number===9){
      this.flag.scale.setScalar(.913)
      this.flag.material.color.setRGB(.564,.677,.79)
    }
    if(c.number===17)this.flag.material.color.setRGB(.63,.714,.874)
    this.flag.frustumCulled=false
    this.breeze=c.wind.length()*(c.number===17?.22:c.number===9?.063:1)
    this.bearing=c.number===2?-.49:c.number===4?-.68:c.number===6?.33:c.number===9?.411:c.number===10?-.31:Math.atan2(-c.wind.z,c.wind.x)
  }
  // Top corner of the fly relative to the cup, including the current
  // bearing, gust and pole height. The ground shader casts this corner.
  tip(out){
    return out.fromBufferAttribute(this.flag.geometry.attributes.position,across)
      .multiply(this.flag.scale).applyQuaternion(this.flag.quaternion).add(this.flag.position).multiply(this.root.scale)
  }
  // Live play passes the air at the top of the staff, gusts and all.
  update(time,visible,chip=false,wind=null){
    this.root.visible=visible
    if(!visible)return
    // The close view into the first green shows a short staff and the
    // fly blowing across the hole, nearly perpendicular to the lens.
    this.root.scale.y=chip?1.924/2.275:1
    const bearing=wind?Math.atan2(-wind.z,wind.x):chip?.072:this.bearing
    const breeze=wind?wind.length():this.breeze
    this.flag.rotation.y=bearing+.17*Math.sin(time*1.82)+.081*Math.sin(time*4.16)
    waveCloth(this.flag.geometry,time,breeze)
  }
}
