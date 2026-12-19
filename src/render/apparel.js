import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {mesh,box} from './common.js'
import {panel,surface,thread} from './needlework.js'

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
    float x=d/width;
    return exp(-x*x);
  }
  // A pressed crease has a shadowed lip and a wider rolled edge.
  float fold(float d,float width){
    return ridge(d,width)-.78*ridge(d-.95*width,.58*width);
  }
  float weave(vec3 p){
    vec2 cell=floor((p.xy+vec2(.61,.23)*p.z)*1180.);
    return fract(52.9829189*fract(dot(cell,vec2(.06711,.00584))))-.5;
  }
`

export function poloMaterial(){
  const polo=surface(new T.MeshStandardMaterial({color:0x860b09,roughness:.89}),'golfer-shirt',`
    float x=abs(rest.x),y=rest.y,z=rest.z;
    float front=smoothstep(.032,.09,z);
    float back=1.-smoothstep(-.069,-.032,z);
    float closeup=1.-smoothstep(.002,.012,length(fwidth(rest)));
    float raised=rest.x>0.?armRaise.x:armRaise.y;
    float weaveShade=weave(rest)*closeup;
    float height=weave(rest)*.000052;
    float dye=1.+weaveShade*.075;
    // Topstitching around the cuff and the set-in sleeve seam.
    float along=.65765*(x-.197251)-.753324*(y-1.457957);
    float across=.753324*(x-.197251)+.65765*(y-1.457957);
    float sleeve=smoothstep(.198,.242,x);
    float cuff=along-.203;
    float join=x-.182-.274*(y-1.43)+.81*(y-1.43)*(y-1.43);
    float seam=smoothstep(1.305,1.405,y)*ridge(join,.0034);
    dye-=.071*seam+.09*sleeve*ridge(cuff,.0018);
    height-=.00053*seam+.00039*sleeve*ridge(cuff,.0019);
    height+=.00054*sleeve*smoothstep(-.007,-.003,cuff);

    // Compression gathers around the shoulder when the arm rises. The
    // lower bunching at the waist follows the cloth already in the mesh.
    float pull=along+.42*across+.18*(z-.017);
    float bunch=ridge(along-.078,.082)*smoothstep(.153,.229,x);
    float crease=ridge(pull-.047,.0087)-.77*ridge(pull-.033,.0058)
      +.56*ridge(pull-.081,.0093)-.63*ridge(pull-.093,.0061);
    height+=bunch*crease*(.00072+.00115*raised);
    float armpit=smoothstep(.061,.192,x)*(1.-smoothstep(.193,.24,x));
    float flank=y-.39*x+.015*sin(19.*x+2.*z);
    height+=armpit*(.0017*ridge(flank-1.215,.014)-.002*ridge(flank-1.233,.006)
      +.0022*ridge(flank-1.249,.013))*(.52+.76*front);
    // When both hands rise, the cloth pulls taut across the shoulder
    // blades. Wrinkles flatten out as the arms come back down.
    float reach=smoothstep(.36,.76,min(armRaise.x,armRaise.y));
    float compression=reach*back*(1.-smoothstep(.062,.162,abs(rest.x-.013)))
      *smoothstep(1.166,1.258,y)*(1.-smoothstep(1.433,1.483,y));
    if(compression>0.){
      float level=y+.22*x*x+.0033*sin(16.*rest.x+28.*y);
      float span=.56+.44*sin(39.*rest.x+14.*y);
      float folds=fold(level-1.434,.008)+.9*fold(level-1.411,.008)
        +.57*span*fold(level-1.391,.009)+.21*fold(level-1.378,.007)
        +.57*fold(level-1.363,.009)+.66*fold(level-1.34,.011)
        +.97*fold(level-1.319,.009)+.44*span*fold(level-1.274,.016)
        +.65*span*fold(level-1.249,.01)+.48*fold(level-1.201,.012);
      height+=compression*.0043*folds;
      dye*=1.+compression*(.45*folds-.19);
    }
    // Radiating folds in the yoke meet tightly bunched short sleeves.
    float fan=x+.52*(y-1.487)+.003*sin(74.*x+13.*y);
    float gather=smoothstep(.046,.091,x)*(1.-smoothstep(.151,.224,x))
      *smoothstep(1.415,1.493,y)*(1.-smoothstep(1.554,1.572,y));
    float yokeWave=.87*fold(fan-.084,.007)+fold(fan-.108,.009)
      +.6*fold(fan-.125,.009)+fold(fan-.156,.011)+.47*fold(fan-.174,.005);
    float turn=along+.073*across+.127*z+.008*sin(32.*across-24.*z+23.*along);
    float bunchWave=fold(turn-.027,.008)*smoothstep(-.042,.028,across)
      +.76*fold(turn-.058,.007)+.43*fold(turn-.069,.006)
      +.71*fold(turn-.098,.012)+fold(turn-.132,.008)*(1.-smoothstep(-.024,.039,across))
      +.49*fold(turn-.161,.006);
    float sleeveFold=raised*smoothstep(.174,.23,x)*smoothstep(-.02,.055,along)
      *(1.-smoothstep(.143,.205,along));
    float pucker=1.27*gather*yokeWave*raised+.79*sleeveFold*bunchWave;
    height+=.0037*pucker;
    dye+=.27*pucker-.07*sleeveFold;
    dye-=.13*armpit*ridge(y-1.344,.048)*(1.-.39*raised);
    dye-=.16*ridge(y-1.061,.018);
    // The throat opens into a narrow double-folded placket. Put the buttons
    // on the same surface as the stitches, including when the torso twists.
    float placket=front*smoothstep(1.355,1.361,y)*(1.-smoothstep(.013,.017,x));
    float by=min(abs(y-1.419),abs(y-1.466));
    float radius=length(vec2(x,by));
    float button=front*(1.-smoothstep(.0037,.0051,radius));
    float thread=1.-smoothstep(.00051,.0011,length(vec2(x,by)-.00125));
    dye+=placket*(.069-.29*ridge(x-.0142,.0022)-.14*ridge(y-1.36,.002));
    dye+=button*(.47-.46*thread)-.20*front*ridge(radius-.0052,.0014);
    height+=.0016*placket+.0033*button;
    float dart=smoothstep(1.493,1.522,y)*ridge(x-.81*(y-1.509),.0055);
    dye-=.32*dart*front;
    dye-=.31*ridge(y-1.51,.026)*(1.-smoothstep(.07,.128,x))*front;
    dye-=.33*ridge(y-1.545,.023)*(1.-smoothstep(.048,.112,x))*back;
    diffuseColor.rgb*=dye;
    // Screened to the front and back of the shirt so there is no loose
    // badge to intersect the arm, cast a shadow or float above the cloth.
    vec2 chest=(rest.xy-vec2(.106,1.415))/vec2(.027,.009);
    vec2 yoke=(rest.xy-vec2(0.,1.503))/vec2(.029,.008);
    float emblem=0.;
    if(abs(chest.x)<1.&&abs(chest.y)<1.4)emblem=front*embroidery(chest);
    if(abs(yoke.x)<1.&&abs(yoke.y)<1.4)emblem=back*embroidery(yoke);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.81,.76,.64),emblem);
    height+=emblem*.00042;
  `,'outgoingLight-=.23*totalSpecular;',cloth+thread+'uniform vec2 armRaise;\n',relief)
  const compile=polo.onBeforeCompile
  const raised=polo.userData.raised=new T.Vector2()
  polo.onBeforeCompile=shader=>{
    compile(shader)
    shader.uniforms.armRaise={value:raised}
  }
  return polo
}

export function pantsMaterial(){
  return surface(new T.MeshStandardMaterial({color:0x2b2b2a,roughness:.78}),'golfer-trousers',`
    float x=abs(rest.x),y=rest.y,z=rest.z;
    float closeup=1.-smoothstep(.002,.014,length(fwidth(rest)));
    float axis=.219-.109*y-.022*smoothstep(.45,.83,y);
    float side=smoothstep(.018,.037,x-axis);
    float seam=side*ridge(z-.022,.002);
    float press=ridge(x-axis+.013,.007)*smoothstep(.039,.069,z)
      *(1.-smoothstep(.76,.868,y));
    float pocket=smoothstep(.871,.891,y)*(1.-smoothstep(1.001,1.018,y))
      *ridge(z-.027-.497*(y-.89),.0041)*side;
    float welt=ridge(y-.951-.043*x,.0048)*smoothstep(.017,.022,x)*
      (1.-smoothstep(.123,.137,x))*(1.-smoothstep(-.04,.0,z));
    float knee=ridge(y-.514,.072)*(1.-smoothstep(.011,.071,z));
    float breakLine=y+.26*z+.14*(x-axis);
    float wrinkle=ridge(breakLine-.129,.011)-ridge(breakLine-.151,.008);
    float weaveShade=weave(rest)*closeup;
    float height=.0001*weave(rest)-.00053*seam+.0018*press-.0017*pocket
      -.0011*welt+.0021*knee*sin(151.*y+41.*x+19.*z)+.0024*wrinkle;
    diffuseColor.rgb*=1.+.067*weaveShade-.096*seam-.22*pocket-.24*welt-.25*ridge(y-1.019,.015);
  `,'',cloth,relief)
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
  const band=new T.MeshStandardMaterial({
    color:caddie?0x739ab5:0x7e0c0c,roughness:.82,vertexColors:true,side:T.DoubleSide
  })
  mesh(torso,mergeGeometries(pieces),band)
}

export function waistband(pelvis,leather,trim,slacks){
  const signed=a=>Math.sign(a)*Math.abs(a)**.834
  function edge(a,h,extra=0){
    return [(.173-.004*h+extra)*signed(Math.sin(a)),.045+.045*h,
      .019+(.122-.002*h+extra)*signed(Math.cos(a))]
  }
  const belt=panel(80,4,(u,v)=>edge(2*Math.PI*u,v,.0016*Math.sin(Math.PI*v)))
  const top=panel(80,1,(u,v)=>edge(2*Math.PI*u,1,-.026*v))
  const bottom=panel(80,1,(u,v)=>edge(2*Math.PI*u,0,-.019*v),true)
  mesh(pelvis,mergeGeometries([belt,top,bottom]),leather)
  const loops=[]
  for(const a of [-2.37,-1.32,-.614,.614,1.32,2.37]){
    loops.push(panel(5,12,(u,v)=>{
      const fold=.0049+.0015*Math.sin(Math.PI*v)-.033*(2*v-1)**8
      return edge(a+(u-.5)*.117,1.29*v-.135,fold)
    }))
  }
  mesh(pelvis,mergeGeometries(loops),slacks)
  box(pelvis,trim,0,.067,.144,.062,.039,.008)
  box(pelvis,leather,-.002,.067,.149,.048,.027,.004)
  box(pelvis,trim,-.011,.067,.152,.035,.004,.003)
}
