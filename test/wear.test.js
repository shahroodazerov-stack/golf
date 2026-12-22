import test from 'node:test'
import assert from 'node:assert/strict'
import {Course} from '../src/game/course.js'
import {divots,groundCode,wearOf} from '../src/render/ground.js'
import {SCRIM,finishOf} from '../src/render/built.js'

test('the field has left its divots where drives finish, or on the tee of a short hole',()=>{
  for(let number=1;number<=18;number++){
    const c=new Course(number),wear=wearOf(c)
    if(c.par===3)assert.equal(wear.w,1)
    else{
      assert.equal(wear.w,0)
      // Short of the green, and no shorter than a long iron.
      assert.ok(wear.x>200&&wear.x<=c.length-72,number+' '+wear.x)
      // Most of that ground is fairway.
      let cut=0
      for(let d=wear.x-20;d<=wear.x+20;d+=5)cut+=c.surface(c.center(d),-d)==='Fairway'
      assert.ok(cut>=8,number+' '+cut)
    }
  }
})

test('the ground and the single blades share one set of divots',()=>{
  assert.equal(groundCode(new Course(4)).split(divots).length,2)
})

test('windscreen fabric has a surface of its own',()=>{
  assert.equal(finishOf(SCRIM),'SCRIM')
  assert.notEqual(finishOf(SCRIM+1),'SCRIM')
})
