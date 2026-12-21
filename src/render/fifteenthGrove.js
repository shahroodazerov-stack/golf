import * as T from 'three'
import { random } from '../game/course.js'
import { smooth } from '../game/physics.js'
import { canopy } from './canopy.js'
import { treeAtlas } from './treeAtlas.js'
import { fifteenthHouses } from './fifteenthHouses.js'

// The hollow at the far left of the green opens onto a wooded ridge.
// Preserve the old tree variants along the tee and the two outer margins.
export const aboveFifteenth=(x,d)=>d>392&&x<78&&x> -173 ||
  d>40&&d<111&&x>0&&x<19

// A break between the two stands leaves the entire driving line clear.
export const sycamores=[
  [34.28,112.81,13.52,10.73],[27.69,113.24,12.86,8.94],
  [25.83,110.04,12.41,9.83],[21.4,124.93,14.96,9.77],
  [23.04,-21.9,24.77,18.35],[16.74,-17.08,26.45,18.41],
  [10.94,-21.46,25.63,17.88],
  [41.38,119.2,17.24,14.28]
]

export function fifteenthTrees(c){
  const rng=random(11419),trees=[]
  function add(x,d,h,w,tile,light){
    trees.push({x,d,h,w,tile,light,y:c.height(x,-d)})
  }
  // Beyond the villas the actual slope is modulated by taller trees
  // towards the scoring tower. Use the height at each trunk, including
  // along the part of the ridge beyond the edge of the playing surface.
  for(let row=0;row<6;row++){
    const n=66+row*8
    for(let j=0;j<n;j++){
      const d=431+row*16+rng()*19
      const x=-143+(j+rng())*226/n
      const toward=(x-c.turn)/(d-c.length)
      const valley=smooth(-.54,-.197,toward)
      const ridge=smooth(-.13,.43,toward)
      const peak=-4.32+(.015+.05*valley+.035*ridge)*(d-c.length)
        +.42*Math.sin(x*.311)+rng()*.96
      const h=Math.max(2.03,peak-c.height(x,-d))
      const light=.43+.4*rng()
      add(x,d,h,h*(.76+.56*rng()),j%8,light)
    }
  }
  // A sunlit silver crown and a narrow cypress stand out from the
  // darker oaks at either side of the white scoring tower.
  for(const spec of [
    [-42.07,411.1,6.92,7.16,1,.145],[-56.47,444,8.36,6.14,7,.47],
    [-51.21,453,6.89,7.71,6,.71],[-37.9,443.7,8.7,7.11,0,.68],
    [-27.33,427.5,10.18,6.35,4,.59],[-24.52,429.6,10.24,6.9,2,.52],
    [-20.7,413.6,10.45,6.93,3,.74],[-20.13,431.2,12.37,7.7,0,.59],
    [-14.8,427,12.17,4.53,5,.49],[-13.08,414.2,8.34,5.98,2,.82],
    [-8.48,422.3,11.89,7.91,1,.31],[-3.69,414,14.32,3.46,7,.31],
    [1.65,420,9.76,8.37,0,.32],[3.83,416.8,11.48,7.82,2,.26],
    [10.27,421,15.64,11.45,0,.29],[17.07,416,15.45,12.84,6,.34],
    [23.17,402,14.16,14.12,0,.28],[38.8,410,17.54,13.53,4,.34],
    [16.93,411.13,12.38,10.27,3,.19],[8.06,418,12.98,9.73,1,.175],
    [12.26,423.19,15.8,10.19,3,.28],[27.29,413,14.47,12.38,6,.31],
    [-11.32,422.61,9.76,7.36,1,.26],[-41.95,446,8.03,8.13,4,.46]
  ])add(...spec)
  for(let j=0;j<65;j++){
    const x=-49+75*rng()
    const d=399.56+2.73*rng()+.063*(x+15)
    if(Math.abs(x+2)<2)continue
    const h=1.39+2.29*rng()
    add(x,d,h,h*(1+.47*rng()),4+j%4,.145+.235*rng())
  }
  // A group of mature trees at the right of the landing area
  // screens the cart path from the tee. The two shorter trees to
  // the left of the green frame the upper edge of the grandstand.
  add(17.45,283.36,14.49,14.13,5,.32)
  add(14.58,287.76,15.4,12.09,3,.31)
  add(22.1,276.9,14.51,17.03,6,.24)
  add(-28.7,387.6,5.33,7.4,3,.39)
  add(-31.07,386,4.91,6.2,1,.25)
  // Behind the tee the slope rises again to a dark line of pines.
  for(let row=0;row<5;row++){
    for(let j=0;j<42;j++){
      const x=-88+(j+rng())*224/42
      const d=-54-row*15-24*rng()
      const h=25+rng()*11+row*.72
      add(x,d,h,h*(.69+.42*rng()),j%8,.21+.26*rng())
    }
  }
  // Low growth between the cart track and the scattered sycamores.
  for(let j=0;j<72;j++){
    const d=109+44*rng(),x=c.path(d)-2.38-2.7*rng()
    const h=.49+.62*rng()
    add(x,d,h,h*(1.12+.54*rng()),j%8,.42+.27*rng())
  }
  for(let j=0;j<29;j++){
    const d=157+6.82*rng(),x=c.path(d)-1.97-3.38*rng()
    const h=1.92+.96*rng()
    add(x,d,h,h*(.99+.62*rng()),4+j%4,.23+.32*rng())
  }
  add(28.38,153.36,1.52,1.98,3,.26)
  add(28.74,150.44,1.41,2.11,4,.38)
  add(28.19,146.04,1.36,1.79,7,.32)
  add(7.23,-24.32,7.37,7.28,1,.23)
  add(13.65,-14.61,7.64,8.19,3,.19)
  add(18.13,-25.65,9.71,11.24,5,.34)
  add(25.84,-23.08,8.44,8.4,0,.29)
  // Tall crowns bracket the tee vista. Keep the trunks beyond
  // each edge of the downhill fairway and short of the cart path.
  for(const [x,d,h,w,tile] of [
    [-11.42,78,11.36,19.05,2],[-14.4,76.1,11.74,10.42,4],
    [-16.28,59.7,9.35,10.2,0],[-12.42,50.9,7.7,8.7,6],
    [6.34,83.1,10.37,16.8,0],[12.26,93.52,10.7,7.95,2],
    [10.49,65.56,7.38,7.84,4],[11.36,74.3,8.7,7.11,3],
    [15.3,54.4,8.6,8.12,7],[14.26,61.13,9.21,7.6,0],
    [13.17,50.44,8.43,8.67,1],
    [-13.95,91.4,10.52,17.1,6],[8.61,98.51,11.57,17.6,4],
    [5.64,77.45,9.41,16.81,6],[-11.24,66,8.86,15.1,0],
    [-27.33,469,16.73,14.5,3],
    [-48.7,243.11,16.03,6.75,5],[-47.66,255.42,15.92,7.21,2],
    [-54.12,289.56,17.42,10.54,0]
  ])add(x,d,h,w,tile,x< -40?.224:.145)
  return trees
}

