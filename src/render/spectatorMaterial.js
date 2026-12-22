import * as T from 'three'
import {surface} from './spectatorGeometry.js'
import {seatDrop,spectatorsPerRow,texelsPerPose} from './spectatorMotion.js'

const parts=Object.entries(surface).map(([name,id])=>'#define fan_'+name+' '+id+'.').join('\n')

const rig=/* glsl */`
  ${parts}
  uniform highp sampler2D fanPose;
  #ifdef FAN_PORTRAIT
    uniform float fanTime;
  #endif
  attribute float region;
  attribute vec3 rig;
  attribute vec3 detail;
  attribute vec4 trousers;
  attribute vec4 complexion;
  attribute vec4 hat;
  attribute vec4 wardrobe;
  attribute vec4 motion;

  mat3x4 bone(float id){
    if(id<0.)return mat3x4(1.);
    ivec2 loc=ivec2((gl_InstanceID%${spectatorsPerRow})*${texelsPerPose}+int(id)*3,gl_InstanceID/${spectatorsPerRow});
    return mat3x4(texelFetch(fanPose,loc,0),texelFetch(fanPose,loc+ivec2(1,0),0),texelFetch(fanPose,loc+ivec2(2,0),0));
  }

  // Use the same silhouette and transforms in both render passes.
  void poseFan(inout vec3 p,inout vec3 n){
    bool cover=hat.a>=0.;
    #ifdef FAN_PORTRAIT
      // Lower the crown to a visor band, retaining the full brim.
      if(cover && motion.w<.215){
        cover=false;
        if(region==fan_cap && p.y>1.75){
          p.y=1.75+.33*(p.y-1.75);
          p.xz+=.004*n.xz;
        }
      }
    #endif
    if((region==fan_cap && hat.a<0.) || (region==fan_hair && cover) ||
      (region==fan_tail && (wardrobe.x<.6 || motion.x>.55)) ||
      (region==fan_skirt && trousers.a<2.) || (region==fan_phone && motion.y<=.93)){
      p=vec3(0.);
      return;
    }
    #ifdef FAN_PORTRAIT
      bool locks=wardrobe.x>.61 && motion.x<-.16;
      if((region==fan_locks && !locks) || (region==fan_tail && locks) ||
         (region==fan_glasses && complexion.a>=0.) ||
         (region==fan_band && (wardrobe.z>.84 || motion.x<.1))){
        p=vec3(0.);
        return;
      }
      // Preserve UVs and the fit between cheeks, eyes, lips and eyewear
      // while changing the width, nose bridge, jaw and eye separation.
      if(region==fan_face || region==fan_eye || region==fan_mouth || region==fan_glasses){
        float jaw=1.-smoothstep(1.606,1.717,p.y);
        float nose=smoothstep(.142,.173,p.z)*(1.-smoothstep(.012,.039,abs(p.y-1.674)));
        float eyes=1.-smoothstep(.01,.037,abs(p.y-1.712));
        float front=smoothstep(.072,.141,p.z);
        float cycle=abs(fract(fanTime*(.174+.117*motion.w)+motion.x)-.5);
        if(region!=fan_glasses){
          float blink=1.-smoothstep(.002,.023,cycle);
          float closed=.18+.82*blink;
          p.y+=closed*eyes*front*(1.-smoothstep(.01,.027,abs(abs(p.x)-.0334)))*(1.713-p.y);
        }
        p.x*=1.+(.22*(motion.w-.5)-.115*wardrobe.x)*jaw+.071*motion.x*eyes*front;
        p.y+=(.013*motion.x+.004*wardrobe.x)*jaw;
        p.z+=(.025*(motion.z-.5)-.004*wardrobe.x)*nose-.007*wardrobe.x*jaw*front;
        p.y+=.0024*max(0.,1.-abs(abs(p.x)-.021)*68.)*(1.-smoothstep(.004,.014,abs(p.y-1.64)))*front;
      }else if(region==fan_hair || region==fan_locks){
        float wave=sin(105.*p.x+41.*p.y+67.*p.z+6.*motion.x);
        p+=n*(.003+(.003+.003*motion.w)*wave);
        float fringe=smoothstep(.092,.147,p.z)*(1.-smoothstep(1.748,1.805,p.y));
        p.y+=fringe*(.014*motion.x+.014*sin(25.*p.x+4.*motion.w));
        p.x+=.015*motion.x*smoothstep(1.765,1.84,p.y);
        if(region==fan_locks)p.x+=.013*sin(2.51*fanTime+motion.x)*(1.-smoothstep(1.42,1.61,p.y));
        p.y+=(.009+.009*motion.x)*smoothstep(1.716,1.82,p.y);
        if(region==fan_hair && wardrobe.x<=.61){
          // Clipped at the sides, where the tone of the scalp takes over, and
          // longer on top: swept up in front, parted to one side or cropped.
          float clipped=1.-smoothstep(1.7,1.768,position.y);
          p.x*=1.-.17*clipped;
          p.z=mix(p.z,.05+(p.z-.05)*.86,clipped);
          float top=smoothstep(1.79,1.835,position.y),ahead=smoothstep(.03,.13,p.z);
          p.y+=top*(ahead*.017*step(.55,motion.w)-.012*step(motion.w,.25))+
            top*.011*p.x/.06*step(.25,motion.w)*sign(motion.x);
          p.y+=.014*smoothstep(.09,.14,p.z)*(1.-top)*(1.-clipped);
        }
      }
    #endif
    // On the close face these channels store UVs, elsewhere they are
    // offsets that fit clothing to the wearer's build.
    if(region!=fan_face)p.xz+=wardrobe.x*detail.yz;
    #ifdef FAN_PORTRAIT
      if(rig.x==1. || region==fan_neck){
        // Body width varies independently of height. Keep the head and
        // neck in proportion on both slender and broad builds.
        float head=region==fan_neck?smoothstep(1.48,1.62,p.y):1.;
        float aspect=instanceMatrix[1].y/length(instanceMatrix[0].xyz);
        p.xz*=mix(1.,aspect,.72*head);
        p.y-=.013*head;
      }
    #endif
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
  varying vec3 vFanTrim;
  varying vec2 vFanBare;
  #ifdef FAN_PORTRAIT
    varying vec4 vPortrait;
    uniform sampler2D portraitMap;
  #endif
`
const fabric=/* glsl */`
  #include <color_vertex>
  vFanPart=vec4(position,region);
  vFanTrim=vec3(abs(wardrobe.w),1.-step(0.,complexion.a),step(0.,hat.a));
  // Bare arms and legs have no folds. The second value varies the folds.
  vFanBare=vec2((region==fan_sleeve && wardrobe.z<.14) || (region==fan_forearm && wardrobe.z<=.84) ||
    (region==fan_leg && trousers.a>=1.) || (region==fan_thigh && trousers.a>=2.)?1.:0.,9.*motion.x+5.*motion.w);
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
    if((region==fan_leg && trousers.a>=1.) || (region==fan_thigh && trousers.a>=2.))vColor.rgb=pigment;
  }
  if(region==fan_skin || region==fan_face || region==fan_neck ||
    (region==fan_sleeve && wardrobe.z<.14) || (region==fan_forearm && wardrobe.z<=.84))vColor.rgb=pigment;
  if(region==fan_collar)vColor.rgb*=.8;
  if(region==fan_shoe)vColor.rgb=mix(vec3(.027,.027,.032),vec3(.82,.82,.76),step(0.,wardrobe.w));
  if(region==fan_face){
    float fringe=max(smoothstep(1.735,1.777,position.y),smoothstep(1.61,1.726,position.y)*(1.-smoothstep(.036,.122,position.z)));
    fringe*=1.-smoothstep(.073,.083,abs(position.x));
    vColor.rgb=mix(pigment,hairColor,fringe);
    vColor.rgb*=1.-.47*vFanTrim.z*smoothstep(1.624,1.716,position.y);
  }
  #ifdef FAN_PORTRAIT
    vPortrait=vec4(detail.yz,motion.x,wardrobe.x);
    if(region==fan_hair)vPortrait.x=detail.x;
    if(region==fan_sleeve || region==fan_forearm)vPortrait.z=wardrobe.z;
    if(region==fan_locks)vColor.rgb=hairColor;
    if(region==fan_band)vColor.rgb=vec3(.021,.026,.034);
    if(region==fan_eye)vColor.rgb=vec3(.52,.468,.413)*(1.-.49*vFanTrim.z);
    if(region==fan_glasses)vColor.rgb=vec3(.022,.034,.053);
    if(region==fan_mouth)vColor.rgb=vec3(.043,.019,.015);
  #endif
  float sunlit=smoothstep(25.,92.,-instanceMatrix[3].z);
  float exposure=mix(.19+.13*motion.z,.69+.23*motion.y,sunlit)*abs(hat.a);
  vColor.rgb*=detail.x*(.68+.19*position.y)*exposure;
`

