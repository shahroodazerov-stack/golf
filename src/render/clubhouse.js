import * as T from 'three'
import {mesh,texture,box,disposeScene} from './common.js'
import {Golfer} from './golfer.js'
import {random} from '../game/course.js'
import {signage} from './gallery.js'
import {smooth,clubs} from '../game/physics.js'
import {swingPose} from './swing.js'

const V=(...xyz)=>new T.Vector3(...xyz)
const Q=(...xyz)=>new T.Quaternion().setFromEuler(new T.Euler(...xyz,'YXZ'))

// Two steps onto the mat. The hips translate over each planted shoe.
// Grip angle and head turn were sampled independently of root travel.
export function clubPose(age,portrait=false){
  const step=(a,b)=>smooth(a,b,age)
  const left=step(27,48),right=step(54,73),settle=step(79,106)
  const travel=step(20,84),breath=Math.sin(age*.052)
  const shift=step(16,39),transfer=step(38,65),centre=step(64,95)
  const x=.807-.098*shift+.095*transfer-.125*centre
  const z=.235*left+.304*right
  const p=swingPose(-1,clubs[0],'Normal',1,0)
  p.origin=portrait?V():V(x,0,z)
  p.yaw=portrait?0:-.062*shift+.067*transfer-.044*centre
  p.scale=V(.913,.935,.973)
  p.pelvis.set(0,.985+.002*breath-.022*Math.sin(left*Math.PI)-.018*Math.sin(right*Math.PI),0)
  p.hipQ.copy(Q(.016,.116-.28*left+.19*right,-.031+.073*left-.06*right))
  p.torsoQ.copy(Q(.047+.007*breath,-.09+.157*left-.114*right,-.082+.1*shift-.071*transfer+.05*centre))
  p.headQ.copy(Q(.055-.072*travel+.063*settle,-.043+.067*left-.128*right+.069*settle,.048-.062*shift+.028*centre))
  p.neckQ.copy(Q(.05,0,-.022))
  p.stance=.122
  p.follow=p.back=p.heel=p.release=0
  p.step=(sign,ankle,q)=>{
    const action=sign>0?left:right
    const lift=Math.sin(Math.PI*action)
    const ankleX=sign>0?.902-.096*left:.68-.058*right
    const ankleZ=sign>0?-.11+.59*left:.026+.561*right
    ankle.set(ankleX-x,.078+.084*lift,ankleZ-z)
    ankle.applyAxisAngle(V(0,1,0),-p.yaw)
    ankle.x/=p.scale.x
    ankle.z/=p.scale.z
    q.multiply(Q(.5*lift*(1-1.55*action),.094*sign*(1-action)-p.yaw,0))
  }
  p.grip.set(.271+.01*transfer,.872+.008*breath,.081+.168*right-.073*settle)
  const sway=-.322+.397*shift-.286*step(57,79)+.241*settle
  p.shaft.set(sway,-.636-.303*travel,.494-.29*step(26,57)+.43*step(63,82)-.35*settle).normalize()
  p.shaftLength=.374
  p.palm=(side,hand)=>hand.copy(side===1?p.grip:V(-.274-.013*shift,.846,.081+.14*left-.13*right))
  p.hand=(side,q)=>{if(side<0)q.copy(Q(.079,.56,-.21))}
  return p
}

// Menu artwork is generated from the current Three.js assets, including
// on a direct seek. No video frames, remote profile or image service.
export function createMenuArt(renderer,scene,c,actor){
  const source=renderer.domElement
  function crop(w,h){
    const canvas=document.createElement('canvas')
    canvas.width=w
    canvas.height=h
    const scale=Math.min(source.width/w,source.height/h)
    canvas.getContext('2d').drawImage(source,(source.width-w*scale)/2,(source.height-h*scale)/2,w*scale,h*scale,0,0,w,h)
    return canvas
  }
  const camera=new T.PerspectiveCamera(36,source.width/source.height,.03,2500)
  camera.position.copy(c.pin).add(V(-73,34,-18))
  camera.lookAt(c.pin.clone().add(V(63,3,47)))
  actor.root.visible=false
  renderer.render(scene,camera)
  const coast=crop(550,302)
  const headshot=new T.Scene()
  const key=new T.DirectionalLight(0xffecdb,3.9)
  key.position.set(3,3,5)
  headshot.add(key,new T.HemisphereLight(0xe4eeff,0xb89c8a,1.72),actor.root)
  actor.root.visible=true
  const p=clubPose(20,true)
  actor.update(p.origin,0,clubs[0],'Normal',-1,1,0,p)
  actor.setExposure(1)
  headshot.background=new T.Color(0xa6aab2)
  const target=actor.bones.head.getWorldPosition(V())
  target.y+=.028
  camera.position.copy(target).add(V(-.156,.015,1.7))
  camera.lookAt(target)
  camera.fov=10.86
  camera.updateProjectionMatrix()
  renderer.render(headshot,camera)
  const portrait=crop(192,192)
  scene.add(actor.root)
  return {portrait,coast}
}

