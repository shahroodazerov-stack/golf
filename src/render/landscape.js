import * as T from 'three'
import {headland} from './peninsula.js'
import { mesh, texture } from './common.js'
import { random, secondPoint, GREEN_TURN, closingPine } from '../game/course.js'
import { smooth } from '../game/physics.js'
import { aboveFifteenth, fifteenthGrove } from './fifteenthGrove.js'
import { openingSky, morningSky, fifteenthSky, fifteenthSun } from './openingSky.js'
import { onFirstApproach, woodland, firstRidge } from './woodland.js'

export function lighting(scene,c) {
  scene.fog=new T.FogExp2(0xb6cbd3,c.number===1?.00085:c.number===18?.00097:.00168)
  const ambient=new T.HemisphereLight(0xd6e5ff,0xb2ab73,1.12)
  const sun=new T.DirectionalLight(0xffebca,6.7)
  scene.add(ambient,sun,sun.target)
  sun.position.copy(c.sun).multiplyScalar(72)
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-11,right:11,bottom:-11,top:11,near:1,far:148})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.00006
  sun.shadow.normalBias=.008
  sun.shadow.radius=1.45
  const direction=c.sun.clone()
  sun.userData.direction=direction
  const teeStop={value:0}
  if(c.number===17)Object.assign(sun.userData,{fill:ambient,teeStop})
  const first=c.number===1,fifteenth=c.number===15
  const disk=fifteenth?fifteenthSun:'sun'
  const chipExposure={value:1},onBank={value:false}
  if(first)scene.userData.chipExposure=sun.userData.chipExposure=chipExposure
  else delete scene.userData.chipExposure
  const sky=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{
      onBank,chipExposure,teeStop,firstPin:{value:first?new T.Vector2(c.pin.x,c.pin.z):null},
      peninsula:{value:Number(c.number===17)},seventh:{value:Number(c.number===7)},eighth:{value:Number(c.number===8||c.number===11)},establishing:{value:Number(c.number>100)},env:{value:texture('sky.webp')},sun:{value:direction},cloudiness:{value:c.number===1?.18:c.number===18?.28:c.number===16?.37:c.number===15?.31:c.number===14?.57:c.number===13?.26:c.number===12?.074:c.number===2?.18:c.number===9||c.number===10?.28:c.number===4?.39:1}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform sampler2D env;
      uniform float cloudiness;
      uniform float establishing;
      uniform bool onBank;
      uniform float teeStop;
      uniform float seventh;
      uniform float peninsula;
      uniform float eighth;
      uniform vec3 sun;
      ${first ? openingSky : fifteenth ? fifteenthSky : c.number===2 ? morningSky : ''}
      void main(){
        vec3 dir=normalize(ray);
        vec2 radial=normalize(sun.xz);
        float angle=atan(dir.z*radial.x-dir.x*radial.y,dot(dir.xz,radial));
        vec2 uv=vec2(.595+angle*.159155,.5+asin(dir.y)*.31831);
        vec3 clouds=texture2D(env,uv).rgb;
        float f=clamp(dir.y*2.68,0.,1.);
        vec3 sky=mix(vec3(.64,.789,.852),vec3(.06,.233,.416),pow(f,.39));
        float cloud=cloudiness*smoothstep(.13,.8,clouds.r-clouds.b*.4);
        vec3 col=mix(sky,vec3(.83,.852,.84)*(.62+.45*clouds.r),cloud*.22);
        col=mix(col,vec3(.76,.826,.82)+.17*cloud,establishing*.61);
        if(seventh>.5){
          vec2 coastUV=vec2(.785+.14*atan(dir.x,-dir.z),.535+.37*asin(dir.y));
          vec3 bank=texture2D(env,coastUV).rgb;
          float density=smoothstep(.27,.52,bank.r-.19*bank.b)*smoothstep(.002,.079,dir.y);
          col=mix(sky,vec3(.44,.43,.414)*(.56+.74*bank.r),density*.81);
          col*=vec3(.94,.95,.91);
        }
        if(eighth>.5&&dir.z>.18){
          vec3 textureCloud=texture2D(env,vec2(.756+.142*atan(dir.x,dir.z),.533+.41*asin(dir.y))).rgb;
          float mask=smoothstep(.34,.63,textureCloud.r)*smoothstep(.016,.092,dir.y);
          col=mix(sky,vec3(.57,.535,.479)*(.38+.81*textureCloud.r),mask);
        }
        if(peninsula>.5){
          float height=asin(dir.y);
          float tilt=teeStop;
          float fall=max(height,0.);
          vec3 air=max(vec3(.07,.238,.422),vec3(.683,.794,.811)-vec3(1.51,1.259,.657)*fall);
          vec3 dusk=vec3(.009+.433*exp(-5.42*fall),max(.086,.569-1.153*fall),max(.23,.628-.789*fall));
          air=mix(air,dusk,tilt);
          float yaw=atan(dir.x,-dir.z);
          vec2 uv=vec2(.189+.22*yaw,.611+.71*height);
          vec3 bank=texture2D(env,uv,1.2).rgb;
          float puff=smoothstep(.242,.61,bank.r)*smoothstep(-.008,.028,height)*(1.-smoothstep(.104,.153,height));
          float front=smoothstep(.0,.52,-dir.z);
          vec3 cumulus=mix(vec3(.329,.418,.452),vec3(.847,.838,.788),smoothstep(.29,.82,bank.r));
          vec3 hazy=mix(air,cumulus*(1.-.319*tilt),puff*.829);
          float streaks=texture2D(env,vec2(.229+.211*yaw,.489+1.296*height-.041*yaw),4.42).r;
          hazy+=.058*smoothstep(.24,.6,streaks)*smoothstep(.062,.176,height);
          float coastMist=1.-smoothstep(.0,.065,fall);
          hazy+=vec3(.073,.055,.0)*coastMist;
          vec3 rear=vec3(.039,.086,.058)+vec3(.735,.722,.604)*exp(-fall*vec3(6.52,4.169,1.589));
          float shade=1.-smoothstep(.334,.661,height);
          rear+=shade*vec3(.081,.058,.032)*(-dir.x-.419);
          vec2 coastUV=vec2(.162-.256*atan(dir.x,dir.z),.372+1.231*height);
          float coastCloud=smoothstep(.241,.619,texture2D(env,coastUV,2.74).r)*(1.-smoothstep(.209,.286,height));
          float veil=texture2D(env,vec2(.224-.29*atan(dir.x,dir.z),.486+1.27*height),4.61).r;
          rear+=.076*coastCloud+shade*(.022*veil+vec3(.034,.052,.032)*(-dir.x-.169));
          rear=max(rear,vec3(.026,.059,.111));
          col=mix(rear,hazy,front);
        }
        ${first ? 'col=openingDaylight(dir);cloud=0.;' : fifteenth ? 'col=fifteenthDaylight(dir);cloud=0.;' : ''}
        float r=distance(dir,${disk});
        float glow=(1.-smoothstep(.68,1.58,r))*(1.-peninsula*.86);
        ${first ? 'glow*=.23;' : fifteenth ? 'glow=0.;' : ''}
        col=mix(col,vec3(.76,.815,.85),glow*(.38+.11*cloud));
        col+=.18*glow*cloud;
        float disk=${fifteenth?'.43*exp(-8620.*r*r)':first?'(1.-smoothstep(.001,.016,r))*.30':'(1.-smoothstep(.006,.011,r))*1.3'};
        col+=vec3(1.,.82,.5)*(.012/(.088+r)+exp(-r*29.)*.055+disk);
        ${c.number===2 ? 'if(onBank)col=morningDaylight(dir,r);' : ''}
        ${c.number===3 ? `
        float toward=smoothstep(-.59,.68,dir.z);
        vec3 dome=mix(vec3(.646,.789,.842),vec3(.083,.217,.382),pow(smoothstep(-.076,.53,dir.y),.49));
        vec2 stratus=vec2(.655+.16*atan(dir.x,dir.z),.62+.86*asin(dir.y));
        float veil=smoothstep(.26,.72,texture2D(env,stratus).r)*(1.-smoothstep(.071,.31,dir.y));
        vec3 front=mix(col,vec3(.892,.913,.904),.43+.36*cloud);
        front+=.23*(1.-smoothstep(.022,.186,dir.y));
        col=mix(front,dome+.138*veil+.074*(1.-smoothstep(.08,.31,dir.y)),toward);
        ` : ''}
        ${c.number===18?`
        // Low cloud above the inlet and thin streaks over the far hills.
        float e=asin(dir.y);
        float yaw=atan(dir.x,-dir.z);
        float towards=smoothstep(-.25,.74,-dir.z);
        vec3 air=mix(vec3(.615,.731,.752),vec3(.097,.236,.374),smoothstep(-.039,.509,e));
        vec2 cloudUv=vec2(.277+.27*yaw,.596+.78*e);
        float bank=smoothstep(.27,.64,texture2D(env,cloudUv,1.18).r);
        float mist=smoothstep(.01,.074,e)*(1.-smoothstep(.143,.196,e));
        float streaks=texture2D(env,vec2(.196+.222*dir.x,.528+1.23*e),1.93).r;
        air+=.104*streaks*(1.-smoothstep(.1,.54,e));
        air*=mix(vec3(.724,.866,.971),vec3(.937,.956,.982),towards);
        vec2 hazeUV=vec2(.743+.31*dir.x,.572+.98*e);
        float cirrus=smoothstep(.29,.76,texture2D(env,hazeUV,1.65).r)*(1.-smoothstep(.107,.328,e));
        air+=mix(.063,.111,towards)*cirrus;
        float edge=(1.-towards)*(1.-smoothstep(.0,.189,e));
        air+=vec3(.24,.178,.131)*edge;
        air*=mix(1.-.136*smoothstep(.211,.439,e),1.,towards);
        air+=towards*(vec3(.153,.098,.063)*exp(-3.77*r)+.023);
        air=mix(air,vec3(.936,.919,.86),bank*mist*towards*.88);
        air+=vec3(.071,.053,.041)*exp(-8.*r)+.438*exp(-9420.*r*r)+.09*exp(-440.*r*r);
        col=mix(col,air,1.-smoothstep(210.,355.,-cameraPosition.z)*towards);
        `:''}
        ${c.number===14?`
        // A low sun faces the tee. The far side of the dogleg
        // looks back across a hazy band below the inland hills.
        float altitude=asin(dir.y);
        float az=dir.x*(1.+.42*abs(dir.x));
        vec2 windUv=vec2(.193-.194*az,.383+1.62*altitude-.022*az);
        float cloudLayer=smoothstep(.27,.72,texture2D(env,windUv,2.5).r);
        float haze=.043*(1.-smoothstep(.021,.23,altitude));
        vec3 air=mix(vec3(.534,.658,.706),vec3(.069,.186,.358),smoothstep(-.048,.49,altitude));
        float glowSun=exp(-6.8*r);
        float flecks=smoothstep(.18,.61,texture2D(env,vec2(.641+.192*az,.456+1.29*altitude),4.1).b);
        air+=(.101*cloudLayer+.119*flecks)*(1.-smoothstep(.113,.302,altitude))+haze;
        air+=.039*smoothstep(.59,.91,dir.z);
        air+=vec3(.286,.213,.178)*glowSun+.49*exp(-16330.*r*r);
        col=mix(col,air,.94-.377*smoothstep(.36,.84,dir.x));
        `:''}
        ${c.number===13?`
        float altitude=asin(dir.y);
        float yaw=atan(dir.x,-dir.z);
        vec2 wind=vec2(.181-.193*yaw,.376+1.56*altitude-.024*yaw);
        float wisps=smoothstep(.29,.77,texture2D(env,wind,2.2).r);
        wisps*=.42+.71*texture2D(env,vec2(.23-.18*yaw,.557+.4*altitude),1.76).r;
        vec3 air=mix(vec3(.657,.745,.752),vec3(.112,.286,.491),smoothstep(-.081,.541,altitude));
        air+=vec3(.114,.102,.095)*wisps*(1.-smoothstep(.221,.53,altitude));
        air+=vec3(.302,.242,.206)*exp(-8.3*r)+.619*exp(-8870.*r*r);
        col=mix(col,air,smoothstep(.4,.913,-dir.z));
        `:''}
        ${c.number===10?`
        float elevation=asin(dir.y);
        float azimuth=atan(dir.x,dir.z);
        float coast=smoothstep(-.16,.85,dir.z+.35*dir.x);
        vec2 wind=vec2(.181-.193*azimuth,.376+1.56*elevation-.024*azimuth);
        float cloudCover=smoothstep(.22,.76,texture2D(env,wind,2.36).r);
        cloudCover*=.52+.46*texture2D(env,vec2(.223-.223*azimuth,.536+.43*elevation),1.6).r;
        vec3 air=mix(vec3(.647,.747,.678),vec3(.089,.228,.398),smoothstep(-.044,.463,dir.y));
        float scallop=texture2D(env,vec2(.72+.21*azimuth,.553+.62*elevation),2.1).r;
        air+=vec3(.169,.146,.133)*cloudCover*(1.-smoothstep(.238,.46,elevation));
        air+=.092*smoothstep(.19,.62,scallop)*(1.-smoothstep(.079,.17,elevation));
        air+=vec3(.267,.24,.211)*exp(-5.07*r)+.49*exp(-6600.*r*r);
        vec2 stratus=vec2(.213+.29*atan(dir.x,-dir.z),.494+1.64*elevation);
        float veil=smoothstep(.24,.63,texture2D(env,stratus,4.17).r);
        vec3 inland=col+.041+.082*veil*(1.-smoothstep(.061,.33,dir.y));
        col=mix(inland,air,coast);
        `:''}
        ${c.number===9?`
        vec2 stratus=vec2(.214+.29*atan(dir.x,-dir.z),.491+1.62*asin(dir.y));
        float cloudMask=smoothstep(.24,.63,texture2D(env,stratus,4.17).r);
        float toward=smoothstep(.18,.86,-dir.z);
        col=mix(col,col+.017+.109*cloudMask,toward*(1.-smoothstep(.059,.34,dir.y)));
        float lowBluff=smoothstep(312.,416.,-cameraPosition.z)*toward;
        vec3 clear=mix(vec3(.719,.776,.791),vec3(.104,.266,.431),smoothstep(.0,.423,dir.y));
        col=mix(col,clear+vec3(.064,.063,.052)*cloudMask,.885*lowBluff);
        vec2 backUv=vec2(.166-.219*atan(dir.x,dir.z),.473+1.31*asin(dir.y));
        float billow=smoothstep(.31,.61,texture2D(env,backUv,2.71).r);
        float back=smoothstep(.38,.89,dir.z)*smoothstep(.89,.99,sun.z);
        vec3 recess=mix(vec3(.525,.627,.715),vec3(.136,.211,.312),smoothstep(.06,.49,dir.y));
        recess+=vec3(.219,.218,.191)*billow+.301*exp(-6.4*r)+.39*exp(-6750.*r*r);
        col=mix(col,recess,back);
        `:''}
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  })
  const dome=mesh(scene,new T.SphereGeometry(25,40,20),sky,0,0,0,false)
  dome.frustumCulled=false
  dome.renderOrder=-10
  // Veiling glare on shots facing the low sun. The halo is angular,
  // so it moves with camera pan and respects the current field of view.
  const glow=new T.ShaderMaterial({
    // The sky shader has already integrated the glow of the morning
    // sun. Apply veiling glare only to the foreground on shots facing the low sun.
    transparent:true,depthTest:first||c.number===9||c.number===10||c.number===13||c.number===14||c.number===18||fifteenth,depthFunc:T.GreaterDepth,depthWrite:false,
    blending:first?T.CustomBlending:T.AdditiveBlending,
    blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
    uniforms:{onBank,sun:{value:direction}},
    vertexShader:`
      uniform vec3 sun;
      varying vec2 ray;
      varying vec3 viewSun;
      void main(){
        viewSun=mat3(viewMatrix)*${disk};
        ray=position.xy/vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
        gl_Position=vec4(position.xy,1.,1.);
      }`,
    fragmentShader:`
      varying vec2 ray;
      varying vec3 viewSun;
      uniform vec3 sun;
      uniform bool onBank;
      void main(){
        vec2 src=viewSun.xy/max(.01,-viewSun.z);
        float d=distance(ray,src);
        float scatter=exp(-7.6*d)*.129+exp(-18.*d)*.18;
        float ghost=1.-smoothstep(.008,.011,length(ray+${first?'.25':'.20'}*src));
        ghost+=.4*(1.-smoothstep(.021,.024,length(ray+.64*src)));
        float strength=smoothstep(.68,.95,-viewSun.z);
        ${first ? `
        float uphill=smoothstep(.37,.51,sun.z)*(1.-smoothstep(.67,.79,sun.z));
        // A broad, warm bloom catches the translucent edges of the
        // branches. Preserve contrast on the far side of the frame.
        float beam=.69*exp(-20.*d*d)+.032*exp(-1.6*d);
        float alpha=strength*(mix(scatter,beam,uphill)+.109*ghost);
        gl_FragColor=vec4(vec3(1.,.77,.361)*alpha,.937*uphill*alpha);
        ` : c.number===2 ? `
        float back=onBank?1.:0.;
        float veil=.504*exp(-11.*d*d)+.038*exp(-4.*d);
        float glint=(1.-smoothstep(.009,.012,length(ray+.25*src)))*.083;
        gl_FragColor=vec4(vec3(1.,.68,.31),strength*mix(scatter+.105*ghost,veil+glint,back));
        ` : c.number===9 ? `
        // The sun is just above the brim on the downhill putt. Its
        // light spreads through the lens over the player's silhouette.
        float haze=smoothstep(.88,.97,sun.z);
        float veil=.186*exp(-13.*d*d)+.024*exp(-3.1*d);
        gl_FragColor=vec4(vec3(1.,.72,.39),strength*(mix(scatter,veil,haze)+.078*ghost));
        ` : fifteenth ? `
        float veil=.416*exp(-17.4*d*d)+.038*exp(-6.*d);
        veil*=1.-.64*smoothstep(.2,.242,sun.y)*(1.-smoothstep(.261,.278,sun.y));
        gl_FragColor=vec4(vec3(1.,.689,.316),strength*(veil+.052*ghost));
        ` : c.number===18 ? `
        float front=1.-smoothstep(180.,268.,-cameraPosition.z);
        float veil=.468*exp(-17.*d*d)+.025*exp(-6.*d);
        gl_FragColor=vec4(vec3(1.,.672,.293),strength*mix(.287*exp(-17.8*d*d)+.046*ghost,veil,front));
        ` : c.number===14 ? `
        float veil=.29*exp(-10.6*d*d)+.047*exp(-5.4*d);
        gl_FragColor=vec4(vec3(1.,.683,.324),strength*veil);
        ` : c.number===13 ? `
        float low=smoothstep(.96,.994,-viewSun.z);
        float veil=.284*exp(-10.4*d*d)+.115*exp(-14.*d);
        gl_FragColor=vec4(vec3(1.,.672,.296),strength*mix(.68*scatter,veil,low));
        ` : 'gl_FragColor=vec4(vec3(1.,.74,.34),strength*(scatter+.105*ghost));'}
      }`
  })
  if(c.number===2)sun.userData.veil=glow
  const flare=mesh(scene,new T.PlaneGeometry(2,2),glow,0,0,0,false)
  flare.frustumCulled=false
  flare.renderOrder=99
  return sun
}

