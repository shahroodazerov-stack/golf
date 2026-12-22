import * as T from 'three'
import { random } from '../game/course.js'
import { texture } from './common.js'
import { sky, skyLookup } from './sky.js'

// The bay is a sum of wind waves in two tiles, evaluated on the GPU for the
// time on the clock, over a long swell that runs through the mesh. A map of
// the shore from above tells the water where it shoals, breaks and washes
// around the rocks.
const WAVES=36
export const tiles=Object.freeze([{size:89,low:2,high:21},{size:10.7,low:2,high:26}])

// Wave vectors are whole numbers of turns per tile, so the pattern repeats
// without a seam. Every octave carries the same share of the slope, as in
// the equilibrium range of a wind sea.
export function spectrum(tile,bearing,variance,seed){
  const rand=random(seed),waves=[]
  while(waves.length<WAVES){
    const n=tile.low*(tile.high/tile.low)**rand()
    // Most energy travels within forty degrees of the wind.
    const spread=(rand()+rand()+rand()-1.5)*1.25
    const a=bearing+spread
    const x=Math.round(n*Math.cos(a)),z=Math.round(n*Math.sin(a))
    if(!x&&!z)continue
    const kx=2*Math.PI*x/tile.size,kz=2*Math.PI*z/tile.size,k=Math.hypot(kx,kz)
    // The mean square slope of the exponential profile is .1076.
    const slope=Math.sqrt(variance/WAVES/.1076)
    waves.push({kx,kz,amplitude:slope/k,phase:rand()*2*Math.PI,omega:Math.sqrt(9.81*k+7.3e-5*k**3)})
  }
  return waves
}

const waveShader=/* glsl */`
  varying vec2 at;
  uniform vec4 waves[${WAVES}];
  uniform vec2 beat[${WAVES}];
  uniform float size,time;
  void main(){
    vec2 p=at*size;
    vec3 sum=vec3(0.);
    float pinch=0.;
    for(int i=0;i<${WAVES};i++){
      vec4 w=waves[i];
      float turn=dot(w.xy,p)-beat[i].y*time+beat[i].x;
      float crest=exp(sin(turn)-1.);
      sum.z+=w.z*(crest-.466);
      sum.xy+=w.xy*w.z*cos(turn)*crest;
      pinch+=length(w.xy)*w.z*(crest-.466);
    }
    gl_FragColor=vec4(sum,pinch);
  }`

// Lace of old foam: the walls between bubbles at three sizes.
const laceShader=/* glsl */`
  varying vec2 at;
  vec2 hash(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
  float walls(vec2 p,float n){
    p*=n;
    vec2 i=floor(p),f=p-i;
    float a=9.,b=9.;
    for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){
      vec2 o=vec2(x,y),d=o+hash(mod(i+o,n))*.92-f;
      float l=dot(d,d);
      if(l<a){b=a;a=l;}else b=min(b,l);
    }
    return sqrt(b)-sqrt(a);
  }
  void main(){
    float a=walls(at+.018*sin(at.yx*12.566),9.),b=walls(at+.3,23.),c=walls(at+.7,51.);
    float lace=(1.-smoothstep(.0,.34,a))*.62+(1.-smoothstep(0.,.42,b))*.5+(1.-smoothstep(0.,.5,c))*.36;
    gl_FragColor=vec4(lace*.72,1.-a,1.-b,1.);
  }`

const pass='varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}'
let screen=null,lace=null,camera=null
function draw(renderer,material,target){
  if(!screen){
    camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
    screen=new T.Mesh(new T.PlaneGeometry(2,2),material)
    screen.frustumCulled=false
  }
  screen.material=material
  const output=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate
  renderer.shadowMap.autoUpdate=false
  renderer.setRenderTarget(target)
  renderer.render(screen,camera)
  renderer.setRenderTarget(output)
  renderer.shadowMap.autoUpdate=shadows
}

