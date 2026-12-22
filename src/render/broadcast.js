import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Course, random } from '../game/course.js'
import { smooth } from '../game/physics.js'
import { mesh, box, disposeScene } from './common.js'
import { lighting, treeBatches, ocean, forest } from './landscape.js'
import { terrain, shadeMap } from './terrain.js'
import { cypress, raise } from './trees.js'
import { World } from './world.js'
import { PinFlag } from './flag.js'
import { people, signage, emblem, peninsula, grandstand, gallery } from './gallery.js'

import { bluffCamera } from './director.js'
import { foreground } from './vegetation.js'
import { coast } from './coast.js'
import { sunlight } from './sky.js'
import { headland } from './stone.js'

const V=(x,y,z)=>new T.Vector3(x,y,z)
const cream=0xece9df,slate=0x283237,rail=0x8a9094

export function fairwayCamera(camera,age){
  // A quadratic crane move fitted to the flag, tent corners and bunker lips
  // at frames 2625, 2760 and 2895. Depth runs down the valley toward the tee.
  const t=(age-160)/135
  const interpolate=(a,b,c)=>b+.5*t*(c-a+t*(a-2*b+c))
  camera.position.set(interpolate(-27.37,-14.04,.11),interpolate(15.05,14.11,11.78),-interpolate(7.88,2.08,.37))
  camera.rotation.set(-interpolate(.084,.104,.109),-interpolate(.403,.202,.001),0,'YXZ')
  camera.fov=2*Math.atan(180/635.19)*180/Math.PI
}

// The bunker lobes and cuts below are measured in the coordinate system
// of the inserts. They never change the active hole or its ball physics.
export function broadcastCourse(lodge){
  const traps=lodge ? [[-12,46,7,3],[-6,50,3.9,2.4],[-1,57,5,3.5]] :
    [[-17.9,45.76,6.3,2.9],[9.2,51,5.7,3.2],[12,48.1,3.5,2.4],
     [-21.1,72,5.3,2.5],[11.86,91.75,5.8,4.9],[11.4,100.8,5.1,2.7],
     [7.9,106.1,4,3.3],[.74,107.4,4.4,2.86],[10.3,123,5.8,5.4]]
  const c={
    number:lodge?103:102,turn:0,length:lodge?109:210,
    sun:(lodge?V(.85,.29,-.43):V(.48,.347,.857)).normalize(),
    center:()=>0,shore:()=>99,teeEdge:()=>10,
    pathRadius:()=>1.5,
    path:d=>lodge?160:-35+3.4*Math.sin(.022*d+.35),
    sand(x,d){
      let edge=7
      for(const [a,b,w,h] of traps){
        if(Math.abs(d-b)>h+4||Math.abs(x-a)>w+4)continue
        const u=(x-a)/w,v=(d-b)/h
        const lobe=Math.hypot(u+.33*v,v)+.13*Math.cos(u*4.4+.52)*Math.sin(v*4.8)
        edge=Math.min(edge,(lobe-1)*Math.min(w,h))
      }
      return edge
    },
    cut(x,d){
      if(lodge)return 3
      return Math.max(46-d, d-192, Math.abs(x+4.1+.035*(d-50)+1.5*Math.sin(d*.055))-15.1-1.25*Math.sin(.18*d))
    },
    green(x,d){
      const u=lodge?(x+9)/10:(x+4.41)/10.6,v=lodge?(d-55)/9:(d-40)/7.2
      return 8*(Math.hypot(u-.14*v,v)+.074*Math.sin(6*u)*Math.cos(3*v)-1)
    },
    height(x,z){
      const d=-z
      const hills=.37*Math.sin(.15*x+.076*d)+.23*Math.sin(.31*x-.19*d)
      const h=lodge ? .32+smooth(9,25,x)*.92+smooth(54,88,d)*2.91-smooth(-18,-21,x)*2.6 :
        -.14-1.16*smooth(-15,9,x)+1.6*smooth(-7,-14,x)+4.88*smooth(92,194,d)+
        5*smooth(37,90,Math.abs(x))+9*smooth(168,238,d)+6*smooth(156,241,d)*smooth(23,-8,x)
      return (h+hills)*smooth(-2,6,this.green(x,d))-.34*smooth(1,-1.41,this.sand(x,d))
    },
    wind:V(1.35,0,0),tee:V(-90,-8,0)
  }
  c.datum=c.pin=lodge?V(-10,0,-55):V(.56,0,-39.17)
  return c
}

