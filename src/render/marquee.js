import * as T from 'three'
import {CANVAS,SCRIM} from './built.js'
import {random} from '../game/course.js'
import {smooth} from '../game/physics.js'

// Tournament tents and suites. Every part is a plain geometry in one of a few
// colours, so that a whole village merges into one draw per colour. The
// surface of each colour comes from `built.js`.
const white=0xf1eee6,metal=0x8d9397,glass=0x243743,vinyl=0x4d6271,plank=0x84745c,cloth=0xe9e6dd,dark=0x4a4b48,pennant=0x2c7a5a

// A sheet over a grid. f(u,v) gives a point for u and v from 0 to 1, with u to
// the right and v upwards for somebody who looks at its outside.
export function sheet(across,up,f){
  const position=[],uv=[],index=[]
  for(let j=0;j<=up;j++)for(let i=0;i<=across;i++){
    position.push(...f(i/across,j/up))
    uv.push(i/across,j/up)
    if(i<across&&j<up){
      const a=j*(across+1)+i,b=a+across+1
      index.push(a,a+1,b+1,a,b+1,b)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function kit(put){
  const turned=(g,yaw)=>yaw?g.rotateY(yaw):g
  const block=(color,x,y,z,w,h,d,yaw=0)=>put(color,turned(new T.BoxGeometry(w,h,d).translate(x,y,z),yaw))
  const from=new T.Vector3(),to=new T.Vector3(),up=new T.Vector3(0,1,0),q=new T.Quaternion()
  // A bar between two points.
  function bar(color,a,b,thick,yaw=0){
    from.set(...a);to.set(...b)
    const g=new T.BoxGeometry(thick,from.distanceTo(to),thick)
    q.setFromUnitVectors(up,to.clone().sub(from).normalize())
    put(color,turned(g.applyQuaternion(q).translate((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2),yaw))
  }
  // A wall of cloth from x0 to x1, hung from a rail in soft pleats.
  function curtain(x0,x1,y0,y1,z,yaw=0,deep=.034){
    const wide=x1-x0,folds=Math.max(2,Math.round(wide/.31))
    put(CANVAS,turned(sheet(folds*4,2,(u,v)=>{
      const p=u*folds*Math.PI*2,loose=1.25-.5*v
      return [x0+wide*u+.02*Math.sin(p*2)*loose,y0+(y1-y0)*v,z+deep*loose*(Math.sin(p)+.35*Math.sin(p*.43+2.))]
    }),yaw))
  }
  // Clear window with an arched head, welded into the cloth.
  function arch(x,y,z,w,h,yaw=0){
    const rim=(grow,lift,color)=>put(color,turned(sheet(12,1,(u,v)=>{
      const s=2*u-1
      return [x+(w/2+grow)*s,y-grow+v*(h*(.7+.3*Math.sqrt(1-s*s))+2*grow),z+lift]
    }),yaw))
    rim(.05,.07,CANVAS)
    rim(0,.084,vinyl)
  }
  // The scalloped edge that hangs from an eave.
  const valance=(x0,x1,y,z,yaw=0)=>{
    const bows=Math.max(2,Math.round((x1-x0)/.5))
    put(CANVAS,turned(sheet(bows*6,1,(u,v)=>[x0+(x1-x0)*u,y-(1-v)*(.19+.1*Math.abs(Math.sin(Math.PI*u*bows))),z+.012*Math.sin(u*bows*9)]),yaw))
  }
  // A standing table under a cloth that reaches the floor.
  function table(x,y,z,high=1.06,wide=.36){
    const g=new T.LatheGeometry([[wide*1.12,0],[wide*.62,high*.42],[wide*.98,high*.97],[wide,high],[0,high+.004]].map(p=>new T.Vector2(...p)),12)
    put(cloth,g.translate(x,y,z))
  }
  return {block,bar,curtain,arch,valance,table}
}

// A square tent with a high peak. The front, towards +z, is open or laced up.
// `foot` tells how far the legs reach below the origin.
export function peakedTent(put,{width:w,open=true,seed=1,foot=.45}){
  const {block,bar,curtain,arch,valance,table}=kit(put),rng=random(seed)
  const half=w/2,eave=2.45+w*.075,rise=w*.36,quarter=Math.PI/2
  for(let k=0;k<4;k++){
    const yaw=k*quarter
    // The cloth is stretched from the peak and hollow on the way down.
    put(CANVAS,sheet(8,9,(u,v)=>{
      const s=2*u-1,r=(half+.13)*(1-v)+.035*v,belly=.035*w*(1-s*s)*Math.sin(Math.PI*v)
      return [s*r,eave+rise*(.4*v+.6*v**2.7)-belly*.55,r-belly*.35]
    }).rotateY(yaw))
    valance(-half-.13,half+.13,eave+.012,half+.135,yaw)
    block(metal,0,eave-.06,half,w,.08,.08,yaw)
    block(metal,half,(eave-foot)/2,half,.085,eave+foot,.085,yaw)
    // Guy ropes run out over the corner to a stake.
    const reach=half+1.15+.3*rng()
    if(rng()<.8)bar(dark,[half,eave-.03,half],[reach,-.2,half+.25],.016,yaw)
    if(k===0&&open)continue
    curtain(-half+.05,half-.05,-foot,eave-.08,half-.05,yaw)
    const windows=Math.max(1,Math.round(w/3.1)-(k===0?1:0))
    for(let i=0;i<windows;i++)arch((i+.5-windows/2)*w/windows*.94,1.05,half-.04,1.45,1.15,yaw)
  }
  bar(metal,[0,eave+rise-.05,0],[0,eave+rise+.62,0],.035)
  const wave=rng()*6
  put(pennant,sheet(6,1,(u,v)=>[.02+.52*u,eave+rise+.6-(1-v)*.24*(1.05-u)-.12*u,.05*u*Math.sin(5*u+wave)]))
  block(plank,0,-.02,0,w-.1,.09,w-.1)
  if(!open)return
  // Drapes are gathered at the corners.
  for(const side of [-1,1]){
    put(CANVAS,sheet(10,8,(u,v)=>{
      const tied=1-.62*Math.exp(-(((v-.42)/.17)**2)),a=side>0?1-u:u
      return [side*(half-.06-a*.92*tied),-.1+(eave-.02)*v,half-.09+.045*Math.sin(a*17+3*v)*tied]
    }))
  }
  const across=half-.9
  block(cloth,(rng()-.5)*.6,.55,-half+1.05,w*.48,1.08,.7)
  for(let i=0;i<Math.round(w/3);i++)table((rng()*2-1)*across,.03,(rng()-.3)*across)
}

// A raised suite with a terrace in front, one or two floors high. It looks
// towards +z and is as deep as the boxes it replaced.
// Returns places for guests: x, height, z and the way they face.
export function suite(put,{width:w,levels=1,seed=1}){
  const {block,bar,valance,table}=kit(put),rng=random(seed),guests=[]
  const half=w/2,back=-4,front=1.95,rim=4.35,floor=.42,storey=3.05,bays=Math.max(2,Math.round(w/3)),bay=w/bays
  const eave=floor+storey*levels-.12
  // A dark skirt hides the scaffold under the floor on sloping ground.
  block(SCRIM,0,floor/2-.75,(back+rim)/2,w-.06,floor+1.5,rim-back-.06)
  for(let l=0;l<levels;l++){
    const y=floor+storey*l,top=y+storey-.3
    block(plank,0,y-.045,(back+rim)/2,w+.06,.09,rim-back+.06)
    block(white,0,y-.19,rim+.02,w+.12,.24,.07)
    for(const s of [-1,1])block(white,s*(half+.02),y-.19,(back+rim)/2,.07,.24,rim-back+.12)
    block(white,0,(y+top)/2,back,w,top-y,.1)
    // Doors of glass between slim white posts, and a lintel above.
    block(glass,0,y+1.2,front,w-.1,2.36,.06)
    block(white,0,y+2.56,front+.01,w,.36,.12)
    for(const s of [-1,1]){
      block(white,s*half,(y+top)/2,(back+front)/2,.1,top-y,front-back)
      block(glass,s*(half+.03),y+1.55,(back+front)/2-.2,.07,1.1,2.9)
    }
    for(let i=0;i<=bays;i++){
      const x=-half+i*bay
      block(white,x,(y+top)/2+.1,front+.03,.11,top-y+.2,.13)
      block(metal,x,(y+top)/2+.1,rim-.06,.09,top-y+.24,.09)
    }
    // Railing: a rounded top bar, wires and a kick plate.
    const gate=l?-1:Math.floor(rng()*bays)
    for(let i=0;i<bays;i++){
      if(i===gate){
        for(let s=0;s<3;s++)block(plank,-half+(i+.5)*bay,floor-.14-.15*s,rim+.22+.3*s,1.7,.07,.31)
        continue
      }
      const x=-half+(i+.5)*bay
      block(metal,x,y+1.06,rim-.05,bay,.055,.07)
      block(metal,x,y+.09,rim-.05,bay,.1,.025)
      for(const h of [.3,.49,.68,.87])block(metal,x,y+h,rim-.05,bay,.012,.012)
      block(metal,x,y+.55,rim-.05,.04,1.05,.04)
    }
    for(const s of [-1,1]){
      block(metal,s*(half-.03),y+1.06,(front+rim)/2,.07,.055,rim-front)
      for(const h of [.3,.49,.68,.87])block(metal,s*(half-.03),y+h,(front+rim)/2,.012,.012,rim-front)
    }
    // Guests watch from the rail in twos and threes, turned to each other.
    for(let x=-half+.45+1.4*rng();x<half-.4;x+=1.3+2.4*rng()){
      const party=1+Math.floor(rng()*3.2)
      for(let i=0;i<party&&x<half-.4;i++){
        guests.push({x,y,z:rim-.4-.5*rng()**2,yaw:(party>1?.7*((party-1)/2-i):0)+(rng()-.5)*.6})
        if(i<party-1)x+=.58+.2*rng()
      }
    }
    for(let x=-half+1+rng();x<half-.7;x+=1.9+2.2*rng())if(rng()<.8){
      const z=front+.75+.9*rng()
      table(x,y,z)
      // Stools stand about as people left them.
      for(let s=0;s<2;s++){
        const a=rng()*6.283,sx=x+.62*Math.cos(a),sz=z+.55*Math.sin(a)
        block(dark,sx,y+.72,sz,.33,.05,.33,0)
        for(const [i,j] of [[1,1],[1,-1],[-1,1],[-1,-1]])block(metal,sx+.14*i,y+.35,sz+.14*j,.022,.7,.022)
      }
    }
  }
  // Canvas over aluminium trusses sags a little in every bay.
  const reach=(rim-back)/2+.22,middle=(rim+back)/2,rise=1.18
  for(const s of [1,-1])put(CANVAS,sheet(bays*4,4,(u,v)=>{
    const x=(2*u-1)*(half+.2)*s,sag=.05*Math.sin(Math.PI*u*bays)**2*Math.sin(Math.PI*(.12+.8*v))
    return [x,eave+.16+rise*v-sag,middle+s*reach*(1-v)]
  }))
  valance(-half-.2,half+.2,eave+.17,middle+reach+.004)
  valance(-half-.2,half+.2,eave+.17,-middle+reach+.004,Math.PI)
  for(const s of [1,-1])put(CANVAS,sheet(12,1,(u,v)=>{
    const z=(1-2*u)*reach*s
    return [s*(half+.05),eave-.1+v*(.24+rise*(1-Math.abs(z)/reach)),middle+z]
  }))
  for(let i=0;i<=bays;i++)for(const s of [1,-1])bar(metal,[-half+i*bay,eave+.08,middle+s*reach*.985],[-half+i*bay,eave+.06+rise,middle],.07)
  if(levels>1){
    // The stairs to the upper terrace climb the end wall.
    const side=rng()<.5?-1:1,x=side*(half+.75),steps=16,run=.27
    for(let i=0;i<steps;i++)block(metal,x,floor+(i+1)*storey/steps-.03,front-1.4-(steps-i)*run+steps*run*.5,1.05,.05,.29)
    for(const e of [-.54,.54]){
      const a=[x+e,floor,front-1.4-steps*run*.5],b=[x+e,floor+storey,front-1.4+steps*run*.5]
      bar(metal,a,b,.09)
      bar(metal,[a[0],a[1]+.98,a[2]],[b[0],b[1]+.98,b[2]],.05)
      for(let i=0;i<=4;i++)bar(metal,a.map((v,k)=>v+(b[k]-v)*i/4),a.map((v,k)=>v+(b[k]-v)*i/4+(k===1?.98:0)),.04)
    }
    block(plank,x,floor+storey-.05,front+.85,1.2,.09,1.2)
    for(const z of [front+.3,front+1.4])block(metal,x+side*.52,(floor+storey)/2-.3,z,.09,floor+storey+.6,.09)
  }
  // Plant at the back.
  block(metal,-half*.5,.75,back-.75,1.5,1.5,.9)
  return guests
}

// A viewing deck on wrapped scaffold under one roof of cloth. It looks towards
// +z and is open there and at both ends. `floor` is the height of the boards
// and `foot` how far the scaffold reaches below the origin.
// Returns places for guests at the rails.
export function deck(put,{width:w,depth:d,floor,foot=0,tall=3.1,seed=1}){
  const {block,bar,curtain,valance,table}=kit(put),rng=random(seed),guests=[]
  const half=w/2,deep=d/2,eave=floor+tall,rise=d*.17
  const lifts=(length,at)=>{
    const n=Math.max(2,Math.round(length/2.6))
    for(let i=0;i<=n;i++)at(-length/2+i*length/n,length/n,i<n)
  }
  // The windscreen stops short of the ground, where the feet of the scaffold
  // stand on their base plates.
  block(SCRIM,0,(floor-.3-foot+.35)/2,0,w-.12,floor-.3+foot-.35,d-.12)
  for(const s of [-1,1]){
    lifts(w,x=>block(metal,x,(floor-foot)/2-.2,s*(deep-.02),.06,floor+foot-.2,.06))
    lifts(d,z=>block(metal,s*(half-.02),(floor-foot)/2-.2,z,.06,floor+foot-.2,.06))
    block(white,0,floor-.2,s*(deep+.03),w+.14,.34,.07)
    block(white,s*(half+.03),floor-.2,0,.07,.34,d+.14)
    // Posts carry an eave beam all the way round.
    lifts(w,x=>block(white,x,floor+tall/2,s*(deep-.07),.11,tall,.11))
    lifts(d,z=>block(white,s*(half-.07),floor+tall/2,z,.11,tall,.11))
    block(metal,0,eave-.05,s*(deep-.07),w,.14,.08)
    block(metal,s*(half-.07),eave-.05,0,.08,.14,d)
  }
  block(plank,0,floor-.02,0,w+.08,.08,d+.08)
  // Rails on the open sides: a round top bar, wires and a kick plate.
  const rail=(length,out,yaw)=>{
    lifts(length,(x,bay,more)=>{
      block(metal,x,floor+.55,out,.05,1.1,.05,yaw)
      if(more)block(metal,x+bay/2,floor+.55,out,.035,1.06,.035,yaw)
    })
    block(metal,0,floor+1.09,out,length,.055,.075,yaw)
    block(metal,0,floor+.1,out,length,.12,.025,yaw)
    for(const h of [.32,.5,.68,.86])block(metal,0,floor+h,out,length,.014,.014,yaw)
  }
  rail(w,deep-.03,0)
  for(const s of [-1,1])rail(d,half-.03,s*Math.PI/2)
  // The back is laced shut behind a bar with a lit wall of bottles and screens.
  curtain(-half+.1,half-.1,floor,eave-.1,-deep+.16)
  block(white,0,floor+.56,-deep+2.1,w*.5,1.08,.62)
  block(plank,0,floor+1.12,-deep+2.1,w*.5+.12,.05,.74)
  block(dark,0,floor+1.15,-deep+.55,w*.46,2.1,.4)
  for(const s of [-1,1])block(glass,s*w*.12,floor+1.95,-deep+.77,1.5,.84,.05)
  // Cloth over trusses sags in every bay and hangs over the eaves.
  const bays=Math.max(2,Math.round(w/3)),over=.24
  for(const s of [1,-1]){
    put(CANVAS,sheet(bays*4,5,(u,v)=>{
      const sag=.055*Math.sin(Math.PI*u*bays)**2*Math.sin(Math.PI*(.1+.84*v))
      return [(2*u-1)*(half+over)*s,eave+.05+rise*v-sag,s*(deep+over)*(1-v)]
    }))
    put(CANVAS,sheet(14,1,(u,v)=>{
      const z=(1-2*u)*(deep+over)*s
      return [s*(half+.1),eave-.02+v*(.06+rise*(1-Math.abs(z)/(deep+over))),z]
    }))
    valance(-half-over,half+over,eave+.06,deep+over+.004,s>0?0:Math.PI)
    valance(-deep-over,deep+over,eave+.06,half+over+.004,s*Math.PI/2)
    for(let i=0;i<=bays;i++)bar(metal,[-half+i*w/bays,eave,s*deep*.98],[-half+i*w/bays,eave-.03+rise,0],.07)
  }
  // Guests line the rails in twos and threes, thickest at the front.
  const line=(length,out,yaw,gap)=>{
    const c=Math.cos(yaw),q=Math.sin(yaw)
    for(let x=-length/2+.5+1.2*rng();x<length/2-.5;x+=gap*(.6+rng())){
      const party=1+Math.floor(rng()*3.2)
      for(let i=0;i<party&&x<length/2-.4;i++){
        const z=out-.42-.6*rng()**2
        guests.push({x:x*c+z*q,y:floor+.02,z:z*c-x*q,yaw:yaw+(party>1?.7*((party-1)/2-i):0)+(rng()-.5)*.6})
        if(i<party-1)x+=.58+.2*rng()
      }
    }
  }
  line(w,deep,0,1.1)
  for(const s of [-1,1])line(d-1.6,half,s*Math.PI/2,2.6)
  for(let x=-half+1.3+rng();x<half-1.2;x+=2+1.8*rng())table(x,floor,deep-1.7-(d-4.6)*rng()*.8)
  // Heaters stand between the tables.
  for(const s of [-1,1]){
    const x=s*half*.52,z=deep-2.6
    put(metal,new T.CylinderGeometry(.045,.05,1.7,8).translate(x,floor+1.05,z))
    put(metal,new T.CylinderGeometry(.23,.25,.4,12).translate(x,floor+.22,z))
    put(metal,new T.ConeGeometry(.42,.16,16).translate(x,floor+2.12,z))
  }
  // Stairs down the back, one flight to a landing for every three metres.
  const drop=floor+foot-.1,steps=Math.max(3,Math.round(drop/.19)),run=.27
  for(let i=0;i<steps;i++)block(metal,half-1.4-i*run,floor-(i+1)*drop/steps,-deep-.62,.29,.05,1.05)
  for(const e of [-.54,.54]){
    const a=[half-1.3,floor,-deep-.62+e],b=[half-1.3-steps*run,floor-drop,-deep-.62+e]
    bar(metal,a,b,.09)
    bar(metal,[a[0],a[1]+.98,a[2]],[b[0],b[1]+.98,b[2]],.05)
    for(let i=0;i<=5;i++){
      const p=a.map((v,k)=>v+(b[k]-v)*i/5)
      bar(metal,p,[p[0],p[1]+.98,p[2]],.04)
    }
  }
  return guests
}

// A commentary booth on scaffold: glass on three sides, a balcony for the
// camera and lamps along the roof. It looks towards +z from its front at z=0.
export function studio(put,{width:w,depth:d,floor,seed=1}){
  const {block,bar}=kit(put),rng=random(seed)
  const half=w/2,tall=2.65,top=floor+tall,porch=1.25,panes=Math.max(3,Math.round(w/1.5)),pane=w/panes
  block(SCRIM,0,floor/2-.5,(porch-d)/2,w,floor+.9,d+porch)
  block(plank,0,floor-.04,(porch-d)/2,w+.12,.1,d+porch+.1)
  block(white,0,floor-.2,porch+.05,w+.2,.3,.07)
  for(const s of [-1,1])block(white,s*(half+.06),floor-.2,(porch-d)/2,.07,.3,d+porch)
  // Back wall, glass front and glass corners with a desk in the light behind.
  block(white,0,floor+tall/2,-d+.05,w,tall,.1)
  block(glass,0,floor+1.4,0,w-.1,2.1,.05)
  for(const s of [-1,1]){
    block(glass,s*(half-.03),floor+1.4,-d*.28,.05,2.1,d*.5)
    block(white,s*half,floor+tall/2,-d*.77,.1,tall,d*.46)
  }
  for(let i=0;i<=panes;i++)block(metal,-half+i*pane,floor+1.4,.02,.06,2.2,.09)
  block(white,0,floor+.18,.02,w,.36,.1)
  block(white,0,top+.02,.05,w+.1,.42,.16)
  block(metal,0,top+.27,-d/2+.3,w+.7,.12,d+1.3)
  for(const s of [-1,1])for(const h of [.5,.95]){
    block(metal,0,top+.33+h,s>0?.75:-d-.2,w+.5,.04,.04)
    block(metal,s*(half+.25),top+.33+h,-d/2+.3,.04,.04,d+1)
  }
  for(let i=0;i<=4;i++)for(const z of [.75,-d-.2])block(metal,(i/4-.5)*(w+.5),top+.8,z,.045,1,.045)
  for(let i=0;i<4;i++){
    const x=(i-1.5)*w*.24
    block(dark,x,top+.52,.55,.34,.26,.2)
    bar(metal,[x,top+.3,.45],[x,top+.5,.52],.03)
  }
  block(white,-half*.45,top+.78,-d*.62,1.3,.9,.9)
  bar(metal,[half*.62,top+.3,-d*.7],[half*.62,top+3.4,-d*.7],.05)
  for(const h of [2.3,2.9])block(metal,half*.62,top+h,-d*.7,.9,.03,.03)
  // Balcony rail, and a camera on its pedestal.
  for(let i=0;i<=panes;i++)block(metal,-half+i*pane,floor+.52,porch-.05,.045,1.04,.045)
  for(const h of [.35,.7,1.04])block(metal,0,floor+h,porch-.05,w,.03,.035)
  for(const s of [-1,1])for(const h of [.35,.7,1.04])block(metal,s*(half-.02),floor+h,porch/2,.035,.03,porch)
  const x=(rng()-.5)*w*.4
  block(dark,x,floor+.62,porch-.5,.12,1.2,.12)
  block(dark,x,floor+1.42,porch-.42,.24,.3,.66)
  block(dark,x,floor+1.42,porch+.02,.2,.2,.3)
  return [{x:x+.12,y:floor+.01,z:porch-.98,yaw:0}]
}
