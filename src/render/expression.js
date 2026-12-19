import * as T from 'three'
import {mesh} from './common.js'
import {panel} from './needlework.js'
import {eyes,smoothSkin} from './portrait.js'

const fade=(x,a,b)=>T.MathUtils.smoothstep(x,a,b)
const bell=x=>Math.exp(-x*x)
const unit=value=>T.MathUtils.clamp(value??0,0,1)

// Work in the head's rest frame. The lip boundaries are separate contours
// in the face UV island even where their vertices meet in three dimensions.
// Use them as the cut between the upper lip and the movable jaw.
export function facialTargets(geo){
  const {position,uv,normal}=geo.attributes
  const size=position.count*3
  const blink=new Float32Array(size),jaw=new Float32Array(size),smile=new Float32Array(size)
  const gaze=new Float32Array(size)
  for(let i=0;i<position.count;i++){
    const y=(position.getY(i)-1.671146)*1000
    if(y<-124||y>59)continue
    const z=(position.getZ(i)-.050523)*1000
    if(z<12)continue
    const x=Math.abs(position.getX(i))*1000,side=Math.sign(position.getX(i))
    const j=3*i,u=uv.getX(i)*1024
    // The upper lid rolls over the cornea and meets the lower lid just
    // below the pupil. Keep the eye socket and the brow ridge stationary.
    if(y>26&&u>650){
      const lid=fade(x,16,22)*(1-fade(x,43,49))*fade(z,82,93)*
        fade(y,28,37)*(1-fade(y,47,57))
      const fold=40.1+.07*(x-31)+.006*(x-31)**2
      blink[j+1]=.001*lid*(fold-y)
      blink[j+2]=.0022*lid*bell((x-31)/13)
      gaze[j+1]=.001*lid*(.72+1.64*fade(y,39,45))
    }
    const mouth=fade(z,79,101)*(1-fade(x,11,29))*bell((y+37)/19)
    const hinge=fade(z,17,82)*(1-fade(y,-65,-16))*(1-fade(x,41,74))
    const lower=fade(u,929,933)
    const opening=mouth*(3.2-22.5*lower)
    jaw[j+1]=.001*(opening-17.2*hinge*(1-mouth))
    jaw[j+2]=-.001*(8.8*hinge+2.4*mouth*lower)
    // Draw the corners up and back, lift the cheeks and shorten the lower
    // lids a little. This combines with either a blink or a parted jaw.
    const corner=(bell((x-24)/19)+bell((x+24)/19))*bell((y+36)/19)*fade(z,71,105)
    const cheek=bell((x-41)/22)*bell(y/24)*fade(z,63,92)
    smile[j]=.001*side*(4.9*corner*fade(x,0,15)+1.8*cheek)
    smile[j+1]=.001*(7.4*corner+4.7*cheek+mouth*(2.5-4.2*lower))
    smile[j+2]=.001*(-3.1*corner+3.2*cheek)
  }

  geo.morphTargetsRelative=true
  geo.morphAttributes.position=[]
  geo.morphAttributes.normal=[]
  for(const [name,delta] of Object.entries({blink,jawOpen:jaw,smile,gaze})){
    const target=new T.BufferGeometry(),posed=position.clone()
    for(let i=0;i<size;i++)posed.array[i]+=delta[i]
    target.setAttribute('position',posed)
    target.setIndex(geo.index)
    target.computeVertexNormals()
    smoothSkin(target)
    const normals=target.attributes.normal
    for(let i=0;i<size;i++)normals.array[i]-=normal.array[i]
    const attribute=new T.BufferAttribute(delta,3)
    attribute.name=name
    geo.morphAttributes.position.push(attribute)
    geo.morphAttributes.normal.push(normals)
  }
}

export class Expression {
  constructor(head,skin){
    this.skin=skin
    this.eyes=eyes(head)
    const inside=panel(24,5,(u,v)=>{
      const x=u*2-1
      const tongue=bell((v-.215)/.125)*(1-x*x)
      return [.036*x,-.067+.048*v,.098-.014*x*x-.008*(1-fade(v,.11,.48)),.32+1.1*tongue,.41+.49*tongue,.45+.58*tongue]
    })
    mesh(head,inside,new T.MeshStandardMaterial({color:0x321315,roughness:.98,vertexColors:true}))
    // A shallow arch with a scalloped cutting edge. The enamel darkens
    // towards the corners, where the lips shield it from direct light.
    const arch=panel(72,5,(u,v)=>{
      const x=u*2-1
      const gap=.5+.5*Math.cos(x*6*Math.PI)
      const tone=(1-.47*x*x)*(1-.24*gap**7)*(.97-.41*v*v)
      return [.021*x,-.04+.012*v+.0025*x*x+.00062*gap,
        .104-.009*x*x-.00048*gap,tone]
    })
    this.teeth=mesh(head,arch,new T.MeshStandardMaterial({
      color:0xc0b299,roughness:.64,vertexColors:true
    }))
  }
  set(pose){
    const values=this.skin.morphTargetInfluences
    values[0]=unit(pose.blink)
    values[1]=unit(pose.jawOpen)
    values[2]=unit(pose.smile)
    this.teeth.visible=values[1]+.42*values[2]>.02
    // Gaze angles are radians relative to the head. The upper lid tracks
    // the iris, and a complete blink takes precedence over that motion.
    const pitch=T.MathUtils.clamp(pose.gazePitch??0,-.3,.3)
    const yaw=T.MathUtils.clamp(pose.gazeYaw??0,-.4,.4)
    for(const eye of this.eyes)eye.rotation.set(-pitch,yaw,0,'YXZ')
    values[3]=pitch/.3*(1-values[0])
  }
}
