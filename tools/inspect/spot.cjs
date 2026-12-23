// node spot.cjs OUT.png HOLE X UP Z  TX TUP TZ [fov] [quality] [w] [h]
// One picture from any place on a hole. UP and TUP are metres over the ground
// there, X and Z the coordinates of the course (the green is towards -z).
// Several places: put them in a file as lines `NAME HOLE X UP Z TX TUP TZ fov`
// and call node spot.cjs @FILE DIR [quality] [w] [h].
const fs=require('node:fs'),{launch,open,report}=require('./page.cjs')
;(async()=>{
  let [first,...rest]=process.argv.slice(2),jobs,quality,w,h
  if(first[0]==='@'){
    const [dir,...size]=rest
    fs.mkdirSync(dir,{recursive:true})
    jobs=fs.readFileSync(first.slice(1),'utf8').split('\n').map(l=>l.trim()).filter(l=>l&&l[0]!=='#').map(l=>{const [name,...v]=l.split(/\s+/);return {path:`${dir}/${name}.png`,v:v.map(Number)}})
    ;[quality='high',w=1280,h=720]=size
  }else{
    jobs=[{path:first,v:rest.slice(0,8).map(Number)}]
    ;[quality='high',w=1280,h=720]=rest.slice(8)
  }
  const browser=await launch(),problems=[]
  let page,hole
  for(const {path,v} of jobs){
    const [n,x,up,z,tx,tup,tz,fov=40]=v
    if(n!==hole){
      await page?.close()
      page=await open(browser,`still&hole=${n}&seed=4&quality=${quality}`,{width:+w,height:+h,problems})
      await page.evaluate(()=>{bare();run(1)})
      hole=n
    }
    await page.evaluate(([x,up,z,tx,tup,tz,fov])=>{
      const c=golf.round.course,y=(a,b)=>{const g=c.height(a,b);return Number.isFinite(g)?g:0}
      golf.eye=lens=>{lens.position.set(x,y(x,z)+up,z);lens.up.set(0,1,0);lens.lookAt(tx,y(tx,tz)+tup,tz);lens.fov=fov;lens.updateProjectionMatrix();lens.updateMatrixWorld()}
      golf.draw();golf.draw()
    },[x,up,z,tx,tup,tz,fov])
    await page.screenshot({path,timeout:240000})
  }
  report(problems)
  await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
