import test from 'node:test'
import assert from 'node:assert/strict'
import { Course } from '../src/game/course.js'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { firstApproachGallery, galleryReaction } from '../src/render/gallery.js'

test('the gallery wraps around the first green and leaves the playing surfaces clear',()=>{
  const c=new Course(1)
  const fans=firstApproachGallery(c)
  const stations=[]
  let rear=0
  for(const [i,{x,d}] of fans.entries()){
    assert.ok(c.green(x,d)>=2.1&&c.sand(x,d)>=.55&&c.cut(x,d)>0)
    const a=.844*(x-c.turn)-.537*(d-c.length)
    const b=.537*(x-c.turn)+.844*(d-c.length)
    if(b>17&&a<6)rear++
    if(a>7)stations.push(b)
    for(let j=0;j<i;j++){
      assert.ok((fans[j].x-x)**2+(fans[j].d-d)**2>=.55**2)
    }
  }
  assert.ok(rear>30)
  stations.sort((a,b)=>a-b)
  assert.ok(stations[0]<-95&&stations.at(-1)>14)
  for(let i=1;i<stations.length;i++)assert.ok(stations[i]-stations[i-1]<2)
})

test('spectators wait for contact and follow through after a made putt on either seek path',()=>{
  const r=new Round(),replay=new Replay(r)
  function intensity(frame){
    replay.seek(frame)
    return galleryReaction(r)
  }
  assert.equal(intensity(498),0)
  assert.equal(intensity(500),0)
  assert.ok(intensity(521)>.6)
  assert.equal(intensity(620),0)
  assert.equal(intensity(1859),0)
  assert.ok(intensity(1910)>.5)
  assert.equal(intensity(2474),0)
  const onset=intensity(2490)
  const peak=intensity(2505)
  assert.ok(onset>0&&peak>onset)
  assert.equal(r.ball.phase,'holed')
  assert.ok(intensity(2550)<peak)
  assert.equal(intensity(2599),0)
  assert.equal(intensity(2490),onset)
  assert.equal(intensity(2505),peak)
})
