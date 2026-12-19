import * as T from 'three'
import { random } from '../game/course.js'
import { treeAtlas } from './treeAtlas.js'

// Coordinates follow the approach to the first pin, with positive v beyond
// the cup. This is also the local basis of the traps and the gallery ropes.
export const greenPoint=(c,u,v)=>[c.turn+.844*u+.537*v,c.length-.537*u+.844*v]

// The scattered trees along the drive yield to individually positioned
// stands where the adjoining fairway comes into view.
export const onFirstApproach=(x,d)=>d>334&&x>12 || d>235&&x>48 ||
  d>305&&x>28 || d>279&&d<295&&x>14

// The drive is flanked by a low saddle and four taller, isolated pines.
// Limit the broad background crowns to the contour of the saddle, so
// the opposite line of houses is visible looking back from the green.
export function firstRidge(c,tree){
  const {x,d,y,h}=tree
  const across=.844*(x-c.turn)-.537*(d-c.length)
  const along=.537*(x-c.turn)+.844*(d-c.length)
  if(d>236&&x<0&&h>20){
    tree.h*=.615
    tree.w*=.731
  }
  if(across<1||along> -42||d>253||d<71&&x<32)return
  const crest=.052+.006*Math.sin(d*.28)+.009*Math.cos(x*.147)
    -.01*Math.min(1,Math.max(0,(x-45)*.061))
  const limit=Math.max(2.24,crest*(8-along)-.78-y)
  if(limit>=h)return
  tree.w*=Math.sqrt(limit/h)
  tree.h=limit
}

// Surveyed trees on the first bank. The trunk positions stay fixed
// through the wedge, chip and reverse putt, including off-line shots.
export const bankTrees=[
  ['oak',17.03,275.6,10.46,15.52,{mature:true,light:.93,tint:1.36,slender:.86,density:74}],
  ['oak',34.53,293.84,6.12,6.48,{light:.48,tint:1.07,slender:.44,density:28}]
]

// The farther row includes the three pines that punctuate the gallery
// along the cart track and the oaks above the first right-hand trap.
export const galleryTrees=[
  ['pine',45.99,250.68,6.51,5.89,{light:.34,tint:1.07,density:31}],
  ['pine',53.93,245.63,6.21,6.19,{light:.37,tint:1.12,density:26}],
  ['pine',58.76,242.55,6.94,7.16,{light:.23,tint:1.01,density:29}],
  ['oak',64.31,264.55,5.48,8.14,{light:1.42,tint:1.13,density:52}],
  ['oak',70.2,258.3,4.12,8.6,{light:.63,tint:.89,density:32}],
  ['oak',-20.5,201.9,19.13,18.97,{light:.26,tint:1.02,density:28}],
  ['oak',-3.14,240.45,11.87,15.64,{light:.28,tint:1.07,density:34}],
  ['oak',60.25,255.15,5.29,9.17,{light:1.46,tint:1.15,density:37}],
  ['pine',27.41,229,9.05,14.3,{light:.79,tint:1.06,density:46}],
  ['pine',19.18,213.09,8.37,12.73,{light:.68,tint:.97,density:36}]
]

