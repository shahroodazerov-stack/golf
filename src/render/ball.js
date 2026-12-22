import * as T from 'three'
import { RADIUS, clamp } from '../game/physics.js'

// A tour ball: 332 dimples, a sidestamp to aim with and a coat of clear
// urethane. The dimples sit on a spherical Fibonacci lattice, which has a
// closed form for the nearest centre, so no map runs out of pixels up close.
const DIMPLES=332
const head=/* glsl */`
  varying vec3 vSkin;
  uniform float ballBlur;
  float madfrac(float a,float b){return a*b-floor(a*b);}
  // Keinert et al., "Spherical Fibonacci Mapping", 2015.
  vec4 dimple(vec3 p){
    const float n=${DIMPLES}.,phi1=.61803398875,pi=3.14159265359;
    float around=atan(p.y,p.x),z=p.z;
    float k=max(2.,floor(log(n*pi*2.2360679775*(1.-z*z))/log(2.61803398875)));
    float fk=pow(1.61803398875,k)/2.2360679775;
    vec2 f=vec2(floor(fk+.5),floor(fk*1.61803398875+.5));
    vec2 ka=2.*vec2(madfrac(f.x+1.,phi1)-phi1,madfrac(f.y+1.,phi1)-phi1)*pi;
    vec2 kb=-2.*f/n;
    mat2 b=mat2(ka.x,kb.x,ka.y,kb.y);
    mat2 inv=mat2(b[1][1],-b[0][1],-b[1][0],b[0][0])/(b[0][0]*b[1][1]-b[0][1]*b[1][0]);
    vec2 c=floor(inv*vec2(around,z-(1.-1./n)));
    float best=9.;
    vec3 center=vec3(0.,0.,1.);
    for(int s=0;s<4;s++){
      vec2 corner=vec2(s-2*(s/2),s/2);
      float cz=clamp(dot(kb,corner+c)+(1.-1./n),-1.,1.)*2.-(dot(kb,corner+c)+(1.-1./n));
      float i=floor(n*.5-cz*n*.5);
      if(i<0.||i>=n)continue;
      float a=2.*pi*madfrac(i,phi1);
      cz=1.-(2.*i+1.)/n;
      float r=sqrt(max(0.,1.-cz*cz));
      vec3 q=vec3(cos(a)*r,sin(a)*r,cz);
      float d=dot(q-p,q-p);
      if(d<best){best=d;center=q;}
    }
    return vec4(center,sqrt(best));
  }
`

