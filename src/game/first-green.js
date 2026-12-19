import { CatmullRomCurve3, Vector3 } from 'three'
import { clamp, smooth } from './physics.js'

// Across and along the approach, in metres from the pin. The outlines
// are closed splines. Sample them at even arc lengths and cache a narrow
// band of signed distances for ball contacts and mesh construction.
function outline(stations, margin) {
  const curve=new CatmullRomCurve3(stations.map(([x,z])=>new Vector3(x,0,z)),true)
  const points=curve.getSpacedPoints(Math.ceil(curve.getLength()/.22))
  const resolution=8
  const left=Math.floor(Math.min(...points.map(p=>p.x))-margin)
  const low=Math.floor(Math.min(...points.map(p=>p.z))-margin)
  const width=Math.ceil(Math.max(...points.map(p=>p.x))+margin-left)*resolution+1
  const height=Math.ceil(Math.max(...points.map(p=>p.z))+margin-low)*resolution+1
  const field=new Float32Array(width*height).fill(margin*margin)
  for(let i=1;i<points.length;i++){
    const a=points[i-1], b=points[i]
    const dx=b.x-a.x,dz=b.z-a.z,inv=1/(dx*dx+dz*dz)
    const x0=Math.ceil((Math.min(a.x,b.x)-margin-left)*resolution)
    const x1=Math.floor((Math.max(a.x,b.x)+margin-left)*resolution)
    const z0=Math.ceil((Math.min(a.z,b.z)-margin-low)*resolution)
    const z1=Math.floor((Math.max(a.z,b.z)+margin-low)*resolution)
    for(let row=z0;row<=z1;row++){
      const v=low+row/resolution-a.z
      for(let col=x0;col<=x1;col++){
        const u=left+col/resolution-a.x
        const t=clamp((u*dx+v*dz)*inv)
        const index=row*width+col
        field[index]=Math.min(field[index],(u-t*dx)**2+(v-t*dz)**2)
      }
    }
  }
  for(let row=0;row<height;row++){
    const z=low+row/resolution, crossings=[]
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i]
      if((a.z>z)!==(b.z>z))crossings.push(a.x+(b.x-a.x)*(z-a.z)/(b.z-a.z))
    }
    crossings.sort((a,b)=>a-b)
    let next=0
    for(let col=0;col<width;col++){
      while(crossings[next]<=left+col/resolution)next++
      const index=row*width+col
      field[index]=Math.sqrt(field[index])*(next%2?-1:1)
    }
  }
  return (x,z)=>{
    const u=(x-left)*resolution,v=(z-low)*resolution
    if(u<0||u>=width-1||v<0||v>=height-1)return margin
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*width+i
    return (1-b)*((1-a)*field[k]+a*field[k+1])+b*((1-a)*field[k+width]+a*field[k+width+1])
  }
}

const green=outline([
  [-3.44,-14.21],[-6.32,-13.16],[-9.42,-10.02],[-11.33,-6.8],[-11.22,-3.76],
  [-9.46,.84],[-8.13,5.24],[-7,9.57],[-5.22,12.51],[-2.43,14.22],
  [1.1,14.57],[3.94,13.2],[5.3,10.46],[5.5,6.87],[5.02,2.19],
  [4.2,-2.5],[3.22,-6.62],[2.06,-10.14],[1.23,-12.36],[.53,-13.32]
],8)

export function firstGreen(x,z) {
  const distance=green(x,z)
  // Keep the surveyed grade across the front collar where the wedge
  // checks, rolls down through the fringe and comes to rest.
  if(x< -4.9||x>2.3||z> -6||z< -24)return distance
  const u=(x+2)/10.3,v=(z+.65)/13.26
  const front=(Math.hypot(u+.17*v,v)+.065*Math.sin(4*u+1)*Math.sin(4*v)-1)*11
  const blend=Math.max(smooth(-.12,-4.9,x),smooth(.69,2.3,x),smooth(-10,-6,z),smooth(-19,-24,z))
  return front+(distance-front)*blend
}

