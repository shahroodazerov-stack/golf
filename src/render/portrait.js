import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {mesh} from './common.js'
import {panel,surface,thread} from './needlework.js'

const {sin,cos,PI,abs,exp}=Math
const fade=(t,a,b)=>T.MathUtils.smoothstep(t,a,b)
const gauss=t=>exp(-t*t)

// Sculpt in millimetres about the head joint. Keep the two sides of every
// UV cut coincident, including the skin split just under the jaw.
export function sculptFace(geo){
  const {position,uv}=geo.attributes
  for(let i=0;i<position.count;i++){
    const px=position.getX(i),py=position.getY(i),pz=position.getZ(i)
    if(py<1.55)continue
    const x=abs(px)*1000,y=(py-1.671146)*1000,z=(pz-.050523)*1000
    const cheek=fade(z,15,90)*gauss((y+15)/54)
    const jaw=fade(z,-8,60)*gauss((y+43)/32)
    const lip=fade(z,84,104)*gauss((y+30)/17)*gauss(x/31)
    const nose=fade(z,97,117)*gauss(y/14)
    const chin=fade(z,60,93)*gauss((y+65)/20)
    const neck=(1-fade(z,23,78))*gauss((y+70)/48)
    const crown=fade(y,54,99)*(1-fade(z,-25,5))
    const ear=fade(x,64,76)*(1-fade(abs(z+3),14,25))*(1-fade(abs(y-21),31,43))
    const cheekbone=gauss((y-9)/19)*gauss((x-46)/19)
    const hollow=gauss((y+26)/19)*gauss((x-53)/18)
    const widen=.032*cheek+.055*jaw+.118*lip+.125*nose+.042*neck-.043*crown
      +fade(z,42,87)*(.035*cheekbone-.028*hollow)
    const arch=gauss((y-54)/9)*gauss((x-33)/24)*fade(z,70,94)
    const fullness=fade(z,44,90)*(5.1*cheekbone-2.8*hollow+
      2.4*gauss((y+14)/20)*gauss((x-37)/17))
    const lower=fade(z,6,76)*(1-fade(y,-74,3))
    const lengthen=10.8*lower-2.6*lip*fade(x,7,24)+fade(y,98,150)*5
    const earHeight=ear*(.082*(y-24)+1.)
    const lobe=ear*(.155*(z-1)-1.9-2.7*(1-fade(y,0,16)))
    // Narrow the dark line between the resting lips. The UV atlas
    // separates their two edges even at the corners of the mouth.
    const seam=gauss((y-lengthen+37-.0028*x*x)/6.4)*fade(z,100,112)*(1-fade(x,15,25))
    const seal=seam*(-.29+1.21*fade(uv.getX(i)*1024,929,933))
    position.setXYZ(i,px*(1+widen)+Math.sign(px)*ear*.0009,py+.001*(earHeight-lengthen+seal),
      pz+.001*(fullness+1.8*arch-1.2*nose+3.2*chin+9.1*crown+lobe))
  }
}

// The head, neck and arms have separate UV islands. Their normal vectors
// must agree along each cut even though the texture coordinates do not.
export function smoothSkin({attributes:{position,normal}}){
  const seams=new Map(),n=new T.Vector3(),other=new T.Vector3()
  for(let i=0;i<position.count;i++){
    const id=Math.round(position.getX(i)*1e6)+','+
      Math.round(position.getY(i)*1e6)+','+Math.round(position.getZ(i)*1e6)
    const j=seams.get(id)
    if(j===undefined){seams.set(id,i);continue}
    n.fromBufferAttribute(normal,i)
    other.fromBufferAttribute(normal,j)
    if(n.dot(other)<.2)continue
    n.add(other).normalize()
    normal.setXYZ(i,n.x,n.y,n.z)
    normal.setXYZ(j,n.x,n.y,n.z)
  }
}

