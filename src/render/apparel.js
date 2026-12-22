import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {mesh} from './common.js'
import {panel,surface,thread,fuzz,hide,woven} from './needlework.js'
import {layered,material as scanned} from './materials.js'
import {drapeCode} from './drape.js'
import {fair} from './portrait.js'

// Use the actual surface derivatives to tilt the lighting normals across
// a crease. Heights are in metres, so the detail fades with projected size.
const relief=`
  vec3 ds=dFdx(-vViewPosition),dt=dFdy(-vViewPosition);
  vec3 rs=cross(dt,normal),rt=cross(normal,ds);
  float det=dot(ds,rs);
  vec3 tilt=sign(det)*(dFdx(height)*rs+dFdy(height)*rt);
  if(abs(det)>1.e-12)normal=normalize(abs(det)*normal-tilt*closeup);
`
const cloth=`
  float ridge(float d,float width){
    // A seam finer than a pixel is spread over it, or it breaks into dots.
    float wide=max(width,.75*fwidth(d)),x=d/wide;
    return exp(-x*x)*width/wide;
  }
  // A pressed crease has a shadowed lip and a wider rolled edge.
  float fold(float d,float width){
    return ridge(d,width)-.78*ridge(d-.95*width,.58*width);
  }
`

// The recorded folds, the weave and the seams all tilt the same normal.
const wearDrape=(part,scan,size,depth)=>`
  vec4 fold=folds(drapeMap,wear,rest);
  float gather=clamp(.12+.88*fold.a+(1.-WORN),0.,1.);
  vec3 plain=normal;
  normal=normalize(normal+faceDirection*(toView*((fold.rgb-128./255.)*2.*WORN)));
  // Where the cloth doubled over itself the drawn surface did not.
  normal=normalize(mix(normal,plain,.8*smoothstep(.45,-.15,dot(normal,plain))));
  float fine=1.-smoothstep(.0009,.0042,grainSize());
  if(fine>0.){
    vec4 thread=swatch(${scan},${size},lay);
    normal=bend(normal,faceDirection*thread.xyz*${depth}*fine);
    diffuseColor.rgb*=1.+thread.w*fine;
  }
`+relief+`
  // Little light reaches the bottom of a fold, and what does is coloured
  // by the cloth on either side.
  vec3 deep=pow(vec3(gather),mix(vec3(1.5),vec3(.8),diffuseColor.rgb/(max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))+.001)));
`
const shaded=`
  float folded=mix(1.,gather,.85);
  outgoingLight=outgoingLight-reflectedLight.indirectDiffuse+reflectedLight.indirectDiffuse*deep;
  outgoingLight-=totalSpecular*(1.-.38*folded);
`

// Connect the drape sheet and the weights of the key poses to a garment.
function dressed(material,part,scan,drape){
  const poses=drape?.[part].poses.length??1
  const wear=material.userData.wear=new Float32Array(poses)
  material.userData.poses=drape?.[part].poses
  wear[0]=1
  const compile=material.onBeforeCompile,sheet=drape?layered('drape-'+part,poses):null
  const cloth=scanned(scan)
  material.onBeforeCompile=shader=>{
    compile(shader)
    shader.uniforms.wear={value:wear}
    shader.uniforms.drapeMap=sheet??{value:null}
    shader.uniforms[scan]=cloth
    // The test rig and the caddie's first frame have no recording to wear.
    shader.fragmentShader=`#define WORN ${sheet?'1.':'0.'}\n`+shader.fragmentShader
  }
  return material
}
const pieces=(part,scan,drape)=>drapeCode(part,drape?.[part].poses.length??1)+`uniform sampler2D ${scan};\n`

