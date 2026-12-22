import { clamp, smooth } from '../game/physics.js'
import { random } from '../game/course.js'

// A close picture of the ball where it lies. The player can judge from it how
// far the ball has gone down, as they would by walking up to it.
const SIZE=144
const SUN=[.46,.66,.6]
const turf={
  // Length of the blades as a share of the ball, how many, dark and light tone.
  Green:[.1,2600,[52,84,34],[118,150,70]],
  'Tee Box':[.24,2100,[40,74,26],[112,148,58]],
  Fairway:[.3,1900,[40,76,26],[118,152,58]],
  Fringe:[.4,1700,[40,72,26],[116,146,60]],
  'Light Rough':[.8,1150,[34,62,22],[122,142,62]],
  Rough:[1.15,900,[30,54,20],[130,142,66]]
}
const tone=(a,b,t,k=1)=>`rgb(${a.map((v,i)=>Math.round(clamp((v+(b[i]-v)*t)*k,0,255))).join()})`

// The dimples sit in even rows around the ball. Each pixel looks for the one
// it falls into.
let dimples
function lattice(){
  return dimples??=Array.from({length:332},(_,i)=>{
    const y=1-(i+.5)/166,r=Math.sqrt(1-y*y),a=i*2.399963
    return [r*Math.cos(a),y,r*Math.sin(a)]
  })
}

// Colour of the ball for a direction in the picture: x right, y up, z out.
export function ballTone(x,y,z,ground){
  let best=-1,at
  for(const d of lattice()){
    const c=d[0]*x+d[1]*y+d[2]*z
    if(c>best){best=c;at=d}
  }
  // A shallow dish leans its floor towards the middle and its edge away.
  const far=Math.acos(Math.min(1,best))/.093
  const lean=far<1?-.42*far*smooth(1,.72,far):0
  let nx=x+(x-at[0])/.093*lean,ny=y+(y-at[1])/.093*lean,nz=z+(z-at[2])/.093*lean
  const l=Math.hypot(nx,ny,nz)
  nx/=l;ny/=l;nz/=l
  const facing=nx*SUN[0]+ny*SUN[1]+nz*SUN[2]
  const sun=smooth(-.06,.9,facing)*.96,sky=.3+.2*ny,bounce=.2*Math.max(0,-ny+.25)
  const shine=Math.max(0,2*facing*nz-SUN[2])**38*.55
  return [0,1,2].map(i=>255*Math.min(1,((sun*[1,.965,.89][i]+sky*[.86,.96,1.1][i]+bounce*ground[i]/90)*.79+shine)**.88))
}

function paintBall(g,x,y,radius,ground){
  const n=Math.ceil(radius)+1,picture=g.createImageData(2*n,2*n)
  for(let j=0;j<2*n;j++)for(let i=0;i<2*n;i++){
    const u=(i+.5-n)/radius,v=(n-j-.5)/radius,d=Math.hypot(u,v),k=(j*2*n+i)*4
    if(d>1+1/radius)continue
    const s=Math.min(1,.9995/Math.max(d,1e-6)),a=u*s,b=v*s
    const rgb=ballTone(a,b,Math.sqrt(Math.max(0,1-a*a-b*b)),ground)
    for(let c=0;c<3;c++)picture.data[k+c]=rgb[c]
    picture.data[k+3]=255*clamp((1-d)*radius+.5)
  }
  const sheet=g.canvas.ownerDocument.createElement('canvas')
  sheet.width=sheet.height=2*n
  sheet.getContext('2d').putImageData(picture,0,0)
  g.drawImage(sheet,x-n,y-n)
}

function shadow(g,x,y,radius,depth){
  const fade=g.createRadialGradient(0,0,radius*.3,0,0,radius*1.25)
  fade.addColorStop(0,`rgba(8,14,4,${depth})`)
  fade.addColorStop(1,'rgba(8,14,4,0)')
  g.save()
  g.translate(x-radius*.42,y+radius*.86)
  g.scale(1.15,.38)
  g.fillStyle=fade
  g.beginPath()
  g.arc(0,0,radius*1.3,0,7)
  g.fill()
  g.restore()
}

