import {cullGrid} from './visibility.js'
import * as T from 'three'
import { random } from '../game/course.js'
import { mesh, texture } from './common.js'


function surfaceMesh(course) {
  // Dense samples across sand lips, tee boxes and the putting surface.
  // Columns follow each dogleg so extra precision stays near the player.
  const cols=[],rows=[]
  for(let x=-187;x<189;x+=Math.abs(x)<9?.34:Math.abs(x)<34?.52:Math.abs(x)<68?1.35:6)cols.push(x)
  for(let d=-93;d<course.length+138;d+=d<-8||d>course.length+32?(course.number===9&&d>0?1.12:3.6):
    d<14||d>course.length-28?.32:.74)rows.push(d)
  const n=cols.length*rows.length, xyz=new Float32Array(n*3), cut=new Float32Array(n*4)
  const coast=new Float32Array(n*2),indices=[]
  let i=0
  for(const d of rows) {
    const cx=course.center(Math.min(d,course.length))
    for(let j=0;j<cols.length;j++,i++) {
      const x=cols[j]+cx
      xyz[i*3]=x
      xyz[i*3+1]=course.height(x,-d)
      xyz[i*3+2]=-d
      cut[i*4]=course.cut(x,d)
      cut[i*4+1]=course.green(x,d)
      // Saturate far values before interpolation. At grazing angles
      // MSAA edge samples can otherwise extrapolate the sand sentinel
      // past the lip and leave bright pixels on adjacent fairways.
      cut[i*4+2]=Math.min(2.1,course.sand(x,d))
      cut[i*4+3]=Math.abs(x-course.path(d))-course.pathRadius(d)+Math.max(0,d-course.length+29)
      coast[i*2]=course.shore(x,d)
      coast[i*2+1]=course.teeEdge(x,d)
      if(j && i>=cols.length) {
        const a=i-cols.length
        indices.push(a-1,a,i, a-1,i,i-1)
      }
    }
  }
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.BufferAttribute(xyz,3))
  geom.setAttribute('zones',new T.BufferAttribute(cut,4))
  geom.setAttribute('bank',new T.BufferAttribute(coast,2))
  geom.setIndex(indices)
  geom.computeVertexNormals()
  return {geom,cols:cols.length,rows:rows.length}
}

const varyings = `
varying vec4 vAreas;
varying vec2 vShore;
varying vec3 vTerrain;
`
const helpers = `
uniform sampler2D turf;
uniform sampler2D sand;
uniform sampler2D rocks;
uniform sampler2D shade;
uniform float showGrid;
uniform float firstHole;
uniform float secondHole;
uniform float thirdHole;
uniform float fourthHole;
uniform float fifthHole;
uniform float ninthHole;
uniform float tenthHole;
uniform float eleventhHole;
uniform float twelfthHole;
uniform float thirteenthHole;
uniform float fourteenthHole;
uniform float fifteenthHole;
uniform float sixteenthHole;
uniform float eighteenthHole;
uniform float sixthHole;
uniform float seventhHole;
uniform float eighthHole;
uniform float peninsula;
uniform float aerial;
uniform vec3 lightDir;
uniform vec3 cup;
uniform vec2 shadeSize;
uniform vec2 shadeOffset;
uniform float clock;
uniform vec3 ball;
float band(float value,float boundary) {
  float aa=clamp(fwidth(value)*.63,.008,.48);
  return smoothstep(boundary-aa,boundary+aa,value);
}
float gridLine(vec2 coord,float width) {
  vec2 delta=abs(fract(coord-.5)-.5);
  vec2 pixel=max(fwidth(coord),vec2(.00005));
  vec2 a=1.-smoothstep(vec2(.0),pixel+width,delta);
  return max(a.x,a.y)*min(1.,.025/max(pixel.x,pixel.y));
}
`

