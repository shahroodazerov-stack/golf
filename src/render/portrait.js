import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {mesh} from './common.js'
import {panel,surface,thread,woven,flesh} from './needlework.js'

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

// Single hairs on six centimetres of forearm, drawn a tenth of a millimetre
// wide. They lie towards the hand and sweep to the outer side.
const TILE=512
let hairs
function fleece(){
  if(hairs)return hairs
  const ink=new Float32Array(TILE*TILE)
  let seed=11
  const rng=()=>(seed=(seed*16807)%2147483647)/2147483647
  for(let n=0;n<620;n++){
    const long=42+70*rng(),dark=.45+.55*rng(),curl=(rng()-.5)*.9
    let x=rng()*TILE,y=rng()*TILE,lean=.42+(rng()-.5)*.75
    for(let k=0;k<long;k++){
      const u=k/long,weight=dark*Math.min(1,6*(1-u))*(1-.35*u)
      const fx=x-Math.floor(x),fy=y-Math.floor(y)
      for(const [i,j,w] of [[0,0,(1-fx)*(1-fy)],[1,0,fx*(1-fy)],[0,1,(1-fx)*fy],[1,1,fx*fy]]){
        const at=((Math.floor(y)+j+TILE)%TILE)*TILE+(Math.floor(x)+i+TILE)%TILE
        ink[at]=Math.max(ink[at],weight*w*1.25)
      }
      lean+=curl/long
      x+=Math.sin(lean);y+=Math.cos(lean)
    }
  }
  hairs=new T.DataTexture(Uint8Array.from(ink,v=>255*Math.min(1,v)),TILE,TILE,T.RedFormat)
  hairs.wrapS=hairs.wrapT=T.RepeatWrapping
  hairs.minFilter=T.LinearMipmapLinearFilter
  hairs.magFilter=T.LinearFilter
  hairs.generateMipmaps=true
  hairs.anisotropy=8
  hairs.needsUpdate=true
  return hairs
}

// Where a point lies on the forearm in the bind pose: metres down from the
// elbow, and across from the middle of its hairy back.
const forearm=/* glsl */`
  uniform sampler2D fleece;
  const vec3 ALONG=vec3(.50254,-.48111,.71832),BACK=vec3(.5962,.7946,.1151),AROUND=vec3(-.6261,.3705,.6861);
  // Height of a vein or the edge of a muscle at a distance, and its slope.
  vec2 ridge(float d,float high,float wide){
    float h=high*exp(-d*d/(wide*wide));
    return vec2(h,-2.*d/(wide*wide)*h);
  }
`

