import { Vector3 } from 'three'
import { Course, scorecard } from './course.js'
import { cutHole } from './pins.js'
import { Day, playsLike, readLie, relief, stance, strike } from './conditions.js'
import { BallFlight, CHECK_LOFT, clubs, launch, simulate, clamp, smooth, FOOT, YARD, DT, RADIUS } from './physics.js'

export const formatScore = n=>n>0?'+'+n:n<0?String(n):'E'
export const scoreName = n=>['Albatross','Eagle','Birdie','Par','Bogey','Double Bogey','Triple Bogey'][n+3]??formatScore(n)
// The ball is still teed at frame 498 and already in flight at 499.
export const CONTACT=498.125
// Each driver tee was played with a distinct setup in the film, from
// low runners to climbing drives. Use its measured loft as the starting
// point for both modes. Manual adjustments stay relative to that setup.
export const driverTeeLoft=Object.freeze({
  2:-5.8,4:-7.759,6:.76730524,9:2.52005863959,10:-3.1203549502849,
  11:-4.9009740511827,13:-.889999452920961,15:1.34,18:.368
})
export const teeAim=Object.freeze({
  1:.01158725622,2:-.0751287004669,3:-.0929436538412,4:.04831787141,
  10:-.15725059531607,11:-.015446296631111,13:.0453468455144648,14:-.11710554086,
  15:-.0258762435085,16:.016203875587316,18:-.04721752357933
})
export const thirdTeeLoft=7.29245
export const runningWoodLoft=-.334663956961245
export const cornerWoodLoft=1.73061867494501
export const fairwayWoodOffset=.032111274635
export const fairwayWoodLoft=3.59804648414882
export const raisedWoodLoft=1.43645386
export const uphillFiveLoft=1.44960907
export const lowWedgeLoft=-10.055258626442
export const lowNineLoft=-7.3650376122
const lieFactor={'Tee Box':1,Fairway:1,'Light Rough':.93,Rough:.78,Fringe:.97,Green:1,Bunker:.72,Path:1}
// The club leaves the ball 25 frames before it returns, and is at the top
// of the swing 18 of them later.
const WINDUP=(CONTACT-473)/30,DRAW=.6
const horizontal=(p,q)=>Math.hypot(q.x-p.x,q.z-p.z)
const bearing=(p,q)=>Math.atan2(q.x-p.x,p.z-q.z)
const forecastInputs=['course','club','type','lie','aim','power','face','path','shape','loft','profileLoft']

// The putter is scaled to free rollout on a level green. Start there,
// then use the measured response of the last two trials to account for
// grade and lie. Preserve the resolution of 13 bisections (about 5 mm
// on level ground). Fall back to bisection on shelves or a flat response.
function puttPower(goal,range,rollout){
  if(goal>=range&&rollout(1)<=goal)return 1
  const minimum=.001,steps=8192,increment=(1-minimum)/steps
  let lo=0,hi=steps,estimate=goal/range
  let lastPower=0,lastTravel=0,below=0,above=Infinity
  for(let trial=0;hi-lo>1;trial++){
    const guess=(estimate-minimum)/increment
    const next=trial<4 && guess>lo && guess<hi ? guess : (lo+hi)/2
    const index=clamp(Math.round(next),lo+1,hi-1)
    const power=minimum+index*increment
    const travel=rollout(power)
    if(travel<goal){lo=index;below=travel}
    else{hi=index;above=travel}
    estimate=travel===lastTravel ? 0 : power+(goal-travel)*(power-lastPower)/(travel-lastTravel)
    lastPower=power
    lastTravel=travel
  }
  // At the crest of a shelf a single increment can roll off the green.
  // Retain the closer putt when the longer one runs well past the cup.
  const shorter=Number.isFinite(above)&&above-goal>.02&&goal-below<above-goal
  return minimum+(shorter?lo:hi)*increment
}

