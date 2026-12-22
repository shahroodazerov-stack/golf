import * as T from 'three'
import { random } from '../game/course.js'
import { clamp } from '../game/physics.js'

// What an iron tears out of the ground and what a ball knocks loose. Every
// flake follows a closed path from the moment of contact, so a rewound shot
// throws the same turf. Marks in the ground are drawn by the ground itself.
const SLOTS=6,FLAKES=170
export const SCARS=8
const kinds={turf:0,puff:1,sand:2,leaves:3,bark:4}

const long=lie=>lie==='Rough'||lie==='Light Rough'

// An iron meets the ball first and the turf after it.
export function divot(r){
  if(!r.ball||r.putt)return null
  // From sand every stroke marks the ground, a pitch less than a splash.
  if(r.lie==='Bunker'&&r.type!=='Splash')return r.day?{size:(r.type==='Chip'?.05:.1)+.06*clamp(r.power),aim:r.aim,back:.012}:null
  if(r.type==='Chip'||r.club.index<2)return null
  // A splash takes a shallow tray of sand from well behind the ball.
  if(r.type==='Splash')return r.lie==='Bunker'?{size:.2+.09*clamp(r.power),aim:r.aim,back:.07}:null
  if(!['Fairway','Light Rough','Rough','Tee Box'].includes(r.lie))return null
  const {index}=r.club,strong=clamp(r.power,.2,1)
  const size=(r.type==='Pitch'?.07:index>9?.105:.09+.004*index)*(.55+.45*strong)*(r.lie==='Tee Box'?.72:1)
  return {size,aim:r.aim+.5*(r.ball.launchYaw??0)}
}

// Marks left by this ball: x, z, heading and length. A negative length is
// the radius of a round mark.
export function marks(r){
  const list=[],cut=divot(r),{ball}=r
  if(!ball)return list
  if(cut&&ball.time>0){
    const p=ball.origin
    const ahead=.012-(cut.back??0)
    list.push([p.x+ahead*Math.sin(cut.aim),p.z-ahead*Math.cos(cut.aim),cut.aim,cut.size])
  }
  let struck=0
  for(const e of ball.log??[]){
    if(e.type!=='bounce'||e.speed<4.5||struck>1)continue
    struck++
    const lie=r.course.surface(e.position.x,e.position.z)
    if(lie==='Path'||long(lie))continue
    const v=ball.velocity
    list.push([e.position.x,e.position.z,Math.atan2(v.x,-v.z),-(lie==='Bunker'?.045+.0018*Math.min(20,e.speed):.013+.0011*Math.min(16,e.speed))])
  }
  return list
}

function bursts(r){
  const {ball}=r
  if(!ball)return []
  const age=ball.time+(r.state==='result'?r.elapsed:0)
  const list=[],cut=divot(r)
  const forward=new T.Vector3(Math.sin(r.aim),0,-Math.cos(r.aim))
  if(cut&&!cut.back){
    const speed=Math.min(1,cut.size/.12)*(long(r.lie)?4.2:6.4)
    list.push({at:ball.origin,age,go:forward.clone().multiplyScalar(speed).setY(speed*.52),kind:r.lie==='Rough'?'puff':'turf',amount:r.lie==='Rough'?.9:.75})
  }
  for(const e of ball.log??[]){
    if(list.length>=SLOTS)break
    const t=age-(e.time-0)
    if(t<0||t>6)continue
    const v=forward.clone()
    if(e.type==='leaves')list.push({at:e.position,age:t,go:v.multiplyScalar(1.3),kind:'leaves',amount:clamp(.1+e.speed/70,0,.6),fall:true})
    else if(e.type==='wood')list.push({at:e.position,age:t,go:v.multiplyScalar(-1.2).setY(.6),kind:'bark',amount:clamp(e.speed/60,.06,.35),fall:true})
    else if(e.type==='bounce'&&e.speed>3&&e.time<=ball.time){
      const lie=r.course.surface(e.position.x,e.position.z)
      if(lie==='Path')continue
      const sand=lie==='Bunker'
      const strong=clamp(e.speed/(sand?14:26))
      list.push({at:e.position,age:t,go:v.multiplyScalar(1.1+1.4*strong).setY(1.2+(sand?4.1:1.9)*strong),kind:sand?'sand':'puff',amount:sand?.35+.65*strong:(lie==='Green'?.05:.1)+(lie==='Green'?.1:.26)*strong})
    }
  }
  return list
}