export function updateLight(light,c,origin,round){
  const direction=light.userData.direction.copy(c.sun)
  if(c.number===18){
    const bend=smooth(65,261,-origin.z),green=smooth(57,15,origin.distanceTo(c.pin))
    direction.set(-.186-.024*bend-.111*green,.238-.028*bend-.044*green,-.98).normalize()
    light.intensity=5.95+1.2*bend
  }
  if(c.number===10){
    const green=smooth(46,12,origin.distanceTo(c.pin))
    direction.set(.63+.19*green,.196,.756-.37*green).normalize()
    light.intensity=7.93
  }
  if(c.number===9){
    const back=smooth(49,15,origin.distanceTo(c.pin))
    direction.set(.81-.6785*back,.24-.0826*back,.56+.4187*back).normalize()
    light.intensity=8.14+1.28*back
  }
  if(c.number===16){
    direction.set(.921,.20,-.391).normalize()
    light.intensity=7.51
  }
  if(c.number===15){
    const green=smooth(48,14,origin.distanceTo(c.pin))
    direction.set(-.094-.033*green,.154+.083*green,-1).normalize()
    light.intensity=7.73
  }
  if(c.number===14){
    const turn=smooth(64,217,-origin.z)
    const near=smooth(306,435,-origin.z)
    direction.set(-.289-.027*turn-.26*near,.191+.027*turn,-1+.17*turn).normalize()
    light.intensity=7.85
  }
  if(c.number===13){
    const intoGreen=smooth(150,55,origin.distanceTo(c.pin))
    const green=smooth(22,7,origin.distanceTo(c.pin))
    direction.set(.048+.023*intoGreen-.008*green,.207-.109*intoGreen+.056*green,-1).normalize()
    light.intensity=7.91
  }
  if(c.number===12){
    const near=smooth(36,19,origin.distanceTo(c.pin))
    direction.set(.222+near*.183,.146+near*.18,-1).normalize()
    light.intensity=7.3
  }
  if(c.number===11)light.intensity=7.55
  if(c.number===7)light.intensity=8.37
  if(c.number===8){
    direction.set(-.78,.19,.58).normalize()
    light.intensity=7.82
  }
  if(c.number===6){
    const tee=smooth(110,40,-origin.z)
    const back=smooth(375,450,-origin.z)
    light.intensity=6.7-3.16*tee+1.28*back
    direction.set(.86+.14*back,.24+.11*tee-.064*back,-.42+.34*back).normalize()
  }
  if(c.number===1){
    // The lens stops down on the upswing, recovers while the golfer
    // crosses the lens, then adapts to the sunlit putting surface.
    const t=round?.type==='Chip'?round.swingTime??-1:-1
    light.userData.chipExposure.value=(1-.77*smooth(.36,.94,t)+.53*smooth(.99,2.7,t))
      *(1-smooth(2.76,4.56,t))
    // The local hole plan straightens the terrain beyond the dogleg.
    // Turn the lighting basis with it, matching the long shadows on the green.
    const blend=smooth(65,28,origin.distanceTo(c.pin))
    direction.lerp(new T.Vector3(-.54,.17,.83),blend).normalize()
    light.intensity=6.7+1.55*blend
  }
  if(c.number===2){
    const blend=smooth(60,27,origin.distanceTo(c.pin))
    direction.lerp(new T.Vector3(.721,.15,.671).applyAxisAngle(new T.Vector3(0,1,0),-GREEN_TURN),blend).normalize()
    light.intensity=6.7+2.7*blend
  }
  if(c.number===3){
    direction.set(.72,.236,-.714).normalize()
    light.intensity=6.54
  }
  if(c.number===4){
    const blend=smooth(36,11,origin.distanceTo(c.pin))
    direction.set(-.49+.94*blend,.192,.85).normalize()
    light.intensity=7.1
  }
  light.target.position.copy(origin)
  light.position.copy(direction).multiplyScalar(72).add(origin)
}

