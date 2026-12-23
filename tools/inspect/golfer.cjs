// node golfer.cjs DIR SET [hole] [quality]
// Close pictures of the player. SET is body, hands, collar, top or caddie.
const fs=require('node:fs'),{launch,open,report}=require('./page.cjs')
// name: bone, bearing, distance, field of view, lift, rise
const sets={
  body:{a:['torso',60,2.6,38,.05],b:['head',40,.9,34,-.08],c:['head',-150,1.1,34,-.12],d:['handR',70,.8,30],e:['handL',20,.8,30,0,.3],f:['torso',150,2.6,38,.05]},
  hands:{a:['handL',10,.8,13,.02,.3],b:['handL',60,.8,13,.02,-.12],c:['handL',-45,.8,13,.02,-.12],d:['handR',60,.8,13,0,-.12],e:['handR',100,.8,13,0,.1],f:['handR',-40,.8,13,0,-.12]},
  collar:{a:['neck',60,.9,22,.02,.1],b:['neck',0,.9,24,.02,-.05],c:['neck',-150,.9,24,.02,.2],d:['neck',150,.9,24,.02,.4],e:['upperL',40,.9,22,-.05,.1],f:['torso',40,.9,24,-.1,.1]},
  top:{a:['handL',60,.9,17,0,-.12],b:['handL',170,.9,17,0,-.12],c:['handR',-60,.9,17,0,-.12],d:['neck',60,.9,24,0,-.12]},
  caddie:{a:['torso',20,2.6,40],b:['neck',30,.9,24],c:['handR',30,.8,20],d:['handL',-30,.8,20]}
}
;(async()=>{
  const [dir,set,hole='3',quality='high']=process.argv.slice(2),views=sets[set]
  if(!views)throw Error('golfer.cjs DIR '+Object.keys(sets).join('|')+' [hole] [quality]')
  fs.mkdirSync(dir,{recursive:true})
  const browser=await launch(),problems=[],caddie=set==='caddie'
  // The caddie is on the first tee two seconds into the replay.
  const page=await open(browser,caddie?`still&replay&quality=${quality}`:`still&hole=${hole}&seed=4&quality=${quality}`,{width:900,height:900,problems})
  await page.evaluate(set=>{
    bare()
    if(set==='caddie'){
      golf.seek(120);golf.draw()
      const root=golf.scene.children.find(o=>o.isGroup&&o.children.some(c=>c.isSkinnedMesh&&c.material.customProgramCacheKey().startsWith('caddie-shirt')))
      window.subject={root,bones:Object.fromEntries(root.children.filter(c=>c.isBone).map(c=>[c.name,c]))}
    }else{
      window.subject=golf.golfer
      run(1)
      if(set==='top'){golf.round.begin();run(.86)}
    }
  },set)
  for(const [name,view] of Object.entries(views)){
    await page.evaluate(([[bone,bearing,distance,fov,lift=0,rise=.12],caddie])=>{
      see(subject,bone,bearing,distance,fov,lift,rise,caddie?subject.root.rotation.y+Math.PI:golf.round.aim)
      golf.draw();golf.draw()
    },[view,caddie])
    await page.screenshot({path:`${dir}/${name}.png`,timeout:240000})
  }
  report(problems)
  await browser.close()
})().catch(e=>{console.error(e);process.exit(1)})
