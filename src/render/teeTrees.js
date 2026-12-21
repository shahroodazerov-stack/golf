import * as T from 'three'
import { random } from '../game/course.js'
import { texture } from './common.js'
import { canopy } from './canopy.js'

const tau=2*Math.PI
const v=(x,y,z)=>new T.Vector3(x,y,z)

// The bent oak by the tee markers is only a few metres from the golfer.
// Follow the trunk's grain through the forks. Each ring has a different
// cross section and shares normals with both its neighbours.
export function oakStem(root){
  const positions=[],normals=[],indices=[],uv=[],colors=[]
  const point=([x,y,d])=>root.clone().add(v(x,y,-d))
  function stem(path,shade,radial=13){
    const steps=(path.length-1)*4
    const curve=new T.CatmullRomCurve3(path.map(point))
    const axis=curve.getPoints(steps)
    const frames=curve.computeFrenetFrames(steps,false)
    let length=0
    for(let i=0;i<=steps;i++){
      const k=Math.min(path.length-2,Math.floor(i*.25))
      const radius=T.MathUtils.lerp(path[k][3],path[k+1][3],i*.25-k)
      if(i>0)length+=axis[i].distanceTo(axis[i-1])
      const ring=positions.length/3
      for(let j=0;j<=radial;j++){
        const a=tau*j/radial
        const furrow=.94+.056*Math.sin(5*a+length)+.062*Math.cos(3*a-.49*length)
        const n=frames.normals[i].clone().multiplyScalar(Math.cos(a))
          .addScaledVector(frames.binormals[i],Math.sin(a))
        const p=axis[i].clone().addScaledVector(n,radius*furrow)
        const light=shade*furrow*(.89+.11*Math.sin(length*7+a))
        positions.push(p.x,p.y,p.z)
        normals.push(n.x,n.y,n.z)
        colors.push(light,light*1.15,light*1.23)
        uv.push(j/radial,length*.68)
        if(i&&j){
          const b=ring+j,a=b-radial-1
          indices.push(a-1,a,b-1,b-1,a,b)
        }
      }
    }
  }
  const main=[
    [.09,-.27,0,.51],[0,.05,0,.392],[-.26,.64,-.03,.346],
    [-.56,1.62,.074,.287],[-.93,2.77,.38,.21],
    [-1.41,3.54,.8,.165],[-1.71,4.32,1.2,.123],
    [-1.94,5.56,1.82,.112],[-2.39,6.7,2.32,.063],[-2.47,8.12,2.55,.024]
  ]
  const rear=[
    [.23,-.23,.18,.306],[.41,.62,.28,.224],[.51,1.59,.41,.191],
    [.28,2.62,.53,.145],[.17,3.58,1.05,.114],
    [-.45,4.47,1.43,.086],[-.84,5.81,1.61,.048],[-1.3,7.64,1.49,.021]
  ]
  stem(main,1.06,19)
  stem(rear,1.43,16)
  stem([[.48,1.55,.39,.137],[.65,2.11,.28,.136],[-.3,2.74,.32,.102],
    [-1.5,3.69,.72,.07],[-2.29,4.18,1.01,.046],[-3.36,4.78,1.33,.021]],.77)
  stem([[-1.69,4.21,1.2,.083],[-2.25,4.82,1.35,.078],
    [-3.34,5.19,1.5,.047],[-4.14,5.7,1.6,.026]],.82)
  stem([[.16,3.59,1.06,.078],[.18,4.29,1.19,.071],[.67,5.36,1.52,.052],
    [.97,6.33,1.88,.034],[.96,7.19,2.14,.016]],.99)
  stem([[-.86,5.7,1.58,.044],[-1.53,5.42,1.59,.048],
    [-2.31,5.45,1.42,.033],[-3.17,5.17,1.33,.016]],.79)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  return geo
}

// Open fans of leaves on long laterals leave a view through the tree to
// the pale pine, the cart approach and the sky beyond the clubhouse.
function oakBranches(root,stand,rng){
  for(const [x,y,d,w,light] of [
    [-3.26,4.76,1.28,.71,.91],[-4.03,5.6,1.61,.82,1.13],
    [-2.2,5.29,1.72,.69,.66],[-.68,4.25,1.41,.72,.74],
    [-1.43,5.42,1.53,.81,.68],[.9,6.33,1.88,1.12,1.08],
    [-1.91,5.56,1.8,1.4,.67],[-2.42,6.7,2.31,1.61,1.15],
    [-2.48,8.12,2.57,1.51,1.04],[-.86,5.8,1.61,1.31,.82],
    [-1.3,7.62,1.5,1.52,1.25],[.9,7.15,2.11,1.79,.93]
  ]){
    const start=root.clone().add(v(x,y,-d))
    for(let j=0;j<9;j++){
      const a=tau*(j+rng()*.77)/9,span=w*(.64+.59*rng())
      const side=v(Math.sin(a),0,-Math.cos(a))
      const end=start.clone().add(v(span*Math.cos(a),w*(.05+.81*rng()),span*Math.sin(a)))
      const knee=start.clone().lerp(end,.49).addScaledVector(side,w*(rng()-.5)*.21)
      knee.y-=w*.119
      stand.bough(start,knee,.027*w,.48)
      stand.bough(knee,end,.018*w,.64)
      const shade=light*(.44+.72*rng())
      stand.spray(end,w*.49,w*.23,23,shade,1.07)
      for(let sign of [-1,1]){
        const p=knee.clone().lerp(end,.55).addScaledVector(side,sign*.231*w)
        p.y+=.21*w*rng()
        stand.bough(knee,p,.011*w,.62)
        stand.spray(p,.304*w,.18*w,8,shade*.73,.96)
      }
    }
  }
}