const terrainColor = `
  vec2 q=vTerrain.xz;
  vec2 rel=q-cup.xz;
  float dist=length(cameraPosition-vTerrain);
  vec3 lawn=texture2D(turf,q*.36).rgb;
  vec3 macro=texture2D(turf,q*.018).rgb;
  float micro=texture2D(turf,q*1.3).g;
  float noise=(lawn.g-.378);
  float broad=macro.g-.378;
  float grain=(micro-.378);
  // Vary the cut with blade direction, soil colour and irrigation.
  float stripe=sin(q.x*.64+q.y*.11+sin(q.y*.028)*.6);
  vec3 patchColor=texture2D(turf,mat2(.075,-.049,.049,.075)*q+.61).rgb;
  float mottling=patchColor.g-.378;
  float dry=clamp((patchColor.r-patchColor.g-.053)*6.+broad*1.75, -.36,.36);
  float blade=texture2D(turf,mat2(1.6,.6,-.4,.98)*q).r-.431;
  float cut=vAreas.x+.055*noise;
  float green=vAreas.y+.018*noise;
  float trap=vAreas.z+.09*noise;
  float path=vAreas.w;
  float rough=band(cut,0.);
  float putting=1.-band(green,0.);
  float tee=1.-band(vShore.y,0.);
  float apron=(1.-band(green,1.2))*(1.-putting);
  vec3 fairway=vec3(.13,.164,.035)*(1.+.038*stripe+.81*noise+1.34*broad+.72*grain);
  vec3 longGrass=mix(vec3(.083,.111,.019),vec3(.059,.092,.017),band(cut,2.1));
  longGrass*=1.+1.27*noise+1.4*broad+.64*grain;
  vec3 base=mix(fairway,longGrass,rough);
  base=mix(base,vec3(.124,.176,.027)*(1.+noise*.8+1.01*broad+.78*grain),tee);
  base=mix(base,vec3(.084,.118,.018)*(1.+noise*.55+.52*broad+.5*grain),apron);
  base=mix(base,vec3(.208,.248,.063)*(1.+.22*noise+.35*broad+.48*grain+.018*stripe),putting);
  base*=1.+(1.-putting*.56)*(1.46*mottling+.71*blade+dry*vec3(.51,-.04,.84));
  vec3 sandgrain=texture2D(sand,q*.23).rgb;
  base=mix(base,vec3(.105,.092,.077)*(1.+grain*.45),1.-band(path,0.));
  base=mix(base,vec3(.64,.612,.53),1.-band(abs(path),.125));
  base=mix(base,vec3(.56,.526,.445)*(1.+(sandgrain.g-.45)*.71+grain*.35),1.-band(trap,0.));
  base*=.79+.21*smoothstep(.0,.53,abs(trap));
  float beach=1.-smoothstep(-1.,1.7,vShore.x);
  vec3 stone=texture2D(rocks,q*.117+vTerrain.y*vec2(.061,.12)).rgb;
  base=mix(base,stone*stone*1.9,beach);
  vec2 shadeUv=(q-shadeOffset)/shadeSize;
  vec2 local=vec2(dot(rel,vec2(.844,.537)),dot(rel,vec2(.537,-.844)));
  float canopy=texture2D(shade,vec2(shadeUv.x,1.-shadeUv.y)).r;

  // Break up projected shade at the grass scale. Keep the first tee
  // sunlit except for the grandstand and the canopy over the rough.
  float dTee=-q.y;
  float localTee=1.-smoothstep(5.1,6.3,dTee);
  float opening=1.-smoothstep(6.,11.,abs(q.x));
  float shadeEdge=q.x+1.43-.24*dTee+noise*.33;
  float stand=smoothstep(-.025,.14,shadeEdge);
  float standEnd=dTee-.48*q.x+noise*.18-1.08;
  float teeLight=mix(1.,stand,firstHole*(1.-smoothstep(.98,1.1,standEnd)));
  float swale=q.x+.24*dTee-1.59;
  float teeSide=smoothstep(-3.9,-2.,q.x+.11*dTee);
  teeLight*=mix(1.,.06+.94*teeSide,firstHole);
  float canopyGap=1.-smoothstep(.1,1.2,swale+noise*.54);
  float gap=smoothstep(4.4,6.,dTee)*(1.-smoothstep(13.,19.,dTee));
  float farGap=smoothstep(21.,23.,dTee)*(1.-smoothstep(28.,31.,dTee));
  canopy=mix(canopy,max(canopy,.61*canopyGap*gap+.9*farGap),firstHole*opening);
  float rim=smoothstep(4.92,5.24,dTee);
  teeLight*=1.-rim*.46;
  canopy=mix(canopy,teeLight,localTee*opening);
  if(firstHole>.5){
    float teeGrass=(1.-smoothstep(0.,.12,vShore.y));
    float shelf=1.-smoothstep(2.7,3.,abs(q.x+.09*(dTee-22.)));
    shelf*=smoothstep(17.,17.38,dTee)*(1.-smoothstep(26.,26.58,dTee));
    base=mix(base,vec3(.117,.164,.031)*(1.+noise+grain+1.74*broad),shelf);
    base*=1.+.146*teeGrass*(.27+1.39*mottling+2.43*grain);
    float rim=1.-smoothstep(.02,.34,abs(vShore.y-.25));
    base=mix(base,vec3(.093,.124,.015)*(1.+2.33*grain+1.77*noise),rim);
    float fleet=smoothstep(4.73,6.91,dTee)*(1.-smoothstep(37.,54.,dTee));
    float gleam=.48+.43*cos(dTee*.93+.34*noise-.193*q.x);
    canopy=mix(canopy,gleam*(1.-smoothstep(.94,4.36,abs(q.x+.118*dTee-1.96))),.66*fleet);
    float curb=(1.-band(abs(path),.169))*(1.-smoothstep(16.,26.,dTee));
    base=mix(base,vec3(.89,.83,.72)*(1.+noise),curb);
    canopy=max(canopy,.83*curb);
    float alley=smoothstep(24.,34.,dTee)*(1.-smoothstep(73.,93.,dTee));
    float lightBand=sin(.568*dTee-.27*q.x+2.1*mottling+grain);
    canopy=mix(canopy,.056+.93*smoothstep(.22,.63,lightBand),alley*(1.-smoothstep(3.,5.1,abs(q.x))));
    base*=1.+.76*teeGrass*(noise+blade+grain*1.1);
    float corridor=smoothstep(56.,78.,dTee)*(1.-smoothstep(186.,206.,dTee));
    float bough=sin(.29*dTee-.067*q.x+5.1*broad+noise);
    float castShade=1.-smoothstep(-16.,-9.,q.x+5.*bough+8.*broad);
    float sunlitLane=1.-max(castShade,1.-smoothstep(111.,115.,dTee+bough*5.));
    float sunPatch=smoothstep(.18,.53,bough)*(1.-smoothstep(81.,111.,dTee));
    sunlitLane=max(sunlitLane,sunPatch*.87);
    float outerLane=smoothstep(12.,21.,q.x);
    float glimmer=.39+.49*sin(.24*dTee-.34*q.x+1.3*broad);
    canopy=mix(canopy,mix(.086+.91*sunlitLane,.48+.49*glimmer,outerLane),corridor);
    base*=mix(vec3(1.),vec3(.9,.97,.79),corridor);
    float crossPath=abs(dTee-82.8-q.x*.16);
    float lane=(1.-band(crossPath,1.96))*(1.-smoothstep(13.,18.,q.x));
    base=mix(base,vec3(.213,.191,.151)*(1.+grain+noise),lane);
    float grove=1.-smoothstep(0.,3.,q.x-.13*dTee+27.+broad*9.);
    float fairwayShade=smoothstep(179.,209.,dTee)*(1.-smoothstep(219.,244.,dTee));
    float breakInTrees=1.-smoothstep(-6.,8.,q.x+.57*(dTee-232.)+broad*23.);
    float openingLight=smoothstep(168.,198.,dTee)*(1.-smoothstep(214.,226.,dTee));
    canopy=max(canopy,openingLight*.83*(1.-grove));
    canopy*=1.-.87*fairwayShade*breakInTrees;
    // The sun breaks through the left-hand grove across the double
    // bunker. The next strip of shadow crosses the ball's line of play.
    float landing=smoothstep(178.,197.,dTee)*(1.-smoothstep(275.,293.,dTee))*
      (1.-smoothstep(27.,42.,abs(q.x-4.)));
    float edgeNoise=broad*5.3+noise*.36+.66*sin(.38*q.x+.09*dTee);
    float branch=q.x-.29*(dTee-216.)+.73*edgeNoise;
    float stripLight=max(smoothstep(-5.8,3.6,branch),
      smoothstep(213.,227.,dTee)*(1.-smoothstep(239.,247.,dTee))*smoothstep(-6.,2.4,q.x+edgeNoise));
    float lineShade=smoothstep(240.6,243.47,dTee+.72*edgeNoise+.06*q.x);
    float sunGap=smoothstep(252.,262.,dTee-.33*q.x+edgeNoise);
    float shadeLine=.102+.89*stripLight*(1.-lineShade);
    shadeLine=max(shadeLine,sunGap*(.06+.43*smoothstep(.0,.85,sin(.35*dTee-.22*q.x+edgeNoise*.36))));
    float bankLight=smoothstep(242.,246.,dTee)*(1.-smoothstep(261.,264.,dTee));
    bankLight*=1.-smoothstep(-4.,7.,q.x+edgeNoise);
    shadeLine=max(shadeLine,bankLight*(.57+.32*sin(dTee*1.07+.36*q.x+edgeNoise*.43)));
    float bunkerRim=1.-band(trap,0.);
    float sandGap=smoothstep(-8.9,-6.2,q.x-.54*(dTee-230.)+edgeNoise*.35);
    sandGap=max(sandGap,.93*smoothstep(225.,229.,dTee+edgeNoise*.31));
    sandGap=mix(sandGap,.106+.177*smoothstep(267.,274.,dTee),smoothstep(247.,260.,dTee));
    float light=mix(shadeLine,.11+.89*sandGap,bunkerRim);
    canopy=mix(canopy,light,landing);
    base*=mix(vec3(1.),mix(vec3(.68,.77,.66),mix(vec3(1.35,1.29,1.24),vec3(.69,.721,.65),smoothstep(249.,263.,dTee)),bunkerRim),landing);
    // At low grazing angles the near swath is darker. The stripe
    // behind it catches the sun just before the canopy shadow.
    float rake=1.-smoothstep(.19,.61,normalize(cameraPosition-vTerrain).y);
    float swath=smoothstep(210.,221.,dTee)*(1.-smoothstep(230.,241.,dTee));
    float glint=smoothstep(230.,238.,dTee)*(1.-smoothstep(241.,245.,dTee));
    float detail=1.+grain*.95+noise*.68-.33*mottling;
    base*=mix(vec3(1.),detail*vec3(.94,.99,.92)*(1.-.38*rake*swath+.24*glint),
      landing*(1.-bunkerRim));
    // Long cast of the grove off the front right of the green. A
    // ragged penumbra crosses the fringe and leaves the flag in sun.
    float nearGreen=1.-smoothstep(21.,34.,length(local));
    float penumbra=local.y-.61*local.x+2.4+broad*5.+mottling*2.9;
    float shadeEdge=smoothstep(-2.1,1.6,penumbra);
    float gap=smoothstep(4.2,9.5,abs(local.x-.15*local.y)+broad*6.);
    float sandLight=1.-band(trap,0.);
    float sunlight=max(gap,shadeEdge);
    sunlight=mix(sunlight,.18+.82*sunlight,sandLight);
    sunlight*=1.-.73*smoothstep(8.,18.,-local.x+local.y*.63)*smoothstep(-9.,2.,local.y);
    sunlight=max(sunlight,.29*max(0.,.5+sin(1.2*local.x+.4*local.y)+broad*9.)*smoothstep(-22.,-15.,local.y)*(1.-smoothstep(-15.,-9.,local.y)));
    canopy=mix(canopy,.015+.985*sunlight,nearGreen);
    base*=1.+nearGreen*(.15+.89*sunlight)*(1.-.86*sandLight);
    base*=mix(vec3(1.),vec3(.72,1.12,.96),nearGreen*(1.-sunlight));
    // Adjacent strip seen beyond the back of the green.
    float strip=abs(local.x-19.-8.5*sin(local.y*.054));
    float adjacent=smoothstep(32.,42.,local.y)*(1.-smoothstep(18.,18.4,strip+broad*3.));
    base=mix(base,fairway*1.92,adjacent);
    canopy=mix(canopy,1.,adjacent);
    float farBunker=length((local-vec2(7.,62.))*vec2(.6,1.1))+broad*4.;
    farBunker=min(farBunker,length((local-vec2(15.,72.))*vec2(.6,.7))+broad*6.);
    farBunker=min(farBunker,length((local-vec2(52.,42.))*vec2(.4,.82))+broad*4.);
    base=mix(base,vec3(.92,.86,.74),1.-smoothstep(3.9,4.3,farBunker));
    float bank=1.-smoothstep(-19.,-9.,local.x);
    float bankShade=smoothstep(-12.,7.,local.y+.5*local.x+broad*19.);
    canopy*=1.-.79*bank*bankShade;
    float speckle=sin(local.x*2.1-local.y*.6+3.*sin(local.y*.35+local.x*.17));
    canopy*=1.-.22*nearGreen*max(.0,speckle+broad*7.)*(1.-sunlight);
  }
  if(secondHole>.5){
    float clear=1.-smoothstep(11.,22.,length(rel)+broad*5.);
    canopy=mix(canopy,1.,clear);
    base*=1.-.13*clear;
    float approachGrass=smoothstep(12.,26.,rel.y)*(1.-smoothstep(42.,88.,rel.y));
    float dapple=.52+.38*sin(rel.x*.4+rel.y*.16+9.*broad);
    canopy=max(canopy,approachGrass*dapple);
    float row=1.-smoothstep(0.,1.9,abs(rel.y-34.)+.23*abs(rel.x+22.));
    base=mix(base,vec3(.19,.19,.077),row);
  }
  if(thirdHole>.5){
    float teeShade=1.-smoothstep(11.,19.,dTee+q.x*.79+noise);
    float gap=1.-smoothstep(-7.5,-5.8,q.x+dTee*.11);
    canopy=mix(canopy,.064+.936*gap,teeShade);
    float open=smoothstep(10.,24.,dTee)*(1.-smoothstep(46.,115.,dTee));
    canopy=max(canopy,open);
    float landing=smoothstep(166.,202.,dTee)*(1.-smoothstep(265.,289.,dTee));
    float branch=sin(.11*q.x-.23*dTee+1.24*sin(.10*q.x+.048*dTee))+1.4*broad;
    float split=smoothstep(-.27,.18,branch);
    float sun=mix(.06,.96,split);
    float shadow=1.-smoothstep(4.,11.,length(q-vec2(-30.9,-250.46)));
    canopy=mix(canopy,mix(sun,.06,shadow),landing);
    float greenShade=1.-smoothstep(14.,28.,length(rel));
    float streak=sin(.61*rel.x+.51*rel.y+.45*sin(rel.y*.63)+broad);
    float clearing=smoothstep(.24,.77,streak+.061*length(rel)-.92);
    canopy=mix(canopy,.04+.96*clearing,greenShade);
    float shaded=max(max(teeShade,landing),greenShade);
    base*=mix(vec3(1.),vec3(.79,1.38,1.15),shaded*(1.-canopy));
  }
  if(fourthHole>.5){
    float shadow=smoothstep(-.55,.21,q.x+.25*dTee-.75+noise);
    float canopyEdge=1.-smoothstep(4.,20.,dTee);
    canopy=mix(canopy,1.-shadow*.94,canopyEdge);
    float edge=smoothstep(195.,239.,dTee)*(1.-smoothstep(318.,338.,dTee));
    canopy=mix(canopy,1.,edge*.93);
    float riser=smoothstep(12.,13.,dTee)*(1.-smoothstep(21.,22.,dTee));
    float pad=riser*(1.-smoothstep(3.8,4.1,abs(q.x)));
    base=mix(base,vec3(.148,.187,.044)*(1.+broad),pad);
    float track=(1.-smoothstep(1.5,2.,abs(q.x-1.25*sin(dTee*.084))))*smoothstep(19.,25.,dTee)*(1.-smoothstep(62.,111.,dTee));
    base=mix(base,vec3(.213,.192,.056)*(1.+mottling),track*.71);
    float tentShade=smoothstep(12.,13.2,rel.y+rel.x*.24+.4*noise)*smoothstep(-11.,-10.,rel.x-.29*rel.y);
    canopy*=1.-tentShade*.91;
    float nextTee=smoothstep(28.,29.,-rel.y)*(1.-smoothstep(38.,39.,-rel.y))*(1.-smoothstep(5.,5.5,abs(rel.x+9.)));
    base=mix(base,vec3(.167,.196,.047),nextTee);
  }
  if(fourthHole+fifthHole+ninthHole+tenthHole>.5){
    float bank=smoothstep(-.64,1.9,vShore.x)*(1.-smoothstep(3.2,6.8,vShore.x+13.*broad));
    base=mix(base,vec3(.24,.212,.045)*(1.+1.4*noise),bank*.8);
    float cliff=1.-smoothstep(-1.45,1.44,vShore.x);
    vec3 ledge=vec3(.31,.253,.172)*(1.+3.4*(stone.g-.35)+.41*grain);
    base=mix(base,ledge,cliff);
    float beachSand=1.-smoothstep(-5.4,-4.8,vShore.x);
    base=mix(base,vec3(.611,.555,.411)*(1.+.55*grain),beachSand);
    base*=1.-.51*(1.-smoothstep(-11.2,-8.,vShore.x+mottling*2.));
    base*=1.13+.19*putting+.41*(1.-band(trap,0.));
  }
  if(eighteenthHole>.5){
    vec2 approach=vec2(dot(rel,vec2(.833,-.554)),dot(rel,vec2(-.554,-.833)));
    float edge=rel.x-.014*rel.y+1.84+.085*noise;
    float screen=smoothstep(-.42,.33,edge);
    float stands=1.-smoothstep(10.35,11.12,approach.y+.05*approach.x);
    float shade=max(min(stands,screen),smoothstep(3.,8.,approach.x));
    float apron=1.-smoothstep(13.,23.,length(rel));
    canopy=mix(canopy,.011+.989*shade,apron);
    base*=mix(vec3(1.28,1.27,1.18),vec3(1.25,1.18,.93),putting);
    base*=mix(vec3(1.),vec3(.64,1.07,.93),apron*(1.-shade));
    float rocks=1.-smoothstep(-.61,1.2,vShore.x+noise*.6);
    base=mix(base,stone*stone*1.37,rocks);
  }
  if(sixteenthHole>.5){
    float shadeLine=q.x-.24*dTee+.63+mottling+noise;
    float teeShade=smoothstep(-1.81,-1.52,shadeLine)*(1.-smoothstep(0.,1.04,shadeLine-1.3));
    canopy=mix(canopy,1.-.84*teeShade,1.-smoothstep(8.,15.,dTee));
    float bands=dTee-.32*q.x+broad*10.+noise*2.5;
    float shadows=smoothstep(-.71,.33,sin(.336*bands)+.31*cos(.9*bands));
    float edge=smoothstep(284.,293.,dTee);
    float roughShade=mix(.81*shadows,.7+.22*shadows,edge);
    canopy=mix(canopy,1.-roughShade,smoothstep(180.,229.,dTee)*(1.-smoothstep(308.,332.,dTee)));
    float apron=smoothstep(19.,29.,length(rel));
    float stand=smoothstep(6.,13.,.84*rel.x+.543*rel.y+.7*broad);
    canopy=mix(.97-.76*stand,canopy,apron);
    base*=mix(vec3(1.1,1.15,1.),vec3(.91,.9,.79),putting);
  }
  if(fifteenthHole>.5){
    float edge=smoothstep(13.,21.,abs(rel.x+1.47+noise));
    float bunkerShade=smoothstep(13.,21.,rel.x+1.62*broad+.57*grain);
    if(dTee<120.)base*=.82;
    float roughness=smoothstep(.6,3.,green);
    base*=1.+(.47*grain+.76*noise+.73*mottling)*roughness;
    float shadeNearGreen=1.-smoothstep(17.,53.,length(rel));
    canopy=mix(.98,.29,bunkerShade*shadeNearGreen);
    canopy*=1.-.4*edge*smoothstep(268.,321.,dTee);
    base*=mix(vec3(1.17,1.18,1.16),vec3(.83,.89,.87),putting);
  }
  if(fourteenthHole>.5){
    vec2 uv=vec2(.889*rel.x+.458*rel.y,.458*rel.x-.889*rel.y);
    float shortGrass=1.-smoothstep(16.,28.,length(uv));
    float branch=uv.y+8.42-.28*uv.x+1.92*broad+.34*noise;
    float canopyEdge=(1.-smoothstep(1.03,2.36,abs(branch)))*(1.-smoothstep(2.1,9.7,uv.x));
    float farShade=(1.-smoothstep(.5,2.47,abs(branch-12.2+2.66*broad)))*.72;
    canopy=mix(max(.81,canopy),1.-max(.84*canopyEdge,farShade),shortGrass);
    base*=mix(vec3(1.17,1.16,.97),vec3(.77,.79,.76),putting);
    float hay=smoothstep(17.,19.,uv.y+noise*4.+broad*7.)*(1.-smoothstep(23.,26.,uv.y+broad*8.))*smoothstep(-4.,3.,uv.x);
    base=mix(base,vec3(.41,.349,.1)*(1.+grain*4.+mottling*2.8+noise*3.),hay);
  }
  if(thirteenthHole>.5){
    float nearGreen=1.-smoothstep(21.,32.,length(rel));
    float tower=1.-smoothstep(1.14,1.68,abs(rel.x-.044*rel.y-3.69));
    float tree=1.-smoothstep(1.3,4.9,abs(rel.x-.055*rel.y-8.1+7.*broad));
    float branches=smoothstep(-.21,.21,sin(rel.y*.57+rel.x*.4)+.94*sin(.68*rel.x+1.26*rel.y+12.*broad));
    float shade=max(tower,tree*(.58+.42*branches))*smoothstep(-23.,-21.,rel.y)*(1.-smoothstep(11.,13.,rel.y));
    canopy=mix(canopy,1.-.925*shade,nearGreen);
    base*=mix(vec3(1.23,1.09,.96),vec3(.94,1.14,.95),putting);
    float path=1.-smoothstep(1.01,1.11,abs(dTee-6.49-.115*q.x));
    base=mix(base,vec3(.19,.172,.137)*(1.+grain),path);
  }
  if(twelfthHole>.5){
    // The cypresses shade the pin and the face of the near bunker.
    // Their footprint breaks into smaller patches behind the green.
    float edge=length(vec2(rel.x-.18*rel.y+1.,.92*rel.y))+.72*sin(rel.y*.76)+.43*sin(rel.x*1.13)+.94*broad;
    float bough=1.-smoothstep(6.,9.8,edge);
    float strips=1.-smoothstep(.43,1.24,abs(rel.x-.28*rel.y-7.2));
    float pad=1.-smoothstep(13.,19.,length(rel));
    float shade=max(bough,strips*.72);
    canopy=mix(canopy,1.-.94*shade,pad);
    float bunker=(1.-band(trap,0.))*smoothstep(6.,9.,rel.y);
    canopy=mix(canopy,.39,bunker);
    base*=mix(vec3(1.),vec3(.51,.625,.924),bunker);
    base*=mix(vec3(1.26,1.51,1.17),vec3(.62,1.32,1.06),putting);
    float teeLine=1.-smoothstep(3.,3.25,abs(q.x-dTee*.064));
    float teePad=teeLine*smoothstep(5.7,6.1,dTee)*(1.-smoothstep(25.,26.,dTee));
    base=mix(base,vec3(.16,.19,.044)*(1.+broad),teePad);
  }
  if(eleventhHole>.5){
    // The tee is in the shadow of the boards. Beyond them the mower
    // crosses a dry oval of grass with a gravel apron.
    float pad=1.-smoothstep(5.,13.,dTee);
    float shadeEdge=smoothstep(1.65,1.78,max(dTee,q.x*1.62-.15*dTee));
    canopy=mix(canopy,.095+.89*shadeEdge,pad);
    float oval=length(vec2((q.x-.25)/9.,(dTee-28.)/15.5))+.096*broad;
    base=mix(base,vec3(.23,.19,.144)*(1.+2.1*grain),1.-smoothstep(1.19,1.21,oval));
    base=mix(base,vec3(.434,.332,.143)*(1.+1.1*grain),1.-smoothstep(.95,.98,oval));
    float crossing=smoothstep(168.,215.,dTee)*(1.-smoothstep(274.,286.,dTee));
    float boughs=sin(.23*dTee+.15*q.x+.58*sin(.38*q.x+.09*dTee)+11.*broad)+.68*sin(.49*dTee-.19*q.x+11.*noise);
    float breaks=smoothstep(-.1,.52,boughs);
    float shade=1.-smoothstep(5.,14.,abs(dTee-258.+.11*q.x));
    canopy=mix(canopy,.09+.88*breaks*(1.-shade),crossing);
    float opening=1.-smoothstep(13.,23.,length(rel));
    canopy=mix(canopy,1.,opening);
    base*=1.-.22*putting;
    base*=mix(vec3(1.),vec3(.72,1.26,1.21),crossing*(1.-canopy));
  }
  if(tenthHole>.5){
    base*=1.-.25*putting;
    vec2 crossing=vec2(q.x+1.4,dTee-112.);
    float road=1.-smoothstep(1.35,1.62,abs(crossing.y+.12*crossing.x+2.*sin(.084*q.x)));
    base=mix(base,vec3(.184,.162,.118)*(1.+.29*grain),road*smoothstep(3.,6.,vShore.x));
  }
  if(ninthHole>.5){
    float verge=smoothstep(23.,30.,q.x+noise*3.)*smoothstep(267.,302.,dTee)*(1.-smoothstep(355.,381.,dTee));
    float shadow=smoothstep(7.,9.,vShore.x+.7*(dTee-318.)+grain);
    canopy*=1.-.93*verge*(1.-shadow);
    base*=1.-.35*putting-.19*apron;
    float valley=smoothstep(113.,210.,dTee)*(1.-smoothstep(381.,412.,dTee));
    base*=1.+valley*.34;
  }
  if(fifthHole>.5){
    float standShadow=smoothstep(2.4,3.2,-rel.y+.63*rel.x+.62*noise);
    float outline=1.-smoothstep(4.4,6.,abs(rel.x+.4));
    float onBank=smoothstep(5.,9.,-rel.y+.21*rel.x);
    canopy*=1.-.72*standShadow*outline*onBank;
    base*=mix(vec3(.85,1.,.91),vec3(.53,.65,.5),putting+.39*apron);
    base*=1.-.31*(1.-smoothstep(7.,15.,dTee));
  }
  if(sixthHole>.5){
    float firstPad=1.-smoothstep(18.,21.,dTee+noise*4.+q.x*.4);
    float sideShade=1.-smoothstep(5.,63.,dTee);
    canopy=mix(canopy,.105+.14*smoothstep(-3.,.5,q.x)*(1.-smoothstep(5.,12.,dTee)),firstPad);
    base*=mix(vec3(1.),vec3(.62,1.15,1.05),firstPad);
    float secondPad=smoothstep(9.,10.,dTee)*(1.-smoothstep(17.,18.,dTee))*(1.-smoothstep(2.6,2.8,abs(q.x)));
    base=mix(base,vec3(.155,.195,.048),secondPad);
    float sunlit=1.-smoothstep(9.,18.,abs(q.x-.14*dTee));
    canopy=max(canopy,sunlit*(1.-sideShade)*.82);
    base*=1.-.44*putting;
    float face=1.-smoothstep(1.3,4.2,vShore.x+noise*1.75);
    vec3 granite=texture2D(rocks,vec2(q.x*.14-q.y*.061,vTerrain.y*.101)).rgb;
    float ledge=clamp(1.+4.35*(granite.g-.375)+1.8*noise+3.1*broad,.12,1.78);
    base=mix(base,vec3(.54,.477,.372)*ledge,face);
  }
  if(seventhHole>.5){
    float wild=smoothstep(3.7,5.4,-q.x+broad*3.)*smoothstep(2.,9.,dTee)*(1.-smoothstep(64.,87.,dTee));
    float bank=wild*smoothstep(.0,.64,path)*smoothstep(1.,3.,trap);
    float grainy=clamp(1.+2.4*broad+2.2*noise+1.4*grain+3.2*mottling,.2,2.);
    base=mix(base,vec3(.321,.276,.078)*grainy,bank);
    base*=1.-.23*putting-.51*apron-.24*tee;
    float shore=1.-smoothstep(1.,4.6,vShore.x+4.*noise);
    base=mix(base,stone*stone*2.54,shore);
    float galleryShadow=smoothstep(51.,69.,dTee)*(1.-smoothstep(77.,85.,dTee+q.x*.17));
    canopy*=1.-galleryShadow*.68;
  }
  if(eighthHole>.5){
    base*=1.-.18*putting-.21*tee;
    float teeShade=1.-smoothstep(62.,114.,dTee);
    float treeLine=1.-smoothstep(-1.,10.,q.x+2.*noise+9.*broad);
    canopy*=1.-.64*teeShade*treeLine;
    float bank=smoothstep(.15,2.2,vShore.x)*(1.-smoothstep(3.,6.2,vShore.x+8.*broad));
    base=mix(base,vec3(.411,.336,.131)*(1.+3.2*noise+2.1*grain),bank);
    float rock=1.-smoothstep(-1.,2.6,vShore.x+4.*noise);
    base=mix(base,stone*stone*.71,rock);
    float clearing=smoothstep(10.,15.,-rel.x+rel.y*.29+broad);
    canopy*=1.-.72*clearing*smoothstep(327.,357.,dTee);
  }
  if(aerial>.5){
    float tentShade=smoothstep(12.,13.2,rel.y+rel.x*.24+.4*noise)*smoothstep(-11.,-10.,rel.x-.29*rel.y);
    canopy*=1.-tentShade*.91;
    float nextTee=1.-smoothstep(8.7,9.3,max(abs(rel.x+11.-.135*rel.y),abs(rel.y+25.)*1.3));
    base=mix(base,vec3(.169,.223,.068),nextTee);
    base*=mix(vec3(.68,.79,.56),vec3(1.09,1.12,1.25),putting);
    base*=mix(vec3(1.),vec3(1.18,1.22,1.38),1.-band(trap,0.));
    float broken=grain*3.+noise*2.+mottling*2.1;
    float fringe=smoothstep(.6,3.9,vShore.x+1.86*broken);
    float scree=1.-smoothstep(-2.,1.6,vShore.x+broken);
    vec3 bank=vec3(.245,.23,.118)*max(.29,1.+broken*1.49);
    vec3 cliff=vec3(.36,.318,.231)*max(.24,1.+4.2*(stone.r-.39)+2.8*grain);
    base=mix(mix(bank,cliff,scree),base,fringe);
  }else if(peninsula>.5){
    float standShade=smoothstep(-3.6,-2.3,rel.x-.76*rel.y+noise*1.7)*smoothstep(.8,3.1,rel.y);
    float teeShade=smoothstep(-3.3,.84,q.x+.085*dTee+noise*1.5);
    float bands=max(1.-smoothstep(1.02,1.3,abs(dTee-5.3)),1.-smoothstep(3.9,4.2,abs(dTee-17.)));
    float shadow=mix(max(teeShade,bands)*.93,standShade*.94,smoothstep(26.,46.,dTee));
    canopy*=1.-max(shadow,.79*(1.-smoothstep(.37,.79,abs(rel.y+rel.x*.34+4.38))));
    base*=mix(vec3(1.32,1.42,1.31),vec3(.69,.72,.68),putting);
    // Small exposed patches where previous irons clipped the tee.
    if(dist<28.&&abs(q.x)<1.2&&abs(q.y)<1.2){
      vec2 p=q*vec2(6.7,5.1);
      vec2 cell=floor(p);
      float seed=fract(sin(dot(cell,vec2(73.83,42.21)))*7124.27);
      vec2 point=fract(p)-.5+.27*vec2(sin(seed*38.),cos(seed*22.));
      point.x+=point.y*(seed-.5);
      float divot=(1.-smoothstep(.15,.31,length(point*vec2(2.41,1.))+noise))*
        smoothstep(.36,.51,seed)*(1.-smoothstep(.69,1.1,length(q)));
      base=mix(base,vec3(.076,.033,.021)*(1.+grain*3.),divot);
    }
    float shore=1.-smoothstep(.18,4.6,vShore.x+9.*noise);
    base=mix(base,stone*stone*1.49,shore);
  }
  float grazing=smoothstep(.14,.39,normalize(cameraPosition-vTerrain).y);
  base*=1.-tee*.12*grazing;
  base*=mix(vec3(.14,.165,.27),vec3(1.),clamp(canopy,0.,1.));
  base*=1.+.31*grain+.25*noise;
  vec2 grassCell=floor(q*565.);
  vec3 p3=fract(grassCell.xyx*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  float fleck=fract((p3.x+p3.y)*p3.z);
  base*=1.+(fleck-.5)*(.18-.11*putting+firstHole*tee*.17)*(1.-smoothstep(4.,15.+firstHole*tee*16.,dist));
  // Ground the ball when the chase camera is outside the near shadow map.
  vec2 ballOffset=q-ball.xz;
  vec2 axis=normalize(lightDir.xz);
  float castDist=length(vec2(.44*dot(ballOffset,axis),dot(ballOffset,vec2(-axis.y,axis.x))));
  float contact=(1.-smoothstep(.016,.052,castDist))*(1.-smoothstep(.035,.17,abs(vTerrain.y-ball.y)));
  base*=1.-.76*contact;
  float d=length(rel);
  base=mix(base,vec3(.007),1.-smoothstep(.044,.057,d));
  base*=1.-.68*exp(-pow(length(q-ball.xz)/.042,2.))*(1.-smoothstep(.03,.25,abs(vTerrain.y-ball.y)));
  if(showGrid>.001 && green<1.5) {
    vec2 line=mix(rel,local,firstHole)/.9144;
    if(eighteenthHole>.5)line=vec2(dot(line,vec2(.833,-.554)),dot(line,vec2(.554,.833)));
    vec2 slope=normalize((vec4(vNormal,0.)*viewMatrix).xyz).xz;
    vec3 ink=mix(vec3(.82,.85,.72),vec3(.85,.42,.11),smoothstep(.055,.095,length(slope)));
    float lines=gridLine(line,.006);
    vec2 shift=abs(fract(line-fract(clock*.5)*sign(slope))-.5);
    vec2 crosshair=abs(fract(line-.5)-.5);
    float dots=1.-smoothstep(.015,.032+length(fwidth(line))*.3,
      min(length(vec2(shift.x,crosshair.y)),length(vec2(shift.y,crosshair.x))));
    base=mix(base,ink,showGrid*(1.-smoothstep(0.,1.5,green))*(lines*.16+dots*(.45-.34*thirteenthHole-.34*fourteenthHole-.34*fifteenthHole-.34*sixteenthHole-.28*eighteenthHole)));
  }
  diffuseColor.rgb=base;
`