export function ocean(scene,c,sun=c.sun) {
  if(!c.coast&&c.number!==11&&c.number!==14&&c.number!==16)return
  const time={value:0}
  const mat=new T.ShaderMaterial({
    uniforms:{aerial:{value:Number(!!c.aerial)},bay:{value:Number(c.number===18)},sun:{value:sun},time,reef:{value:new T.Vector2(c.turn-34,-c.length-(c.aerial?48:36))},noise:{value:texture('turf.webp',false)}},
    vertexShader:`
      varying vec3 oceanPos;
      void main(){
        oceanPos=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(oceanPos,1.);
      }`,
    fragmentShader:`
      varying vec3 oceanPos;
      uniform vec3 sun;
      uniform float time;
      uniform sampler2D noise;
      uniform vec2 reef;
      uniform float bay;
      uniform float aerial;
      void main(){
        vec2 p=oceanPos.xz;
        vec3 eye=normalize(cameraPosition-oceanPos);
        vec3 wave=texture2D(noise,p*vec2(.014,.073)+time*.007).rgb-.38;
        wave+=texture2D(noise,p*vec2(.047,.173)-time*.013).bgr-.34;
        vec3 norm=normalize(vec3(wave.r*.29,1.,wave.g*.45));
        float fr=pow(1.-max(0.,dot(eye,norm)),4.);
        float glint=max(0.,dot(reflect(-eye,norm),sun));
        float haze=smoothstep(50.,1100.,distance(cameraPosition,oceanPos));
        vec3 sea=mix(vec3(.037,.091,.135),vec3(.56,.665,.695),fr*.87);
        sea+=vec3(1.,.83,.54)*(pow(glint,230.)*.63+pow(glint,1800.));
        // A grazing view catches sky and the sun. From above, the wind
        // reveals bands of dark water, broken specular highlights and foam.
        float above=smoothstep(.17,.64,eye.y);
        vec3 chop=texture2D(noise,p*vec2(.034,.13)+time*.007).rgb-.4;
        vec3 wake=texture2D(noise,p*vec2(.067,.297)-time*.013).rgb-.4;
        vec3 ripple=texture2D(noise,p*.006+time*.002).rgb-.4;
        float slope=chop.g+.63*wake.r+.22*ripple.b;
        float coarse=texture2D(noise,p*.015+wave.xz*.04).g-.42;
        vec3 depth=vec3(.014,.024,.037)*(1.+3.9*slope+2.3*coarse);
        float path=dot(normalize(eye.xz+vec2(.001)),normalize(-sun.xz));
        float skyLight=smoothstep(.66,1.,path+.24*slope);
        float glitter=pow(max(path,0.),125.)*smoothstep(.008,.074,eye.y);
        sea+=vec3(.71,.61,.41)*glitter*clamp(1.+slope*2.7,0.,2.);
        depth+=vec3(.084,.077,.053)*skyLight*max(0.,1.-1.2*eye.y+1.21*slope);
        vec2 local=(p-reef)*vec2(.73,1.);
        float ledge=1.-smoothstep(14.,22.,length(local)+8.*coarse);
        float breaker=abs(length(local)+7.5*ripple.r+3.*slope-12.-1.4*sin(time*.67));
        depth+=vec3(.44,.46,.43)*ledge*smoothstep(.13,.27,slope+.83*coarse)/(1.+breaker*.43);
        if(aerial>.5){
          float sunward=smoothstep(0.,.18,-viewMatrix[0].z);
          float farWater=1.-smoothstep(-28.,6.,p.y-reef.y);
          float lightBand=smoothstep(-56.,-4.,p.x)*smoothstep(-58.,-15.,reef.y-p.y);
          vec3 surface=vec3(.004,.008,.012)+vec3(.023,.032,.041)*farWater+vec3(.023,.018,.011)*lightBand;
          float foam=ledge*smoothstep(.004,.083,slope+coarse);
          surface+=sunward*vec3(.027,.035,.042);
          depth=surface*clamp(1.+6.1*slope+3.6*coarse,.22,2.43);
          depth+=vec3(.41,.43,.4)*foam/(1.+.76*breaker);
        }
        if(bay>.5){
          float land=1.-smoothstep(.26,.54,eye.z);
          float reflection=clamp(.516-.25*land+coarse*2.71+4.42*slope,.08,1.);
          vec3 water=mix(vec3(.022,.061,.044),vec3(.49,.672,.756),reflection);
          water+=vec3(1.,.87,.61)*pow(glitter,1.86)*(2.36+2.1*slope);
          water*=.66+.84*coarse+1.1*slope;
          float shore=smoothstep(.026,.12,eye.y);
          water+=vec3(.126,.211,.24)*land*(.6+shore+5.72*coarse);
          water+=vec3(1.,.856,.643)*glitter*.655;
          sea=mix(sea,water,.86);
          haze*=.37;
        }
        sea=mix(sea,max(depth,vec3(.003)),above);
        ${c.number===9?`
        // The lee of the headland is grey-blue where it reflects
        // the sky. Offshore, ripples catch the low sun.
        float tide=smoothstep(.052,.18,eye.y);
        float deep=smoothstep(.157,.414,eye.y);
        vec3 surf=mix(vec3(.16,.217,.197),vec3(.193,.334,.432),tide);
        surf=mix(surf,vec3(.023,.066,.116),deep);
        float reflection=smoothstep(.14,.34,eye.y);
        surf+=vec3(.039,.047,.047)*(1.-reflection)*smoothstep(.033,.13,eye.y);
        surf*=clamp(1.+slope*4.5+coarse*1.8,.41,1.54);
        sea=mix(sea,surf,.91);
        haze*=.3;
        `:''}
        ${c.number===16?`
        sea=mix(vec3(.069,.122,.128),vec3(.39,.52,.51),smoothstep(275.,730.,distance(cameraPosition,oceanPos)));
        sea*=1.+2.6*slope+.68*coarse;
        haze*=.14;
        `:''}
        ${c.number===17&&!c.aerial?`
        sea=mix(sea,vec3(.692,.754,.711),(1.-smoothstep(.018,.086,eye.y))*.774);
        haze*=.21;
        `:''}
        gl_FragColor=vec4(mix(sea,vec3(.57,.68,.73),haze*(1.-above*.79)),1.);
        #include <colorspace_fragment>
      }`
  })
  const sea=mesh(scene,new T.PlaneGeometry(4500,4500),mat,0,c.sea,-c.length*.5,false)
  sea.rotation.x=-Math.PI/2
  return time
}

