import * as T from 'three'
import { mesh } from './common.js'
import { panel, surface, woven } from './needlework.js'
import { iron } from './iron.js'
import { swingPose } from './swing.js'
import { clubs } from '../game/physics.js'

const V=(...a)=>new T.Vector3(...a)
const {sin,cos,PI,abs,max,min}=Math

// Wrapped lenses under the peak. They follow the brow from the bridge of
// the nose to the temples and carry a trace of the sky.
export function sunglasses(head){
  const lens=new T.MeshPhysicalMaterial({color:0x0b0d10,roughness:.06,clearcoat:1,clearcoatRoughness:.03,side:T.DoubleSide})
  const frame=new T.MeshStandardMaterial({color:0x101113,roughness:.34,side:T.DoubleSide})
  const wrap=(a,y,out=0)=>[(.081+out)*sin(a),y,.034+(.0835+out)*cos(a)+.06*(y-.042)]
  for(const side of [-1,1]){
    const outline=(u,v)=>{
      const a=.13+1.06*u,wide=.0205*(1-abs(2*u-.9)**3.2*.58)
      return [a,.0365+.007*u+(v-.5)*2*wide]
    }
    mesh(head,panel(18,8,(u,v)=>{
      const [a,y]=outline(u,v),p=wrap(a,y)
      return [side*p[0],p[1],p[2]]
    }),lens)
    // The rim, the bridge and the arm that runs over the ear.
    const rim=Array.from({length:40},(_,i)=>{
      const t=i/40*2*PI,[a,y]=outline(min(1,max(0,.5+.62*cos(t))),min(1,max(0,.5+.62*sin(t)))),p=wrap(a,y,.0006)
      return V(side*p[0],p[1],p[2])
    })
    mesh(head,new T.TubeGeometry(new T.CatmullRomCurve3(rim,true),64,.0011,6,true),frame)
    const start=wrap(1.17,.047)
    mesh(head,new T.TubeGeometry(new T.CatmullRomCurve3([
      V(side*start[0],start[1],start[2]),V(side*.0775,.047,.034),V(side*.0795,.045,-.002),V(side*.076,.03,-.021)]),20,.0017,6),frame)
  }
  const bridge=[-1,0,1].map(s=>V(s*wrap(.17,0)[0],s?.043:.0455,s?wrap(.17,.043)[2]:.1175))
  mesh(head,new T.TubeGeometry(new T.CatmullRomCurve3(bridge),10,.0017,6),frame)
}

// Knitted sock over a wood, ribbed at the neck.
function cover(parent,x,y,z,size,color,stripe){
  const profile=[[.012,-.19],[.016,-.15],[.019,-.09],[.024,-.05],[.041,-.012],[.05,.022],[.049,.05],[.037,.074],[.016,.086],[0,.088]]
  const curve=new T.CatmullRomCurve3(profile.map(([r,h])=>V(r,h,0)))
  const knit=surface(new T.MeshStandardMaterial({color,roughness:.95}),'club-cover-'+stripe,`
    float row=rest.y*560.,rib=cut.x*88.;
    float close=1.-smoothstep(.0006,.003,length(fwidth(rest)));
    float stitch=abs(fract(rib)-.5)*2.;
    float loop=sin(6.2832*(row*.25+.5*abs(fract(rib)-.5)));
    diffuseColor.rgb*=1.-close*(.2*stitch+.12*loop);
    float band=step(.5,fract(rest.y*22.))*step(rest.y,.01)*step(-.1,rest.y);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.71,.66),band*${stripe.toFixed(1)});
  `)
  const sock=mesh(parent,new T.LatheGeometry(curve.getPoints(36).map(p=>new T.Vector2(max(0,p.x),p.y)),40),knit,x,y,z)
  sock.scale.set(size,size,size*1.18)
  return sock
}

