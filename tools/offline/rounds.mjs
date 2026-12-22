// Play whole live rounds with the swing errors of three kinds of player and
// print what they score. Use it to judge changes to lies, wind and greens.
//
//   node tools/offline/rounds.mjs [seeds]
//
// Trees need the scans that the browser loads and are left out, so real
// rounds are a little harder than these.
import assert from 'node:assert/strict'
import {Round} from '../../src/game/round.js'
import {random} from '../../src/game/course.js'
import {simulate} from '../../src/game/physics.js'

// The game aims a putt at the hole and leaves the break to the player.
// Allow for a share of it, as well as this one reads greens.
function read(round,share){
  const {origin,course,day}=round,pin=course.pin
  const bearing=p=>Math.atan2(p.x-origin.x,origin.z-p.z)
  const straight=round.aim
  for(let i=0;i<4;i++){
    const end=simulate(origin,round.shot(),course,{cup:false,day}).position
    round.aim-=.8*(bearing(end)-bearing(pin))
  }
  round.aim=straight+share*(round.aim-straight)
}

// Standard deviations: face and path in degrees, power as a share. The last
// figure is the share of the break that the player sees.
const players={crisp:[.6,1,.015,.8],good:[1.5,2.5,.03,.6],average:[3,5,.06,.4]}
for(const [name,[face,path,pace,sight]] of Object.entries(players)){
  for(let seed=1;seed<=Number(process.argv[2]??4);seed++){
    const rand=random(seed*991+7),spread=s=>(rand()+rand()+rand()+rand()-2)*1.73*s
    const round=new Round(1,{wind:'course',ground:'normal',green:'normal',seed})
    const count={putts:0,penalties:0,sand:0,rough:0}
    for(let i=0;i<400&&round.state!=='complete';i++){
      if(round.state!=='aim'){round.tick(2);round.advance();continue}
      count.putts+=round.putt
      count.sand+=round.lie==='Bunker'
      count.rough+=round.lie==='Rough'
      if(round.putt)read(round,sight)
      // A putting stroke is short and its face stays closer to square.
      const calm=round.putt?.5:1
      round.fire(Math.min(1.05,round.power*(1+spread(pace)*(round.putt?.8:1))),spread(face)*calm,spread(path)*calm)
      for(let j=0;j<900&&round.state!=='result';j++)round.tick(1/20)
      count.penalties+=round.ball?.phase==='penalty'
      round.tick(3)
      round.advance()
    }
    assert.equal(round.state,'complete')
    console.log(name.padEnd(8),'seed',seed,'score',round.scores.reduce((a,b)=>a+b),JSON.stringify(count))
  }
}
