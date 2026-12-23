// The surface of everything people put up for the tournament: painted panels,
// tent canvas, window glass and rails. Structures are plain boxes and planes in
// one colour. The shader finds the size of each face in metres from the screen
// derivatives of its position and texture coordinates, so joints, frames and
// dirt fit every wall without any extra data.

import * as T from 'three'

// Windscreen fabric, laced to the scaffold of a grandstand.
export const SCRIM=0x21392c
// Coated cloth of tents: roofs, walls and drapes in single sheets.
export const CANVAS=0xf3f1ea

// Which kind of surface a flat colour stands for. Bluish dark tones are glass.
export function finishOf(hex){
  if(hex===SCRIM)return 'SCRIM'
  if(hex===CANVAS)return 'CANVAS'
  const r=hex>>16&255,g=hex>>8&255,b=hex&255
  const light=.2126*r+.7152*g+.0722*b
  if(light<116&&b>r*1.14&&b>=g)return 'GLASS'
  return light>150?'PANEL':'RAIL'
}

const functions=/* glsl */`
  varying vec2 vFace;
  float builtHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float builtNoise(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(builtHash(i),builtHash(i+vec2(1.,0.)),f.x),mix(builtHash(i+vec2(0.,1.)),builtHash(i+1.),f.x),f.y);
  }
  // A line of width w, drawn no thinner than a pixel but then fainter.
  float builtLine(float d,float w,float pixel){
    float wide=max(w,pixel);
    return (1.-smoothstep(.5*wide,.5*wide+pixel,d))*min(1.,w/wide);
  }
  struct Built{vec3 tint;vec3 bend;float gloss;float shade;float pane;};
`
const measure=/* glsl */`
  Built built=Built(vec3(1.),vec3(0.),0.,1.,0.);
  {
    #if defined(BUILT_GLASS)
      const bool isGlass=true,isPanel=false;
    #elif defined(BUILT_STUCCO)
      // Villas: the frames and bars of their windows are modelled.
      float paint=dot(vColor.rgb,vec3(.2126,.7152,.0722));
      bool isGlass=paint<.024,isPanel=paint>.12;
    #elif defined(BUILT_PANEL)||defined(BUILT_PRINT)||defined(BUILT_CANVAS)
      const bool isGlass=false,isPanel=true;
    #elif defined(BUILT_RAIL)||defined(BUILT_SCRIM)
      const bool isGlass=false,isPanel=false;
    #else
      // Buildings merged into one mesh carry their colours in the vertices.
      float paint=dot(vColor.rgb,vec3(.2126,.7152,.0722));
      bool isGlass=paint<.17&&vColor.b>vColor.r*1.3&&vColor.b>=vColor.g,isPanel=!isGlass&&paint>.3;
    #endif
    vec3 at=cameraPosition-vViewPosition*mat3(viewMatrix);
    vec3 px=dFdx(at),py=dFdy(at);
    vec2 ux=dFdx(vFace),uy=dFdy(vFace);
    float det=ux.x*uy.y-ux.y*uy.x;
    vec3 face=normalize(cross(px,py)+vec3(0.,1e-9,0.));
    if(abs(det)>1e-14){
      vec3 across=(px*uy.y-py*ux.y)/det,along=(py*ux.x-px*uy.x)/det;
      vec2 size=clamp(vec2(length(across),length(along)),vec2(.001),vec2(400.));
      vec2 uv=clamp(vFace,0.,1.),m=uv*size;
      float pixel=max(length(px),length(py));
      float big=smoothstep(.35,.7,min(size.x,size.y));
      float level=abs(face.y),wall=1.-smoothstep(.12,.3,level),slope=(1.-wall)*(1.-smoothstep(.985,.998,level));
      across=normalize(across);along=normalize(along);
      float near=1.-smoothstep(.01,.06,pixel),mid=1.-smoothstep(.05,.3,pixel);
      // Wide classes of size: with narrow ones the measuring error of a long
      // wall would change the seed from pixel to pixel.
      vec2 seed=floor(log2(size)*7.31+40.37);
      #ifdef BUILT_SCRIM
      {
        // The scaffold has a standard every two metres and a ledger every
        // lift. The cloth is tied to them at every half metre, bellies out in
        // between and shows the tubes against the light behind it.
        float bays=max(1.,floor(size.x/2.07+.5)),bay=size.x/bays,at1=fract(m.x/bay),post=min(at1,1.-at1)*bay;
        float lifts=max(1.,floor(size.y/2.+.5)),lift=size.y/lifts,up1=fract(m.y/lift),ledger=min(up1,1.-up1)*lift;
        float id=floor(min(m.x/bay,bays-.01)),own=builtHash(vec2(id,seed.x));
        float tie=(fract(m.y/.5)-.5)*.5,reach=length(vec2(post,tie));
        float belly=cos(3.14159*at1)*(.7+.6*own),sag=cos(3.14159*up1);
        float crease=sin(atan(tie,post+.02)*7.+own*6.)*exp(-reach*5.5);
        float drape1=sin(m.x*9.+5.*builtNoise(m*vec2(1.1,.5)+own*9.))*(.35+.65*builtNoise(m*.9+seed));
        built.bend=mid*(across*(.11*belly+.1*crease+.055*drape1)+along*(.05*sag-.06*crease));
        float brace=abs(mod(id,2.)<.5?at1-up1:at1-1.+up1)*bay*lift/length(vec2(bay,lift));
        float tube=max(max(builtLine(post,.05,pixel),builtLine(ledger,.05,pixel)),.6*builtLine(brace,.05,pixel));
        float seam=builtLine(abs(fract(m.y/1.83+.31)-.5)*1.83,.022,pixel);
        float eyelet=near*(1.-smoothstep(.009,.009+pixel,length(vec2(post-.03,tie))));
        float weave=1.+near*(1.-smoothstep(.0015,.004,pixel))*.35*(builtNoise(m*vec2(420.,420.))-.5);
        // Sun and salt bleach it from the top. The foot takes the mud.
        float faded=smoothstep(.2,1.,uv.y)*(.6+.8*builtNoise(m*vec2(.7,.25)+seed.yx));
        built.tint=vec3(weave)*mix(vec3(1.),vec3(1.32,1.24,1.3),.6*faded)*(1.-.26*tube)*(1.-.22*seam)*(.9+.2*own);
        built.tint=mix(built.tint,vec3(3.,2.1,2.4),.8*eyelet);
        built.tint=mix(built.tint,vec3(2.6,1.5,1.5),.42*exp(-m.y/.16)*(.4+.8*builtNoise(m*vec2(5.,2.))));
        built.shade=(1.-.4*exp(-m.y/.3))*(1.-.75*(1.-smoothstep(.03,.05+pixel,m.y-.05*builtNoise(vec2(m.x*1.3,2.)))));
      }
      #else
      if(isGlass){
        vec2 count=max(vec2(1.),floor(size/vec2(1.24,2.1)+.5)),grid=uv*count;
        vec2 id=floor(min(grid,count-.001)),in1=fract(grid),part=size/count;
        vec2 e=min(in1,1.-in1)*part;
        float frame=big*wall*max(builtLine(e.x,.07,pixel),builtLine(e.y,.08,pixel));
        #ifdef BUILT_STUCCO
          frame=0.;
        #endif
        float luck=builtHash(id+seed);
        // Some panes have a blind part of the way down.
        float blind=wall*big*step(.62,luck)*step(1.-.75*fract(luck*17.),in1.y);
        built.pane=big*wall*(1.-frame);
        built.tint=mix(vec3(1.),mix(vec3(.3),vec3(1.9,1.8,1.6),blind),built.pane);
        built.tint=mix(built.tint,vec3(2.1,1.95,1.8),frame);
        built.bend=built.pane*((luck-.5)*.02*across+(fract(luck*7.)-.5)*.02*along+.006*(builtNoise(m*2.3+luck*9.)-.5)*across);
        built.gloss=built.pane;
      }else{
        // Panels are laid out evenly between the ends of the wall.
        vec2 count=max(vec2(1.),floor(size/vec2(1.22,2.44)+.5)),grid=uv*count;
        vec2 id=floor(min(grid,count-.001)),in1=fract(grid),part=size/count;
        vec2 e=min(in1,1.-in1)*part;
        float luck=builtHash(id+seed);
        float broad=builtNoise(m*.55+seed),fine=builtNoise(m*4.7+seed.yx);
        float grain=mix(.5,builtNoise(m*38.),near);
        float dirt=0.;
        if(isPanel){
          #if defined(BUILT_STUCCO)||defined(BUILT_PRINT)||defined(BUILT_CANVAS)
            const float jointed=0.;
          #else
            const float jointed=1.;
          #endif
          float joint=jointed*big*wall*max(builtLine(e.x,.011,pixel),.7*builtLine(e.y,.011,pixel));
          // Screws a hand apart beside the joints.
          vec2 screw=vec2(min(in1.x,1.-in1.x)*part.x-.035,(fract(m.y/.4)-.5)*.4);
          joint=max(joint,jointed*.6*near*big*wall*(1.-smoothstep(.004,.004+pixel,length(screw))));
          // Welded strips of canvas on a slope, drawn tight between the frames.
          float bay=size.x/max(1.,floor(size.x/2.4+.5)),strip=abs(fract(m.x/bay+.5)-.5)*bay;
          joint=max(joint,.55*big*slope*builtLine(strip,.03,pixel));
          float pull=sin(m.x*5.3+2.6*builtNoise(m*vec2(.8,.35)))*exp(-strip*1.3);
          built.bend=big*(wall*(jointed*(luck-.5)*.022*across+jointed*(fract(luck*9.)-.5)*.014*along
            +.03*mid*(builtNoise(m*vec2(1.3,.8)+luck*31.)-.5)*across)
            +slope*(.07*mid*pull*across+.05*mid*(builtNoise(m*vec2(2.2,.7))-.5)*across));
          #ifdef BUILT_CANVAS
            // Creases left from the bag, and widths of cloth welded together.
            built.bend+=mid*.05*((builtNoise(m*vec2(3.1,1.3)+seed)-.5)*across+(builtNoise(m*vec2(1.7,2.9)+9.)-.5)*along);
            joint=max(joint,.3*big*wall*builtLine(abs(fract(m.x/1.52+.2)-.5)*1.52,.02,pixel));
          #endif
          #ifdef BUILT_STUCCO
            // Trowelled plaster.
            built.bend+=mid*wall*.1*((builtNoise(m*17.)-.5)*across+(builtNoise(m*17.+40.)-.5)*along);
          #endif
          #ifdef BUILT_PRINT
            // A printed sheet laced to its frame pulls from the corners and
            // sags in between.
            vec2 c=min(uv,1.-uv)*size;
            float slack=sin((c.x-c.y)*9.+3.*builtNoise(m*1.7))*exp(-length(c)*1.6)+.5*sin(m.x*3.1+2.*builtNoise(m*.8));
            built.bend+=mid*big*.06*slack*normalize(across-along*sign(uv.y-.5));
            joint=max(joint,.35*big*builtLine(abs(min(c.x,c.y)-.05),.006,pixel));
          #endif
          // Rain runs down from the top edge and splashes soil up from the ground.
          float run=builtNoise(vec2(m.x*7.3+seed.x,m.y*.45)),drop=size.y-m.y;
          dirt+=big*wall*.34*smoothstep(.52,.95,run)*exp(-drop*.55)*mid;
          dirt+=big*wall*(.25+.75*fine)*exp(-m.y/.24)*.8;
          dirt+=big*(1.-wall)*.25*smoothstep(.45,.8,broad);
          built.tint*=1.-.52*joint;
          built.tint*=1.+jointed*.05*(luck-.5)*big*wall;
        }else{
          // Paint worn at the edges of rails and posts.
          vec2 rim=min(uv,1.-uv)*size;
          float worn=near*smoothstep(.55,.8,fine)*(1.-smoothstep(.002,.012,min(rim.x,rim.y)));
          built.tint*=1.+.35*worn;
          dirt+=.3*smoothstep(.5,.9,broad);
        }
        #ifdef BUILT_STUCCO
        if(slope>.5&&big>.5){
          // Clay pantiles run in channels up the slope; shakes and slates are
          // laid with broken joints. Each course throws a line of shade.
          bool clay=vColor.r>vColor.b*2.2;
          float course=clay?.34:.21,step1=clay?.23:.19;
          float up1=m.y/course,row=floor(up1),lap=fract(up1);
          float x1=m.x/step1+(clay?0.:.5*mod(row,2.)+.35*builtHash(vec2(row*7.31,seed.y+3.7)));
          float own=builtHash(vec2(floor(x1)*7.13+row*3.71,row*11.37-floor(x1)*2.19)+seed),gap=abs(fract(x1)-.5);
          vec2 span=fwidth(m);
          float side=1.-smoothstep(.25*step1,.8*step1,span.x),rows=1.-smoothstep(.25*course,.8*course,span.y);
          float butt=smoothstep(.72,1.,lap)*rows;
          built.tint*=mix(1.,mix(.72,1.26,own),side*rows);
          built.tint*=1.-.5*butt-(clay?.45:.38)*side*(clay?1.:rows)*smoothstep(clay?.3:.44,.5,gap);
          built.bend+=(clay?.55*side*sin(6.2832*x1):.16*side*rows*(own-.5))*across+.22*butt*along;
          // Lichen on the weather side, soot below the ridge.
          built.tint=mix(built.tint,vec3(.95,1.02,.72),.3*smoothstep(.55,.85,broad)*fine);
        }
        #endif
        built.tint*=1.+.1*(broad-.5)+.07*(fine-.5)*mid+.06*(grain-.5);
        built.tint*=mix(vec3(1.),vec3(.6,.53,.43),clamp(dirt,0.,.85));
        // Ground and eaves hide part of the sky from the foot and head of a wall.
        built.shade=1.-big*wall*(.34*exp(-m.y/.42)+.14*exp(-(size.y-m.y)/.3));
        built.gloss=.25*(1.-dirt)*(1.-.4*fine);
      }
      #endif
    }
  }
  #ifdef BUILT_STUCCO
    // Garden shrubs share the mesh of the villa. Leaves catch the light one
    // by one with dark gaps in between.
    // Their greens are the only colours here with next to no blue or red.
    if(vColor.g>vColor.b*2.2&&vColor.r<vColor.g*1.3&&vColor.g<.2){
      vec3 at=cameraPosition-vViewPosition*mat3(viewMatrix);
      // Look at the bush from the side it faces, so that leaves never smear.
      vec3 way=abs(normalize(vNormal*mat3(viewMatrix)));
      vec2 a=way.y>.7?at.xz:way.x>way.z?at.zy+3.7:at.xy;
      float leaf=builtNoise(a*19.)*.6+builtNoise(a.yx*43.+7.)*.4,clump=builtNoise(a*4.1+3.);
      // Twigs stand out at the edge with sky between them.
      if(abs(dot(normalize(vNormal),normalize(vViewPosition)))<.62*(1.-leaf)-.05)discard;
      built.tint=vec3(.35+1.3*leaf*leaf+.5*clump)*mix(vec3(1.),vec3(1.25,1.1,.7),leaf*clump);
      built.bend=(vec3(leaf,builtNoise(a*23.+31.),builtNoise(a.yx*21.+13.))-.5)*1.5;
      built.gloss=0.;built.pane=0.;built.shade=1.;
    }
  #endif
  diffuseColor.rgb*=built.tint*built.shade;
`

