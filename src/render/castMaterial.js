import * as T from 'three'
import {spectatorsPerRow} from './spectatorMotion.js'
import {castBones} from './castFigure.js'
import {daylight} from './spectatorMaterial.js'
import {packing} from './cast.js'

// The order of `tools/offline/cast.py`.
const pieces=['skin','shirt','trousers','shoe','hair','cap','fixed','glasses','phone','cup','pack','lens','eye','collar']
const names=pieces.map((n,i)=>'#define cast_'+n+' '+i+'.').join('\n')
// Cloth and hair lie in the atlas in one grey, so that each person can have
// a colour of their own.
const grey='.42'

const shape='uniform vec4 castHead;\nuniform vec3 castShoulder;\nuniform vec4 castArm;\nuniform float castCrease;\n'
const rig=/* glsl */`
  ${names}
  uniform highp sampler2D fanPose;
  uniform vec4 castHead; // the band of a cap, then the axes of neck and skull
  attribute vec4 joints; // the first also carries the region, see cast.js
  attribute vec4 grip; // three weights, then the growth of hair
  attribute vec4 trousers;
  attribute vec4 complexion;
  attribute vec4 hat;
  attribute vec4 wardrobe;
  attribute vec4 motion;
  attribute vec4 look;

  mat3x4 bone(float id){
    ivec2 at=ivec2((gl_InstanceID%${spectatorsPerRow})*${3*castBones}+int(id+.5)*3,gl_InstanceID/${spectatorsPerRow});
    return mat3x4(texelFetch(fanPose,at,0),texelFetch(fanPose,at+ivec2(1,0),0),texelFetch(fanPose,at+ivec2(2,0),0));
  }
  #define region floor((joints.x+.5)/${packing}.)
  // The colour and the shadow pass share one silhouette.
  void poseCast(inout vec3 p,inout vec3 n){
    bool capped=hat.a>=0.;
    vec4 id=vec4(joints.x-region*${packing}.,joints.yzw);
    float rest=motion.y>1.?floor(motion.y*10.-9.5):0.;
    if((region==cast_cap && !capped)||(region==cast_glasses && (complexion.a>=0.||rest==4.))||
      (region==cast_phone && (motion.y<=.93||rest>0.&&rest!=3.))||(region==cast_cup && rest!=2.)||
      (region==cast_pack && look.w<2.)||(region==cast_lens && rest!=4.)){
      p=vec3(0.);
      return;
    }
    if(region==cast_hair && capped){
      // A cap presses the hair flat. What hangs below the band stays.
      float under=smoothstep(castHead.x-.012,castHead.x+.02,p.y);
      p.xz=mix(p.xz,vec2(0.,castHead.z)+(p.xz-vec2(0.,castHead.z))*.86,under);
      p.y=mix(p.y,castHead.x+(p.y-castHead.x)*.62,under);
    }
    // Broad and slender builds keep a head of the same shape.
    float rest_=max(0.,1.-grip.x-grip.y-grip.z);
    float head=dot(vec4(grip.xyz,rest_),vec4(lessThan(abs(id-1.),vec4(.5))));
    float aspect=instanceMatrix[1].y/length(instanceMatrix[0].xyz);
    p.xz=mix(p.xz,vec2(0.,castHead.y)+(p.xz-vec2(0.,castHead.y))*aspect,.85*head);
    mat3x4 m=bone(id.x)*grip.x;
    if(grip.y>0.)m+=bone(id.y)*grip.y;
    if(grip.z>0.)m+=bone(id.z)*grip.z;
    if(rest_>.003)m+=bone(id.w)*rest_;
    p=vec4(p,1.)*m;
    n=vec4(n,0.)*m;
  }
`
const colours=/* glsl */`
  #include <color_vertex>
  vCast=vec4(position,region);
  vCastStyle=vec3(wardrobe.w,look.w,motion.x);
  float shoe=look.w-2.*step(2.,look.w);
  mat3 view=mat3(modelViewMatrix)*mat3(instanceMatrix);
  mat3x4 skull=bone(1.);
  vCastFront=vec4(normalize(view*(vec4(0.,0.,1.,0.)*skull)),step(0.,hat.a));
  vCastUp=normalize(view*(vec4(0.,1.,0.,0.)*skull));
  float shade=abs(complexion.a);
  vec3 locks=mix(vec3(.011,.008,.007),vec3(.29,.143,.055),pow(shade,2.8));
  if(shade>.89)locks=mix(vec3(.19),vec3(.58,.556,.48),(shade-.89)*9.);
  if(region==cast_skin)vColor.rgb=vec3(look.z);
  else if(region==cast_shirt||region==cast_collar)vColor.rgb/=${grey};
  else if(region==cast_trousers)vColor.rgb=trousers.rgb/${grey};
  else if(region==cast_hair)vColor.rgb=locks/${grey};
  else if(region==cast_cap)vColor.rgb=hat.rgb/${grey};
  else if(region==cast_shoe)vColor.rgb=(shoe<.5?vec3(.66,.65,.61):shoe<.8?vec3(.035,.034,.036):vec3(.19,.088,.042))/${grey};
  else if(region==cast_cup)vColor.rgb=shoe<.35?vec3(.62,.61,.57):shoe<.7?vec3(.42,.23,.045):vec3(.03,.16,.1);
  else if(region==cast_pack)vColor.rgb=shoe<.35?vec3(.03,.034,.04):shoe<.6?vec3(.035,.06,.12):shoe<.8?vec3(.14,.15,.13):vec3(.17,.06,.035);
  else if(region==cast_glasses||region==cast_phone||region==cast_lens)vColor.rgb=vec3(.02,.023,.028);
  else vColor.rgb=vec3(1.);
  vCastHair=vec4(locks,grip.w);
  float exposure=(.69+.23*(motion.y>1.?.5:motion.y))*abs(hat.a);
  vColor.rgb*=(.68+.19*position.y)*exposure;
  if(region==cast_skin)vCastHair.rgb*=(.68+.19*position.y)*exposure;
`
const details=/* glsl */`
  #include <map_fragment>
  #include <color_fragment>
  vec3 p=vCast.xyz;
  float part=vCast.w,ax=abs(p.x),style=vCastStyle.x;
  float who=fract(vCastStyle.z*37.7+.5);
  bool onSkin=abs(part-cast_skin)<.3,onHair=abs(part-cast_hair)<.3;
  if(part>7.5&&part<12.5)diffuseColor=vec4(vColor.rgb,1.);
  float close=1.-smoothstep(.0004,.0022,length(fwidth(p)));
  castCover=0.;
  if(onHair){
    // The edge of a lock is the ends of its strands.
    vec2 at=vMapUv*2048.;
    float lane=1.-smoothstep(.25,.9,fwidth(at.x));
    float strand=castNoise(vec2(at.x*2.6+1.7*castNoise(at*.21),at.y*.11));
    float fine=castNoise(vec2(at.x*7.1,at.y*.16+9.));
    float edge=min(diffuseColor.a+.06,.56+.44*vCastHair.a);
    diffuseColor.a=edge+(.66*strand+.34*fine-.5)*.85*lane;
    diffuseColor.rgb*=mix(1.,.62+.76*mix(strand,fine,.5),lane);
    if(!gl_FrontFacing)diffuseColor.rgb*=.3;
  }
  if(onSkin){
    float rough=(1.-diffuseColor.a)*1.25,turn=atan(p.x,p.z-castHead.z);
    diffuseColor.a=1.;
    // Blood lies unevenly under the skin, and pores break its surface.
    float blood=castNoise(p.xy*55.+p.z*31.)*.6+castNoise(p.xy*150.+p.z*90.)*.4;
    vec2 spot=vec2(turn*110.,p.y*1050.);
    float pores=castNoise(mat2(.8,.6,-.6,.8)*spot+3.*vec2(castNoise(spot*.31),castNoise(spot*.27+7.)));
    diffuseColor.rgb*=1.+(blood-.5)*vec3(.1,.17,.17);
    diffuseColor.rgb*=1.-.1*close*smoothstep(.55,.95,pores);
    // Short hairs that stand apart where the hair and the beard begin.
    float hairs=castNoise(vec2(turn*230.+2.*castNoise(vec2(turn*24.,p.y*60.)),p.y*150.));
    hairs=mix(.5,hairs*.7+.3*castNoise(vec2(turn*520.,p.y*240.)),close);
    float growth=max(vCastHair.a,who<.52?0.:who<.84?rough*(.3+.7*(who-.52)):rough*.86);
    castCover=.9*mix(growth*growth*(1.6-.6*growth)*.8,smoothstep(.0,.5,growth*1.3-hairs*(.45+.85*(1.-growth)))*smoothstep(.02,.16,growth),close);
    diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.32*growth),vCastHair.rgb*(.55+.9*hairs),castCover);
  }
  if(abs(part-cast_eye)<.3){
    // Drawn from the place on the ball: iris, pupil, white and the shade of
    // the lids. Nobody looks quite straight ahead.
    vec2 q=vMapUv*2.-1.;
    vec2 gaze=(vec2(fract(who*91.3),fract(who*53.9))-.5)*vec2(.2,.06);
    float r=length(q-gaze),ray=atan(q.y-gaze.y,q.x-gaze.x),soft=max(.012,fwidth(r));
    float dark=step(dot(vCastHair.rgb,vec3(1.)),.075),tint=fract(who*17.3);
    vec3 iris=dark>.5||tint<.4?vec3(.052,.023,.011):tint<.72?vec3(.1,.145,.175):vec3(.085,.075,.034);
    float fibre=castNoise(vec2(ray*9.,r*7.))*.6+castNoise(vec2(ray*23.,r*3.))*.4;
    iris*=(.55+.9*fibre)*(1.+.7*smoothstep(.36,.2,r))*(1.-.75*smoothstep(.33,.43,r));
    vec3 white=vec3(.46,.42,.39)*mix(vec3(1.),vec3(1.,.8,.76),smoothstep(.45,.9,abs(q.x)));
    vec3 ball=mix(mix(vec3(.004),iris,smoothstep(.17-soft,.17+soft,r)),white,smoothstep(.43-soft,.43+soft,r));
    float lids=(1.-.78*smoothstep(.06,.36,q.y))*(1.-.4*smoothstep(.2,.42,-q.y))*(1.-.5*smoothstep(.6,.95,abs(q.x)));
    diffuseColor=vec4(vColor.rgb*ball*lids,1.);
  }
  if(abs(part-cast_pack)<.3){
    // Zips, and a pocket in front.
    float y=p.y-castShoulder.y,fine=1.-smoothstep(.003,.012,fwidth(p.y));
    float seam=min(abs(y+.27+.6*p.x*p.x),abs(y+.09-1.4*p.x*p.x));
    diffuseColor.rgb*=1.-.55*fine*(1.-smoothstep(.003,.007,seam))*step(ax,.115);
  }
  if(abs(part-cast_cup)<.3)diffuseColor.rgb*=.8+.2*smoothstep(-.4,.5,vNormal.y);
  if(abs(part-cast_shirt)<.3){
    // Printed and woven patterns, laid over the cloth as it was cut.
    float fine=1.-smoothstep(.004,.03,fwidth(p.y));
    if(style>0. && style<.2)
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5),.62*mix(.42,1.-smoothstep(.17,.25,abs(fract(p.y*(13.+30.*style))-.5)),fine));
    else if(style<0. && style>-.16){
      vec2 check=smoothstep(vec2(.16),vec2(.24),abs(fract(vec2(p.x*17.+p.z*9.,p.y*17.))-.5));
      diffuseColor.rgb*=mix(.86,.62+.24*(check.x+check.y),fine);
    }
    // The straps of a backpack.
    // Down the chest, then under the arm to the foot of the bag.
    float low=p.y-castShoulder.y,strap=abs(ax-.118+.05*smoothstep(-.16,.05,low)-.13*pow(smoothstep(-.13,-.34,low),1.5));
    if(vCastStyle.y>=2. && low>-.34 && ax<castShoulder.x+.012 && (p.z>0.||ax>.13))diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.35*(1.-smoothstep(.02,.034,strap))),vec3(.028,.031,.037),1.-smoothstep(.018,.021,strap));
    // A ticket on a ribbon.
    if(vCastStyle.z>.32 && p.z>.02){
      float hang=(castShoulder.y-.255)-.02*vCastStyle.z,up=(castShoulder.y+.075)-hang;
      float line=ax-.086*clamp((p.y-hang)/up,0.,1.);
      vec3 ribbon=mod(vCastStyle.y,2.)<.4?vec3(.03,.09,.24):mod(vCastStyle.y,2.)<.7?vec3(.5,.5,.48):vec3(.02,.21,.22);
      if(p.y>hang && p.y<castShoulder.y+castHead.w)diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.3*(1.-smoothstep(.006,.014,abs(line)))),ribbon,1.-smoothstep(.0045,.0065,abs(line)));
      vec2 card=abs(vec2(p.x,p.y-hang+.052))-vec2(.034,.05);
      if(max(card.x,card.y)<0.){
        vec3 print=p.y>hang-.03?ribbon:vec3(.56,.55,.52);
        if(abs(p.y-hang+.06)<.008 && ax<.022)print=vec3(.16);
        diffuseColor.rgb=print;
      }
    }
  }
  if(abs(part-cast_cap)<.3){
    // The underside of the peak lies in its own shade.
    if(!gl_FrontFacing && p.y<castHead.x+.036)diffuseColor.rgb*=.5;
    // Six panels sewn together, and rows of stitches along the peak.
    float turn=atan(p.x,p.z-castHead.z),gap=abs(fract(turn/1.0472)-.5),r=length(vec2(p.x,p.z-castHead.z));
    float fine=1.-smoothstep(.0015,.006,fwidth(p.y)+fwidth(r));
    diffuseColor.rgb*=1.-.3*fine*(p.y>castHead.x+.036?smoothstep(.46,.49,gap):r>.112?smoothstep(.36,.46,abs(fract(r*110.)-.5)):0.);
  }
  if(abs(part-cast_glasses)<.3)diffuseColor.rgb+=vec3(.03,.043,.055)*smoothstep(-.3,.6,normalize(vNormal).y);
`