// The caddie's fairer skin, as a ratio to the player's.
export const fair=Object.freeze([1.36,1.72,2.15])
export function complexion(map,tone=null){
  const skin=new T.MeshStandardMaterial({map,roughness:.5})
  surface(skin,tone?'caddie-skin':'golfer-skin',`
    vec3 p=1000.*(rest-vec3(0.,1.671146,.050523));
    float x=abs(p.x);
    float head=smoothstep(-157.,-123.,p.y);
    float grain=fract(52.9829189*fract(dot(floor(cut*2280.),vec2(.06711,.00584))))-.5;
    diffuseColor.rgb*=mix(vec3(1.07,1.095,1.02),vec3(1.45,1.57,1.27),head);
    // The photograph has too few pixels for an arm. Take its broad tone
    // only, and build what is seen up close.
    vec3 reach=vec3(abs(rest.x),rest.yz)-vec3(.3725,1.2572,.016);
    float down=dot(reach,ALONG),bare=1.-head;
    vec3 outward=normalize(reach-down*ALONG);
    // Towards the wrist, which has a skin of its own, both take on one tone.
    float ending=smoothstep(.185,.234,down);
    float angle=atan(dot(outward,AROUND),dot(outward,BACK)),across=angle*.036;
    float behindArm=.5+.5*cos(angle);
    if(bare>.01){
      vec3 broad=textureLod(map,cut,5.2).rgb*vec3(1.07,1.095,1.02);
      vec4 blood=bumps(rest*34.),mottle=bumps(rest*150.);
      vec3 arm=mix(vec3(.262,.106,.055),broad,.4);
      // The sun reaches the back of the arm and stops at the sleeve.
      arm*=mix(vec3(1.2,1.24,1.27),vec3(.93,.91,.9),smoothstep(.2,.8,behindArm));
      arm*=mix(vec3(1.08,1.1,1.12),vec3(1.),smoothstep(-.09,.02,down));
      arm*=1.+vec3(.05,.09,.1)*blood.x+.05*mottle.x;
      arm*=1.-.16*smoothstep(.3,.5,bumps(rest*430.).x);
      float grown=smoothstep(-.012,.055,down)*(1.-smoothstep(.18,.23,down))*smoothstep(.34,.72,behindArm);
      float strand=texture2D(fleece,vec2(across,down)/.06).r;
      arm=mix(arm,vec3(.021,.013,.009),.86*strand*grown);
      arm=mix(arm,vec3(.262,.106,.055)*(1.+.05*mottle.x),ending);
      diffuseColor.rgb=mix(diffuseColor.rgb,arm,bare);
    }
    float hair=0.;
    float ear=0.;
    float stubble=0.;
    // How far the parting of the lips and the corners of the eyes lie in.
    float hollow=0.;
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
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.016,.011,.008),hair);
      // Subtle stubble, lip colour and brow follow the sculpt, avoiding
      // new seams along the boundaries of the face texture.
      float front=smoothstep(81.,100.,p.z);
      float mouth=p.y+36.-.0035*x*x;
      float lips=(1.-smoothstep(7.,13.,abs(mouth)))*(1.-smoothstep(16.,30.,x))*front;
      hollow=(1.-smoothstep(.6,3.6,abs(mouth-.4)))*(1.-smoothstep(25.,31.,x))*front;
      hollow=max(hollow,.75*exp(-min(dot(vec2(x-19.8,p.y-47.),vec2(x-19.8,p.y-47.))/9.,dot(vec2(x-43.5,p.y-46.5),vec2(x-43.5,p.y-46.5))/12.))*front);
      float beard=smoothstep(-4.,13.,-p.y-.38*x)*front*(1.-lips);
      stubble=beard+.5*smoothstep(48.,62.,x)*smoothstep(4.,30.,-p.y)*smoothstep(-80.,-60.,p.y)*smoothstep(0.,30.,p.z)*(1.-ear);
      float browY=54.+5.*cos((x-35.)*.096);
      float brow=smoothstep(11.,21.,x)*(1.-smoothstep(39.,56.,x))*
        (1.-smoothstep(1.,5.,abs(p.y-browY)+grain*1.8))*smoothstep(75.,88.,p.z);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.18,1.06,.91)+vec3(.024,.006,.002),ear);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.84,.62,.66),lips);
      float groove=abs(x-20.+.33*(p.y+9.));
      float fold=(1.-smoothstep(.3,3.4,groove))*smoothstep(-39.,-24.,p.y)*(1.-smoothstep(-15.,4.,p.y));
      diffuseColor.rgb*=1.-.78*brow-.118*beard-.155*fold*front;
    }
    // Blood sits closer to the surface on the nose, cheeks and ears.
    float flush=head*(1.-hair)*max(ear*.8,max(
      smoothstep(98.,114.,p.z)*(1.-smoothstep(8.,24.,x))*smoothstep(-20.,-4.,p.y)*(1.-smoothstep(10.,26.,p.y)),
      .6*exp(-pow((x-42.)/17.,2.)-pow((p.y+6.)/17.,2.))*smoothstep(50.,80.,p.z)));
    diffuseColor.rgb*=mix(vec3(1.),vec3(1.1,.9,.88),flush);
    diffuseColor.rgb*=1.+grain*.03*(1.-hair);
    ${tone?`diffuseColor.rgb*=mix(vec3(${tone.map(v=>v.toFixed(3))}),vec3(2.4,1.9,1.4),hair);`:''}
  `,`
    // A little warm wrap softens the hard terminator on skin. It follows
    // the light direction, so a turned head still has a dark far cheek.
    // Only the rim and the lobe of an ear are thin enough to glow.
    float soft=1.-hair,thin=.75*ear*smoothstep(77.,87.,x)*(1.-hair);
    outgoingLight-=totalSpecular*(.2+.5*hair);
  `+flesh+'outgoingLight*=1.-.8*hollow;',forearm+`
    // Pores and fine lines that the photograph shows as darker skin.
    float pore(sampler2D skin,vec2 uv){
      return dot(texture2D(skin,uv).rgb-textureLod(skin,uv,3.6).rgb,vec3(.4,.5,.1));
    }
  `,`
    if(bare>.01){
      // Veins over the back of the forearm, the groove between its two
      // muscles, and the tendons that run on to the hand.
      float s=down/.285,shown=bare*smoothstep(-.02,.06,down)*(1.-smoothstep(.18,.232,down));
      vec2 h=ridge(across-.021+.012*s-.0035*sin(9.*s),.00062,.0023);
      h+=ridge(across+.006+.017*(s-.5)+.003*sin(11.*s+1.),.0005,.002)*smoothstep(.2,.4,s);
      h+=ridge(across-.004-.05*max(0.,s-.45),.00045,.0019)*smoothstep(.42,.6,s);
      float vein=h.x;
      h+=ridge(across-.012+.02*s,-.0017,.0075)*(1.-smoothstep(.45,.85,s));
      h+=ridge(across+.019-.006*s,-.0014,.008)*(1.-smoothstep(.5,.95,s));
      vec3 rim=cross(ALONG,outward)*vec3(rest.x<0.?-1.:1.,1.,1.);
      normal=bend(normal,rim*h.y*shown);
      diffuseColor.rgb*=1.-vec3(.1,.03,.0)*smoothstep(.0002,.0006,vein)*shown;
    }
    float fine=1.-smoothstep(.0005,.0032,grainSize());
    if(fine>0.){
      vec2 ax=dFdx(cut),ay=dFdy(cut);
      vec3 ds=dFdx(-vViewPosition),dt=dFdy(-vViewPosition);
      vec3 rs=cross(dt,normal),rt=cross(normal,ds);
      float det=dot(ds,rs),here=pore(map,cut);
      vec2 rise=vec2(pore(map,cut+ax),pore(map,cut+ay))-here;
      vec3 tilt=sign(det)*(rise.x*rs+rise.y*rt)*.0042*fine*(1.+2.*hair)*head;
      if(abs(det)>1.e-12)normal=normalize(normal-tilt/max(abs(det),2.*length(tilt)));
      vec4 pores=bumps(rest*1150.),lines=bumps(rest*vec3(340.,520.,340.));
      normal=bend(normal,(pores.yzw*.085+lines.yzw*.05)*fine);
      roughnessFactor+=.07*pores.x*fine;
      // Shaved hair shows as dark points a tenth of a millimetre wide. From
      // farther off they run together to a shade.
      if(stubble>.02){
        vec3 field=rest*1500.,spot=floor(field);
        float dots=0.;
        for(int k=0;k<8;k++){
          vec3 cell=spot+vec3(k&1,(k>>1)&1,(k>>2)&1)-step(fract(field),vec3(.5));
          dots=max(dots,1.-smoothstep(.17,.34,length(field-cell-.5-.32*scatter3(cell))));
        }
        float close=1.-smoothstep(.00009,.00036,grainSize());
        diffuseColor.rgb*=1.-min(stubble,1.)*mix(.2,.66*dots,close);
      }
      if(hair>.01){
        // Clipped hair lies down and back in strands a fraction of a
        // millimetre wide, over a scalp that shows between them.
        vec3 along=vec3(rest.x*1500.,rest.y*330.+rest.z*150.,rest.z*1500.-rest.y*500.);
        vec4 strands=bumps(along),locks=bumps(along*vec3(.31,.55,.31)+7.);
        diffuseColor.rgb*=1.+hair*fine*(1.5*strands.x+.9*locks.x);
        diffuseColor.rgb+=vec3(.03,.014,.008)*hair*fine*smoothstep(.05,.4,-strands.x-.4*locks.x);
        normal=bend(normal,vec3(strands.y,.3*strands.z,strands.w)*.24*hair*fine);
      }
    }
    // The forehead, nose and lips carry more oil than the cheeks and arms.
    float brow=head*smoothstep(58.,82.,p.y)*(1.-smoothstep(28.,58.,x));
    float nose=head*smoothstep(96.,112.,p.z)*(1.-smoothstep(9.,22.,x))*smoothstep(-22.,-8.,p.y);
    float lip=head*(1.-smoothstep(7.,13.,abs(p.y+36.-.0035*x*x)))*(1.-smoothstep(16.,30.,x))*smoothstep(81.,100.,p.z);
    roughnessFactor-=.11*max(brow,nose)+.15*lip;
    roughnessFactor=mix(roughnessFactor,.78,hair);
  `)
  const compile=skin.onBeforeCompile
  skin.onBeforeCompile=shader=>{
    compile(shader)
    shader.uniforms.fleece={value:fleece()}
  }
  return skin
}