function batch(scene,geometry){
  geometry.updateMatrixWorld(true)
  const groups=new Map()
  geometry.traverse(m=>{
    if(!m.isMesh)return
    const key=m.material.color.getHex()
    if(!groups.has(key))groups.set(key,[])
    const g=m.geometry.applyMatrix4(m.matrixWorld)
    groups.get(key).push(g)
    m.material.dispose()
  })
  for(const [color,pieces] of groups){
    mesh(scene,mergeGeometries(pieces),color)
    for(const piece of pieces)piece.dispose()
  }
}

function audienceBanner(){
  return signage(2048,180,(ctx,w,h)=>{
    ctx.fillStyle='#f5f5f0'
    ctx.fillRect(0,0,w,h)
    for(let i=0;i<6;i++){
      const x=(i+.5)*w/6
      ctx.fillStyle='#1e3446'
      ctx.font='bold 60px Arial'
      if(i%2){
        emblem(ctx,x-97,90,37)
        ctx.fillText('AT&T',x+31,90)
      }else ctx.fillText('FedEx',x,90)
    }
  })
}

function valley({scene,objects,c,place,tree,rng,sign}){
  const tent=(x,d,len,y,azimuth)=>{
    const group=new T.Group()
    group.position.set(x,y,-d)
    group.rotation.y=azimuth
    objects.add(group)
    box(group,cream,5,.19,-len/2,10,4.74,len)
    box(group,slate,6.39,4.54,-len/2-.9,7.31,4.04,len-1.83)
    for(const s of [-1,1]){
      const cover=box(group,cream,6.36+s*1.95,7.11,-len/2-.81,4.14,.126,len-1.32)
      cover.rotation.z=-s*.27
      box(group,cream,6.3,6.49,-len/2+s*(len-1.74)/2-.88,7.57,.26,.11)
    }
    box(group,cream,9.96,4.67,-len/2-.9,.12,4.63,len-1.7)
    if(d>100)box(group,cream,6.31,4.53,-1.61,7.42,4.24,.22)
    for(let x=2.7;x<10.6;x+=1.47)box(group,cream,x,4.51,-1.76,.085,4.02,.085)
    for(let i=0;i<=len;i++){
      if(i%3===0){
        box(group,cream,2.68,4.62,-i-.01,.12,4.18,.12)
        for(let j=0;j<3;j++)if(i===0 && rng()<.81)place(x+1.53+j*.64,d+i,Math.PI,2.56+y)
      }
      box(group,rail,.06,3.06,-i,.049,1.15,.049)
      if(rng()<.8)place(x+.9+Math.sin(azimuth)*-i,d+i,-1.76,y+2.55)
    }
    for(const h of [2.74,3.65])box(group,rail,.07,h,-len/2,.064,.055,len)
    for(const h of [3.89,4.84,6.54])box(group,cream,2.64,h,-len/2-.91,.089,.093,len-1.78)
    const banner=mesh(scene,new T.PlaneGeometry(len,2.28),sign,x-.012-.5*len*Math.sin(azimuth),y+1.33,-d-.5*len*Math.cos(azimuth))
    banner.rotation.y=azimuth-Math.PI/2
  }
  tent(20.14,56.78,28.5,-1.46,0)
  tent(21.91,143.9,44,1.83,.265)
  for(let i=0;i<9;i++){
    const x=19.04+i,level=1.19+.44*i
    box(objects,cream,x,level*.5-1.13,-42,1.04,level+1.9,23)
    box(objects,rail,x,level-.15,-42,.99,.06,22.8)
    for(let j=0;j<29;j++)if(j>2 && rng()<.71)place(x,32+j*.72,-1.57,level-.12)
  }
  for(let i=0;i<4;i++){
    for(let d=85.5;d<144;d+=.63+rng()*.44){
      if(rng()>.18)place(18+.74*i+rng()*.21,d,-1.91)
    }
    for(let x=-19;x<16;x+=.61+rng()*.32){
      if(rng()>.12+.06*i)place(x,31.83-i*.73+.0034*x*x+rng()*.48,Math.PI+.037*x)
    }
    for(let d=31;d<59;d+=.7+rng()*.34)if(rng()>.14)place(-24.81-i*.71+rng()*.36,d,1.27)
  }
  place(15.68,70.82,-.74)
  place(15.11,49,1.3)
  cypress(scene,-25.73,c.height(-25.73,-31.6),-31.6,19.31,8.28,66)
  for(const x of [-32,-28])tree(x,90+rng()*10,17.5,14.6,1)
  for(let i=0;i<350;i++){
    const side=i%2?1:-1
    const d=(side===1?88:58)+rng()*177
    const x=side*(side===1?53+35*rng():36+35*rng())
    const h=side===1?6+rng()*8:11+rng()*15
    tree(x,d,h,h*(.75+rng()*.68),i%3)
  }
  for(let i=0;i<76;i++)tree(-45+rng()*90,221+rng()*46,11+rng()*10,14,i%3)
}

