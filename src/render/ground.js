import { Vector4 } from 'three'
import { texture } from './common.js'
import { material } from './materials.js'
import { SCARS } from './debris.js'
import { fieldCode, wearOf } from '../game/divots.js'

export const SOLES=4

// What covers the ground at any point of a hole: how it reflects, how long
// it grows and which way the mower left it. The turf in front of the lens
// and the map that plants single blades both read this one description.
//
// Albedo is linear. Weights below are laid over each other in the order of the surfaces:
// grass, native stalks, needles, earth, asphalt, sand, rock and beach.
const features={
  1:`
    // A gravel road crosses the drive. Pale kerbs line the cart path.
    earth=max(earth,(1.-band(abs(dTee-82.8-q.x*.16),1.96))*(1.-smoothstep(13.,18.,q.x)));
    kerb=(1.-band(abs(path),.17))*smoothstep(-14.,-6.,dTee)*(1.-smoothstep(35.,53.,dTee));`,
  2:`
    native=max(native,.7*(1.-smoothstep(0.,1.9,abs(rel.y-34.)+.23*abs(rel.x+22.))));`,
  3:`
    pad=max(pad,1.-band(max(abs(q.x-2.36)-2.73,abs(dTee-15.71)-3.81),0.));
    float gap=1.-smoothstep(-3.9,-3.3,q.x-dTee*.073+wander*.61);
    native=max(native,gap*smoothstep(5.,8.,dTee)*(1.-smoothstep(25.,35.,dTee)));
    float strip=smoothstep(-27.,-19.,q.x)*(1.-smoothstep(23.,43.,q.x))*smoothstep(157.,169.,dTee)*(1.-smoothstep(188.,209.,dTee));
    native=max(native,strip*rough);`,
  4:`
    pad=max(pad,smoothstep(12.,13.,dTee)*(1.-smoothstep(21.,22.,dTee))*(1.-smoothstep(3.8,4.1,abs(q.x))));
    worn=max(worn,(1.-smoothstep(1.5,2.,abs(q.x-1.25*sin(dTee*.084))))*smoothstep(19.,25.,dTee)*(1.-smoothstep(62.,111.,dTee)));
    pad=max(pad,smoothstep(28.,29.,-rel.y)*(1.-smoothstep(38.,39.,-rel.y))*(1.-smoothstep(5.,5.5,abs(rel.x+9.))));`,
  6:`
    pad=max(pad,smoothstep(9.,10.,dTee)*(1.-smoothstep(17.,18.,dTee))*(1.-smoothstep(2.6,2.8,abs(q.x))));
    float slope=smoothstep(210.,246.,dTee)*(1.-smoothstep(321.,371.,dTee));
    native=max(native,slope*smoothstep(13.,23.,cut+1.4*broad)*(1.-smoothstep(285.,316.,dTee)));`,
  7:`
    float wild=smoothstep(3.7,5.4,-q.x+broad*3.)*smoothstep(2.,9.,dTee)*(1.-smoothstep(64.,87.,dTee));
    native=max(native,wild*smoothstep(.0,.64,path)*smoothstep(1.,3.,trap));`,
  8:`
    float shelf=smoothstep(137.,183.,dTee)*(1.-smoothstep(263.,295.,dTee));
    earth=max(earth,shelf*(1.-band(path,.25)));
    native=max(native,.8*smoothstep(37.,44.,-q.x+5.*broad)*shelf*band(path,.22));`,
  9:`
    float bluff=smoothstep(391.,427.,dTee);
    native=max(native,.8*smoothstep(456.1,457.2,dTee+.23*q.x-4.3+noise)*(1.-smoothstep(472.,475.,dTee+.16*q.x+2.*noise))*smoothstep(1.,4.,bank.x));
    // The adjacent fairway, its traps and its cart path.
    float horizon=smoothstep(471.,475.,dTee+.16*q.x)*smoothstep(2.,6.,bank.x);
    float nearCut=length(vec2((q.x-6.-.31*(dTee-505.))/19.,(dTee-552.)/46.));
    rough=mix(rough,smoothstep(.994,1.,nearCut+noise*.043+.091*cos(.13*dTee+.13*q.x)),horizon);
    earth=max(earth,horizon*(1.-smoothstep(.78,.89,abs(q.x+13.-.31*(dTee-495.)+1.23*cos(dTee*.142)+.31*noise))));
    vec2 outer=vec2(q.x-6.-.21*(dTee-537.),dTee-552.);
    float traps=min(length((outer-vec2(3.,7.))*vec2(.19,.32)),length((outer-vec2(-9.,9.))*vec2(.23,.21)));
    sandy=max(sandy,horizon*(1.-smoothstep(.78,.93,traps+.16*cos(outer.x)+.19*noise)));`,
  10:`
    vec2 front=vec2(q.x+4.39-.036*dTee,dTee-10.36);
    pad=max(pad,1.-smoothstep(.96,1.03,length(front/vec2(2.73,6.98))));
    vec2 crossing=vec2(q.x+1.4,dTee-112.);
    earth=max(earth,(1.-smoothstep(1.35,1.62,abs(crossing.y+.12*crossing.x+2.*sin(.084*q.x))))*smoothstep(3.,6.,bank.x));`,
  11:`
    // The mower crosses a dry oval with a gravel apron.
    float oval=length(vec2((q.x-.25)/9.,(dTee-28.)/15.5))+.096*broad;
    earth=max(earth,1.-smoothstep(1.19,1.21,oval));
    earth*=smoothstep(.95,.98,oval);
    native=max(native,1.-smoothstep(.95,.98,oval));`,
  12:`
    pad=max(pad,(1.-smoothstep(3.,3.25,abs(q.x-dTee*.064)))*smoothstep(5.7,6.1,dTee)*(1.-smoothstep(25.,26.,dTee)));`,
  13:`
    float landing=smoothstep(164.,239.,dTee)*(1.-smoothstep(338.,377.,dTee));
    litter=max(litter,rough*smoothstep(33.,55.,q.x+17.*broad)*landing*(1.-smoothstep(56.,86.,q.x+19.*broad)));
    earth=max(earth,1.-smoothstep(1.01,1.11,abs(dTee-6.49-.115*q.x)));`,
  14:`
    vec2 uv=vec2(.889*rel.x+.458*rel.y,.458*rel.x-.889*rel.y);
    native=max(native,smoothstep(17.,19.,uv.y+noise*4.+broad*7.)*(1.-smoothstep(23.,26.,uv.y+broad*8.))*smoothstep(-4.,3.,uv.x));`,
  16:`
    float park=smoothstep(160.,221.,dTee)*(1.-smoothstep(314.,333.,dTee))*smoothstep(32.,39.,q.x+9.*broad+6.8*mottling);
    litter=max(litter,park*band(path,.21)*band(trap,.18));`,
  17:`
    // Exposed patches where previous irons clipped the tee.
    if(abs(q.x)<1.2&&abs(q.y)<1.2){
      vec2 p=q*vec2(6.7,5.1),cell=floor(p);
      float seed=fract(sin(dot(cell,vec2(73.83,42.21)))*7124.27);
      vec2 point=fract(p)-.5+.27*vec2(sin(seed*38.),cos(seed*22.));
      point.x+=point.y*(seed-.5);
      float divot=(1.-smoothstep(.15,.31,length(point*vec2(2.41,1.))+noise))*smoothstep(.36,.51,seed)*(1.-smoothstep(.69,1.1,length(q)));
      earth=max(earth,divot*.8);
      worn=max(worn,divot);
    }`
}
const aerial=`
    pad=max(pad,1.-smoothstep(8.7,9.3,max(abs(rel.x+11.-.135*rel.y),abs(rel.y+25.)*1.3)));`

