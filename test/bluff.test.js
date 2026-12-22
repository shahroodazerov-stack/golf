import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Scene,Vector3} from 'three'
import {bluffGrass} from '../src/render/coast.js'
import {Course} from '../src/game/course.js'
import {Round} from '../src/game/round.js'
import {scrubPlan} from '../src/render/scrub.js'

const sixth=new Course(6)
test('tussocks grow on the edge of the bluff and on its steep faces, clear of the golf',()=>{
  const {tufts,bushes}=scrubPlan(sixth)
  assert.ok(tufts.length>1200&&tufts.length<5000,tufts.length)
  assert.ok(bushes.length>5&&bushes.length<200,bushes.length)
  for(const t of tufts){
    assert.ok(sixth.sand(t.x,-t.z)>=1.3&&sixth.green(t.x,-t.z)>=2.6)
    assert.ok(sixth.shore(t.x,-t.z)>0,'nothing hangs in the air')
    assert.ok(Math.abs(t.y-sixth.height(t.x,t.z))<.1)
  }
  // The same picture on every visit.
  assert.deepEqual(scrubPlan(new Course(6)),{tufts,bushes})
  assert.equal(scrubPlan(new Course(2)).tufts.length,0)
})

test('nothing is mown on a bank no mower can climb, in live rounds only',()=>{
  const live=new Round(6,{seed:3}).course,film=new Round(6).course
  assert.equal(live.wild,true)
  assert.equal(film.wild,false)
  let changed=0
  for(let d=0;d<live.length;d+=2)for(let u=-44;u<=44;u+=2){
    const x=live.center(d)+u,a=film.surface(x,-d),b=live.surface(x,-d)
    if(a===b)continue
    changed++
    assert.equal(b,'Rough')
    assert.ok(/Fairway|Light Rough/.test(a),a)
    assert.ok(live.normal(x,-d).y<.917)
  }
  assert.ok(changed>60,changed)
})

test('greens, sand, paths and tees keep their lies in live rounds',()=>{
  for(const hole of [6,8,14]){
    const c=new Course(hole)
    for(let d=0;d<c.length+30;d+=4)for(let u=-40;u<=40;u+=4){
      const x=c.center(Math.min(d,c.length))+u
      c.wild=false
      const a=c.surface(x,-d)
      c.wild=true
      if(/Green|Bunker|Path|Tee|Fringe/.test(a))assert.equal(c.surface(x,-d),a)
    }
  }
})

test('the long grass on the bluff is drawn finely only where it can be seen',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera(40,16/9,.1,900)
  bluffGrass(scene,new Course(8))
  const fields=scene.children.filter(o=>o.name==='bluff-grass')
  assert.ok(fields.length>3)
  for(const f of fields){
    const {center,radius}=f.geometry.boundingSphere,{root,bend}=f.geometry.attributes
    // No stalk leaves the bounds that decide whether its patch is drawn.
    for(let i=0;i<root.count;i+=7)
      assert.ok(center.distanceTo(new Vector3(root.getX(i)+bend.getZ(i),root.getY(i)+root.getW(i),root.getZ(i)+bend.getW(i)))<=radius)
    const triangles=away=>{
      camera.position.copy(center).add(new Vector3(0,1,away))
      f.onBeforeRender(null,null,camera)
      return f.geometry.drawRange.count/3
    }
    assert.equal(triangles(6),9)
    assert.equal(triangles(120),1)
  }
})
