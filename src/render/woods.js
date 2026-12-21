import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RADIUS} from '../game/physics.js'
import {driverLoft,driverOffset} from './wood.js'
import {mesh} from './common.js'
import {panel,surface} from './needlework.js'
import {fitClub,fitRay,impactGrip,rubberGrip,turnedPart} from './club-fit.js'

const V=(...args)=>new T.Vector3(...args)
const {sin,cos,abs,PI}=Math
const ease=(x,a,b)=>T.MathUtils.smoothstep(x,a,b)

// Cross sections from the leading edge to the back of the head. The toe
// is longer than the heel. Both the crown and sole close on the same rim.
// Each row gives depth, width factor, camber, crown, sole and toe bias.
const fairwaySections=[
  [2,1.035,0,19.9,17.9,0],
  [7,1.077,0,22.2,18,0],
  [16,1.113,0,23.5,17.3,-1],
  [32,1.106,.7,23.4,16.1,-3],
  [48,1.013,.6,20.4,14.2,-4],
  [63,.849,-1,16.4,10.5,-6],
  [74,.61,-2,11,7,-7],
  [80,.32,-3,5,4,-8],
  [82,0,-4,0,0,-8]
]

// A deeper pear-shaped crown falls towards the heel. The recessed
// sole rises at the trailing edge around a low rear weight. Dimensions
// are estimates in millimetres. The footage resolves the silhouette.
const driverSections=[
  [2,1.035,0,26.5,24.4,0],
  [6,1.073,.3,29.8,25.1,0],
  [15,1.115,1,33.1,26.7,.5],
  [29,1.148,1.4,34,27.5,1.2],
  [46,1.129,1.6,33,26.1,2.3],
  [65,1.025,1.1,29,22.9,3.2],
  [82,.864,0,22.5,18,4.1],
  [95,.608,-1,14.8,12.7,4.9],
  [103,.349,-2,7.7,6.6,5.5],
  [106,0,-2,0,0,6]
]

function forgedHead(driver){
  const loft=driver?driverLoft:14*PI/180
  const sections=driver?driverSections:fairwaySections
  const faceHeight=driver?.024:.018
  // On the fairway the ball sits lower against the same lofted face.
  const mid=driver?-.005:-.009
  const center=mid*cos(loft)-RADIUS*sin(loft)
  const columns=52
  function outline(u){
    const f=sin((u-.5)*PI)
    const z=f*(driver?(f<0?.049:.055):(f<0?.05:.045))
    const arch=Math.max(0,1-abs(f)**2.4)**(1/2.4)
    return {z,arch}
  }
  // Bulge across the face and roll down its height. The centre of the
  // ball is the origin. A vertex at (z,h)=(0,0) is exactly tangent.
  function strike(u,v){
    const {z,arch}=outline(u)
    const h=mid+faceHeight*arch*(2*v-1)-.044*z
    // A flatter central strip on the three-wood preserves the delivered
    // loft on the two contact heights. Round the leading edge and lip.
    const roll=driver?h:Math.max(0,abs(h+.00675)-.008)
    const x=-RADIUS-z*z/.608-roll*roll/.51
    return V(x*cos(loft)-h*sin(loft),x*sin(loft)+h*cos(loft),z)
  }
  const face=panel(columns,24,(u,v)=>strike(u,v).toArray(),true)
  // Keep grooves straight across the curved insert. Store distances
  // along and across the lofted plane before the club-space transform.
  const {position:points,uv:lines}=face.attributes
  for(let i=0;i<points.count;i++){
    const h=points.getY(i)*cos(loft)-points.getX(i)*sin(loft)
    lines.setXY(i,points.getZ(i),h-mid)
  }
  function shell(top){
    const curves=Array.from({length:columns+1},(_,i)=>{
      const u=i/columns,{z,arch}=outline(u),front=strike(u,top?1:0)
      const path=sections.map(([depth,width,rise,crown,sole,bias])=>{
        const offset=T.MathUtils.lerp(front.x,-RADIUS-.003*(1-arch)*width,ease(depth,0,38))
        const rail=top?0:driver?
          .0035*ease(depth,9,28)*(1-ease(depth,66,92))*(1-ease(abs(z),.012,.026)):
          .0012*ease(depth,5,21)*(1-ease(depth,47,71))*Math.exp(-(((abs(z)-.023)/.006)**2))
        const y=center+.001*rise-.044*z*width+arch*(.001*(top?crown:-sole)+rail)
        return V(offset-.001*depth,y,z*width+.001*bias)
      })
      return new T.CatmullRomCurve3([front,...path])
    })
    return panel(columns,36,(u,v)=>{
      const p=curves[Math.round(u*columns)].getPoint(v)
      return p.toArray()
    },top)
  }
  const sole=shell(false),{uv}=sole.attributes
  for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)+2)
  return {face,body:mergeGeometries([shell(true),sole]),heel:driver?V(-.043,center+.012,-.039):V(-.037,center+.009,-.038)}
}

