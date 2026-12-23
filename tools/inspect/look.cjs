// node look.cjs DIR QUERY NAME:CODE...
// Runs each piece of code in the page, then draws and saves DIR/NAME.png. A
// name that starts with _ runs without a picture. The code sees g (window.golf)
// and r (the round), run(seconds), until(state), see(...) and bare().
const fs=require('node:fs'),{launch,open,report}=require('./page.cjs')
;(async()=>{
  const [dir,query,...steps]=process.argv.slice(2)
  if(!steps.length)throw Error('look.cjs DIR QUERY NAME:CODE...')
  fs.mkdirSync(dir,{recursive:true})
  const [width,height]=(process.env.SIZE||'1280x720').split('x').map(Number)
  const browser=await launch(),problems=[]
  const page=await open(browser,'still&'+query,{width,height,scale:+(process.env.SCALE||1),problems})
  for(const step of steps){
    const i=step.indexOf(':'),name=step.slice(0,i)
    const value=await page.evaluate(async code=>{
      const g=window.golf,r=g.round
      const value=await eval('(async()=>{'+code+'})()')
      g.draw();g.draw()
      return value===undefined?null:JSON.stringify(value)
    },step.slice(i+1)).catch(e=>'ERROR '+e.message)
    if(value)console.log(name,String(value).slice(0,800))
    if(name[0]!=='_')await page.screenshot({path:`${dir}/${name}.png`,timeout:240000})
  }
  report(problems)
  await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