export function golfBall(scene){
  const material=new T.MeshPhysicalMaterial({color:0xf4f4ee,roughness:.42,clearcoat:1,clearcoatRoughness:.09})
  const blur={value:0}
  material.customProgramCacheKey=()=>'golf-ball'
  material.onBeforeCompile=shader=>{
    shader.uniforms.ballBlur=blur
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vSkin;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvSkin=position;')
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+head)
      .replace('#include <map_fragment>',`
        vec3 skin=normalize(vSkin);
        vec4 pit=dimple(skin);
        float grain=length(fwidth(skin));
        // Width of a dimple as an angle, and how much of it a pixel resolves.
        float bowl=pit.w/.0955,seen=(1.-smoothstep(.035,.12,grain))*(1.-ballBlur);
        float inside=1.-smoothstep(.86,1.06,bowl);
        vec3 toCenter=pit.xyz-skin*dot(pit.xyz,skin);
        toCenter/=max(1e-4,length(toCenter));
        diffuseColor.rgb*=1.-.07*seen*inside*(1.-.6*bowl);
        // An arrow to line up the putt, and the maker's dots beside it.
        float aa=max(grain,.004);
        float line=(1.-smoothstep(.021-aa,.021+aa,abs(skin.y)))*(1.-smoothstep(.5,.5+aa,abs(skin.z)))*step(0.,skin.x);
        float tip=(1.-smoothstep(-aa,aa,abs(skin.y)-.1*clamp((skin.z+.62)/.14,0.,1.)))*step(-.62,skin.z)*step(skin.z,-.48)*step(0.,skin.x);
        float dots=1.-smoothstep(.034-aa,.034+aa,min(length(skin-normalize(vec3(.94,.3,.12))),length(skin-normalize(vec3(.94,.3,-.12)))));
        // Print thinner than a pixel covers only its share of that pixel.
        line*=min(1.,.042/aa);
        tip*=min(1.,.06/aa);
        dots*=min(1.,.0046/(aa*aa));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.03,.085),max(line,max(tip,dots))*(1.-ballBlur)*.92);`)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 lean=mat3(viewMatrix)*(ballTurn*toCenter);
        normal=normalize(normal+lean*(.34*bowl*inside-.05*(1.-inside)*smoothstep(1.3,1.,bowl))*seen);`)
      // The cover is translucent. Light seeps past the edge of the shade and
      // a little of it crosses the whole ball, so one against the sun glows.
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          float toward=dot(nonPerturbedNormal,directLight.direction);
          float seep=clamp((toward+.34)/1.34,0.,1.);
          seep=max(0.,seep*seep-max(0.,toward))*.8;
          // With what the sunlit turf throws back up, the shaded side stays
          // about half again as bright as the grass around it.
          seep+=.11*(1.-.7*max(0.,toward));
          reflectedLight.directDiffuse+=RECIPROCAL_PI*directLight.color*diffuseColor.rgb*vec3(1.,.93,.79)*seep;
        #endif`)
      // The coat follows the dimples.
      .replace('#include <clearcoat_normal_fragment_begin>','vec3 clearcoatNormal=normal;')
      .replace('#include <clearcoat_normal_fragment_maps>','')
    shader.uniforms.ballTurn=turn
    shader.fragmentShader='uniform mat3 ballTurn;\n'+shader.fragmentShader
  }
  const turn={value:new T.Matrix3()}
  const ball=new T.Mesh(new T.SphereGeometry(RADIUS,48,32),material)
  // The turf traces the shade of the ball itself.
  ball.castShadow=false
  ball.receiveShadow=true
  scene.add(ball)
  const axis=new T.Vector3(),travel=new T.Vector3(),up=new T.Vector3(0,1,0),rest=new T.Quaternion(),matrix=new T.Matrix4()
  ball.userData.roll=r=>{
    const b=r.ball
    // Teed with the line down the fairway, or along the putt.
    rest.setFromAxisAngle(up,-r.aim)
    const start=rest.multiply(quarter)
    let shown=1
    if(b){
      const from=b.bounces?b.landing??b.origin:b.origin
      travel.subVectors(b.position,from).setY(0)
      const distance=travel.length()
      if(b.phase==='flight'){
        // Backspin about an axis across the line, tilted by the curve.
        axis.set(-Math.cos(r.aim),Math.sin(b.tilt),-Math.sin(r.aim)).normalize()
        const angle=b.spin*b.time
        start.premultiply(spun.setFromAxisAngle(axis,(b.rim?-1:1)*angle%(2*Math.PI)))
        // Above two turns in a tenth of a second the pattern smears.
        shown=1-clamp((b.spin-55)/90)
      }else if(distance>1e-5){
        axis.crossVectors(up,travel).normalize()
        start.premultiply(spun.setFromAxisAngle(axis,distance/RADIUS%(2*Math.PI)))
        shown=1-clamp((b.velocity.length()/RADIUS-70)/120)
      }
    }
    ball.quaternion.copy(start)
    blur.value=1-shown
    turn.value.setFromMatrix4(matrix.makeRotationFromQuaternion(start))
  }
  return ball
}
const spun=new T.Quaternion()
// Turns the drawn arrow (towards -z on the side of the ball) up to the player.
const quarter=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),Math.PI/2)
