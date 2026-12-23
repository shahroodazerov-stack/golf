// node around.cjs DIR HOLE...
// Each green from the approach and toward four sides, at television focal
// lengths. Shows the crowd and the buildings that a live round looks at.
const fs=require('node:fs'),{launch,open,report}=require('./page.cjs')
// name, across and along from the filmed pin, the same for the target, eye height, field of view
const views=[['a',0,-30,0,60,2,50],['b',0,-14,0,40,2.4,60],['c',-10,0,60,0,2.4,70],['d',10,0,-60,0,2.4,70],['e',0,14,0,-60,2.4,60]]
;(async()=>{
  const [dir,...holes]=process.argv.slice(2)
  if(!holes.length)throw Error('around.cjs DIR HOLE...')
  fs.mkdirSync(dir,{recursive:true})
  const browser=await launch(),problems=[]
  for(const hole of holes){
    const page=await open(browser,'still&seed=3&quality=high&hole='+hole,{width:640,height:360,problems})
    await page.evaluate(()=>{bare();run(1)})
    for(const [name,...view] of views){
      await page.evaluate(([dx,dd,tx,td,up,fov])=>{
        const c=golf.round.course,x=c.turn+dx,z=-(c.length+dd),y=c.height(x,z)+up
        golf.eye=k=>{k.position.set(x,y,z);k.up.set(0,1,0);k.lookAt(c.turn+tx,y+1,-(c.length+td));k.fov=fov;k.updateProjectionMatrix();k.updateMatrixWorld()}
        golf.draw();golf.draw()
      },view)
      await page.screenshot({path:`${dir}/${String(hole).padStart(2,'0')}${name}.png`,timeout:240000})
    }
    await page.close()
  }
  report(problems)
  await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
