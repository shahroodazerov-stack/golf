import * as T from 'three'
import {surface} from './spectatorGeometry.js'
import {seatDrop,spectatorsPerRow,texelsPerPose} from './spectatorMotion.js'

const parts=Object.entries(surface).map(([name,id])=>'#define fan_'+name+' '+id+'.').join('\n')

const rig=/* glsl */`
  ${parts}
  uniform highp sampler2D fanPose;
  attribute vec4 rig; // two bones, the blend between them and the region
  attribute vec3 detail;
  attribute vec4 trousers;
  attribute vec4 complexion;
  attribute vec4 hat;
  attribute vec4 wardrobe;
  attribute vec4 motion;
  attribute vec4 look;

  #define region rig.w
  mat3x4 bone(float id){
    if(id<0.)return mat3x4(1.);
    ivec2 loc=ivec2((gl_InstanceID%${spectatorsPerRow})*${texelsPerPose}+int(id)*3,gl_InstanceID/${spectatorsPerRow});
    return mat3x4(texelFetch(fanPose,loc,0),texelFetch(fanPose,loc+ivec2(1,0),0),texelFetch(fanPose,loc+ivec2(2,0),0));
  }

  // Use the same silhouette and transforms in both render passes.
  void poseFan(inout vec3 p,inout vec3 n){
    bool cover=hat.a>=0.;
    if((region==fan_cap && hat.a<0.) || (region==fan_hair && cover) ||
      (region==fan_tail && (wardrobe.x<.6 || motion.x>.55)) ||
      (region==fan_skirt && trousers.a<2.) || (region==fan_phone && (motion.y<=.93 || motion.y>1.))){
      p=vec3(0.);
      return;
    }
    // Fit the clothing to the wearer's build.
    p.xz+=wardrobe.x*detail.yz;
    // Shift the pelvis over a planted foot. The unloaded leg can then
    // bend forward and step out, with both soles at ground level.
    bool seated=wardrobe.y>=2.;
    float stance=seated?wardrobe.y-3.:wardrobe.y;
    float load=seated?0.:smoothstep(.14,.94,abs(stance));
    float support=sign(stance);
    if(trousers.a>=2.)load*=.73;
    float pelvis=1.;
    if(region==fan_leg || region==fan_thigh || region==fan_shoe){
      float side=sign(position.x);
      if(trousers.a==0. && region==fan_leg){
        p.xz+=n.xz*(.015+.003*sin(129.*position.y))*(1.-smoothstep(.26,.56,p.y));
      }
      if(seated){
        // Bend the shared knee ring by 45 degrees and carry the thigh
        // horizontally back into the belt. Keep ankles on this tier.
        float ankle=1.-smoothstep(.115,.532,p.y);
        p.x+=side*(.023*motion.x-.026*wardrobe.x+.035*stance*ankle)*(1.-smoothstep(.768,.924,p.y));
        if(p.y<.92){
          pelvis=0.;
          float bend=smoothstep(.452,.672,p.y);
          vec2 tilt=normalize(vec2(1.-bend,bend));
          vec2 center=vec2(mix(p.y,.551,bend),min(.354,.924-p.y));
          p.yz=center+tilt.yx*p.z;
          p.z+=ankle*(.065*side*stance-.061);
          n.yz=mat2(tilt.x,-tilt.y,tilt.y,tilt.x)*n.yz;
        }
      }else{
        float foot=1.-smoothstep(.11,.905,position.y);
        float freeLeg=load*max(0.,-support*side);
        float knee=smoothstep(.114,.49,p.y)*(1.-smoothstep(.56,.913,p.y));
        pelvis=1.-foot;
        p.x+=side*((.038*motion.x-.018*wardrobe.x-.017*load)*foot+.038*freeLeg*knee);
        p.z+=.064*side*motion.x*foot+freeLeg*(.063*foot+.101*knee);
      }
    }
    if(seated && (region==fan_thigh || region==fan_hip) && p.y>.92 && p.y<.93)p.y+=.57*p.z;
    if(region==fan_skirt){
      float hem=load*(1.-smoothstep(.62,.895,position.y));
      p.x-=support*.049*hem;
      p.z+=.066*hem*smoothstep(-.16,.16,-support*p.x);
    }
    if(region==fan_sleeve && wardrobe.z<.14)p-=n*(.008*smoothstep(1.259,1.38,position.y));
    if(region==fan_forearm && wardrobe.z>.84){
      p+=n*(.009*smoothstep(.89,.97,position.y)*(1.-smoothstep(1.22,1.259,position.y)));
    }
    if(rig.x>=0. || rig.z>0.){
      mat3x4 m=bone(rig.z==1.?rig.y:rig.x);
      if(rig.z>0. && rig.z<1.)m=m*(1.-rig.z)+bone(rig.y)*rig.z;
      p=vec4(p,1.)*m;
      n=vec4(n,0.)*m;
    }
    p.x+=.084*support*load*pelvis;
    p.y-=(seated?${seatDrop}:.036*load)*pelvis;
  }
`