// The club's rated distance doesn't include this lie, loft or wind.
// Bracket the actual finish, then interpolate between trials. Sand lips
// and changes of surface can leave a gap in reachable distances. Keep
// the closest safe trial in case a small increase sends it past the pin.
function approachPower(goal,rollout){
  const error=ball=>Math.abs(ball.distance-goal)+(ball.phase==='penalty'?goal:0)
  const full=rollout(1)
  // Remember whether the full shot is lost, whatever a softer one does.
  const wet=full.phase==='penalty'
  let best={power:1,error:error(full),short:full.distance<goal,wet}
  if(full.distance<=goal&&!wet)return best
  let lo=.001,hi=1,travel=full.distance,power=1
  let estimate=goal/travel
  for(let i=0;i<10&&hi-lo>.0005&&best.error>.025;i++){
    const next=i<4&&estimate>lo+.0003&&estimate<hi-.0003?estimate:(lo+hi)/2
    const ball=rollout(next)
    const miss=error(ball)
    if(miss<best.error)best={power:next,error:miss,short:false,wet}
    if(ball.distance<goal&&ball.phase!=='penalty')lo=next
    else hi=next
    estimate=ball.distance===travel?0:next+(goal-ball.distance)*(next-power)/(ball.distance-travel)
    power=next
    travel=ball.distance
  }
  return best
}

export class Round {
  // A live round adds weather, lies and obstacles. Left out, every shot
  // flies the same way each time.
  constructor(hole=1,conditions=null) {
    this.conditions=conditions
    this.scores=[]
    this.time=0
    this.events=[]
    this.history=[]
    this.fast=false
    this.load(hole)
  }

  load(hole) {
    this.course=new Course(hole)
    this.day=this.conditions?new Day(this.course,this.conditions):null
    this.course.wild=!!this.day
    if(this.day)this.course.pin=cutHole(this.course,this.day.seed)
    this.strokes=0
    this.origin=this.course.tee.clone()
    this.prepare()
    this.events.push({type:'hole',number:hole})
  }

  get hole(){return this.course.number}
  get score(){return this.scores.reduce((n,v,i)=>n+(v?v-scorecard[i].par:0),0)}
  get distance(){return horizontal(this.origin,this.course.pin)}
  get teed(){return this.lie==='Tee Box'&&this.origin.equals(this.course.tee)}
  get putt(){return this.type==='Putt'}
  get tapIn(){return this.putt&&this.distance<FOOT}
  get target(){return this.putt?this.distance/FOOT:this.distance/YARD}
  get aimPoint(){
    const d=this.putt?this.plannedDistance:this.range*this.power
    const p=this.origin.clone().add(new Vector3(Math.sin(this.aim),0,-Math.cos(this.aim)).multiplyScalar(d))
    if(this.putt)p.y=this.course.height(p.x,p.z)+RADIUS
    return p
  }
  get releaseFactor(){return this.state==='charge'&&(this.stick||this.elapsed>=.2) ? clamp(this.charge,.06,1.075) : 1}
  get releasePower(){return clamp(this.power*this.releaseFactor,.001,1.075)}
  get range(){
    if(this.type==='Chip')return 13*YARD
    if(this.type==='Pitch')return 54*YARD
    if(this.type==='Splash')return 28*YARD
    return this.club.yards*YARD
  }
  get swingTime(){
    if(this.state==='swing')return this.elapsed-this.windup
    if(this.state==='flight'||this.state==='result')return this.ball.time
    // In live play the club follows the hand on the meter to the top.
    if(this.day&&this.state==='charge')return DRAW*clamp(this.charge)-WINDUP
    return -1
  }
  // Real players take a quarter of a second from the top to the ball,
  // whatever the length of the swing. A putter falls a little slower.
  get downswing(){return this.type==='Putt'?.3:this.type==='Full'?WINDUP-DRAW:.26}
  // How far the club has been drawn back. The hold key eases it away.
  get drawShare(){
    const c=clamp(this.charge)
    return this.stick?c:c*c*(3-2*c)
  }
  get resultName(){return this.strokes===1?'Hole in One':scoreName(this.strokes-this.course.par)}
  get address(){return this.state==='aim'||this.state==='charge'}
  get current(){return this.ball?.position??this.origin}

  setState(state){
    this.state=state
    this.elapsed=0
  }

  // Change the weather, and look at the shot again.
  setConditions(conditions){
    const grove=this.day?.grove
    this.conditions=conditions
    this.day=conditions?new Day(this.course,{...conditions,grove}):null
    this.course.wild=!!this.day
    if(this.state!=='aim')return
    this.read=this.day?readLie(this.lay,this.lie,lieFactor[this.lie]??1):null
    this.suggest()
  }