function lodgeCamera(camera,age){
  const t=(age-80)/240
  camera.position.set(-.4+.35*t,7.3+.16*t,0)
  camera.rotation.set(-.021-.002*t,.002*t,0,'YXZ')
  camera.fov=34
}

function clubhouse({scene,objects,place,tree,rng,sign,c,shade}){
  for(let i=0;i<130;i++){
    const x=-95+rng()*190,d=104+rng()*42
    tree(x,d,9+rng()*11,10+rng()*12,i%3)
  }
  for(let k=0;k<7;k++){
    const x=-8+k*11,y=3.07,d=88
    box(objects,0xdcdecb,x,y+3.5,-d,11,7,9)
    box(objects,slate,x,y+5.78,-d+4.54,10.11,2.19,.16)
    for(let j=-4;j<=4;j++)box(objects,rail,x+j,y+5.78,-d+4.71,.066,2.12,.081)
    for(const s of [-1,1]){
      const roof=box(objects,rail,x,y+7.49,-d+s*2.6,11.41,.18,5.46)
      roof.rotation.x=.29*s
    }
    box(objects,cream,x+3.48,y+7.97,-d+.6,.66,2.49,.88)
  }
  function stands(x,d,y,width,count){
    for(let i=0;i<count;i++){
      const h=y+.36*i
      box(objects,cream,x,h*.5-.6,-d-i,width,h+1.2,1.03)
      box(objects,rail,x,h+.04,-d-i,width,.084,1)
      for(let j=-width/2+.32;j<width/2;j+=.73){
        if(rng()<.23||Math.abs(j%8)<.8)continue
        place(x+j,d+i,0,h+.06)
      }
    }
    mesh(scene,new T.PlaneGeometry(width,1.94),sign,x,y-.99,-d+.52)
    for(let i=-width/2;i<=width/2;i++)box(objects,rail,x+i,y+.57,-d+.43,.039,1.13,.039)
    box(objects,rail,x,y+1.11,-d+.43,width,.045,.045)
  }
  stands(14,71,3.47,34,4)
  stands(16,76,6.46,36,5)
  stands(33,68,8.66,15,6)
  for(let i=0;i<6;i++)stands(27+i*.95,49+i*3.6,4.4+.36*i,5.9,4)
  box(objects,cream,-11,2.12,-74,16.1,8.59,8)
  box(objects,cream,-5.2,5.28,-71,4.5,4.42,5)
  box(objects,slate,-5.2,7.85,-71,3.44,1.09,4.4)
  box(objects,cream,-5.2,8.49,-71,4.6,.18,5.3)
  mesh(scene,new T.PlaneGeometry(4.4,1.02),sign,-5.2,5.37,-68.42)
  for(let j=0;j<3;j++)for(let d=24;d<51;d+=.63+rng()*.43){
    if(rng()>.21)place(6.8+.208*d+j*.92+rng()*.25,d,-1.18)
  }
  cypress(scene,-9.47,c.height(-9.47,-37.1),-37.1,15.06,11.39,324,-.042)
  cypress(scene,7.53,c.height(7.53,-34),-34,7.87,7.73,92,.47)
  for(let i=0;i<43;i++)tree(-64+rng()*39,89+rng()*34,10+rng()*10,12,i%3)
  const lake=mesh(scene,new T.PlaneGeometry(68,72),new T.MeshStandardMaterial({color:0x92aab2,roughness:.29}),-54,.12,-53,false)
  lake.rotation.x=-Math.PI/2
}

export function peninsulaCamera(camera,c,age){
  const t=(age-29)/195
  const f=773,depth=143.4-17.2*t
  const x=338+30*t,y=176+44*t
  camera.rotation.set(-.763-.052*t,-.258+.326*t,0,'YXZ')
  camera.fov=2*Math.atan(180/f)*180/Math.PI
  const ray=V((x-320)/f,(180-y)/f,-1).applyQuaternion(camera.quaternion)
  camera.position.copy(c.pin).addScaledVector(ray,-depth)
}