const details=/* glsl */`
  #include <color_fragment>
  vec3 p=vFanPart.xyz;
  float part=vFanPart.w;
  float style=vFanTrim.x;
  float ax=abs(p.x);
  if(abs(part-fan_face)<.3 && p.z>.096){
    #ifdef FAN_PORTRAIT
      vec3 texel=texture2D(portraitMap,vPortrait.xy).rgb;
      // Use the local skin shading and lip colour without replacing
      // the complexion of the individual with the source skin tone.
      vec3 shade=clamp(texel*vec3(5.7,16.,28.),vec3(.115),vec3(1.39));
      diffuseColor.rgb*=mix(vec3(1.),shade,.79);
      float brow=abs(p.y-1.732+12.*(ax-.033)*(ax-.033));
      diffuseColor.rgb*=1.-.51*(1.-smoothstep(.002,.005,brow))*(1.-smoothstep(.021,.031,abs(ax-.033)));
      if(vPortrait.w<.42 && vPortrait.z>.36){
        float line=1.636+.016*smoothstep(.023,.058,ax)+.004*sin(p.x*50.);
        float stubble=1.-smoothstep(line-.012,line+.007,p.y);
        diffuseColor.rgb*=1.-.49*stubble;
      }
      if(vFanTrim.y>.7 && ax<.012 && abs(p.y-1.715)<.0028)diffuseColor.rgb*=.09;
    #else
    // The eye sockets, lip line, brows and lenses are in bind-pose
    // coordinates, so the detail turns with the head and hat.
    vec2 eye=vec2(ax-.033,p.y-1.709);
    float iris=length(eye);
    float lid=length(eye*vec2(.41,1.));
    float brow=abs(eye.y-.016+11.*eye.x*eye.x);
    float lips=length(vec2(ax*.18,p.y-1.638));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.354,.32),1.-smoothstep(.003,.006,lid));
    diffuseColor.rgb*=1.-.87*(1.-smoothstep(.004,.007,iris));
    diffuseColor.rgb*=1.-.62*(1.-smoothstep(.002,.006,brow))*(1.-smoothstep(.023,.031,abs(eye.x)));
    diffuseColor.rgb*=mix(vec3(.44,.26,.25),vec3(1.),smoothstep(.003,.007,lips));
    if(vFanTrim.y>.71){
      float lens=length(eye*vec2(.67,1.));
      float bridge=1.-smoothstep(.002,.005,abs(eye.y-.004));
      float shade=max(1.-smoothstep(.018,.021,lens),bridge*(1.-smoothstep(.062,.078,ax)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.025,.032)+.036*smoothstep(-.008,.017,eye.y),shade);
    }
    #endif
  #ifdef FAN_PORTRAIT
  }else if(abs(part-fan_eye)<.3){
    vec2 pupil=vec2(ax-.0334,p.y-1.713);
    float iris=length(pupil);
    diffuseColor.rgb*=.1+.9*smoothstep(.0041,.0055,iris);
    diffuseColor.rgb*=.21+.79*smoothstep(.0018,.0026,iris);
    diffuseColor.rgb+=vec3(.077)*(1.-smoothstep(.0004,.0014,length(pupil-vec2(.0015,.0016))));
  }else if(abs(part-fan_glasses)<.3){
    diffuseColor.rgb+=vec3(.029,.041,.054)*smoothstep(1.708,1.718,p.y);
    float rim=length(vec2((ax-.034)/.03,(p.y-1.711)/.019));
    diffuseColor.rgb*=1.-.7*smoothstep(.867,.937,rim);
  }else if(abs(part-fan_cap)<.3){
    float azimuth=atan(p.z-.048,p.x);
    float seam=abs(fract(azimuth*.95493)-.5);
    diffuseColor.rgb*=.76+.24*smoothstep(.009,.025,seam);
    if(p.z>.154 && p.y>1.751 && p.y<1.766 && ax<.019){
      float crest=abs(ax-1.63*(1.765-p.y));
      if(crest<.0046)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.45),.71);
    }
  }else if(abs(part-fan_hair)<.3 || abs(part-fan_locks)<.3){
    float around=atan(p.x,p.z-.03),flow=around+.35*fanNoise(vec2(around*3.,p.y*9.))+5.*(p.y-1.75);
    // The hair ends in uneven tips over the forehead and temples.
    if(abs(part-fan_hair)<.3 && vPortrait.x<.67+.15*fanNoise(vec2(flow*23.,3.))+.05*fanNoise(vec2(flow*71.,1.)))discard;
    float close_=1.-smoothstep(.0012,.006,fwidth(p.y));
    diffuseColor.rgb*=1.+close_*(1.3*(fanNoise(vec2(flow*95.,p.y*21.))-.5)+1.1*(fanNoise(vec2(flow*19.,p.y*13.))-.5));
  }else if((abs(part-fan_sleeve)<.3 && vPortrait.z>=.14) ||
           (abs(part-fan_forearm)<.3 && vPortrait.z>.84)){
    if(style<.17){
      float stripe=1.-smoothstep(.19,.27,abs(fract(p.y*15.6)-.5));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.64,.65,.62),.66*stripe*(1.-smoothstep(.006,.04,fwidth(p.y))));
    }else if(style>.84 && vPortrait.z>.84)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.45,.46),.79);
  #endif
  }else if(abs(part-fan_skin)<.3 && p.y<.797){
    float seam=abs(fract((p.z-.019)*48.+.5)-.5);
    diffuseColor.rgb*=.71+.29*smoothstep(.032,.16,seam);
  }else if(abs(part-fan_shirt)<.3){
    if(style<.17){
      float fade=1.-smoothstep(.006,.04,fwidth(p.y));
      float stripe=1.-smoothstep(.19,.27,abs(fract(p.y*15.6)-.5));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.64,.65,.62),.68*stripe*fade);
    }else if(style<.29 && abs(p.y-1.345)<.042)diffuseColor.rgb*=.41;
    if(p.z>.07 && p.y>1.388 && ax<.012)diffuseColor.rgb*=.56;
    #ifdef FAN_PORTRAIT
      float wrinkles=sin(117.*p.y+19.*ax+sin(56.*ax))*(1.-smoothstep(1.19,1.33,p.y));
      diffuseColor.rgb*=1.+.068*wrinkles;
      if(p.z>.08 && p.y>1.386 && ax<.0045){
        float button=length(vec2(ax,mod(p.y-1.405,.041)-.02));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58),1.-smoothstep(.002,.004,button));
      }
      if(style>.76 && p.x>.073 && p.x<.099 && p.z>.08 && abs(p.y-1.393)<.006)diffuseColor.rgb=vec3(.4);
    #endif
  }else if(abs(part-fan_hip)<.3 && p.y>1.003){
    diffuseColor.rgb*=p.z>.079 && ax<.025?.83:.24;
  }else if(abs(part-fan_shoe)<.3){
    float sole=.032+.019*pow(max(0.,(p.z-.072)/.147),4.);
    if(p.y<sole){
      vec2 tread=fanTread(p.xyz);
      // White, dark and gum rubber, scuffed where the weight rolls over it.
      vec3 rubber=style<.36?vec3(.33,.32,.29):style<.72?vec3(.045,.046,.05):vec3(.25,.135,.06);
      float scuff=fanNoise(p.xz*vec2(90.,41.)+9.*style)*.6+fanNoise(p.xz*310.)*.4;
      float weight=exp(-pow((p.z-.13)/.05,2.))+exp(-pow((p.z+.03)/.035,2.));
      diffuseColor.rgb=mix(rubber*(.42+.58*tread.x),vec3(.2,.175,.14),(.12+.42*weight*tread.x)*scuff);
    }else if(p.y>.117)diffuseColor.rgb*=.285;
    else if(p.y>.062 && p.z>.066 && abs(ax-.145)<.029){
      float lace=abs(fract(62.*p.z)-.5);
      diffuseColor.rgb*=.63+.54*smoothstep(.11,.21,lace);
    }
  }
  else if(abs(part-fan_skirt)<.3 && p.y<.67 && style<.44)diffuseColor.rgb*=.37;
`

