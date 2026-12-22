import test from 'node:test'
import assert from 'node:assert/strict'
import {Course} from '../src/game/course.js'
import {Round} from '../src/game/round.js'
import {cutHole,fairHoles} from '../src/game/pins.js'
import {RADIUS,simulate} from '../src/game/physics.js'

test('live holes are cut clear of the edge on ground that holds a putt',()=>{
  for(let hole=1;hole<=18;hole++){
    const c=new Course(hole),spots=fairHoles(c)
    assert.ok(spots.length>=5,`hole ${hole}: ${spots.length}`)
    for(const {x,z,steep} of spots.filter((_,i)=>i%7===0)){
      for(let k=0;k<16;k++){
        const a=k*Math.PI/8
        assert.equal(c.surface(x+3*Math.sin(a),z+3*Math.cos(a)),'Green',`hole ${hole}`)
      }
      // The second and the ninth are steep from end to end.
      assert.ok(steep<=(hole===2||hole===9?.052:.0301),`hole ${hole}: ${steep}`)
    }
  }
})

test('a round keeps its holes, another day has others and the film has its own',()=>{
  const filmed=new Round(7)
  assert.deepEqual(filmed.course.pin.toArray(),filmed.course.datum.toArray())
  const a=new Round(7,{seed:3}),b=new Round(7,{seed:3})
  assert.deepEqual(a.course.pin.toArray(),b.course.pin.toArray())
  assert.deepEqual(a.course.datum.toArray(),filmed.course.pin.toArray())
  const days=new Set([1,2,3,4,5,6,7,8].map(seed=>cutHole(new Course(7),seed).toArray().join()))
  assert.ok(days.size>=6)
  const saved=JSON.parse(JSON.stringify(a.save())),c=new Round(1,{seed:9})
  c.restore(saved)
  assert.deepEqual(c.course.pin.toArray(),a.course.pin.toArray())
})

test('a missed short putt stays near every hole',()=>{
  for(const hole of [2,6,7,9,15,16]){
    const r=new Round(hole,{seed:2}),c=r.course,spots=fairHoles(c)
    for(let i=0;i<spots.length;i+=Math.ceil(spots.length/3))for(let k=0;k<4;k++){
      const {x,z}=spots[i],a=k*Math.PI/2+.3
      c.pin.set(x,c.height(x,z),z)
      r.origin.set(x+1.5*Math.sin(a),0,z+1.5*Math.cos(a))
      r.origin.y=c.height(r.origin.x,r.origin.z)+RADIUS
      r.strokes=2
      r.prepare()
      const b=simulate(r.origin,r.shot(),c,{day:r.day,cup:false})
      assert.ok(Math.hypot(b.position.x-x,b.position.z-z)<.8,`hole ${hole}`)
    }
  }
})