export function poloMaterial(drape,{color=0x6a0608,badge=true}={}){
  const polo=surface(new T.MeshStandardMaterial({color,roughness:.86}),badge?'golfer-shirt':'caddie-shirt',`
    float x=abs(rest.x),y=rest.y,z=rest.z;
    float front=smoothstep(.032,.09,z);
    float back=1.-smoothstep(-.069,-.032,z);
    float closeup=1.-smoothstep(.002,.012,length(fwidth(rest)));
    float raised=rest.x>0.?armRaise.x:armRaise.y;
    float height=0.;
    float dye=1.;
    // Topstitching around the cuff and the set-in sleeve seam.
    float along=.65765*(x-.197251)-.753324*(y-1.457957);
    float across=.753324*(x-.197251)+.65765*(y-1.457957);
    float sleeve=smoothstep(.198,.242,x);
    float cuff=along-.187;
    float join=x-.182-.274*(y-1.43)+.81*(y-1.43)*(y-1.43);
    float seam=smoothstep(1.305,1.405,y)*ridge(join,.0026);
    dye-=.16*seam+.13*sleeve*ridge(cuff,.0016);
    height-=.0006*seam+.0005*sleeve*ridge(cuff,.0016);
    height+=.0007*sleeve*smoothstep(-.002,.002,cuff);
    dye-=.10*smoothstep(.061,.192,x)*(1.-smoothstep(.193,.24,x))*ridge(y-1.344,.048)*(1.-.39*raised);
    // The throat opens into a narrow double-folded placket. Put the buttons
    // on the same surface as the stitches, including when the torso twists.
    float placket=front*smoothstep(1.355,1.361,y)*(1.-smoothstep(.013,.017,x));
    float by=min(abs(y-1.419),abs(y-1.466));
    float radius=length(vec2(x,by));
    float button=front*(1.-smoothstep(.0044,.0051,radius));
    float holes=1.-smoothstep(.0005,.0009,length(vec2(x,by)-.00125));
    dye-=placket*(.22*ridge(x-.0142,.0016)+.12*ridge(y-1.36,.0016));
    dye-=.26*front*ridge(radius-.0056,.0011);
    height+=.0011*placket+.0021*button;
    dye-=.24*ridge(y-1.51,.026)*(1.-smoothstep(.07,.128,x))*front;
    dye-=.24*ridge(y-1.545,.023)*(1.-smoothstep(.048,.112,x))*back;
    diffuseColor.rgb*=dye;
    // Mother of pearl, dyed to match.
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.5+vec3(.012),button);
    diffuseColor.rgb*=1.-.7*button*holes;
    ${badge?`
    // Screened to the front and back of the shirt so there is no loose
    // badge to intersect the arm, cast a shadow or float above the cloth.
    vec2 chest=(rest.xy-vec2(.106,1.415))/vec2(.027,.009);
    vec2 yoke=(rest.xy-vec2(0.,1.503))/vec2(.029,.008);
    float emblem=0.;
    if(abs(chest.x)<1.&&abs(chest.y)<1.4)emblem=front*embroidery(chest);
    if(abs(yoke.x)<1.&&abs(yoke.y)<1.4)emblem=back*embroidery(yoke);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.66,.6),emblem);
    height+=emblem*.0005;`:''}
  `,shaded+'const float nap=.34;'+fuzz,cloth+thread+'uniform vec2 armRaise;\n'+pieces('polo','pique',drape),
  wearDrape('polo','pique','.105','.62')+'roughnessFactor=mix(roughnessFactor,.34,button);')
  dressed(polo,'polo','pique',drape)
  const compile=polo.onBeforeCompile
  const raised=polo.userData.raised=new T.Vector2()
  polo.onBeforeCompile=shader=>{
    compile(shader)
    shader.uniforms.armRaise={value:raised}
  }
  return polo
}

