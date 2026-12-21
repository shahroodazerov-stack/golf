import * as T from 'three'
import {RADIUS} from '../game/physics.js'
import {mesh} from './common.js'
import {panel,surface} from './needlework.js'

const V=(...p)=>new T.Vector3(...p)

// The front is flat through the impact area. Round the leading edge,
// roll the sole and machine a pocket between the heel and toe weights.
const profile=[
  [13,0],[13,.68],[12.75,.84],[11.8,.95],[10,1],[4,1],[-2,.99],
  [-8,.96],[-11,.89],[-12.6,.73],[-13,.51],[-13,.12],[-13,-.36],
  [-13,-.67],[-12.6,-.83],[-11,-.96],[-9,-1],[-5,-1],[-1,-1],
  [4,-1],[8,-1],[11,-.96],[12.6,-.84],[13,-.68],[13,0]
]

function blade(stroke){
  const half=stroke?.02:.0105
  const geo=panel(profile.length-1,46,(u,v)=>{
    const [x,y]=profile[Math.round(u*(profile.length-1))]
    const z=.051*Math.sin(Math.PI*(v-.5)),w=Math.abs(z)
    const end=Math.max(0,(w-.044)/.007)
    const cap=Math.cbrt(Math.max(0,1-end**3))
    const pocket=(1-T.MathUtils.smoothstep(w,.022,.038))*T.MathUtils.smoothstep(-x,3,13)
    const cut=.0064*pocket*(1-T.MathUtils.smoothstep(y,-.54,.79))
    // Take the shaft lie out of the sole while the club is grounded.
    const sole=half*(y*cap*(1-.112*(w/.051)**2)-.088*(w/.051)**2)
    return [cap*(.001*x+cut),sole-(stroke?.371*z:0),z]
  })
  const {uv}=geo.attributes
  for(let i=0;i<uv.count;i++){
    const row=Math.round(uv.getX(i)*(profile.length-1))
    uv.setX(i,profile[row][1])
  }
  return geo
}

function milled(){
  const silver=new T.MeshStandardMaterial({color:0xa4acaf,roughness:.31,metalness:.77})
  silver.userData.polished=true
  return surface(silver,'putter-head',`
    float width=abs(rest.z);
    float insert=smoothstep(.0124,.01295,rest.x)*(1.-smoothstep(.034,.037,width))
      *(1.-smoothstep(.58,.65,abs(cut.x)));
    float groove=cut.x*12.+1.6*sin(81.*rest.z);
    float milling=sin(groove*6.283185)*(1.-smoothstep(.29,.85,fwidth(groove)));
    float pocket=(1.-smoothstep(-.007,-.004,rest.x))*(1.-smoothstep(.024,.036,width));
    float alignment=(1.-smoothstep(.00069,.00116,width))*(1.-smoothstep(-.98,-.91,cut.x));
    diffuseColor.rgb*=1.-.23*pocket+insert*(.39+.18*milling);
  `,`
    vec3 ray=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
    float sky=smoothstep(-.28,.2,ray.y);
    float glint=1.-smoothstep(.015,.147,abs(ray.y));
    vec3 reflection=mix(vec3(.045,.073,.053),vec3(.29,.36,.42),sky)+.18*glint;
    float peak=max(totalSpecular.r,max(totalSpecular.g,totalSpecular.b));
    vec3 shine=totalSpecular*(.66/(1.+peak));
    outgoingLight=.47*(outgoingLight-totalSpecular)+shine
      +reflection*(1.-.53*pocket-.25*insert)+vec3(.53)*alignment;
    outgoingLight*=1.-.92*insert*(1.-insert);
  `)
}

export function putterSteel(){
  const steel=new T.MeshStandardMaterial({color:0xc5cace,metalness:.72,roughness:.23})
  steel.userData.polished=true
  return surface(steel,'putter-shaft','',`
    vec3 skyRay=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
    float sky=smoothstep(-.19,.17,skyRay.y);
    float horizon=1.-smoothstep(.0,.15,abs(skyRay.y));
    vec3 reflection=mix(vec3(.058,.069,.045),vec3(.254,.314,.38),sky)+.24*horizon;
    outgoingLight=(outgoingLight+reflection)*(.33+.67*sky);
  `)
}

export function putterHead(holder,steel,stroke){
  // The shaft tip in a swing pose marks the centre of the ball. Place
  // the striking plane one ball radius behind it. During a carry the
  // hand rolls the putter about its original, centred head pivot.
  const x=stroke?-RADIUS-.013:-.005
  const y=stroke?1.004:.99
  const heel=stroke?.029:.024
  const path=new T.CatmullRomCurve3([
    V(0,.919,0),V(0,.935,0),V(x*.16,.943,.15*heel),V(x*.82,.958,.84*heel),
    V(x,.967,heel),V(x,.987,heel)
  ])
  // Flare the narrow socket into the heel and round off its collar.
  const socket=new T.TubeGeometry(path,32,.0038,16,false)
  const {position,normal,uv}=socket.attributes,p=V(),n=V()
  for(let i=0;i<position.count;i++){
    const t=uv.getX(i),ring=1-T.MathUtils.smoothstep(Math.abs(t-.089),.013,.043)
    const dr=.0014*T.MathUtils.smoothstep(t,.43,.91)+.00045*ring
    p.fromBufferAttribute(position,i).addScaledVector(n.fromBufferAttribute(normal,i),dr)
    position.setXYZ(i,p.x,p.y,p.z)
  }
  socket.computeVertexNormals()
  mesh(holder,socket,steel)
  mesh(holder,blade(stroke),milled(),x,y,0)
}