  save(){
    if(!this.day||this.state==='complete')return null
    // Once a ball is in the air the stroke counts. Come back to its result.
    const {hole,strokes,scores,history,conditions,lay}=this
    const p=this.origin
    return {hole,strokes,scores:[...scores],history,conditions,lay,origin:[p.x,p.y,p.z]}
  }

  restore({hole,strokes,scores,history,conditions,lay,origin}){
    this.conditions=conditions
    this.scores=[...scores]
    this.history=[...history]
    this.load(hole)
    if(!strokes)return
    this.strokes=strokes
    this.origin.fromArray(origin)
    this.prepare()
    if(lay&&this.lay){
      this.lay=lay
      this.read=readLie(lay,this.lie,lieFactor[this.lie]??1)
      this.suggest()
    }
  }

  // The trees are known once the hole has been drawn.
  plant(grove){
    if(!this.day)return
    this.day.grove=grove
    if(this.state==='aim')this.suggest()
  }

  prepare() {
    const c=this.course,p=this.origin
    const last=this.ball
    this.lie=c.surface(p.x,p.z)
    this.lay=this.day&&!this.teed?this.day.settle(last,p,this.lie):null
    this.read=this.day?readLie(this.lay,this.lie,lieFactor[this.lie]??1):null
    this.dropped=null
    this.moment=null
    this.transition=undefined
    this.ball=null
    this.fast=false
    this.scout=false
    this.loft=0
    this.profileLoft=0
    this.shape=0
    this.face=0
    this.path=0
    this.charge=0
    this.accumulator=0
    this.setState('aim')
    const yards=this.distance/YARD
    // A live player clubs for the climb and the wind as well.
    const plays=this.day?playsLike(p,c.pin,this.day.at({x:p.x,y:p.y+16,z:p.z}))/YARD:yards
    this.type=this.lie==='Green' || (this.lie==='Fringe' && yards<11)?'Putt':
      this.lie==='Bunker' && yards<35?'Splash':yards<21?'Chip':yards<62?'Pitch':'Full'
    let index=clubs.slice(0,-1).findLastIndex(club=>club.yards>=plays/(lieFactor[this.lie]||1))
    if(!this.strokes||this.teed)index=c.club
    else if(this.day)index=Math.max(0,index)
    // The next choices answer the ball flights of the film.
    else if(this.hole===1 && yards>108 && yards<117)index=11
    // The delofted pitching wedge can reach from the rough on
    // the downhill side of the ninth, even on a partial swing.
    else if(this.hole===9&&this.lie==='Rough'&&c.pin.y<p.y&&yards>=124&&yards<=145)index=9
    // The approach from the bank climbs about 21 m. Carry the
    // bluff with the measured five instead of relying on the slope
    // to kick a shorter club up onto the green.
    if(!this.day&&this.hole===6&&this.lie==='Fairway'&&index===5&&c.pin.y-p.y>15)index=4
    // Lay up below the uphill green with the second three-wood.
    if(!this.day&&this.hole===14&&this.lie==='Fairway'&&yards>260&&yards<320)index=1
    // Nobody hits a wood out of deep grass, or a long club off a buried ball.
    if(this.day&&!this.teed&&this.type==='Full'){
      const deep=this.lay?.deep??0
      this.longest=this.lie==='Rough'||this.lie==='Bunker'?deep>.7?7:deep>.45?5:4:this.lie==='Light Rough'?2:1
      index=Math.max(index,this.longest)
    }else this.longest=0
    if(this.type!=='Full')index=this.putt?13:12
    this.club=clubs[Math.max(0,index)]
    // The opening three-wood starts left of its landing line and fades
    // through the apex. The spin-axis tilt is in degrees.
    if(this.hole===1&&this.teed&&!this.day)this.shape=2.12137901
    this.selectProfile()
    this.setAim()
    this.suggest(true)
    if(this.type==='Full'&&this.lie==='Bunker')this.checkLip()
  }