export function firstApproach(x,z,putting,ground,edge){
  if(z>22){
    // The adjacent hole descends gently toward the inland tree line.
    const valley=-3.44-.041*z+.34*Math.cos(.092*x+.047*z)+.21*Math.sin(.153*z-.038*x)
    const field=smooth(22,46,z)*smooth(-10,24,x)*smooth(135,106,x)
    ground+=(valley-ground)*field
  }
  // Right of the approach the turf slopes down to the gallery ropes.
  // The oak and the smaller tree in front stand on the opposite bank.
  const right=smooth(1.7,11,x)
  const lane=-.14-1.95*smooth(-98,-21,z)
  const ropes=-1.065-1.18*smooth(-72,-40,z)-.16*smooth(-43,-23,z)
  const bank=(2.2+2.31*smooth(-24,-49,z))*smooth(-2.6,-19.4,x)
  const drive=lane+(ropes-lane)*right+bank+.79*smooth(22,45,x)
  const entry=smooth(-103+33*(1-right),-87+38*(1-right),z)
  const width=smooth(62,37,Math.abs(x))
  const run=entry*width*smooth(-15,-28,z)
  ground+=(drive-ground)*run

  // The back of the putting surface is higher and narrower. A shelf
  // under the long left bunker tapers away behind the pin.
  const back=smooth(4,15,z)
  const left=smooth(-1.8,-9.8,x)
  // The return putt grid shows a fall to the right of the approach.
  // Ease into it above the wedge rollback on the front collar. The
  // extra grade flattens where the steeper side banks take over.
  const line=clamp(x,-2,1)
  const tilt=.0225*(line+Math.tanh(x-line))*smooth(-9,-4,z)*smooth(16,5,z)*smooth(10,5.5,Math.abs(x))
  const green=putting+.34*back+.12*left-.088*smooth(1.1,5.8,x)-tilt
  const shoulder=(.66+1.64*smooth(4,-16,z))*smooth(-3,-12,x)
  const fall=(.4+1.27*smooth(-18,1,z))*smooth(4.6,17,x)
  const rear=smooth(9,20,z)*(.5+.84*smooth(2,9,x)+.3*smooth(-4,-11,x))
  const surround=green+(shoulder-fall-rear)*smooth(0,4,edge)+1.31*smooth(22,46,x)*smooth(-11,-24,z)
  const approach=smooth(-33,-23,z)*smooth(36,22,z)*width
  const centre=smooth(.96,4,Math.abs(x))
  const blend=Math.max(centre,smooth(-11,-6,z),smooth(-16,-24,z))
  // The roofs behind the oak sit on higher ground. Leave the foot of
  // the bank and the fairway trap in front at their surveyed elevation.
  const ridge=smooth(-23.5,-37,x)*smooth(-72,-48,x)*smooth(-82,-69,z)*smooth(-22,-41,z)
  return ground+(surround-ground)*approach*blend+2.61*ridge
}

// The sand follows the upslope of the bank, then hooks behind the
// green. The other two traps leave a narrow ribbon of turf between them.
const left=outline([
  [-7.91,19.43],[-8.82,20.12],[-12.13,17.19],[-13.15,11.36],[-14.31,9.89],
  [-13.59,6.54],[-16.26,7.91],[-16.69,4.86],[-17.25,4.23],[-16.63,-.01],
  [-18.96,-.79],[-19.58,-2.68],[-19.33,-6.19],[-18,-8.63],[-17.42,-10.34],
  [-18.43,-14.79],[-17.98,-16.78],[-15.88,-19.74],[-15.5,-20.5],[-15.04,-23.42],
  [-14.47,-24.16],[-13.76,-24.53],[-12.56,-24.61],[-10.98,-23.7],[-10.22,-22.17],
  [-9.92,-19.94],[-10.39,-17.69],[-11.63,-16.27],[-13.15,-15.02],[-13.36,-14.13],
  [-13.47,-10.08],[-14.48,-7.08],[-14.86,-6.75],[-15.33,-4.9],[-13.38,-1.56],
  [-12.8,.51],[-12.06,1.41],[-12.19,2.03],[-12.75,2.25],[-12.7,2.82],[-10.44,5.35],
  [-10.2,7.55],[-11.14,8.61],[-11.03,9.84],[-8.16,17.34]
],2.5)
const right=outline([
  [6.78,6.14],[5.81,.87],[6.1,-1.41],[6.33,-3.62],[7.81,-5.93],[9.64,-7.03],
  [11.46,-7.29],[13.71,-7.15],[14.95,-6.11],[15.46,-3.62],[13.69,-1.43],
  [13.91,-.25],[15.39,3.23],[14.96,6.57],[14,7.72],[12.52,7],[8.63,7.72],[7.46,7.21]
],2.5)
const front=outline([
  [4.51,-6.91],[3.52,-11.5],[3.59,-13.58],[4.26,-16.35],[5.43,-17.76],
  [7.17,-18.76],[8.28,-19.91],[9.21,-20.53],[10.08,-20.57],[10.48,-20.22],
  [10.9,-18.84],[10.93,-17.42],[11.66,-16.35],[13.31,-14.88],[13.94,-13.33],
  [13.76,-12.27],[13.12,-11.46],[11.63,-10.78],[9.5,-10.24],[8.66,-9.57],
  [7.92,-7.97],[6.26,-6.17],[5.53,-5.98]
],2.5)

export function firstSand(x,z) {
  return x<0?left(x,z):Math.min(right(x,z),front(x,z))
}

export function firstLip(d) {
  return .16*smooth(.24,-.22,d)+.54*smooth(.05,-1.9,d)
    -.055*smooth(1.2,.18,Math.abs(d-.28))
}

// The two mower passes converge at the front of the green. A positive
// distance gives the first cut and then the long rough outside it.
export function firstCut(x,z,original){
  const left=-9.8+1.62*smooth(-87,-33,z)-1.38*smooth(-32,-10,z)
  const right=2.73+5.61*smooth(-108,-61,z)-6.44*smooth(-39,-11,z)
  const fairway=Math.max(left-x,x-right,z+5)
  const start=-114+25*smooth(0,-10,x)
  return original+(fairway-original)*smooth(start,start+9,z)
}