// Metres of cloth above the body, and in y how deep a crease lies, at a point
// of the bind pose. Garments that bring creases of their own need less.
const creases={tee:.7,jacket:.4,shirt:.5,blouse:.5}
const folds=/* glsl */`
  float castHash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
  float castNoise(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(castHash(i),castHash(i+vec2(1.,0.)),f.x),mix(castHash(i+vec2(0.,1.)),castHash(i+1.),f.x),f.y);
  }
  float castFold(vec2 p){
    // A rounded crest. A sharp one looks like folded paper.
    float n=2.*castNoise(p)-1.;
    return exp(-5.*n*n);
  }
  vec2 castCloth(vec3 p,float seed){
    vec3 q=vec3(abs(p.x),p.yz)-castShoulder;
    float along=dot(q,castArm.xyz),y=p.y*1.46/castShoulder.y;
    float around=atan(p.x,p.z),low=1.-smoothstep(1.02,1.24,y),high=smoothstep(1.24,1.44,y);
    float hang=castFold(vec2(around*2.6+seed+.9*castNoise(vec2(y*6.,seed)),y*3.1-abs(p.x)*7.+seed));
    float bunch=castFold(vec2(around*1.7-seed,y*17.+2.4*castNoise(vec2(around*2.3,seed))));
    float pull=castFold(vec2((abs(p.x)-.1)*13.+y*9.+seed,(y-abs(p.x)*.8)*5.));
    float trunk=.0085*hang*(1.-.85*high)+.007*bunch*low+.005*pull*high;
    // Rings that gather in the crook of the elbow and under the shoulder.
    float side=q.y*castArm.x-q.x*castArm.y;
    float crook=exp(-pow((along-castArm.w)/.075,2.))+.7*exp(-pow((along-.07)/.05,2.));
    float ring=castFold(vec2(p.z*11.+side*9.+seed+4.*step(0.,p.x),along*19.+1.7*castNoise(vec2(p.z*19.,seed))));
    float h=mix(trunk,.009*ring*(.4+crook),smoothstep(.0,.06,along)*smoothstep(-.03,.02,q.x));
    return vec2(h,1.-h/.015);
  }
`
const creased=/* glsl */`
  #include <normal_fragment_maps>
  if(vCast.w>7.5&&vCast.w<12.5)normal=nonPerturbedNormal;
  float fine=1.-smoothstep(.0035,.017,fwidth(vCast.y));
  if(fine>0. && (abs(vCast.w-cast_shirt)<.3)){
    // Evaluate the folds one pixel to the side and one below. Screen
    // derivatives of the height would step in blocks of two pixels.
    float seed=17.*vCastStyle.y+5.*vCastStyle.z;
    vec2 cloth=castCloth(vCast.xyz,seed);
    vec3 px=dFdx(vCast.xyz),py=dFdy(vCast.xyz);
    float sideways=castCloth(vCast.xyz+px,seed).x-cloth.x,downward=castCloth(vCast.xyz+py,seed).x-cloth.x;
    sideways=clamp(sideways,-.7*length(px),.7*length(px));
    downward=clamp(downward,-.7*length(py),.7*length(py));
    vec3 qx=dFdx(-vViewPosition),qy=dFdy(-vViewPosition),rx=cross(qy,normal),ry=cross(normal,qx);
    float level=dot(qx,rx);
    vec3 slope=sign(level)*(sideways*rx+downward*ry)*fine*castCrease;
    normal=normalize(abs(level)*normal-slope);
    diffuseColor.rgb*=1.-.3*castCrease*fine*(cloth.y*cloth.y-.25);
  }
`

