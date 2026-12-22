import { updateMeter } from './meter.js'
import { chipLabels } from '../render/first-short-game.js'
import {postOverlay} from './postround.js'
import { scorePanel } from './scorepanel.js'
import { highlightOverlay } from './highlight.js'
import { scorecard } from '../game/course.js'
import { formatScore } from '../game/round.js'
import { FOOT,YARD,clamp,smooth } from '../game/physics.js'
import { isFirstReaction, firstReactionBrightness } from '../render/first-reactions.js'
import { openingSurvey, approachSurvey, toScreen } from '../render/director.js'
import { CUT } from '../render/moments.js'

const flag='<svg viewBox="0 0 16 22"><path d="M4 20V2m0 2h10L9 7l5 3H4" fill="white" stroke="white" stroke-width="1.4"/></svg>'
const club='<svg viewBox="0 0 22 22"><path d="M18 2L10 17Q9 19 7 19H3Q1 19 1 16V14H9L17 2Z" fill="white"/></svg>'

export class HUD {
  constructor(){
    const el=document.querySelector('#broadcast')
    el.innerHTML=`
    <section id="leader" hidden>
      <div><b>Stroke Play</b><small>at Pebble Beach Golf Links</small>
      <p><span></span><span>TOTAL</span></p></div>
      <footer>1 <i></i> ✓ &nbsp;Throneful<strong></strong></footer>
    </section>
    <section id="quest" hidden><b>Weekly Quest: Par Saves</b><small>New Season</small>
      <div>Record 20 par saves <strong>10/20 ◯</strong></div></section>
    <section id="bonus" hidden><span>Score Par or better on Hole 2 without<br>hitting any hazards.</span><b>20 XP</b></section>
    <section id="player">
      <div class="badge"><svg viewBox="0 0 36 36"><path d="M4 29L16 19L11 12L22 4L32 8L22 9L17 14L25 23L23 32L18 24L11 30Z"/><circle cx="12" cy="7" r="4"/></svg>OFFICIAL</div>
      <div class="name">Throneful</div><div id="score"></div>
      <div id="strokes"></div><div id="for"></div>
    </section>
    <button id="pin" aria-label="Toggle landing view"><b>${flag}</b><span></span></button>
    <div id="target"></div>
    <button id="meter" aria-label="Swing">
      <div class="arc"></div><div class="dial"><span></span></div>
      <svg class="trace" viewBox="0 0 100 100" aria-hidden="true">
        <path fill="#ffb28c"/><line stroke="#ff6550" stroke-width="2.6" stroke-linecap="round"/><circle fill="white" r="2.6"/>
      </svg>
    </button>
    <section id="feedback"><div>CONTACT<strong></strong></div><div>TRANSITION<strong></strong></div><div>SWING PATH<strong></strong></div></section>
    <section id="bag">
      <div class="ball"></div>
      <div class="range"><div id="lie"></div><span id="yards"></span></div>
      <button id="club"></button>
      <button id="style"></button>
    </section>
    <div id="distance">Distance<span></span></div>
    <button id="help"><b>☰</b> HELP</button>
    <canvas id="scorePanel" width="864" height="174" hidden></canvas>
    <div id="result"></div>
    <canvas id="wipe" width="1280" height="720" hidden></canvas>
    <section id="transport" hidden>
      <button id="saveClip"><b>X</b> SAVE REPLAY</button>
      <button id="angle"><b>C</b> CUSTOM REPLAY</button>
      <button id="skip"><b>A</b> EXIT REPLAY</button>
      <button id="speed"><b>Y</b> <span>❯❯</span></button>
    </section>
    <canvas id="post" width="1280" height="720" hidden></canvas>
    <button id="beginRound" aria-label="Begin round" hidden></button>
    <button id="viewScorecard" aria-label="Scorecard" hidden></button>
    <button id="continue" aria-label="Continue" hidden></button>
    <section id="roundEnd"></section>
    <section id="instructions" hidden>
      <div>
        <h2>Pebble Beach Golf Links</h2>
        <p>Stroke play · 18 holes</p>
        <dl>
          <dt>Tap the course or press Space</dt><dd>Play the selected shot</dd>
          <dt>Pull down on the meter, push up</dt><dd>Swing by hand: length, tempo and path</dd>
          <dt>Hold Space or the meter</dt><dd>Release at the desired power</dd>
          <dt>Drag or use arrow keys</dt><dd>Aim and set power</dd>
          <dt>Shift + arrows</dt><dd>Fine adjustment</dd>
          <dt>Q / E or mouse wheel</dt><dd>Change club</dd>
          <dt>C</dt><dd>Change shot type</dd>
          <dt>J / L and I / K</dt><dd>Curve and loft</dd>
          <dt>V or tap the pin label</dt><dd>Inspect the landing area</dd>
          <dt>Space during flight</dt><dd>Speed up</dd>
          <dt>P</dt><dd>Photo mode: drag, wheel, WASD, Enter to save</dd>
          <dt>M</dt><dd>Toggle sound</dd>
        </dl>
        <button id="sound">Sound on</button>
        <button id="resume">Return to play</button>
      </div>
    </section>`
    this.ui=Object.fromEntries([...el.querySelectorAll('[id]')].map(x=>[x.id,x]))
  }