export function pantsMaterial(drape,{color=0x232324,shorts=false}={}){
  const pants=surface(new T.MeshStandardMaterial({color,roughness:.74}),shorts?'caddie-shorts':'golfer-trousers',`
    float x=abs(rest.x),y=rest.y,z=rest.z;
    float closeup=1.-smoothstep(.002,.014,length(fwidth(rest)));
    float axis=.219-.109*y-.022*smoothstep(.45,.83,y);
    float side=smoothstep(.018,.037,x-axis);
    float seam=side*ridge(z-.022,.0017);
    float press=ridge(x-axis+.013,.006)*smoothstep(.039,.069,z)
      *(1.-smoothstep(.76,.868,y));
    float pocket=smoothstep(.871,.891,y)*(1.-smoothstep(1.001,1.018,y))
      *ridge(z-.027-.497*(y-.89),.0028)*side;
    float welt=ridge(y-.951-.043*x,.0034)*smoothstep(.017,.022,x)*
      (1.-smoothstep(.123,.137,x))*(1.-smoothstep(-.04,.0,z));
    float fly=ridge(x-.018-.3*max(0.,.93-y),.0016)*smoothstep(.06,.09,z)*smoothstep(.88,.9,y)*step(0.,rest.x);
    float height=-.0006*seam+.0014*press-.0019*pocket-.0013*welt-.0006*fly;
    diffuseColor.rgb*=1.-.2*seam-.42*pocket-.4*welt-.22*fly-.25*ridge(y-1.019,.015);
    ${shorts?`float bare=1.-smoothstep(.588,.591,rest.y);
    // Hems shade the knee, and the shin carries less blood than the calf.
    vec3 leg=vec3(.255,.104,.054)*vec3(${fair.map(v=>v.toFixed(3))})*(1.-.42*smoothstep(.56,.59,rest.y))*(1.+.07*sin(rest.y*31.+rest.x*40.));
    diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.3*ridge(rest.y-.606,.0016)),leg,bare);`:''}
  `,shaded+(shorts?'float nap=.3*(1.-bare);':'const float nap=.3;')+fuzz,cloth+pieces('pants','twill',drape),
  wearDrape('pants','twill','.19','.8')+(shorts?`
    if(bare>.5){
      vec4 pores=bumps(rest*900.);
      normal=bend(plain,faceDirection*pores.yzw*.08*(1.-smoothstep(.0005,.003,grainSize())));
      deep=vec3(1.);
      gather=1.;
      roughnessFactor=.55;
    }`:''))
  return dressed(pants,'pants','twill',drape)
}

// Patterns measured in millimetres in the bind pose. A stand behind the
// fall closes the shirt all the way around the back of the neck.
const inner=[[2,1503,99],[29,1527,92],[54,1547,78],[79,1563,46],
  [84,1561,11],[74,1554,-16],[45,1550,-37],[0,1549,-41]]
const roll=[[34,1542,99],[47,1551,90],[66,1568,65],[80,1580,35],
  [82,1588,9],[72,1591,-16],[42,1592,-34],[0,1592,-39]]
const points=[[74,1510,97],[89,1517,84],[101,1528,66],[110,1537,38],
  [106,1541,5],[86,1543,-33],[48,1546,-55],[0,1547,-53]]

export function collar(torso,caddie){
  const pieces=[]
  for(const side of [-1,1]){
    function curve(path){
      return new T.CatmullRomCurve3(path.map(([x,y,z])=>
        new T.Vector3(side*x*.001,y*.001-.976473,z*.001-.002685)))
    }
    const stand=curve(inner),fold=curve(roll),lapel=curve(points)
    pieces.push(panel(40,4,(u,v)=>{
      const p=stand.getPoint(u).lerp(fold.getPoint(u),v)
      return [...p.toArray(),.6+.29*v]
    },side>0))
    pieces.push(panel(40,12,(u,v)=>{
      const p=fold.getPoint(u).lerp(lapel.getPoint(u),v)
      const curl=.002*Math.sin(Math.PI*v)
      p.x+=side*curl*Math.sin(Math.PI*u)
      p.z+=curl*Math.cos(Math.PI*u)
      return [...p.toArray(),1-.05*v-(v===1?.12:0)]
    },side<0))
    // Fold the leading edge of each point back into the placket.
    pieces.push(panel(8,3,(u,v)=>{
      const p=fold.getPoint(0).lerp(lapel.getPoint(0),u)
      return [p.x-side*.0028*v,p.y-.003*v,p.z-.005*v,.41]
    },side>0))
    pieces.push(panel(40,1,(u,v)=>{
      const p=lapel.getPoint(u)
      return [p.x*(1-.085*v),p.y-.003*v,p.z*(1-.089*v),.37]
    },side<0))
  }
  // Ribbed knit, with the ribs running down from the fold.
  const band=surface(new T.MeshStandardMaterial({
    color:caddie?0x6c93ad:0x660708,roughness:.86,vertexColors:true,side:T.DoubleSide
  }),'golfer-collar',`
    float rib=cut.x*190.;
    float seen=1.-smoothstep(.1,.32,fwidth(rib));
    diffuseColor.rgb*=1.-.13*seen*(.5+.5*cos(TAU*rib));
    diffuseColor.rgb*=1.-.2*exp(-pow((cut.y-.9)/.03,2.));
  `,'const float nap=.5;'+fuzz,'const float TAU=6.2831853;\n',`
    float height=.00018*seen*cos(TAU*rib);
    float closeup=1.;
  `+relief)
  mesh(torso,mergeGeometries(pieces),band)
}