// The same skin on a leg: paler than an arm behind the knee, redder at the
// front of it, with hair on the shin and the calf.
export function bareLeg(tone=[1,1,1]){
  const skin=surface(new T.MeshStandardMaterial({roughness:.5}),'caddie-leg',`
    vec4 blood=bumps(rest*28.),mottle=bumps(rest*140.);
    float round=cut.x*6.2831853,behind=.5-.5*cos(round);
    vec3 leg=vec3(.255,.107,.057)*mix(vec3(1.05,1.03,1.),vec3(.98,1.02,1.06),behind);
    leg*=1.+vec3(.06,.1,.11)*blood.x+.05*mottle.x-.13*smoothstep(.3,.5,bumps(rest*400.).x);
    float knee=exp(-pow((rest.y-.528)/.03,2.))*smoothstep(.35,.95,cos(round));
    leg*=mix(vec3(1.),vec3(1.06,.86,.82),knee);
    // The hem shades the thigh under it.
    leg*=1.-.5*smoothstep(.55,.59,rest.y);
    float grown=smoothstep(.16,.23,rest.y)*(1.-smoothstep(.42,.5,rest.y))*(.55+.45*cos(round*2.));
    leg=mix(leg,vec3(.024,.014,.009),.62*texture2D(fleece,vec2(cut.x*.3,-rest.y)/.07).r*grown);
    diffuseColor.rgb=leg*vec3(${tone.map(v=>v.toFixed(3))});
  `,`
    float soft=1.,thin=0.;
    outgoingLight-=totalSpecular*.3;
  `+flesh,'uniform sampler2D fleece;\n',`
    float fine=1.-smoothstep(.0005,.0032,grainSize());
    if(fine>0.){
      vec4 pores=bumps(rest*1050.),lines=bumps(rest*vec3(320.,480.,320.));
      normal=bend(normal,(pores.yzw*.085+lines.yzw*.05)*fine);
      roughnessFactor+=.07*pores.x*fine;
    }
    vec4 firm=bumps(rest*vec3(44.,20.,44.));
    normal=bend(normal,firm.yzw*.035);
  `)
  const compile=skin.onBeforeCompile
  skin.onBeforeCompile=shader=>{
    compile(shader)
    shader.uniforms.fleece={value:fleece()}
  }
  return skin
}

