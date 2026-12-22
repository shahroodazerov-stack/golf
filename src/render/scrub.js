import * as T from 'three'
import { random } from '../game/course.js'
import { smooth } from '../game/physics.js'
import { noise3 } from './cliff.js'
import { plant } from './trees.js'

// What grows where no mower goes: tussocks of fescue along the edge of a
// bluff and on its steep faces, with low coyote brush in the lee of them.
const BLADES=96,CHUNK=48
// How much of the picture a pixel covers, in metres, where thinning starts.
const CLOSE=.011
const TURF=.055

// One tussock of a unit height. Blades leave a common crown, lean outward
// and droop at the tip. The normals belong to the mound, not to the blade.
function tussock(){
  const rng=random(90121),xyz=[],normal=[],blade=[],index=[]
  for(let i=0;i<BLADES;i++){
    // Any first part of the blades is spread over the whole tussock.
    const a=i*.5698403%1*6.2832+.3*rng(),out=Math.sqrt((i*.7548777+.2)%1),h=(.42+.7*rng())*(1-.3*out*out)
    const [s,c]=[Math.sin(a),Math.cos(a)],root=.05+.27*out*rng(),lean=.1+.72*out*(.5+rng()),twist=a+2.4*(rng()-.5)
    const w=.0055+.006*rng(),[tx,tz]=[Math.cos(twist),-Math.sin(twist)],n=xyz.length/3,tone=rng()
    const at=(t,side)=>{
      const reach=root+lean*h*t**1.7,y=h*(t-.2*out*t*t)
      xyz.push(s*reach,y,c*reach)
      // Width is added in the shader, never thinner than the picture shows.
      blade.push(side*tx*w*(1-.75*t),side*tz*w*(1-.75*t),t,tone)
      const m=new T.Vector3(s*(.12+.5*out),1,c*(.12+.5*out)).normalize()
      normal.push(m.x,m.y,m.z)
    }
    at(0,-1);at(0,1);at(.55,-1);at(.55,1);at(1,0)
    index.push(n,n+1,n+3,n,n+3,n+2,n+2,n+3,n+4)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
  g.setAttribute('blade',new T.Float32BufferAttribute(blade,4))
  g.setIndex(index)
  return g
}

function fescue(){
  const m=new T.MeshLambertMaterial({side:T.DoubleSide})
  m.customProgramCacheKey=()=>'fescue'
  m.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 blade;varying vec2 vBlade;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      vBlade=blade.zw;
      {
        vec3 root=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        float pixel=length(cameraPosition-root)/(projectionMatrix[1][1]*450.);
        // Fewer blades are drawn far away, so the rest carry their breadth.
        transformed.xz+=blade.xy*clamp(pixel/float(${CLOSE}),1.,8.);
      }`)
    shader.fragmentShader='varying vec2 vBlade;\n'+shader.fragmentShader
      // A blade lets through nearly half of the light behind it, warmer.
      .replace('#include <lights_lambert_pars_fragment>',T.ShaderChunk.lights_lambert_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;',`
        float against=max(0.,dot(-geometryViewDir,directLight.direction));
        vec3 irradiance=(.72*dotNL+.16+vec3(.95,.72,.34)*.62*against*against*against)*directLight.color;`))
      // Blades are lit from any side, so both faces share one normal.
      .replace('#include <normal_fragment_begin>','float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        // Dark at the crown, bleached at the tip.
        diffuseColor.rgb*=mix(.46,1.14,smoothstep(0.,.8,vBlade.x))*(.7+.55*vBlade.y);
        diffuseColor.rgb*=mix(vec3(1.),vec3(1.26,1.1,.82),smoothstep(.6,1.,vBlade.x)*step(.55,vBlade.y));`)
  }
  return m
}