const varying=/* glsl */`
  varying vec4 vFanPart;
  varying vec2 vFanTrim; // the pattern of the shirt, then bare skin
`
const fabric=/* glsl */`
  #include <color_vertex>
  vFanPart=vec4(position,region);
  bool bare=(region==fan_sleeve && wardrobe.z<.14) || (region==fan_forearm && wardrobe.z<=.84) ||
    (region==fan_leg && trousers.a>=1.) || (region==fan_thigh && trousers.a>=2.);
  vFanTrim=vec2(wardrobe.w,bare?1.:0.);
  vec3 pigment=complexion.rgb;
  float hairShade=abs(complexion.a);
  vec3 hairColor=mix(vec3(.011,.008,.007),vec3(.29,.143,.055),pow(hairShade,2.8));
  if(hairShade>.89)hairColor=mix(vec3(.19),vec3(.58,.556,.48),(hairShade-.89)*9.);
  if(region==fan_hair || region==fan_tail)vColor.rgb=hairColor;
  // Roots at the edge of the hair let some of the skin through.
  if(region==fan_hair)vColor.rgb=mix(mix(hairColor,pigment,.3),hairColor,smoothstep(1.7,1.775,position.y));
  if(region==fan_cap)vColor.rgb=hat.rgb;
  if(region==fan_phone)vColor.rgb=vec3(.018,.022,.03);
  if(region==fan_hip || region==fan_thigh || region==fan_leg || region==fan_skirt){
    if(trousers.a<3.)vColor.rgb=trousers.rgb;
  }
  if(region==fan_skin || region==fan_face || region==fan_neck || bare)vColor.rgb=pigment;
  if(region==fan_shoe)vColor.rgb=mod(look.w,2.)<.5?vec3(.66,.65,.61):mod(look.w,2.)<.8?vec3(.035,.034,.036):vec3(.19,.088,.042);
  if(region==fan_face){
    float fringe=max(smoothstep(1.735,1.777,position.y),smoothstep(1.61,1.726,position.y)*(1.-smoothstep(.036,.122,position.z)));
    fringe*=1.-smoothstep(.073,.083,abs(position.x));
    vColor.rgb=mix(pigment,hairColor,fringe);
    vColor.rgb*=1.-.47*step(0.,hat.a)*smoothstep(1.624,1.716,position.y);
  }
  float exposure=(.69+.23*(motion.y>1.?.5:motion.y))*abs(hat.a);
  vColor.rgb*=detail.x*(.68+.19*position.y)*exposure;
`

