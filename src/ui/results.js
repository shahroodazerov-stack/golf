import {clamp,smooth} from '../game/physics.js'
import {formatScore} from '../game/round.js'

const bold='italic 900'
const cream='#ffefdc',dark='#251c19'
export function courseTile(p,art,x,y,w,h,stars=true){
  const {ctx,rect,text}=p
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(w/200,h/120)
  ctx.drawImage(art.coast,0,0,200,120)
  const fog=ctx.createLinearGradient(0,25,0,120)
  fog.addColorStop(0,'#2e494800')
  fog.addColorStop(1,'#000512ca')
  rect(0,0,200,120,fog)
  text('◩ Official    |',6,99,6.8,'400','left')
  for(let i=0;i<5;i++)text('★',50+i*11.8,99,11,'700','center',stars&&i<4?'#ffffff':'#83848d77')
  text('Pebble Beach Golf Links',6,114,11.1,bold,'left')
  ctx.restore()
}

function profileFlag(p,x,y){
  for(const [i,c] of ['#2154b4','#f7d637','#eb3556'].entries())p.rect(x+2.4*i,y-5+i*.5,2.5,5.3,c)
  p.text('✔',x+17,y+2,8,'700','center','#bbdfee')
}
function summary(p,art,f,score){
  const {ctx,rect,text,ramp,button,layer}=p
  const reveal=(at,d=10)=>smooth(at,at+d,f)
  layer(reveal(41521,8),()=>{
    text('ROUND RESULTS',13,15,5.7,bold,'left')
    rect(14,25,116,10,'#282f3a99',4)
    rect(33,22.5,37,15,cream)
    text('LB',23,31.5,4.5)
    text('COURSE',51,32,6,'700','center',dark)
    text('SETTINGS',91,32,5.6)
    text('RB',121,31.5,4.5)
    button('Y','Scorecard',15,350,'#f1df33')
    button('X','More Options',70,350,'#19b4da')
    button('A','Continue',596,350)
  })
  ctx.save()
  const u=clamp((f-41523)/20)
  ctx.translate(652*(1-u)**2.34-665*reveal(41773,13)**2,0)
  rect(13.5,63.5,200,251.5,ramp(13,200,'#2b3543','#1d2028'))
  rect(223,63.5,403.5,251.5,ramp(224,403,'#23252be9','#201e26f4'))
  rect(223,63.5,403.5,41.5,ramp(224,403,'#424752','#1f2029'))
  rect(567,137.5,53,177.5,'#454d58')
  rect(223,137.5,403.5,36.5,'#21242ac2')
  rect(223,137.2,403.5,.7,'#a7adc0')
  rect(553,123.5,73.5,14,'#47454c',4)
  text('TOTAL',594,132.5,5.7,'700')
  courseTile(p,art,13.5,63.5,200,120)
  rect(13.5,183,200,.55,'#aeaaa9')
  for(const [i,[label,value]] of [['Par',72],['Difficulty','Easiest'],['Handicap','73.2/137'],['Yards','6,658']].entries()){
    layer(reveal(41526+i*2,7),()=>{
      text(label,108,211+i*13.4,6.7,'400','right')
      text(value,118,211+i*13.4,7.3,bold,'left')
    })
  }
  layer(reveal(41534,10),()=>{
    text('▸    Plays',24,297,6.8,'400','left')
    text('134,863',59,298,10.3,bold,'left')
  })
  layer(reveal(41541,8),()=>{
    rect(230,70,61.6,61.6,'#fff',31)
    ctx.beginPath()
    ctx.arc(260.8,100.8,29.8,0,Math.PI*2)
    ctx.clip()
    ctx.drawImage(art.portrait,231,71,60,60)
  })
  layer(reveal(41544,8),()=>{
    profileFlag(p,307,116)
    text('Throneful',335,118,15.4,'400','left')
  })
  layer(reveal(41548,7),()=>{
    profileFlag(p,265,157)
    text('Throneful',297,158.5,5.8,'400','left')
    text(formatScore(score),593,158.5,8.2,bold)
  })
  ctx.restore()
}

function pack(p,x,y,size){
  const {ctx,rect,ramp}=p
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(size,size)
  ctx.rotate(.37)
  rect(-12,-26,46,45,'#131321',2)
  rect(-10,-24,43,39,ramp(-10,43,'#393748','#1b192a','#767881','#1c1927'))
  rect(22,-19,8,2,'#181825')
  rect(25,-22,2,8,'#181825')
  ctx.rotate(-.37)
  const ball=ctx.createRadialGradient(-4,-8,1,-8,0,24)
  ball.addColorStop(0,'#fff')
  ball.addColorStop(.57,'#babccf')
  ball.addColorStop(.81,'#686779')
  ball.addColorStop(1,'#f3f0ff')
  rect(-28,-22,46,46,ball,23)
  for(let j=-7;j<=7;j++)for(let i=-7;i<=7;i++){
    const a=-4+2.67*i+j%2,b=2.66*j
    if(Math.hypot(a+5,b)<21)rect(a,b,1.6,1.73,'#13112090',.8)
  }
  const badge=ctx.createRadialGradient(-14,-6,2,-10,-1,19)
  badge.addColorStop(0,'#56577a')
  badge.addColorStop(1,'#030315')
  rect(-28,-19,34,38,badge,17)
  ctx.strokeStyle='#dfe4ef'
  ctx.lineWidth=2.2
  ctx.beginPath()
  ctx.moveTo(-11,11)
  ctx.lineTo(-11,-1)
  ctx.lineTo(-20,-9)
  ctx.moveTo(-11,-1)
  ctx.lineTo(-2,-9)
  ctx.stroke()
  for(const a of [-23,-6])rect(a,-11,7,4,'#eee',2)
  ctx.restore()
}