function timber(){
  const mat=new T.MeshLambertMaterial()
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 point;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\npoint=(modelMatrix*vec4(position,1.)).xyz;')
    shader.fragmentShader='varying vec3 point;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 q=point.xz;
      float strip=floor(q.x*5.96);
      float seed=fract(sin(strip*32.68)*3498.15);
      vec2 p=vec2(fract(q.x*5.96),fract(q.y*.52+seed*7.));
      float h=fract(sin(strip*37.9+floor(q.y*.52+seed*7.))*559.128);
      float grain=q.x*96.+.43*sin(q.y*7.3)+1.72*sin(q.y*2.+strip);
      float fig=sin(grain+4.1*sin(grain*.086+sin(q.y*4.)));
      float edge=min(min(p.x,1.-p.x),min(p.y,1.-p.y)*7.);
      float joint=smoothstep(.0,.031,edge);
      float shine=1.-smoothstep(-1.73,-1.64,q.y);
      vec3 wood=mix(vec3(.206,.096,.062),vec3(.35,.18,.101),.31*h+.69*seed);
      wood*=1.+.031*fig+.016*sin(grain*1.17)+.019*sin(grain*.74);
      wood+=shine*vec3(.82,.59,.4);
      wood*=.63+.37*joint;
      wood*=.58+.42*shine;
      float reflection=1.-smoothstep(.03,1.1,abs(q.x+.24+.18*q.y));
      diffuseColor.rgb=wood+vec3(.13,.098,.069)*reflection;
    `)
  }
  return mat
}

function garden(scene){
  const rng=random(556)
  scene.background=new T.Color(0xfffeea)
  scene.fog=new T.FogExp2(0xffefb2,.0214)
  const grass=texture('turf.webp',false)
  const ground=new T.PlaneGeometry(145,108)
  ground.attributes.uv.array.forEach((uv,i)=>ground.attributes.uv.array[i]=uv*17)
  const lawn=mesh(scene,ground,new T.MeshBasicMaterial({color:0xe0d587,map:grass}),0,-.21,-56,false)
  lawn.rotation.x=-Math.PI/2
  const types=['island_tree_01_0_-105','jacaranda_tree_0_-105','tree_small_02_0_-105']
  const leaf=types.map(name=>new T.MeshBasicMaterial({
    map:texture(name+'.webp'),alphaTest:.24,transparent:true,color:0xf8e2aa
  }))
  function tree(x,y,z,w,h,i){
    mesh(scene,new T.PlaneGeometry(w,h),leaf[i],x,y+.5*h,z,false)
  }
  for(let i=0;i<61;i++){
    const z=-35-24*rng()
    tree((rng()-.5)*65,-.65,z,5.6+9*rng(),5.8+4*rng(),i%3)
  }
  for(let i=0;i<30;i++){
    const x=-16+32*rng()
    tree(x,-.19,-17-rng()*17,3+3*rng(),2.3+3*rng(),i%2)
  }
  tree(3.31,-1.85,-6.54,6.2,5.62,1)
  tree(4.35,-1.93,-7.59,5.33,3.97,0)
  for(let i=0;i<21;i++){
    tree(-9+.86*i,-.79,-10-rng()*6,1.5+rng()*2.6,1.96+rng()*.91,0)
  }
  tree(-4.52,-1.93,-7.11,5.91,5.92,1)
  tree(-5.9,-.47,-8.41,7.49,6.28,0)
  tree(6.13,-.56,-9.58,7.73,7.75,0)
  for(let i=0;i<12;i++){
    const strip=mesh(scene,new T.PlaneGeometry(.08+.29*rng(),14),
      new T.MeshBasicMaterial({transparent:true,opacity:.12+.24*rng(),color:0x1d290e}),
      -3+rng()*10,-.211+.001*i,-7.8,false)
    strip.rotation.set(-Math.PI/2,1.12+.11*rng(),0,'YXZ')
  }
  const glass=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 coord;
      void main(){
        float d=length((coord-vec2(.514,.56))*vec2(2.46,1.));
        float glare=.41*exp(-2.6*d)+.31*exp(-9.*d*d);
        gl_FragColor=vec4(.976,.863,.536,.028+glare);
        #include <colorspace_fragment>
      }`
  })
  mesh(scene,new T.PlaneGeometry(9,2.37),glass,0,1.15,-3.1,false).renderOrder=3
  const frame=new T.MeshBasicMaterial({color:0x17120d})
  for(const x of [-5.05,-1.752,1.552,4.856])box(scene,frame,x,1.12,-3.08,.058,2.32,.06)
  for(const y of [.016,2.2])box(scene,frame,0,y,-3.09,11,.04,.068)
  // Keep the mullions crisp against a hazy stand of trees.
  const frost=new T.MeshBasicMaterial({color:0xfff7d3,transparent:true,opacity:.75})
  box(scene,frost,0,1.07,-3.05,10,.25,.011).renderOrder=4
  const logo=signage(256,256,g=>{
    g.fillStyle='#fff7d5'
    g.fillRect(0,0,256,256)
    g.fillStyle='#9e9952'
    g.font='italic 1000 94px Arial'
    g.fillText('2K',128,133)
  })
  logo.transparent=true
  logo.opacity=.84
  for(const x of [-3.41,-.13,3.17]){
    mesh(scene,new T.PlaneGeometry(.706,.691),logo,x,1.07,-3.018,false).renderOrder=5
  }
}