// The reverse angles on either side of the dogleg share the same
// stands of trees. Root each tree in the bank, including the far ridge.
export function doglegWoods(c){
  const rng=random(7414)
  const forest=[]
  for(let j=0;j<64;j++){
    const x=-164+.96*j,d=117+13*rng()
    const h=2+4*rng()
    forest.push({x,d,y:c.height(x,-d)-.2,h,w:h*1.21,type:j%3,light:.47})
  }
  const bank=random(1492)
  for(let i=0;i<74;i++){
    const d=328+62*bank(),x=c.center(d)+43+31*bank()
    if(d>374&&x>127&&x<161||d>344&&x>99&&x<137&&d<366||d<346&&x<105)continue
    const h=8+11*bank()
    forest.push({x,d,y:c.height(x,-d)-.06*h,h,w:.88*h,type:i%3,light:.72+.39*bank()})
  }
  for(let i=0;i<38;i++){
    const d=355+26*bank(),x=131+41*bank(),h=11+13*bank()
    forest.push({x,d,y:c.height(x,-d)-.07*h,h,w:h*.96,type:i%3,light:.89})
  }
  for(let i=0;i<43;i++){
    const d=189+51*bank(),x=c.center(d)+35+13*bank()
    const h=7+10*bank()
    forest.push({x,d,y:c.height(x,-d)-.05*h,h,w:.85*h,type:i%3,light:1.06})
  }
  for(let i=0;i<55;i++){
    const d=111+71*bank(),x=12+15*bank(),h=10+13*bank()
    forest.push({x,d,y:c.height(x,-d)-.09*h,h,w:h*1.1,type:i%3,light:.94})
  }
  for(let i=0;i<72;i++){
    const d=259+65*bank(),x=87+26*bank(),h=11.7+12*bank()
    forest.push({x,d,y:c.height(x,-d)-.08*h,h,w:h*.97,type:i%3,light:.72+.21*bank()})
  }
  for(let i=0;i<92;i++){
    const d=258+i*1.2,x=c.center(d)-44-19*bank(),h=3.32+5.6*bank()
    forest.push({x,d,y:c.height(x,-d)-.08*h,h,w:h*1.12,type:i%3,light:.66+.23*bank()})
  }
  for(let i=0;i<102;i++){
    const x=-3+i*1.25,d=52+37*bank(),h=5.3+5.1*bank()
    if(c.cut(x,d)<2.25)continue
    forest.push({x,d,y:c.height(x,-d)-.16*h,h,w:h*1.15,type:i%3,light:.47+.17*bank()})
  }
  // Pines across the bend, and the inland ridge beyond the tee.
  for(let i=0;i<35;i++){
    const d=229+27*bank(),x=32+23*bank(),h=12+12*bank()
    forest.push({x,d,y:c.height(x,-d)-.08*h,h,w:h*1.03,type:i%3,light:.74+.17*bank()})
  }
  for(let i=0;i<107;i++){
    const d=-64+14*bank(),x=-116+i*1.46,h=5+8.6*bank()
    forest.push({x,d,y:c.height(x,-d)-.11*h,h,w:h*1.38,type:i%3,light:.54+.24*bank()})
  }
  for(let j=0;j<48;j++){
    const x=c.center(230)+54+46*rng(),d=140+85*rng()
    const h=7+9*rng()
    forest.push({x,d,y:c.height(x,-d),h,w:1.14*h,type:j%3,light:.86})
  }
  for(let j=0;j<52;j++){
    const d=335+45*rng(),x=140+54*rng(),h=7+12*rng()
    forest.push({x,d,y:c.height(x,-d),h,w:1.21*h,type:j%3,light:.91})
  }
  for(let j=0;j<85;j++){
    const x=87+144*rng(),d=537+24*rng(),h=3+7*rng()
    forest.push({x,d,y:c.height(x,-d),h,w:1.2*h,type:j%3,light:.82})
  }
  return forest
}

// Hills across the water in both views back down the fourteenth.
// Keep the foot of the ridge beyond the western edge of the course.
function inlandRidge(scene,c){
  const ridge=new T.PlaneGeometry(1,1,218,8)
  const pos=ridge.attributes.position
  const color=new T.BufferAttribute(new Float32Array(pos.count*3),3)
  const rng=random(14213)
  for(let i=0;i<pos.count;i++){
    const t=pos.getX(i)+.5,h=pos.getY(i)+.5
    const x=59-802*t-38*h
    const z=94+76*h-394*smooth(.54,1,t)
    const peak=16+16*Math.exp(-75*(t-.475)**2)-8*smooth(.65,.9,t)
    const crest=peak+2.31*Math.sin(t*24)+1.27*Math.sin(t*46)
    const y=c.sea-4+smooth(0,1,h)*(crest-c.sea+4)+1.52*rng()
    const light=.9+.14*rng()+.17*smooth(.71,1,h)+.1*Math.cos(45*t+2.71*h)
    pos.setXYZ(i,x,y,z)
    color.setXYZ(i,.098*light,.151*light,.133*light)
  }
  ridge.setAttribute('color',color)
  mesh(scene,ridge,new T.MeshBasicMaterial({vertexColors:true,fog:false,side:T.DoubleSide}),0,0,0,false)
}