// A living face is moist: a soft shine that the pores break up, red light
// where the shadow begins, and the sun and the sky mirrored in the eye.
const living=/* glsl */`
  #if NUM_DIR_LIGHTS > 0
  {
    vec3 sun=open*directionalLights[0].color,ray=directionalLights[0].direction;
    float facing=dot(normal,ray),glance=pow(1.-saturate(dot(normal,eyeDir)),4.),shine=saturate(dot(normal,normalize(ray+eyeDir)));
    if(fanSkin){
      float close=1.-smoothstep(.0004,.003,length(fwidth(vCast.xyz)));
      float oil=mix(.8,castNoise(vCast.xy*900.+vCast.z*700.)*1.5,close);
      outgoingLight+=sun*diffuseColor.rgb*vec3(.03,.0065,.002)*smoothstep(-.42,-.02,facing)*smoothstep(.4,.02,facing);
      outgoingLight+=sun*saturate(facing*4.)*(.008*pow(shine,14.)+.009*pow(shine,46.)+.025*glance*shine)*oil*(1.-.85*castCover);
    }
    if(abs(vCast.w-cast_eye)<.3){
      vec3 back_=reflect(-eyeDir,normal),up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
      outgoingLight+=sun*(pow(shine,900.)*1.6)+sun*.012*smoothstep(.05,.7,dot(back_,up))*(1.+6.*glance);
    }
  }
  #endif
`