export function complexion(map){
  const skin=new T.MeshStandardMaterial({map,roughness:.56})
  return surface(skin,'golfer-skin',`
    vec3 p=1000.*(rest-vec3(0.,1.671146,.050523));
    float x=abs(p.x);
    float head=smoothstep(-157.,-123.,p.y);
    float grain=fract(52.9829189*fract(dot(floor(cut*2280.),vec2(.06711,.00584))))-.5;
    diffuseColor.rgb*=mix(vec3(1.07,1.095,1.02),vec3(1.45,1.57,1.27),head);
    float hair=0.;
    float ear=0.;
    if(head>0.){
      // At the UV border beneath the ear the two islands have different
      // baked ambient occlusion. Carry one tone over both sides of the cut.
      float neck=smoothstep(-140.,-94.,p.y)*(1.-smoothstep(-51.,-18.,p.y))*
        (1.-smoothstep(14.,75.,p.z));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.217,.082,.037),neck*.93);
      // Taper the short hair behind the ears, leaving a clean sideburn.
      float temples=smoothstep(7.,26.,p.z);
      float back=smoothstep(21.,65.,-p.z);
      float line=37.-back*94.-temples*9.+46.*smoothstep(27.,47.,p.z);
      float side=smoothstep(55.,70.,x)*(1.-smoothstep(32.,49.,p.z));
      ear=smoothstep(68.,78.,x)*(1.-smoothstep(15.,27.,abs(p.z+4.)));
      hair=max(side,back)*smoothstep(line-9.,line+8.,p.y+grain*7.)*(1.-ear);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.016,.011,.008)*(1.+grain*.9),hair);
      // Subtle stubble, lip colour and brow follow the sculpt, avoiding
      // new seams along the boundaries of the face texture.
      float front=smoothstep(81.,100.,p.z);
      float mouth=p.y+36.-.0035*x*x;
      float lips=(1.-smoothstep(7.,13.,abs(mouth)))*(1.-smoothstep(16.,30.,x))*front;
      float beard=smoothstep(-4.,13.,-p.y-.38*x)*front*(1.-lips);
      float browY=54.+5.*cos((x-35.)*.096);
      float brow=smoothstep(11.,21.,x)*(1.-smoothstep(39.,56.,x))*
        (1.-smoothstep(1.,5.,abs(p.y-browY)+grain*1.8))*smoothstep(75.,88.,p.z);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.18,1.06,.91)+vec3(.024,.006,.002),ear);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.78,.61,.82),lips);
      float groove=abs(x-20.+.33*(p.y+9.));
      float fold=(1.-smoothstep(.3,3.4,groove))*smoothstep(-39.,-24.,p.y)*(1.-smoothstep(-15.,4.,p.y));
      diffuseColor.rgb*=1.-.78*brow-.118*beard-.155*fold*front;
    }
    float wrist=smoothstep(448.,493.,x)*smoothstep(47.,124.,p.z);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.231,.084,.038),wrist);
    diffuseColor.rgb*=1.+grain*(.062+hair*.24);
  `,`
    // A little warm wrap softens the hard terminator on skin. It follows
    // the light direction, so a turned head still has a dark far cheek.
    #if NUM_DIR_LIGHTS > 0
      float incidence=dot(normal,directionalLights[0].direction);
      float wrap=1.-smoothstep(.0,.43,abs(incidence+.06));
      float rim=pow(1.-saturate(dot(normal,geometryViewDir)),3.);
      outgoingLight+=diffuseColor.rgb*vec3(.19,.10,.054)*(wrap+rim*ear)*(1.-hair);
      outgoingLight-=totalSpecular*(.12+.62*hair);
    #endif
  `)
}

// The iris, pupil, limbal ring and corneal reflection all sit behind the
// actual lid openings. The existing socket mesh forms their dark recess.
export function eyes(head){
  const cornea=surface(new T.MeshStandardMaterial({roughness:.28}),'golfer-eye',`
    vec2 uvEye=rest.xy-vec2(.0,.055);
    float r=length(uvEye);
    float lid=1.-smoothstep(.025,.31,rest.y);
    vec3 sclera=vec3(.42,.354,.29)*(.32+.68*lid)*(1.-.72*abs(rest.x));
    vec3 iris=vec3(.064,.029,.009)*(.38+.62*lid);
    iris*=smoothstep(.14,.18,r)*(1.-smoothstep(.29,.39,r));
    diffuseColor.rgb=mix(iris,sclera,smoothstep(.35,.415,r));
  `,`
    float catchLight=1.-smoothstep(.022,.082,length(uvEye-vec2(.122,.109)));
    outgoingLight+=vec3(.48,.56,.61)*catchLight*step(.6,rest.z);
  `)
  return [-1,1].map(sign=>{
    const eye=mesh(head,new T.SphereGeometry(1,28,16),cornea,sign*.0314,.042,.0827)
    eye.scale.set(.0159,.0157,.016)
    return eye
  })
}

