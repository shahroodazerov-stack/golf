import {scorecard} from '../game/course.js'
import {formatScore} from '../game/round.js'

// The lower third expands on the back nine. The circular and square outlines denote scores
// under and over par. Each ring is one stroke, including the eagle.
export function scorePanel(canvas,r){
  const wide=r.hole>9,width=wide?526:288
  const scores=r.scores.slice(0,wide?18:9)
  const pars=scorecard.slice(0,wide?18:9).map(h=>h.par)
  const key=[...scores,r.score,width].join('/')
  if(key===canvas.dataset.score)return
  canvas.dataset.score=key
  canvas.style.width=width/6.4+'em'
  canvas.width=width*3
  const g=canvas.getContext('2d')
  g.setTransform(3,0,0,3,0,0)
  g.clearRect(0,0,width,58)
  g.fillStyle='#181b29ed'
  g.fillRect(0,0,width,26)
  g.fillStyle='#2a2e37c7'
  g.fillRect(0,26,width,12)
  g.fillStyle='#1e202886'
  g.fillRect(0,38,width,20)
  g.fillStyle='#e9e9ea'
  g.beginPath()
  g.arc(24,12,4.3,0,2*Math.PI)
  g.fill()
  g.fill(new Path2D('M20 16 Q13 15 13 23 L22 34 L19 41 L20 56 H37 L35 42 L38 28 L31 21 L29 15 L25 19 Z M32 21 L43 13 L49 14 L38 27 Z M13 25 L8 16 L15 6 L21 8 L14 16 L19 23 Z M19 8 L55 28 L54 30 L19 10 Z M51 27 Q51 35 57 34 Q61 29 51 27'))
  for(const [i,color] of ['#2059d0','#e7bd23','#da3438'].entries()){
    g.fillStyle=color
    g.fillRect(67+i*3,5,3,6)
  }
  g.fillStyle='#fdfeff'
  g.font='600 8px Arial'
  g.fillText('✓  Throneful',85,11)
  g.textAlign='center'
  g.font='700 16px Arial'
  g.fillText(formatScore(r.score),width-20,19)
  g.font='600 5.8px Arial'
  for(const [i,par] of pars.entries()){
    const x=70+21.65*i+(i>=9?21.65:0)
    g.fillStyle='#acaeb9'
    g.fillText(i+1,x,22)
    g.fillStyle='#eceef4'
    g.fillText(par,x,34)
    if(scores[i]==null)continue
    g.fillText(scores[i],x,50.5)
    const delta=scores[i]-par
    g.lineWidth=.48
    g.strokeStyle='#efedebdf'
    for(let k=0;k<Math.abs(delta);k++){
      const radius=5.03+k*1.92
      g.beginPath()
      if(delta>0)g.rect(x-radius,48.5-radius,radius*2,radius*2)
      else g.arc(x,48.5,radius,0,Math.PI*2)
      g.stroke()
    }
  }
  const total=a=>a.reduce((x,y)=>x+y,0)
  const totals=(x,from,to)=>{
    g.fillText(total(pars.slice(from,to)),x,34)
    const range=scores.slice(from,to)
    if(range.length===to-from&&range.every(Number.isFinite))g.fillText(total(range),x,50.5)
  }
  totals(268,0,9)
  if(wide){
    totals(481,9,18)
    g.fillText(total(pars),506,34)
    g.fillText(total(scores),506,50.5)
  }
}