export function forest(scene,c,shade) {
  const rng=random(c.number*7301)
  const forest=[]
  function plant(x,d,h,w,type) {
    if(c.shore(x,d)<3 || c.green(x,d)<6 || Math.abs(x-c.path(d))<2)return
    if(c.number===16){
      if(d<84||d>201&&d<c.length+51&&x>-83&&x<91||d>356&&x<27||d>c.length+76)return
      h*=d>352?.41:.76
    }
    if(c.number===15){
      if(d<40||d>156&&d<c.length+57&&Math.abs(x-c.turn)<53)return
      h*=.81
      if(d>c.length-62)h*=.67
      // Short trees along the left of the elevated tee open a view
      // through to the pavilions. Taller pines resume on the descent.
      if(d<167&&x<0){
        const edge=smooth(-.61,-.27,x/(d+4.3))
        const maxHeight=1.24+(.09+.027*edge)*(d+4.3)-c.height(x,-d)
        const scale=Math.min(1,Math.max(2.6,maxHeight+.61*Math.sin(2.83*x))/h)
        h*=scale
        w*=Math.max(.53,scale)
      }
    }
    if(c.number===14){
      const off=x-c.center(d)
      if(d<136&&x<1||d<53&&x>0)return
      if(d>130&&d<456&&off<0)return
      if(d>162&&d<415&&off<60)return
      if(d>220&&d<411&&x<122)return
      if(d>412&&d<546&&Math.abs(x-c.turn)<84)return
      h*=.81
    }
    if(c.number===13){
      if(d>166&&d<344&&x<93)return
      if(d<94&&x>0)h*=.67
      if(d<53&&x>0||d>185&&x<c.center(d)&&d<c.length+44)return
      if(d>280&&d<c.length+39&&x<c.turn+37)return
      if(d>=c.length+39&&x<c.turn+24){h*=.21;w*=.39}
    }
    if(c.number===12){
      if(d<48||d>c.length-34&&Math.abs(x)<41&&d<c.length+36)return
      if(d>c.length-14){
        if(x>-19&&x<12)return
        h*=.49
        w*=.62
      }
    }
    if(c.number===8){
      if(d>151&&d<381&&x<45)return
      if(d>319&&d<392&&x>0&&x<c.turn-10)return
      if(d<40||d>210&&d<357&&x>c.center(d)-88)return
      if(d>c.length+16 && d<c.length+44&&x>c.turn-25)return
      if(d>c.length+12 && d<c.length+50){h*=.65;w*=.7}
    }
    if(c.number===11){
      const u=x-c.turn,v=d-c.length
      if(d<76 || d<212&&x<0 || d<252&&x<0&&x>-45 || d>268&&Math.abs(u)<48&&v<41)return
      if(d>255&&x>c.turn&&x<c.turn+58&&v<46&&v>-38)return
    }
    if(c.number===10){
      if(d<105&&x> -21||d>=105&&x>c.center(d)+2&&d<c.length+14)return
      if(d<116||d>276){h*=.61;w*=.72}
      if(d>108&&d<180){h*=.67;w*=.75}
      if(d>200&&d<279&&x< -80){h*=.48;w*=.68}
      if(d>181&&d<251){h*=.63;w*=.72}
      if(d>c.length&&d<c.length+25&&x>c.turn-21)return
    }
    if(c.number===9){
      if(x>0 && d<264||d>216 && x>-26 && d<c.length+64)return
      if(x> -84&&d>239&&d<396)return
      if(x> -39&&d>452&&d<595)return
      if(d>c.length+64){h*=.45;w*=.65}
    }
    if(c.number===6 && (d>242||d>172&&x>c.center(d)-65))return
    if(c.number===5 && x>0 && d<140)return
    if(c.number===5 && x<0 && d>c.length-54){
      if(x>-54)return
      h*=.62
    }
    let shadeFactor=1
    if(c.number===3){
      const u=x-c.turn,v=d-c.length
      if(d<119 && x<14 && x>-30)return
      if(d>170 && d<c.length && x<c.center(d) && x>c.center(d)-86)return
      if(d>=281&&d<340&&x>-62&&x<26)return
      if(v>-90 && Math.abs(u)<65){
        if(Math.abs(v)<54)return
        h*=.54
        w*=.68
      }
    }
    if(c.number===2){
      const u=x-c.turn,v=d-c.length
      if(v>5 && Math.abs(u)<36 && v<49)return
      if(v<0 && Math.abs(u-.18*v)<12+.16*Math.abs(v)){
        // Keep sky above the low tree line visible from the putting green.
        const ceiling=c.pin.y+1.38-.101*v-c.height(x,-d)
        if(ceiling<2.9)return
        const scale=Math.min(1,ceiling/h)
        h*=scale
        w*=scale
        shadeFactor*=.74
      }
      if(v<0 && v>-80 && Math.abs(u)<60){
        shadeFactor=.34
        if(u>-.1*Math.abs(v)-8 && u<10 && v>-55)return
        h=Math.min(h,6.2+.047*Math.abs(v))
      }
      if(v>20 && Math.abs(u)<78){
        h*=.54
        w*=.66
      }
      if(v>39 && Math.abs(u)<53)h*=.62
    }
    if(c.number===1 && d>130 && d<c.length+30 && x<c.center(d)){
      if(x>c.center(d)-29)return
      h*=.73
      w*=.79
    }
    if(c.number===1){
      const across=.844*(x-c.turn)-.537*(d-c.length)
      const along=.537*(x-c.turn)+.844*(d-c.length)
      if(along>-35 && along<105 && across>-43 && across<74){
        rng()
        return
      }
      if(along>58 || along>-32 && Math.abs(across)<86){
        h*=.62
        w*=.82
      }
    }
    const tree={x,d,y:c.height(x,-d),h,w,type,light:shadeFactor*(.74+rng()*.55)}
    if(c.number===2&&d>-9&&d<328){
      // The bank opens onto a low canopy, with a gap around the
      // outside bunker. Taller trees resume beyond the dogleg.
      const shoulder=smooth(-9,21,d)*smooth(328,290,d)*Math.max(smooth(16,36,Math.abs(x)),smooth(135,215,d))
      const range=Math.hypot(x+23,d-295),side=Math.abs(x+23)/Math.max(.01,range)
      const slope=.003+(x>0?.061:.158)*smooth(.32,.78,side)
      const ceiling=Math.max(3.6,range*slope-1.64-tree.y+2.34*Math.sin(.47*x+.19*d))
      const scale=1+shoulder*(Math.min(1,ceiling/h)-1)
      if(d>239&&d<290&&x<-29&&x>-49)return
      h*=scale
      w*=Math.sqrt(scale)
      tree.h=h
      tree.w=w
      tree.light*=1-.874*shoulder
    }
    if(c.number===3&&d>70&&d<281){
      // Low crowns beyond the two trees at the corner. Leave the
      // landing shoulder open all the way to the gallery.
      if(d>125&&d<229&&x>4&&x<41||d>193&&x> -39&&x<44||d>255&&x> -70&&x<30)return
      const view=smooth(70,142,d)*smooth(281,249,d)
      const range=Math.hypot(x+23,d-259)
      const ceiling=4.57+(.142-.032*smooth(-49,-86,x))*range+1.78*Math.sin(.47*x-.14*d)-tree.y
      const scale=1+view*(Math.min(1,Math.max(3.7,ceiling)/h)-1)
      tree.h=h*=scale
      tree.w=w*=Math.sqrt(scale)
      tree.light*=1-.36*view
    }
    forest.push(tree)
    if(c.number===1){
      // Register the cast after shaping the saddle and clearing the villas.
      tree.cast=true
      return
    }
    if(c.number===15&&aboveFifteenth(x,d))return
    if(c.number!==8||d<119||d>320)shade.shadow(x,-d,h,w*.44)
  }
  for(let side of [-1,1]){
    for(let i=0;i<c.length+190;i++) {
      const d=-40+(c.length+134)*rng()
      let margin=31+Math.min(Math.abs(d),100)*.06
      if(c.coast===side || c.coast===2) {
        if(d>5)continue
        margin+=40
      }
      if(c.coast && d>22 && c.number!==5)margin+=32
      const x=c.center(Math.min(c.length,d))+side*(margin+Math.pow(rng(),1.4)*85)
      const h=8+rng()*13
      plant(x,d,h,h*(.78+.68*rng()),Math.floor(rng()*3))
    }
  }
  if(c.number===9){
    const grove=random(91331)
    for(let i=0;i<122;i++){
      const x=-93+grove()*173,d=577+grove()*18+.09*x,h=7.6+grove()*6.93
      if(c.shore(x,d)<5.3||c.height(x,-d)<c.sea+4.)continue
      forest.push({x,d,h,w:h*(.81+.72*grove()),type:i%3,y:c.height(x,-d)-1,light:.51+.22*grove()})
    }
    for(let i=0;i<245;i++){
      const x=-274+grove()*340,d=588+grove()*15,h=4.2+grove()*5.1
      forest.push({x,d,h,w:h*(.94+.57*grove()),type:i%3,y:c.height(x,-d)-.82,light:.52+.34*grove()})
    }
    for(let i=0;i<75;i++){
      const x=-58+grove()*66,d=524+grove()*21+.21*x,h=5.4+grove()*6.34
      if(c.shore(x,d)<8||c.height(x,-d)<c.sea+4.6)continue
      forest.push({x,d,h,w:h*(.83+.47*grove()),type:i%3,y:c.height(x,-d)-1,light:.48+.29*grove()})
    }
    for(let i=0;i<43;i++){
      const d=361+grove()*62,x=-84+grove()*24,h=9.8+grove()*6.3
      forest.push({x,d,h,w:h*(.71+.32*grove()),type:i%3,y:c.height(x,-d)-1,light:.49+.25*grove()})
    }
    for(let i=0;i<85;i++){
      const d=410+grove()*56,x=-94+grove()*62
      const h=5.8+grove()*4.4
      forest.push({x,d,h,w:h*(.92+.47*grove()),type:i%3,y:c.height(x,-d),light:.53+.23*grove()})
    }
  }
  if(c.number===18){
    // A pair of pines marks the change of direction. Keep the end of
    // the tee and the wooded point across the inlet in the reverse angles.
    const [pineX,pineD,pineH,pineW]=closingPine
    shade.shadow(pineX,-pineD,pineH,pineW*.462)
    const cluster=random(47231)
    for(let j=0;j<62;j++){
      const d=72+cluster()*37,x=19.8+cluster()*26,h=5.35+cluster()*4.74
      if(x<27||Math.abs(c.path(d)-x)<2.8)continue
      forest.push({x,d,y:c.height(x,-d)-.31,h,w:h*(.78+.59*cluster()),type:j%3,light:.43+.36*cluster()})
    }
    for(let j=0;j<61;j++){
      const d=52+cluster()*20,x=10.66+.21*j+1.1*cluster(),h=2.95+cluster()**2*3.62
      forest.push({x,d,y:c.height(x,-d)-1.23,h,w:h*(1.21+.91*cluster()),type:j%3,light:.69})
    }
    for(let j=0;j<218;j++){
      const d=-71-27*cluster(),x=-311+j*1.33,h=5+cluster()*7.14
      forest.push({x,d,y:-6.4,h,w:h*(.98+.64*cluster()),type:j%3,light:.41+.25*cluster()})
    }
    for(let j=0;j<470;j++){
      const d=65+rng()*401,x=c.center(d)+38+rng()*43,h=5.25+9.2*rng()
      if(d>391&&d<471&&x<c.turn+93)continue
      if(d<308&&d>170&&x<51)continue
      if(d<200&&d>27&&x<43)continue
      if(d<155&&x<58)continue
      forest.push({x,d,y:c.height(x,-d)-1,h,w:h*(.75+.53*rng()),type:j%3,light:.91})
    }
    for(let i=0;i<270;i++){
      const x=-188-1.13*i,d=432+54*rng()-.41*i,h=18+rng()*18
      forest.push({x,d,y:-5.6,h,w:h*1.2,type:i%3,light:.54})
    }
    for(let j=0;j<311;j++){
      const d=476+92*rng(),x=-309+j*1.16,h=12+rng()*18
      forest.push({x,d,y:-4+.035*(d-475),h,w:h*(.76+.4*rng()),type:j%3,light:.81})
    }
    for(let j=0;j<156;j++){
      const d=-28-19*rng(),x=10+j*.97,h=6+6*rng()
      forest.push({x,d,y:-2,h,w:h*.98,type:j%3,light:.74})
    }
  }
  if(c.number===17){
    for(let j=0;j<254;j++){
      const d=7+21*rng(),x=-142+.65*j,h=8+7*rng()
      if(x>-26&&x<32||c.shore(x,d)<1)continue
      forest.push({x,d,y:c.height(x,-d)-1.46,h,w:h*.96,type:j%3,light:.91})
    }
    if(c.aerial)for(let j=0;j<162;j++){
      const x=-47-j*1.1,d=66+rng()*24,h=16+rng()*7
      forest.push({x,d,y:-11,h,w:h*1.01,type:j%3,light:.72})
    }
    const hedge=random(108124)
    for(let j=0;j<80;j++){
      const d=17+.676*j,x=19.41+d*.048+1.74*hedge(),h=3.92+hedge()*1.19
      forest.push({x,d,y:c.height(x,-d)-.34,h,w:h*1.17,type:j%3,light:.31})
    }
    if(!c.aerial)headland(scene,c,forest)
    for(let j=0;j<103;j++){
      const d=441+77*rng(),x=178+3.84*j,h=12+13*rng()
      forest.push({x,d,y:-12,h,w:h*1.12,type:j%3,light:.49})
    }
  }
  if(c.number===16){
    for(let i=0;i<52;i++){
      const x=c.turn-61+2.59*i,d=c.length+51+19*rng()
      const h=4.1+3.7*rng(),w=8+5*rng()
      if(x>22&&c.shore(x,d)>5)forest.push({x,d,y:c.height(x,-d),h,w,type:i%3,light:1.26})
    }
    const grove=random(1978)
    for(let i=0;i<107;i++){
      const x=-72+1.04*i,d=321+71*grove()
      const h=6.4+6.52*grove()
      if(x<5&&x> -63&&c.shore(x,d)>5)forest.push({x,d,y:c.height(x,-d),h,w:1.12*h,type:i%3,light:1.66})
    }
    for(let j=0;j<37;j++){
      const x=-38+j*2.14,d=399+11*grove(),h=6.5+5*grove()
      forest.push({x,d,y:c.height(x,-d),h,w:1.1*h,type:j%3,light:1.47})
    }
    for(let i=0;i<35;i++){
      const d=190+4.21*i,x=c.center(d)-29-rng()*6
      const h=7+8*rng(),w=8+5*rng()
      if(d<225)forest.push({x,d,y:c.height(x,-d),h,w,type:i%3,light:.86})
    }
  }
  if(c.number===15){
    for(let i=0;i<52;i++){
      const x=c.turn-63+2.45*i,d=c.length+57+21*rng()
      forest.push({x,d,y:c.height(x,-d),h:7+7*rng(),w:13+6*rng(),type:i%3,light:.91})
    }
    for(let i=0;i<19;i++){
      const d=225+5.5*i,x=c.turn-35-rng()*6
      forest.push({x,d,y:c.height(x,-d),h:6.7+7.2*rng(),w:9+4*rng(),type:i%3,light:.83})
    }
    for(let i=0;i<14;i++){
      const d=41+5.3*i,x=-15+34*rng()
      if(Math.abs(x)<7.72)continue
      forest.push({x,d,y:c.height(x,-d),h:6+4*rng(),w:8+3*rng(),type:i%3,light:.59})
    }
  }
  if(c.number===14){
    forest.push(...doglegWoods(c))
    inlandRidge(scene,c)
  }
  if(c.number===13){
    for(let i=0;i<125;i++){
      const d=c.length-103+158*rng()
      const x=c.turn+31+29*rng()+45*smooth(369,313,d),h=8+11*rng()
      forest.push({x,d,y:c.height(x,-d),h,w:h*.91,type:i%3,light:.86})
    }
    for(let i=0;i<48;i++){
      const d=362+28*rng(),x=51+1.2*i,h=7+11*rng()
      forest.push({x,d,y:c.height(x,-d),h,w:h*1.06,type:i%3,light:.74})
    }
    for(let i=0;i<77;i++){
      const x=c.turn-127+1.81*i,d=c.length+54+44*rng(),h=2.5+3*rng()
      forest.push({x,d,y:c.height(x,-d),h,w:h*1.21,type:i%3,light:1})
    }
  }
  if(c.number===12){
    for(const [x,v,h,w] of [[1.1,21.3,6.94,3.75],[5.9,21.9,8.04,7.5],[15.81,24,6.21,4.91],[-9,19,4.8,5.52],[-6.4,19,3.7,5.6]]){
      const d=c.length+v
      forest.push({x,d,y:c.height(x,-d),h,w,type:0,light:.92})
    }
    for(let i=0;i<131;i++){
      const d=c.length+15+76*rng(),x=(i%2?1:-1)*(16+26*rng())
      const h=4+6*rng()
      forest.push({x,d,y:c.height(x,-d),h,w:h*1.13,type:i%3,light:.85})
    }
  }
  if(c.number===11){
    for(let i=0;i<154;i++){
      const x=c.turn+61+rng()*13,d=c.length-48+116*rng()
      const h=9+rng()*14
      plant(x,d,h,h*(.66+.36*rng()),i%3)
    }
    for(let i=0;i<104;i++){
      const x=c.turn-53+i*.91,d=c.length+46+34*rng(),h=10+13*rng()
      plant(x,d,h,h*.78,i%3)
    }
    for(let i=0;i<107;i++){
      const x=c.turn+18+15*rng(),d=c.length+9+24*rng(),h=4.53+rng()*8.9
      forest.push({x,d,y:c.height(x,-d),h,w:h*.86,type:i%3,light:.76})
    }
    for(let i=0;i<36;i++){
      const x=c.turn+5+rng()*16,d=c.length-47+21*rng(),h=i===0?14.2:4.1+7*rng()
      forest.push({x,d,y:c.height(x,-d),h,w:h*1.06,type:i%3,light:.95})
    }
  }
  if(c.number===10){
    const grove=random(10347)
    for(let j=0;j<102;j++){
      const x=-59+j*.72,d=118+32*grove()
      const h=6.5+5.72*grove(),w=8+5.11*grove()
      if(c.shore(x,d)>5&&(x>4||x< -25))forest.push({x,d,y:c.height(x,-d)-.42,h,w,type:j%3,light:.38})
    }
    for(let i=0;i<149;i++){
      const x=-111+rng()*118,d=128+45*rng(),h=9+10*rng()
      if(c.shore(x,d)>6&&Math.abs(x-c.center(d))>12)plant(x,d,h,h*.95,i%3)
    }
    for(let i=0;i<68;i++){
      const x=c.turn-41+43*rng(),d=c.length+27+31*rng(),h=7+10*rng()
      plant(x,d,h,h*.77,i%3)
    }
    for(let i=0;i<73;i++){
      const x=c.turn-29-26*rng(),d=c.length-86+119*rng(),h=8+10*rng()
      plant(x,d,h,h*.79,i%3)
    }
  }
  if(c.number===8){
    for(let i=0;i<188;i++){
      const x=-141+1.18*i,d=393+.24*x+rng()*27
      const h=14+rng()*10.83
      forest.push({x,d,h,w:h*.86,type:i%3,y:c.height(x,-d)-.04,light:.96})
    }
    for(let i=0;i<161;i++){
      const d=423+rng()*18,h=12.4+rng()*9.86
      forest.push({x:69+i*.91,d,h,w:h*1.18,type:i%3,y:-5,light:.94})
    }
    for(let i=0;i<73;i++){
      const x=-80-i*1.95,d=362+rng()*93,h=7.1+rng()*8
      forest.push({x,d,h,w:h*1.3,type:i%3,y:3.3,light:.83})
    }
    for(let i=0;i<208;i++){
      const x=c.turn-165+i*1.42,d=c.length+43+rng()*41,h=9+rng()*16
      plant(x,d,h,h*(.74+rng()*.39),i%3)
    }
    for(let i=0;i<46;i++){
      const x=c.turn-56+rng()*54,d=c.length+24+rng()*16,h=9.6+rng()*3.72
      plant(x,d,h,h,i%3)
    }
  }
  if(c.number===6){
    // The tree line ends at the suites. The bank beyond them is
    // open all the way up to the green.
    for(let i=0;i<60;i++){
      const x=-153+1.65*i,d=187-.30*x+rng()*21,h=9+rng()*7
      forest.push({x,d,h,w:h*1.12,type:i%3,y:c.height(x,-d),light:.87})
    }
    // Outer slope beyond the gallery. Smaller groups of oak
    // crowns fill the view back up the right side of the course.
    for(let row=0;row<3;row++)for(let j=0;j<74;j++){
      const t=j/73
      const u=-25-106*smooth(0,.83,t)-row*6-rng()*3
      const v=-79+122*t*t-9*row+rng()*4
      const x=c.turn+u,d=c.length+v
      const h=9.21+6.1*Math.sin(3.61*t)-.007*v+rng()*2.47
      forest.push({x,d,h,w:h*(.78+.35*rng()),type:j%3,y:c.height(x,-d)-.92,light:1.02+rng()*.45})
    }
    // The wooded ridge across the inlet sits well beyond the tee.
    // Keep the gap between the cliff and the far bank open to play.
    const ridge=(x,z)=>c.sea-6+(56-c.sea-16*smooth(20,450,x))*smooth(-80,40,z)+2.12*Math.sin(.025*x)
    const heights=new T.PlaneGeometry(1020,160,48,4)
    heights.rotateX(-Math.PI/2)
    for(let i=0;i<heights.attributes.position.count;i++){
      const x=heights.attributes.position.getX(i),z=heights.attributes.position.getZ(i)
      heights.attributes.position.setY(i,ridge(x,z))
    }
    heights.computeVertexNormals()
    mesh(scene,heights,new T.MeshBasicMaterial({color:0x43532c,fog:false}),0,0,164,false)
    for(let row=0;row<6;row++)for(let j=0;j<87;j++){
      const x=-392+10.1*j+rng()*9, d=-115-20*row-rng()*9
      const y=ridge(x,-d-164)-1
      const h=20+2.11*row+Math.sin(.015*x)*1.68+rng()*8.7+13*smooth(243,-229,x)
      forest.push({x,d,h,w:h*.79,type:j%3,y,distant:true,light:.87+rng()*.42})
    }
  }
  if(!c.coast)for(let j=0;j<240;j++){
    const h=12+rng()*15
    plant(c.turn+(rng()-.5)*210,c.length+42+rng()*69,h,h*(.8+.55*rng()),j%3)
  }
  if(!c.coast || c.number===4 || c.number===5){
    for(let d=10;d<140;d+=6+rng()*10) {
      const h=8+rng()*7
      plant(18+3*rng()+d*.09,d,h,h*1.3,Math.floor(rng()*3))
      plant(-21-9*rng(),d+3,h*.88,h*1.1,Math.floor(rng()*3))
    }
    if(c.number===4){
      for(let j=0;j<43;j++){
        const d=22+j*2.13
        const h=7.7+rng()*8.6
        plant(9.22+.135*d+rng()*3,d,h,h*1.19,j%3)
      }
      for(let j=0;j<65;j++){
        const d=173+j*2.6
        const h=7.7+rng()*9
        plant(c.center(d)-39-rng()*14,d,h,h*1.18,j%3)
      }
      for(let j=0;j<64;j++){
        const d=326+rng()*80,h=6.42+rng()*7.41
        plant(8-rng()*47,d,h,h*1.18,j%3)
      }
      for(let j=0;j<14;j++){
        const h=3.3+rng()*4.2
        plant(26+rng()*5,353+rng()*21,h,h*.81,j%3)
      }
      for(let j=0;j<88;j++){
        const d=375+rng()*54
        const h=3.2+rng()*3.6
        plant(7+rng()*38,d,h,h*1.33,j%3)
      }
    }
    if(c.number===2){
      // The far ridge closes the gap between the two groves.
      const grove=random(2642)
      for(let i=0;i<27;i++){
        const x=-61+3.7*i,d=-31-grove()*17
        const h=4.5+grove()*3.8
        forest.push({x,d,h,w:h*1.43,y:c.height(x,-d)-1.12,type:i%3,light:.119+.11*grove()})
      }
      // Taller cypresses break the low ridge on either side.
      for(const [x,d,h,w] of [[-51,245,9.6,11],[-53,246,8.1,9],[-49.5,247,11.1,9.3],[-55,248,9.4,10],
        [-48,239,11.6,10.7],[-45.2,235,10.12,11.8],[-40.9,236,11.3,10.5],[-38.6,232,9.1,9.2],
        [-44,243,7.4,8],[-42,242,9.2,9],[-54,240,10.5,11],[-49,240,8.8,8.8],
        [16,248,7.1,9],[15,244,9.5,9],[17,253,9,8],[9,249,5.3,7],[14,246,6.5,6],
        [8,254,6.2,5],[12,256,7.1,6],[16,255,6.2,5],[17,258,4.6,8]]){
        forest.push({x,d,h,w,y:c.height(x,-d),type:0,light:.113})
      }
      // Understorey on the fairway side of the path. In the low
      // return angle the leaves screen the road between the trunks.
      for(let j=0;j<34;j++){
        const x=-53+.39*j,d=248+1.81*Math.cos(.57*j)+3.5*grove()
        const h=2.38+2.87*grove()
        forest.push({x,d,h,w:2.06*h,y:c.height(x,-d)-.12*h,type:2,light:.086+.083*grove()})
      }
      // Rounded crowns behind the gallery.
      for(let j=0;j<17;j++){
        const x=9.1+.63*j,d=247.7+5.8*grove()
        const h=3.14+3.3*grove()
        forest.push({x,d,h,w:h*1.4,y:c.height(x,-d)-.07*h,type:j%3,light:.067+.07*grove()})
      }
      for(const [x,d,h] of [[16,290,8.6],[21,280,8],[16,271,7],[23,264,10],[13,250,7.6],[16,244,8.2],[12,234,8.4]]){
        plant(x,d,h,h*1.14,0)
      }
      for(let i=0;i<22;i++){
        const d=6+i*2.28
        plant(6.5+.21*d+2*rng(),d,6+rng()*4,9+rng()*5,i%3)
      }
      for(let i=0;i<12;i++){
        const u=6+i*2.29
        const [dx,dd]=secondPoint(u,-26-rng()*12)
        plant(c.turn+dx,c.length+dd,4+rng()*3,7+rng()*4,i%3)
      }
      for(let i=0;i<35;i++){
        const u=-42+i*2.5
        const v=-62-rng()*14
        const h=5+rng()*4
        plant(c.turn+u,c.length+v,h,h*1.3,i%3)
      }
    }
    if(c.number===1){
      plant(26,208,13,15,0)
      plant(31,216,12,13,2)
      plant(-22,226,12,14,0)
      plant(-23,254,10,11,2)
    }
    if(c.number===3){
      plant(17.72,19.4,10.9,9.1,0)
      for(let i=0;i<35;i++){
        const d=66+rng()*105,x=-17-rng()*64
        plant(x,d,5.5+rng()*4,10+rng()*6,i%3)
      }
      const grove=random(22753)
      for(let i=0;i<89;i++){
        const x=-21+1.28*i,d=143+24*grove()
        if(x<39)continue
        const h=10.2+3.4*grove()
        forest.push({x,d,h,w:h*(.83+.57*grove()),type:i%3,y:c.height(x,-d),light:.53+.33*grove()})
      }
      for(let i=0;i<58;i++){
        const x=-27-1.61*i,d=177+18*grove(),h=7.5+3.7*grove()
        forest.push({x,d,h,w:h*(.94+.53*grove()),type:i%3,y:c.height(x,-d),light:.47+.62*grove()})
      }
      for(let i=0;i<38;i++){
        const x=-63+4.11*i,d=-42-22*grove(),h=42+7*grove()
        forest.push({x,d,h,w:h*(.79+.46*grove()),type:i%3,y:c.height(x,-d),light:1.01+.16*grove()})
      }
      for(let i=0;i<23;i++){
        const x=-43+3.71*i,d=339-.42*x+5*grove(),h=14.1+5.2*grove()
        forest.push({x,d,h,w:h*(.79+.46*grove()),type:i%3,y:c.height(x,-d),light:.45+.16*grove()})
      }
      plant(-65,265,13.4,13,1)
      plant(-68,258,9,10,0)
      for(let i=0;i<16;i++){
        plant(c.turn+19+i*1.6,c.length+9+rng()*25,7+rng()*6,11,i%3)
      }
    }
    if(c.number!==1){
      plant(10.5,14,14,15,0)
      plant(12.1,16,11,12,0)
    }
    if(c.number!==1)plant(-16,21,9,12,1)
    else {
      plant(-16.6,21.6,6.05,8.03,0)
      plant(-8.7,18.78,5.76,4.92,1)
      for(const [x,d,h,w,type] of [
        [-14.15,23,4.43,6.1,0],[-15.14,39.1,4.2,7.11,0],[-13.61,47,4.38,5.1,0],
        [9.44,44.1,7.61,8.31,0],[9.97,55.69,6.11,8,0],[11.5,60,6.11,6.9,0],
        [-37,109,8.47,12,0],[-38,107,9,14,0],[-41,112,8.1,11,1],[23.44,111.11,9.4,14,0],
        [22,124,8.1,11,1],[22.2,114,8.9,11,0]
      ])plant(x,d,h,w,type)
    }
  }
  if(c.number===1){
    // Open sightline through the trees to the adjoining fairway.
    for(let i=0;i<95;i++){
      const across=-93+rng()*166,along=106+rng()*24
      const h=7.2+rng()*7
      plant(c.turn+across*.844+along*.537,c.length-across*.537+along*.844,h,h*1.5,i%3)
    }
  }
  if(c.number===1){
    // Keep the terrace clear. The two oaks in front of the roofs have
    // detailed branches in the foreground pass.
    for(const tree of forest){
      const pavilion=tree.x< -14&&tree.x> -59&&tree.d>66&&tree.d<226
      const terrace=tree.d>=235&&tree.d<=318&&tree.x>=-31&&tree.x<=21
      if(!pavilion&&!terrace)continue
      tree.x-=39
      tree.y=c.height(tree.x,-tree.d)
    }
    for(const [x,d,h,w,type,light] of [
      [-28,239,14,15,0,.42],[-21,241,13,14,0,.46],[-15.5,249,12,15,1,.42],
      [-11,257,13,18,1,.35],[-7.4,263,13,19,2,.38],[-5.3,261.5,12,15,1,.38],
      [-19,264,14,19,1,.33],[-3.5,285,11,14,0,.33],[3,297,10.2,14,2,.35],
      [17.1,285,11.3,16,0,.48],[18,289,9,14,1,.55],[22.1,290,8.4,9,0,.47],
      [21,212,15,11.6,2,1.07],[22,211,17.1,10.2,0,1.46],[21,215,10.7,11,0,.84],
      [24,203,12,10,0,.75],[-23,241,15,13,0,.51],[-7,246,11.6,14,0,.77],
      [19.1,99,15.5,13,1,1.24],[22,121,16,13,0,1.11],[20,136,16.3,15,0,1.19],
      [16.1,154,17.7,15,0,1.52],[14.81,166,18.5,15.6,0,1.48],
      [15.31,181,19.5,14.4,0,1.41],[15.1,193,16,13,0,1.18]
    ])forest.push({x,d,y:c.height(x,-d),h,w,type,light})
    // High crowns on the ridge and the sunlit upper edge of the woods
    // that runs along the back of the dogleg.
    for(let k=0;k<19;k++){
      const x=-64+k*2.6,d=263+rng()*18
      const h=23+rng()*9
      forest.push({x,d,y:1,h,w:h*1.15,type:k%3,light:1.24+rng()*.55})
    }
    for(let k=0;k<64;k++){
      const x=-126+1.87*k,d=287+rng()*31
      const h=24.8+rng()*7.6
      forest.push({x,d,y:1,h,w:h*1.12,type:k%3,light:.76+rng()*.57})
    }
    for(let k=0;k<64;k++){
      const x=4+k*3.4,d=435+rng()*9.5
      const h=12.4+rng()*3.76+6*smooth(72,15,x)
      forest.push({x,d,y:-4.18,h,w:h*1.48,type:k%3,light:1.48+rng()*.46})
    }
  }
  if(c.number===1){
    // Retain the original order of the planted trees so the seed and
    // viewing variants on the tee and drive stay unchanged.
    for(const t of forest){
      const tee=t.d>0&&t.d<66&&t.x> -24&&t.x<28
      t.replaced=tee||onFirstApproach(t.x,t.d)
      if(t.replaced)continue
      firstRidge(c,t)
      if(t.d>0&&t.d<148){
        const edge=t.x>0?.052:.073
        const limit=1.38+edge*(t.d+4.33)-t.y
        if((t.x< -25||t.x>23)&&t.h>limit){
          t.w*=Math.sqrt(Math.max(1.76,limit)/t.h)
          t.h=Math.max(1.76,limit)
        }
      }
      if(t.cast)shade.shadow(t.x,-t.d,t.h,t.w*.44)
    }
    woodland(scene,c,shade)
  }
  if(c.number===15){
    for(const t of forest){
      t.replaced=aboveFifteenth(t.x,t.d)
      if(t.d>0&&t.d<99)t.light*=.49
      if(t.d<166&&t.x>31){
        t.light*=1.44
        t.warm=true
      }
    }
    fifteenthGrove(scene,c,shade)
  }
  return treeBatches(scene,forest,c.sun)
}