const head=/* glsl */`
  attribute vec4 dice;
  attribute vec2 slot;
  uniform vec4 burstAt[${SLOTS}],burstGo[${SLOTS}],burstUp[${SLOTS}];
  uniform float pixel,burstFall[${SLOTS}];
  varying vec2 vFlake;
  varying vec3 vFlakeTone;
  varying float vFlakeKind;
  float dieOf(float n){return fract(sin(dot(dice,vec4(12.9898,78.233,37.719,51.31))+n*19.19)*43758.5453);}
  vec3 path(vec3 v,float t,float k){
    float e=(1.-exp(-k*t))/k;
    return v*e-vec3(0.,9.81/k*(t-e),0.);
  }
`
const body=/* glsl */`
  int b=int(slot.x+.5);
  vec4 at=burstAt[b],go=burstGo[b],face=burstUp[b];
  float kind=go.w,age=at.w;
  vFlake=position.xy*2.;
  vFlakeKind=kind;
  vFlakeTone=vec3(0.);
  vec3 transformed=vec3(0.,-1e4,0.),flake=vec3(0.,1.,0.);
  if(age>=0.&&slot.y<face.w){
    float speed=length(go.xyz),spin=dieOf(3.)*6.2831853;
    vec3 way=speed>.01?go.xyz/speed:vec3(0.,1.,0.);
    vec3 round=vec3(cos(spin),0.,sin(spin));
    bool pelt=kind<.5&&slot.y<.004;
    // Heavy crumbs fly far. Single leaves stop in the air and flutter down.
    float drag=kind<.5?mix(1.1,4.5,dice.x):kind<1.5?mix(2.5,7.,dice.x):kind<2.5?mix(.9,3.2,dice.x):kind<3.5?4.6+3.*dice.x:1.6;
    vec3 v=way*speed*mix(.25,1.15,dice.y)+round*speed*(kind>2.5?.9:.34)*dice.z+vec3(0.,speed*.34*(dieOf(1.)-.3),0.);
    if(pelt){drag=.7;v=way*speed*1.02+vec3(0.,.35,0.);}
    vec3 start=round*.02*dice.w;
    if(kind>2.5)start=(vec3(dieOf(5.),dieOf(6.),dieOf(7.))-.5)*.5;
    // Find when the flake meets the ground below, then leave it there.
    float low=0.,high=9.;
    vec3 n=face.xyz;
    float rest=.003+.004*dice.x;
    for(int i=0;i<13;i++){
      float mid=.5*(low+high);
      if(dot(start+path(v,mid,drag),n)>rest-.004-burstFall[b])low=mid;else high=mid;
    }
    float t=min(age,low),down=smoothstep(low-.02,low+.05,age);
    vec3 p=start+path(v,t,drag);
    if(kind>2.5&&kind<3.5)p.xz+=(1.-down)*.09*vec2(sin(age*7.+spin),cos(age*6.1+spin*2.))*smoothstep(0.,.6,age);
    float size=pelt?.052:kind<.5?mix(.0025,.013,dice.w*dice.w):kind<1.5?mix(.0016,.0062,dice.w*dice.w):kind<2.5?mix(.0018,.0095,dice.w*dice.w):kind<3.5?mix(.012,.03,dice.w):mix(.004,.014,dice.w);
    vec3 axis=normalize(vec3(dieOf(8.),dieOf(9.),dieOf(10.))-.5+1e-3);
    float turn=t*mix(5.,26.,dieOf(11.))*(kind>2.5&&kind<3.5?.4:1.)+spin;
    vec3 x=vec3(cos(turn),sin(turn),0.),y;
    x=normalize(mix(x+axis,round,down));
    y=normalize(cross(mix(axis,n,down)+1e-3,x));
    flake=normalize(cross(x,y));
    vec3 world=at.xyz+p;
    float range=distance(cameraPosition,world),least=range*pixel*.75;
    // Below a pixel draw fewer flakes, not thinner ones.
    float share=clamp(size/least,0.,1.);
    if(dieOf(12.)<share*share*1.6||share>=1.){
      size=max(size,least);
      float along=pelt?1.7:kind>.5&&kind<1.5?2.4:kind>2.5&&kind<3.5?1.7:1.;
      transformed=world+(x*position.x*along+y*position.y)*size*2.+n*rest;
      if(pelt)transformed+=flake*.012*(1.-dot(position.xy,position.xy)*3.);
    }
    vec3 leaf=mix(vec3(.075,.125,.028),vec3(.16,.17,.055),dieOf(13.)*.7);
    vec3 soil=mix(vec3(.034,.022,.013),vec3(.085,.056,.032),dieOf(14.));
    float green=kind<.5?step(dieOf(15.),.42):kind<1.5?step(dieOf(15.),.82):0.;
    vFlakeTone=kind<1.5?mix(soil,leaf,pelt?.62:green):kind<2.5?vec3(.5,.44,.34)*(.75+.4*dieOf(16.)):kind<3.5?mix(vec3(.05,.082,.02),vec3(.14,.13,.045),dieOf(16.)):vec3(.13,.092,.064);
  }
  vec3 objectNormal=flake;
`