export function woodlandPlan(c){
  const rng=random(170833),trees=[]
  function add(x,d,h,w,tile,light,base=c.height(x,-d)){
    trees.push({x,d,h,w,tile,light,y:base})
  }
  function local(u,v,h,w,tile,light){
    add(...greenPoint(c,u,v),h,w,tile,light)
  }
  // Three uneven crowns above the ropes. The gap beyond these trees
  // reveals a second fairway when the camera climbs.
  add(86.3,279.7,11.42,9.31,4,.89)
  add(89.04,276.9,9.32,9.4,6,.85)
  add(80.19,265.14,13.93,10.7,5,.73)
  add(82.2,260,10.72,7.91,7,.82)
  for(let i=0;i<39;i++){
    const d=246+rng()*33,x=88+(d-246)*.72+rng()*16
    const h=6.2+rng()*4.1
    add(x,d,h,h*(.66+.4*rng()),4+i%4,.53+.29*rng())
  }
  // Keep the traps on the right of the neighbouring fairway clear.
  // A stand at the far bend peeks into the chip camera.
  for(let i=0;i<38;i++){
    const v=10+rng()*116,u=61+.25*v+rng()*16
    const h=6+rng()*5.4
    local(u,v,h,h*(.71+.33*rng()),4+i%4,.66+.3*rng())
  }
  local(88,130,11.28,10.7,6,.78)
  local(93,125,12.76,11,4,.77)
  local(108,145,13.25,12.07,7,.74)
  // The dark stand above the bank, with taller, scattered crowns behind
  // the roofs. Keep an opening around the two sunlit foreground oaks.
  add(3.9,293.7,12.01,13.21,4,.118)
  for(let i=0;i<38;i++){
    const v=-26+rng()*70,u=-50-13*rng()
    const h=8+rng()*8.34
    local(u,v,h,h*(.73+.48*rng()),i%8,.09+rng()*.21)
  }
  local(-46.2,29.8,28.17,15,6,.41)
  for(let i=0;i<34;i++){
    const v=-19+rng()*37,u=-27-3.26*rng()
    const h=3.63+rng()*3.08
    local(u,v,h,1.12*h,4+i%4,.062+.117*rng())
  }
  // The front edge of the wood is porous. Leave glimpses of the houses
  // and sunlit grass between the trunks.
  for(let i=0;i<63;i++){
    const v=40+rng()*66,u=-21-.26*(v-23)*rng()-13*rng()
    const h=6.53+5.52*rng()
    local(u,v,h,h*(.72+.61*rng()),i%8,.13+.56*rng())
  }
  for(let i=0;i<64;i++){
    const v=98+rng()*46,u=-79+99*rng()
    const h=5+4.31*rng()
    if(u>10&&u<17&&v<136)continue
    local(u,v,h,h*(.85+.5*rng()),i%8,.48+.56*rng())
  }
  local(26,119,10.5,9.33,1,.74)
  local(32,126,8.88,9.76,0,.68)
  local(-19.7,72,10.12,7.48,4,.44)
  local(-14.1,62,9.52,7.25,6,.53)
  for(let i=0;i<19;i++){
    const u=-39.25-10.1*rng(),v=-11+11*rng()
    const h=9.14+9.82*rng()
    local(u,v,h,h*(.69+.27*rng()),i%8,.044+.092*rng())
  }
  // Smaller trees on the verge screen the foundations of the houses.
  for(const [u,v] of [[-16,124],[14.6,148],[87,83],[105,179],[35,161]]){
    for(let i=0;i<13;i++){
      const x=(rng()-.5)*21
      const h=(Math.abs(x)<5?1.43:4.31)+2.47*rng()
      local(u+x,v-7.8-rng()*8.5,h,h*(.95+.38*rng()),4+i%4,.37+.28*rng())
    }
  }
  for(let i=0;i<55;i++){
    const v=56+rng()*82,u=-23+rng()*27
    const h=7.17+4.74*rng()
    local(u,v,h,h*(.64+.72*rng()),i%8,.31+.45*rng())
  }
  // The slope behind the clipped hedge is planted more loosely.
  for(let i=0;i<91;i++){
    const v=-14+46*rng(),u=-24-8*rng()+Math.min(8,Math.max(0,.5*(v-5)))
    const h=1.28+3.19*rng()
    local(u,v,h,h*(1.12+.62*rng()),4+i%4,.062+.104*rng())
  }
  for(let i=0;i<26;i++){
    const v=18+rng()*26,u=-28-6*rng()
    const h=5.88+4.92*rng()
    local(u,v,h,1.13*h,i%8,.059+.128*rng())
  }
  // At the limit of the ground mesh depth is supplied by smaller stands.
  for(let i=0;i<94;i++){
    const v=85+45*rng(),u=-116+86*rng()
    const h=6+6.2*rng()
    local(u,v,h,h*(.76+.36*rng()),i%8,.19+.3*rng())
  }
  // Wooded ridges beyond the extent of the playable ground. The lower
  // edge of each band overlaps the one in front of it at grazing angles.
  for(let row=0;row<5;row++){
    const n=123+row*15
    for(let i=0;i<n;i++){
      const v=206+row*16+17*rng()
      const u=-v+(2*v)*(i+rng())/n
      const peak=2.92-.045*u+1.37*Math.sin(u*.068)+.96*Math.cos(u*.124)
      const y=peak+2.2*rng()+(row-4)*1.19
      const h=11+7.3*rng()
      add(...greenPoint(c,u,v),h,h*(.72+.44*rng()),i%8,.21+.32*rng(),y-h)
    }
  }
  // A much more distant ridge, centred on the sky rather than on the
  // green. Its top edge falls away into the valley to the right.
  for(let row=0;row<5;row++){
    const n=239
    for(let i=0;i<n;i++){
      const v=508+row*18+19*rng()
      const u=v*(2*(i+rng())/n-1)
      const peak=.028*v-.045*u+1.71*Math.sin(u*.023)+.76*Math.cos(u*.085)
      const y=peak+3*rng()+(row-4)*3.38
      const h=18+11.66*rng()
      add(...greenPoint(c,u,v),h,h*(.64+.41*rng()),i%8,.19+.33*rng(),y-h)
    }
  }
  // The sunlit oak bank continues behind the spectators beyond the
  // green. Keep the general opening to the right of the cup clear.
  for(const tree of [
    [-22.96,25.78,8.40,9.08,0,.27],[-20.18,27.13,8.32,8.37,1,.37],
    [-17.87,28.58,8.86,8.11,2,.33],[-14.29,28.3,7.81,7.44,1,.22],
    [-12.98,29.86,8.43,9.94,0,.255],[-9.56,29.94,5.33,5.37,2,.21],
    [-15.76,30.54,8.34,7.99,0,.26],[-9.42,31.36,5.95,7.14,1,.29],
    [-7.73,31.44,6.07,7.17,3,.22]
  ])local(...tree)
  for(let j=0;j<25;j++){
    const u=-21+rng()*15,v=31.12+rng()*5.6
    const h=2.17+1.67*rng()
    local(u,v,h,h*(.91+.41*rng()),j%8,.12+.24*rng())
  }
  // A second line just below the skyline keeps the shaded lower
  // branches visible over the spectators as the camera drops behind the chip.
  for(let j=0;j<104;j++){
    const v=212+rng()*19,u=-53+(j+rng())*1.69
    if(u>20&&u<39)continue
    const h=7.66+3.31*rng()
    const high=2.66-.041*u+.78*Math.cos(.126*u)+1.24*rng()
    add(...greenPoint(c,u,v),h,h*(.87+.45*rng()),j%8,.33+.32*rng(),high-h)
  }
  // Two birches above the bend in the neighbouring fairway.
  local(90.3,141,16.75,14.26,3,.52)
  local(98,138,17.46,15.09,0,.45)
  return trees
}

