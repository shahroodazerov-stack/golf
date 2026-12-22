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

// Standard deviations: face and path in degrees, power as a share.
const players={crisp:[.6,1,.015],good:[1.5,2.5,.03],average:[3,5,.06]}
for(const [name,[face,path,pace]] of Object.entries(players)){
  for(let seed=1;seed<=Number(process.argv[2]??4);seed++){
    const rand=random(seed*991+7),spread=s=>(rand()+rand()+rand()+rand()-2)*1.73*s
    const round=new Round(1,{wind:'course',ground:'normal',green:'normal',seed})
    const count={putts:0,penalties:0,sand:0,rough:0}
    for(let i=0;i<400&&round.state!=='complete';i++){
      if(round.state!=='aim'){round.tick(2);round.advance();continue}
      count.putts+=round.putt
      count.sand+=round.lie==='Bunker'
      count.rough+=round.lie==='Rough'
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