  // Full shots from a sloping bunker can hit the lip in the first
  // metre. Compare higher-lofted clubs at full power, then fit pace
  // only once for the best escape. Manual changes retain their club.
  checkLip(){
    const minimum=Math.min(12,.18*this.distance)
    if(this.plannedDistance>=minimum)return
    const start=this.club
    // Prefer a clean launch to a glancing strike off the lip when
    // the two predicted finishes differ by less than a yard.
    let best=start
    let miss=this.predicted.phase==='penalty'?Infinity:this.predicted.position.distanceTo(this.course.pin)+YARD
    for(let i=start.index+1;i<clubs.length-1;i++){
      this.club=clubs[i]
      this.selectProfile()
      const shot=simulate(this.origin,this.shot(1),this.course,{day:this.day})
      if(shot.carry<minimum||shot.phase==='penalty')continue
      const distance=shot.position.distanceTo(this.course.pin)
      if(distance<miss){
        best=this.club
        miss=distance
      }
      if(miss<YARD||shot.distance<this.distance-miss)break
    }
    this.club=best
    this.selectProfile()
    if(best===start)return
    this.suggest()
    if(this.plannedDistance<minimum||this.predicted.phase==='penalty'||this.predicted.position.distanceTo(this.course.pin)>miss){
      this.power=1
      this.predict()
    }
  }

  selectProfile() {
    let preset=0
    if(this.type==='Full'&&!this.day){
      if(this.lie==='Tee Box'&&this.club.index===0)preset=driverTeeLoft[this.hole]??0
      if(this.lie==='Tee Box'&&this.hole===3&&this.club.index===2)preset=thirdTeeLoft
      if(this.lie==='Tee Box'&&this.hole===16&&this.club.index===1)preset=runningWoodLoft
      if(this.lie==='Tee Box'&&this.hole===8&&this.club.index===1)preset=raisedWoodLoft
      if(this.hole===14&&this.club.index===1){
        if(this.lie==='Tee Box')preset=cornerWoodLoft
        if(this.lie==='Fairway')preset=fairwayWoodLoft
      }
      if(this.lie==='Fairway'&&this.hole===6&&this.club.index===4)preset=uphillFiveLoft
      if(this.lie==='Rough'&&this.hole===9&&this.club.index===9)preset=lowWedgeLoft
      if(this.lie==='Tee Box'&&this.hole===17&&this.club.index===8)preset=lowNineLoft
      if(this.hole===1&&this.strokes===1&&this.club.index===11)preset=CHECK_LOFT
    }
    if(this.profileLoft!==preset)this.loft=preset
    this.profileLoft=preset
  }

  setAim() {
    const c=this.course
    const d=Math.min(c.length,-this.origin.z+this.range*(this.day?1.02:.93))
    const point=this.type==='Full'&&this.distance>this.range*1.12 ? new Vector3(c.center(d),0,-d) : c.pin
    if(this.day)this.aim=bearing(this.origin,point)
    else if(this.teed&&teeAim[this.hole]!==undefined&&(this.hole===1||this.club.index===c.club))this.aim=teeAim[this.hole]
    else if(this.hole===14&&this.lie==='Fairway'&&this.club.index===1&&this.target>260&&this.target<320)this.aim=bearing(this.origin,c.pin)+fairwayWoodOffset
    else this.aim=bearing(this.origin,point)
  }

  // Grade under the feet along the line of play.
  get slope(){
    return this.teed?null:stance(this.course,this.origin,this.aim)
  }

  shot(power=this.power,face=this.face,path=this.path,dice) {
    const shot=launch({
      aim:this.aim,club:this.club,type:this.type,power,face,path,
      loft:this.loft,profileLoft:this.profileLoft,shape:this.shape,lie: this.putt?1:lieFactor[this.lie]||1,wind:this.course.wind,
      open:!!this.day
    })
    return this.day?strike(shot,{slope:this.slope,read:this.read,dice}):shot
  }

  // The pace of strokes that the film shows.
  get filmedPower(){
    const {hole,teed}=this,{index}=this.club
    // Leave room for rollout before the edge, including on a re-tee.
    if(hole===8&&this.lie==='Tee Box'&&index===1)return .94
    if(teed&&hole===1)return .97
    if(teed&&(hole===16&&index===1||hole===3&&index===2))return .98
    if(hole===1&&this.strokes===1&&index===11)return 1
    return 0
  }