// Cloth hangs in folds. The height of the cloth over the body is worked out
// in the bind pose, so creases travel with the limb that makes them.
const relief=/* glsl */`
  vec2 fanTread(vec3);
  float fanHash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
  float fanNoise(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(fanHash(i),fanHash(i+vec2(1.,0.)),f.x),mix(fanHash(i+vec2(0.,1.)),fanHash(i+1.),f.x),f.y);
  }
  float fanFold(vec2 p){
    // A rounded crest. A sharp one looks like folded paper.
    float n=2.*fanNoise(p)-1.;
    return exp(-5.*n*n);
  }
  // The pattern under a shoe: chevrons on the ball and heel, a rim all the
  // way round and a bare arch. One on the blocks, zero in the grooves.
  vec2 fanTread(vec3 p){
    float side=sign(p.x),along=p.z-.072,across=(abs(p.x)-.131-.214*(p.z-.04))/(1.+.116*along/.144);
    float inside=1.-length(vec2(across/.073,along/.146));
    float rim=smoothstep(.13,.16,inside),arch=smoothstep(.016,.03,abs(p.z-.032));
    float zig=abs(fract(across*26.)-.5)*.9;
    float groove=smoothstep(.1,.2,abs(fract(p.z*52.+zig)-.5));
    float split=smoothstep(.0016,.0032,abs(across));
    float block=mix(1.,mix(.55,groove*mix(split,1.,step(p.z,.03)),arch),rim)*mix(1.,smoothstep(0.,.02,abs(inside-.145)),1.);
    return vec2(block,inside);
  }
  // Metres of cloth above the skin, and in y how deep a crease lies.
  vec2 fanCloth(vec3 p,float part,float seed,float bare){
    bool shirt=abs(part-fan_shirt)<.3,arm=(abs(part-fan_sleeve)<.3||abs(part-fan_forearm)<.3)&&bare<.5;
    bool legs=abs(part-fan_hip)<.3||abs(part-fan_thigh)<.3||abs(part-fan_leg)<.3&&bare<.5||abs(part-fan_skirt)<.3;
    if(shirt){
      float around=atan(p.x,p.z),low=1.-smoothstep(1.02,1.24,p.y),high=smoothstep(1.24,1.44,p.y);
      float hang=fanFold(vec2(around*2.6+seed+.9*fanNoise(vec2(p.y*6.,seed)),p.y*3.1-abs(p.x)*7.+seed));
      float bunch=fanFold(vec2(around*1.7-seed,p.y*21.+2.4*fanNoise(vec2(around*2.3,seed))));
      float pull=fanFold(vec2((abs(p.x)-.1)*13.+p.y*9.+seed,(p.y-abs(p.x)*.8)*5.));
      float h=.011*hang*(1.-.45*high)+.01*bunch*low+.007*pull*high;
      return vec2(h,1.-h/.017);
    }
    if(arm){
      float joint=exp(-pow((p.y-1.13)/.085,2.))+.55*exp(-pow((p.y-1.4)/.07,2.));
      float h=.0075*fanFold(vec2(p.z*13.+p.x*9.+seed,p.y*23.+1.7*fanNoise(vec2(p.z*21.,seed))))*(.35+joint);
      // The seam where the sleeve is set into the shirt.
      h-=.0035*exp(-pow((p.y-1.268)/.004,2.))*step(p.y,1.3);
      return vec2(h,1.-h/.0085);
    }
    if(legs){
      float knee=exp(-pow((p.y-.52)/.11,2.)),foot=1.-smoothstep(.12,.3,p.y),seat=smoothstep(.78,.93,p.y);
      float cross_=fanFold(vec2(p.z*7.+p.x*4.+seed,p.y*17.+2.*fanNoise(vec2(p.z*11.,p.x*9.+seed))));
      float along=fanFold(vec2(p.x*17.+seed,p.y*2.3+p.z*6.));
      // Hip and thighs overlap at the fly. Keep the cloth flat there.
      float flat_=smoothstep(.02,.085,abs(p.x))+1.-smoothstep(.7,.8,p.y);
      float h=(.012*cross_*(.18+.7*knee+foot+.5*seat)+.009*along*(1.-.5*knee))*min(1.,flat_);
      return vec2(h,1.-h/.014);
    }
    if(abs(part-fan_hair)<.3||abs(part-fan_tail)<.3){
      float around=atan(p.x,p.z-.02);
      float comb=around+.6*fanNoise(vec2(around*2.7,p.y*9.))+p.y*5.;
      float lock_=fanNoise(vec2(comb*7.,p.y*9.)),strand=fanNoise(vec2(comb*46.,p.y*13.));
      return vec2(.0065*lock_+.0008*strand,.5*(1.-lock_)+.3*(1.-strand));
    }
    if(abs(part-fan_shoe)<.3)return vec2(p.y<.03?.0028*fanTread(p).x:0.,.5);
    if(abs(part-fan_leg)<.3||abs(part-fan_thigh)<.3){
      // Shin bone, tendons and the soft surface of bare skin.
      float shin=exp(-pow((abs(p.x)-.116)/.012,2.))*step(0.,p.z)*smoothstep(.12,.2,p.y)*(1.-smoothstep(.4,.5,p.y));
      return vec2(.004*shin+.0035*fanNoise(p.xy*vec2(31.,17.)+seed)+.0006*fanNoise(p.zy*240.),.5);
    }
    return vec2(0.,.5);
  }
`

