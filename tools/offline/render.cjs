const {chromium}=require('playwright')
const fs=require('node:fs')
const out=process.argv[2],start=Number(process.argv[3]),end=Number(process.argv[4])
const url=process.env.URL||'http://127.0.0.1:5173/'
const step=Number(process.env.STEP||1)
if(!out || !(end>start) || !(step>0))throw Error('render.cjs directory start end')
fs.mkdirSync(out,{recursive:true})
const report=out+'/timing.csv'
if(!fs.existsSync(report))fs.writeFileSync(report,'frame,ms,hole,strokes,score,events,phase,calls,triangles\n')
;(async()=>{
 let failures=0,n=start
 while(n<end){
   while(n<end&&fs.existsSync(out+'/'+n+'.jpg'))n+=step
   if(n>=end)break
   const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-background-timer-throttling']})
   try{
     const page=await browser.newPage({viewport:{width:640,height:360}})
     let problem
     page.on('pageerror',e=>problem=e)
     page.on('console',m=>{if(m.type()==='error')problem=new Error(m.text())})
     await page.goto(url+'?still&frame='+n)
     await page.waitForFunction(()=>window.golf?.seek,{},{timeout:90000})
     const count=Math.min(n+1800*step,end)
     for(;n<count;n+=step){
       if(fs.existsSync(out+'/'+n+'.jpg'))continue
       const t=Date.now()
       const info=await page.evaluate(f=>{
         const game=window.golf
         game.seek(f)
         if(game.replay.frame!==f)throw new Error('Outside replay at '+f)
         const r=game.round,metrics=game.renderer.info.render
         return [r.hole,r.strokes,r.score,r.history.length,r.state,metrics.calls,metrics.triangles]
       },n)
       const buffer=await page.screenshot({type:'jpeg',quality:95,timeout:90000})
       if(problem)throw problem
       fs.writeFileSync(out+'/'+n+'.tmp',buffer)
       fs.renameSync(out+'/'+n+'.tmp',out+'/'+n+'.jpg')
       fs.appendFileSync(report,[n,Date.now()-t,...info].join(',')+'\n')
       failures=0
       if(!(n%150))console.log(n,Date.now()-t)
     }
   }catch(e){
     console.error(n,e)
     if(++failures>=4)throw e
   }finally{await browser.close()}
 }
})().catch(err=>{console.error(err);process.exitCode=1})