// The iris, pupil, limbal ring and corneal reflection all sit behind the
// actual lid openings. The existing socket mesh forms their dark recess.
export function eyes(head){
  const cornea=surface(new T.MeshStandardMaterial({roughness:.06}),'golfer-eye',`
    vec2 uvEye=rest.xy-vec2(.0,.055);
    float r=length(uvEye);
    float lid=1.-smoothstep(.025,.31,rest.y);
    vec3 sclera=vec3(.42,.354,.29)*(.32+.68*lid)*(1.-.72*abs(rest.x));
    vec3 iris=vec3(.064,.029,.009)*(.38+.62*lid);
    iris*=smoothstep(.14,.18,r)*(1.-smoothstep(.29,.39,r));
    diffuseColor.rgb=mix(iris,sclera,smoothstep(.35,.415,r));
  `,`
    // The lids and the peak of the cap leave a narrow view of the sky.
    outgoingLight-=totalSpecular*(1.-.55*lid);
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
  const hat=woven(new T.MeshStandardMaterial({
    color:caddie?0xd9d9d2:0x1a1b19,roughness:.89,vertexColors:true,side:T.DoubleSide
  }),'golfer-cap',{size:.13,depth:.9,nap:.6,functions:thread,shade:`
    float az=(cut.x-.5)*6.2831853;
    // Six panels meet in felled seams. A row of stitches runs along each
    // side, and every panel has one embroidered eyelet near the top.
    vec2 crown=vec2(rest.x,rest.z-.0035);
    float ring=max(length(crown),.006);
    float off=(fract(az/1.04719755+.5)-.5)*1.04719755*ring*1000.;
    float grainy=max(length(dFdx(rest)),length(dFdy(rest)))*1000.;
    float shown=1.-smoothstep(.35,1.1,grainy);
    float up=cut.y*140.;
    float thread=(1.-smoothstep(.2,.45,abs(abs(off)-3.2)))*smoothstep(.12,.3,abs(fract(up*.36)-.5));
    diffuseColor.rgb*=1.-.5*(1.-smoothstep(.12,.5+grainy,abs(off)))*(1.-.55*smoothstep(.3,2.,grainy));
    diffuseColor.rgb*=1.+.55*thread*shown;
    float middle=(fract(az/1.04719755)-.5)*1.04719755*ring*1000.;
    float hole=length(vec2(middle,(cut.y-.64)*118.));
    diffuseColor.rgb*=1.-.8*(1.-smoothstep(1.1,1.5+.5*grainy,hole));
    float rimmed=smoothstep(1.2,1.6,hole)*(1.-smoothstep(3.,3.5,hole));
    diffuseColor.rgb*=1.+.4*rimmed*shown*(.6+.4*sin(24.*atan(middle,(cut.y-.64)*118.)));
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
  `,relief:`
    // The fold of each seam is raised, and drops into a groove at the join.
    vec3 around=vec3(cos(az),0.,-sin(az));
    float fold=off/2.4;
    float slope=-.34*fold*exp(-fold*fold)+.3*sign(off)*exp(-pow(abs(off)/.45,2.))*smoothstep(0.,.1,abs(off));
    float puff=rimmed*sin((hole-2.35)*2.4)*.3;
    normal=bend(normal,faceDirection*around*(slope+puff*sign(middle))*shown*smoothstep(.0,.03,1.-cut.y));
  `})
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
  const bill=woven(new T.MeshStandardMaterial({
    color:hat.color,roughness:.88,vertexColors:true,side:T.DoubleSide
  }),'golfer-bill',{size:.13,depth:.9,nap:.6,shade:`
    // Six rows of stitching follow the edge of the peak.
    float row=min(cut.y,1.-cut.y)*2.2*6.5;
    float seen=1.-smoothstep(.12,.5,fwidth(row));
    diffuseColor.rgb*=1.-.22*seen*(1.-smoothstep(.05,.14,abs(fract(row)-.5)))*step(row,6.5);
  `})
  mesh(head,mergeGeometries([visor,edge]),bill)
}
