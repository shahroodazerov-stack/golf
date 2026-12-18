import { smooth } from '../game/physics.js'

// Animated diagonal sweep and scan-line exit between the two camera cuts.
// The interstitial is drawn at the video's aspect ratio and scaled by CSS.
function transition(canvas,{age,duration}){
  const g=canvas.getContext('2d')
  g.setTransform(2,0,0,2,0,0)
  g.clearRect(0,0,640,360)
  const entering=1-smooth(0,4,age),leaving=smooth(duration-6,duration,age)
  const slide=640*(entering-leaving)
  g.translate(slide,0)
  const field=g.createLinearGradient(0,0,123,360)
  field.addColorStop(0,'#0c3f71')
  field.addColorStop(.65,'#0d2b49')
  field.addColorStop(1,'#05172b')
  g.fillStyle=field
  g.fillRect(0,0,640,360)
  for(const edge of [0,360]){
    g.save()
    g.translate(0,edge)
    if(edge)g.scale(1,-1)
    g.fillStyle=edge?'#082343':'#0c3672'
    g.strokeStyle='#051c37'
    g.beginPath()
    g.moveTo(0,0)
    g.bezierCurveTo(278,15,353,133,640,22)
    g.lineTo(640,0)
    g.fill()
    g.stroke()
    g.clip()
    g.lineWidth=.75
    g.strokeStyle='#081a3c84'
    for(let x=-20;x<795;x+=4){
      g.beginPath()
      g.moveTo(x,0)
      g.lineTo(x-107,120)
      g.stroke()
    }
    g.restore()
  }
  const intro=smooth(8,17,age)
  const outro=smooth(duration-33,duration-14,age)
  const scale=1+.94*(1-smooth(12,39,age))
  g.translate(320+(1-intro)*428,180)
  g.scale(scale,scale)
  g.fillStyle='#f8faff'
  g.strokeStyle='#f8faff'
  g.lineWidth=2
  for(let j=0;j<9;j++){
    const shift=smooth(.027*j,.79+.026*j,outro)
    g.save()
    g.beginPath()
    g.rect(-210,-40+j*9,420,9)
    g.clip()
    g.translate(-378*shift,0)
    g.globalAlpha=1-shift
    g.beginPath()
    g.roundRect(-163,-34,47,68,6)
    g.stroke()
    g.beginPath()
    g.arc(-141,-15,6,0,Math.PI*2)
    g.fill()
    g.fill(new Path2D('M-144 -8 L-152 -16 L-140 -26 L-122 -18 L-139 -21 L-146 -16 L-132 -4 L-135 7 L-132 25 L-138 25 L-141 9 L-152 24 L-154 21 L-145 3 Z'))
    g.transform(1,0,-.24,1,-102,-32)
    // Squared-off numerals and open counters of the filmed slate.
    const two=new Path2D('M0 0H55L62 7V28L54 36L25 47H62V64H0V41L11 32L42 21V17H0Z')
    g.fill(two)
    g.translate(67,0)
    g.fill(new Path2D('M0 0H21V22L41 0H66L37 31L65 64H39L21 41V64H0Z'))
    g.translate(69,0)
    g.fill(two)
    g.translate(67,0)
    g.fill(new Path2D('M0 0H62V17H20V24H55L62 31V56L54 64H0V47H41V40H0Z'))
    g.restore()
  }
  const sweep=1-smooth(9,17,age)+smooth(duration-13,duration-8,age)
  if(sweep){
    g.setTransform(2,0,0,2,slide*2,0)
    g.globalAlpha=sweep
    g.fillStyle='#00366b'
    g.fillRect(0,0,640,360)
  }
}

export function highlightOverlay(ui,clip,replay){
  ui.wipe.hidden=clip?.scene!=='wipe'
  ui.transport.hidden=clip?.scene!=='retake'&&!clip?.reverse
  if(!clip)return
  for(const el of [ui.pin,ui.target,ui.meter,ui.feedback,ui.distance,ui.player,ui.bag,ui.result,ui.help])el.hidden=true
  if(!ui.wipe.hidden)transition(ui.wipe,clip)
  ui.speed.lastElementChild.textContent=replay.speed===2?'2×':'❯❯'
}