  update(r,camera,cue){
    const u=this.ui,aim=r.address||r.state==='swing',ball=r.ball
    const frame=r.replay?.frame,shot=r.replay?.shot,report=shot?.meter
    const chip=r.type==='Chip'
    const filmedTee=r.replay?.index===0,filmedChip=r.replay?.index===2?chipLabels(frame):null
    const adjustment=shot?.adjust
    const prior=adjustment?1-smooth(adjustment[0],adjustment[1],frame):0
    const addressPower=prior?shot.addressPower+(adjustment[3]-shot.addressPower)*prior:shot?.addressPower
    const filmedPower=filmedTee ? 1-.03*smooth(416,450,frame) : filmedChip ? filmedChip.power : (addressPower??100*r.power)/100
    const yards=r.putt?FOOT:YARD, unit=r.putt?'FT':'YDS'
    const range=d=>Math.round(d/yards)+' <small>'+unit+'</small>'
    const hole=r.hole,stroke=r.strokes+(aim?1:0),scored=r.scores[hole-1]
    u.player.hidden=!aim
    u.score.innerHTML='<small>–</small>'+formatScore(r.score)
    const next=r.course.par-stroke
    u.for.textContent=stroke>1&&next>=-1&&(r.putt||r.distance<27)?'FOR '+['BOGEY','PAR','BIRDIE','EAGLE','ALBATROSS'][next+1]:''
    u.for.classList.toggle('bogey',next===-1)
    u.for.classList.toggle('long',next===3)
    u.strokes.innerHTML='<b>'+hole+'</b>'+Array.from({length:Math.max(stroke,r.course.par)},(_,i)=>'<i class="'+(stroke===i+1?'now':'')+'">'+(i+1)+'</i>').join('')
    // The aiming labels linger for one frame on the cut back to the fairway.
    const approach=r.replay?.index===1&&frame<1274?approachSurvey(frame):filmedChip
    const marker=toScreen(r.course.pin,camera),target=toScreen(r.targetPoint,camera)
    if(filmedTee&&r.scout&&frame>=450){
      marker.x=83
      marker.y=17.25
    }
    u.pin.hidden=!aim
    const uphillWood=hole===14&&r.club.index===1&&r.replay&&!r.scout
    const fifteenthReplay=hole===15&&r.replay&&!r.scout
    const offset=fifteenthReplay?(chip?1.9:r.strokes?-1.1:-1.2):uphillWood?(r.strokes?4.6:-7.1):filmedTee&&r.scout?-.87:r.replay?.index===34&&!r.scout?8:r.replay?.index===29&&!r.scout?12.6:r.replay?.index===1&&!r.scout ? 1.8+2.9*smooth(1050,1130,frame) : 0
    u.pin.style.left=approach?approach.pinColumn/6.4+'%':clamp((hole===14||hole===15||hole===18&&r.tapIn)&&r.putt&&r.replay?50:marker.x+offset,10,86)+'%'
    const surveying=filmedTee&&r.scout
    const top=fifteenthReplay?(r.putt?17:chip?34:r.strokes?26.2:39):uphillWood?(r.strokes?32.4:39):r.replay?.index===33?17:surveying?marker.y-8.7-3.84*smooth(393,414,frame)+2.67*smooth(417,441,frame):r.scout ? marker.y-7 : hole===18?(r.putt?(r.tapIn?16.4:r.strokes===2?22.8+2.1*smooth(40155,40210,frame):19.1):r.strokes?28:31):hole===17?29.8:hole===16?(r.putt?17:chip?29:r.strokes?27:46): hole===15?(r.putt?18:chip?25:r.strokes?29:39):hole===14?(r.putt?18:r.type==='Pitch'?21:34): hole===13?(r.putt?19:r.strokes?26:39):hole===12?35:hole===9&&r.club.index===9?28:r.putt?20:chip?22+8*smooth(.89,.98,filmedPower):
      r.replay?.index===1?22+4*smooth(1050,1130,frame):marker.y-(r.strokes?19:6)
    u.pin.style.top=approach?approach.pinRow/3.6+'%':clamp(top,surveying?3:11,surveying?55:hole===16?46:39)+'%'
    u.pin.lastElementChild.innerHTML=r.tapIn?Math.round(r.target*12)+' <small>IN</small>':range(r.distance)
    // Anchor the live marker to the same first contact used by the
    // trajectory. On a putt it shows pace along the selected line.
    const followTarget=!r.replay&&target.inFront
    u.target.hidden=!aim
    u.target.style.left=filmedChip?filmedChip.targetColumn/6.4+'%':clamp(followTarget||r.scout&&!surveying&&!approach?target.x:50,6,89)+'%'
    const seven=hole===7&&r.replay
    const nine=hole===9&&r.replay
    const placement=hole===18&&r.replay?(r.putt?(r.tapIn?78:65):47):hole===17&&r.replay?48.9:hole===16&&r.replay?(r.putt?71:chip?69:r.strokes?48:53):hole===15&&r.replay?(r.putt?75:chip?64+6*prior:r.strokes?47.8:51.3):hole===14&&r.replay?(r.putt?r.target>5?59:77:r.type==='Pitch'?42:r.strokes?42:46.6):hole===13&&r.replay?(r.putt?r.target>5?66:80:r.strokes?45:49):hole===12&&r.replay?(r.strokes===2?58:53):hole===11&&r.replay?(r.putt?r.tapIn?78:68:r.strokes?42:40):hole===10&&r.replay?(r.putt?78:49):nine?(r.putt?(r.target<3?75:r.target>13?61-6*prior:71):r.strokes?47:49):r.tapIn?78:r.replay?.index===26&&!r.scout?51:seven?(r.putt?(r.target>8?59:78):68):r.putt?69:r.distance<30?58:44
    u.target.style.top=(followTarget?clamp(target.y-3.3,11,83):approach?approach.targetRow/3.6:surveying?openingSurvey(frame)[6]/3.6:r.scout?60:placement)+'%'
    const planned=!r.replay ? r.plannedDistance : filmedTee ? (244-6*smooth(416,450,frame))*YARD : filmedChip ? filmedChip.yards*YARD :
      shot?.target?(prior?shot.target+(adjustment[2]-shot.target)*prior:shot.target)*yards:r.replay?.index===1?(frame<1154?102:101)*YARD:
      !r.strokes&&r.hole===1&&r.club.index===1?245.36*r.power*YARD:r.range*r.power*(r.type==="Full"&&r.strokes?.91:1)
    const inches=!r.replay&&r.putt&&planned<FOOT
    u.target.innerHTML='▼ '+(inches?Math.round(planned*12/FOOT)+' <small>IN</small>':range(planned))
    u.bag.hidden=!aim
    u.lie.textContent=r.lie==='Rough'?'Heavy Rough':r.lie==='Fringe'?'Green Fringe':r.lie
    u.yards.innerHTML=range(shot?.range?shot.range*yards:r.type==='Pitch'?55*YARD:r.range)
    u.club.innerHTML=club+(r.club.name==='PW'?'Pitching Wedge':r.club.name)+' <i>⊕</i>'
    u.style.innerHTML='♟  '+(r.tapIn?'Tap In':r.type==='Full'?(r.strokes?'Approach':'Tee Shot'):r.type)
    u.distance.hidden=!ball||!!scored
    if(ball)u.distance.lastElementChild.innerHTML=r.type==='Splash'&&ball.distance<FOOT?
      Math.round(ball.distance*12/FOOT)+' <small>IN</small>':range(ball.distance)
    u.meter.hidden=r.state==='result'||r.state==='complete'||(ball&&ball.time>(r.replay?.index===37?8.14:5.7))
    const meterOut=r.replay?.index===25?16458:r.replay?.index===30?19285:r.replay?.index===34?21588:r.replay?.index===35?22338:r.replay?.index===44?27341:0
    if(meterOut&&ball)u.meter.hidden=frame>=meterOut
    if(hole===18&&r.replay&&ball)u.meter.hidden=frame>=[39274,39928,40454,40820,40913][r.strokes-1]
    if(hole===17&&r.replay&&ball)u.meter.hidden=frame>=37640
    if(hole===16&&r.replay&&ball&&!r.putt)u.meter.hidden=ball.time>(chip?6.88:r.strokes===1?7.3:6.51)
    if(hole===15&&r.replay&&ball&&!r.putt)u.meter.hidden=ball.time>(chip?6.83:r.type==='Pitch'?7.17:7.25)
    if(hole===14&&r.replay&&ball&&!r.putt)u.meter.hidden=ball.time>(r.type==='Pitch'?2.99:r.predicted.firstBounce+(r.lie==='Tee Box'?.21:.51))
    if(nine&&r.putt&&ball)u.meter.hidden=frame>=19984&&frame<20162||frame>=20635
    if(r.replay?.index===42)u.meter.hidden=false
    if(r.replay?.index===43&&frame>26071)u.meter.hidden=true
    if(r.replay?.index===41&&frame>=25591)u.meter.hidden=true
    const meterPower=report?.power??r.power*100
    if(!u.meter.hidden)updateMeter(u.meter,r,report,filmedPower)
    u.feedback.hidden=!ball||ball.time<.36||u.meter.hidden
    u.feedback.style.opacity=meterOut&&ball?1-smooth(meterOut-11,meterOut,frame):1
    if(!u.feedback.hidden){
      const fields=u.feedback.querySelectorAll('strong')
      const face=report?.face??r.face,path=report?.path??r.path
      const action=report?.transition??r.transition??(r.power>1.02?'FAST':'PERFECT')
      fields[0].textContent=Math.abs(face)<.01?'PERFECT':Math.abs(face).toFixed(2)+'° | '+(face>0?'OPEN':'CLOSED')
      fields[1].textContent=Math.round(meterPower)+'% | '+action
      fields[2].textContent=Math.abs(path)<.03?'PERFECT':Math.abs(path).toFixed(2)+'° | '+(path>0?'PUSH':'PULL')
      for(let i=0;i<3;i++){
        const field=fields[i]
        field.parentElement.style.visibility=ball.time<.85-.245*i?'hidden':'visible'
        field.classList.toggle('perfect',field.textContent.endsWith('PERFECT'))
      }
    }
    u.result.hidden=r.state!=='result'||(!scored&&ball?.phase!=='penalty')
    // Below the face while the lens is on the player.
    u.result.classList.toggle('low',!r.replay&&!!r.moment&&r.elapsed>=CUT)
    if(!u.result.hidden)u.result.textContent=scored?r.resultName:r.dropped?'Penalty · Drop where it crossed':'Penalty · Stroke and distance'
    const walk=frame>=8312&&frame<8634||frame>=15739&&frame<16053||frame>=36959&&frame<37222
    if(frame<292||walk){
      u.meter.hidden=u.pin.hidden=u.target.hidden=u.bag.hidden=true
    }
    if(report){
      u.leader.hidden=!cue?.panel
      if(!u.leader.hidden){
        u.leader.querySelector('span').textContent='THRU '+cue.through
        u.leader.querySelector('strong').textContent=formatScore(r.score)
        u.leader.style.opacity=cue.panel
        u.leader.style.transform='translateX('+((cue.panel-1)*116)+'%)'
      }
      const saved=frame>=2543&&frame<2600
      u.quest.hidden=!(cue?.quest||saved)
      u.quest.style.transform=saved?'translateX('+(100-100*smooth(2541,2553,frame))+'%)':''
      u.quest.querySelector('b').style.opacity=saved?smooth(2555,2563,frame):1
      u.quest.querySelector('div').style.opacity=saved?smooth(2563,2571,frame):1
      if(!u.quest.hidden){
        u.quest.style.opacity=saved?1:cue.quest
        const daily=cue?.through===6||cue?.through===10
        u.quest.querySelector('b').textContent=daily?'Daily Quest: Birdies':'Weekly Quest: Par Saves'
        u.quest.querySelector('small').textContent=daily?'':'New Season'
        u.quest.querySelector('div').innerHTML=daily?'Record 5 birdie(s) or better <strong>'+(cue.through===10?4:3)+'/5 ◯</strong>':'Record 20 par saves <strong>10/20 ◯</strong>'
      }
      if(frame>=38541&&frame<39075){
        const weekly=frame>=38720
        u.quest.hidden=false
        u.quest.style.opacity=weekly?smooth(38720,38738,frame)*(1-smooth(39042,39061,frame)):1-smooth(38701,38719,frame)
        u.quest.querySelector('b').textContent=weekly?'Weekly Quest: Daily Quests':'Daily Quest: Birdies'
        u.quest.querySelector('small').textContent=''
        u.quest.querySelector('div').innerHTML=weekly?'Complete 12 Daily Quest(s) <strong>6/12 ◯</strong>':'<span style="color:#32d394">Record 5 birdie(s) or better</span> <strong style="color:#32d394">5/5 ◉</strong>'
      }
      const fringe=frame>=36189&&frame<36411
      if(fringe){
        u.quest.hidden=false
        u.quest.style.opacity=smooth(36189,36210,frame)*(1-smooth(36394,36411,frame))
        u.quest.querySelector('b').textContent='Daily Quest: Shots Off the Green'
        u.quest.querySelector('small').textContent=''
        u.quest.querySelector('div').innerHTML='<strong>8/15 ◯</strong>Record 15 shot(s) onto the<br>green. Land within 10 ft of<br>the pin'
      }
      const under=frame>=29260&&frame<29374
      const regulation=frame>=21175&&frame<21278||frame>=21934&&frame<22056
      const challenge=frame>=14308 && frame<14431
      u.bonus.hidden=!under&&!regulation&&!challenge&&(frame<2959||frame>=3070)
      if(!u.bonus.hidden){
        u.bonus.classList.toggle('awarded',regulation&&frame>=21954)
        u.bonus.querySelector('span').innerHTML=under?'Reach the green on Hole 14 under<br>regulation.':regulation?'Hit the Fairway in Regulation on Hole 10.':challenge?'Score Par or better on Hole 7 with 1 putt or<br>fewer.':'Score Par or better on Hole 2 without<br>hitting any hazards.'
        u.bonus.querySelector('b').textContent=regulation?'10 XP':challenge?'45 XP':'20 XP'
      }
      if(frame>=39075&&frame<39194){
        u.bonus.hidden=false
        u.bonus.querySelector('span').textContent='Score an Eagle or better on Hole 18.'
        u.bonus.querySelector('b').textContent='65 XP'
      }
      u.help.hidden=frame<292||walk||!!cue?.name
      const identity=walk&&frame<8634?smooth(8353,8385,frame):cue?.player??1
      u.player.hidden||=!!cue?.name
      u.player.classList.toggle('intro',frame<20)
      u.player.style.clipPath=identity<1?'inset(0 '+(100-identity*100)+'% 0 0)':''
      for(const field of [u.meter,u.pin,u.bag,u.target]){
        field.hidden||=!!cue?.name
        field.style.opacity=r.hole===17?smooth(37222,37235,frame):r.replay.index===13?smooth(8634,8648,frame):cue?.aim??smooth(292,305,frame)
      }
      if(meterOut&&ball)u.meter.style.opacity=u.feedback.style.opacity
      if(r.tapIn&&ball)u.feedback.hidden=u.distance.hidden=u.result.hidden=true
      if(cue?.name)u.result.hidden=u.feedback.hidden=u.distance.hidden=true
      if(frame>=24143&&frame<24422||frame>=31018&&frame<31296)u.help.hidden=u.meter.hidden=u.bag.hidden=u.pin.hidden=u.target.hidden=true
      const exchange=frame>=17209&&frame<17365
      if(exchange)u.player.hidden=u.feedback.hidden=u.help.hidden=u.meter.hidden=u.distance.hidden=true
      const salute=frame>=28625&&frame<28899
      const finish=frame>=36372&&frame<36605
      const turn=frame>=20635&&frame<20832||salute||finish
      u.scorePanel.hidden=!turn
      if(turn){
        scorePanel(u.scorePanel,r)
        u.scorePanel.style.opacity=finish?smooth(36376,36395,frame)*(1-smooth(36571,36586,frame)):salute?smooth(28642,28652,frame)*(1-smooth(28848,28864,frame)):smooth(20648,20658,frame)*(1-smooth(20801,20817,frame))
        u.feedback.hidden=u.distance.hidden=u.meter.hidden=u.help.hidden=true
      }
      if(r.hole===9&&r.scores[8])u.result.hidden=true
      const pump=frame>=28048&&frame<28199
      const opening=isFirstReaction(frame)
      if(opening)u.feedback.hidden=u.help.hidden=u.distance.hidden=u.meter.hidden=u.result.hidden=true
      const look=frame>=33444&&frame<33656
      const reaction=look||frame>=22374&&frame<22521||pump
      if(reaction)u.feedback.hidden=u.help.hidden=u.distance.hidden=u.meter.hidden=true
      if(r.hole===17&&frame>=37694)u.help.hidden=u.distance.hidden=true
      if([10,12,13,14,15,16,17].includes(r.hole)&&r.scores[r.hole-1])u.result.hidden=true
      const fade=firstReactionBrightness(frame)??(finish?1:look?Math.sqrt(clamp((33654-frame)/24)):frame>=33656&&frame<33682?Math.sqrt(clamp((frame-33655)/24)):
        salute?Math.sqrt(clamp((28899-frame)/22)):pump?Math.sqrt(clamp((28188-frame)/24)):
        frame>=28199&&frame<28224?Math.sqrt(clamp((frame-28198)/22)):reaction?Math.sqrt(clamp((22510-frame)/24)):frame>=22521&&frame<22545?
        Math.sqrt(clamp((frame-22520)/22)):turn?Math.sqrt(clamp((20824-frame)/23)):exchange?Math.sqrt(clamp((17356-frame)/24)):frame>=17365&&frame<17390?
        Math.sqrt(clamp((frame-17365)/24)):cue?.brightness??smooth(8,21,frame))
      document.getElementById('game').style.filter=fade<1?'brightness('+fade+')':''
    }
    const summary=frame>=41542&&frame<41775&&!cue?.reward
    u.viewScorecard.hidden=!summary
    if(!summary)this.showScores=false
    if(this.showScores){
      scorePanel(u.scorePanel,r)
      u.scorePanel.hidden=false
      u.scorePanel.style.opacity=1
    }
    u.beginRound.hidden=!(frame>=41864)
    u.continue.hidden=!(summary||cue?.progress||frame>=41670&&frame<41735)
    u.continue.classList.toggle('next',summary)
    postOverlay(u.post,cue,frame,this.art,r.score)
    highlightOverlay(u,r.replay?.highlight,r.replay)
    u.roundEnd.hidden=r.state!=='complete'
    if(!u.roundEnd.hidden&&!u.roundEnd.childElementCount) {
      u.roundEnd.innerHTML='<div><h2>Round results</h2><p>Pebble Beach Golf Links'+(r.best?r.best.record?' · Your best round here':' · Best '+formatScore(r.best.best):'')+'</p><strong>'+formatScore(r.score)+'</strong>'+
        [0,9].map(s=>'<table>'+['Hole','Par','Throneful'].map((label,k)=>'<tr><th>'+label+'</th>'+scorecard.slice(s,s+9).map(h=>'<td>'+[h.number,h.par,r.scores[h.number-1]??'–'][k]+'</td>').join('')+'</tr>').join('')+'</table>').join('')+'<p>Tap to play again</p></div>'
    }else if(u.roundEnd.hidden&&u.roundEnd.childElementCount)u.roundEnd.replaceChildren()
  }
}