export function drawLie(canvas,{lie,deep=0,teed=false,seed=1}){
  canvas.width=canvas.height=SIZE
  const g=canvas.getContext('2d'),rand=random(seed)
  const R=SIZE*.31,x=SIZE*.5
  const sand=lie==='Bunker'
  // How much of the ball has gone down among the blades or into the sand.
  const sunk=teed?0:sand?.1+.62*deep:(turf[lie]?.[0]??.3)*(.2+.72*deep)
  const floor=SIZE*(teed?.84:.79),y=teed?SIZE*.37:floor-R+Math.min(1.25,sunk)*R*(sand?1:.55)
  if(sand){
    const base=g.createLinearGradient(0,0,0,SIZE)
    base.addColorStop(0,'#b9a988')
    base.addColorStop(1,'#dccdaa')
    g.fillStyle=base
    g.fillRect(0,0,SIZE,SIZE)
    const grains=k=>{
      for(let i=0;i<k;i++){
        const v=rand(),s=.7+1.1*rand()*(1+v)
        g.fillStyle=tone([126,108,78],[250,240,214],rand())
        g.fillRect(rand()*SIZE,SIZE*v,s,s)
      }
    }
    grains(5200)
    // A plugged ball sits in the dish it has thrown out.
    const dish=R*(1.12+.5*deep)
    g.fillStyle=`rgba(74,58,36,${.25+.4*deep})`
    g.beginPath()
    g.ellipse(x,floor-R*.05,dish,dish*.42,0,0,7)
    g.fill()
    shadow(g,x,y,R,.4)
    paintBall(g,x,y,R,[176,156,118])
    g.save()
    g.beginPath()
    g.ellipse(x,floor+R*(.34-.2*deep),dish*1.05,R*.42*(.4+deep),0,0,7)
    g.fillStyle='#d3c39e'
    if(deep>.12)g.fill()
    g.clip()
    if(deep>.12)grains(2600)
    g.restore()
    return
  }
  const [length,count,dark,light]=turf[lie]??turf.Fairway
  const base=g.createLinearGradient(0,0,0,SIZE)
  base.addColorStop(0,tone(dark,light,.36))
  base.addColorStop(1,tone(dark,light,.12))
  g.fillStyle=base
  g.fillRect(0,0,SIZE,SIZE)
  // Paint from the far edge to the near one. The ball takes its turn, and
  // the blades in front of it cover what has gone down.
  const roots=Array.from({length:count},()=>rand()**.8*1.3).sort((a,b)=>a-b)
  let placed=false
  const cover=length>.6?.1+.8*deep:length*.42+.1*deep
  const ball=()=>{
    placed=true
    if(teed){
      g.fillStyle='#e9e2d2'
      g.beginPath()
      g.moveTo(x-R*.2,y+R*.93)
      g.lineTo(x+R*.2,y+R*.93)
      g.lineTo(x+R*.055,y+R*1.2)
      g.lineTo(x+R*.045,floor+R*.3)
      g.lineTo(x-R*.045,floor+R*.3)
      g.lineTo(x-R*.055,y+R*1.2)
      g.fill()
      shadow(g,x-R*.5,floor-R*.7,R,.42)
    }else shadow(g,x,Math.min(y,floor-R*.9),R,.62)
    paintBall(g,x,y,R,light)
  }
  g.lineCap='round'
  for(const v of roots){
    const at=v*SIZE
    if(!placed&&at>floor)ball()
    const near=.5+.62*v
    let h=length*2*R*near*(.55+.75*rand())
    const bx=rand()*SIZE*1.1-SIZE*.05,sway=(rand()-.5)*h*1.1
    if(placed){
      // Seen from above, the near blades reach only as high up the ball as
      // it has gone down among them.
      const top=teed?floor-R*.12:y+R-2*R*cover*(.55+.7*rand())
      const free=smooth(1.05,1.75,Math.abs(bx+sway*.6-x)/R)
      h=Math.max(R*.12,Math.min(h,at-top+free*2*R))
    }
    // The ball shades the turf beside it and bends the blades it rests on.
    const beside=Math.exp(-(((bx-x+R*.5)/(R*.95))**2)-((at-floor)/(R*.42))**2)
    g.strokeStyle=tone(dark,light,clamp(rand()*.95+.1*v),(1-.45*beside)*(.72+.28*v))
    g.lineWidth=(length>.6?1.5:1)*near*(.7+.6*rand())
    g.beginPath()
    g.moveTo(bx,at)
    g.quadraticCurveTo(bx+sway*.25,at-h*.62,bx+sway,at-h)
    g.stroke()
  }
  if(!placed)ball()
}
