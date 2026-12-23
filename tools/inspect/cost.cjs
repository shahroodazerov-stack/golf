// node cost.cjs QUALITY HOLE...
// Draw calls, triangles and script time per frame at address, in the backswing
// and in flight, then the functions that take the most script time. The window
// is tiny, so the software rasteriser hardly counts. Says nothing about a GPU.
const {launch,open,report}=require('./page.cjs')
const FRAMES=24
;(async()=>{
  const [quality,...holes]=process.argv.slice(2)
  if(!holes.length)throw Error('cost.cjs QUALITY HOLE...')
  const browser=await launch(),problems=[],total={}
  for(const hole of holes){
    const page=await open(browser,`still&hole=${hole}&seed=3&quality=${quality}`,{width:160,height:90,problems})
    const session=await page.context().newCDPSession(page)
    await session.send('Profiler.enable')
    await session.send('Profiler.setSamplingInterval',{interval:200})
    const measure=async(name,code)=>{
      await page.evaluate(code)
      await page.evaluate(()=>{for(let i=0;i<4;i++)golf.draw()})
      await session.send('Profiler.start')
      const res=await page.evaluate(n=>{
        const g=golf,r=g.round,info=g.renderer.info,gl=g.renderer.getContext(),pixel=new Uint8Array(4)
        const auto=info.autoReset
        info.autoReset=false
        let draw=0,tick=0,calls=0,triangles=0,worst=0
        for(let i=0;i<n;i++){
          let t=performance.now();r.tick(1/60);tick+=performance.now()-t
          info.reset();t=performance.now();g.draw()
          const d=performance.now()-t
          draw+=d;worst=Math.max(worst,d);calls+=info.render.calls;triangles+=info.render.triangles
          // Wait for the frame, so that the next one starts from rest.
          gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
        }
        info.autoReset=auto
        return {state:r.state,draw:+(draw/n).toFixed(2),worst:+worst.toFixed(1),tick:+(tick/n).toFixed(2),calls:Math.round(calls/n),thousandTriangles:Math.round(triangles/n/1000),programs:info.programs.length,textures:info.memory.textures,geometries:info.memory.geometries}
      },FRAMES)
      const {profile}=await session.send('Profiler.stop'),byId=Object.fromEntries(profile.nodes.map(x=>[x.id,x]))
      profile.samples.forEach((id,i)=>{
        const f=byId[id].callFrame,key=f.functionName+' '+f.url.split('/').pop().split('?')[0]+':'+f.lineNumber
        total[key]=(total[key]??0)+profile.timeDeltas[i]/1000/FRAMES
      })
      console.log(hole,name.padEnd(7),JSON.stringify(res))
    }
    await measure('aim','run(1)')
    await measure('charge','golf.round.begin();golf.round.stick=true;golf.round.draw(.4)')
    await measure('flight',"golf.round.release(0,0);until('flight',15);run(1)")
    await page.close()
  }
  const n=holes.length*3
  console.log(Object.entries(total).filter(([k])=>!/^\((idle|program)/.test(k)).sort((a,b)=>b[1]-a[1]).slice(0,28).map(([k,v])=>(v/n).toFixed(3)+' ms '+k).join('\n'))
  report(problems)
  await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