// A disc of rings around the lens. The outer rings reach the true horizon.
export function disc(rings=150,spokes=224){
  const position=new Float32Array((rings+1)*spokes*3),index=[]
  for(let j=0;j<=rings;j++){
    const t=j/rings
    const r=j===rings?30000:2.2*Math.pow(1700,t**1.12)*t+.4*j
    for(let i=0;i<spokes;i++){
      const a=(i+.5*(j%2))/spokes*2*Math.PI
      position.set([r*Math.cos(a),0,r*Math.sin(a)],(j*spokes+i)*3)
      if(j===rings)continue
      const next=(i+1)%spokes,a0=j*spokes+i,b0=j*spokes+next,a1=a0+spokes,b1=b0+spokes
      // Odd rings are half a step ahead, so the diagonals alternate.
      if(j%2)index.push(a0,b0,b1,a0,b1,a1)
      else index.push(a0,b0,a1,b0,b1,a1)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(position,3))
  geometry.setIndex(index)
  return geometry
}

const surface=/* glsl */`
  varying vec3 vSea;
  varying vec3 vSwell;
  uniform sampler2D tileA,tileB,shoreMap,foam,noise;
  uniform vec4 shoreFit;
  uniform float time,level,wind,sunGain,ripple,drawn;
  uniform vec3 sun,sunLight,skyLight;
  ${skyLookup}
  const float PI_=3.14159265;
  // Ross: chance that a facet of the unresolved sea has this slope.
  float facets(vec2 slope,float variance){
    return exp(-dot(slope,slope)/(2.*variance))/(2.*PI_*variance);
  }
  void main(){
    vec2 p=vSea.xz;
    vec3 toEye=cameraPosition-vSea;
    float range=length(toEye);
    toEye/=range;
    vec2 uv=(p-shoreFit.xy)*shoreFit.zw;
    uv.y=1.-uv.y;
    vec4 bank=texture2D(shoreMap,uv);
    bool inside=all(greaterThan(uv,vec2(0.)))&&all(lessThan(uv,vec2(1.)))&&bank.a>.5;
    float depth=inside?max(0.,vSea.y-level-bank.r):26.;
    float off=inside?max(0.,-bank.g):70.;
    // The terrain ends in a flat step below the tide. Let the bed fall away.
    depth+=max(0.,off-7.)*.34*float(inside)*smoothstep(-.55,-1.2,bank.r);
    // How much dry rock or land stands within a few strides.
    float near=0.;
    if(inside)near=max(textureLod(shoreMap,uv,2.6).b,max(textureLod(shoreMap,uv,4.).b*1.15,textureLod(shoreMap,uv,5.).b*.8));
    vec3 broad=texture2D(noise,p*.0043+time*.0011).rgb-vec3(.431,.378,.2),patches=texture2D(noise,p*.0009+.3).rgb-vec3(.431,.378,.2);
    float gust=clamp(1.+3.4*broad.g+3.8*patches.g,.35,1.8);

    vec4 a=texture2D(tileA,p/${tiles[0].size.toFixed(1)}),b=texture2D(tileB,p/${tiles[1].size.toFixed(1)});
    vec2 q=mat2(.829,.559,-.559,.829)*p;
    vec4 c=texture2D(tileB,q/17.3+.4);
    vec2 cs=mat2(.829,-.559,.559,.829)*c.xy;
    float calm=mix(.55,1.,smoothstep(0.,14.,off));
    vec2 slope=vSwell.xy+a.xy*calm+(b.xy*.8+cs*.55)*gust*calm;
    // Slopes lost to minification return as roughness.
    float pixel=range*ripple/max(.06,toEye.y);
    float lostA=smoothstep(.8,18.,pixel),lostB=smoothstep(.05,2.6,pixel);
    float variance=.0021*wind*gust+.0062*wind*lostB*gust+.0088*wind*lostA;

    // Surf. Fronts run up the shoaling bed, break and leave lace behind.
    float along=texture2D(noise,p*.021).g*1.9+texture2D(noise,p*.0067).r*2.4;
    float zone=smoothstep(27.,9.,off)*step(.01,depth);
    float beat1=off/10.5+time/8.7+along,front=fract(beat1),set=.55+.45*sin(floor(beat1)*2.4+along);
    float lip=zone*set*exp(-front*9.),trail=zone*set*exp(-front*2.6);
    vec4 web=texture2D(foam,p*.115+slope*.05+vec2(0.,time*.004)),web2=texture2D(foam,mat2(.6,.8,-.8,.6)*p*.291-time*.006);
    float strands=.62*web.r+.38*web2.r;
    float wash=smoothstep(.02,.5,near)*(.62+.38*sin(time*.72+along*4.+near*3.));
    float shallow=1.-smoothstep(.03,.38,depth);
    float cover=max(lip*1.35,max(trail*.74,max(wash*.95,shallow*.9)));
    // Whitecaps where steep crests meet on a windy bay.
    float cap=smoothstep(.30,.48,(a.a+.6*b.a)*sqrt(wind)*gust*.9-.05)*smoothstep(1.5,2.6,wind)*(1.-smoothstep(300.,1500.,range));
    cover=max(cover,cap*.9);
    // From the air a pixel holds many strands. The average of the lace is
    // grey, so soften the threshold before it snaps to scattered dots.
    float blend=.42*smoothstep(.04,.4,pixel);
    float white=smoothstep(1.02-cover-blend,1.36-cover*.9+blend,strands+.28)*step(.02,cover);
    white=mix(white,cover*cover*.62,smoothstep(.16,1.1,pixel));
    slope*=1.-.6*white;

    vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
    float facing=dot(n,toEye);
    // Facets that turn away are hidden by those in front.
    if(facing<.02){n=normalize(n+toEye*(.02-facing));facing=.02;}
    float sigma=sqrt(variance);
    float fresnel=.02+.98*pow(1.-facing,5.*exp(-2.69*sigma))/(1.+22.7*pow(sigma,1.5));
    vec3 mirror=reflect(-toEye,n);
    // Rough water gathers its reflection from higher in the sky.
    mirror.y=max(mirror.y,.012)+sigma*1.55*(1.-mirror.y)*(1.-.75*facing);
    mirror=normalize(mirror);
    vec3 sheen=skyRadiance(mirror,clamp(4.2+sigma*16.,4.2,7.5));
    vec3 halfway=normalize(sun+toEye);
    float up=max(.05,halfway.y);
    vec2 tilt=-halfway.xz/up-slope;
    float toHalf=max(0.,dot(halfway,toEye));
    float bounce=.02+.98*pow(1.-toHalf,5.);
    float spark=facets(tilt,variance+.00006)*bounce/(4.*max(.035,toEye.y)*up*up*up*up);
    vec3 glitter=sunLight*min(spark,26.)*smoothstep(-.02,.05,sun.y)*sunGain;

    // Light that comes back out of the water. Kelp and silt colour the
    // shallows, and thin crests in front of the sun glow green.
    vec3 below=sunLight*max(0.,sun.y)*.92+skyLight;
    vec3 deep=vec3(.0036,.0152,.0212)*(1.+1.4*patches.g+1.1*broad.g);
    float turbid=exp(-off*.041)*float(inside);
    vec3 body=mix(deep,vec3(.021,.066,.058),turbid*.72+.2*zone);
    vec3 bed=vec3(.24,.205,.145)*mix(.45,1.1,smoothstep(.2,.55,texture2D(noise,p*.09).r));
    vec3 seen=exp(-depth*vec3(.92,.34,.31)*(1.+1./max(.25,toEye.y)));
    body=mix(body,bed*.42,seen*step(depth,6.));
    float rise=clamp(a.z*.9+vSwell.z*.5+lip*.8,0.,1.);
    float into=pow(max(0.,dot(normalize(vec3(sun.x,0.,sun.z)),-toEye)),3.);
    body+=vec3(.010,.058,.044)*rise*(.35+1.8*into);
    vec3 col=below/PI_*body*(1.-fresnel)+sheen*fresnel+glitter;

    float lit=max(0.,dot(normalize(n+vec3(0.,.3,0.)),sun));
    vec3 suds=vec3(.78,.82,.82)*(sunLight*lit*.92+skyLight)/PI_*(.62+.38*strands);
    col=mix(col,suds,clamp(white,0.,1.)*.93);
    // Air between the last ring that is drawn and the horizon behind it.
    float beyond=max(0.,range-drawn);
    vec3 horizon=skyRadiance(normalize(vec3(-toEye.x,.012,-toEye.z)),4.);
    col=mix(col,horizon,1.-exp(-beyond*.00013));
    // The last film of water runs out over the sand.
    gl_FragColor=vec4(col,inside?smoothstep(0.,.13,depth+.05*white):1.);
  }`

export class Ocean{
  constructor(scene,course,{direction}){
    this.course=course
    this.time={value:0}
    const speed=5.2+2.1*Math.hypot(course.wind?.x??.5,course.wind?.z??.5)
    const bearing=Math.atan2(course.wind?.z??.4,course.wind?.x??1)
    this.wind=Math.min(3.2,(3+5.12*speed)/33.7)
    this.uniforms={
      tileA:{value:null},tileB:{value:null},shoreMap:{value:null},foam:{value:null},noise:{value:texture('turf.webp',false)},
      shoreFit:{value:new T.Vector4(0,0,1,1)},time:this.time,level:{value:course.sea},wind:{value:this.wind},sunGain:{value:1},
      ripple:{value:.001},drawn:{value:2300},sun:{value:direction},sunLight:{value:new T.Color()},skyLight:{value:new T.Color(1.02,1.16,1.24)},
      swells:{value:[0,1,2].map(i=>{
        const a=bearing+[-.42,.21,.78][i],k=2*Math.PI/[118,67,38][i]
        return new T.Vector4(k*Math.cos(a),k*Math.sin(a),[.30,.17,.09][i],Math.sqrt(9.81*k))
      })},...sky
    }
    const mesh=this.mesh=new T.Mesh(disc(),new T.ShaderMaterial({
      transparent:true,
      uniforms:this.uniforms,
      vertexShader:/* glsl */`
        varying vec3 vSea;
        varying vec3 vSwell;
        uniform vec4 swells[3];
        uniform vec4 shoreFit;
        uniform float time,level,drawn;
        uniform sampler2D tileA,shoreMap;
        void main(){
          vec2 p=position.xz+cameraPosition.xz;
          float range=length(position.xz),fade=exp(-range*.0016);
          vec3 swell=vec3(0.);
          for(int i=0;i<3;i++){
            vec4 s=swells[i];
            float turn=dot(s.xy,p)-s.w*time+float(i)*2.1,crest=exp(sin(turn)-1.);
            swell.z+=s.z*(crest-.466)*2.;
            swell.xy+=s.xy*s.z*cos(turn)*crest*2.;
          }
          vec2 uv=(p-shoreFit.xy)*shoreFit.zw;
          uv.y=1.-uv.y;
          vec4 bank=texture2DLodEXT(shoreMap,uv,0.);
          float off=bank.a>.5&&all(greaterThan(uv,vec2(0.)))&&all(lessThan(uv,vec2(1.)))?max(0.,-bank.g):70.;
          float room=mix(.3,1.,smoothstep(2.,22.,off));
          vSwell=swell*vec3(room);
          float y=level+(swell.z+texture2DLodEXT(tileA,p/${tiles[0].size.toFixed(1)},1.).z*fade)*room;
          // The sheet slides up the beach and falls back.
          y+=.085*sin(time*.72+p.x*.09+p.y*.07)*(1.-smoothstep(0.,9.,off));
          vSea=vec3(p.x,y,p.y);
          vec3 ray=vSea-cameraPosition;
          float far=length(ray);
          // Pull distant water along the line of sight to stay inside the
          // depth range. It covers the same pixels, out to the horizon.
          vec3 shown=cameraPosition+ray*(far>drawn?(drawn+280.*(1.-drawn/far))/far:1.);
          gl_Position=projectionMatrix*viewMatrix*vec4(shown,1.);
        }`.replaceAll('texture2DLodEXT','textureLod'),
      fragmentShader:surface
    }))
    mesh.frustumCulled=false
    mesh.name='ocean'
    mesh.renderOrder=1
    scene.add(mesh)
    this.tiles=tiles.map((tile,i)=>{
      const waves=spectrum(tile,bearing,(i?.0062:.0088)*this.wind,4711+i*313+course.number)
      return new T.ShaderMaterial({depthTest:false,depthWrite:false,vertexShader:pass,fragmentShader:waveShader,uniforms:{
        waves:{value:waves.map(w=>new T.Vector4(w.kx,w.kz,w.amplitude,0))},
        beat:{value:waves.map(w=>new T.Vector2(w.phase,w.omega))},size:{value:tile.size},time:this.time
      }})
    })
  }

  // See the shore from above: bed height, distance and what stands dry.
  survey(renderer,scene,ground){
    const {course}=this,{shadeSize:{value:size},shadeOffset:{value:offset}}=ground.state
    const target=this.shore=new T.WebGLRenderTarget(1024,2048,{
      type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter
    })
    const lens=new T.OrthographicCamera(-size.x/2,size.x/2,size.y/2,-size.y/2,0,600)
    lens.up.set(0,0,-1)
    lens.position.set(offset.x+size.x/2,300,offset.y+size.y/2)
    lens.lookAt(lens.position.x,0,lens.position.z)
    lens.updateMatrixWorld()
    const material=new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:{level:{value:course.sea},reef:{value:0}},
      vertexShader:/* glsl */`
        attribute vec2 bank;
        varying vec3 vBed;
        uniform float reef;
        void main(){
          vec4 world=vec4(position,1.);
          #ifdef USE_INSTANCING
            world=instanceMatrix*world;
          #endif
          world=modelMatrix*world;
          vBed=vec3(world.y,reef>.5?-3.:bank.x,world.y);
          gl_Position=projectionMatrix*viewMatrix*world;
        }`,
      fragmentShader:`varying vec3 vBed;uniform float level;
        void main(){gl_FragColor=vec4(vBed.x-level,clamp(vBed.y,-60.,60.),smoothstep(-.12,.1,vBed.x-level),1.);}`
    })
    const output=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate
    const clear=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha()
    renderer.shadowMap.autoUpdate=false
    renderer.setRenderTarget(target)
    renderer.setClearColor(0,0)
    renderer.clear()
    const auto=renderer.autoClear
    renderer.autoClear=false
    const objects=[ground.mesh]
    scene.traverse(o=>{if(o.userData.reef)objects.push(o)})
    for(const object of objects){
      const own=object.material
      object.material=material
      material.uniforms.reef.value=Number(object!==ground.mesh)
      material.uniformsNeedUpdate=true
      renderer.render(object,lens)
      object.material=own
    }
    renderer.autoClear=auto
    renderer.setClearColor(clear,alpha)
    renderer.setRenderTarget(output)
    renderer.shadowMap.autoUpdate=shadows
    material.dispose()
    this.uniforms.shoreMap.value=target.texture
    this.uniforms.shoreFit.value.set(offset.x,offset.y,1/size.x,1/size.y)
  }

  update(renderer,scene,camera,light,height){
    const u=this.uniforms
    if(!this.targets){
      this.targets=tiles.map(()=>new T.WebGLRenderTarget(256,256,{
        type:T.HalfFloatType,depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,
        wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,anisotropy:8
      }))
      u.tileA.value=this.targets[0].texture
      u.tileB.value=this.targets[1].texture
    }
    if(!lace){
      lace=new T.WebGLRenderTarget(1024,1024,{
        depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,
        wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,anisotropy:4
      })
      draw(renderer,new T.ShaderMaterial({vertexShader:pass,fragmentShader:laceShader,depthTest:false}),lace)
    }
    u.foam.value=lace.texture
    if(!this.shore)this.survey(renderer,scene,scene.userData.ground)
    this.tiles.forEach((material,i)=>draw(renderer,material,this.targets[i]))
    u.sun.value=light.userData.direction
    u.sunLight.value.copy(light.color).multiplyScalar(light.intensity)
    u.ripple.value=2*Math.tan(camera.fov*Math.PI/360)/height
  }

  dispose(){
    this.shore?.dispose()
    for(const target of this.targets??[])target.dispose()
    for(const material of this.tiles)material.dispose()
  }
}
