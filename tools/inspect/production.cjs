// URL=http://127.0.0.1:4173/ node production.cjs DIR
// Opens the built site once in a live round and once in the replay.
const fs=require('node:fs'),{launch,open,report}=require('./page.cjs')
;(async()=>{
  const [dir]=process.argv.slice(2)
  if(!dir)throw Error('production.cjs DIR')
  fs.mkdirSync(dir,{recursive:true})
  const browser=await launch(),problems=[]
  for(const [name,query] of [['live','still&hole=7&quality=medium'],['replay','still&frame=1469&quality=medium']]){
    const page=await open(browser,query,{width:960,height:540,problems})
    await page.waitForTimeout(5000)
    await page.screenshot({path:`${dir}/${name}.png`,timeout:240000})
    await page.close()
  }
  report(problems)
  await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
