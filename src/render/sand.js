import * as T from 'three'
import { random } from '../game/course.js'

// Give each grain an initial position and velocity. Evaluate the ejected
// sheet analytically so scrubbing backwards gives the same cloud.
export class SandSpray {
  constructor(scene){
    const rand=random(1127),count=5800
    const pos=[],motion=[],size=[]
    for(let i=0;i<count;i++){
      const angle=rand()*Math.PI*2
      const radius=Math.sqrt(rand())
      const x=.097*radius*Math.cos(angle),z=.076*radius*Math.sin(angle)
      const dust=i%7===0
      pos.push(x,.013*rand(),z)
      motion.push((rand()-.53)*.93+x*1.47,.83+3.1*rand()+.4*radius,.48+1.24*rand())
      size.push(dust?.045+rand()*.033:.003+rand()*.009,dust?1:0)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setAttribute('motion',new T.Float32BufferAttribute(motion,3))
    geo.setAttribute('grain',new T.Float32BufferAttribute(size,2))
    this.uniforms={age:{value:0},speed:{value:1},resolution:{value:360}}
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:this.uniforms,
      vertexShader:`
        uniform float age,speed,resolution;
        attribute vec3 motion;
        attribute vec2 grain;
        varying float alpha,dust;
        void main(){
          dust=grain.y;
          float t=age;
          float drag=mix(t,(1.-exp(-2.8*t))/2.8,dust);
          vec3 p=position+motion*drag*speed;
          p.x+=sin(motion.y*7.1+motion.z*5.)*t*t*.81;
          p.y+=position.x*sin(18.*position.z);
          p.y-=4.905*t*t*(1.-dust*.77);
          alpha=mix(.96,.081,dust)*(1.-smoothstep(.15,.66+dust*.29,t))*smoothstep(-.03,.01,p.y);
          vec4 eye=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*eye;
          gl_PointSize=max(.85,resolution*projectionMatrix[1][1]*.5*grain.x*(1.+dust*t*3.)/-eye.z);
        }`,
      fragmentShader:`
        varying float alpha,dust;
        void main(){
          float r=length(gl_PointCoord-.5);
          float a=alpha*(1.-smoothstep(.07,.5,r));
          gl_FragColor=vec4(mix(vec3(1.,.95,.77),vec3(.76,.68,.52),dust),a);
          #include <colorspace_fragment>
        }`
    })
    this.spray=new T.Points(geo,mat)
    this.spray.frustumCulled=false
    scene.add(this.spray)
  }

  update(r,height){
    const t=r.swingTime+(r.state==='result'?r.elapsed:0)
    this.spray.visible=r.lie==='Bunker'&&r.type==='Splash'&&t>=0&&t<.96
    if(!this.spray.visible)return
    this.spray.position.copy(r.origin)
    this.spray.rotation.y=Math.PI-r.aim
    this.uniforms.age.value=t
    this.uniforms.speed.value=.71+.36*r.power
    this.uniforms.resolution.value=height
  }
}