const details=/* glsl */`
  #include <color_fragment>
  // The stripes, checks and belts of the near figures, as far as they
  // survive at this size.
  float part=vFanPart.w,y=vFanPart.y,style=vFanTrim.x;
  if(abs(part-fan_shirt)<.3){
    float fine=1.-smoothstep(.004,.03,fwidth(y));
    if(style>0. && style<.2)
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5),.62*mix(.42,1.-smoothstep(.17,.25,abs(fract(y*(13.+30.*style))-.5)),fine));
    else if(style<0. && style>-.16)diffuseColor.rgb*=.86;
  }else if(abs(part-fan_hip)<.3 && y>1.003)diffuseColor.rgb*=.4;
`

// The last step for every spectator, near or far: light through the edges,
// the grey of the air, and the shine of hair. Needs `fanSkin` and `fanHair`.
export const daylight=/* glsl */`
  // A low sun behind the gallery catches the grazing folds and
  // shoulders even when the front is lit almost wholly by the sky.
  #if NUM_DIR_LIGHTS > 0
    // What trees and buildings leave of the sun, as the lights above found it.
    float open=min(1.,directLight.color.g/max(1e-4,directionalLights[0].color.g));
    vec3 eyeDir=normalize(vViewPosition);
    vec3 sunDir=directionalLights[0].direction;
    float back=smoothstep(.21,.86,-dot(eyeDir,sunDir));
    float rim=pow(max(0.,1.-dot(normal,eyeDir)),2.);
    float grazing=smoothstep(-.48,.4,dot(normal,sunDir));
    outgoingLight+=open*back*(diffuseColor.rgb*(.054+.41*rim)+vec3(.12,.107,.08)*rim*grazing);
  #endif
  float distanceFade=smoothstep(6.,25.,length(vViewPosition));
  float luma=dot(outgoingLight,vec3(.2126,.7152,.0722));
  // Blood keeps skin warm where cloth takes on the grey of the air.
  outgoingLight=mix(outgoingLight,vec3(luma),fanSkin?.04+.12*distanceFade:.11+.24*distanceFade);
  if(fanSkin)outgoingLight*=vec3(1.045,.965,.945);
  #if NUM_DIR_LIGHTS > 0
    if(fanHair){
      // Hair mirrors light in a band across its strands.
      vec3 along=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz+.35*normal);
      vec3 middle=normalize(directionalLights[0].direction+normalize(vViewPosition));
      float across=dot(along,middle),lit=saturate(dot(normal,directionalLights[0].direction)*2.);
      outgoingLight+=open*directionalLights[0].color*lit*pow(max(0.,1.-across*across),40.)*(.0022+.11*diffuseColor.rgb);
    }
  #endif
  outgoingLight/=1.+.39*max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
`

export function dressSpectators(mesh,texture){
  const pose={value:texture}
  mesh.material.onBeforeCompile=shader=>{
    shader.uniforms.fanPose=pose
    shader.vertexShader=rig+varying+shader.vertexShader
      .replace('#include <color_vertex>',fabric)
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        vec3 posed=position;
        poseFan(posed,objectNormal);
      `)
      .replace('#include <begin_vertex>','vec3 transformed=posed;')
    shader.fragmentShader=parts+'\n'+varying+shader.fragmentShader
      .replace('#include <color_fragment>',details)
      .replace('#include <opaque_fragment>',`
        bool fanSkin=vFanTrim.y>.5||abs(vFanPart.w-fan_face)<.3||abs(vFanPart.w-fan_neck)<.3||abs(vFanPart.w-fan_skin)<.3;
        bool fanHair=abs(vFanPart.w-fan_hair)<.3||abs(vFanPart.w-fan_tail)<.3;
        ${daylight}
        #include <opaque_fragment>
      `)
  }
  if(!mesh.castShadow)return
  const depth=mesh.customDepthMaterial=new T.MeshDepthMaterial()
  depth.onBeforeCompile=shader=>{
    shader.uniforms.fanPose=pose
    shader.vertexShader=rig+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 unusedNormal=normal;
      poseFan(transformed,unusedNormal);
    `)
  }
  mesh.addEventListener('dispose',()=>depth.dispose())
}