// The shaft is fixed to the heel below the grip. The ferrule flares as
// it enters the crown and a polished band catches the light above it.
function graphite(holder,grip,heel,finishName){
  rubberGrip(holder,grip,heel)
  const axis=heel.clone().sub(grip).normalize()
  const shaft=turnedPart(grip.clone().addScaledVector(axis,.136),heel,[
    [0,.0064],[.16,.00615],[.53,.00541],[.84,.00455],[.911,.0043],
    [.919,.0059],[.935,.0063],[.949,.0063],[.95,.0071],[.961,.0071],[1,.0094]
  ])
  mesh(holder,shaft,finish(finishName))
}

const reflected=`
  vec3 ray=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
  float sky=smoothstep(-.17,.25,ray.y);
  float line=1.-smoothstep(.014,.119,abs(ray.y));
  vec3 env=mix(vec3(.054,.07,.045),vec3(.26,.336,.432),sky)+line*.13;
  float peak=max(totalSpecular.r,max(totalSpecular.g,totalSpecular.b));
  vec3 glint=totalSpecular*(.75/(1.+1.33*peak));
  vec3 base=outgoingLight-totalSpecular;
`

function finish(kind){
  const steel=kind==='face'
  const mat=new T.MeshStandardMaterial({
    color:steel?0xa0abb1:0x151921,metalness:steel?.72:.37,
    roughness:steel?.36:kind.endsWith('shaft')?.31:.23
  })
  mat.userData.polished=true
  mat.userData.reflectsSky=kind==='fairway-shaft'
  if(steel)return surface(mat,'wood-face',`
    float row=cut.y/.00312;
    float visibility=1.-smoothstep(.28,.85,fwidth(row));
    float groove=1.-smoothstep(.032,.104,abs(fract(row)-.5));
    float extent=abs(cut.x)+1.94*abs(cut.y);
    float ends=smoothstep(.005,.008,abs(cut.x))*(1.-smoothstep(.043,.046,extent));
    float score=visibility*groove*ends;
  `,reflected+`
    outgoingLight=(.57*base+glint+.74*env)*(1.-.61*score);
  `)
  if(kind==='driver')return surface(mat,'driver-crown',`
    float sole=step(1.5,cut.x);
    float x=cut.x-2.*sole-.5;
    float y=cut.y;
    float rim=1.-smoothstep(.06,.072,y);
    float arc=abs(x)-(.247-.17*y);
    float track=smoothstep(.139,.152,y)*(1.-smoothstep(.641,.658,y));
    float strut=track*(1.-smoothstep(.025,.031,abs(arc)));
    float slash=track*(1.-smoothstep(.003,.008,abs(arc-.055)));
    vec2 centre=(vec2(x,y)-vec2(0.,.711))/vec2(.066,.065);
    float socket=1.-smoothstep(.63,.71,length(centre));
    float rimLight=1.-smoothstep(.07,.14,abs(length(centre)-.93));
    float metal=sole*(.69*strut+.96*rimLight+.61*rim+.23*socket);
    vec2 weave=vec2(x*74.,y*63.);
    float visible=1.-smoothstep(.18,.73,length(fwidth(weave)));
    float carbon=visible*sin(6.283*(weave.x+weave.y))*cos(6.283*(weave.x-weave.y));
    float stripe=(1.-sole)*(1.-smoothstep(.002,.004,abs(x+.013)))*
      smoothstep(.14,.15,y)*(1.-smoothstep(.252,.264,y));
    diffuseColor.rgb+=metal*.076+sole*slash*vec3(.192,.046,.018);
  `,reflected+`
    outgoingLight=base+glint+env*(.038+.013*carbon+metal)+.19*metal+.34*stripe;
  `)
  if(kind.endsWith('shaft'))return surface(mat,'wood-'+kind,`
    float band=1.-smoothstep(.003,.006,abs(cut.y-.913));
    float trim=1.-smoothstep(.001,.0025,abs(cut.y-.929));
    float ferrule=smoothstep(.911,.919,cut.y);
    diffuseColor.rgb*=1.-.48*ferrule;
  `,reflected+(kind==='fairway-shaft'?`
    // The silver shaft spans about one pixel at address. Average
    // reflections around the cylinder as the fine highlight narrows.
    float width=smoothstep(.056,.287,fwidth(cut.x));
    vec3 silver=mix(env,vec3(.137,.16,.182),.78*width);
    outgoingLight=base+glint+silver*(.77+.38*band+.29*trim-.66*ferrule);
  `:`
    outgoingLight=base+glint+env*(.17+.58*band+.29*trim-.12*ferrule);
  `))
  return surface(mat,'wood-shell',`
    float bottom=step(1.5,cut.x);
    float x=cut.x-2.*bottom-.5;
    float waist=abs(x)-.161-.045*cut.y;
    float run=smoothstep(.091,.19,cut.y)*(1.-smoothstep(.604,.774,cut.y));
    float rail=(1.-smoothstep(.013,.023,abs(waist)))*run;
    float accent=(1.-smoothstep(.002,.005,abs(waist-.027)))*run;
    float weight=length((vec2(x,cut.y)-vec2(0.,.686))/vec2(.063,.048));
    float disk=1.-smoothstep(.86,.98,weight);
    float ring=1.-smoothstep(.022,.14,abs(weight-1.));
    float crown=1.-bottom;
    float sight=(1.-smoothstep(.003,.013,abs(abs(x)-.245*(cut.y-.19))))
      *smoothstep(.181,.206,cut.y)*(1.-smoothstep(.257,.268,cut.y));
    vec2 grid=vec2(63.*x,48.*cut.y);
    float visibility=1.-smoothstep(.24,.81,length(fwidth(grid)));
    float twill=sin(6.283*(grid.x+grid.y))*cos(6.283*(grid.x-grid.y));
    float fiber=visibility*twill*crown;
    float rim=1.-smoothstep(.031,.046,cut.y);
    float metal=.18*rim+bottom*(.63*rail+.3*disk+.56*ring);
    diffuseColor.rgb+=bottom*accent*vec3(.159,.033,.01)+.106*metal;
  `,reflected+`
    float edge=smoothstep(.31,.47,abs(x));
    outgoingLight=base+glint+env*(.062+.009*fiber+.021*edge+.65*metal)+.48*sight*crown;
  `)
}