// One continuous six-panel crown. The front is taller and stiffer than
// the cloth at the nape. Ease each pair of adjacent panels into a seam.
export function cap(head,caddie){
  const crown=panel(96,20,(u,v)=>{
    const a=(u-.5)*2*PI,t=v*PI*.5
    const edge=.058+.016*cos(a)
    const r=cos(t)**.764
    const seam=gauss(sin(a*3)*10)
    const dent=.001*seam+.0011*sin(6*a+cos(a))*sin(t*3.1)
    const w=(.0845-dent)*r,d=(.1135-dent)*r
    return [u===0||u===1?0:w*sin(a),edge+(.166-edge)*sin(t),.0035+d*cos(a),1-.086*seam]
  })
  const band=panel(96,1,(u,v)=>{
    const a=(u-.5)*2*PI
    const edge=.058+.016*cos(a)
    return [(.0847-.014*v)*sin(a),edge-.0023*v,.0035+(.1136-.017*v)*cos(a),.48]
  })
  const hat=surface(new T.MeshStandardMaterial({
    color:caddie?0xefefe9:0x242522,roughness:.89,vertexColors:true,side:T.DoubleSide
  }),'golfer-cap',`
    float az=(cut.x-.5)*6.2831853;
    float seam=abs(sin(az*3.));
    float topstitch=1.-smoothstep(.006,.037,abs(seam-.126));
    float stitches=step(.39,fract(rest.y*282.));
    diffuseColor.rgb*=1.-.108*topstitch*stitches;
    if(rest.z>.091){
      vec2 mark=(rest.xy-vec2(.0,.111))/vec2(.017,.006);
      if(abs(mark.x)<1.)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.71,.63),embroidery(mark));
    }
    if(rest.z<-.09){
      vec2 lettering=vec2(rest.x*1000.,(rest.y-.049)*1000.);
      float dash=abs(fract(lettering.x/15.+.5)-.5);
      float stitch=step(.2,fract(lettering.x*.55));
      float ink=(1.-smoothstep(1.,1.85,abs(lettering.y)))*step(abs(lettering.x),21.)*step(dash,.38);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36)*(.6+.4*stitch),ink);
    }
  `,'',thread)
  mesh(head,mergeGeometries([crown,band]),hat)
  const dark=new T.MeshStandardMaterial({color:hat.color,roughness:.91})
  const button=mesh(head,new T.SphereGeometry(1,16,8),dark,0,.166,.0035)
  button.scale.set(.008,.004,.008)
  // A curled bill with a separate underside and a rounded, bound edge.
  const visor=panel(44,22,(u,v)=>{
    const x=u*2-1,top=v<.5
    const s=Math.min(1,Math.min(v,1-v)*2.2)
    const front=.198-.033*x*x-.047*x**8,base=.104-.061*x*x
    const y=.074-.011*s+.008*s**4-(.013+.012*s)*x*x+.007*(1-fade(s,0,.56))
    return [x*(.078+.009*sin(1.92*s)),y-(top?0:.0045),base+(front-base)*s,top?1:.43]
  },true)
  const edge=panel(44,2,(u,v)=>{
    const x=u*2-1
    return [x*(.078+.009*sin(1.92)),.071-.025*x*x-.0045*v,
      .198-.033*x*x-.047*x**8+.001*sin(PI*v),.78]
  },true)
  const bill=new T.MeshStandardMaterial({color:hat.color,roughness:.86,vertexColors:true,side:T.DoubleSide})
  mesh(head,mergeGeometries([visor,edge]),bill)
}
