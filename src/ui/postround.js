import {courseTile,results} from './results.js'
import {clamp,smooth} from '../game/physics.js'

const white='#f6f9ff',mint='#39ff99',ivory='#fff4e2'
const full=2*Math.PI
function painter(ctx){
  const rect=(x,y,w,h,fill,radius=0)=>{
    ctx.fillStyle=fill
    if(!radius)ctx.fillRect(x,y,w,h)
    else{
      ctx.beginPath()
      ctx.roundRect(x,y,w,h,radius)
      ctx.fill()
    }
  }
  const text=(label,x,y,size=6,weight='400',align='center',color=white)=>{
    ctx.textAlign=align
    ctx.fillStyle=color
    ctx.font=weight+' '+size+'px Arial, sans-serif'
    ctx.fillText(label,x,y)
  }
  const ramp=(x,w,...colors)=>{
    const g=ctx.createLinearGradient(x,0,x+w,0)
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c))
    return g
  }
  const button=(key,label,x,y,color='#46bb43')=>{
    rect(x-4.8,y-4.8,9.6,9.6,color,5)
    text(key,x,y+2,6.5,'700','center','#111420')
    text(label,x+8,y+1.7,5.8,'400','left')
  }
  const layer=(opacity,draw)=>{
    if(opacity<=0)return
    ctx.save()
    ctx.globalAlpha*=clamp(opacity)
    draw()
    ctx.restore()
  }
  return {ctx,rect,text,ramp,button,layer,forContext:painter}
}

function ring(ctx,x,y,r,angle,color){
  ctx.lineWidth=r*.13
  ctx.lineCap='round'
  for(let i=0;i<35;i++){
    ctx.beginPath()
    const t=angle+full*i/40
    ctx.arc(x,y,r,t,t+.167)
    ctx.strokeStyle=color+Math.round(17+7*i).toString(16)
    ctx.stroke()
  }
}

// Draw the small sunset banner once. The moving glint and points are
// composited separately so seeking does not depend on elapsed wall time.
let sunset
function passArt(){
  if(sunset)return sunset
  const art=document.createElement('canvas')
  art.width=716
  art.height=198
  const ctx=art.getContext('2d')
  ctx.scale(2,2)
  const g=ctx.createRadialGradient(194,15,10,194,15,202)
  g.addColorStop(0,'#b89356')
  g.addColorStop(1,'#2d0f09')
  ctx.fillStyle=g
  ctx.fillRect(0,0,358,99)
  ctx.filter='blur(4px)'
  ctx.fillStyle='#421608'
  for(let i=0;i<76;i++){
    const y=62+Math.sin(i*.28)*13+Math.cos(i*2.6)*6
    ctx.beginPath()
    ctx.arc(i*5,y,17+5*Math.cos(i),0,full)
    ctx.fill()
    ctx.fillRect(i*5,y,6,51)
  }
  for(const [x,scale] of [[21,1],[293,-.86]]){
    ctx.save()
    ctx.translate(x,2)
    ctx.scale(scale,Math.abs(scale))
    ctx.fillStyle='#75422e'
    ctx.beginPath()
    ctx.ellipse(0,15,12,15,0,0,full)
    ctx.fill()
    ctx.fillStyle='#27110a'
    ctx.fillRect(-12,2,35,6)
    ctx.fillStyle='#a99386'
    ctx.beginPath()
    ctx.moveTo(-19,34)
    ctx.lineTo(5,22)
    ctx.lineTo(18,28)
    ctx.lineTo(64,47)
    ctx.lineTo(112,17)
    ctx.lineTo(117,23)
    ctx.lineTo(65,64)
    ctx.lineTo(25,53)
    ctx.lineTo(17,116)
    ctx.lineTo(-22,114)
    ctx.fill()
    ctx.restore()
  }
  return sunset=art
}