export const groundUniforms=c=>({
  wear:{value:new Vector4(...wearOf(c))},
  turf:{value:texture('turf.webp',false)},shortTurf:material('short'),longTurf:material('long'),
  sandGrain:material('sand'),stoneGrain:material('stone'),litterGrain:material('litter'),
  cup:{value:c.pin},tide:{value:c.sea??-99},coastal:{value:Number(!!c.coast||[11,14,16].includes(c.number))},
  passes:{value:.31+1.7*((c.number*7)%5)/5},
  scars:{value:Array.from({length:SCARS},()=>new Vector4(0,0,0,0))}
})

// Divots of the field in mown turf. The ground paints them and the single
// blades leave them open, so both ask here.
export const divots=/* glsl */`
  uniform sampler2D turf;
  uniform vec3 cup;
  uniform vec4 wear;
  ${fieldCode}
  // Share of an interval that a pixel sees, so a far divot fades to its mean
  // and does not flicker.
  float seenOf(float at,float half1,float wide){
    return clamp((min(at+wide,half1)-max(at-wide,-half1))/(2.*wide),0.,1.);
  }
  // x: how much of the place is a divot. y: its age, z: a seed, w: how far
  // along it. a and b span the pixel.
  vec4 divotAt(vec2 q,vec2 a,vec2 b){
    float reach=max(length(a),length(b));
    if(reach>.42)return vec4(0.);
    float often=struck(q);
    if(often<.012)return vec4(0.);
    vec4 best=vec4(0.);
    vec2 base=floor(q-.5);
    for(int j=0;j<2;j++)for(int i=0;i<2;i++){
      vec2 cell=base+vec2(float(i),float(j));
      vec3 h=lots(cell+113.);
      if(h.z>often)continue;
      vec3 k=lots(cell-59.);
      vec2 d=q-cell-.5-(h.xy-.5)*.86;
      if(dot(d,d)>.05+reach*reach)continue;
      vec2 along=normalize(cup.xz-cell);
      float turn=(k.x-.5)*.5;
      along=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*along;
      vec2 side=vec2(-along.y,along.x);
      float size=mix(.72,1.2,k.y),u=dot(d,along),v=dot(d,side);
      float ragged=(textureLod(turf,q*5.3,0.).g-.378)*.05+(textureLod(turf,q*17.,0.).g-.378)*.022;
      float eu=.5*(abs(dot(a,along))+abs(dot(b,along)))+.0025,ev=.5*(abs(dot(a,side))+abs(dot(b,side)))+.0025;
      float s=u/(.088*size),lie=(k.z*31.-floor(k.z*31.)-.5)*.022,blunt=s<0.?1.-.35*s*s*s*s:1.-.62*s*s;
      float whole=seenOf(u+.5*ragged,.088*size+ragged,eu)*seenOf(v+lie*s*s,.024*size*mix(blunt,.85,smoothstep(.02,.08,eu))+ragged,ev);
      if(whole>best.x)best=vec4(whole,fract(k.z*7.13),k.z,s);
    }
    best.x*=1.-smoothstep(.24,.42,reach);
    return best;
  }
`