export function golfBag(parent){
  const group=new T.Group()
  parent.add(group)
  const hide=(color,size,id)=>woven(new T.MeshStandardMaterial({color,roughness:.46,side:T.DoubleSide}),id,{scan:'leather',size,depth:.5,nap:0})
  const dark=hide(0x171b23,.16,'bag-dark'),pale=hide(0x474a4e,.14,'bag-pale')
  const piping=new T.MeshStandardMaterial({color:0x7b7d80,roughness:.6})
  const zip=new T.MeshStandardMaterial({color:0xa9adb3,roughness:.3,metalness:.9})
  const tube=(points,radius,material,closed=false)=>mesh(group,new T.TubeGeometry(new T.CatmullRomCurve3(points,closed),closed?64:28,radius,8,closed),material)
  // Slightly oval, and drawn in at the waist where the straps pull.
  const radius=(a,y)=>(.113+.034*y/.95-.006*sin(PI*min(1,y/.9)))*(1+.05*cos(2*a))
  mesh(group,panel(72,30,(u,v)=>{
    const a=2*PI*u,y=.03+.915*v,r=radius(a,y)+.0011*sin(9*a+14*y)*sin(PI*v)
    return [r*sin(a),y,r*cos(a)]
  }),dark)
  const ring=(y,height,out,material)=>mesh(group,panel(72,8,(u,v)=>{
    const a=2*PI*u,t=v*PI,r=radius(a,y)+out*sin(t)**.4
    return [r*sin(a),y-height*.5*cos(t),r*cos(a)]
  }),material)
  ring(.035,.062,.009,pale)
  ring(.212,.036,.006,pale)
  ring(.67,.036,.006,pale)
  ring(.934,.058,.009,pale)
  mesh(group,new T.CylinderGeometry(.11,.11,.012,40),pale,0,.012,0)
  mesh(group,new T.CircleGeometry(.146,40),new T.MeshStandardMaterial({color:0x07080a,roughness:1}),0,.885,0).rotation.x=-PI/2
  // Padded dividers between the fourteen clubs.
  for(const [x,z,length,turn] of [[0,-.045,.27,0],[0,.045,.27,0],[0,0,.27,PI/2]]){
    const bar=mesh(group,new T.CapsuleGeometry(.0085,length,5,10),pale,x,.946,z)
    bar.rotation.set(0,turn,PI/2)
  }
  // A pocket swells out of the body. Its zip runs just inside the edge.
  const pocket=(middle,wide,low,high,deep,material)=>{
    const point=(u,v,lift=0)=>{
      const a=middle+wide*(u-.5)*2,y=low+(high-low)*v
      const edge=(1-abs(2*u-1)**5)*(1-abs(2*v-1)**6)
      const r=radius(a,y)+.002+deep*max(0,edge)**.42*(.82+.18*(1-v))+lift
      return [r*sin(a),y,r*cos(a)]
    }
    mesh(group,panel(36,30,(u,v)=>point(u,v)),material)
    const line=[]
    for(let i=0;i<=20;i++)line.push(V(...point(.085,.1+.8*i/20,.0012)))
    for(let i=1;i<=10;i++)line.push(V(...point(.085+.83*i/10,.9+.03*sin(PI*i/10),.0012)))
    tube(line,.0019,zip)
    tube(Array.from({length:44},(_,i)=>{
      const t=2*PI*i/44
      return V(...point(.5+.487*min(1,max(-1,1.25*cos(t))),.5+.487*min(1,max(-1,1.25*sin(t))),.001))
    }),.0024,piping,true)
    return point
  }
  pocket(0,.72,.06,.5,.062,dark)
  pocket(0,.56,.55,.68,.026,pale)
  pocket(PI/2,.5,.1,.64,.046,pale)
  pocket(-PI/2,.5,.1,.64,.046,pale)
  // Carrying strap, doubled across the back.
  for(const lean of [-1,1])mesh(group,panel(40,4,(u,v)=>{
    const y=.3+.58*u,out=.052*sin(PI*u)**.7
    return [lean*(.028+.05*sin(PI*u))+(v-.5)*.046,y,-(radius(PI,y)+.004+out)]
  }),pale)
  // A towel hangs from the cuff in soft folds.
  mesh(group,panel(26,22,(u,v)=>{
    const y=.93-.36*v,fold=.011*sin(17*u+2*v)*(.3+.7*v)
    const a=-1.02+.52*(u-.5)*(1+.22*v),r=radius(a,.93)+.014+.03*sin(PI*min(1,v*1.4))+.052*v*v+fold
    return [r*sin(a),y-.012*sin(5*u),r*cos(a)]
  }),woven(new T.MeshStandardMaterial({color:0xd8d9d4,roughness:.95,side:T.DoubleSide}),'bag-towel',{scan:'pique',size:.09,depth:.8}))
  // The grips stand on the floor of the bag. Heads clear the cuff.
  const seats=[[2,.055,-.078],[4,-.052,-.082],[5,.004,-.09],[6,.078,-.018],[7,-.078,-.012],[8,.03,.012],[9,-.03,.016],[10,.064,.066],[11,-.066,.066],[12,.012,.092]]
  const place=(holder,x,z,height,turn)=>{
    let top=0
    for(const part of holder.children){
      part.updateMatrix()
      part.geometry.computeBoundingBox()
      top=max(top,part.geometry.boundingBox.clone().applyMatrix4(part.matrix).max.y)
    }
    holder.position.set(x,height-top,z)
    holder.rotation.set(-z*.55,turn,x*.55)
    group.add(holder)
  }
  for(const [index,x,z] of seats){
    const holder=new T.Group(),club=clubs[index]
    iron(holder,index,swingPose(0,club,index===12?'Chip':'Full',1,.021),.021)
    place(holder,x,z,1.11-.008*index+.02*sin(index*5),index*2.1)
  }
  cover(group,.036,1.2,-.012,1.22,0x14171d,1)
  cover(group,-.045,1.145,-.03,1,0x6d1a1c,0)
  return group
}
