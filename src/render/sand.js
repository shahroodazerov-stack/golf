import * as T from 'three'
import { random } from '../game/course.js'
import { clamp } from '../game/physics.js'

// The club enters the sand behind the ball and throws a sheet of it out of
// the bunker. Sand leaves in fingers: grains that start together stay
// together and string out behind the fastest ones. Everything is evaluated
// from the moment of contact, so scrubbing backwards gives the same cloud.
const GRAINS=9000,DUST=150,FINGERS=30
export const LASTS=1.7

export class SandSpray {
  constructor(scene){
    const rand=random(1127)
    const start=[],motion=[],grain=[]
    const fingers=Array.from({length:FINGERS},()=>{
      // Most of the sheet goes low and forward. A few fingers climb steeply.
      const steep=rand(),side=(rand()+rand()+rand()-1.5)*.62
      const rise=.5+.62*steep+.12*(rand()-.5)
      return {side,rise,pace:(6.1-1.5*steep)*(.45+.55*rand())*(1-.34*Math.abs(side)),wide:.012+.055*rand()**2}
    })
    for(let i=0;i<GRAINS;i++){
      // One grain in seven belongs to no finger and fills the sheet.
      const loose=rand()<.14
      const f=fingers[Math.floor(rand()*FINGERS)]
      const share=loose?.1+.5*rand():.14+.86*rand()
      const wide=loose?.3:f.wide*(1.25-.6*share)
      const side=f.side+(rand()+rand()-1)*wide*1.6,rise=clamp(f.rise+(rand()+rand()-1)*wide*1.3,.12,1.45)
      const pace=f.pace*share
      start.push(.045*(rand()+rand()-1)+side*.05,.004+.01*rand(),-.05+.1*rand())
      motion.push(pace*Math.sin(side)*Math.cos(rise),pace*Math.sin(rise),pace*Math.cos(side)*Math.cos(rise))
      const big=rand()
      grain.push(.0013+.0014*big+(big>.93?.004*rand():0),0,rand(),rand())
    }
    for(let i=0;i<DUST;i++){
      const side=(rand()+rand()-1)*.7,rise=.35+.8*rand(),pace=.5+2.3*rand()
      start.push(.05*(rand()-.5),.01,-.03+.08*rand())
      motion.push(pace*Math.sin(side)*Math.cos(rise),pace*Math.sin(rise),pace*Math.cos(side)*Math.cos(rise))
      grain.push(.05+.06*rand(),1,rand(),rand())
    }
    const geometry=new T.InstancedBufferGeometry()
    geometry.setIndex([0,1,2,2,1,3])
    geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
    geometry.setAttribute('normal',new T.Float32BufferAttribute([0,1,0,0,1,0,0,1,0,0,1,0],3))
    geometry.setAttribute('start',new T.InstancedBufferAttribute(new Float32Array(start),3))
    geometry.setAttribute('motion',new T.InstancedBufferAttribute(new Float32Array(motion),3))
    geometry.setAttribute('grain',new T.InstancedBufferAttribute(new Float32Array(grain),4))
    geometry.instanceCount=GRAINS+DUST
    this.uniforms={
      sandAge:{value:0},sandPace:{value:1},sandPixel:{value:.001},sandShare:{value:1},
      sandUp:{value:new T.Vector3(0,1,0)},sandWind:{value:new T.Vector2()}
    }
    const material=new T.MeshLambertMaterial({transparent:true,depthWrite:false})
    material.customProgramCacheKey=()=>'sand-spray'
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,this.uniforms)
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        attribute vec3 start,motion;
        attribute vec4 grain;
        uniform float sandAge,sandPace,sandPixel,sandShare;
        uniform vec3 sandUp;
        uniform vec2 sandWind;
        varying vec2 vGrain;
        varying float vShow,vDust,vTone;`)
        .replace('#include <beginnormal_vertex>','vec3 objectNormal=normalize(vec3(0.,1.,0.)+.8*(vec3(grain.z,.5,grain.w)-.5));')
        .replace('#include <begin_vertex>',`
          float t=sandAge,dust=grain.y;
          vGrain=position.xy;
          vDust=dust;
          vTone=grain.w;
          // Clumps fall like stones. Single grains lag and dust hangs.
          float drag=dust>.5?5.5:.5+2.6*grain.z*grain.z;
          float travel=(1.-exp(-drag*t))/drag;
          vec3 p=start+motion*sandPace*travel;
          p.y-=(dust>.5?.055:1.)*9.81/drag*(t-travel);
          p.xz+=sandWind*(t-travel)*(dust>.5?.85:.25+.4*grain.z);
          float range=distance(cameraPosition,(modelMatrix*vec4(p,1.)).xyz);
          float size=dust>.5?grain.x*(1.+3.6*travel*drag*.6+t*.7):grain.x;
          // Grains finer than a pixel cover less of it.
          float least=range*sandPixel*.62,cover=min(1.,size/least);
          vShow=dust>.5?.017*smoothstep(0.,.06,t)*(1.-smoothstep(.35,1.5,t)):sqrt(cover)*.92;
          vShow*=smoothstep(-.012,.004,dot(p,sandUp))*(1.-smoothstep(${LASTS-.35},${LASTS},t));
          size=fract(grain.w*61.7)<sandShare?max(size,least):0.;
          vec3 transformed=p;`)
        .replace('#include <project_vertex>',`
          vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);
          // A shutter open for a hundredth of a second draws each grain out.
          vec3 flying=motion*sandPace*exp(-drag*t)-vec3(0.,9.81*travel,0.);
          vec2 streak=(modelViewMatrix*vec4(flying,0.)).xy*.0045*(1.-dust);
          float length_=length(streak);
          vec2 along=length_>1e-5?streak/length_:vec2(1.,0.);
          mvPosition.xy+=along*position.x*(size+length_)+vec2(-along.y,along.x)*position.y*size;
          vShow*=mix(1.,size/(size+length_),.55);
          gl_Position=projectionMatrix*mvPosition;`)
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying vec2 vGrain;
        varying float vShow,vDust,vTone;`)
        .replace('#include <map_fragment>',`
          float edge=dot(vGrain,vGrain);
          if(edge>1.||vShow<.004)discard;
          diffuseColor.rgb=vDust>.5?vec3(.62,.56,.46):mix(vec3(.44,.38,.29),vec3(.86,.79,.67),vTone);
          diffuseColor.a=vShow*(vDust>.5?(1.-edge)*(1.-edge):1.-edge*edge);`)
    }
    this.spray=new T.Mesh(geometry,material)
    this.spray.name='sand-spray'
    this.spray.frustumCulled=false
    this.spray.receiveShadow=true
    scene.add(this.spray)
    this.up=new T.Vector3()
    this.air=new T.Vector3()
  }

  update(r,height,fov=36){
    const t=r.swingTime+(r.state==='result'?r.elapsed:0)
    this.spray.visible=r.lie==='Bunker'&&(r.type==='Splash'||!!r.day&&!r.putt)&&t>=0&&t<LASTS
    if(!this.spray.visible)return
    const turn=Math.PI-r.aim,u=this.uniforms
    this.spray.position.copy(r.origin)
    this.spray.position.y-=.018
    this.spray.rotation.y=turn
    // Work in the frame of the shot: x across the line and z along it.
    r.course.normal(r.origin.x,r.origin.z,this.up)
    u.sandUp.value.copy(this.up).applyAxisAngle(T.Object3D.DEFAULT_UP,-turn)
    const wind=r.day?r.day.at(this.spray.position,r.time,this.air):this.air.copy(r.course.wind)
    wind.applyAxisAngle(T.Object3D.DEFAULT_UP,-turn)
    u.sandWind.value.set(wind.x,wind.z)
    u.sandAge.value=t
    // Only a splash goes under the ball. A pitch or a full shot meets the
    // ball first and brushes the sand after it, low and fast.
    const {type}=r
    u.sandShare.value=type==='Splash'?1:type==='Full'?.4:type==='Pitch'?.24:.09
    u.sandPace.value=type==='Splash'?.71+.36*r.power:type==='Full'?.8+.75*r.power:.5+.35*r.power
    u.sandPixel.value=2*Math.tan(fov*Math.PI/360)/height
  }
}