  suggest(automatic=false) {
    const filmed=this.day?0:this.filmedPower
    const long=this.type==='Full'&&this.distance>=this.range*1.16
    this.power=filmed||1
    if(!filmed&&!long){
      // Estimate pace across an uninterrupted green. A putt should roll
      // 18 cm past the pin if it misses. Capture and lip contact belong
      // in the final forecast, where they cannot bias the power search.
      const goal=this.distance
      const rollout=power=>simulate(this.origin,this.shot(power),this.course,{cup:false,day:this.day})
      if(this.putt)this.power=puttPower(goal+.18,this.range,p=>rollout(p).distance)
      else{
        const live=automatic&&this.day&&this.type==='Full'
        const straight=this.aim
        // When the wind would take a straight shot into the sea, a caddie
        // starts it upwind before thinking of a softer one.
        const reach=()=>{
          this.aim=straight
          const direct={...approachPower(goal,rollout),aim:straight}
          if(!live||!direct.wet)return direct
          this.aim+=this.drift(rollout(1))
          const upwind={...approachPower(goal,rollout),aim:this.aim}
          return upwind.error<direct.error?upwind:direct
        }
        let plan=reach()
        // Into the wind or uphill a caddie hands over one more club.
        while(live&&(plan.short||plan.wet)&&plan.error>2*YARD&&this.club.index>this.longest){
          const shorter=this.club
          this.club=clubs[shorter.index-1]
          const other=reach()
          if(other.error>=plan.error){this.club=shorter;break}
          plan=other
        }
        this.aim=plan.aim
        // A buried splash or chip may have no chance of reaching.
        // Only select another shot automatically on the initial lie.
        while(automatic&&this.type!=='Full'&&plan.short&&plan.error>YARD){
          const previous=this.type
          this.type=previous==='Pitch'?'Full':'Pitch'
          const alternative=approachPower(goal,rollout)
          if(alternative.error>=plan.error){this.type=previous;break}
          plan=alternative
        }
        this.power=plan.power
      }
    }
    this.predict()
    // A caddie looks for grass. Long shots that end off the fairway are
    // aimed again, and no shot is planned to finish in sand or by the water,
    // nor a short one to roll back off the green.
    const mown=this.type==='Full'?['Fairway','Green','Fringe']:['Green','Fringe']
    const short=mown.includes(this.predicted.lie)
    if(automatic&&this.day&&!this.putt&&(!this.safe(this.predicted)||
      !short&&(long||this.type!=='Full'||this.predicted.lie==='Bunker')))this.stayDry()
  }

  // How far to turn so that a shot comes down on the line it was aimed at.
  drift(ball){
    return clamp(this.aim-bearing(this.origin,ball.landing??ball.position),-.3,.3)
  }

  // Has the ball stopped on land, with room to spare before the water?
  safe(ball){
    if(ball.phase==='penalty')return false
    const p=ball.position,wet=(x,z)=>{
      const lie=this.course.surface(x,z)
      return lie==='Water'||lie==='Rocks'||this.course.out(x,z)
    }
    const margin=this.teed?7:2.5
    for(let i=0;i<8;i++)if(wet(p.x+margin*Math.cos(i*Math.PI/4),p.z+margin*Math.sin(i*Math.PI/4)))return false
    return true
  }

  // The stock tee shots suit medium turf and light air. On a firm or windy
  // day a caddie takes something off, or starts the ball upwind, before
  // letting it run into the sea. The player can still take the risk.
  stayDry(){
    const {aim,power}=this,pin=this.course.pin
    const drift=this.drift(this.predicted)
    const around=this.type!=='Full'
    const cost={Fairway:around?8:0,Green:0,Fringe:around?1:0,'Light Rough':12,Rough:26,Bunker:32}
    const turns=Math.abs(drift)>.015?[0,.6*drift,drift,1.5*drift]:[0,-.04,.04,-.09,.09]
    let best=null
    // Past the hole is safer than back at your feet.
    for(const share of around?[1,1.12,1.28,1.5,.9,.8]:[1,.93,.86,.79,.72]){
      if(power*share>1.0001)continue
      for(const turn of turns){
        this.aim=aim+turn
        const ball=simulate(this.origin,this.shot(power*share),this.course,{day:this.day,cup:false})
        if(!this.safe(ball))continue
        const score=horizontal(ball.position,pin)/YARD+(cost[ball.lie]??40)
        if(!best||score<best.score)best={score,lie:ball.lie,aim:this.aim,power:power*share}
      }
      // Give up pace only when no line at this one finds the short grass.
      if(cost[best?.lie]===0)break
    }
    this.aim=best?.aim??aim
    this.power=best?.power??power
    this.predict()
  }

