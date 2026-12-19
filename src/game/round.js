import { Vector3 } from 'three'
import { Course, scorecard } from './course.js'
import { BallFlight, CHECK_LOFT, clubs, launch, simulate, clamp, FOOT, YARD, DT, RADIUS } from './physics.js'

export const formatScore = n=>n>0?'+'+n:n<0?String(n):'E'
export const scoreName = n=>['Albatross','Eagle','Birdie','Par','Bogey','Double Bogey','Triple Bogey'][n+3]??formatScore(n)
// The ball is still teed at frame 498 and already in flight at 499.
export const CONTACT=498.125
// Each driver tee was played with a distinct setup in the film, from
// low runners to climbing drives. Use its measured loft as the starting
// point for both modes. Manual adjustments stay relative to that setup.
export const driverTeeLoft=Object.freeze({
  2:-5.8,4:-7.759,6:.76730524,9:2.3910500977,10:-1.4949012621,
  11:11.2253494481,13:-.75999086531,15:-5.430312863620,18:.96385526395976
})
const lieFactor={'Tee Box':1,Fairway:1,'Light Rough':.93,Rough:.78,Fringe:.97,Green:1,Bunker:.72,Path:1}
const horizontal=(p,q)=>Math.hypot(q.x-p.x,q.z-p.z)
const bearing=(p,q)=>Math.atan2(q.x-p.x,p.z-q.z)
const forecastInputs=['course','club','type','lie','aim','power','face','path','shape','loft','profileLoft']

// The putter is scaled to free rollout on a level green. Start there,
// then use the measured response of the last two trials to account for
// grade and lie. Preserve the resolution of 13 bisections (about 5 mm
// on level ground). Fall back to bisection on shelves or a flat response.
function puttPower(goal,range,rollout){
  const minimum=.001,steps=8192,increment=(1-minimum)/steps
  let lo=0,hi=steps,estimate=goal/range
  let lastPower=0,lastTravel=0
  for(let trial=0;hi-lo>1;trial++){
    const guess=(estimate-minimum)/increment
    const next=trial<4 && guess>lo && guess<hi ? guess : (lo+hi)/2
    const index=clamp(Math.round(next),lo+1,hi-1)
    const power=minimum+index*increment
    const travel=rollout(power)
    if(travel<goal)lo=index
    else hi=index
    estimate=travel===lastTravel ? 0 : power+(goal-travel)*(power-lastPower)/(travel-lastTravel)
    lastPower=power
    lastTravel=travel
  }
  return minimum+hi*increment
}

export class Round {
  constructor(hole=1) {
    this.scores=[]
    this.time=0
    this.events=[]
    this.history=[]
    this.fast=false
    this.load(hole)
  }

  load(hole) {
    this.course=new Course(hole)
    this.strokes=0
    this.origin=this.course.tee.clone()
    this.prepare()
    this.events.push({type:'hole',number:hole})
  }

