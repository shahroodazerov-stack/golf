import test from 'node:test'
import assert from 'node:assert/strict'
import {CardClock,address,holes,levels,recommend,report,summary,visits} from '../src/ui/speed.js'
import {qualities} from '../src/game/settings.js'

const run=(quality,middle,slow=middle+1)=>holes.map(hole=>({quality,hole,frame:summary([middle,middle,slow]),script:summary([4]),card:summary([]),pixels:'1×1'}))
test('the speed test visits both holes on every level and links to each',()=>{
  assert.equal(visits.length,levels.length*holes.length)
  assert.ok(levels.every(l=>Object.hasOwn(qualities,l)))
  visits.forEach(({quality,hole},i)=>{
    const q=new URLSearchParams(address(i))
    assert.deepEqual([+q.get('speed'),q.get('quality'),+q.get('hole')],[i,quality,hole])
  })
})

test('one stall does not hide a smooth run, a slow twentieth does',()=>{
  const frames=[...Array(99).fill(16.7),400],s=summary(frames)
  assert.deepEqual([s.middle,s.slow,s.worst,s.count],[16.7,16.7,400,100])
  assert.equal(summary([...Array(90).fill(16.7),...Array(10).fill(50)]).slow,50)
  assert.deepEqual(summary([]),{middle:null,slow:null,worst:null,count:0})
})

test('it recommends the best level that is smooth on both holes, or none',()=>{
  assert.equal(recommend([...run('high',16.7),...run('ultra',24),...run('medium',16.7),...run('low',16.7)]),'high')
  assert.equal(recommend([...run('high',16.7),...run('ultra',8.3)]),'ultra')
  assert.equal(recommend([...run('high',16.7,34),...run('low',16.7)]),'low')
  assert.equal(recommend(run('high',16.7).slice(1)),null,'half a test proves nothing')
  assert.equal(recommend(run('low',33)),null)
})

test('the card clock drops what a break in its counter spoiled and survives without one',()=>{
  let made=0,broken=false
  const ready=new Set(),gl={QUERY_RESULT_AVAILABLE:1,QUERY_RESULT:2,getExtension:()=>({TIME_ELAPSED_EXT:3,GPU_DISJOINT_EXT:4}),
    createQuery:()=>++made,beginQuery(){},endQuery(){},deleteQuery(){},getParameter:()=>broken,
    getQueryParameter:(q,what)=>what===1?ready.has(q):q*1e6}
  const clock=new CardClock(gl)
  for(let i=0;i<3;i++){clock.begin();clock.end()}
  clock.collect()
  assert.deepEqual(clock.times,[])
  ready.add(1);clock.collect()
  assert.deepEqual(clock.times,[1])
  broken=true;clock.collect()
  assert.deepEqual([clock.times,clock.waiting],[[1],[]])
  const none=new CardClock({getExtension:()=>null})
  none.begin();none.end();none.collect()
  assert.match(report(run('high',16.7),'A card'),/high +hole 6 +60 fps +16\.7 +17\.7 +17\.7 +4\.0 +–/)
})