export function fifteenthGrove(scene,c,shade){
  fifteenthHouses(scene,c)
  const trees=fifteenthTrees(c)
  treeAtlas(scene,trees,{},`
    attribute vec2 tile;
    varying vec2 st, tileOrigin;
    varying vec3 tint;
    varying float haze;
    void main(){
      vec3 center=instanceMatrix[3].xyz;
      vec3 eye=cameraPosition-center;
      vec3 right=normalize(vec3(eye.z,0.,-eye.x));
      vec3 world=center+right*position.x*instanceMatrix[0][0];
      world.y+=position.y*instanceMatrix[1][1];
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      st=uv;
      tileOrigin=tile;
      float distant=smoothstep(51.,177.,length(eye));
      float backlit=smoothstep(.5,.89,normalize(eye).z);
      float warm=backlit*(1.-distant);
      tint=instanceColor*(.79+.28*uv.y)*vec3(1.12+.27*warm,1.21-.125*warm,1.56+.28*warm)*(1.57-.44*backlit);
      haze=(.019+.086*distant)*(.43+.57*backlit)+.101*warm*smoothstep(.31,.96,instanceColor.g);
    }`,new T.Vector3(.184,.207,.12))

  const near=canopy(17702)
  for(const [x,d,h,w] of sycamores){
    near.sycamore(new T.Vector3(x,c.height(x,-d),-d),h,w)
    if(d>0)shade.shadow(x,-d,h,w*.42)
  }
  for(const [x,d,h,w] of [[16.68,263.88,15.73,9.47],[21.61,261.18,16.14,8.6]]){
    near.pine(new T.Vector3(x,c.height(x,-d),-d),h,w,{density:37,light:.54,tint:1.06})
    shade.shadow(x,-d,h,w*.48)
  }
  const {wood,crown}=near.finish(scene,{shadow:false,clip:.27})
  wood.material.color.setRGB(.84,1.13,1.19)
  crown.material.fog=false
  crown.material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      diffuseColor.rgb=diffuseColor.rgb*vec3(.73,.76,.86)+vec3(.044,.053,.009);
    `)
  }
}
