// Follow the live suggestions for a whole round without loading Replay.
// The aim and power are picked by Round on every new lie.
import assert from 'node:assert/strict'
import {Round} from '../../src/game/round.js'

const round=new Round()
for(let i=0;i<140&&round.state!=='complete';i++){
  round.begin()
  round.tick(.1)
  round.release()
  round.tick(1)
  round.advance()
  round.tick(6)
  round.advance()
}
console.log(round.scores,round.state,round.hole,round.history.length)
assert.equal(round.state,'complete')
assert.equal(round.hole,18)
assert.equal(round.scores.length,18)
assert.ok(round.scores.every(n=>Number.isInteger(n)&&n>0))