// Places in course coordinates. Exported for the tests.
export function scrubPlan(c){
  const rng=random(c.number*7717+5),tufts=[],bushes=[]
  if(!c.coast)return {tufts,bushes}
  const step=.92
  for(let d=-24;d<c.length+48;d+=step){
    const middle=c.center(Math.min(Math.max(0,d),c.length))
    for(let u=-96;u<=96;u+=step){
      const x=middle+u+.8*step*(rng()-.5),e=d+.8*step*(rng()-.5),pick=rng(),size=rng(),yaw=rng()
      const shore=c.shore(x,e)
      if(shore<.35||shore>46)continue
      if(c.sand(x,e)<1.3||c.green(x,e)<2.6||e<16&&Math.abs(x)<7)continue
      const patch=noise3(x*.16,3.1,e*.16)+.5*noise3(x*.47,9.2,e*.47)
      const edge=smooth(5.4,1.1,shore+2.6*patch)
      let steep=0,n=null
      if(edge<.97){
        // Most of the ground is level. A coarse look is enough to pass it by.
        n=c.normal(x,-e)
        steep=smooth(.925,.85,n.y)
      }
      const share=Math.max(edge*.8,steep*(.74+.4*patch))
      // Seed falls near its parent, so thin growth stands in families.
      if(.45*pick+.55*smooth(-.55,.6,noise3(x*.62,5.7,e*.62))>share)continue
      n??=c.normal(x,-e)
      const y=c.height(x,-e)
      if(y-(c.sea??-99)<2.5)continue
      const dry=Math.min(1,Math.max(0,.4+.75*patch+.4*edge-.34*steep*(1-edge)+.55*(size-.5)))
      tufts.push({x,y:y-TURF,z:-e,h:(.3+.36*size)*(1+.25*edge),w:.62+.5*yaw,yaw:yaw*6.283,dry,nx:n.x*.55,nz:n.z*.55})
      if(steep>.6&&patch>-.02&&pick<.03*share||edge>.5&&patch>.3&&pick<.012)bushes.push({x,z:-e,y,h:.75+.95*size,w:1.3+1.7*yaw})
    }
  }
  return {tufts,bushes}
}

export function scrub(scene,c){
  const {tufts,bushes}=scrubPlan(c)
  for(const {x,y,z,h,w} of bushes)plant(scene,{x,y:y-.3*h,z,h:1.5*h,w:1.2*w,kind:'scrub'})
  if(!tufts.length)return []
  const geometry=tussock(),material=fescue(),chunks=new Map()
  for(const t of tufts){
    const key=Math.floor(t.x/CHUNK)+','+Math.floor(t.z/CHUNK)
    chunks.get(key)?.push(t)??chunks.set(key,[t])
  }
  const o=new T.Object3D(),up=new T.Vector3(0,1,0),tilt=new T.Vector3(),turn=new T.Quaternion(),middle=new T.Vector3(),colour=new T.Color()
  const green=new T.Color(.074,.1,.03),straw=new T.Color(.215,.17,.08)
  return [...chunks.values()].map(list=>{
    const mesh=new T.InstancedMesh(geometry,material,list.length)
    list.forEach((t,i)=>{
      o.position.set(t.x,t.y,t.z)
      o.quaternion.setFromUnitVectors(up,tilt.set(t.nx,1,t.nz).normalize()).multiply(turn.setFromAxisAngle(up,t.yaw))
      o.scale.set(t.w*t.h*1.7,t.h,t.w*t.h*1.7)
      o.updateMatrix()
      mesh.setMatrixAt(i,o.matrix)
      mesh.setColorAt(i,colour.copy(green).lerp(straw,t.dry))
    })
    mesh.name='scrub'
    mesh.onBeforeRender=(renderer,scene,camera)=>{
      const away=Math.max(1,middle.copy(mesh.boundingSphere.center).distanceTo(camera.position)-.6*mesh.boundingSphere.radius)
      const near=away/(camera.projectionMatrix.elements[5]*450*CLOSE)
      geometry.setDrawRange(0,9*Math.round(BLADES*Math.min(1,Math.max(.14,1/near))))
    }
    mesh.receiveShadow=true
    mesh.computeBoundingSphere()
    scene.add(mesh)
    return mesh
  })
}