// Join the outer edge to the distant trees. The downward view at the
// start of the ball chase can see through spaces between their trunks.
function woodlandFloor(scene,c){
  const positions=[],colors=[],indices=[]
  const rng=random(7039)
  const n=53
  for(let j=0;j<=9;j++){
    const d=c.length+126+20*j
    for(let i=0;i<=n;i++){
      const x=c.turn+8.2*(i-27)
      const edge=c.height(x,-c.length-132)
      const blend=Math.min(j*.26,1)
      const y=edge-.7+blend*(-16-edge+2.42*rng())
      positions.push(x,y,-d)
      const light=.55+.49*rng()
      colors.push(.022*light,.042*light,.012*light)
      if(i>0&&j>0){
        const k=j*(n+1)+i
        indices.push(k-n-2,k-n-1,k-1,k-1,k-n-1,k)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  scene.add(new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true})))
}

export function woodland(scene,c,shade){
  woodlandFloor(scene,c)
  const trees=woodlandPlan(c)
  for(const {x,d,h,w} of trees){
    if(d<c.length+72&&x<144)shade.shadow(x,-d,h,.48*w)
  }
  treeAtlas(scene,trees,{
    pin:{value:new T.Vector2(c.turn,-c.length)},
    chipExposure:scene.userData.chipExposure??{value:1}
  },`
      attribute vec2 tile;
      varying vec2 st, tileOrigin;
      varying vec3 tint;
      varying float haze;
      uniform vec2 pin;
      uniform float chipExposure;
      void main(){
        vec3 center=instanceMatrix[3].xyz;
        float approach=1.-smoothstep(18.,108.,distance(cameraPosition.xz,pin));
        float station=dot(center.xz-pin,vec2(.537,-.844));
        float descent=approach*smoothstep(.086,.175,viewMatrix[1].z)
          *(1.-smoothstep(4.,12.,cameraPosition.y));
        if(station>450.){
          // Register the skyline with the elevated and ground-level
          // views of the sky. All closer trees remain grounded.
          float ground=approach*(1.-smoothstep(.037,.142,viewMatrix[1].z));
          float slope=dot(center.xz-pin,vec2(.844,.537))/station;
          float bowl=1.-smoothstep(.12,.411,slope);
          float lift=.020*smoothstep(2.,13.,cameraPosition.y)-.023*approach
            +(.019+.016*bowl)*ground;
          float ridge=smoothstep(502.,573.,station);
          center.y+=cameraPosition.y+station*(lift+.057*descent*ridge);
        }
        vec3 eye=cameraPosition-center;
        vec3 right=normalize(vec3(eye.z,0.,-eye.x));
        vec3 world=center+right*position.x*instanceMatrix[0][0];
        world.y+=position.y*instanceMatrix[1][1];
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        st=uv;
        tileOrigin=tile;
        float exposure=approach*(.076+.924*chipExposure)*(1.-.61*smoothstep(4.,13.,cameraPosition.y));
        tint=instanceColor*(.77+.42*uv.y)*(.96+1.08*exposure);
        haze=smoothstep(80.,310.,length(eye))*(.072+.333*exposure+.051*descent);
      }`,
  new T.Vector3(.245,.328,.188))
}
