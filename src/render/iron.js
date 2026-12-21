import * as T from 'three'
import {RADIUS} from '../game/physics.js'
import {mesh} from './common.js'
import {panel,surface} from './needlework.js'
import {fitClub,impactGrip,rubberGrip,turnedPart} from './club-fit.js'

const V=(...args)=>new T.Vector3(...args)
const {sin,cos,PI,abs}=Math

// Delivered loft at impact, face height along the blade, sole width,
// toe extension and the depth of the cavity. All lengths in mm. These
// are estimates from the set progression and the visible silhouettes.
const heads=[
  [18,42,21,49,1],[20,43,20,49,.94],[22.5,44,19,48,.89],
  [25,45,18,48,.83],[28,46,17,47,.77],[31,47,16,47,.68],
  [34,48,16,46,.58],[37,50,17,46,.32],[41,52,19,45,.14],
  [48,55,21,45,0],[60,56,23,46,0]
]

function blade(index){
  const [degrees,height,width,toe,cavity]=heads[index-2]
  const loft=degrees*PI/180,cs=cos(loft),sn=sin(loft)
  // A point on the plane obeys x cos(loft) + y sin(loft) = -R.
  // The sole rolls under the leading edge and the toe sweeps upward.
  const faceX=y=>(-RADIUS-sn*y)/cs
  const depth=width*.001
  // Relieve the wider sole on the two approach clubs. Their lower
  // contact leaves less room towards the toe on a cross-slope.
  // The opened 56° lands heel-first, so give the neck more relief.
  const floor=-RADIUS+(index===12?.00086:index===9||index===10?.0032:index===11?.00262:.0016)
  function section(u){
    const f=sin(PI*(u-.5)),z=f*(f<0?.038:toe*.001)
    const arch=(1-abs(f)**3.1)**(1/3.1)
    const span=height*cs*.001*(1+.235*f)
    const middle=floor+.5*span+.0032*f*f
    const relief=index>=11&&f<0?(index===11?.015:.0088)*f*f*arch:0
    const top=middle+.5*arch*span,base=middle-.5*arch*span+relief
    return {arch,z,top,base}
  }
  const columns=48
  const face=panel(columns,6,(u,v)=>{
    const {arch,z,top,base}=section(u)
    const y=T.MathUtils.lerp(base+.00135*arch,top-.00152*arch,v)
    return [faceX(y),y,z]
  },true)
  const {position,uv}=face.attributes
  for(let i=0;i<position.count;i++){
    const y=position.getY(i)
    uv.setXY(i,position.getZ(i),(y+RADIUS*sn)/cs)
  }

  // The outside is one closed strip from the topline around the
  // recessed back, through the lower muscle and back to the face.
  const profiles=Array.from({length:columns+1},(_,i)=>{
    const {arch,z,top,base}=section(i/columns)
    const recess=cavity*(1-T.MathUtils.smoothstep(abs(z-.004),.026,.04))
    const lip=.0015*arch,wall=.0056
    const y=t=>T.MathUtils.lerp(top,base,t)
    const point=(y,d)=>{
      // A trailing grind on the wedges leaves room to add
      // loft from grass without changing the face or the shaft.
      const edge=index===12?.256:index===9||index===11?.249:0
      const grind=edge*d*arch*(1-T.MathUtils.smoothstep(y-base,.001,.017))
      return [faceX(y)-d*arch,y+grind,z]
    }
    return [
      point(top-.00152*arch,0),point(top-.0004*arch,.00048),
      point(top,.00126),point(top,.00365),point(top-.00028*arch,.00454),
      point(top-lip,.00522),point(y(.14),wall+.0011),
      point(y(.195),wall+.0018),point(y(.225),wall+.00165-.0022*recess),
      point(y(.27),wall+.0017-.0032*recess),point(y(.44),wall+.0031-.0046*recess),
      point(y(.56),wall+.0046-.0059*recess),point(y(.605),wall+.0052-.0058*recess),
      point(y(.65),wall+.0057-.0036*recess),point(y(.69),depth*.75),
      point(y(.74),depth*.89),point(y(.82),depth*.986),point(y(.891),depth),
      point(base+.0019*arch,depth*.978),point(base+.00072*arch,depth*.917),
      point(base+.00019*arch,depth*.787),point(base,depth*.52),
      point(base+.00015*arch,depth*.24),point(base+(index===9?.00039:.00055)*arch,.0013),
      point(base+(index===12?.000073:.00092)*arch,index===12?.000131:.00036),point(base+.00135*arch,0)
    ]
  })
  const body=panel(columns,profiles[0].length-1,(u,v)=>{
    const row=profiles[Math.round(u*columns)]
    return row[Math.round(v*(row.length-1))]
  },true)
  const marks=body.attributes.uv
  for(let i=0;i<marks.count;i++){
    const z=body.attributes.position.getZ(i)
    marks.setXY(i,.5-(z-.017)/.024,(marks.getY(i)*25-19)*.25)
  }
  const y=floor+.014
  const heel=V(faceX(y)-.005,y+.011,-.043)
  const joint=V(faceX(y)-.006,y,-.03)
  return {face,body,heel,joint}
}

