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

// Where one tooth ends and the next begins, from the middle to the corner.
const teeth=[0,.233,.411,.616,.808,1.001]

export class Expression {
  constructor(head,skin){
    this.skin=skin
    this.eyes=eyes(head)
    // The lining bends forward at both sides and ends just behind the
    // cheeks. Without it, a view from the side would look past the teeth
    // and out through the far cheek.
    const inside=panel(40,6,(u,v)=>{
      const t=(u*2-1)*1.4,x=T.MathUtils.clamp(t,-1,1)
      const wall=Math.max(0,(Math.abs(t)-1)/.4)
      const tongue=bell((v-.215)/.125)*(1-x*x)
      const z=.092-.026*x*x-.006*(1-fade(v,.11,.48))
      const shade=1-.45*wall
      return [.036*x-.0012*Math.sign(x)*wall*wall,-.067+.048*v,
        T.MathUtils.lerp(z,.083+.012*fade(v,.05,.6),wall),
        (.32+1.1*tongue)*shade,(.41+.49*tongue)*shade,(.45+.58*tongue)*shade]
    })
    this.lining=mesh(head,inside,new T.MeshStandardMaterial({color:0x321315,roughness:.98,vertexColors:true}))
    // The upper teeth from the middle out: a broad incisor, a small one, a
    // pointed canine and two premolars. The enamel darkens towards the
    // corners, where the lips shield it from direct light. The arch runs
    // back past the corners of the mouth, so that no angle finds its end.
    const arch=panel(180,8,(u,v)=>{
      const x=u*2-1,bow=Math.sin(1.32*x)/Math.sin(1.32),far=Math.abs(x)
      let tooth=0
      while(tooth<4&&far>teeth[tooth+1])tooth++
      const at=(far-teeth[tooth])/(teeth[tooth+1]-teeth[tooth])
      const width=(teeth[tooth+1]-teeth[tooth])*36.5
      const gap=Math.exp(-((Math.min(at,1-at)*width/.42)**2))
      const round=(2*at-1)**4
      const edge=[0,.0007,.0001,.0007,.001][tooth]+(tooth===2?.0009*Math.abs(2*at-1):.0005*round)
      const tone=(1-.5*x*x)*(1-.5*gap)*[1,.98,.93,.92,.88][tooth]
      const warm=[0,.01,.05,.04,.05][tooth]
      const gum=fade(v,.72+.12*round,.84+.04*round)
      return [.0287*bow,-.04+.0125*v+.0022*x*x+edge*(1-v),
        .1042-.0235*bow*bow-.0011*gap-.0006*round-.0012*v*v,
        tone*(1-.16*v)*(1-.25*gum),tone*(1-warm-.2*v)*(1-.72*gum),tone*(1-2*warm-.3*v)*(1-.7*gum)]
    })
    this.teeth=mesh(head,arch,new T.MeshStandardMaterial({
      color:0xddccb6,roughness:.3,vertexColors:true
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