export function terrain(scene,c,shade) {
  const mat=new T.MeshLambertMaterial()
  const state={
    turf:{value:texture('turf.webp',false)},sand:{value:texture('sand.webp',false)},
    rocks:{value:texture('rock.webp',false)},shade:{value:shade.map},
    shadeSize:{value:shade.size},shadeOffset:{value:shade.offset},
    fourthHole:{value:Number(c.number===4)},fifthHole:{value:Number(c.number===5)},ninthHole:{value:Number(c.number===9)},tenthHole:{value:Number(c.number===10)},
    sixthHole:{value:Number(c.number===6)},seventhHole:{value:Number(c.number===7)},eighthHole:{value:Number(c.number===8)},peninsula:{value:Number(c.number===17)},aerial:{value:Number(!!c.aerial)},
    thirdHole:{value:Number(c.number===3)},eleventhHole:{value:Number(c.number===11)},twelfthHole:{value:Number(c.number===12)},thirteenthHole:{value:Number(c.number===13)},fourteenthHole:{value:Number(c.number===14)},
    fifteenthHole:{value:Number(c.number===15)},sixteenthHole:{value:Number(c.number===16)},eighteenthHole:{value:Number(c.number===18)},
    firstHole:{value:Number(c.number===1)},secondHole:{value:Number(c.number===2)},lightDir:{value:c.sun.clone()},
    cup:{value:c.pin},ball:{value:c.tee.clone()},showGrid:{value:0},clock:{value:0}
  }
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,state)
    shader.vertexShader='attribute vec4 zones; attribute vec2 bank;\n'+varyings+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nvAreas=zones;vTerrain=position;vShore=bank;')
    shader.fragmentShader=varyings+helpers+shader.fragmentShader.replace('#include <map_fragment>',terrainColor)
  }
  const {geom,cols,rows}=surfaceMesh(c)
  cullGrid(mesh(scene,geom,mat,0,0,0,false),cols,rows)
  return state
}

