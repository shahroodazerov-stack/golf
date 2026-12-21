import {cullGrid} from './visibility.js'
import * as T from 'three'
import { random } from '../game/course.js'
import { mesh, texture } from './common.js'
import { teeColor, teeRough } from './first-tee.js'
import { approachColor, firstGrid } from './first-turf.js'


export function surfaceMesh(course) {
  // Dense samples across sand lips, tee boxes and the putting surface.
  // Columns follow each dogleg so extra precision stays near the player.
  const cols=[],rows=[]
  const sixth=course.number===6
  const eighth=course.number===8
  // The ninth survey looks obliquely across the woods beyond the stand.
  // Carry that inland slope past the far corner of the water plane.
  if(course.number===9)for(let x=-697;x< -187;x+=17)cols.push(x)
  for(let x=-187;x<189;){
    cols.push(x)
    const dense=Math.abs(x)<9||sixth&&x>-34&&x<-11||course.number===3&&x>34&&x<47
    x+=dense?.34:Math.abs(x)<34?.52:Math.abs(x)<68?1.35:6
  }
  for(let d=-93;d<course.length+(course.number===9?198:138);){
    if(eighth&&d>=241.8&&d<242.8){
      for(let i=-8;i<=8;i++)rows.push(242.3+.058*i)
      d=243
    }
    rows.push(d)
    const dense=d<14||course.number===14&&d>232&&d<267||course.number===13&&d>232&&d<321||course.number===16&&d>220&&d<302||course.number===3&&d>242&&d<285||course.number===2&&d>235&&d<311||d>course.length-28||sixth&&d>240&&d<304||eighth&&d>203&&d<339
    if(d<-8||d>course.length+32)d+=course.number===9&&d>0?(d<600?1.12:2.7):3.6
    else d+=dense?.32:.74
  }
  const n=cols.length*rows.length, xyz=new Float32Array(n*3), cut=new Float32Array(n*4)
  const coast=new Float32Array(n*2),indices=[]
  let i=0
  for(const row of rows) {
    const cx=course.center(Math.min(row,course.length))
    // Follow the diagonal rim rather than cutting triangles across
    // the steep drop. Ramp back into the regular grid on both sides.
    const lip=eighth?Math.max(0,1-Math.abs(row-242.3)/37):0
    for(let j=0;j<cols.length;j++,i++) {
      const x=cols[j]+cx
      let d=row
      if(lip&&Math.abs(x)<46){
        const edge=course.shelfEdge(x)
        const offset=edge+.1*Math.cos(.14*edge)-242.3
        d+=offset*lip*Math.min(1,(46-Math.abs(x))/18)
      }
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
uniform float chipExposure;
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
uniform float pinShade;
uniform vec3 fly;
uniform float seventhHole;
uniform float eighthHole;
uniform float peninsula;
uniform float aerial;
uniform vec3 lightDir;
uniform vec3 cup;
uniform vec2 gridForward;
uniform vec2 shadeSize;
uniform vec2 shadeOffset;
uniform float clock;
uniform vec3 ball;
uniform float rollShadow;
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
  float rim=smoothstep(4.92,5.24,dTee);
  canopy=mix(canopy,1.-rim*.46,localTee*opening);
  if(firstHole>.5){
    float groundShadow=canopy;
    ${teeColor}
    float alley=smoothstep(36.,52.,dTee)*(1.-smoothstep(73.,93.,dTee));
    float lightBand=sin(.568*dTee-.27*q.x+2.1*mottling+grain);
    canopy=mix(canopy,.056+.93*smoothstep(.22,.63,lightBand),alley*(1.-smoothstep(3.,5.1,abs(q.x))));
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
    ${approachColor}
  }
  if(secondHole>.5){
    // The low sun grazes the second fairway between shadowed groves.
    float bank=smoothstep(119.,210.,dTee)*(1.-smoothstep(311.,351.,dTee));
    float lane=smoothstep(-40.,-31.,q.x+noise*5.)*(1.-smoothstep(-2.,6.,q.x+6.*broad));
    float lip=1.-band(trap,.03);
    canopy=mix(canopy,max(canopy*.78,min(1.,.17+.81*lane+.8*lip)),bank);
    float gleam=1.-smoothstep(12.,45.,abs(q.x+21.)+abs(dTee-210.)*.71);
    float run=smoothstep(213.,258.,dTee)*(1.-smoothstep(272.,285.,dTee));
    float canopyEdge=smoothstep(-.5,5.,q.x+5.*broad);
    canopy*=1.-.42*bank*canopyEdge;
    float turfGrain=.731+.185*smoothstep(18.,46.,dist)+.37*gleam+.175*run+grain*1.2+noise*.86+mottling*.64;
    base*=mix(vec3(1.),mix(vec3(.94,1.,.89)*turfGrain,vec3(1.46),lip),bank);
    float clear=1.-smoothstep(11.,22.,length(rel)+broad*5.);
    canopy=mix(canopy,1.,clear);
    base*=1.-.13*clear;
    // The cut grass catches a pale reflection at grazing angles. As the
    // camera rises over the shelf the darker grain becomes visible.
    float incidence=max(0.,(cameraPosition.y-vTerrain.y)/dist);
    vec3 sheen=vec3(.544,.655,.488)+1.92*exp(-6.75*incidence);
    float nap=1.+smoothstep(.12,.48,incidence)*(2.66*grain+.84*noise+.49*blade);
    base*=mix(vec3(1.),sheen*nap,putting);
    base*=mix(vec3(1.),vec3(.68,.73,.61),clear*rough*band(green,1.2)*band(trap,.1));
    float approachGrass=smoothstep(12.,26.,rel.y)*(1.-smoothstep(42.,88.,rel.y));
    float dapple=.52+.38*sin(rel.x*.4+rel.y*.16+9.*broad);
    canopy=max(canopy,approachGrass*dapple);
    float row=1.-smoothstep(0.,1.9,abs(rel.y-34.)+.23*abs(rel.x+22.));
    base=mix(base,vec3(.19,.19,.077),row);
  }
  if(thirdHole>.5){
    float wiggle=noise*.68+5.32*broad+2.27*mottling;
    float teeShade=1.-smoothstep(13.,21.,dTee-q.x*1.87+wiggle);
    float gap=1.-smoothstep(-3.9,-3.3,q.x-dTee*.073+wiggle*.61);
    float pad=max(abs(q.x-2.36)-2.73,abs(dTee-15.71)-3.81);
    base=mix(base,vec3(.138,.193,.039)*(1.+noise+.9*grain),1.-band(pad,0.));
    float straw=gap*smoothstep(5.,8.,dTee)*(1.-smoothstep(25.,35.,dTee));
    base=mix(base,vec3(.58,.449,.144)*(1.+3.9*noise+2.17*grain),straw);
    canopy=mix(canopy,.104+.896*gap,teeShade);
    float open=smoothstep(17.,25.,dTee)*(1.-smoothstep(51.,115.,dTee));
    canopy=max(canopy,open);
    float landing=smoothstep(151.,186.,dTee)*(1.-smoothstep(289.,316.,dTee));
    // Long shadows fall diagonally from the outer traps. A break
    // between two crowns lights a narrow strip across the wedge stance.
    float line=dTee-.478*(q.x+30.)+wiggle;
    float edge=242.+6.9*smoothstep(-35.,-20.,q.x)+.53*sin(.64*q.x);
    float lit=1.-smoothstep(edge-1.3,edge+1.4,line);
    float wedge=1.-smoothstep(1.5,3.28,abs(line-257.+.064*q.x+.548*sin(.134*q.x)));
    float taper=smoothstep(-71.,-51.,q.x)*(1.-smoothstep(-44.,-29.,q.x));
    float sun=max(lit,wedge*taper);
    float lower=1.-smoothstep(-28.,-7.,q.x);
    float strip=dTee+.187*q.x+.37*sin(.517*q.x)+wiggle;
    float nearest=1.-smoothstep(1.45,4.7,abs(strip-236.7));
    float far=1.-smoothstep(1.3,4.4,abs(strip-214.));
    sun*=1.-.93*max(nearest,far)*(1.-lower)*(1.-smoothstep(14.,42.,q.x));
    float corner=1.-smoothstep(4.2,8.5,length((q-vec2(-17.,-205.))*vec2(.71,1.)));
    sun*=1.-.98*corner;
    float sandLight=1.-smoothstep(14.,18.,length((q-vec2(-8.,-248.))*vec2(1.41,1.)));
    sun=mix(sun,clamp(.068+1.73*sandLight+.52*sun,0.,1.),1.-band(trap,.14));
    float grass=smoothstep(-27.,-19.,q.x)*(1.-smoothstep(23.,43.,q.x));
    grass*=smoothstep(157.,169.,dTee)*(1.-smoothstep(188.,209.,dTee));
    base=mix(base,vec3(.449,.364,.116)*(1.+4.3*noise+2.7*grain),grass*rough);
    float lane=smoothstep(21.,39.,dTee)*(1.-smoothstep(100.,148.,dTee));
    base*=1.+.66*lane;
    base*=mix(vec3(1.),vec3(1.27,1.34,1.31),teeShade*(1.-gap));
    float shoulder=smoothstep(214.,240.,dTee)*(1.-smoothstep(252.,276.,dTee));
    base*=1.+.36*rough*shoulder;
    canopy=mix(canopy,.012+.78*sun,landing);
    base*=mix(vec3(1.),vec3(.94,1.02,.89),landing);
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
    float inlet=1.-smoothstep(281.,324.,dTee);
    float bankShade=smoothstep(166.,239.,dTee)*(1.-smoothstep(294.,356.,dTee));
    float lightPool=1.-smoothstep(2.,29.,abs(q.x+13.-.34*(dTee-270.)));
    base*=mix(vec3(1.),vec3(.634,.674,.502)+.203*lightPool,bankShade);
    float walk=smoothstep(.6,8.,q.x)*(1.-smoothstep(21.,28.,q.x));
    base*=1.+(.17+.291*rough*walk)*bankShade;
    canopy=max(canopy,.944*bankShade);
    base*=1.+(.61*grain+.55*blade+.73*noise+.71*mottling)*inlet;
    base*=mix(vec3(1.),vec3(.815,.856,.91)*(1.+.25*grain+.52*broad),inlet);
    base=mix(base,vec3(.273,.274,.22)*(1.+1.96*grain+.31*noise),rocks*.67*inlet);
  }
  if(sixteenthHole>.5){
    float shadeLine=q.x-.24*dTee+.63+mottling+noise;
    float teeShade=smoothstep(-1.81,-1.52,shadeLine)*(1.-smoothstep(0.,1.04,shadeLine-1.3));
    canopy=mix(canopy,1.-.84*teeShade,1.-smoothstep(8.,15.,dTee));
    // A broad cast shadow covers the fairway below the bunkers.
    // Light reaches the grass through a narrow break in the branches
    // and again across the slope near the bottom of the dogleg.
    float bank=smoothstep(160.,221.,dTee)*(1.-smoothstep(314.,333.,dTee));
    float bough=sin(.67*dTee+.426*q.x)+.68*sin(1.11*dTee-.93*q.x+1.29*sin(.73*dTee));
    bough+=.38*sin(1.82*q.x+.89*dTee+3.*mottling)+.24*sin(3.15*q.x-.94*dTee);
    float curl=9.*broad+6.8*mottling+.49*noise+.52*bough;
    float x=q.x+.75*curl;
    float d=dTee+.71*curl;
    float edge=smoothstep(1.8,6.5,x+1.15*curl);
    float upper=1.-smoothstep(256.7,259.4,d-.06*x+.42*sin(.38*x));
    float branch=1.-smoothstep(1.2,3.3,abs(d-247.-.26*x-.47*sin(.51*x)));
    upper*=1.-.93*max(.67*edge,branch*smoothstep(-5.,2.,x));
    float dapples=(1.-smoothstep(.77,2.91,abs(d-269.99+.47*sin(.55*x)+.71*bough+.19*x)))*(1.-smoothstep(-3.,8.6,x));
    float rim=smoothstep(276.1,283.4,d-.74*x)*(1.-smoothstep(295.8,300.1,d-.13*x));
    float lower=smoothstep(304.,308.,d-.33*x);
    float pine=1.-smoothstep(1.1,3.9,abs(d-315.-.49*(x-6.6)));
    lower*=1.-.86*pine*(1.-smoothstep(4.6,8.,x));
    float light=max(max(upper,dapples),max(rim,.83*lower));
    float boughShade=1.-smoothstep(.27,1.08,abs(d-258.24-.36*x-.26*bough));
    light*=1.-.74*boughShade*smoothstep(.1,4.8,x);
    float trees=smoothstep(6.,27.,x+curl);
    float park=smoothstep(32.,39.,x);
    light*=1.-.47*trees;
    float left=smoothstep(3.,26.,-x);
    float grove=smoothstep(289.,302.,d)*(1.-smoothstep(321.,353.,d));
    float bandShade=1.-smoothstep(.63,3.64,abs(d-301.-.27*x+curl));
    light*=1.-grove*left*(.34+.55*bandShade);
    light=max(light,.65*left*(1.-smoothstep(280.,289.,d)));
    float trunk=1.-smoothstep(.21,.69,abs(dTee-316.5-.43*(q.x-6.91)));
    light*=1.-.89*trunk*(1.-smoothstep(5.87,7.12,x));
    light=max(light,.56*park*(1.-.61*branch)*(1.-.49*smoothstep(297.,322.,d)));
    float fanShade=smoothstep(24.,31.,x)*(1.-smoothstep(39.,44.,x));
    light*=1.-.67*fanShade*(1.-smoothstep(254.,263.,d))*(1.-canopy);
    base=mix(base,vec3(.201,.152,.082)*(1.+2.43*mottling+2.1*noise),bank*park*band(path,.21)*band(trap,.18));
    base=mix(base,vec3(.106,.095,.094)*(1.+grain),bank*park*(1.-band(path,.21)));
    float curve=dTee-240.5;
    float sandSun=1.-smoothstep(14.9,15.6,q.x+.17*curl+.12*curve-.122*curve*curve-8.7*smoothstep(22.,25.,q.x));
    float sand=(1.-smoothstep(-.5,.78,trap))*(1.-smoothstep(243.,255.,d));
    light=mix(light,sandSun,sand);
    canopy=mix(canopy,.022+.978*light,bank);
    vec3 grass=mix(vec3(1.31,2.13,2.4),vec3(1.63,1.81,1.46),light);
    grass*=1.+rough*.17;
    grass*=1.+.31*rim;
    float blades=smoothstep(293.,300.,d)*(1.-smoothstep(311.,318.,d));
    grass*=1.+blades*(2.94*grain+1.34*noise+.85*mottling);
    grass*=1.-.57*smoothstep(12.,30.,cameraPosition.y);
    grass*=1.-.15*trees;
    base*=mix(vec3(1.),mix(grass,vec3(1.19,1.31,1.49),sand),bank);
    float bunkerShade=(1.-band(trap,.1))*smoothstep(313.,326.,d)*(1.-smoothstep(338.,350.,d));
    canopy=mix(canopy,.086+.46*smoothstep(5.,12.,-x+.045*d),bunkerShade);
    base*=mix(vec3(1.),vec3(1.28,1.52,1.63),bunkerShade);
    float apron=smoothstep(19.,29.,length(rel));
    float stand=smoothstep(6.,13.,.84*rel.x+.543*rel.y+.7*broad);
    canopy=mix(.97-.76*stand,canopy,apron);
    base*=mix(vec3(1.1,1.15,1.),vec3(.91,.9,.79),putting);
  }
  if(fifteenthHole>.5){
    float edge=smoothstep(13.,21.,abs(rel.x+1.47+noise));
    float bunkerShade=smoothstep(13.,21.,rel.x+1.62*broad+.57*grain);
    float pad=1.-smoothstep(27.,112.,dTee);
    base*=mix(vec3(1.),vec3(.79,.745,.75),pad);
    float landing=smoothstep(203.,245.,dTee)*(1.-smoothstep(302.,338.,dTee));
    float hollow=smoothstep(261.,279.,dTee)*(1.-smoothstep(296.,310.,dTee));
    float cover=(1.-smoothstep(2.,14.,abs(q.x))) * hollow;
    float scuff=1.54*noise+.67*mottling+.65*grain;
    base*=mix(vec3(1.),vec3(.99,1.03,.92),landing);
    base*=1.+.48*scuff*landing;
    float roughness=smoothstep(.6,3.,green);
    base*=1.+(.47*grain+.76*noise+.73*mottling)*roughness;
    float shadeNearGreen=1.-smoothstep(17.,53.,length(rel));
    canopy=mix(.98,.29,bunkerShade*shadeNearGreen)*(1.-.34*cover);
    canopy*=1.-.4*edge*smoothstep(268.,321.,dTee);
    float woods=smoothstep(18.,24.,-q.x+1.26*noise);
    float shelf=smoothstep(302.,313.,dTee)*(1.-smoothstep(322.,344.,dTee));
    base*=1.+.18*shelf;
    float teeShade=1.-smoothstep(2.1,3.4,dTee+.33*q.x);
    float shoulder=smoothstep(5.,9.,abs(q.x))*pad;
    float edgeShade=(1.-smoothstep(4.,16.,dTee))*smoothstep(1.6,3.7,abs(q.x));
    canopy*=1.-.39*edgeShade;
    float branch=smoothstep(17.9,24.,-q.x+.51*broad);
    float grove=branch*smoothstep(226.,251.,dTee)*(1.-smoothstep(297.,320.,dTee));
    canopy*=1.-.38*grove;
    float sand=1.-band(trap,0.);
    base*=1.+.17*grove*sand;
    float backlit=smoothstep(2.58,5.1,cameraPosition.y-cup.y)*smoothstep(334.,356.,dTee);
    base*=1.-.42*backlit;
    base*=1.+(.28-.27*teeShade)*pad+.65*shoulder;
    canopy*=1.-.33*woods*landing;
    float roofShade=smoothstep(9.3,17.4,-q.x+.092*(dTee-308.));
    canopy=mix(canopy,1.-.46*roofShade,smoothstep(293.,317.,dTee)*(1.-smoothstep(328.,349.,dTee)));
    base*=mix(vec3(1.),vec3(1.38,1.44,1.48),sand*landing);
    base*=mix(vec3(1.17,1.18,1.16),vec3(.93,.998,.89),putting);
  }
  if(fourteenthHole>.5){
    vec2 uv=vec2(.889*rel.x+.458*rel.y,.458*rel.x-.889*rel.y);
    float shortGrass=1.-smoothstep(16.,28.,length(uv));
    float branch=uv.y+8.42-.28*uv.x+1.92*broad+.34*noise;
    float canopyEdge=(1.-smoothstep(1.03,2.36,abs(branch)))*(1.-smoothstep(2.1,9.7,uv.x));
    float farShade=(1.-smoothstep(.5,2.47,abs(branch-12.2+2.66*broad)))*.72;
    canopy=mix(max(.81,canopy),1.-max(.84*canopyEdge,farShade),shortGrass);
    base*=mix(vec3(1.17,1.16,.97),vec3(.77,.79,.76),putting);
    float shade=1.-smoothstep(2.6,8.4,dTee+.22*q.x);
    float outside=smoothstep(4.9,8.2,abs(q.x+.121*dTee));
    float slope=smoothstep(219.,281.,dTee)*(1.-smoothstep(427.,446.,dTee));
    float inside=smoothstep(310.,360.,dTee)*(1.-smoothstep(404.,425.,dTee));
    float branchShade=1.-smoothstep(.86,3.1,abs(q.x-.67*(dTee-404.)-106.+7.3*broad+2.*noise));
    float textureWeight=1.73*mottling+.52*noise+.93*grain;
    float corner=smoothstep(151.,206.,dTee)*(1.-smoothstep(307.,379.,dTee));
    float apronShade=smoothstep(11.,24.,q.x)*smoothstep(269.,277.,dTee)*(1.-smoothstep(284.,296.,dTee));
    float sand=mix(.38,1.,smoothstep(.01,.8,trap));
    base*=mix(vec3(1.),vec3(1.06,1.067,1.087),corner*sand);
    canopy*=1.-.89*apronShade;
    base*=mix(vec3(1.),vec3(.76,.776,.957),apronShade*(1.-sand));
    base*=mix(vec3(1.),vec3(.785,.86,.884),slope);
    base*=1.+textureWeight*(1.-shortGrass);
    base*=mix(vec3(1.),vec3(.53,.57,.55),shade*outside);
    float grassEdge=smoothstep(437.27,437.68,dTee+.49*(q.x-131.)+.087*noise+.13*broad);
    float left=smoothstep(125.,128.,q.x)*(1.-smoothstep(133.,138.,q.x));
    float crown=smoothstep(377.,391.,dTee)*(1.-smoothstep(419.,432.,dTee));
    float gap=abs(dTee+.63*q.x-482.46+1.94*broad+.64*noise);
    float leafShade=1.-smoothstep(3.5,9.3,gap);
    float farShadeLine=1.-smoothstep(.84,3.,abs(gap-10.44+3.1*mottling));
    float branches=max(leafShade,farShadeLine*.73);
    float treeShade=crown*branches*(1.-smoothstep(7.,14.,abs(q.x-.33*(dTee-412.)-110.)));
    base*=1.-.63*left*grassEdge*(1.-smoothstep(440.,444.,dTee));
    base*=mix(vec3(1.),vec3(.686,.702,.757),1.-smoothstep(1.8,5.1,dTee));
    canopy*=1.-max(treeShade*.88,inside*branchShade*.87);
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
    // The tightly mown strip is in shade at the first landing.
    // The following rise catches the sun below the grandstand.
    float landing=smoothstep(164.,239.,dTee)*(1.-smoothstep(338.,377.,dTee));
    float lane=1.-smoothstep(.06,.19,path);
    float sandMask=1.-smoothstep(-.19,.24,trap);
    float reach=dTee-.15*q.x+8.*broad;
    float run=.72*smoothstep(282.,328.,reach)+.28*smoothstep(274.,308.,reach);
    float flank=smoothstep(33.,55.,q.x+17.*broad);
    float scrub=rough*flank*landing;
    vec3 turf=mix(vec3(.387,.506,.435),vec3(1.37,1.57,1.42),run);
    turf*=1.+.82*mottling+.31*noise+.49*grain;
    base*=mix(mix(vec3(.78,.84,.81),vec3(1.),nearGreen),turf,landing);
    base=mix(base,vec3(.09,.075,.029)*(1.+1.64*broad+1.9*mottling+.79*noise),scrub*(1.-smoothstep(56.,86.,q.x+19.*broad)));
    base=mix(base,vec3(.083,.073,.057)*(1.+.61*grain+.4*noise),lane*(1.-nearGreen));
    float rope=smoothstep(-12.,1.,q.x+7.*broad);
    float daylight=mix(.54,.98,rope)*(1.-.79*smoothstep(46.,72.,q.x+8.*broad+.81*(dTee-341.)));
    canopy=mix(canopy,daylight,landing*(1.-sandMask));
    float yard=1.-smoothstep(14.,59.,dTee);
    float corner=smoothstep(2.45,3.71,abs(q.x+.04*dTee)+.16*noise);
    canopy*=1.-.59*yard*corner;
    // The high side of each pot bunker shades the back of the sand.
    float sweep=dTee-1.6*broad;
    float lip=mix(268.67,282.86,smoothstep(275.,278.,dTee));
    lip=mix(lip,300.27,smoothstep(291.,293.,dTee));
    float arc=.047*pow(abs(q.x-43.),2.);
    float sun=1.-smoothstep(lip-.39,lip+.46,sweep+.042*q.x-1.93-arc);
    float back=(1.-sun)*smoothstep(22.,33.,q.x);
    vec3 damp=mix(vec3(.54,.572,.547),vec3(.257,.344,.347),back);
    base=mix(base,damp*(1.+.93*(sandgrain.g-.45)+.28*grain),landing*sandMask);
    canopy=mix(canopy,1.-.86*back,landing*sandMask);
    float crossing=1.-smoothstep(1.01,1.11,abs(dTee-6.49-.115*q.x));
    base=mix(base,vec3(.19,.172,.137)*(1.+grain),crossing);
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
    float ledge=smoothstep(140.,256.,dTee)*(1.-smoothstep(326.,376.,dTee));
    base*=mix(vec3(.79,.81,.76),vec3(.539,.672,.59),ledge);
    // The low shaft of sun picks out the close cut in front of the tee.
    vec2 front=vec2(q.x+4.39-.036*dTee,dTee-10.36);
    float pad=1.-smoothstep(.96,1.03,length(front/vec2(2.73,6.98)));
    base=mix(base,vec3(.209,.245,.061)*(1.+noise+grain+.94*blade+broad),pad);
    float wild=smoothstep(268.,284.,dTee)*(1.-smoothstep(331.,357.,dTee))*band(path,.3)*band(trap,.31);
    float rim=smoothstep(.9,1.05,cut+.09*blade);
    base*=1.-.29*wild*rim;
    base*=1.-.137*ledge*(1.-smoothstep(284.,301.,dTee));
    float sunlit=smoothstep(268.,315.,dTee)*(1.-smoothstep(343.,394.,dTee));
    base*=mix(vec3(1.),vec3(1.392,1.274,1.25),sunlit);
    base*=1.+.71*wild*(mottling+blade+grain);
    vec2 crossing=vec2(q.x+1.4,dTee-112.);
    float road=1.-smoothstep(1.35,1.62,abs(crossing.y+.12*crossing.x+2.*sin(.084*q.x)));
    base=mix(base,vec3(.184,.162,.118)*(1.+.29*grain),road*smoothstep(3.,6.,vShore.x));
  }
  if(ninthHole>.5){
    // Patchy grass and a narrow band of shade where the bank meets
    // the right rough. Keep the sand colour distinct below the rim.
    float verge=smoothstep(29.,29.84,q.x+noise*2.)*smoothstep(310.,314.,dTee)*(1.-smoothstep(318.1,318.51,dTee+.09*(q.x-31.)+noise));
    float shadow=smoothstep(6.,8.,vShore.x+.33*(318.-dTee)+.42*grain);

    base*=1.-.35*putting-.19*apron;
    float valley=smoothstep(139.,225.,dTee)*(1.-smoothstep(395.,424.,dTee));
    vec3 bank=mix(vec3(.48,.59,.43),vec3(.92,.98,.72),smoothstep(267.,298.,dTee+4.*broad));
    float bankShade=smoothstep(1.8,3.,cut+grain*.3)*(1.-smoothstep(4.,8.,cut));
    bank*=1.-.21*bankShade;
    bank*=1.+.23*smoothstep(323.,347.,dTee);
    bank*=1.-.23*smoothstep(307.,323.,dTee)*(1.-smoothstep(323.,347.,dTee));
    float margin=smoothstep(1.8,3.9,cut)*(1.-smoothstep(5.,8.,vShore.x+6.*broad));
    bank=mix(bank,vec3(1.34,.99,.78),.87*margin);
    canopy=max(canopy,.73*margin);
    canopy*=1.-.98*verge*(1.-shadow);
    float lee=smoothstep(1.,3.,vShore.x)*(1.-smoothstep(4.,7.,vShore.x));
    base=mix(base,vec3(.079,.109,.017)*(1.+2.7*grain+1.76*mottling),lee*valley*.82);
    bank*=1.+.56*noise+.62*grain+.91*mottling+1.2*broad;
    base*=mix(vec3(1.),bank,valley*band(trap,0.)*smoothstep(-1.,3.,vShore.x));
    base*=1.-.26*valley*(1.-band(trap,0.));
    base*=1.+.38*(1.-smoothstep(-8.,-4.1,vShore.x));
    // The short collar sits inside the 1.2 m fringe. Beyond it the
    // scorer tower shades a drier shelf on the bluff.
    float end=smoothstep(409.,432.,dTee)*(1.-smoothstep(465.,483.,dTee));
    float collar=(1.-smoothstep(.42,.44,green))*band(green,0.);
    vec3 puttingGreen=vec3(.128,.164,.033)*(1.+.96*noise+.39*broad+.68*grain+.58*mottling);
    base=mix(base,puttingGreen,end*putting);
    base=mix(base,puttingGreen*vec3(.61,.68,.48)*(1.+2.1*grain),end*collar);
    float bluff=smoothstep(391.,427.,dTee);
    float shelf=smoothstep(456.1,457.2,dTee+.23*q.x-4.3+noise)*(1.-smoothstep(472.,475.,dTee+.16*q.x+2.*noise));
    base=mix(base,vec3(.34,.255,.121)*(1.+2.73*grain+1.46*noise+1.61*mottling),shelf*smoothstep(1.,4.,vShore.x));
    float bankShadow=1.-smoothstep(454.7,455.42,dTee+.29*broad);
    float turf=end*band(green,.42)*band(trap,0.)*smoothstep(1.,4.,vShore.x)*(1.-shelf);
    vec3 longer=mix(vec3(.063,.076,.01),vec3(.045,.059,.008),band(green,1.2));
    base=mix(base,longer*(1.+3.1*grain+2.51*noise+1.39*blade+1.73*mottling),turf*bankShadow);
    float tower=smoothstep(454.,457.,dTee)*(1.-smoothstep(462.,465.,dTee));
    canopy*=1.-.88*tower*(1.-smoothstep(1.34,1.5,abs(q.x-15.3+.081*(dTee-457.))));
    float horizon=smoothstep(471.,475.,dTee+.16*q.x)*smoothstep(2.,6.,vShore.x);
    // The adjacent fairway, twin traps and cart path are beyond the play area.
    float nearCut=length(vec2((q.x-6.-.31*(dTee-505.))/19.,(dTee-552.)/46.));
    float mown=1.-smoothstep(.994,1.,nearCut+noise*.043+.091*cos(.13*dTee+.13*q.x));
    vec3 course=mix(vec3(.113,.138,.026),vec3(.148,.181,.036),mown);
    float path=1.-smoothstep(.78,.89,abs(q.x+13.-.31*(dTee-495.)+1.23*cos(dTee*.142)+.31*noise));
    course=mix(course,vec3(.173,.151,.073),path);
    vec2 outer=vec2(q.x-6.-.21*(dTee-537.),dTee-552.);
    float traps=min(length((outer-vec2(3.,7.))*vec2(.19,.32)),length((outer-vec2(-9.,9.))*vec2(.23,.21)));
    course=mix(course,vec3(.524,.494,.421),1.-smoothstep(.78,.93,traps+.16*cos(outer.x)+.19*noise));
    base=mix(base,course*(1.+1.87*noise+1.74*broad+1.26*mottling),horizon);
    // Edge distance separates grass, fractured rock and the toe of
    // the cliff. Water height determines the wet sand and wash.
    float boulder=1.-smoothstep(-6.54,-4.97,vShore.x+1.75*noise);
    float cliff=1.-smoothstep(-1.2,1.67,vShore.x-8.1*noise-2.6*mottling);
    vec3 rock=vec3(.232,.188,.133)*(1.+5.41*(stone.g-.35)+2.32*grain);
    vec3 lip=vec3(.139,.139,.047)*(1.+2.72*grain+1.93*noise+1.31*mottling);
    vec3 sand=mix(vec3(.319,.287,.255),vec3(.531,.516,.464),smoothstep(.09,.53,vTerrain.y+31.+noise*1.91+1.48*mottling));
    sand*=1.+1.32*grain+.87*noise;
    float wash=vTerrain.y+31.-.049+.021*sin(clock*1.73+dTee*.152)+.017*sin(q.x*.27+dTee*.174)+.08*mottling;
    float swash=min(abs(wash),abs(wash-.11+.024*sin(clock*1.32+dTee*.211)));
    sand+=vec3(.094,.099,.124)*(1.-smoothstep(.002,.014,swash))*(1.+grain*2.79);
    base=mix(base,mix(lip,mix(rock,sand,boulder),cliff),bluff*(1.-smoothstep(1.75,7.1,vShore.x+noise)));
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
    float back=smoothstep(419.,450.,dTee);
    // The slender pole is less than two shadow texels across.
    // Widen its penumbra as the ray travels across the green.
    if(pinShade>.5){
      vec2 shadeAxis=-normalize(lightDir.xz);
      float a=dot(rel,shadeAxis);
      float b=dot(rel,vec2(-shadeAxis.y,shadeAxis.x));
      float blur=.011+max(.0,a)*.021+.62*fwidth(b);
      float span=2.31*length(lightDir.xz)/max(.08,lightDir.y);
      float weight=smoothstep(-.01,.01,a)*(1.-smoothstep(span-.13,span+.13,a));
      float shade=weight*(1.-smoothstep(.0,blur+.011,abs(b)));
      canopy*=1.-shade*min(.65,.012/blur);
    }
    float greenLight=1.-.23*putting;
    base*=mix(vec3(1.),vec3(1.003,1.18,.98)*greenLight,back);
    float paleSand=back*(1.-band(trap,0.));
    base*=mix(vec3(1.),vec3(1.32,1.26,1.19),paleSand);
    float endShade=smoothstep(12.5,13.52,rel.y+.024*rel.x+2.3*noise);
    canopy*=1.-.967*endShade*paleSand;
    float rim=back*apron;
    base*=mix(vec3(1.),vec3(.93,1.,.84),rim);
    float slope=smoothstep(210.,246.,dTee)*(1.-smoothstep(321.,371.,dTee));
    float fringe=slope*smoothstep(13.,23.,cut+grain*1.5+1.4*broad)*(1.-smoothstep(285.,316.,dTee));
    float stalks=clamp(1.+1.8*grain+1.5*noise+1.28*broad+2.87*mottling,.12,2.13);
    base=mix(base,vec3(.327,.286,.098)*stalks,fringe);
    float bankSand=slope*(1.-band(trap,0.));
    base*=mix(vec3(1.),mix(vec3(.73,.846,.67),vec3(1.15,1.18,1.05),rough),slope*(1.-bankSand)*(1.-fringe));
    base*=mix(vec3(1.),vec3(1.71,1.68,1.44),bankSand);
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
    float shelf=smoothstep(137.,183.,dTee)*(1.-smoothstep(263.,295.,dTee));
    float warm=clamp(1.+1.91*mottling+2.1*broad+.51*noise,.67,1.47);
    canopy=max(canopy,shelf*smoothstep(-19.,-15.,q.x));
    vec3 cutGrass=vec3(.093,.127,.021)*warm;
    cutGrass*=vec3(1.+dry*.4,1.,1.+dry*.34)*(1.+.26*grain);
    base=mix(base,cutGrass,shelf*(1.-rough));
    base=mix(base,vec3(.15,.112,.076)*(1.+.64*noise),shelf*(1.-band(path,.25)));
    float inland=smoothstep(37.,44.,-q.x+5.*broad);
    base=mix(base,vec3(.248,.197,.059)*clamp(1.+8.1*mottling+5.6*broad+2.7*noise,.58,1.91),inland*shelf*band(path,.22));
    float dryness=smoothstep(1.2,4.2,vShore.x)*(1.-smoothstep(4.,12.,vShore.x));
    base*=1.+dryness*vec3(.19,.12,.15);
    float teeShade=1.-smoothstep(62.,114.,dTee);
    float treeLine=1.-smoothstep(-1.,10.,q.x+2.*noise+9.*broad);
    canopy*=1.-.64*teeShade*treeLine;
    float bank=smoothstep(.15,2.2,vShore.x)*(1.-smoothstep(3.,6.2,vShore.x+8.*broad));
    base=mix(base,vec3(.411,.336,.131)*(1.+3.2*noise+2.1*grain),bank);
    float rock=1.-smoothstep(-1.,2.6,vShore.x+4.*noise);
    float farFace=max(smoothstep(272.,299.,dTee),smoothstep(21.,51.,q.x));
    vec3 crag=texture2D(rocks,vec2(q.x*.072+.033*q.y,.083*vTerrain.y)).rgb;
    float cavity=smoothstep(-14.,4.,vTerrain.y+33.*mottling+17.*noise);
    vec3 bluff=mix(stone*stone*.47,mix(vec3(.012,.015,.017),crag*crag*.43,cavity),farFace);
    bluff*=1.+4.2*mottling+2.8*noise;
    float rift=texture2D(rocks,q*.17+vec2(.16,.056)*vTerrain.y).g;
    float seam=smoothstep(.23,.57,rift+noise+mottling);
    bluff*=.59+seam*.76;
    base=mix(base,bluff,rock);
    float wall=smoothstep(254.,273.,dTee)*(1.-smoothstep(325.,354.,dTee));
    float castShade=1.-smoothstep(-1.6,2.75,vShore.x+7.*mottling+10.*noise);
    canopy*=1.-.83*wall*castShade;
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
    // World-space shadows follow the stand and the branches above
    // the apron. Measure the three bands across the pin and bunker.
    float lawnMask=1.-smoothstep(36.,58.,length(rel));
    float roughShade=1.-smoothstep(-1.,.55,trap);
    vec3 apronColor=mix(vec3(.866,.969,1.1),vec3(1.01,1.102,.921),putting);
    apronColor=mix(apronColor,vec3(1.49,1.44,1.41),roughShade);
    base*=mix(vec3(1.31,1.42,1.31),apronColor,lawnMask);
    float drift=rel.y-rel.x*.51+1.48*mottling;
    float farCast=smoothstep(17.1,19.1,drift)*(1.-smoothstep(54.,57.,drift));
    float falloff=11.81*smoothstep(16.,37.,rel.y);
    farCast*=smoothstep(-13.2,-9.6,rel.x+falloff);
    float grove=smoothstep(4.1,7.4,rel.x+.124*rel.y);
    float kick=1.-smoothstep(-1.6,4.86,rel.y);
    float rim=1.-smoothstep(-.24,3.48,rel.y-2.22*rel.x+5.89);
    float bandY=rel.y+.231*mottling;
    float first=1.-smoothstep(.031,.719,abs(bandY+.24*rel.x-1.91));
    float middle=1.-smoothstep(.042,.56,abs(bandY-.064*rel.x+1.41));
    float last=1.-smoothstep(.057,.689,abs(bandY-.183*rel.x+2.74));
    float branch=max(.54*first*smoothstep(2.71,5.41,rel.x),middle*smoothstep(1.29,4.11,rel.x));
    branch=max(branch,last*smoothstep(.23,2.64,rel.x));
    float deck=smoothstep(4.57,7.66,rel.x)*(1.-smoothstep(.54,2.25,rel.y));
    float shade=max(.888*branch,.98*deck);
    shade=max(shade,.21*grove+.34*rim+.15*kick);
    shade=max(shade,.48*smoothstep(2.98,5.2,rel.x)*(1.-smoothstep(-1.61,.14,rel.y)));
    base*=1.+(.12-.29*smoothstep(0.,5.1,rel.x))*putting;
    base*=1.-.23*smoothstep(-.15,1.4,green)*(1.-smoothstep(0.,.48,-trap))*(1.-smoothstep(5.,12.,rel.y));
    shade=max(shade,smoothstep(4.7,6.4,rel.x)*.72*(1.-smoothstep(4.1,6.2,rel.y)));
    float collar=apron*(1.-smoothstep(-.8,2.1,rel.y))*(1.-roughShade);
    base=mix(base,vec3(.141,.182,.041)*(1.+grain),collar*.86);
    canopy=mix(canopy,1.-shade,lawnMask);
    canopy*=1.-.966*farCast;
    base*=1.-smoothstep(20.,43.,length(rel))*.38*smoothstep(48.,112.,dTee);
    base*=1.-(.21+.62*grove)*roughShade;
    float overhang=smoothstep(3.7,6.,rel.x)*(1.-smoothstep(5.,12.,rel.y));
    base*=mix(vec3(1.),vec3(.39,.51,.284),overhang*roughShade);
    // The hedge leaves a few shafts of low light across the tee.
    float teeMask=1.-smoothstep(32.,66.,dTee);
    float dx=q.x+.073*dTee;
    float dz=dTee-.049*q.x+.39*mottling+.21*noise+.12*sin(.79*q.x);
    float nearGap=smoothstep(.24,.977,dz)*(1.-smoothstep(3.61,4.79,dz));
    float bough=1.-smoothstep(-3.67,1.25,dx+.54*sin(2.81*q.x)+2.1*mottling+1.11*noise+.33*(dTee-2.36));
    float nearLight=nearGap*bough;
    nearLight*=.87+.08*sin(2.41*dTee+q.x)+.16*smoothstep(1.1,3.3,-q.x);
    float secondGap=smoothstep(6.1,6.9,dz)*(1.-smoothstep(8.6,9.57,dz));
    float farLight=secondGap*(1.-smoothstep(-1.8,1.8,dx+.3*sin(3.48*dTee)+2.71*mottling));
    farLight*=.81+.18*smoothstep(0.,2.,-q.x);
    float alley=.37*smoothstep(12.1,13.3,dz)*(1.-smoothstep(14.,14.78,dz))+smoothstep(23.1,26.4,dz);
    float shaft=smoothstep(18.1,18.91,dz)*(1.-smoothstep(19.51,20.59,dz));
    float lane=1.-smoothstep(3.6,7.8,q.x-.078*dTee+2.49*mottling);
    float light=max(nearLight,max(farLight,max(alley*lane,.62*shaft*(1.-smoothstep(3.3,6.4,dx)))));
    vec3 dark=vec3(.033,.082,.029)*(1.-.14*(1.-smoothstep(-.57,.26,dTee)));
    vec3 day=vec3(.358,.493,.116)*(1.-.46*smoothstep(12.,36.,dTee));
    float grass=texture2D(turf,mat2(4.21,.71,-.94,2.17)*q).g-.378;
    vec3 cutTee=mix(dark,day,light)*(1.+.8*noise+1.68*grain+.68*blade+1.15*mottling+.67*broad+1.6*grass);
    cutTee*=1.-.31*smoothstep(3.1,4.57,q.x)*smoothstep(1.1,9.2,dTee);
    base=mix(base,cutTee,teeMask);
    canopy=mix(canopy,1.,teeMask);
    // Small exposed patches where previous irons clipped the tee.
    if(dist<28.&&abs(q.x)<1.2&&abs(q.y)<1.2){
      vec2 p=q*vec2(6.7,5.1);
      vec2 cell=floor(p);
      float seed=fract(sin(dot(cell,vec2(73.83,42.21)))*7124.27);
      vec2 point=fract(p)-.5+.27*vec2(sin(seed*38.),cos(seed*22.));
      point.x+=point.y*(seed-.5);
      float divot=(1.-smoothstep(.15,.31,length(point*vec2(2.41,1.))+noise))*
        smoothstep(.36,.51,seed)*(1.-smoothstep(.69,1.1,length(q)));
      base=mix(base,vec3(.052,.036,.023)*(1.+grain*3.),divot*.78);
    }
    float shore=1.-smoothstep(.18,4.6,vShore.x+9.*noise);
    base=mix(base,stone*stone*1.49,shore);
  }
  // Project the narrow pole and the animated edge of the fly in
  // light space. Use the local slope, including the elevated collar.
  if(pinShade>.5&&peninsula+ninthHole>.5){
    vec2 axis=normalize(lightDir.xz);
    float tangent=lightDir.y/length(lightDir.xz);
    float span=-dot(rel,axis);
    float side=dot(rel,vec2(-axis.y,axis.x));
    float high=vTerrain.y-cup.y+span*tangent;
    float radius=.012+.0027*max(0.,span)+.49*fwidth(side);
    float pole=(1.-smoothstep(.01,.01+radius,abs(side)))*smoothstep(-.01,.03,span)*(1.-smoothstep(2.28,2.32,high));
    float flySide=dot(fly.xz,vec2(-axis.y,axis.x));
    float u=side/(abs(flySide)<.01?.01:flySide);
    float y=high+u*(2.275-fly.y+dot(fly.xz,axis)*tangent);
    float fringe=.056+.49*fwidth(u);
    float fabric=smoothstep(-fringe,fringe,min(u,1.-u))*(1.-smoothstep(.142,.202,abs(y-2.112)));
    canopy*=1.-max(pole*min(.57,.011/radius),fabric*.87);
  }
  float grazing=smoothstep(.14,.39,normalize(cameraPosition-vTerrain).y);
  base*=1.-tee*.12*grazing;
  base*=mix(vec3(.14,.165,.27),vec3(1.),clamp(canopy,0.,1.));
  base*=1.+.31*grain+.25*noise;
  float firstTee=firstHole*tee;
  float shelf=secondHole*putting;
  vec2 grassCell=floor(q*mix(vec2(565.-354.*shelf),vec2(182.,89.),firstTee));
  vec3 p3=fract(grassCell.xyx*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  float fleck=fract((p3.x+p3.y)*p3.z);
  float fleckSize=(.18-.11*putting)*(1.-smoothstep(4.,15.,dist));
  fleckSize+=.272*shelf*(1.-smoothstep(.006,.027,length(fwidth(q))));
  float coverage=1.-smoothstep(.019,.083,length(fwidth(q)));
  base*=1.+(fleck-.5)*mix(fleckSize,.314*coverage,firstTee);
  // Ground the ball when the chase camera is outside the near shadow map.
  vec2 ballOffset=q-ball.xz;
  vec2 axis=normalize(lightDir.xz);
  float castDist=length(vec2(.44*dot(ballOffset,axis),dot(ballOffset,vec2(-axis.y,axis.x))));
  float contact=(1.-smoothstep(.016,.052,castDist))*(1.-smoothstep(.035,.17,abs(vTerrain.y-ball.y)));
  if(rollShadow>.5){
    // The 43 mm ball barely covers four shadow-map texels. Trace the
    // light ray through its sphere instead, softening the penumbra
    // where the low sun skims the grass beyond the ball.
    vec3 offset=ball-vTerrain;
    float travel=max(0.,dot(offset,lightDir));
    float radius=length(offset-lightDir*travel);
    float blur=.003+.049*travel;
    contact=(1.-smoothstep(.021335-blur,.021335+blur,radius))*
      smoothstep(.0,.026,travel)*(1.-smoothstep(.087,.161,travel));
  }
  base*=1.-.76*contact;
  float d=length(rel);
  vec3 inner=vec3(.007);
  if(secondHole>.5&&d<.06){
    float liner=smoothstep(.021,.044,d)*smoothstep(-.018,.032,-dot(rel,axis));
    inner+=vec3(.68,.74,.78)*liner;
  }
  base=mix(base,inner,1.-smoothstep(.044,.057,d));
  base*=1.-.68*exp(-pow(length(q-ball.xz)/mix(.042,.023,rollShadow),2.))*(1.-smoothstep(.03,.25,abs(vTerrain.y-ball.y)));
  if(showGrid>.001 && green<1.5) {
    vec2 line=mix(rel,local,firstHole)/.9144;
    if(eighteenthHole>.5)line=vec2(dot(line,vec2(.833,-.554)),dot(line,vec2(.554,.833)));
    vec2 slope=normalize((vec4(vNormal,0.)*viewMatrix).xyz).xz;
    if(firstHole>.5){
      ${firstGrid}
    }else{
      vec3 ink=mix(vec3(.82,.85,.72),vec3(.85,.42,.11),smoothstep(.055,.095,length(slope)));
      float lines=gridLine(line,.006);
      vec2 shift=abs(fract(line-fract(clock*.5)*sign(slope))-.5);
      vec2 crosshair=abs(fract(line-.5)-.5);
      float dots=1.-smoothstep(.015,.032+length(fwidth(line))*.3,
        min(length(vec2(shift.x,crosshair.y)),length(vec2(shift.y,crosshair.x))));
      float fade=1.-sixthHole*smoothstep(8.,21.,dist);
      base=mix(base,ink,showGrid*fade*(1.-smoothstep(0.,1.5,green))*(lines*.16+dots*(.45-.34*ninthHole-.34*sixthHole-.34*thirteenthHole-.34*fourteenthHole-.34*fifteenthHole-.34*sixteenthHole-.28*eighteenthHole)));
    }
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
    pinShade:{value:0},fly:{value:new T.Vector3()},sixthHole:{value:Number(c.number===6)},seventhHole:{value:Number(c.number===7)},eighthHole:{value:Number(c.number===8)},peninsula:{value:Number(c.number===17)},aerial:{value:Number(!!c.aerial)},
    thirdHole:{value:Number(c.number===3)},eleventhHole:{value:Number(c.number===11)},twelfthHole:{value:Number(c.number===12)},thirteenthHole:{value:Number(c.number===13)},fourteenthHole:{value:Number(c.number===14)},
    fifteenthHole:{value:Number(c.number===15)},sixteenthHole:{value:Number(c.number===16)},eighteenthHole:{value:Number(c.number===18)},
    firstHole:{value:Number(c.number===1)},secondHole:{value:Number(c.number===2)},lightDir:{value:c.sun.clone()},
    chipExposure:scene.userData.chipExposure??{value:1},
    gridForward:{value:new T.Vector2(.537,-.844).normalize()},
    cup:{value:c.pin},ball:{value:c.tee.clone()},rollShadow:{value:0},showGrid:{value:0},clock:{value:0}
  }
  // The playable tee needs diffuse fill below the hedge. The crane
  // insert can still have its own material in the renderer's cache.
  if(c.number===17&&!c.aerial)mat.customProgramCacheKey=()=> 'peninsulaTurf'
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,state)
    shader.vertexShader='attribute vec4 zones; attribute vec2 bank;\n'+varyings+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nvAreas=zones;vTerrain=position;vShore=bank;')
    shader.fragmentShader=varyings+helpers+shader.fragmentShader.replace('#include <map_fragment>',terrainColor)
    if(c.number===17&&!c.aerial)shader.fragmentShader=shader.fragmentShader.replace(
      '#include <lights_fragment_end>',`#include <lights_fragment_end>
      float diffuseTee=.78*(1.-smoothstep(3.,9.,length(q)))*(1.-smoothstep(.083,.197,base.g));
      reflectedLight.directDiffuse*=1.-diffuseTee;
      reflectedLight.indirectDiffuse*=1.+diffuseTee*vec3(5.03,3.97,2.13);
    `)
  }
  const {geom,cols,rows}=surfaceMesh(c)
  cullGrid(mesh(scene,geom,mat,0,0,0,false),cols,rows)
  if(c.number===1||c.number===3)teeRough(scene,c)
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
    if(!tree&&course.number===8&&z< -143&&z> -291){
      // Low light stretches the silhouettes across the narrow cut.
      g.fillStyle='rgba(0,0,0,.83)'
      g.beginPath()
      g.ellipse(dist*.87,0,dist*.083,w*.21,0,0,2*Math.PI)
      g.ellipse(dist*.58,0,dist*.26,w*.42,0,0,2*Math.PI)
      g.fill()
      for(const side of [-1,1])g.fillRect(0,w*(side*.19-.105),dist*.45,w*.21)
    }else if(!tree){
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