export function threeWood(holder,pose,height){
  const origin=impactGrip(pose,height)
  const {body,face,heel}=forgedHead(false)
  // The fairway strike is 13.5 mm lower on the insert. Slide the entire
  // club up the lofted plane, bringing the hands closer to the ground.
  const lift=height>.039?0:.0135
  const loft=14*PI/180
  const shift=V(-lift*sin(loft),lift*cos(loft),0)
  const grip=origin.clone().add(V(0,height-RADIUS-.033,0)).add(shift)
  body.translate(...shift)
  face.translate(...shift)
  heel.add(shift)
  graphite(holder,grip,heel,'fairway-shaft')
  mesh(holder,body,finish('body'))
  mesh(holder,face,finish('face'))
  return fitRay(holder,pose,origin,grip,heel)
}

// The face sits higher against a ball played off the turf. Use the
// same casting and loft, changing the strike height on the face.
export function driver(holder,pose,height){
  const grip=impactGrip(pose,height)
  const {body,face,heel}=forgedHead(true)
  const [dx,dy]=driverOffset(height>.039,RADIUS)
  body.translate(dx,dy,0)
  face.translate(dx,dy,0)
  heel.add(V(dx,dy,0))
  graphite(holder,grip,heel,'shaft')
  mesh(holder,body,finish('driver'))
  mesh(holder,face,finish('face'))
  return fitClub(holder,pose,grip,heel)
}
