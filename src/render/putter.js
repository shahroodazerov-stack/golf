import * as T from 'three'
import {RADIUS} from '../game/physics.js'
import {mesh} from './common.js'
import {panel,surface,slender} from './needlework.js'
import {turnedPart} from './club-fit.js'

const V=(...p)=>new T.Vector3(...p)

// The front is flat through the impact area. Round the leading edge,
// roll the sole and machine a pocket between the heel and toe weights.
const profile=[
  [13,0],[13,.68],[12.75,.84],[11.8,.95],[10,1],[4,1],[-2,.99],
  [-8,.96],[-11,.89],[-12.6,.73],[-13,.51],[-13,.12],[-13,-.36],
  [-13,-.67],[-12.6,-.83],[-11,-.96],[-9,-1],[-5,-1],[-1,-1],
  [4,-1],[8,-1],[11,-.96],[12.6,-.84],[13,-.68],[13,0]
]

// The pivot is the socket, 5 mm behind the shaft axis. Keep the same
// rigid blade for the stroke, the walk and the close-up celebrations.
const socketX=-.005,headX=-RADIUS-.013
const socketT=.99
function blade(length,cosine,sine){
  const geo=panel(profile.length-1,46,(u,v)=>{
    const [x,y]=profile[Math.round(u*(profile.length-1))]
    const z=.051*Math.sin(Math.PI*(v-.5)),w=Math.abs(z)
    const end=Math.max(0,(w-.044)/.007)
    const cap=Math.cbrt(Math.max(0,1-end**3))
    const pocket=(1-T.MathUtils.smoothstep(w,.022,.038))*T.MathUtils.smoothstep(-x,3,13)
    const cut=.0064*pocket*(1-T.MathUtils.smoothstep(y,-.54,.79))
    // Counter the shaft lean so the sole touches down level. Roll the
    // toe and heel up a little to clear the turf on a sloping green.
    const sole=.004+.013*(y*cap*(1-.112*(w/.051)**2)-.125*(w/.051)**2)
    const down=(sole-sine*z)/cosine
    return [headX-socketX+cap*(.001*x+cut),down/length,z]
  })
  const {uv,position}=geo.attributes
  for(let i=0;i<uv.count;i++){
    const row=Math.round(uv.getX(i)*(profile.length-1))
    uv.setXY(i,profile[row][1],position.getX(i)-headX+socketX)
  }
  return geo
}

function milled(){
  const silver=new T.MeshStandardMaterial({color:0xbabec1,roughness:.33,metalness:1})
  silver.userData.polished=true
  return surface(silver,'putter-head',`
    float x=cut.y;
    float width=abs(rest.z);
    float insert=smoothstep(.0124,.01295,x)*(1.-smoothstep(.034,.037,width))
      *(1.-smoothstep(.58,.65,abs(cut.x)));
    float groove=cut.x*12.+1.6*sin(81.*rest.z);
    float milling=sin(groove*6.283185)*(1.-smoothstep(.29,.85,fwidth(groove)));
    float pocket=(1.-smoothstep(-.007,-.004,x))*(1.-smoothstep(.024,.036,width));
    float alignment=(1.-smoothstep(.00069,.00116,width))*(1.-smoothstep(-.98,-.91,cut.x));
    float sole=smoothstep(.91,.98,cut.x);
    vec2 weight=vec2(x,.035-width);
    float radius=length(weight);
    float ring=1.-smoothstep(.00016,.00048,abs(radius-.0066));
    float recess=1.-smoothstep(.0063,.0069,radius);
    float bolt=1.-smoothstep(.0012,.00155,radius);
    float cap=sole*(.58*ring+.21*recess+.43*bolt);
    diffuseColor.rgb*=(1.-.23*pocket)*(1.-.8*cap);
    // The face is milled copper-grey, the pocket and the insert are matt.
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.093,.096)*(1.+.5*milling),insert);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72),alignment);
  `,'','',`
    metalnessFactor*=1.-alignment;
    roughnessFactor+=.16*pocket+.2*insert+.12*cap;
    float fine=1.-smoothstep(.0003,.0014,grainSize());
    vec4 satin=bumps(rest*vec3(3000.,3000.,420.));
    normal=bend(normal,(satin.yzw*.05+vec3(0.,.16*milling*insert,0.))*fine);
  `)
}

function putterSteel(){
  const steel=new T.MeshStandardMaterial({color:0xc4c7c9,metalness:1,roughness:.13})
  steel.userData.polished=true
  return surface(steel,'putter-shaft','','','',slender)
}

// A flattened paddle grip and continuous taper to the silver tip.
function paddle(holder){
  const rubber=new T.MeshStandardMaterial({color:0x1a1b1b,roughness:.77})
  const grip=turnedPart(V(0,-.134,0),V(0,.159,0),[
    [0,0],[0,.012],[.004,.015],[.01,.016],[.028,.016],[.036,.0154],
    [.15,.015],[.48,.0144],[.73,.014],[.959,.013],[.977,.0133],
    [.993,.0133],[1,.012],[1,0]
  ])
  const {position}=grip.attributes
  for(let i=0;i<position.count;i++){
    const z=position.getZ(i)
    if(z>.0095)position.setZ(i,.0095+.15*(z-.0095))
  }
  grip.computeVertexNormals()
  mesh(holder,grip,surface(rubber,'putter-grip',`
    float endBand=1.-smoothstep(.0024,.004,min(abs(cut.y-.029),abs(cut.y-.983)));
    float thread=sin(cut.y*244.)*sin(cut.x*151.);
    float textureStrength=1.-smoothstep(.004,.019,fwidth(cut.y));
    diffuseColor.rgb*=1.+.34*thread*textureStrength;
    diffuseColor.rgb+=.23*endBand;
  `))
}

export function putter(holder,impact){
  const direction=impact.shaft.clone().multiply(V(1,.906,1))
  const span=impact.shaftLength*direction.length()
  direction.normalize()
  // The longitudinal model coordinate is a fraction of the shaft.
  const length=span/socketT
  paddle(holder)
  const steel=putterSteel()
  const shaft=turnedPart(V(0,.151,0),V(0,span-.067,0),[
    [0,.0072],[.071,.007],[.51,.0059],[.89,.0047],[1,.00445]
  ])
  mesh(holder,shaft,steel)
  // The offset neck bends into the heel. Flare the socket collar and
  // keep the shaft end inside the first ring through the full turn.
  const path=new T.CatmullRomCurve3([
    V(0,span-.072,0),V(0,span-.057,0),V(-.003,span-.053,.003),
    V(-.025,span-.047,.028),V(headX,span-.042,.032),V(headX,span-.006,.032)
  ])
  const socket=new T.TubeGeometry(path,40,.00445,20,false)
  const {position,normal,uv}=socket.attributes,p=V(),n=V()
  for(let i=0;i<position.count;i++){
    const t=uv.getX(i),ring=1-T.MathUtils.smoothstep(Math.abs(t-.083),.015,.038)
    const dr=.0016*T.MathUtils.smoothstep(t,.33,.81)+.00055*ring
    p.fromBufferAttribute(position,i).addScaledVector(n.fromBufferAttribute(normal,i),dr)
    position.setXYZ(i,p.x,p.y,p.z)
  }
  socket.computeVertexNormals()
  mesh(holder,socket,steel)
  for(const part of holder.children)part.geometry.scale(1,1/length,1)
  mesh(holder,blade(length,-direction.y,direction.z),milled(),socketX,socketT,0)
  return length
}
