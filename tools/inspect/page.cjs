// Shared by the scripts in this folder: a browser page with the game loaded.
const {chromium}=require('playwright')
const URL=process.env.URL||'http://127.0.0.1:5173/'
const args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']

exports.URL=URL
exports.launch=()=>chromium.launch({args,...(process.env.CHROMIUM&&{executablePath:process.env.CHROMIUM})})

// Opens a query such as `still&hole=7&seed=3&quality=high`. Page and shader
// errors go to `problems`.
exports.open=async(browser,query,{width=1280,height=720,scale=1,problems=[]}={})=>{
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:scale})
  page.on('pageerror',e=>problems.push(e.message))
  page.on('console',m=>{if(m.type()==='error')problems.push(m.text().replace(/\s+/g,' ').slice(0,400))})
  page.on('response',r=>{if(r.status()>=400)problems.push(r.status()+' '+r.url())})
  await page.goto(URL+'?'+query)
  // A module that fails to load would otherwise be waited for in vain.
  await Promise.race([
    page.waitForFunction('window.golf',null,{timeout:180000}),
    new Promise((_,no)=>page.once('pageerror',e=>no(e)))
  ])
  await page.waitForTimeout(1200)
  // Helpers for the code that runs in the page.
  await page.evaluate(()=>{
    window.run=seconds=>{for(let i=0;i<seconds*60;i++)golf.round.tick(1/60)}
    window.until=(state,limit=60)=>{let t=0;while(golf.round.state!==state&&t<limit){golf.round.tick(1/60);t+=1/60}return t}
    // The lens at a bearing in degrees from the aim, a distance in metres and
    // a rise as a share of it, looking at a bone.
    window.see=(actor,bone,bearing,distance,fov,lift=0,rise=.12,from=golf.round.aim)=>{
      const target=actor.bones[bone],p=golf.camera.position.clone()
      golf.draw();target.updateWorldMatrix(true,false);target.getWorldPosition(p);p.y+=lift
      const a=from+bearing*Math.PI/180,at=p.clone()
      at.x+=Math.sin(a)*distance;at.y+=rise*distance;at.z-=Math.cos(a)*distance
      golf.eye=lens=>{lens.position.copy(at);lens.up.set(0,1,0);lens.lookAt(p);lens.fov=fov;lens.updateProjectionMatrix();lens.updateMatrixWorld()}
    }
    window.bare=()=>{const s=document.createElement('style');s.textContent='#game>*:not(#course){display:none!important}';document.head.append(s)}
  })
  return page
}

exports.report=problems=>{
  console.log('problems',problems.length,problems.slice(0,8))
  if(problems.length)process.exitCode=1
}
