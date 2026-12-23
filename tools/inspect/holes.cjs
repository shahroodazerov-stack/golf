// node holes.cjs DIR [quality] [from] [to] [width] [height]
// Plays the suggested first shot on every hole and saves the next address.
// Each hole gets a page of its own. Run six holes at a time: one browser that
// loads all 18 can use more memory than a small machine has.
const fs=require('node:fs'),{launch,open,report}=require('./page.cjs')
;(async()=>{
  const [dir,quality='low',from=1,to=18,width=480,height=270]=process.argv.slice(2)
  if(!dir)throw Error('holes.cjs DIR [quality] [from] [to] [width] [height]')
  fs.mkdirSync(dir,{recursive:true})
  const browser=await launch(),problems=[]
  for(let hole=+from;hole<=+to;hole++){
    const own=[],page=await open(browser,`still&seed=3&hole=${hole}&quality=${quality}`,{width:+width,height:+height,problems:own})
    await page.evaluate(()=>{
      const g=golf,r=g.round
      run(2.4);r.begin();run(.85);r.release(0,0);until('aim');run(2.4);g.draw()
      document.querySelector('#broadcast').style.display='none'
      run(2.5);g.draw();g.draw()
    })
    await page.screenshot({path:`${dir}/${String(hole).padStart(2,'0')}.png`,timeout:240000})
    await page.close()
    problems.push(...own.map(p=>hole+': '+p))
  }
  report(problems)
  await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