export function layeredPine(root,h,w,lower,stand,rng,sideLight=1){
  const trunk=t=>root.clone().add(v(w*(.042*t+.008*Math.sin(9*t)),t*h,.01*w*Math.sin(3.7*t)))
  const high=lower>.38
  let previous=trunk(-.016)
  for(let j=1;j<=13;j++){
    const next=trunk(j/13)
    stand.bough(previous,next,h*(.024-.018*j/13),high?.94:.21)
    previous=next
  }
  for(let j=0;j<10;j++){
    const q=j/10
    const t=lower+(.97-lower)*q
    for(let k=0;k<5;k++){
      const a=(j*.297+(k+.79*rng())/5)*tau
      const side=v(Math.sin(a),0,-Math.cos(a))
      const arm=v(Math.cos(a),.03+.19*rng(),Math.sin(a))
      const start=trunk(t+.026*rng())
      const len=w*(.25+.13*rng())*(1-(sideLight<0?.36:.75)*q)
      const end=start.clone().addScaledVector(arm,len)
      const elbow=start.clone().lerp(end,.57)
      elbow.y-=.024*h
      stand.bough(start,elbow,.0091*h*(1-q),.57)
      stand.bough(elbow,end,.0058*h*(1-q),.33)
      const light=high?.37+.43*q:.061+.19*q
      const glow=light*(1.01-.52*sideLight*arm.x+.32*arm.z+.29*rng())*(sideLight<0?2.56:1)
      for(let s of [-1,0,1]){
        const tip=elbow.clone().lerp(end,s===0?1.13:.58).addScaledVector(side,.24*s*len)
        tip.y+=h*(.003+.029*rng())
        const open=sideLight<0
        stand.spray(tip,w*(.117-.037*q),h*(open?.043:.066),open?13:18,glow,open?1.04:1.12)
      }
    }
  }
  stand.spray(trunk(.963),.088*w,.075*h,45,high?.74:.32,1.07)
}

export const teeStand=[
  ['pine',-16.76,29.94,8.46,8.73,.116],
  ['pine',9.22,23.41,9.69,6.21,.529],
  ['sycamore',6.88,36.42,8.09,5.81],['sycamore',10.99,39.93,7.25,6.3],
  ['sycamore',7.27,44.37,8.42,6.89],['sycamore',8.39,56.36,9.26,7.17],
  ['oak',-18.31,41.07,5.35,7.86,.35],['oak',-17.17,52.71,5.84,7.4,.28],
  ['oak',-15.09,61.21,4.41,5.88,.29],['oak',12.52,23.6,4.21,5.88,.71]
]

export function teeTrees(scene,c){
  const pos=(x,d)=>v(x,c.height(x,-d),-d)
  const stand=canopy(73841),rng=random(105631)
  const root=pos(7,7.8)
  const stem=new T.Mesh(oakStem(root),new T.MeshLambertMaterial({
    map:texture('bark.webp'),vertexColors:true
  }))
  stem.castShadow=stem.receiveShadow=true
  scene.add(stem)
  oakBranches(root,stand,rng)
  for(const [type,x,d,h,w,param] of teeStand){
    const base=pos(x,d)
    if(type==='pine')layeredPine(base,h,w,param,stand,rng)
    else if(type==='sycamore')stand.sycamore(base,h,w)
    else stand.oak(base,h,w,{light:param,density:34})
  }
  // Sunlit privet closely follows the outside of the cart kerb.
  for(let d=7.77;d<30;d+=.29){
    const x=c.path(d)+c.pathRadius(d)+1.24+rng()*.42
    const base=pos(x,d)
    base.y+=.48+rng()*.28
    stand.spray(base,.814,.56+.2*rng(),68,.52+.46*rng(),1.49)
  }
  const {wood,crown}=stand.finish(scene,{clip:.3,shadow:true})
  wood.material.color.setRGB(.87,1.2,1.58)
  crown.material.color.setRGB(.83,.88,.93)
}