function strap(leather){
  return hide(leather.clone(),'golfer-belt',{size:.11,finish:'outgoingLight-=totalSpecular*.45;',shade:`
    float edge=min(cut.y,1.-cut.y);
    float dash=fract(cut.x*270.);
    // Seen from afar the thread and its groove are thinner than a pixel.
    float sewn=1.-smoothstep(.02,.07,fwidth(cut.y)),spaced=1.-smoothstep(.2,.6,fwidth(cut.x*270.));
    float stitch=(1.-smoothstep(.01,.022,abs(edge-.1)))*mix(.7,smoothstep(.2,.3,dash)*(1.-smoothstep(.93,1.,dash)),spaced)*sewn;
    diffuseColor.rgb*=1.-.3*sewn*(1.-smoothstep(.015,.05,abs(edge-.1)));
    diffuseColor.rgb*=1.-.4*(1.-smoothstep(.0,.07,edge));
    diffuseColor.rgb+=.035*stitch;
  `})
}

function sheltered(color){
  const material=new T.MeshStandardMaterial({color,roughness:1,side:T.DoubleSide})
  material.customProgramCacheKey=()=>'waistband-fold'
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      reflectedLight.directDiffuse*=.1;
      reflectedLight.directSpecular*=0.;
      reflectedLight.indirectDiffuse*=.45;
      reflectedLight.indirectSpecular*=.2;`)
  }
  return material
}

// The edges of a small casting turn within a pixel. Spread the highlight
// once they do, or it breaks into separate sparks.
function polished(metal){
  const material=metal.clone()
  material.customProgramCacheKey=()=>'buckle'
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      float pixel=length(fwidth(vViewPosition.xy)),afar=smoothstep(.0003,.0026,pixel);
      roughnessFactor=mix(roughnessFactor,.86,afar);
      // The facets then share the direction of the whole.
      normal=normalize(mix(normal,normalize(vViewPosition),.72*afar));`)
  }
  return material
}

// How far the trousers and the shirt reach from the middle of the waist at
// belt height, every 15 degrees from the front to the back, in millimetres.
// This is the most of any recorded swing, plus a few for the leather.
const girth=[122,125,134,149.5,161.5,167.5,168,165,160,151,137.5,125.5,119]
function waist(a){
  const x=Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))*12/Math.PI,i=Math.min(11,Math.floor(x)),t=x-i
  const at=k=>girth[k<0?-k:k>12?24-k:k]
  const [p,q,r,s]=[at(i-1),at(i),at(i+1),at(i+2)]
  return .0005*(2*q+t*(r-p+t*(2*p-5*q+4*r-s+t*(3*q-p-3*r+s))))
}

const rounded=(w,h,r)=>path=>{
  path.moveTo(-w+r,-h)
  path.lineTo(w-r,-h);path.quadraticCurveTo(w,-h,w,-h+r)
  path.lineTo(w,h-r);path.quadraticCurveTo(w,h,w-r,h)
  path.lineTo(-w+r,h);path.quadraticCurveTo(-w,h,-w,h-r)
  path.lineTo(-w,-h+r);path.quadraticCurveTo(-w,-h,-w+r,-h)
  return path
}