// A small green between two grandstands precedes the eighth tee. Use a
// dedicated scene because the broadcast cuts away from the active hole.
export function groveCamera(camera,age){
  const t=(age-15)/240
  const f=764,x=400-16*t,y=224+35*t,depth=71.4-3.52*t
  camera.rotation.set(-.398+.013*t,-.062+.287*t,0,'YXZ')
  camera.fov=2*Math.atan(180/f)*180/Math.PI
  const ray=V((x-320)/f,(180-y)/f,-1).applyQuaternion(camera.quaternion)
  camera.position.set(0,0,-50).addScaledVector(ray,-depth)
}

function grove(models){
  const scene=new T.Scene(),rng=random(13723),c=broadcastCourse(false)
  c.number=108
  c.length=136
  c.pin.set(0,0,-50)
  c.sun.set(.68,.32,.79).normalize()
  c.green=(x,d)=>9.5*(Math.hypot((x+3.61)/11.63,(d-52)/6.98)+.046*Math.sin(x*.36+.09*d)-1)
  c.sand=(x,d)=>{
    const left=Math.hypot((x+19.1)*.97,(d-59.2)*1.88)-5.35
    const far=Math.hypot((x+28+.61*(d-57))*.84,(d-56.7)*.38)-3.36
    const end=Math.hypot(x+31.6,(d-64.5)*2.1)-4.2
    const near=Math.hypot(x-14.92+.26*(d-45),.63*(d-45))-3.56+.42*Math.sin(x*1.8+d)
    return Math.min(left,far,end,near)
  }
  c.path=d=>-50
  c.cut=(x,d)=>Math.max(1.12,c.green(x,d)-2.8)
  c.height=(x,z)=>{
    const d=-z
    return smooth(1,9,c.green(x,d))*(.22*Math.cos(d*.15+x*.63)+.16*Math.sin(d*.63))-
      .57*smooth(1.65,-1.44,c.sand(x,d))+smooth(63,90,d)*(3.32+.96*Math.sin(x*.16))
  }
  const shade=shadeMap(c),fans=[],trees=[]
  const light=lighting(scene,c)
  light.position.add(c.pin)
  light.target.position.copy(c.pin)
  light.intensity=7.47
  Object.assign(light.shadow.camera,{top:38,bottom:-38,left:-38,right:38})
  light.shadow.camera.updateProjectionMatrix()
  grandstand(scene,fans,rng,11.4,.14,-64,-.41,14,9,audienceBanner())
  grandstand(scene,fans,rng,-13.8,.11,-37,Math.PI-.14,16.4,9)
  for(let j=0;j<5;j++)for(let i=0;i<49;i++){
    const a=.08+.044*i
    const x=-4+(22.51+j*.69+rng()*.78)*Math.sin(a),d=50-(13.3+j*.64+rng()*.87)*Math.cos(a)
    if(c.sand(x,d)<1.15||rng()<.21)continue
    fans.push({x,z:-d,y:c.height(x,-d),yaw:Math.PI-a+.19*rng()})
    shade.shadow(x,-d,1.68,.42)
  }
  const tree=(x,d,h,type)=>{
    trees.push({x,d,y:c.height(x,-d),h,w:h*(.91+rng()*.29),type,light:.94+rng()*.39})
  }
  for(let i=0;i<147;i++)tree(-67+rng()*138,78+31*rng(),7+12*rng(),i%3)
  for(let i=0;i<9;i++)tree(-27+rng()*5,20+rng()*12,11+rng()*7,2)
  for(const [x,d,h] of [[-31,66,12],[-35,67,15],[-26,69,11],[-11,65,11],[-2,66,12],[22,55,15],[9,75,13]])tree(x,d,h,2)
  const time={value:0}
  people(scene,fans,models[0],rng,time,{value:0})
  treeBatches(scene,trees)
  terrain(scene,c,shade)
  raise(scene)
  return {scene,shade,time,flag:new PinFlag(scene,c),pose:groveCamera,name:'grove'}
}

