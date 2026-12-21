import * as T from 'three'
import { texture } from './common.js'
import { canopy } from './canopy.js'
import { greenPoint, bankTrees, galleryTrees } from './woodland.js'
import { teeTrees, layeredPine } from './teeTrees.js'
import { firstHouses } from './firstHouses.js'
import { smooth } from '../game/physics.js'
import { random,secondPoint } from '../game/course.js'

// Three-dimensional foreground trunks and leaf clusters complement distant
// Cycles tree renders. Keep the nearby trees in world space during camera moves.
export function foreground(scene,c,model){
  // Keep the drive's existing branch pattern independent of the tee.
  const randomize=random(c.number===1?565576401:c.number*39617)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(model.v,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(model.uv,2))
  geo.setIndex(model.f)
  geo.computeVertexNormals()
  const bark=texture('trunk.webp')
  bark.flipY=false
  const trunks=[],sprigs=[]
  const dummy=new T.Object3D()
  function bush(x,y,z,width,h,count){
    for(let j=0;j<count;j++){
      const angle=randomize()*Math.PI*2,u=randomize()*2-1
      const r=Math.sqrt(1-u*u)*(.52+.49*randomize())
      const dx=Math.cos(angle)*r, dz=Math.sin(angle)*r
      const length=Math.sqrt(width*h)*(.29+.29*randomize())
      dummy.position.set(x+dx*width,y+u*h*.94,z+dz*width)
      dummy.rotation.set(randomize()*.84+.32,angle,randomize()*2-1,'YXZ')
      const size=c.number===17?length*.765:length
      dummy.scale.set(size*.98,size*1.4,1)
      dummy.updateMatrix()
      sprigs.push([dummy.matrix.clone(),.29+.44*randomize()+.32*u-.41*dx])
    }
  }
  function tree(x,d,height,yaw){
    if(c.shore(x,d)<2)return
    const y=c.height(x,-d)-.09
    dummy.position.set(x,y,-d)
    dummy.rotation.set(0,yaw,0)
    dummy.scale.setScalar(height/4.46)
    dummy.updateMatrix()
    const matrix=dummy.matrix.clone()
    trunks.push(matrix)
    for(let j=0;j<19;j++){
      const p=new T.Vector3(randomize()*1.9-.88,2+2.0*randomize(),randomize()*2.76-.71).applyMatrix4(matrix)
      const w=(.075+.078*randomize())*height
      bush(p.x,p.y,p.z,w*1.44,w*.87,98)
    }
  }
  if(c.number===17){
    for(let i=0;i<39;i++){
      const d=6.71+.681*i,x=-8.74-.69*randomize()
      const w=1.31+.31*randomize(),h=1.083+.217*randomize()+.016*d
      bush(x,c.height(x,-d)+.634,-d,w,h,296)
    }
    for(let i=0;i<12;i++){
      const x=-14.78+.431*i,d=51.61+.61*randomize()
      bush(x,c.height(x,-d)+.96,-d,1.58,1.76,192)
    }
    for(let i=0;i<32;i++){
      const x=-30.27-.391*i,d=92.4+3.51*randomize()
      bush(x,c.height(x,-d)+.469,-d,1.15,1.16+1.2*randomize(),87)
    }
    // Low scrub follows the beach side of the sand, leaving the
    // bunker and the playable tongue of fairway in front unobstructed.
    for(let j=0;j<96;j++){
      const x=-27.84-.64*randomize(),d=c.length-1.11-.248*j
      if(c.sand(x,d)<.47||c.shore(x,d)<.8)continue
      const h=(.257+.23*randomize())*(1.-.47*smooth(4.,11.,c.length-d))
      bush(x,c.height(x,-d)+.96*h,-d,.459,h,112)
    }
  }
  if(c.number===5){
    tree(-17.1,29,7.9,-.93)
    tree(5.43,c.length+17,11.2,.9)
    tree(-8.74,c.length+13.2,8.8,2.49)
    for(let d=6;d<32;d+=.58){
      const x=-4.7-.043*d
      bush(x,c.height(x,-d)+.3,-d,.94,.54+randomize()*.48,79)
    }
    for(let j=0;j<53;j++){
      const d=c.length-14+j*.65,x=9.95+randomize()*.72
      if(c.sand(x,d)<1.2)continue
      bush(x,c.height(x,-d)+.36,-d,.85,.44+randomize()*.51,69)
    }
    for(let i=0;i<21;i++){
      const x=-9+randomize()*16.45,d=c.length+14.6+randomize()*2
      bush(x,c.height(x,-d)+.62,-d,1.56,1.46+randomize(),124)
    }
  }
  if(c.number===6){
    for(let d=10;d<65;d+=6.2)tree(8.9+.16*d,d,6.5+randomize()*2.9,randomize()*2)
    for(let d=9;d<33;d+=.78){
      const x=6.21+randomize()*.56
      bush(x,c.height(x,-d)+.54,-d,.88,.78,104)
    }
  }
  if(c.number===11){
    tree(c.turn+3.68,c.length-29,14.52,-.67)
    tree(c.turn+24.73,c.length-21,9.65,1.71)
    tree(c.turn+22.6,c.length+5.01,12.26,.41)
    for(let i=0;i<31;i++){
      const x=c.turn+1.3+randomize()*17,d=c.length-26+randomize()*3.5
      bush(x,c.height(x,-d)+1.74,-d,2.56,1.63+randomize()*1.29,129)
    }
  }
  if(c.number===16){
    for(const [x,d,h] of [[-6.6,5.1,7.4],[-17.4,54.1,14.9],[-22.4,149,14.6],
      [54.83,377.3,12.2],[25.1,367.82,7.9],[24.3,361,9.6],[26.6,353.2,8.12],[61.7,327.3,8.2],[58.4,312.3,7.1],[48.8,317.7,13.9],
      [12.5,336,12.1],[13.24,351,9.7],[9.9,358.1,11.1],[23.1,384,16.4],[73,347.2,14.13],
      [67.8,392,10.2],[76.2,389,12.54],[83.2,390,16.2],[59.6,402.5,11.1],[45.4,405.7,14]]){
      tree(x,d,h,randomize()*3.14)
    }
  }
  if(c.number===15){
    for(const [x,d,h] of [[13.93,24.3,11.63],[-14.27,37.41,5.55],[16,63,6.74],[-25.67,116,13.74],
      [14.6,250,10.19],[-31.11,212,14.72],[21.5,275,15.3],[-41.3,277,14.27],
      [22,349,8.66],[19.63,371,9.8]]){
      tree(x,d,h,randomize()*3.14)
    }
  }
  if(c.number===14){
    for(const [x,d,h] of [[9.16,28,8.86],[3.26,43,10.3],[16,238,10.3],[29,254,14.2],
      [161,388,11.4],[118.4,380.33,10.58],[100,366,12.67],[96.5,450,10.82],[151,417,9.26],
      [152,500,10.43],[168,501,9.7],[181,492,10.39],[189,488,13.8]]){
      tree(x,d,h,randomize()*3.14)
    }
    // Low bushes and clumps beneath the house windows.
    for(const [x,d,dx,dd,n] of [[129,390,.86,.44,31],[10,224,.2,.85,42]]){
      for(let i=0;i<n;i++){
        const px=x+dx*i+randomize()*.78,pd=d+dd*i+.88*randomize()
        const w=.69+randomize()*.77
        bush(px,c.height(px,-pd)+.58,-pd,w,w*.77,61)
      }
    }
    for(let i=0;i<37;i++){
      const x=149+i*1.13,d=494-.46*(x-149)+1.3*randomize()
      bush(x,c.height(x,-d)+.19,-d,.94,.41+.19*randomize(),24)
    }
  }
  if(c.number===13){
    tree(-6.28,15.01,7.81,.19)
    tree(-8.45,20.43,9.77,-.56)
    tree(-5.39,26.21,9.64,-.92)
    tree(-4.74,48.09,8.39,-1.57)
    tree(13.19,47.2,7.73,.73)
    tree(10.41,63.1,7.95,-.62)
    tree(c.turn-10.12,c.length+22.61,5.67,-1.42)
    tree(c.turn-5.29,c.length+26.21,6.61,1.01)
    tree(c.turn+19.81,c.length+23.22,12.16,.24)
    tree(c.turn+29.44,c.length+15.26,16.14,-.42)
    for(let i=0;i<28;i++){
      const x=c.turn+4.25+randomize()*10.6,d=c.length+24+randomize()*2.1
      bush(x,c.height(x,-d)+.4,-d,1.21,1.04+randomize()*.42,79)
    }
  }
  if(c.number===12){
    tree(-17.3,28,5.3,1.2)
    tree(18.4,42,5.4,-.4)
    tree(-13.7,c.length+19.8,5.21,-.47)
  }
  if((!c.coast&&c.number!==11&&c.number!==12&&c.number!==13&&c.number!==14&&c.number!==15&&c.number!==16)||c.number===4){
    if(c.number!==1&&c.number!==3){
      tree(10.9,11,13.5,-1.19)
      tree(14.1,19,14.7,-.4)
      tree(9.3,32,10.6,2.45)
      tree(-19.9,34,9.3,.86)
    }
    if(c.number===3){
      tree(14.9,13.6,11.71,-.41)
      tree(17.2,21,7.89,1.36)
      tree(13.5,35,6.7,.82)
      tree(c.turn+21,c.length+6.2,10.14,-1.93)
      tree(c.turn+24,c.length+8.2,9.29,-.31)
    }
    if(c.number===2){
      tree(6.93,7.62,8.1,.87)
      tree(7.81,10.42,9,1.43)
      tree(8.66,14.7,12,-.21)
      tree(10.5,22,10,-.94)
      for(const [u,v,h,yaw] of [[-32,29,13,1.14],[-29,-9,9,-.42],[-34,4,8.9,1.7],[5,-34,6.8,.51]]){
        const [dx,dd]=secondPoint(u,v)
        tree(c.turn+dx,c.length+dd,h,yaw)
      }
    }
    if(c.number===1){
      // The crown ends just short of the sunlit wedge stance.
      tree(-19.8,214.5,10.7,-.4)
      tree(20.6,209.4,7.21,.9)
      tree(-5.5,261.1,11.3,1.16)
      tree(-12.7,247.2,10.85,.58)
      tree(.16,285.19,7.31,-1.2)
      for(let i=0;i<28;i++){
        const x=-4.3+randomize()*6,d=271.42+randomize()*2.7
        bush(x,c.height(x,-d)+.61,-d,.52+randomize()*.85,.72+randomize()*.85,95)
      }
      tree(17.5,92,19.8,1.57)
      tree(20.4,111,18.65,-.51)
      tree(16.6,141,16.15,2.42)
      tree(16.01,174,13.81,.7)
    }else tree(-18.3,43,10,.55)
    if(c.number!==4&&c.number!==1)for(let d=6;d<=24;d+=.62){
      const x=(c.number===2?5.4+.18*d:c.path(d)+2.15)+randomize()*.35
      if(c.shore(x,d)>2)bush(x,c.height(x,-d)+.34,-d,.75,.49+randomize()*.43,94)
    }
  }
  // The tee, drive and dogleg never all fit in the shadow frustum.
  // Keep them separate so an approach need not redraw the tee canopy.
  const groups=items=>{
    if(c.number!==1)return [items]
    const zones=[[],[],[]]
    for(const item of items){
      const d=-(item.elements??item[0].elements)[14]
      zones[d<58?0:d<199?1:2].push(item)
    }
    return zones.filter(group=>group.length)
  }
  const barkMat=new T.MeshLambertMaterial({map:bark})
  for(const group of groups(trunks)){
    const wood=new T.InstancedMesh(geo,barkMat,group.length)
    group.forEach((m,i)=>{
      wood.setMatrixAt(i,m)
      if(c.number===1&&m.elements[14]>-200)wood.setColorAt(i,new T.Color().setRGB(2.49,2.79,2.41))
    })
    wood.castShadow=wood.receiveShadow=true
    scene.add(wood)
  }
  const leafMat=new T.MeshLambertMaterial({map:texture('oak.webp',true,false),side:T.DoubleSide,alphaTest:.37})
  leafMat.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <defaultnormal_vertex>',`
      #include <defaultnormal_vertex>
      transformedNormal=mat3(viewMatrix)*normalize(vec3(-.55,.77,.2)+.57*mat3(instanceMatrix)*objectNormal);
    `)
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal*=faceDirection;
    `)
  }
  const leafPlane=new T.PlaneGeometry(1,1)
  for(const group of groups(sprigs)){
    const leaves=new T.InstancedMesh(leafPlane,leafMat,group.length)
    const shade=new T.Color()
    group.forEach(([m,l],i)=>{
      leaves.setMatrixAt(i,m)
      if(c.number===17){
        const z=m.elements[14],top=m.elements[13]-.014*z
        const split=.39+.67*smooth(-.85,.41,Math.sin(z*1.34+.578+1.2*top))
        const light=(.743-.284*l)*(.41+.832*smooth(.06,1.63,top))*split
        if(z< -120){
          const intensity=(.19+.33*l)*(.91+1.66*randomize())
          leaves.setColorAt(i,shade.setRGB(7.81*intensity,8.76*intensity,1.78*intensity))
        }else if(z< -48)leaves.setColorAt(i,shade.setRGB(5.92*light,5.03*light,2.82*light))
        else leaves.setColorAt(i,shade.setRGB(19.2*light,14.12*light,9.9*light))
      }else if(c.number===1&&m.elements[14]>-55&&m.elements[13]>1.28){
        const light=.045+.69*Math.max(.03,l)
        leaves.setColorAt(i,shade.setRGB(.49*light,.57*light,.41*light))
      }else if(c.number===1&&m.elements[12]>7&&m.elements[14]<-78&&m.elements[14]>-221){
        const light=.074+.43*Math.max(.01,l)
        leaves.setColorAt(i,shade.setRGB(.86*light,.88*light,.69*light))
      }else leaves.setColorAt(i,shade.setRGB(.54*l,.51*l,.38*l))
    })
    leaves.castShadow=true
    scene.add(leaves)
  }
  if(c.number===3){
    const pos=(x,d)=>new T.Vector3(x,c.height(x,-d),-d)
    const corner=canopy(33104)
    // The low limbs of the mature pine are pruned above head height
    // so the golfer can play from the rough beneath the crown.
    corner.pine(pos(-31.96,151),35.4,29.25,{light:.78,density:49,clear:.216})
    corner.oak(pos(-31.66,185),13.4,17.8,{light:.89,tint:1.15,density:41})
    corner.sycamore(pos(-39.11,195.7),17.1,20.91)
    corner.sycamore(pos(-45.44,199),15.3,17.27)
    corner.oak(pos(-49.6,201.3),10.35,15.7,{light:.64,tint:1.08,density:34})
    corner.oak(pos(-26.97,177.4),10.75,15.82,{light:.66,tint:1.16,density:25})
    corner.sycamore(pos(-70.1,229.9),7.4,12.2)
    corner.sycamore(pos(-72.5,235.1),7.1,11.7)
    corner.pine(pos(-77.4,243.1),11.8,16.6,{light:.74,density:27})
    const {wood,crown}=corner.finish(scene,{clip:.25,shadow:false})
    wood.material.color.setRGB(1.27,1.51,1.92)
    // Open the shadow side to cool skylight under the sunlit tips.
    crown.material.color.setRGB(.67,.74,1.11)
    const leaf=new T.Color()
    for(let i=0;i<crown.count;i++){
      crown.getColorAt(i,leaf)
      leaf.r+=.047
      leaf.g+=.061
      leaf.b+=.018
      crown.setColorAt(i,leaf)
    }
    const tee=canopy(202031),rng=random(7115)
    layeredPine(pos(-7.66,15.75),9.88,10.71,.087,tee,rng,-1)
    tee.oak(pos(-6.21,23.6),3.31,5.61,{light:.72,density:36})
    tee.oak(pos(-6.57,32.34),3.67,5.36,{light:.75,density:38})
    for(let d=14.81;d<37;d+=.4){
      const root=pos(-5.86-rng()*.47,d)
      root.y+=.315+rng()*.16
      tee.spray(root,.86,.47,56,.41+.27*rng(),1.24)
    }
    tee.finish(scene,{clip:.28,shadow:false})
  }
  if(c.number===14){
    const pos=(x,d)=>new T.Vector3(x,c.height(x,-d)-.068,-d)
    const stand=canopy(14305),rng=random(7481)
    layeredPine(pos(.97,61),11.1,11.46,.184,stand,rng,-.84)
    layeredPine(pos(84.26,354.8),15.58,16.2,.147,stand,rng,.95)
    stand.oak(pos(114.36,384.78),11.96,13.1,{light:1.15,density:34})
    stand.oak(pos(134.66,399.15),8.39,9.1,{light:1.13,density:31})
    for(const [x,d,h] of [[140.32,394.8,2.68],[151.43,402.25,2.31],[127.8,388.7,3.24]]){
      stand.oak(pos(x,d),h,h*.9,{light:.98,density:21})
    }
    stand.finish(scene,{clip:.29,shadow:false})
  }
  if(c.number===16){
    const pos=(x,d)=>new T.Vector3(x,c.height(x,-d),-d)
    const corner=canopy(16889)
    // Shallow fans of needles on the low limbs above the rough.
    const pine=pos(6.91,316.5),limbs=random(2317)
    const core=t=>pine.clone().add(new T.Vector3(.028*t,t,-.011*t))
    const tau=Math.PI*2
    for(let j=0;j<12;j++){
      corner.bough(core(j-.12),core(j+1),.319-.022*j,.161)
      if(j<1)continue
      for(let i=0;i<6;i++){
        const a=tau*(i/6+.297*j+.093*limbs())
        const side=new T.Vector3(-Math.sin(a),0,Math.cos(a))
        const start=core(1.17+.915*j+.18*limbs())
        const arm=new T.Vector3(Math.cos(a),.06+.11*limbs(),Math.sin(a))
        const len=(5.79-.4*j)*(.67+.62*limbs())
        const tip=start.clone().addScaledVector(arm,len)
        const knee=start.clone().lerp(tip,.48)
        knee.y-=.33
        const thick=.032+.009*len
        corner.bough(start,knee,thick,.18)
        corner.bough(knee,tip,.57*thick,.24)
        const glow=(.088+.033*j)*(.81+.55*arm.x+.27*arm.z+.34*limbs())
        for(let k=-2;k<=2;k++){
          const fan=knee.clone().lerp(tip,1.06-.36*Math.abs(k)).addScaledVector(side,.121*k*len)
          fan.y+=.15*limbs()
          corner.spray(fan,1.1+.11*len,.191+.162*limbs(),20,glow,1.12)
        }
      }
    }
    const grove=random(8643)
    for(let i=0;i<10;i++){
      const root=pos(-56+4.73*i+2.4*grove(),292+1.88*i+8.9*grove())
      const h=9.57+5.92*grove()
      layeredPine(root,h,7.4+2.7*grove(),.319+.056*grove(),corner,grove,-.95)
    }
    corner.oak(pos(-12.76,322),9.5,15.2,{light:1.32,tint:1.04,density:37})
    corner.sycamore(pos(-9.1,323),10.24,13.2)
    layeredPine(pos(57.1,273),13.1,15.7,.15,corner,grove,-.85)
    layeredPine(pos(50.2,294),17.2,19.6,.17,corner,grove,-.82)
    corner.sycamore(pos(-21.8,311),11.78,14.6)
    layeredPine(pos(38.1,289.3),13.17,14.6,.17,corner,grove)
    layeredPine(pos(46.2,304.9),17.17,21.7,.21,corner,grove)
    const {wood,crown}=corner.finish(scene,{clip:.216,shadow:false})
    wood.material.color.setRGB(1.7,1.85,2.1)
    crown.material.color.setRGB(.93,1.03,1.2)
  }
  if(c.number===1){
    teeTrees(scene,c)
    approachTrees(scene,c)
  }
}