export const groundCode=c=>/* glsl */`
  uniform sampler2D shortTurf,longTurf,sandGrain,stoneGrain,litterGrain;
  ${divots}
  uniform float tide,coastal,passes;
  uniform vec4 scars[${SCARS}];

  struct Ground{
    vec3 albedo;
    vec2 bump;
    float gloss;    // roughness
    float grass;    // share of the light handled as standing leaves
    float tall;     // blade length in metres
    vec2 lean;      // direction the mower pressed the blades
    float hollow;   // occlusion of the sky
    float rock;     // tilts the relief onto steep faces
    vec3 relief;
    vec4 leaf;      // the turf before any sand covers it, and how much does
  };

  float band(float value,float boundary){
    float aa=clamp(fwidth(value)*.63,.008,.48);
    return smoothstep(boundary-aa,boundary+aa,value);
  }
  // Slope and albedo ratio of a tiling scan.
  vec3 grain(sampler2D map,vec2 p){
    vec3 s=texture2D(map,p).rgb;
    return vec3(s.xy*2.-1.,4.*s.b*s.b);
  }
  // Two copies at unrelated angles, traded over by a slow noise. A fairway
  // seen from a crane shows no repeat.
  vec3 woven(sampler2D map,vec2 p,float mask){
    vec3 a=grain(map,p),b=grain(map,mat2(.788,.616,-.616,.788)*p*.87+.37);
    b.xy=mat2(.788,-.616,.616,.788)*b.xy;
    return mix(a,b,smoothstep(-.06,.06,mask));
  }
  // A scan of close turf carries the stains of one lawn. Divide them out
  // and keep the leaves.
  float stain(sampler2D map,vec2 p){
    float s=texture2D(map,p,5.5).b;
    return 4.*s*s;
  }
  float mown(float across,float width){
    float u=across/width,s=sin(3.14159265*u),soft=.1+1.6*fwidth(u);
    return s/sqrt(s*s+soft*soft)*(1.-smoothstep(.35,.8,fwidth(u)));
  }

  // Poa annua spreads in round clones. Each one has its own shade of green,
  // and where many have met the turf looks quilted. Returns that shade
  // around zero, and fades before a clone is smaller than a pixel.
  float clones(vec2 q,float size,float ragged){
    // Runners set out in all directions, so no patch stays a disc.
    vec2 stray=texture2D(turf,q*.31/size+.57).rg-vec2(.431,.378)+.5*(texture2D(turf,q*.83/size).rg-vec2(.431,.378));
    vec2 p=q/size+5.*stray;
    float seen=1.-smoothstep(.22,.8,length(fwidth(p)));
    if(seen<.004)return 0.;
    vec2 cell=floor(p),f=p-cell;
    float sum=0.,over=.35;
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec2 o=vec2(float(i),float(j));
      vec3 h=lots(cell+o);
      float own=fract(h.z*7.31),d=length(o+h.xy-f)/(.34+.5*h.z*h.z)+ragged;
      float w=1.-smoothstep(.62,1.02,d);
      sum+=w*(own*own*1.7-.5);
      over+=w;
    }
    return seen*sum/over;
  }
  // Fescue and sedge left to themselves grow in tussocks: mounds that lean on
  // each other with dark gaps between. Slope of the mounds, their height and
  // a shade of their own. Below a few pixels only the mean is left.
  // Asphalt: stones the size of a pea in a binder that the sun has bleached.
  // Colour in rgb of tone, slope in xy of relief, and the gloss in its z.
  void pavement(vec2 q,float path,float noise,float broad,float mottling,out vec3 tone,out vec3 relief){
    float seen=1.-smoothstep(.0022,.0075,length(fwidth(q)));
    // Wheels and shoes keep the middle clean. Dust gathers along the edge.
    float track=exp(-pow((path+.92)/.3,2.)),rim=smoothstep(-.42,-.02,path+.5*noise);
    tone=mix(vec3(.108,.101,.091),vec3(.136,.127,.113),track)*(1.+.42*noise+.5*broad+.5*mottling);
    tone*=mix(1.,.8+.4*patches(q*31.),.6*seen+.2);
    relief=vec3(0.,0.,.9);
    if(seen>.004){
      vec2 p=q*158.+.55*vec2(sin(q.y*161.)+sin(q.x*47.),sin(q.x*187.)+sin(q.y*53.)),cell=floor(p),f=p-cell,lean=vec2(0.);
      float high=0.,kind=.5;
      for(int j=0;j<=1;j++)for(int i=0;i<=1;i++){
        vec2 o=vec2(float(i),float(j))-step(f,vec2(.5));
        vec3 h=lots(cell+o+31.);
        vec2 d=f-o-.22-.56*h.xy;
        float wide=.38+.3*h.z,y=1.-dot(d,d)/(wide*wide);
        if(y>high){high=y;kind=fract(h.z*31.7);lean=d/wide;}
      }
      // A few stones are pale quartz or rust, most are the grey of the rest.
      vec3 stone=mix(vec3(.72,.73,.76),vec3(1.5,1.47,1.4),kind*kind)*mix(vec3(1.),vec3(1.2,.95,.74),step(.88,fract(kind*7.3)));
      float bare=smoothstep(.05,.4,high);
      tone*=mix(vec3(1.),mix(vec3(.7),stone,bare*.8),seen);
      relief.xy=lean*bare*.13*seen;
      relief.z=mix(.9,.8,bare*seen);
    }
    // Old cracks run across it every few steps, and along the crown in places.
    float bent=1.5*patches(q*.7+3.)+.5*patches(q*2.9)+.16*patches(q*9.1),along=(q.y+bent)/5.7,span=length(fwidth(q));
    float cross_=abs(fract(along)-.5)*5.7,lot=lots(vec2(floor(along),19.)).x;
    float crack=(1.-smoothstep(.0015,.0045+.6*span,cross_*.8))*step(lot,.42)*smoothstep(-.1,-.5,path+lot*3.);
    float crown=(1.-smoothstep(.0015,.004+.6*span,abs(path+1.45+.32*(bent-1.))*.8))*smoothstep(.56,.66,patches(vec2(3.,q.y*.11)));
    tone*=1.-.7*max(crack,crown)*min(1.,.006/(.0045+.6*span)+.12);
    // Damp and oil leave darker places.
    tone*=1.-.2*smoothstep(.58,.8,patches(q*.63+21.))-.12*smoothstep(.6,.75,patches(q*3.7));
    vec3 dust=vec3(.19,.158,.112)*(1.+1.4*noise);
    tone=mix(tone,dust,.62*rim*smoothstep(.2,.75,patches(q*5.3)+.6*rim));
    // Needles and small leaves blow against the turf.
    vec2 at=q*17.,home=floor(at);
    vec3 fall=lots(home+77.);
    vec2 d=fract(at)-.25-.5*fall.xy;
    float a=fall.z*40.,leafy=length(vec2(dot(d,vec2(cos(a),sin(a)))*.62,dot(d,vec2(-sin(a),cos(a)))*2.1));
    float lies=(1.-smoothstep(.13,.17,leafy))*step(fract(fall.z*17.3),.05+.34*rim*rim);
    tone=mix(tone,mix(vec3(.16,.095,.04),vec3(.21,.17,.075),fract(fall.z*5.1)),.85*lies*(1.-smoothstep(.006,.02,length(fwidth(q)))));
  }
  vec4 tussocks(vec2 q,float size){
    float seen=1.-smoothstep(.2,.66,length(fwidth(q))/size);
    if(seen<.004)return vec4(0.,0.,.62,.5);
    // Bend the rows of the lattice so that no line of mounds shows, and tear
    // the seams: leaves of one tussock hang into the next.
    vec2 torn=texture2D(turf,q*.93).rg-vec2(.431,.378)+.8*(texture2D(turf,q*2.7+.3).gb-vec2(.378,.243));
    vec2 p=q/size+.34*vec2(sin(q.y*1.31/size+2.1*sin(q.x*.23)),sin(q.x*1.17/size+1.7*sin(q.y*.29)))+2.6*torn;
    vec2 cell=floor(p),f=p-cell,lean=vec2(0.);
    float high=0.,own=.5;
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec2 o=vec2(float(i),float(j));
      vec3 h=lots(cell+o+7.);
      vec2 d=f-o-.15-.7*h.xy;
      float wide=.52+.36*h.z,r=length(d)/wide,y=(1.-r*r)*(.62+.38*fract(h.z*9.7));
      if(y>high){
        high=y;
        own=fract(h.z*23.1);
        lean=d/wide*1.5;
      }
    }
    return vec4(lean*seen,mix(.62,high,seen),mix(.5,own,seen));
  }
  // Seen from above the leaves of a tussock fall outward from its crown.
  float whorl(vec4 mound,float stir){
    float a=atan(mound.y,mound.x)+2.4*stir,own=mound.w*40.;
    return (.5*sin(a*7.+own)+.42*sin(a*13.+own*2.3)+.36*sin(a*23.+own*3.1)+.3*sin(a*37.+own*1.7))*smoothstep(.12,.6,length(mound.xy));
  }
  // What a day of play leaves on a green: plugs of the holes cut before, and
  // pitch marks that were lifted level but have not grown together.
  void played(inout Ground g,vec2 rel,float fine,float share){
    float pixel=length(fwidth(rel));
    if(share<.01||pixel>.09)return;
    float away=length(rel);
    // Feet gather around the hole and press the leaves flat.
    float trodden=smoothstep(.16,.42,away)*(1.-smoothstep(.7,1.9,away+4.*fine));
    g.albedo*=mix(vec3(1.),vec3(1.075,1.045,.99),trodden*share);
    g.lean*=1.-.55*trodden;
    vec2 spot=floor(rel/1.7),within=rel-(spot+.5)*1.7;
    vec3 h=lots(spot+41.);
    vec2 d=within-(h.xy-.5)*1.2;
    float r=length(d);
    if(h.z>.86&&away>2.2){
      float plug=1.-smoothstep(.052,.056+pixel,r),ring=exp(-pow((r-.055)/(.0035+.6*pixel),2.))*.0035/(.0035+.6*pixel);
      g.albedo*=1.+share*(plug*mix(-.13,.12,fract(h.z*61.))-.34*ring);
    }else if(h.z<.5){
      float mark=1.-smoothstep(.006,.016+pixel,r+.05*fine);
      mark*=min(1.,.02/(.016+pixel));
      vec3 healed=mix(vec3(.175,.158,.072),vec3(.066,.082,.03),step(.27,h.z));
      g.albedo=mix(g.albedo,healed,share*mark*.62);
      g.bump+=d/.014*mark*share*.22;
    }
  }

  // Divots of the days before. Most are filled with sand and seed, which
  // greens over from the edge. Some got their turf back, and it died, and a
  // few were left open.
  void replaced(inout Ground g,vec2 q,float share){
    #ifndef SURVEY
    if(share<.02)return;
    vec4 d=divotAt(q,dFdx(q),dFdy(q));
    float cover=d.x*share;
    if(cover<.004)return;
    vec3 crumb=texture2D(sandGrain,q*5.7).rgb;
    float grit=4.*crumb.b*crumb.b,sprout=texture2D(turf,q*9.7).g-.378;
    float filled=step(d.z,.66),open=step(.9,d.z);
    vec3 sand=vec3(.288,.236,.118)*mix(.66,1.12,fract(d.z*17.))*mix(.55,1.,grit);
    // Seedlings come through, thickest at the rim.
    sand=mix(sand,g.albedo*vec3(1.02,1.16,.9),clamp(d.y*1.15-.22+3.4*sprout,0.,.92));
    vec3 dead=mix(vec3(.142,.117,.052),g.albedo,.3+.45*d.y)*mix(.7,1.1,grit);
    vec3 soil=mix(vec3(.078,.05,.028),vec3(.15,.105,.06),grit*.7);
    vec3 fill=mix(mix(dead,soil,open),sand,filled);
    g.albedo=mix(g.albedo,fill,cover)*(1.-.42*smoothstep(0.,.5,cover)*smoothstep(1.,.5,cover));
    g.bump=mix(g.bump,(crumb.xy*2.-1.)*1.1,cover*max(filled,open));
    g.hollow*=1.-.24*cover*open;
    g.grass*=1.-.85*cover*max(filled*(1.-.7*d.y),open);
    g.lean*=1.-cover;
    g.tall*=1.-cover;
    g.gloss=mix(g.gloss,.95,cover);
    #endif
  }

  // Divots and pitch marks. x and y place a mark, z is its heading. A
  // positive w is the length of a divot, a negative one the radius of a dent.
  void scarred(inout Ground g,vec2 q,float sand){
    for(int i=0;i<${SCARS};i++){
      vec4 s=scars[i];
      vec2 d=q-s.xy;
      float size=abs(s.w);
      if(size<.001||dot(d,d)>size*size*5.)continue;
      vec3 crumb=texture2D(sandGrain,q*5.7).rgb;
      float ragged=(texture2D(turf,q*8.3).g-.378)*.02+(crumb.b-.5)*.006;
      if(s.w>0.){
        vec2 along=vec2(sin(s.z),-cos(s.z)),across=vec2(-along.y,along.x);
        float u=dot(d,along)/size,v=dot(d,across);
        // The toe of the club enters square and lifts out in a taper.
        float wide=mix(.026,.062,sand)*sqrt(max(0.,min(1.,u*7.)*(1.-u*u)));
        float inside=wide-abs(v)+ragged;
        float open=smoothstep(-.0015,mix(.0025,.021,sand),inside)*step(0.,u)*step(u,1.);
        float wall=(1.-smoothstep(.0,mix(.009,.03,sand),inside))*open;
        vec3 soil=mix(vec3(.088,.052,.027),vec3(.215,.138,.077),crumb.b*crumb.b*1.7);
        // Torn roots show pale along the rim.
        soil=mix(soil,vec3(.17,.155,.07),.55*wall*step(.5,fract(ragged*310.)));
        // Damp sand below the surface is a little darker.
        soil=mix(soil,g.albedo*(.76+.12*crumb.b),sand);
        float rim=smoothstep(mix(-.012,-.05,sand),-.001,inside)*(1.-open)*step(-.08,u)*step(u,1.08);
        g.albedo=mix(g.albedo*(1.-mix(.3,-.05,sand)*rim),soil,open);
        g.bump+=across*sign(v)*rim*sand*.9*(inside*40.+1.);
        g.bump=mix(g.bump,(crumb.xy*2.-1.)*1.5-across*sign(v)*wall*1.4+along*(smoothstep(.12,0.,u)-.4*smoothstep(.7,1.,u)),open);
        g.hollow*=1.-.42*open;
        g.grass*=1.-open;
        g.tall*=1.-max(open,rim*.6);
        g.lean*=1.-open;
        g.gloss=mix(g.gloss,.95,open);
      }else{
        float r=length(d)/size+ragged*9.*(1.-sand);
        vec2 out1=d/max(1e-4,length(d));
        float pit=1.-smoothstep(.45,1.,r),rim=smoothstep(.55,1.05,r)*(1.-smoothstep(1.1,1.9,r));
        float torn=pit*smoothstep(.25,.75,r+.35*dot(out1,vec2(sin(s.z),-cos(s.z))))*(1.-sand);
        g.albedo*=1.-(.34-.08*sand)*pit+.1*rim;
        g.albedo=mix(g.albedo,vec3(.096,.075,.04)*(.6+.8*crumb.b),torn*.7);
        g.bump+=out1*(rim*(r-1.05)*(1.3+ragged*60.)-pit*r*1.1)*(1.+.8*sand);
        g.hollow*=1.-.36*pit;
        g.tall*=1.-.8*pit;
        g.grass*=1.-.6*torn;
      }
    }
  }

  Ground groundAt(vec3 at,vec3 up,vec4 areas,vec2 bank,vec2 lane){
    vec2 q=at.xz,rel=q-cup.xz;
    float dTee=-q.y;
    vec3 wide=texture2D(turf,q*.018).rgb,middle=texture2D(turf,mat2(.075,-.049,.049,.075)*q+.61).rgb;
    float broad=wide.g-.378,mottling=middle.g-.378;
    float noise=texture2D(turf,q*.36).g-.378,fine=texture2D(turf,q*1.3).g-.378;
    float dry=clamp((middle.r-middle.g-.053)*6.+broad*1.75,-.36,.36);
    float wander=noise*.68+5.32*broad+2.27*mottling;
    // Blades hang over every edge, so no boundary is a clean line.
    float cut=areas.x+.21*noise+.09*fine;
    float green=areas.y+.05*noise+.03*fine;
    // The lip of a bunker is grown, not drawn: tufts hang over it every foot.
    float trap=areas.z+.17*noise+.13*(texture2D(turf,q*.79+.43).g-.378)*2.+.06*fine;
    float path=areas.w+.05*noise;
    float rough=band(cut,0.),putting=1.-band(green,0.);
    float collar=(1.-band(green,.95))*(1.-putting);
    float pad=0.,native=0.,litter=0.,earth=0.,worn=0.,kerb=0.,sandy=0.;
    float shore=bank.x+1.6*noise+2.2*mottling;
    ${features[c.number]??''}
    ${c.aerial?aerial:''}
    float tee=max(1.-band(bank.y+.05*noise,0.),pad);
    float asphalt=1.-band(path,0.);
    sandy=max(sandy,1.-band(trap,0.));

    // Grass. Poa annua seeds itself through the greens in paler patches.
    float poa=smoothstep(-.035,.085,texture2D(turf,q*.83+.17).r-.431+.35*mottling);
    vec3 fairway=mix(vec3(.064,.104,.0245),vec3(.092,.128,.034),clamp(.42+1.9*dry+1.4*broad,0.,1.));
    vec3 firstCut=mix(vec3(.049,.086,.0185),vec3(.072,.104,.026),clamp(.4+1.7*dry,0.,1.));
    vec3 deep=mix(vec3(.036,.066,.0145),vec3(.068,.087,.024),clamp(.36+1.8*dry+2.1*mottling+1.2*noise,0.,1.));
    vec3 close=mix(vec3(.080,.128,.0335),vec3(.112,.156,.0465),poa);
    float second=band(cut,1.55);
    vec3 long1=mix(firstCut,deep,second);
    vec3 tone=mix(fairway,long1,rough);
    float tall=mix(.0125,mix(.034,.062+.05*clamp(.4+3.*mottling+2.*broad,0.,1.),second),rough);
    tone=mix(tone,vec3(.070,.116,.0275)*(1.+.9*dry),tee);
    tall=mix(tall,.0085,tee);
    tone=mix(tone,vec3(.058,.100,.0215),collar);
    tall=mix(tall,.0095,collar);
    tone=mix(tone,close,putting);
    tall=mix(tall,.0038,putting);
    tone=mix(tone,vec3(.115,.112,.045),worn*.6);
    tall*=1.-.6*worn;

    // Close mown turf shows its passes. Taller grass shows tufts.
    float shorn=max(putting,max(collar,max(tee,1.-rough)));
    vec2 lawn=q*mix(1.32,2.75,max(putting,.6*tee));
    vec3 a=woven(shortTurf,lawn,mottling);
    a.z/=mix(1.,mix(stain(shortTurf,lawn),stain(shortTurf,mat2(.788,.616,-.616,.788)*lawn*.87+.37),smoothstep(-.06,.06,mottling)),.8);
    // Close to the lens the eye picks out leaves from the gaps between them,
    // so a second, finer crop of the scan restores the contrast of single blades.
    float leafy=1.-smoothstep(.0022,.009,length(fwidth(q)));
    if(leafy>.001){
      vec3 leaf=grain(shortTurf,mat2(.42,.907,-.907,.42)*q*mix(2.9,5.2,putting)+.21);
      a.z=mix(a.z,pow(max(a.z,.02),1.35)*pow(max(leaf.z,.02),1.25)*1.04,leafy*mix(.95,.6,putting));
      a.xy+=(a.xy*.6+leaf.xy*1.1)*leafy*mix(1.,.55,putting);
    }
    vec3 b=woven(longTurf,q*.71,mottling);
    vec3 tuft=grain(longTurf,mat2(.91,.41,-.41,.91)*q*.123),clump=grain(longTurf,q*.0437+.3);
    float depth=mix(1.,.5,putting);
    vec2 bump=mix(b.xy*.95+tuft.xy*.42+clump.xy*.2,a.xy*mix(.62,.4,putting),shorn);
    tone*=mix(mix(1.,b.z,.92)*mix(1.,tuft.z,.42)*mix(1.,clump.z,.3),mix(1.,a.z,depth),shorn);
    tone*=1.+.5*broad+.42*mottling;
    // Seen from a distance a fairway is never one green. Thin and lush places
    // a few steps across run into each other, and the thin ones are browner.
    float sparse=(noise*1.5+mottling*1.9+1.2*(texture2D(turf,q*.137+.29).g-.378))*(1.-putting);
    tone*=1.+sparse*vec3(1.02,.62,.5)*mix(1.,.6,rough);
    float mowing=max(putting,(1.-rough)*(1.-collar));
    if(mowing>.01){
      float edge=1.7*fine+1.1*noise;
      float quilt=mix(clones(q,1.15,edge)*.6+clones(q+17.3,.43,edge)*.45,
        clones(q,.62,edge)*.8+clones(q+9.7,.235,edge)*.75+clones(q-31.,2.4,edge*.5)*.35,putting);
      tone*=1.+quilt*mowing*mix(vec3(.46,.3,.06),vec3(.48,.31,.13),putting);
    }
    vec2 down=normalize(vec2(lane.y,-1.)),acrossGreen=vec2(cos(passes),sin(passes)),upGreen=vec2(-acrossGreen.y,acrossGreen.x);
    vec2 lean=down*mown(lane.x+1.55,3.1)*(1.-rough);
    lean=mix(lean,down*mown(lane.x,.56)*.72,tee);
    lean=mix(lean,upGreen*mown(dot(q,acrossGreen),.56)*.62+acrossGreen*mown(dot(q,upGreen),.56)*.46,putting);
    lean*=1.-collar;

    Ground g;
    g.albedo=tone;
    g.bump=bump;
    g.gloss=mix(.82,.7,putting);
    g.grass=1.;
    g.tall=tall;
    g.lean=lean;
    g.hollow=1.;
    g.rock=0.;
    g.relief=vec3(0.);

    // Along a bluff the fescue and ice plant take over from the rough.
    float bluffs=coastal*smoothstep(-.6,1.6,shore)*(1.-smoothstep(2.6,6.4,shore+4.*broad))*(1.-putting)*(1.-tee);
    native=max(native*(1.-putting)*(1.-tee),bluffs*band(trap,.1)*.86);
    // No mower climbs a bank much steeper than one in two.
    float unmown=smoothstep(.95,.885,up.y+.05*noise+.09*mottling)*smoothstep(1.2,4.,trap)*smoothstep(1.6,4.5,green)*(1.-tee);
    float parched=mix(.34,1.,coastal);
    if(max(native,unmown)>.001){
      vec3 stalks=mix(vec3(.235,.185,.087),vec3(.082,.088,.030),smoothstep(-.09,.13,mottling+.6*noise+.35*broad));
      // Away from the sea wind the same banks stay green.
      vec3 sward=mix(vec3(.052,.078,.021),mix(vec3(.060,.074,.025),vec3(.178,.148,.070),smoothstep(-.1,.1,.9*noise-1.3*mottling+.5*broad)),parched);
      stalks=mix(sward,stalks,clamp(native/max(.001,native+unmown),0.,1.));
      vec4 mound=tussocks(q,1.45),tuffet=tussocks(q+vec2(2.3,8.1),.53);
      stalks*=mix(vec3(.72,.86,.78),vec3(1.34,1.17,1.1),.62*mound.w+.38*tuffet.w);
      stalks*=mix(.68,1.1,smoothstep(.0,.75,mound.z))*mix(.66,1.13,smoothstep(.0,.8,tuffet.z));
      stalks*=1.+.2*whorl(mound,noise*3.)+.24*whorl(tuffet,fine*4.);
      native=max(native,unmown);
      g.albedo=mix(g.albedo,stalks*mix(1.,b.z,.9)*mix(1.,tuft.z,.6),native);
      g.bump=mix(g.bump,b.xy*1.25+tuft.xy*.7+mound.xy*.3+tuffet.xy*.26,native);
      g.hollow*=mix(1.,.7+.3*smoothstep(.05,.7,mound.z),native);
      g.tall=mix(g.tall,(.2+.16*clamp(.5+4.*mottling,0.,1.))*mix(.5,1.2,smoothstep(.05,.8,.65*mound.z+.35*tuffet.z)),native);
      g.lean*=1.-native;
    }
    if(litter>.001){
      vec3 needles=grain(litterGrain,q*.62);
      g.albedo=mix(g.albedo,vec3(.145,.093,.052)*needles.z*(1.+1.4*mottling),litter);
      g.bump=mix(g.bump,needles.xy,litter);
      g.tall*=1.-litter*.86;
      g.grass*=1.-litter;
      g.lean*=1.-litter;
      g.gloss=mix(g.gloss,.92,litter);
    }
    float bare=max(earth,asphalt);
    if(bare>.001){
      vec3 grit=grain(sandGrain,q*1.7),lump=grain(stoneGrain,q*.41);
      vec3 dirt=vec3(.205,.163,.112)*(1.+1.9*noise+1.2*mottling)*grit.z*mix(1.,lump.z,.4);
      vec3 tar=dirt,laid=vec3(grit.xy*1.4+lump.xy*.3*earth,.88);
      if(asphalt>.001){
        vec3 relief;
        pavement(q,path,noise,broad,mottling,tar,relief);
        laid=mix(laid,relief,asphalt);
      }
      g.albedo=mix(g.albedo,mix(dirt,tar,asphalt),bare);
      g.bump=mix(g.bump,laid.xy,bare);
      g.grass*=1.-bare;
      g.tall*=1.-bare;
      g.lean*=1.-bare;
      g.gloss=mix(g.gloss,laid.z,bare);
    }
    g.albedo=mix(g.albedo,vec3(.42,.395,.345)*(1.+.8*noise),kerb);
    g.tall*=1.-kerb;
    g.grass*=1.-kerb;
    g.leaf=vec4(g.albedo,sandy);
    if(sandy>.001){
      vec3 grit=grain(sandGrain,q*4.1),drift=grain(sandGrain,mat2(.8,.6,-.6,.8)*q*.83+.3);
      vec2 ripple=texture2D(turf,q*.21).rg-vec2(.431,.378);
      // Which way the edge lies. The rake is drawn along it, one width of the
      // head after the other, and leaves a low ridge where two passes meet.
      vec2 qx=dFdx(q),qy=dFdy(q);
      float tx=dFdx(areas.z),ty=dFdy(areas.z),turned=qx.x*qy.y-qx.y*qy.x;
      vec2 across=vec2(tx*qy.y-ty*qx.y,ty*qx.x-tx*qy.x)*sign(turned);
      across=dot(across,across)>1e-14?normalize(across):vec2(1.,0.);
      float inward=areas.z+1.1*ripple.x+.5*ripple.y;
      float comb=inward*27.,pass=inward/.52,step1=fwidth(comb),step2=fwidth(pass);
      float tine=cos(comb*6.2831853)*(1.-smoothstep(.12,.45,step1));
      float ridge=(fract(pass)-.5)*2.;
      ridge=ridge*ridge*ridge*(1.-smoothstep(.2,.6,step2));
      float stroke=(lots(vec2(floor(pass),3.)).x-.5)*(1.-smoothstep(.3,.9,step2));
      vec3 dryGrain=vec3(.468,.412,.318)*mix(1.,grit.z,.8)*mix(1.,drift.z,.45)*(1.+.5*ripple.x);
      float damp=smoothstep(.0,-1.1,trap+.6*ripple.y)*.1;
      g.albedo=mix(g.albedo,dryGrain*(1.-damp)*(1.-.07*tine+.05*stroke),sandy);
      g.bump=mix(g.bump,grit.xy*.62+drift.xy*.3+across*(tine*.17+ridge*.14)+ripple*.35,sandy);
      g.grass*=1.-sandy;
      g.tall*=1.-sandy;
      g.lean*=1.-sandy;
      g.gloss=mix(g.gloss,.94,sandy);
    }
    // Turf stands a hand above the sand and hides the sky along the lip. The
    // cut face below it shows roots and earth.
    float grown=fwidth(trap);
    g.hollow*=1.-.5*(1.-smoothstep(-.02,.2,-trap))*sandy-.1*tuftShade(tuft.z,rough);
    g.albedo=mix(g.albedo,vec3(.058,.052,.022),.5*(1.-smoothstep(.01,.035+.6*grown,abs(trap+.01)))*min(1.,.045/(.02+grown)));

    if(coastal>.5){
      float steep=1.-smoothstep(.52,.8,up.y+.12*noise);
      float face=max(1.-smoothstep(-1.4,.9,shore),steep*(1.-smoothstep(7.,13.,shore)));
      float level=smoothstep(.78,.93,up.y)*(1.-smoothstep(1.2,3.6,at.y-tide+1.8*mottling))*(1.-smoothstep(-6.,-1.,shore));
      if(face>.001){
        // Project the scan along each axis. The bedding tilts to the north.
        vec3 w=pow(abs(up),vec3(4.));
        w/=w.x+w.y+w.z;
        vec3 p=at*vec3(.29,.36,.29)+vec3(0.,.05*at.z*.36,0.);
        vec3 sx=grain(stoneGrain,p.zy),sy=grain(stoneGrain,p.xz),sz=grain(stoneGrain,p.xy);
        vec3 cx=grain(stoneGrain,p.zy*.21+.4),cz=grain(stoneGrain,p.xy*.21+.4);
        float ratio=dot(vec3(sx.z,sy.z,sz.z),w)*mix(1.,mix(cx.z,cz.z,w.z/(w.x+w.z+1e-3)),.7);
        vec3 stone=mix(vec3(.215,.178,.132),vec3(.135,.128,.118),smoothstep(-.12,.16,mottling+.7*broad));
        stone*=1.+.22*sin(at.y*2.7+3.*mottling+at.x*.05)*(1.-w.y);
        stone*=ratio;
        // Lichen above the splash line, weed and black algae below it.
        float splash=at.y-tide+1.5*mottling+1.1*noise;
        stone=mix(stone,stone*vec3(1.25,1.18,.72),smoothstep(3.,6.,splash)*smoothstep(.0,.12,mottling+.4*noise)*.6);
        float wet=1.-smoothstep(.5,2.1,splash);
        stone=mix(stone,stone*vec3(.36,.37,.34)+vec3(.003,.005,.001),wet);
        g.albedo=mix(g.albedo,stone,face);
        g.relief=vec3(sy.x*w.y+sz.x*w.z,sx.y*w.x+sz.y*w.z,sx.x*w.x+sy.y*w.y)*1.25+vec3(cz.x*w.z,cx.y*w.x+cz.y*w.z,cx.x*w.x)*.7;
        g.rock=face;
        g.gloss=mix(g.gloss,mix(.87,.36,wet),face);
        g.hollow*=mix(1.,clamp(.42+.62*ratio,.3,1.),face);
        g.grass*=1.-face;
        g.tall*=1.-smoothstep(.2,.7,face);
        g.lean*=1.-face;
      }
      if(level>.001){
        vec3 grit=grain(sandGrain,q*1.4),shingle=grain(stoneGrain,q*.52);
        float wash=1.-smoothstep(.12,.95,at.y-tide+.35*noise);
        vec3 beach=vec3(.355,.302,.226)*grit.z*mix(1.,shingle.z,.5)*mix(1.,.44,wash);
        g.albedo=mix(g.albedo,beach,level);
        g.bump=mix(g.bump,grit.xy+shingle.xy*.35,level);
        g.rock*=1.-level;
        g.gloss=mix(g.gloss,mix(.93,.22,wash),level);
        g.grass*=1.-level;
        g.tall*=1.-level;
        g.lean*=1.-level;
      }
    }
    played(g,rel,fine,putting*(1.-sandy));
    replaced(g,q,g.grass*(1.-sandy)*(1.-native)*(1.-putting)*(1.-collar)*(1.-smoothstep(.0,.4,rough))*mix(1.-tee,1.,wear.w));
    scarred(g,q,sandy);
    return g;
  }
`.replace(/tuftShade\(tuft\.z,rough\)/,'smoothstep(1.,.45,tuft.z)*rough')

