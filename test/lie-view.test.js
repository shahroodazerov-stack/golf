import test from 'node:test'
import assert from 'node:assert/strict'
import {ballTone,drawLie} from '../src/ui/lie-view.js'

test('the ball in the lie picture is round, lit from one side and dimpled',()=>{
  const ground=[118,152,58],at=(x,y)=>ballTone(x,y,Math.sqrt(1-x*x-y*y),ground)
  const mean=(x,y)=>{
    let sum=0
    for(let i=-3;i<4;i++)for(let j=-3;j<4;j++)sum+=at(x+i*.03,y+j*.03)[1]/49
    return sum
  }
  assert.ok(mean(.35,.45)-mean(-.55,-.55)>70)
  // Turf below colours the underside.
  const [r,g,b]=at(-.2,-.93)
  assert.ok(g>r&&g>b)
  const row=Array.from({length:120},(_,i)=>at(-.5+i*.005,-.2)[1])
  let turns=0
  for(let i=2;i<row.length;i++)if((row[i]-row[i-1])*(row[i-1]-row[i-2])<0)turns++
  assert.ok(turns>8,'dimples across the face')
})

// Counts the strokes that end higher than the middle of the ball, and notes
// where the ball was painted.
function sheet(){
  const strokes=[],balls=[]
  const g=new Proxy({},{
    get:(o,k)=>k in o?o[k]:k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):
      k==='createImageData'?(w,h)=>({data:new Uint8ClampedArray(w*h*4)}):
      k==='quadraticCurveTo'?(a,b,x,y)=>{if(balls.length)strokes.push([x,y])}:
      k==='drawImage'?(image,x,y)=>balls.push([x+image.width/2,y+image.width/2]):()=>{},
    set:(o,k,v)=>{o[k]=v;return true}
  })
  const canvas={getContext:()=>g,ownerDocument:{createElement:()=>({getContext:()=>g})}}
  g.canvas=canvas
  return {canvas,strokes,balls}
}

test('the deeper the ball lies, the more grass stands in front of it',()=>{
  const covered=deep=>{
    const {canvas,strokes,balls}=sheet()
    drawLie(canvas,{lie:'Rough',deep,seed:5})
    assert.equal(balls.length,1)
    const [x,y]=balls[0]
    return strokes.filter(([a,b])=>Math.abs(a-x)<30&&b<y).length
  }
  const [up,down,buried]=[.05,.5,.95].map(covered)
  assert.ok(up===0&&down<buried&&buried>20,[up,down,buried].join())
  for(const lie of ['Tee Box','Fairway','Fringe','Light Rough','Green','Bunker']){
    const {canvas,balls}=sheet()
    drawLie(canvas,{lie,deep:.3,teed:lie==='Tee Box',seed:2})
    assert.equal(balls.length,1,lie)
  }
})