const names=['tree_small_02','island_tree_01','jacaranda_tree']
function foliage(name,variant,light){
  return texture(name+'_'+[0,135,245][variant]+'_'+light+'.webp',true,false)
}

export function preloadForest(){
  for(const name of names)for(let v=0;v<3;v++)for(const angle of [-25,-105,-170])foliage(name,v,angle)
}

export function treeBatches(scene,forest,sun){
  const groups=[]
  for(let i=0;i<names.length;i++) for(let variant=0;variant<3;variant++){
    const items=forest.filter((t,j)=>!t.replaced && t.type===i && Math.floor(j/5)%3===variant)
    const light=sun.z<-.79?-170:sun.z>.7?-25:-105
    const map=foliage(names[i],variant,light)
    const mat=new T.MeshBasicMaterial({map,alphaTest:.33,side:T.DoubleSide,fog:!items.some(t=>t.warm||t.distant)})
    const geo=new T.PlaneGeometry(1,1)
    const trees=new T.InstancedMesh(geo,mat,items.length)
    const matrix=new T.Matrix4(),color=new T.Color()
    items.forEach((t,j)=>{
      matrix.makeScale(t.w*1.38,t.h*1.38,1).setPosition(t.x,t.y+t.h*.48,-t.d)
      trees.setMatrixAt(j,matrix)
      color.setRGB(t.warm?2.13:1.95,1.94,t.warm?.78:1.48)
      if(t.distant)color.setRGB(1.49,1.87,1.54)
      trees.setColorAt(j,color.multiplyScalar(t.light))
    })
    mat.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
        vec3 center=instanceMatrix[3].xyz;
        vec3 dir=normalize(vec3(cameraPosition.x-center.x,0.,cameraPosition.z-center.z));
        vec3 offset=vec3(dir.z,0.,-dir.x)*position.x*instanceMatrix[0][0]+vec3(0.,position.y*instanceMatrix[1][1],0.);
        vec4 mvPosition=modelViewMatrix*vec4(center+offset,1.);
        gl_Position=projectionMatrix*mvPosition;
      `)
    }
    scene.add(trees)
    groups.push(trees)
  }
  return groups
}