// The long irons step down from the grip in small increments. Leave a
// polished band at the end of the black ferrule before the flared hosel.
function shaft(holder,grip,heel,joint){
  const axis=heel.clone().sub(grip).normalize()
  const start=grip.clone().addScaledVector(axis,.136)
  const profile=[[0,.007]]
  for(let i=1;i<=9;i++){
    const v=.079*i,r=.007-.0003*i
    profile.push([v,r+.00027],[v+.003,r])
  }
  profile.push([.861,.00428],[.863,.00546],[.879,.00628],[.892,.00639],
    [.894,.00677],[.956,.00691],[.969,.00693])
  const metal=steel('shaft')
  mesh(holder,turnedPart(start,heel,profile),metal)

  // Ease the hosel round the heel. The shaft line meets the neck
  // above the blade, keeping the ferrule out of the striking face.
  const path=new T.CatmullRomCurve3([
    start.clone().lerp(heel,.966),heel.clone().addScaledVector(axis,-.009),
    heel,heel.clone().lerp(joint,.6).add(V(-.001,-.0015,0)),joint
  ])
  const count=18,points=path.getPoints(count)
  const {normals,binormals}=path.computeFrenetFrames(count,false)
  const neck=panel(28,count,(u,v)=>{
    const i=Math.round(v*count),a=u*2*PI
    const rad=.00692+.00175*T.MathUtils.smoothstep(v,.34,.83)
    const r=rad*(1-T.MathUtils.smoothstep(v,.85,1))
    const p=points[i].clone().addScaledVector(normals[i],r*cos(a))
      .addScaledVector(binormals[i],r*sin(a))
    return p.toArray()
  })
  const uv=neck.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setY(i,.966+.034*uv.getY(i))
  mesh(holder,neck,metal)
}

function engraving(index){
  if(typeof document==='undefined')return null
  const canvas=document.createElement('canvas')
  canvas.width=256
  canvas.height=144
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,256,144)
  ctx.fillStyle='#111'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='italic bold 86px Arial,sans-serif'
  ctx.translate(256,144)
  ctx.rotate(PI)
  ctx.fillText(index>=9?['P','50°','56°','60°'][index-9]:String(index+1),128,75)
  const map=new T.CanvasTexture(canvas)
  map.anisotropy=4
  return map
}

function steel(kind,index){
  const face=kind==='face',shaft=kind==='shaft'
  const material=new T.MeshStandardMaterial({
    color:0xb3bbc1,roughness:face?.35:shaft?.19:.245,metalness:.74,
    map:kind==='back'?engraving(index):null
  })
  material.userData.polished=true
  return surface(material,index===12&&face?'lob-face':'iron-'+kind,face?`
    float row=cut.y/.00335;
    float cutWidth=min(.4,.5*fwidth(row));
    float score=1.-smoothstep(.055-cutWidth,.094+cutWidth,abs(fract(row)-.5));
    float groove=score*(1.-smoothstep(.42,1.,fwidth(row)));
    float ends=smoothstep(-.025,-.023,cut.x)*(1.-smoothstep(.032,.034,cut.x));
    float dark=(.18+.67*groove)*ends;
  `:shaft?`
    float seam=1.-smoothstep(.001,.0022,abs(cut.y-.882));
    float sleeve=smoothstep(.86,.864,cut.y)*(1.-smoothstep(.89,.894,cut.y));
    float dark=.945*sleeve*(1.-seam);
  `:`
    float row=4.*cut.y+19.;
    float centre=1.-smoothstep(1.1,1.61,abs(cut.x-.98));
    float cavity=smoothstep(7.,9.,row)*(1.-smoothstep(11.6,13.,row));
    float dark=.55*centre*cavity;
    #ifdef USE_MAP
      dark=max(dark,.94*(1.-sampledDiffuseColor.r));
    #endif
  `,`
    vec3 ray=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
    float sky=smoothstep(-.17,.20,ray.y);
    float horizon=1.-smoothstep(.01,.14,abs(ray.y));
    vec3 field=mix(vec3(.054,.063,.042),vec3(.29,.36,.42),sky)+.19*horizon;
    float peak=max(totalSpecular.r,max(totalSpecular.g,totalSpecular.b));
    vec3 glint=totalSpecular/(1.+1.2*peak);
    outgoingLight=(outgoingLight-totalSpecular+field)*(1.-dark)+glint*(1.-.67*dark);
    ${shaft?`
      // Average the narrow cylindrical glint as the shaft reaches a
      // pixel in width. Keep the wider ferrule and close views bright.
      float narrow=smoothstep(.031,.131,fwidth(cut.x));
      outgoingLight*=1.-.71*narrow;
    `:''}
  `)
}

export function iron(holder,index,pose,height){
  const grip=impactGrip(pose,height)
  const {body,face,heel,joint}=blade(index)
  rubberGrip(holder,grip,heel)
  shaft(holder,grip,heel,joint)
  mesh(holder,body,steel('back',index))
  mesh(holder,face,steel('face',index))
  const fit=fitClub(holder,pose,grip,heel)
  const bounds=new T.Box3().setFromBufferAttribute(body.attributes.position)
  fit.blade=bounds.getCenter(V()).sub(grip).applyQuaternion(fit.alignment.clone().invert()).normalize()
  return fit
}