// What the peak of a cap takes from the face below. Follow the ray towards the
// sun up to the level of the peak and see whether it comes out under it.
const peak=/* glsl */`
  if(vCastFront.w>.5 && vCast.y<castHead.x+.012 && vCast.y>castHead.x-.2 && (fanSkin||fanHair||abs(vCast.w-cast_glasses)<.3)){
    float below=castHead.x+.012-vCast.y;
    vec2 out_=vCast.xz-vec2(0.,castHead.z);
    float open=smoothstep(.0,.075,below)*.62+.38,sunny=1.;
    #if NUM_DIR_LIGHTS > 0
      vec3 ray=directionalLights[0].direction,ahead=normalize(vCastFront.xyz),above=normalize(vCastUp);
      float rise=dot(ray,above);
      if(rise>.02){
        vec2 meet=out_+below/rise*vec2(dot(ray,cross(above,ahead)),dot(ray,ahead));
        sunny=smoothstep(.94,1.08,length(meet/vec2(.088,meet.y>0.?.172:.1)));
      }
    #endif
    outgoingLight-=reflectedLight.directDiffuse*(1.-sunny)+reflectedLight.indirectDiffuse*(1.-open)*smoothstep(-.02,.06,out_.y);
  }
`

export function dressCast(mesh,texture,atlas,person){
  const {material}=mesh,{shoulder,elbow}=person.joints
  const from=new T.Vector3(...shoulder),arm=new T.Vector3(...elbow).sub(from)
  // One program serves everybody. Their proportions are uniforms.
  const uniforms={fanPose:{value:texture},castHead:{value:person.head},castShoulder:{value:from},
    castArm:{value:new T.Vector4(...arm.clone().normalize(),arm.length())},castCrease:{value:creases[person.name]??1}}
  Object.assign(material,{map:atlas.colour,normalMap:atlas.relief,side:T.DoubleSide,alphaTest:.5})
  material.customProgramCacheKey=()=>'cast'
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    const varying='varying vec4 vCast;\nvarying vec3 vCastStyle;\nvarying vec4 vCastFront;\nvarying vec3 vCastUp;\nvarying vec4 vCastHair;\n'
    shader.vertexShader=rig+varying+shader.vertexShader
      .replace('#include <uv_vertex>','#include <uv_vertex>\nif(region==cast_skin)vMapUv+=look.xy;')
      .replace('#include <color_vertex>',colours)
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        vec3 posed=position;
        poseCast(posed,objectNormal);
      `)
      .replace('#include <begin_vertex>','vec3 transformed=posed;')
    shader.fragmentShader=names+'\n'+shape+varying+'float castCover;\n'+folds+shader.fragmentShader
      .replace('#include <map_fragment>','')
      .replace('#include <color_fragment>',details)
      .replace('#include <normal_fragment_maps>',creased)
      .replace('#include <opaque_fragment>',`
        bool fanSkin=abs(vCast.w-cast_skin)<.3,fanHair=abs(vCast.w-cast_hair)<.3;
        ${peak}
        ${daylight}
        ${living}
        #include <opaque_fragment>
      `)
  }
  if(!mesh.castShadow)return
  const depth=mesh.customDepthMaterial=new T.MeshDepthMaterial()
  depth.customProgramCacheKey=()=>'cast-depth'
  depth.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader=rig+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 unusedNormal=normal;
      poseCast(transformed,unusedNormal);
    `)
  }
  mesh.addEventListener('dispose',()=>depth.dispose())
}
