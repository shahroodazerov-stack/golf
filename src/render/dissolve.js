import {smooth} from '../game/physics.js'

// Each overlap uses a still from the outgoing 3D scene. Capture it once,
// even when entering by seek. No external images or media are involved.
const cuts=[[292,305],[920,930],[1686,1695],[2124,2137],[2485,2498],[3622,3632],[5315,5328],[5701,5712],[6040,6051],[6129,6144],[7114,7125],[8010,8023],
  [8634,8649],[9247,9258],[9723,9734],[10151,10162],[10376,10389],[11320,11331],[11536,11548],[12569,12581],[13111,13124],[13362,13374],[13751,13762],[14848,14860],[15238,15250],[15435,15448],[16053,16066],[16621,16634],[17209,17221],[17704,17716],
  [17752,17764],[18818,18831],[19607,19620],[20162,20175],[20546,20559],[20635,20647],[21918,21931],[22374,22387],
  [22729,22741],[23607,23620],[24143,24157],[24422,24434],[24719,24731],
  [24783,24794],[25622,25634],[25852,25864],[27572,27584],[28048,28060],[28474,28487],[28625,28638],
  [29890,29902],[30445,30458],[31018,31030],[31296,31309],[31609,31622],
  [31744,31756],[32724,32736],[33444,33456],[34053,34066],
  [34227,34238],[35201,35213],[35693,35706],[36128,36141],[36372,36384],
  [37222,37235],[37694,37706],
  [39507,39520],[40126,40139],[40544,40557],[40859,40871],[40913,40927],[41520,41533]]
export class Dissolve {
  constructor(source){
    this.source=source
    this.layer=document.createElement('canvas')
    this.layer.id='dissolve'
    this.layer.hidden=true
    source.after(this.layer)
    this.ctx=this.layer.getContext('2d',{alpha:false})
  }
  update(replay,render){
    const frame=replay.frame
    const overlap=cuts.find(([start,end])=>frame>=start&&frame<end)
    const canvas=this.layer,source=this.source
    canvas.hidden=!overlap
    if(!overlap)return
    const [start,end]=overlap
    if(this.key!==start||source.width!==canvas.width||source.height!==canvas.height){
      canvas.width=source.width
      canvas.height=source.height
      replay.seek(start-1)
      render(false)
      this.ctx.drawImage(source,0,0)
      replay.seek(frame)
      this.key=start
    }
    canvas.style.filter=start===41520?'blur('+source.clientHeight*.009+'px) brightness(.49)':''
    canvas.style.opacity=1-smooth(start,end,frame)
  }
}