// Panes mirror the sky, and below it the trees across the course.
const mirror=/* glsl */`
  if(built.pane>0.){
    vec3 away=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
    float turn=atan(away.x,away.z);
    float ridge=.04+.2*builtNoise(vec2(turn*7.,3.))+.07*builtNoise(vec2(turn*31.,9.));
    float open=smoothstep(-.012,.02,away.y-ridge);
    float leaves=.6+.8*builtNoise(vec2(turn*60.,away.y*60.));
    // Two sheets of glass reflect twice.
    reflectedLight.indirectSpecular*=mix(vec3(1.),mix(vec3(.17,.2,.12)*leaves,vec3(1.),open)*2.1,built.pane);
  }
`

// White coated cloth lets a sixth of the sun through. Under a tent roof the
// whole sheet glows, and a wall in the shade takes some of that light on.
const translucent=/* glsl */`
  #if NUM_DIR_LIGHTS > 0
    float behind=max(0.,-dot(normal,directionalLights[0].direction));
    reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*RECIPROCAL_PI*behind*(gl_FrontFacing?.05:.17);
  #endif
`

export function built(material,finish=finishOf(material.color.getHex())){
  const clear=!['PANEL','RAIL','PRINT','SCRIM','CANVAS'].includes(finish)
  if(finish==='CANVAS')material.side=T.DoubleSide
  if(material.isMeshStandardMaterial)material.roughness={GLASS:.5,PANEL:.78,STUCCO:.95,MIXED:.82,SCRIM:.94,CANVAS:.72}[finish]??.66
  material.customProgramCacheKey=()=>'built-'+finish
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 vFace;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFace=uv;')
    shader.fragmentShader='#define BUILT_'+finish+'\n'+shader.fragmentShader
      .replace('#include <common>','#include <common>\n'+functions)
      .replace('#include <color_fragment>','#include <color_fragment>\n'+measure)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor-built.gloss*(1.-built.pane),.07,built.pane);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        normal=normalize(normal+mat3(viewMatrix)*built.bend);`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        totalEmissiveRadiance*=built.tint*built.shade;`)
      .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n'+(finish==='CANVAS'?translucent:clear&&material.isMeshStandardMaterial?mirror:''))
  }
  return material
}