export function shadeMap(course) {
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=2048
  const size=new T.Vector2(170+Math.abs(course.turn),course.length+160)
  const offset=new T.Vector2(Math.min(course.turn,0)-85,-course.length-90)
  const g=canvas.getContext('2d')
  g.fillStyle='white'
  g.fillRect(0,0,canvas.width,canvas.height)
  g.scale(canvas.width/size.x,canvas.height/size.y)
  g.translate(-offset.x,-offset.y)
  const map=new T.CanvasTexture(canvas)
  const rng=random(7919*course.number)
  function shadow(x,z,h,w) {
    g.save()
    const dir=course.sun, dist=h/dir.y
    g.translate(x,z)
    g.rotate(Math.atan2(-dir.z,-dir.x))
    const tree=h>3
    if(!tree){
      g.fillStyle='rgba(0,0,0,.49)'
      g.beginPath()
      g.ellipse(dist*.44,0,dist*.48,w*.55,0,0,2*Math.PI)
      g.fill()
    }else{
      // Project clusters rather than one dark symmetric spot per tree.
      g.fillStyle='rgba(0,0,0,.38)'
      g.fillRect(0,-h*.009,dist*.72,h*.018)
      g.translate(dist*.715,0)
      g.scale(dist*.31+w*.34,w)
      for(let i=0;i<13;i++){
        const angle=i*2.4,radius=.72*Math.sqrt(i/13)
        const size=.36+rng()*.21
        const dx=Math.cos(angle)*radius,dy=Math.sin(angle)*radius
        const gradient=g.createRadialGradient(dx,dy,0,dx,dy,size)
        gradient.addColorStop(0,'rgba(0,0,0,.66)')
        gradient.addColorStop(.66,'rgba(0,0,0,.56)')
        gradient.addColorStop(1,'rgba(0,0,0,0)')
        g.fillStyle=gradient
        g.fillRect(dx-size,dy-size,2*size,2*size)
      }
    }
    g.restore()
  }
  return {map,size,offset,shadow}
}