// How far a point lies from the edge of the nearest shoe, and which way out.
export const underfoot=/* glsl */`
  uniform vec4 soles[${SOLES}];
  vec3 underfoot(vec2 at){
    vec3 best=vec3(9.,0.,0.);
    for(int i=0;i<${SOLES};i++){
      vec2 d=at-soles[i].xy,a=soles[i].zw;
      if(dot(d,d)>.36)continue;
      d-=a*clamp(dot(d,a)/max(dot(a,a),1e-6),-1.,1.);
      float r=length(d);
      if(r-.047<best.x)best=vec3(r-.047,d/max(r,1e-4));
    }
    return best;
  }
`

// Light leaving a stand of grass, for the shaded ground and for single
// blades alike. Leaves hide their own shade when the sun is at your back,
// pass light on when you look into it and shine when they lie away.
export const turfLight=/* glsl */`
  vec3 turfRadiance(vec3 albedo,vec3 n,vec3 up,vec3 toEye,vec3 toSun,vec2 lean,float grass){
    float low=1.-clamp(toEye.y,0.,1.);
    vec2 view=normalize(toEye.xz+1e-5);
    float facing=dot(view,normalize(toSun.xz));
    float hot=1.+grass*low*(facing>0.?.5*facing:.18*facing);
    float nap=1.+grass*dot(lean,-view)*(.17*low+.05);
    float glow=grass*pow(max(0.,-dot(toEye,toSun)),3.)*low;
    float glance=pow(max(0.,dot(reflect(-toSun,normalize(up+vec3(lean.x,0.,lean.y)*.09)),toEye)),22.);
    // A lawn is not a floor. Upright leaves face a low sun, so turf keeps its
    // brightness toward evening where flat ground would go dark. This is how
    // light leaves a dense canopy that scatters once (Lommel and Seeliger).
    // On a bank turned from the sun a leaf that still faces it stands in the
    // shade of the leaves in front.
    float slant=dot(up,toSun),rise=max(0.,slant);
    float face=min(max(0.,dot(n,toSun)),2.2*rise+.04*smoothstep(-.04,.1,slant));
    float canopy=2.*rise/(rise+max(.12,dot(up,toEye)));
    float relief=mix(1.,min(2.2,face/max(rise,.08)),.55);
    float caught=mix(face,min(canopy,.95)*relief,.42*grass);
    return RECIPROCAL_PI*(albedo*caught*hot*nap+albedo*vec3(1.5,1.3,.42)*glow*.3+
      vec3(.8,1.,.7)*grass*glance*.014*low*(1.+.6*dot(lean,-view)));
  }
  float turfNap(vec3 toEye,vec2 lean,float grass){
    return 1.+grass*dot(lean,-normalize(toEye.xz+1e-5))*(.12*(1.-clamp(toEye.y,0.,1.))+.03);
  }
`