function approachTrees(scene,c){
  const pos=(x,d)=>new T.Vector3(x,c.height(x,-d),-d)
  const local=(u,v)=>pos(...greenPoint(c,u,v))
  firstHouses(scene,c)
  const bank=canopy(92764)
  const plant=([species,x,d,h,w,options])=>bank[species](pos(x,d),h,w,options)
  bankTrees.forEach(plant)
  // Two oaks screen the tiled houses. The fork in the nearer trunk
  // and its low branches frame the reverse camera looking up the bank.
  bank.forkedOak(pos(30,312.35))
  bank.oak(pos(23,304.28),7.31,7.67,{light:.33,tint:1.04,density:48})
  const shrubs=random(57401)
  for(let i=0;i<9;i++){
    const root=pos(21.44+2.3*shrubs(),302.75+4.16*shrubs())
    root.y+=1.11
    bank.spray(root,1.39,1.61,59,.24,.94)
  }
  for(let i=0;i<7;i++){
    const root=pos(31.65+2.11*shrubs(),303.55+2.47*shrubs())
    root.y+=.78
    bank.spray(root,.96,1.21,69,.073,.89)
  }
  galleryTrees.forEach(plant)
  // The turf shader already casts the broad shadow across the front lip.
  bank.finish(scene,{clip:.32,shadow:false})

  const hedge=canopy(8101)
  const rng=random(33611)
  // Leave a maintenance strip between the hedge and the winding left lip.
  const line=[[-23,-18],[-21,-12],[-22.46,-3],[-19.8,7.7],[-17,11],[-16.6,17.5],[-16.43,23.1]]
  for(let i=1;i<line.length;i++){
    const [a,b]=line[i-1],[x,y]=line[i]
    const count=Math.ceil(Math.hypot(x-a,y-b)/.69)
    for(let j=0;j<count;j++){
      for(let row=0;row<2;row++){
        const t=(j+rng())/count
        const root=local(a+(x-a)*t-1.4*row-rng()*.48,b+(y-b)*t)
        const height=.65+.39*rng()+row*.37
        root.y+=height*.82
        hedge.spray(root,.88+.29*rng(),height,46,.012+.019*rng(),.81)
      }
    }
  }
  hedge.oak(local(-20.08,27.56),6.59,9.82,{light:1.41,tint:1.41,density:75})
  hedge.oak(local(-16.6,32),7.98,10.9,{light:1.52,tint:.86,density:68})
  hedge.pine(local(-11.65,31.1),5.31,4.18,{light:1.31,tint:.98,density:58})
  hedge.finish(scene)
}