function progression(p,f){
  const {ctx,rect,text,ramp,layer,button}=p
  const stage=(a,d=8)=>smooth(a,a+d,f)
  const bold='italic 900'
  const line=(x,y,w,t)=>{
    const dx=x+w*clamp((f-t)/17)
    rect(x,y,w,.62,ramp(dx-48,96,'#f4f7ff40','#ffffff','#f4f7ff40'))
    if(f>t&&f<t+17){
      ctx.save()
      ctx.beginPath()
      ctx.rect(x,y-34,w,35)
      ctx.clip()
      rect(dx-79,y-34,158,34,ramp(dx-79,158,'#ffffff00','#ffffff40','#ffffff00'))
      ctx.restore()
    }
  }
  const card=(x,y,value,description,extra)=>{
    rect(x-33.5,y,67,62,'#00000052')
    rect(x-33.5,y+42,67,20,'#0000003c')
    text(value+' XP',x,y+26,15,bold)
    if(extra)text(extra,x,y+37,7.2,bold,'center',mint)
    description.split('/').forEach((part,i)=>text(part,x,y+(description.includes('/')?50:54)+7*i,5.8))
  }
  layer(stage(41260)*(1-stage(41497)),()=>button('A','Advance',306,347))
  ctx.save()
  ctx.translate(590*(1-stage(41266,17))**1.72-752*stage(41500,14)**1.68,0)
  rect(86.6,37.5,466.8,35.7,ramp(86,466,'#363a43','#202128'))
  text('MyPLAYER PROGRESSION',320,59.1,15.4,bold)
  ctx.save()
  ctx.beginPath()
  ctx.rect(85,73,470,129*stage(41279,16))
  ctx.clip()
  rect(86.6,73,466.8,127.7,ramp(86,466,'#23262cee','#1e1e26ed'))
  rect(86.6,161,466.8,39.7,'#090a0e55')
  ctx.restore()
  line(86.6,73,466.8,41278)
  for(let i=0;i<4;i++)layer(stage(41309+i*3),()=>{
    const x=[176,252,328,439][i]
    ctx.translate(0,9*(1-stage(41309+i*3,9)))
    if(i<3){
      card(x,86,0,['ROUND COMPLETE','COURSE/CHALLENGES','DIFFICULTY BONUS'][i],i===2?'1.0X':'')
      text(i===2?'=':'+',x+(i===2?43:38),120,10,bold)
    }else{
      rect(380,86,117,62,'#00000055')
      rect(380,128,117,20,'#00000052')
      text('0 XP',439,113,19,bold)
      text('TOTAL',439,141,9.5,bold)
    }
  })
  layer(stage(41317),()=>{
    text('LVL',143,178,7.2,'700')
    text('2',158,178,11.4,bold)
    text('LVL',486,178,7.2,'700')
    text('3',500,178,11.4,bold)
    rect(136.5,181.5,367,1.7,'#888989')
    rect(136.5,181.5,367*460/610*stage(41316,17),1.7,mint)
    text('460',318,195,10.7,bold,'right',mint)
    text('/ 610',320,195,9.2,'700','left')
  })
  rect(141,203.8,358,33,ramp(141,130,'#b69148','#401309'))
  text('Cₕₚ  Clubhouse Pass – Season 1',158,225,11.5,bold,'left',ivory)
  ctx.save()
  ctx.beginPath()
  ctx.rect(141,237,358,99.5*stage(41281,14))
  ctx.clip()
  ctx.drawImage(passArt(),141,237,358,99)
  rect(141,237,358,99,'#39110958')
  rect(141,301,358,35,'#2b0803a6')
  ctx.restore()
  line(141,236.5,358,41281)
  for(let i=0;i<3;i++)layer(stage(41330+3*i,7),()=>{
    const x=244+i*76
    ctx.translate(0,-14*(1-stage(41330+3*i)))
    ctx.globalAlpha*=i===2?.71:1
    ctx.save()
    ctx.translate(x,244)
    ctx.scale(1,.79)
    ctx.translate(-x,-244)
    card(x,244,[540,20,0][i],['ROUND COMPLETE','COURSE/CHALLENGES','PREMIUM CHP'][i])
    ctx.restore()
    if(i<2)text('+',x+38,271,10,bold)
    else text('▣',x,274,7,'700')
  })
  layer(stage(41342),()=>{
    const points=Math.round(540*clamp((f-41337.5)/32.5))
    text('TIER',180,315,7.2,'700')
    text('28',199,315,11.4,bold)
    text('▣  Unlock additional items with the Premium CHP!',320,315,6.9,bold)
    text('TIER',442,315,7.2,'700')
    text('29',461,315,11.4,bold)
    rect(172,318.5,296,1.7,'#966d59')
    rect(172,318.5,296*points/1000,1.7,mint)
    text(points,313,331,10,bold,'right',mint)
    text('/ 1,000',315,331,8.7,'700','left')
  })
  ctx.restore()
}