export class Broadcast {
  constructor(name,models,rocks){
    if(name==='grove'){Object.assign(this,grove(models));return}
    const lodge=name==='lodge'||name==='clubhouse'
    const scene=this.scene=new T.Scene()
    const objects=new T.Group(),trees=[],fans=[]
    if(name==='fifth'){
      const c=new Course(5)
      this.name=name
      this.pose=(camera,age)=>bluffCamera(camera,c,10378+age)
      const sun=lighting(scene,c)
      sun.target.position.copy(c.pin)
      sun.position.add(c.pin)
      this.shade=shadeMap(c)
      forest(scene,c)
      foreground(scene,c)
      gallery(scene,c,models,this.shade)
      this.time=ocean(scene,c,sun.userData.direction)
      coast(scene,c,rocks)
      terrain(scene,c,this.shade)
      raise(scene)
      return
    }
    if(name==='peninsula'){
      const c=new Course(17)
      c.aerial=true
      // The tidal shelf widens below the finger bunker.
      const shore=c.shore.bind(c)
      c.shore=(x,d)=>{
        const z=c.length-d
        const shelf=5.5*smooth(-7,10,z)*smooth(28,15,z)*smooth(-23,-31,x)
        return shore(x,d)+shelf
      }
      c.sun.set(.9,.243,-.365).normalize()
      scene.background=new T.Color(0x1e292f)
      this.name=name
      this.pose=(camera,age)=>peninsulaCamera(camera,c,age)
      const light=lighting(scene,c)
      light.target.position.copy(c.pin)
      light.position.add(c.pin)
      Object.assign(light.shadow.camera,{top:47,bottom:-47,left:-52,right:52})
      light.shadow.camera.updateProjectionMatrix()
      this.shade=shadeMap(c)
      light.intensity=9.07
      light.shadow.radius=3.3
      this.peninsulaLight=light
      scene.userData.haze=.8
      scene.children.find(o=>o.isHemisphereLight).intensity=1.09
      this.time=ocean(scene,c)
      coast(scene,c,rocks)
      peninsula(scene,c,fans,random(8192))
      people(scene,fans,models[0],random(19287),this.time,{value:0})
      terrain(scene,c,this.shade)
      raise(scene)
      this.flag=new PinFlag(scene,c)
      return
    }
    const c=broadcastCourse(lodge),rng=random(c.number)
    const shade=this.shade=shadeMap(c)
    this.name=name
    this.pose=lodge?lodgeCamera:name==='valley'?(camera,age)=>fairwayCamera(camera,age-44):fairwayCamera
    const light=lighting(scene,c)
    const focus=lodge?V(4,1,-52):V(0,0,-49)
    light.target.position.copy(focus)
    light.position.add(focus)
    light.intensity=lodge?8.75:5.43
    scene.children.find(o=>o.isHemisphereLight).intensity=lodge?2.94:1.54
    Object.assign(light.shadow.camera,{top:28,bottom:-28,left:-42,right:42})
    light.shadow.camera.updateProjectionMatrix()
    const place=(x,d,yaw,y)=>{
      if(y===undefined)shade.shadow(x,-d,1.65,.4)
      fans.push({x,z:-d,yaw,y:y??c.height(x,-d)})
    }
    const tree=(x,d,h,w,type)=>{
      trees.push({x,d,h,w,type,y:c.height(x,-d),light:.75+.57*rng()})
    }
    const layout=lodge?clubhouse:valley
    layout({scene,objects,c,place,tree,rng,shade,sign:audienceBanner()})
    if(!lodge){
      const ridge=new T.PlaneGeometry(1600,300,135,1)
      const coords=ridge.attributes.position
      for(let i=0;i<coords.count;i++){
        const x=coords.getX(i)
        const h=33+7*Math.sin(.029*x)+4*Math.sin(.084*x)+rng()*1.4
        coords.setY(i,coords.getY(i)>0?h:-14)
      }
      ridge.computeVertexNormals()
      mesh(scene,ridge,headland(-60),0,0,-556,false)
    }
    this.time={value:0}
    people(scene,fans,models[0],rng,this.time,{value:0})
    batch(scene,objects)
    treeBatches(scene,trees)
    terrain(scene,c,shade)
    raise(scene)
    if(!lodge)this.flag=new PinFlag(scene,c)
  }
  update(camera,cue){
    this.pose(camera,cue.post?cue.age*.89:cue.age)
    if(this.peninsulaLight){
      // The sunlit haze fades as the lens pans away from the bay.
      const sunward=1-smooth(36,183,cue.age)
      this.scene.userData.haze=.7+.9*sunward
    }
    this.sun??=this.scene.children.find(o=>o.isDirectionalLight)
    sunlight(this.sun)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    this.time.value=cue.age/30
    this.flag?.update(this.time.value,true)
  }
  dispose(){
    this.shade.map.dispose()
    World.release(this.scene)
    disposeScene(this.scene)
  }
}