  get hole(){return this.course.number}
  get score(){return this.scores.reduce((n,v,i)=>n+(v?v-scorecard[i].par:0),0)}
  get distance(){return horizontal(this.origin,this.course.pin)}
  get putt(){return this.type==='Putt'}
  get tapIn(){return this.putt&&this.distance<FOOT}
  get target(){return this.putt?this.distance/FOOT:this.distance/YARD}
  get aimPoint(){return this.origin.clone().add(new Vector3(Math.sin(this.aim),0,-Math.cos(this.aim)).multiplyScalar(this.range*this.power))}
  get releaseFactor(){return this.state==='charge'&&this.elapsed>=.2 ? clamp(this.charge,.06,1.075) : 1}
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
    return -1
  }
  get resultName(){return this.strokes===1?'Hole in One':scoreName(this.strokes-this.course.par)}
  get address(){return this.state==='aim'||this.state==='charge'}
  get current(){return this.ball?.position??this.origin}

  setState(state){
    this.state=state
    this.elapsed=0
  }

  prepare() {
    const c=this.course,p=this.origin
    this.lie=c.surface(p.x,p.z)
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
    this.type=this.lie==='Green' || (this.lie==='Fringe' && yards<11)?'Putt':
      this.lie==='Bunker' && yards<35?'Splash':yards<21?'Chip':yards<62?'Pitch':'Full'
    let index=clubs.slice(0,-1).findLastIndex(club=>club.yards>=yards/(lieFactor[this.lie]||1))
    if(!this.strokes || this.hole===8&&this.lie==='Tee Box')index=c.club
    else if(this.hole===1 && yards>108 && yards<117)index=11
    if(this.type!=='Full')index=this.putt?13:12
    this.club=clubs[Math.max(0,index)]
    // The opening three-wood starts left of its landing line and fades
    // through the apex. The spin-axis tilt is in degrees.
    if(this.hole===1&&!this.strokes)this.shape=2.12137901
    this.selectProfile()
    this.setAim()
    this.suggest()
  }

  selectProfile() {
    let preset=0
    if(this.type==='Full'){
      if(this.lie==='Tee Box'&&this.club.index===0)preset=driverTeeLoft[this.hole]??0
      if(this.lie==='Tee Box'&&this.hole===8&&this.club.index===1)preset=1.43645
      if(this.hole===1&&this.strokes===1&&this.club.index===11)preset=CHECK_LOFT
    }
    if(this.profileLoft!==preset)this.loft=preset
    this.profileLoft=preset
  }

  setAim() {
    const c=this.course
    const d=Math.min(c.length,-this.origin.z+this.range*.93)
    const point=this.distance>this.range*1.12 ? new Vector3(c.center(d),0,-d) : c.pin
    this.aim=!this.strokes&&this.hole===1 ? 0.011909291215 : bearing(this.origin,point)
  }

  shot(power=this.power,face=this.face,path=this.path) {
    return launch({
      aim:this.aim,club:this.club,type:this.type,power,face,path,
      loft:this.loft,profileLoft:this.profileLoft,shape:this.shape,lie: this.putt?1:lieFactor[this.lie]||1,wind:this.course.wind
    })
  }

  suggest() {
    this.power=1
    // Leave room for rollout before the edge, including on a re-tee.
    if(this.hole===8&&this.lie==='Tee Box'&&this.club.index===1)this.power=.94
    else if(!this.strokes&&this.hole===1) this.power=.97
    else if(this.hole===1&&this.strokes===1&&this.club.index===11)this.power=1
    else if(this.distance<this.range*1.16){
      // Estimate pace across an uninterrupted green. A putt should roll
      // 18 cm past the pin if it misses. Capture and lip contact belong
      // in the final forecast, where they cannot bias the power search.
      const goal=this.distance
      const rollout=power=>simulate(this.origin,this.shot(power),this.course,{cup:false}).distance
      if(this.putt)this.power=puttPower(goal+.18,this.range,rollout)
      else{
        let lo=.001,hi=1
        for(let i=0;i<11;i++){
          const m=(lo+hi)/2
          if(rollout(m)<goal)lo=m
          else hi=m
        }
        this.power=hi
      }
    }
    this.predict()
  }

  predict(){
    this.forecast=forecastInputs.map(key=>this[key])
    const ball=new BallFlight(this.origin,this.shot(),this.course)
    this.line=[this.origin.clone()]
    while(!ball.done){
      for(let i=0;i<12&&!ball.done;i++)ball.step()
      this.line.push(ball.position.clone())
    }
    this.predicted=ball
    this.targetPoint=this.putt ? this.aimPoint :
      ball.events.find(e=>['bounce','splash','out'].includes(e.type))?.position??ball.position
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
    this.shape=clamp(this.shape+shape,-36,36)
    this.loft=clamp(this.loft+loft,-8,12)
    this.predict()
  }

  begin() {
    if(this.state!=='aim')return
    this.scout=false
    this.charge=0
    this.setState('charge')
  }

  // Input events can supply the exact hold time between rendered frames.
  updateCharge(seconds) {
    if(this.state!=='charge')return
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
    this.power=clamp(power,.001,1.075)
    this.face=clamp(face,-12,12)
    this.path=clamp(path,-18,18)
    // Charge and strike errors are known only at release. Keep the
    // camera's landing time and 20 Hz guide on the fired trajectory.
    if(!this.predicted || forecastInputs.some((key,i)=>this.forecast[i]!==this[key]) ||
        !this.predicted.origin.equals(this.origin) || !this.predicted.wind.equals(this.course.wind)){
      this.predict()
    }
    this.windup=(CONTACT-473)/30
    this.setState('swing')
    this.events.push({type:'start'})
  }

  impact() {
    this.strokes++
    this.ball=new BallFlight(this.origin,this.shot(),this.course)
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
    if(this.ball.phase==='penalty')this.strokes++
    if(this.ball.phase==='holed'||this.strokes>=this.course.par+6) {
      this.scores[this.hole-1]=this.strokes
      this.events.push({type:'score',delta:this.strokes-this.course.par})
    }
  }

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
        if(this.ball.phase!=='penalty')this.origin=this.ball.position.clone()
        this.origin.y=this.course.height(this.origin.x,this.origin.z)+RADIUS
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
        this.ball.step()
        this.accumulator-=DT
        if(this.trail.at(-1).distanceToSquared(this.ball.position)>.075)this.trail.push(this.ball.position.clone())
      }
      for(const e of this.ball.events.splice(0))this.events.push(e)
      if(this.ball.done)this.finish()
    }else if(this.state==='result'&&this.elapsed>(this.scores[this.hole-1]?4.5:2))this.advance()
  }
}