  // The ball as it will really be struck, gusts and lie included. The dice
  // depend only on the shot, so asking twice gives the same flight.
  strike(clock){
    if(!this.day)return new BallFlight(this.origin,this.shot(),this.course)
    const dice=this.day.dice(this.origin.x,this.origin.z,this.power,this.aim,clock)
    return new BallFlight(this.origin,this.shot(this.power,this.face,this.path,dice),this.course,
      {day:this.day,clock,dice,stick:!this.putt})
  }

  predict(ball=new BallFlight(this.origin,this.shot(),this.course,{day:this.day}),plan=true){
    this.forecast=forecastInputs.map(key=>this[key])
    this.line=[this.origin.clone()]
    while(!ball.done){
      for(let i=0;i<12&&!ball.done;i++)ball.step()
      this.line.push(ball.position.clone())
    }
    this.predicted=ball
    if(!plan)return
    if(this.putt){
      // Read the speed as free rollout. Catching the rim mustn't make
      // the aim marker jump back to the cup or expose the break.
      this.plannedDistance=ball.crossedCup ?
        simulate(this.origin,this.shot(),this.course,{cup:false,day:this.day}).distance : ball.distance
      this.targetPoint=this.aimPoint
    }else{
      this.targetPoint=ball.landing??ball.position
      this.plannedDistance=horizontal(this.origin,this.targetPoint)
    }
    this.revision=(this.revision||0)+1
  }

  changeClub(delta) {
    if(this.state!=='aim')return
    this.club=clubs[clamp(this.club.index+delta,0,13)]
    this.type=this.club.index===13?'Putt':'Full'
    this.selectProfile()
    this.suggest()
  }

  changeType(){
    if(this.state!=='aim'||this.putt)return
    const list=['Full','Pitch','Chip','Splash']
    this.type=list[(list.indexOf(this.type)+1)%list.length]
    if(this.type!=='Full')this.club=clubs[12]
    this.selectProfile()
    this.suggest()
  }

  adjust(yaw,power=0,shape=0,loft=0) {
    if(this.state!=='aim')return
    this.aim+=yaw
    this.power=clamp(this.power+power,.002,1)
    if(!this.putt){
      this.shape=clamp(this.shape+shape,-36,36)
      this.loft=clamp(this.loft+loft,Math.min(-8,this.profileLoft),12)
    }
    this.predict()
  }

  begin() {
    if(this.state!=='aim')return
    this.scout=false
    this.charge=0
    this.stick=false
    this.setState('charge')
  }

  // Draw the club back by hand. One is a full turn for the chosen power.
  draw(depth){
    if(this.state==='aim')this.begin()
    if(this.state!=='charge')return
    this.stick=true
    this.charge=clamp(depth,0,1.075)
  }

  // Tempo of the downswing against an even stroke: under one is rushed.
  swing({tempo=1,path=0,face=0}={}){
    if(this.state!=='charge')return
    const rush=smooth(.78,.4,tempo),lag=smooth(1.5,2.9,tempo)
    this.transition=rush>.05?'FAST':lag>.05?'SLOW':'PERFECT'
    const power=clamp(this.power*clamp(this.charge,.06,1.075)*(1+.05*rush-.09*lag),.001,1.075)
    this.fire(power,face-4.2*rush+3.4*lag,path)
  }

  // Input events can supply the exact hold time between rendered frames.
  updateCharge(seconds) {
    if(this.state!=='charge'||this.stick)return
    this.elapsed=seconds
    this.charge=seconds<.86 ? seconds/.86 : 1+Math.sin((seconds-.86)*5)*.073
  }

  release(accuracy=0,path=0) {
    if(this.state!=='charge')return
    this.fire(this.releasePower,accuracy,path)
  }