export function postOverlay(canvas,cue,frame,art,score){
  const view=document.getElementById('course')
  if(!cue?.post){
    if(!canvas.hidden){
      canvas.hidden=true
      view.style.filter=view.style.transform=''
    }
    return
  }
  canvas.hidden=false
  const ctx=canvas.getContext('2d')
  const p=painter(ctx)
  ctx.setTransform(2,0,0,2,0,0)
  ctx.clearRect(0,0,640,360)
  if(cue.name==='club'){
    lobby(p,art,frame)
    view.style.filter=view.style.transform=''
    return
  }
  const {focus,load}=cue
  const blur=focus*3.4+Math.sqrt(load)*2.7
  view.style.filter=blur?'blur('+blur*view.clientHeight/360+'px) brightness('+(1-(cue.name==='results'?.39:.51)*focus)+')':''
  view.style.transform=blur?'scale('+(1+.003*blur)+')':''
  if(load)p.layer(load,()=>{
    p.rect(0,0,640,360,'#121323d1')
    ring(ctx,320,187,10,frame*.17,'#34ff99')
  })
  if(frame>=40930&&frame<41260){
    ring(ctx,628,334,5,frame*.29,'#e7efff')
    p.rect(624,321,2,2,white,1)
  }
  if(cue.progress)progression(p,frame)
  if(cue.name==='results'){
    results(p,art,frame,score,cue.reward)
    if(frame>=41776)ring(ctx,628,334,5,frame*.29,'#e7efff')
  }
}

function lobby(p,art,f){
  const {ctx,rect,text,layer,button,ramp}=p
  const age=f-41826
  const reveal=(start,d=8)=>smooth(start,start+d,age)
  const bold='italic 900',panel='#20212cec',line='#ccc5bc66'
  rect(0,0,640,360,ramp(0,338,'#04040ff7','#04040fe3','#04040f99','#04040f00'))
  layer(reveal(3),()=>{
    text('NEW MATCH',13,15,5.8,bold,'left')
    rect(0,323,142,14,'#282b39d9',7)
    text('Ⓛ   MyPLAYER  |  Throneful X   65 OVR   ●',12,332,6.1,'700','left')
    button('B','Back',15,350,'#eb4344')
    button('A','Select',56,350)
  })
  layer(reveal(8),()=>{
    rect(512,13,115,24,ramp(512,115,'#1f2130b8','#393d49'),2)
    ctx.save()
    ctx.beginPath()
    ctx.arc(511,25,12,0,full)
    ctx.clip()
    ctx.drawImage(art.portrait,499,13,24,24)
    ctx.restore()
    text('◉ 5,681    ◇  ×1    ›     XP',575,22,6.3,bold)
    text('✔  Throneful',575,32,5.9)
  })
  layer(reveal(20,5),()=>{
    ctx.save()
    ctx.translate(-266*(1-reveal(18,5)),0)
    rect(13,40,237,127,line,3)
    rect(13.7,40.6,235.6,125.7,panel,3)
    courseTile(p,art,14,40.5,235,106,false)
    text('CHANGE COURSE',131.5,159,8.6,bold)
    ctx.restore()
  })
  for(const [i,[a,b]] of [['','COURSE DETAILS'],['FORMAT','STROKE PLAY'],['SETTINGS','FULL COURSE']].entries()){
    const y=170+i*27
    layer(reveal(24+i*3,6),()=>{
      rect(13.4,y,236,23,line,3)
      rect(14,y+.6,234.8,21.8,panel,2.7)
      if(a)text(a,131,y+8,5.9,'700')
      text(b,131,y+(a?18:14.5),8.2,bold)
    })
  }
  layer(reveal(31,7),()=>{
    const t=reveal(48,9)
    rect(13.4,250,236.3,53.3,panel,3)
    layer(t,()=>rect(13.4,250,236.3,53.3,'#faead7',3))
    const ink=t>.35?'#282321':white
    text('►',131,273,13,'700','center',ink)
    text('BEGIN ROUND',131,285.6,11.8,bold,'center',ink)
    if(t>0&&t<1){
      const x=13+t*236
      rect(14,251,235,51,ramp(x-37,74,'#ffffff00','#ffffffce','#ffffff00'))
    }
  })
  layer(reveal(29,10),()=>{
    rect(395,275,48,13,ramp(395,48,'#2a6d8790','#38b5c7','#2a6d8790'),4)
    text('♟   P1   ⚑',419,284,7.5,bold)
    rect(377,287,86,20,'#151b1e9e',3)
    text('✔   Throneful',420,299,6.5,'700')
    rect(377,309.5,86,10,'#151b1e9e',3)
    text('↕   Change Golfer',420,316.5,5.6)
  })
  layer(reveal(41,9),()=>{
    rect(478,290,59,14,'#161c21a8',3)
    button('X','Add Player',491,297,'#1ab3e4')
  })
  layer(1-reveal(0,12),()=>rect(0,0,640,360,'#000109'))
}