export function dressSpectators(mesh,texture,skin,time){
  if(skin)mesh.material.defines={FAN_PORTRAIT:1}
  const pose={value:texture}
  mesh.material.onBeforeCompile=shader=>{
    shader.uniforms.fanPose=pose
    if(skin)shader.uniforms.fanTime=time
    if(skin)shader.uniforms.portraitMap={value:skin}
    shader.vertexShader=rig+varying+shader.vertexShader
      .replace('#include <color_vertex>',fabric)
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        vec3 posed=position;
        poseFan(posed,objectNormal);
      `)
      .replace('#include <begin_vertex>','vec3 transformed=posed;')
    shader.fragmentShader=parts+'\n'+varying+relief+shader.fragmentShader
      .replace('#include <color_fragment>',details)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        float fanFine=1.-smoothstep(.0035,.017,fwidth(vFanPart.y));
        if(fanFine>0.){
          // Evaluate the folds one pixel to the side and one below. Screen
          // derivatives of the height would step in blocks of two pixels.
          float seed=vFanTrim.x*17.+vFanBare.y;
          vec2 cloth=fanCloth(vFanPart.xyz,vFanPart.w,seed,vFanBare.x);
          vec3 px=dFdx(vFanPart.xyz),py=dFdy(vFanPart.xyz);
          float sideways=fanCloth(vFanPart.xyz+px,vFanPart.w,seed,vFanBare.x).x-cloth.x;
          float downward=fanCloth(vFanPart.xyz+py,vFanPart.w,seed,vFanBare.x).x-cloth.x;
          // Along the edge of a triangle a step can leave the cloth.
          sideways=clamp(sideways,-.7*length(px),.7*length(px));
          downward=clamp(downward,-.7*length(py),.7*length(py));
          vec3 qx=dFdx(-vViewPosition),qy=dFdy(-vViewPosition),rx=cross(qy,normal),ry=cross(normal,qx);
          float flat_=dot(qx,rx);
          vec3 slope=sign(flat_)*(sideways*rx+downward*ry)*fanFine;
          normal=normalize(abs(flat_)*normal-slope);
          diffuseColor.rgb*=1.-.34*fanFine*(cloth.y*cloth.y-.25);
        }
      `)
      .replace('#include <opaque_fragment>',`
        // A low sun behind the gallery catches the grazing folds and
        // shoulders even when the front is lit almost wholly by the sky.
        #if NUM_DIR_LIGHTS > 0
          vec3 eyeDir=normalize(vViewPosition);
          vec3 sunDir=directionalLights[0].direction;
          float back=smoothstep(.21,.86,-dot(eyeDir,sunDir));
          float rim=pow(max(0.,1.-dot(normal,eyeDir)),2.);
          float grazing=smoothstep(-.48,.4,dot(normal,sunDir));
          outgoingLight+=back*(diffuseColor.rgb*(.054+.41*rim)+vec3(.12,.107,.08)*rim*grazing);
        #endif
        float distanceFade=smoothstep(6.,25.,length(vViewPosition));
        float luma=dot(outgoingLight,vec3(.2126,.7152,.0722));
        // Blood keeps skin warm where cloth takes on the grey of the air.
        float fanKind=vFanPart.w;
        bool fanSkin=vFanBare.x>.5||abs(fanKind-fan_face)<.3||abs(fanKind-fan_neck)<.3||abs(fanKind-fan_skin)<.3;
        outgoingLight=mix(outgoingLight,vec3(luma),fanSkin?.04+.12*distanceFade:.11+.24*distanceFade);
        if(fanSkin)outgoingLight*=vec3(1.045,.965,.945);
        #if NUM_DIR_LIGHTS > 0
          if(abs(fanKind-fan_hair)<.3||abs(fanKind-fan_locks)<.3||abs(fanKind-fan_tail)<.3){
            // Hair mirrors light in a band across its strands.
            vec3 along=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz+.35*normal);
            vec3 middle=normalize(directionalLights[0].direction+normalize(vViewPosition));
            float across=dot(along,middle),lit=saturate(dot(normal,directionalLights[0].direction)*2.);
            outgoingLight+=directionalLights[0].color*lit*pow(max(0.,1.-across*across),40.)*(.0022+.11*diffuseColor.rgb);
          }
        #endif
        outgoingLight/=1.+.39*max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
        #include <opaque_fragment>
      `)
  }
  if(!mesh.castShadow)return
  const depth=mesh.customDepthMaterial=new T.MeshDepthMaterial()
  if(skin)depth.defines={FAN_PORTRAIT:1}
  depth.onBeforeCompile=shader=>{
    shader.uniforms.fanPose=pose
    if(skin)shader.uniforms.fanTime=time
    shader.vertexShader=rig+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 unusedNormal=normal;
      poseFan(transformed,unusedNormal);
    `)
  }
  mesh.addEventListener('dispose',()=>depth.dispose())
}