export class Clubhouse {
  constructor(asset){
    this.name='club'
    const scene=this.scene=new T.Scene()
    this.actor=new Golfer(scene,asset)
    this.actor.setExposure(1)
    const key=new T.DirectionalLight(0xffe7cc,2.78)
    key.position.set(-4.31,1.72,-2.19)
    key.castShadow=true
    key.shadow.mapSize.set(1536,1536)
    Object.assign(key.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.1,far:18})
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.bias=-.00073
    key.shadow.normalBias=.007
    const fill=new T.DirectionalLight(0xfff2ec,1.92)
    fill.position.set(2.11,2.36,3.38)
    scene.add(key,fill,new T.HemisphereLight(0xfff8ff,0xe9dbb4,1.36))
    const floor=mesh(scene,new T.PlaneGeometry(11,8.5),timber(),0,-.015,1,false)
    floor.rotation.x=-Math.PI/2
    const carpet=new T.MeshLambertMaterial({color:0x5d823e})
    carpet.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 pt;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\npt=(modelMatrix*vec4(position,1.)).xyz;')
      shader.fragmentShader='varying vec3 pt;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        float d=length((pt.xz-vec2(.33,.42))*vec2(.63,1.12));
        float weave=fract(sin(dot(floor(pt.xz*764.),vec2(7.231,4.198)))*471.098);
        diffuseColor.rgb*=.54+.55*exp(-d*d*1.6)+.11*weave;
      `)
    }
    const rug=mesh(scene,new T.CylinderGeometry(1,.999,.014,160),carpet,2.11,-.003,.79,false)
    rug.scale.set(2.44,1,1.12)
    const ceiling=new T.MeshBasicMaterial({color:0x100c0a})
    box(scene,ceiling,0,2.32,-1.89,11,.129,3.12)
    const cedar=new T.MeshLambertMaterial({color:0xb48f6c})
    for(let i=-26;i<=26;i++)box(scene,cedar,i*.172,2.257,-2.2,.057,.043,1.66).castShadow=false
    garden(scene)
  }
  update(camera,cue){
    camera.fov=2*Math.atan(180/711)*180/Math.PI
    camera.position.set(0,1.285,5.67)
    camera.rotation.set(-.1115,0,0,'YXZ')
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    this.actor.root.visible=cue.age>=16
    if(!this.actor.root.visible)return
    const p=clubPose(cue.age)
    this.actor.update(p.origin,0,clubs[0],'Normal',-1,1,0,p)
    this.actor.setExposure(1.14)
    // At rest the golfer holds the shaft well below the grip. Keep the
    // size of the driver head independent of the visible shaft length.
    const [handle,shaft,socket,head,face]=this.actor.club.children
    for(const part of [head,face])part.visible=false
    if(!this.cover){
      const cover=this.cover=new T.Group()
      const charcoal=new T.MeshStandardMaterial({color:0x14141c,roughness:.46})
      const body=mesh(cover,new T.SphereGeometry(1,24,16),charcoal)
      body.scale.set(.061,.068,.047)
      mesh(cover,new T.CylinderGeometry(.055,.011,.084,24),charcoal,0,.051,0).rotation.x=Math.PI
      const badge=mesh(cover,new T.PlaneGeometry(.035,.026),0xb9b2a8,0,.009,.047)
      badge.rotation.z=.81
      this.actor.root.add(cover)
    }
    this.cover.position.copy(p.grip).addScaledVector(p.shaft,p.shaftLength)
    this.cover.rotation.z=p.shaft.x
    handle.scale.x=handle.scale.z=.66
    socket.material.color.setHex(0x1d1e21)
    shaft.scale.x=shaft.scale.z=1.35
  }
  dispose(){
    this.actor.skeleton.dispose()
    disposeScene(this.scene)
  }
}
