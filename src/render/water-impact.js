import * as T from 'three'
import { random } from '../game/course.js'
import { clamp } from '../game/physics.js'

// Place a short crown of spray and concentric waves at the measured
// crossing of the ocean plane. Time starts at the penalty, independent
// of fast-forwarding the shot. Local +Z points along the entry.
export class WaterImpact {
  constructor(scene){
    this.root=new T.Group()
    this.root.visible=false
    scene.add(this.root)
    const uniforms=this.uniforms={
      age:{value:0},force:{value:1},drift:{value:0},resolution:{value:360}
    }
    const rand=random(875)
    const positions=[],drops=[]
    for(let i=0;i<530;i++){
      const a=rand()*Math.PI*2
      const speed=rand()
      const plume=i%4===0
      const radial=plume?.36*rand():.32+1.32*speed
      positions.push(Math.cos(a)*radial,plume?1.5+2.5*rand():.4+1.97*(1-.6*speed)*rand(),Math.sin(a)*radial)
      drops.push((plume?.064:0)+.052*rand(),.008+.026*rand()**2)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geo.setAttribute('drop',new T.Float32BufferAttribute(drops,2))
    const spray=new T.Points(geo,new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms,
      vertexShader:`
        uniform float age,force,drift,resolution;
        attribute vec2 drop;
        varying float alpha;
        void main(){
          float t=max(0.,age-drop.x);
          vec3 p=position*force*t;
          p.z+=drift*t;
          p.y-=4.9033*t*t;
          alpha=.87*smoothstep(0.,.03,p.y);
          vec4 eye=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*eye;
          gl_PointSize=max(.9,resolution*projectionMatrix[1][1]*.5*force*drop.y/-eye.z);
        }`,
      fragmentShader:`
        varying float alpha;
        void main(){
          float a=alpha*(1.-smoothstep(.08,.5,length(gl_PointCoord-.5)));
          gl_FragColor=vec4(.86,.96,1.,a);
          #include <colorspace_fragment>
        }`
    }))
    spray.frustumCulled=false
    const foam=new T.Mesh(new T.PlaneGeometry(4,4),new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms,
      vertexShader:`
        varying vec2 coord;
        void main(){
          coord=position.xy;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        uniform float age,force,drift;
        varying vec2 coord;
        void main(){
          vec2 p=coord/force;
          p.y+=drift*min(age,.18);
          float chop=sin(p.x*13.+p.y*27.)*.44+cos(38.*p.y-p.x*6.)*.48;
          chop+=.36*sin(p.y*58.+p.x*29.);
          float d=length(p)+.026*chop;
          float radius=.043+.95*sqrt(age+.012)-.093;
          float head=radius-d;
          float ripple=sin(48.*head+.3*chop);
          float wake=smoothstep(-.035,.025,head)*(1.-smoothstep(.07,.36,head));
          float rings=(.24+.76*pow(max(0.,ripple),2.))*wake;
          rings*=.66+.32*chop;
          float bubbles=(1.-smoothstep(0.,.17+min(.24,.65*age),d))*(.74+.33*chop);
          float foam=bubbles*(1.-smoothstep(.15,.88,age));
          float alpha=foam+rings*.49*(1.-smoothstep(.03,1.78,age));
          gl_FragColor=vec4(.69,.86,.92,alpha);
          #include <colorspace_fragment>
        }`
    }))
    foam.rotation.x=-Math.PI/2
    foam.position.y=.012
    foam.renderOrder=1
    spray.renderOrder=2
    this.root.add(foam,spray)
  }

  update(ball,age,height){
    this.root.visible=!!ball&&age<1.8
    if(!this.root.visible)return
    const {position:p,velocity:v,course}=ball
    this.root.position.set(p.x,course.sea,p.z)
    this.root.rotation.y=Math.atan2(v.x,v.z)
    const u=this.uniforms
    u.age.value=age
    u.resolution.value=height
    u.force.value=clamp(Math.sqrt(Math.max(0,-v.y)/22),.23,1.22)
    u.drift.value=Math.min(1.92,.066*Math.hypot(v.x,v.z))
  }
}