// The telephoto lens behind the cup resolves individual blades at the edge
// of the first cut. Anchor each patch to the same surface the player walks on.
export function greenRough(scene,course){
  roughPatch(scene,course,false)
  if(course.number===16)roughPatch(scene,course,true)
}

function roughPatch(scene,course,bank){
  const rng=random(bank?1618:6118)
  const positions=[],colors=[],indices=[]
  const front=course.number===12
  const count=bank?7200:8500
  for(let i=0;i<count;i++){
    const x=bank?1.25+8.5*rng():course.pin.x+(front?-8+16*rng():-4.2+7.8*rng())
    const z=bank?-297.65-8.7*rng():course.pin.z+(front?7.4+3.53*rng():-4.54-9.32*rng())
    const h=course.height(x,z)
    const nx=(course.height(x+.04,z)-h)*25,nz=(course.height(x,z+.04)-h)*25
    const green=course.green(x,-z)
    if(green<(front?.28:1.25)||course.sand(x,-z)<.1)continue
    // Feather the sides of the rough around the sixth chip.
    // The iron camera can see both ends of this patch at once.
    const fringe=bank ?
      smooth(4.25,2.52,Math.abs(x-5.5))*smooth(4.35,2.55,Math.abs(z+302))*smooth(.05,2.2,course.cut(x,-z)) :
      course.number===6 ? smooth(3.9,1.9,Math.abs(x-course.pin.x+.3))*smooth(4.66,2.9,Math.abs(z-course.pin.z+9.2)) : 1
    const length=bank?fringe*(.041+.023*rng()):fringe*Math.min(1,front?(green-.28)*1.88:(green-1.25)/1.1)*(.067+.031*rng())
    if(bank&&length<.009)continue
    const azimuth=rng()*6.283
    const light=bank?.414+.46*smooth(300.3,297.8,-z-.13*x+.21*Math.sin(.9*x)):1
    for(let j=0;j<(bank?12:15);j++){
      const a=rng()*6.283,r=Math.sqrt(rng())*.103
      const u=r*Math.cos(a),v=r*Math.sin(a)
      const y=h+u*nx+v*nz-.013
      const blade=length*(.54+.46*rng())
      const lean=blade*(.12+.38*rng()),w=.0035+.0047*rng()
      const dx=w*Math.cos(3*a),dz=w*Math.sin(3*a)
      const tipX=x+u+lean*Math.cos(azimuth+a*.26),tipZ=z+v+lean*Math.sin(azimuth+a*.26)
      const index=positions.length/3
      positions.push(x+u-dx,y,z+v-dz,x+u+dx,y,z+v+dz,tipX,y+blade,tipZ)
      const sun=light*(.74+rng()*.75),tint=.68+rng()*.48
      for(const k of [.26,.46,1.39])colors.push(.085*sun*tint*k,.143*sun*k,.019*sun*k)
      indices.push(index,index+1,index+2)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  const normals=new Float32Array(positions.length)
  for(let j=1;j<normals.length;j+=3)normals[j]=1
  geometry.setAttribute('normal',new T.BufferAttribute(normals,3))
  const grass=new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  if(course.number===6)grass.material.emissive.setRGB(.015,.019,.004)
  grass.receiveShadow=true
  if(bank){
    // The blades in the shade receive soft light from the surrounding
    // grass. Drop this detail when it no longer fills a pixel.
    grass.material.emissive.setRGB(.012,.021,.005)
    grass.material.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float range=distance(cameraPosition,(modelMatrix*vec4(position,1.)).xyz);
        transformed.y-=.061*smoothstep(8.,16.,range);
      `)
    }
    const detail=new T.LOD()
    detail.position.set(5.5,course.height(5.5,-302),-302)
    geometry.translate(-detail.position.x,-detail.position.y,-detail.position.z)
    detail.addLevel(grass,0)
    detail.addLevel(new T.Object3D(),24)
    scene.add(detail)
  }else scene.add(grass)
}