function rewards(p,f,amount){
  const {ctx,rect,text,ramp,button,layer}=p
  const show=(a,b)=>smooth(a,b,f)
  layer(amount,()=>rect(0,0,640,360,'#151425ce'))
  const entry=show(41640,41653),exit=show(41726,41735)
  layer(entry*(1-exit),()=>{
    ctx.translate(320,139-41*exit)
    const size=.37+.63*entry+.19*Math.sin(Math.PI*show(41646,41669))
    ctx.scale(size,size)
    ctx.translate(-320,-139)
    text('QUEST REWARD    Daily Quest: Birdies',175,67,5.8,bold,'left')
    rect(175,72,290,136,'#bbb5b0')
    const edge=ctx.createLinearGradient(0,73,0,207)
    edge.addColorStop(0,'#434e66')
    edge.addColorStop(.45,'#4c5770')
    edge.addColorStop(1,'#222939')
    rect(175.8,72.7,288.5,134.6,edge)
    text('CONSUMABLE BALL',186,88,5.9,bold,'left')
    text('Forgiveness 3 Pack',186,109,18.2,bold,'left')
    text('Fit to a golf ball to reduce hook and slice penalties',186,145,5.9,'400','left')
    text('on your shots.',186,152,5.9,'400','left')
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(332,207)
    ctx.bezierCurveTo(352,181,323,109,404,73)
    ctx.lineTo(464,73)
    ctx.lineTo(464,207)
    ctx.clip()
    const halo=ctx.createRadialGradient(414,145,5,414,145,83)
    halo.addColorStop(0,'#97ecff')
    halo.addColorStop(.32,'#1674c6')
    halo.addColorStop(1,'#081423')
    rect(330,73,134,134,halo)
    for(let i=0;i<81;i++){
      const x=402+67*Math.sin(17*i),y=139+67*Math.sin(55*i)
      const w=5+14*Math.sin(11*i)**2
      const mist=ctx.createRadialGradient(x,y,0,x,y,w)
      mist.addColorStop(0,i%2?'#88d9ff40':'#06081f33')
      mist.addColorStop(1,'#05173800')
      rect(x-w,y-w,2*w,2*w,mist)
    }
    ctx.restore()
    pack(p,405,141,1.06)
    const x=66+504*show(41650,41668)
    rect(176,73,288,134,ramp(x-108,216,'#ffffff00','#ffffffdc','#ffffff00'))
  })
  layer(show(41655,41666)*(1-show(41737,41757)),()=>{
    const extent=Math.max(20,270*Math.abs(Math.sin(.033*(f-41687))))
    rect(320-extent,253,2*extent,.52,'#c4c4cf')
    text('BALL PACKS CAN BE VIEWED IN MYPLAYER > GOLF BAG',320,333,7.9,bold)
    button('A','Continue',306,348)
    button('X','Equip',15,350,'#19b4da')
    for(let i=0;i<4;i++){
      const x=197+i*63.3,y=263.5+74*(1-show(41661+i*.9,41668+i*.9))
      rect(x,y,56.4,50,i===0?'#d7c8af':'#737788',3)
      rect(x+.45,y+.51,55.5,49,ramp(x,56,'#4e526b','#172234'),3)
      if(i<2)pack(p,x+26,y+25,.485)
      else{
        rect(x+11,y+17,16,16,'#ead291',8)
        rect(x+12.4,y+18.4,13.2,13.2,'#253145',7)
        text('VC',x+19,y+27.5,6.9,bold,'center','#f4d277')
        text(i===2?50:54,x+39,y+29,12.5,bold)
      }
    }
  })
}

let beneath
export function results(p,art,f,score,amount){
  if(f>=41788)return
  if(amount>.002){
    beneath??=document.createElement('canvas')
    if(beneath.width!==1280)Object.assign(beneath,{width:1280,height:720})
    const ctx=beneath.getContext('2d')
    ctx.setTransform(2,0,0,2,0,0)
    ctx.clearRect(0,0,640,360)
    summary(p.forContext(ctx),art,f,score)
    p.ctx.save()
    p.ctx.filter='blur('+Math.pow(amount,.31)*4.21+'px)'
    p.ctx.drawImage(beneath,0,0,640,360)
    p.ctx.restore()
    rewards(p,f,amount)
  }else summary(p,art,f,score)
}
