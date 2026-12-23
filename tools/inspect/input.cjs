// node input.cjs
// Plays two strokes in real time with key and mouse events: a held Space from
// the tee, then a swing drawn on the meter by hand.
const {launch,open,report}=require('./page.cjs')
;(async()=>{
  const browser=await launch(),problems=[]
  const page=await open(browser,'hole=5&seed=3&quality=low',{width:480,height:300,problems})
  await page.waitForTimeout(3000)
  const state=()=>page.evaluate(()=>{
    const r=golf.round
    return {state:r.state,charge:+r.charge.toFixed(2),power:+r.power.toFixed(2),strokes:r.strokes,lie:r.lie,type:r.type,yards:Math.round((r.ball?.distance??0)/.9144)}
  })
  const need=(ok,what)=>{if(!ok)problems.push(what)}
  console.log('start',await state())
  await page.keyboard.down('Space');await page.waitForTimeout(800)
  const held=await state()
  console.log('hold',held);need(held.charge>0,'holding Space did not charge')
  await page.keyboard.up('Space')
  for(let i=0;i<60;i++){await page.waitForTimeout(1500);if(['result','aim'].includes((await state()).state))break}
  for(let i=0;i<40&&(await state()).state!=='aim';i++){await page.keyboard.press('Enter');await page.waitForTimeout(1500)}
  const next=await state()
  console.log('next',next);need(next.state==='aim'&&next.strokes===1,'the first stroke did not finish')
  const [x,y,size]=await page.evaluate(()=>{const e=document.querySelector('#meter,.meter,[class*=meter]').getBoundingClientRect();return [e.x+e.width/2,e.y+e.height/2,e.width/2]})
  await page.mouse.move(x,y);await page.mouse.down()
  for(let i=1;i<=10;i++){await page.mouse.move(x,y+size*1.5*i/10);await page.waitForTimeout(60)}
  const drawn=await state()
  console.log('drawn',drawn);need(drawn.charge>0,'pulling the meter did not charge')
  for(let i=1;i<=6;i++)await page.mouse.move(x,y+size*(1.5-1.8*i/6))
  await page.mouse.up();await page.waitForTimeout(100)
  const swung=await state()
  console.log('swung',swung);need(swung.state!=='aim','pushing the meter up did not swing')
  report(problems)
  await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