// The slope of a putt, drawn as a caddie's grid. One foot per cell.
export const greenGrid=/* glsl */`
  float gridLine(vec2 coord,float width){
    vec2 delta=abs(fract(coord-.5)-.5);
    vec2 pixel=max(fwidth(coord),vec2(.00005));
    vec2 a=1.-smoothstep(vec2(.0),pixel+width,delta);
    return max(a.x,a.y)*min(1.,.025/max(pixel.x,pixel.y));
  }
  vec4 slopeGrid(vec2 rel,vec2 forward,vec3 up,float green,float clock,float shown){
    vec2 line=vec2(dot(rel,vec2(-forward.y,forward.x)),dot(rel,forward))/.9144;
    vec2 slope=up.xz,fall=vec2(dot(slope,vec2(-forward.y,forward.x)),dot(slope,forward));
    float steep=length(slope);
    vec3 ink=mix(vec3(.82,.88,.80),vec3(.95,.55,.12),smoothstep(.03,.065,steep));
    ink=mix(ink,vec3(.95,.2,.09),smoothstep(.07,.12,steep));
    float lines=gridLine(line,.006);
    vec2 shift=abs(fract(line-fract(clock*(.25+6.*steep))*sign(fall)*step(abs(fall.yx),abs(fall)))-.5);
    vec2 knot=abs(fract(line-.5)-.5);
    float dots=1.-smoothstep(.02,.036+length(fwidth(line))*.3,min(length(vec2(shift.x,knot.y)),length(vec2(shift.y,knot.x))));
    return vec4(ink,shown*(1.-smoothstep(0.,1.2,green))*clamp(lines*.22+dots*.5,0.,1.));
  }
`
