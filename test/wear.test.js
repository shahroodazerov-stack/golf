import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {Course} from '../src/game/course.js'
import {Day,readLie} from '../src/game/conditions.js'
import {divotField,wearOf} from '../src/game/divots.js'
import {divots,groundCode} from '../src/render/ground.js'
import {SCRIM,finishOf} from '../src/render/built.js'

test('the field has left its divots where drives finish, or on the tee of a short hole',()=>{
  for(let number=1;number<=18;number++){
    const c=new Course(number),[x,,,w]=wearOf(c)
    if(c.par===3)assert.equal(w,1)
    else{
      assert.equal(w,0)
      // Short of the green, and no shorter than a long iron.
      assert.ok(x>200&&x<=c.length-72,number+' '+x)
      // Most of that ground is fairway.
      let cut=0
      for(let d=x-20;d<=x+20;d+=5)cut+=c.surface(c.center(d),-d)==='Fairway'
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

test('a ball that rolls into a divot stays there and reads worse',()=>{
  const c=new Course(4),day=new Day(c,{seed:3}),kinds={filled:0,old:0,open:0},[drive]=wearOf(c)
  let found=0,first
  for(let d=drive-12;d<drive+12;d+=.02)for(let x=-3;x<3;x+=.02){
    const at=c.center(d)+x,hole=day.divot(at,-d)
    if(hole){found++;kinds[hole.kind]++;first??=hole.kind==='open'?[at,-d]:undefined}
  }
  const share=found/(1200*300)
  assert.ok(share>.0004&&share<.006,`${(100*share).toFixed(2)}% of the landing area`)
  assert.ok(kinds.filled>kinds.old&&kinds.old>0&&kinds.open>0)
  const p=new Vector3(first[0],0,first[1]),lay=day.settle(null,p,'Fairway')
  assert.equal(lay.divot,'open')
  const bad=readLie(lay,'Fairway'),good=readLie({deep:.05,mean:.05},'Fairway')
  assert.ok(bad.percent<92&&bad.percent>75&&good.percent===100)
  assert.ok(bad.spin<good.spin&&bad.rise<0)
  assert.equal(bad.word,'In a divot')
})
