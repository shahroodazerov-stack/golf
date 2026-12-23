import { Vector3 } from 'three'
import { choices } from '../game/settings.js'
import { MPH, playsLike } from '../game/conditions.js'
import { FOOT, YARD, clamp } from '../game/physics.js'
import { drawLie } from './lie-view.js'

// Readings that only live play has: the wind as it blows now, the lie and
// the stance before the shot, and what the launch monitor saw after it.
const degrees=v=>Math.round(Math.abs(v)*180/Math.PI)
const arrow='<svg viewBox="-20 -20 40 40" aria-hidden="true"><circle r="18.6"/><g><path d="M0-14 7 4 0 0-7 4Z"/><path class="tail" d="M0 1V13"/></g></svg>'
const foot='<svg viewBox="0 0 40 24" aria-hidden="true"><g><path d="M3 17H37"/><circle cx="20" cy="12.6" r="4"/></g></svg>'

export function shotReport(r){
  const b=r.ball
  if(!b||r.putt)return null
  const d={x:Math.sin(r.aim),z:-Math.cos(r.aim)}
  const p=b.landing??b.position
  const side=(p.x-r.origin.x)*-d.z+(p.z-r.origin.z)*d.x
  return {
    speed:b.launchSpeed/MPH,angle:b.launchAngle*180/Math.PI,spin:b.launchSpin*30/Math.PI,
    apex:(b.apex-r.origin.y)/FOOT,carry:b.landing?b.carry/YARD:null,descent:b.landing?b.descent*180/Math.PI:null,offline:b.landing?side/YARD:null
  }
}

const notes={wood:'Off the timber',stick:'Off the flagstick',leaves:'Through the leaves'}

export class LiveHud {
  constructor(settings,{change,restart,measure}){
    const root=document.querySelector('#broadcast')
    const add=(tag,id,html)=>{
      const el=document.createElement(tag)
      el.id=id
      el.innerHTML=html
      el.hidden=true
      root.append(el)
      return el
    }
    this.wind=add('section','wind',arrow+'<p><b></b><small>MPH</small></p><p class="rise"><b></b><small></small></p>')
    this.stance=add('section','stance',foot+'<p><b></b><span></span></p>')
    this.report=add('section','report','<h3>Shot data</h3><dl>'+['Ball speed','Launch','Spin','Apex','Carry','Landing','Offline'].map(n=>'<dt>'+n+'</dt><dd></dd>').join('')+'</dl>')
    this.note=add('div','note','')
    this.lie=document.createElement('canvas')
    document.querySelector('#bag .ball').append(this.lie)
    this.at=new Vector3()
    this.breeze=new Vector3()
    const form=document.createElement('form')
    form.id='settings'
    form.innerHTML=Object.entries(choices).map(([key,{label,options}])=>
      '<fieldset><legend>'+label+'</legend>'+Object.entries(options).map(([value,o])=>
        '<label><input type="radio" name="'+key+'" value="'+value+'"'+(settings[key]===value?' checked':'')+'><span>'+o.label+'</span></label>').join('')+'</fieldset>').join('')+
      '<button type="button" id="measure">Test the speed of this computer</button><button type="button" id="restart">Start a new round</button>'
    form.addEventListener('change',e=>change(e.target.name,e.target.value))
    form.querySelector('#restart').addEventListener('click',restart)
    form.querySelector('#measure').addEventListener('click',measure)
    form.addEventListener('submit',e=>e.preventDefault())
    const panel=document.querySelector('#instructions')
    panel.classList.add('live')
    panel.querySelector('dl').after(form)
  }

  announce(event,time){
    if(!notes[event.type]||event.type==='leaves'&&this.said==='wood'&&time-this.since<1.5)return
    this.said=event.type
    this.since=time
    this.note.textContent=notes[event.type]
  }

  hide(){
    for(const el of [this.wind,this.stance,this.report,this.note])el.hidden=true
  }

  update(r,camera){
    if(!r.day||r.state==='complete'){this.hide();return}
    const aiming=r.address||r.state==='swing'
    if(aiming){
      const seed=1+Math.abs(Math.round(r.origin.x*97+r.origin.z*389)),key=[r.hole,r.strokes,r.lie,seed,r.lay?.deep].join()
      if(this.drawn!==key){
        this.drawn=key
        drawLie(this.lie,{lie:r.lie,deep:r.lay?.deep??0,teed:r.teed&&!r.putt,seed})
      }
    }
    this.wind.hidden=r.state==='result'&&!!r.scores[r.hole-1]
    if(!this.wind.hidden){
      this.at.copy(r.current)
      this.at.y+=9
      const wind=r.day.at(this.at,r.time,this.breeze)
      const e=camera.matrixWorld.elements
      const ahead=-wind.x*e[8]-wind.z*e[10],right=wind.x*e[0]+wind.z*e[2]
      const speed=Math.hypot(wind.x,wind.z)
      const [dial,mph,rise]=this.wind.children
      dial.lastElementChild.style.transform='rotate('+Math.atan2(right,ahead).toFixed(3)+'rad) scale('+(.62+.38*clamp(speed/7)).toFixed(3)+')'
      set(mph.firstElementChild,Math.round(speed/MPH))
      const dy=r.course.pin.y-r.origin.y
      rise.hidden=!aiming
      if(aiming){
        set(rise.firstElementChild,(dy>=0?'▲ ':'▼ ')+(r.putt?Math.abs(dy/.0254).toFixed(0):Math.abs(dy/FOOT).toFixed(0)))
        set(rise.lastElementChild,(r.putt?'IN':'FT')+(r.putt||r.distance<20?'':' · PLAYS '+Math.round(playsLike(r.origin,r.course.pin,r.day.at(this.at,undefined,this.breeze))/YARD)))
      }
    }
    this.stance.hidden=!aiming||r.putt
    if(!this.stance.hidden){
      const slope=r.slope??{up:0,above:0},{percent,word,spread}=r.read
      const margin=Math.round(100*spread*1.4)
      const [icon,text]=this.stance.children
      icon.firstElementChild.style.transform='rotate('+(-slope.above).toFixed(3)+'rad)'
      set(text.firstElementChild,(margin>1?Math.max(5,percent-margin)+'–'+Math.min(100,percent+margin):percent)+'% · '+word)
      const parts=[]
      if(degrees(slope.up))parts.push(degrees(slope.up)+'° '+(slope.up>0?'uphill':'downhill'))
      if(degrees(slope.above))parts.push('ball '+degrees(slope.above)+'° '+(slope.above>0?'above':'below')+' feet')
      set(text.lastElementChild,parts.join(', ')||'Level stance')
    }
    const data=r.state==='flight'||r.state==='result'?shotReport(r):null
    this.report.hidden=!data||r.ball.time<.45
    if(!this.report.hidden){
      const v=this.report.querySelectorAll('dd')
      const off=data.offline
      ;[Math.round(data.speed)+' mph',data.angle.toFixed(1)+'°',Math.round(data.spin/10)*10+' rpm',Math.round(data.apex)+' ft',
        data.carry===null?'–':Math.round(data.carry)+' yds',
        data.descent===null?'–':Math.round(data.descent)+'°',
        off===null?'–':Math.abs(off)<.5?'On line':Math.abs(off).toFixed(0)+' yds '+(off>0?'R':'L')].forEach((text,i)=>set(v[i],text))
    }
    const age=r.time-(this.since??-9)
    this.note.hidden=!(age>=0&&age<2.4)||aiming
    this.note.style.opacity=clamp((2.4-age)*2.5)
  }
}

function set(el,text){
  text=String(text)
  if(el.textContent!==text)el.textContent=text
}