export class Debris{
  constructor(scene){
    const geometry=new T.InstancedBufferGeometry(),card=new T.PlaneGeometry(1,1,2,2)
    geometry.setIndex(card.index)
    for(const name of ['position','normal','uv'])geometry.setAttribute(name,card.attributes[name])
    const rand=random(90217),dice=[],slot=[]
    for(let s=0;s<SLOTS;s++)for(let i=0;i<FLAKES;i++){
      dice.push(rand(),rand(),rand(),rand())
      slot.push(s,i/FLAKES)
    }
    geometry.setAttribute('dice',new T.InstancedBufferAttribute(new Float32Array(dice),4))
    geometry.setAttribute('slot',new T.InstancedBufferAttribute(new Float32Array(slot),2))
    geometry.instanceCount=SLOTS*FLAKES
    const vectors=()=>({value:Array.from({length:SLOTS},()=>new T.Vector4(0,0,0,-1))})
    this.uniforms={burstAt:vectors(),burstGo:vectors(),burstUp:vectors(),burstFall:{value:new Array(SLOTS).fill(0)},pixel:{value:.001}}
    const material=new T.MeshLambertMaterial({side:T.DoubleSide})
    material.customProgramCacheKey=()=>'debris'
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,this.uniforms)
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+head)
        .replace('#include <beginnormal_vertex>',body)
        .replace('#include <begin_vertex>','')
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying vec2 vFlake;
        varying vec3 vFlakeTone;
        varying float vFlakeKind;`)
        .replace('#include <map_fragment>',`
          float around=atan(vFlake.y,vFlake.x),edge=length(vFlake);
          float leafy=step(2.5,vFlakeKind)*step(vFlakeKind,3.5);
          float ragged=.8+.13*sin(around*3.+vFlakeTone.r*90.)+.09*sin(around*7.+vFlakeTone.g*70.);
          if(mix(edge,abs(vFlake.y)*1.25/max(.02,1.-vFlake.x*vFlake.x),leafy)>ragged)discard;
          diffuseColor.rgb=vFlakeTone;`)
    }
    this.mesh=new T.Mesh(geometry,material)
    this.mesh.frustumCulled=false
    this.mesh.receiveShadow=true
    this.mesh.name='debris'
    scene.add(this.mesh)
    this.scars=new Map()
    this.up=new T.Vector3()
  }

  // Refreshes the flakes in the air and the marks in the ground.
  update(r,camera,height,scars){
    const list=bursts(r),u=this.uniforms
    for(let i=0;i<SLOTS;i++){
      const b=list[i]
      if(!b||b.age>14){
        u.burstAt.value[i].w=-1
        continue
      }
      const up=r.course.normal(b.at.x,b.at.z,this.up)
      u.burstAt.value[i].set(b.at.x,b.at.y-.018,b.at.z,b.age)
      u.burstGo.value[i].set(b.go.x,b.go.y,b.go.z,kinds[b.kind])
      u.burstUp.value[i].set(up.x,up.y,up.z,b.amount)
      u.burstFall.value[i]=b.fall?Math.max(0,b.at.y-r.course.height(b.at.x,b.at.z)):0
    }
    this.mesh.visible=list.length>0
    u.pixel.value=2*Math.tan(camera.fov*Math.PI/360)/height
    if(!r.ball)return
    if(!this.scars.has(r.strokes))for(const stroke of this.scars.keys())if(stroke>r.strokes)this.scars.delete(stroke)
    this.scars.set(r.strokes,marks(r))
    const all=[...this.scars.values()].flat().slice(-SCARS)
    scars.forEach((v,i)=>all[i]?v.set(...all[i]):v.set(0,0,0,0))
  }
}