  fire(power=this.power,face=0,path=0) {
    if(!this.address)return
    this.scout=false
    this.drawn=this.day&&this.state==='charge'?{share:this.drawShare,power:this.power,predicted:this.predicted}:null
    const pace=this.transition==='FAST'?.88:this.transition==='SLOW'?1.2:1
    this.power=clamp(power,.001,1.075)
    this.face=clamp(face,-12,12)
    this.path=clamp(path,-18,18)
    // Charge and strike errors are known only at release. Keep the
    // camera's landing time and 20 Hz guide on the fired trajectory.
    if(!this.predicted || forecastInputs.some((key,i)=>this.forecast[i]!==this[key]) ||
        !this.predicted.origin.equals(this.origin) || !this.predicted.wind.equals(this.course.wind)){
      this.predict()
    }
    this.windup=this.drawn?this.downswing*pace:WINDUP
    // The cameras choose their places before the club comes down.
    this.contact=this.time+this.windup
    if(this.day)this.predict(this.strike(this.contact),false)
    this.setState('swing')
    this.events.push({type:'start'})
  }

  impact() {
    this.strokes++
    this.ball=this.strike(this.contact)
    this.trail=[this.origin.clone()]
    this.setState('flight')
    this.events.push({type:'hit',power:this.power,putt:this.putt,club:this.club.index})
  }

  finish() {
    this.setState('result')
    this.fast=false
    this.history.push({hole:this.hole,shot:this.strokes,lie:this.lie,
      club:this.club.name,type:this.type,power:this.power,aim:this.aim,
      yards:this.ball.distance/YARD,outcome:this.ball.phase})
    if(this.ball.phase==='penalty'){
      this.strokes++
      // The sea is a penalty area. Drop where the ball crossed its edge.
      if(this.day&&this.ball.lie==='Water')this.dropped=relief(this.course,[...this.trail,this.ball.position],this.origin)
    }
    if(this.ball.phase==='holed'||this.strokes>=this.course.par+6) {
      this.scores[this.hole-1]=this.strokes
      this.events.push({type:'score',delta:this.strokes-this.course.par})
    }
    this.moment=this.day?this.feeling():null
  }

  // How the player takes it: a fist, a wave, a rueful look or nothing.
  feeling(){
    const {putt,distance}=this
    if(this.ball.phase==='holed'){
      const under=this.course.par-this.strokes
      if(under<0)return 'rue'
      return !putt||distance>6||under>0&&distance>1.2?'fist':'wave'
    }
    if(this.ball.phase==='penalty'||this.scores[this.hole-1])return 'rue'
    // A putt that short was meant to go in.
    return putt&&distance<2.6?'rue':null
  }

  // How long the result stays up before play moves on by itself.
  get pause(){return this.scores[this.hole-1]?4.5:this.moment?4.2:2}

  advance() {
    if(this.state==='complete'){
      this.scores=[]
      this.history=[]
      this.load(1)
    }else if(this.state==='result'){
      if(this.scores[this.hole-1]){
        if(this.hole===18)this.setState('complete')
        else this.load(this.hole+1)
      }else{
        // Stroke and distance means replaying from exactly the same
        // spot, including the tee height and its setup.
        if(this.ball.phase!=='penalty'||this.dropped){
          this.origin=(this.dropped??this.ball.position).clone()
          this.origin.y=this.course.height(this.origin.x,this.origin.z)+RADIUS
        }
        this.prepare()
      }
    }else if(this.state==='flight')this.fast=true
  }

  tick(dt) {
    this.time+=dt
    this.elapsed+=dt
    if(this.state==='charge')this.updateCharge(this.elapsed)
    if(this.state==='swing'){
      if(this.elapsed+1e-10>=this.windup){
        const over=Math.max(0,this.elapsed-this.windup)
        this.impact()
        dt=over
      }
    }
    if(this.state==='flight'){
      this.accumulator+=dt*(this.fast?8:1)
      while(this.accumulator+1e-10>=DT&&!this.ball.done){
        const beforeLanding=!this.ball.bounces
        this.ball.step()
        this.accumulator-=DT
        // Keep the corner of the ribbon at the true first contact,
        // even when the ball rises again before this tick ends.
        if(beforeLanding&&this.ball.landing)this.trail.push(this.ball.landing)
        if(this.trail.at(-1).distanceToSquared(this.ball.position)>.075)this.trail.push(this.ball.position.clone())
      }
      for(const e of this.ball.events.splice(0))this.events.push(e)
      if(this.ball.done)this.finish()
    }else if(this.state==='result'&&this.elapsed>this.pause)this.advance()
  }
}