export function waistband(pelvis,leather,trim,slacks){
  // The loops have no recording of their own to wear.
  slacks=woven(new T.MeshStandardMaterial({color:slacks.color,roughness:.8,side:T.DoubleSide}),'belt-loops',{size:.19,nap:.3})
  function edge(a,h,extra=0){
    const r=waist(a)-.003*h+extra
    return [r*Math.sin(a),.045+.045*h,.019+r*Math.cos(a)]
  }
  const belt=panel(96,4,(u,v)=>edge(2*Math.PI*u,v,.0012*Math.sin(Math.PI*v)))
  const top=panel(96,1,(u,v)=>edge(2*Math.PI*u,1,-.005*v))
  const bottom=panel(96,1,(u,v)=>edge(2*Math.PI*u,0,-.019*v),true)
  // The free end runs through the buckle and under a keeper to a round tip.
  const from=.16,to=.86
  const tail=(u,v,lift)=>{
    const a=from+(to-from)*u,left=(1-u)*(to-from)*142
    const taper=left<19?Math.sqrt(Math.max(0,1-(1-left/19)**2)):1
    return edge(a,.5+(.955*(v-.5))*taper,lift+.0012*Math.sin(Math.PI*v))
  }
  const along=geo=>{
    // Keep the stitches the same length as on the belt itself.
    const uv=geo.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setX(i,(from+(to-from)*uv.getX(i))/(2*Math.PI))
    return geo
  }
  const tongue=along(panel(48,6,(u,v)=>tail(u,v,.0027)))
  const rim=[0,1].map(side=>along(panel(48,1,(u,v)=>tail(u,side,.0027*(side?1-v:v)))))
  const keeper=panel(8,14,(u,v)=>{
    const t=2*v-1
    return edge(.41+(u-.5)*.075,.5+.545*t,.0052-.0085*t**10+.0006*Math.sin(Math.PI*u))
  })
  keeper.attributes.uv.array.fill(.5)
  mesh(pelvis,mergeGeometries([belt,bottom,tongue,...rim,keeper]),strap(leather))
  // The waistband of the trousers fills the space between belt and shirt.
  // It lies under the hem together with the upper edge of the belt, in a gap
  // too narrow for the shadow map. In full sun it would show as a row of
  // bright dots.
  mesh(pelvis,mergeGeometries([top,panel(96,2,(u,v)=>{
    const [x,y,z]=edge(2*Math.PI*u,1,-.004-.024*v)
    return [x,y-.0035-.004*v,z]
  })]),sheltered(slacks.color))
  const loops=[]
  for(const a of [-2.37,-1.32,-.614,.98,1.62,2.37]){
    // Doubled cloth with a visible edge, sewn down above and below.
    loops.push(panel(9,18,(u,v)=>{
      const t=2*v-1,side=Math.min(1,Math.min(u,1-u)*9)
      const fold=.0001+.0021*side+.0008*Math.sin(Math.PI*v)+(a>.9&&a<1?.0004:0)-.017*Math.abs(t)**14
      return edge(a+(u-.5)*(.0115/waist(a)),1.27*v-.135,fold)
    }))
  }
  mesh(pelvis,mergeGeometries(loops),slacks)
  // A cast frame with softened edges. The prong rests on its far bar.
  const shape=rounded(.0305,.0265,.0065)(new T.Shape())
  shape.holes.push(rounded(.0235,.0195,.0035)(new T.Path()))
  const frame=new T.ExtrudeGeometry(shape,{depth:.0022,bevelThickness:.0011,bevelSize:.0011,bevelOffset:-.0011,bevelSegments:4,curveSegments:6})
  frame.translate(0,.0675,.1435)
  const prong=new T.TubeGeometry(new T.CatmullRomCurve3([
    new T.Vector3(-.0262,.0675,.1478),new T.Vector3(-.021,.0675,.1492),
    new T.Vector3(0,.0675,.1474),new T.Vector3(.02,.0675,.1472),new T.Vector3(.0296,.0675,.1482)
  ]),20,.0019,8).toNonIndexed()
  const cap=new T.SphereGeometry(.0019,8,6).toNonIndexed().translate(.0296,.0675,.1482)
  mesh(pelvis,mergeGeometries([frame,prong,cap]),polished(trim))
}
