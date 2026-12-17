import * as T from 'three'
import { mesh, texture } from './common.js'


function surfaceMesh(course) {
  // Dense samples across sand lips, tee boxes and the putting surface.
  // Columns follow each dogleg so extra precision stays near the player.
  const cols=[],rows=[]
  for(let x=-187;x<189;x+=Math.abs(x)<9?.34:Math.abs(x)<34?.52:Math.abs(x)<68?1.35:6)cols.push(x)
  for(let d=-93;d<course.length+138;d+=d<-8||d>course.length+32?3.6:
    d<14||d>course.length-28?.32:.74)rows.push(d)
  const n=cols.length*rows.length, xyz=new Float32Array(n*3), cut=new Float32Array(n*4)
  const coast=new Float32Array(n*2),indices=[]
  let i=0
  for(const d of rows) {
    const cx=course.center(Math.min(d,course.length))
    for(let j=0;j<cols.length;j++,i++) {
      const x=cols[j]+cx
      xyz[i*3]=x
      xyz[i*3+1]=course.height(x,-d)
      xyz[i*3+2]=-d
      cut[i*4]=course.cut(x,d)
      cut[i*4+1]=course.green(x,d)
      cut[i*4+2]=course.sand(x,d)
      cut[i*4+3]=Math.abs(x-course.path(d))-1.5+Math.max(0,d-course.length+29)
      coast[i*2]=course.shore(x,d)
      coast[i*2+1]=course.teeEdge(x,d)
      if(j && i>=cols.length) {
        const a=i-cols.length
        indices.push(a-1,a,i, a-1,i,i-1)
      }
    }
  }
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.BufferAttribute(xyz,3))
  geom.setAttribute('zones',new T.BufferAttribute(cut,4))
  geom.setAttribute('bank',new T.BufferAttribute(coast,2))
  geom.setIndex(indices)
  geom.computeVertexNormals()
  return geom
}

const varyings = `
varying vec4 vAreas;
varying vec2 vShore;
varying vec3 vTerrain;
`
const helpers = `
uniform sampler2D turf;
uniform sampler2D sand;
uniform sampler2D rocks;
uniform sampler2D shade;
uniform float showGrid;
uniform vec3 cup;
uniform vec2 shadeSize;
uniform vec2 shadeOffset;
uniform float clock;
uniform vec3 ball;
float band(float value,float boundary) {
  float aa=max(.008,fwidth(value)*.63);
  return smoothstep(boundary-aa,boundary+aa,value);
}
float gridLine(vec2 coord,float width) {
  vec2 delta=abs(fract(coord-.5)-.5);
  vec2 pixel=max(fwidth(coord),vec2(.00005));
  vec2 a=1.-smoothstep(vec2(.0),pixel+width,delta);
  return max(a.x,a.y)*min(1.,.025/max(pixel.x,pixel.y));
}
`

const terrainColor = `
  vec2 q=vTerrain.xz;
  vec2 rel=q-cup.xz;
  float dist=length(cameraPosition-vTerrain);
  vec3 lawn=texture2D(turf,q*.36).rgb;
  vec3 macro=texture2D(turf,q*.018).rgb;
  float micro=texture2D(turf,q*1.3).g;
  float noise=(lawn.g-.378);
  float broad=macro.g-.378;
  float grain=(micro-.378);
  float stripe=sin(q.x*.75+q.y*.23);
  float cut=vAreas.x+.055*noise;
  float green=vAreas.y+.018*noise;
  float trap=vAreas.z+.09*noise;
  float path=vAreas.w;
  float rough=band(cut,0.);
  float putting=1.-band(green,0.);
  float tee=1.-band(vShore.y,0.);
  float apron=(1.-band(green,1.2))*(1.-putting);
  vec3 fairway=vec3(.135,.165,.032)*(1.+.044*stripe+.60*noise+.7*broad+.64*grain);
  vec3 longGrass=mix(vec3(.083,.111,.019),vec3(.059,.092,.017),band(cut,2.1));
  longGrass*=1.+1.27*noise+1.4*broad+.64*grain;
  vec3 base=mix(fairway,longGrass,rough);
  base=mix(base,vec3(.117,.155,.031)*(1.+noise*.62+.68*broad+.72*grain),tee);
  base=mix(base,vec3(.084,.118,.018)*(1.+noise*.55+.52*broad+.5*grain),apron);
  base=mix(base,vec3(.208,.248,.063)*(1.+.22*noise+.35*broad+.48*grain+.018*stripe),putting);
  vec3 sandgrain=texture2D(sand,q*.23).rgb;
  base=mix(base,vec3(.105,.092,.077)*(1.+grain*.45),1.-band(path,0.));
  base=mix(base,vec3(.64,.612,.53),1.-band(abs(path),.125));
  base=mix(base,vec3(.56,.526,.445)*(1.+(sandgrain.g-.45)*.71+grain*.35),1.-band(trap,0.));
  base*=.79+.21*smoothstep(.0,.53,abs(trap));
  float beach=1.-smoothstep(-1.,1.7,vShore.x);
  vec3 stone=texture2D(rocks,q*.117+vTerrain.y*vec2(.061,.12)).rgb;
  base=mix(base,stone*stone*1.9,beach);
  vec2 shadeUv=(q-shadeOffset)/shadeSize;
  float canopy=texture2D(shade,vec2(shadeUv.x,1.-shadeUv.y)).r;

  float teeSun=1.-smoothstep(2.75,4.2,max(abs(q.x-.7),abs(q.y+1.1)));
  float opening=smoothstep(.16,.64,sin(q.y*.36+.049*q.x)+.38*macro.b)*.49;
  canopy=mix(canopy,1.,max(teeSun,opening));
  float sunlight=smoothstep(-2.3,-1.36,q.x-.21*q.y+noise*.15);
  canopy*=mix(.24+.43*smoothstep(0.,.13,noise),1.,sunlight+smoothstep(2.,7.,-q.y)*(1.-sunlight));
  base*=mix(vec3(.29,.39,.49),vec3(1.),canopy);
  base*=1.+.35*grain+.3*noise;
  base*=1.-.47*(1.-smoothstep(-3.,-1.3,q.x-.15*q.y))*teeSun;
  vec2 grassCell=floor(q*565.);
  vec3 p3=fract(grassCell.xyx*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  float fleck=fract((p3.x+p3.y)*p3.z);
  base*=1.+(fleck-.5)*(.36-.2*putting)*(1.-smoothstep(4.,15.,dist));
  float d=length(rel);
  base=mix(base,vec3(.007),1.-smoothstep(.044,.057,d));
  base*=1.-.68*exp(-pow(length(q-ball.xz)/.042,2.))*(1.-smoothstep(.03,.25,abs(vTerrain.y-ball.y)));
  if(showGrid>.001 && green<1.5) {
    vec2 line=rel/.9144;
    vec2 slope=normalize(vNormal).xz;
    vec3 ink=mix(vec3(.62,.75,.42),vec3(.89,.25,.04),smoothstep(.02,.09,length(slope)));
    float lines=gridLine(line,.006);
    float dots=gridLine(line-clock*slope*3.,.036)*gridLine(line,.014);
    base=mix(base,ink,showGrid*(1.-smoothstep(0.,1.5,green))*(lines*.46+dots*.39));
  }
  diffuseColor.rgb=base;
`

export function terrain(scene,c,shade) {
  const mat=new T.MeshLambertMaterial()
  const state={
    turf:{value:texture('turf.webp',false)},sand:{value:texture('sand.webp',false)},
    rocks:{value:texture('rock.webp',false)},shade:{value:shade.map},
    shadeSize:{value:shade.size},shadeOffset:{value:shade.offset},
    cup:{value:c.pin},ball:{value:c.tee.clone()},showGrid:{value:0},clock:{value:0}
  }
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,state)
    shader.vertexShader='attribute vec4 zones; attribute vec2 bank;\n'+varyings+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nvAreas=zones;vTerrain=position;vShore=bank;')
    shader.fragmentShader=varyings+helpers+shader.fragmentShader.replace('#include <map_fragment>',terrainColor)
  }
  mesh(scene,surfaceMesh(c),mat,0,0,0,false)
  return state
}

export function shadeMap(course) {
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=2048
  const size=new T.Vector2(170+Math.abs(course.turn),course.length+160)
  const offset=new T.Vector2(Math.min(course.turn,0)-85,-course.length-90)
  const g=canvas.getContext('2d')
  g.fillStyle='white'
  g.fillRect(0,0,canvas.width,canvas.height)
  g.scale(canvas.width/size.x,canvas.height/size.y)
  g.translate(-offset.x,-offset.y)
  const map=new T.CanvasTexture(canvas)
  function shadow(x,z,h,w) {
    g.save()
    const dir=course.sun, dist=h/dir.y
    g.translate(x-dir.x*dist*.74,z-dir.z*dist*.74)
    g.rotate(Math.atan2(dir.z,dir.x))
    g.scale(dist*.32+w*.5,w)
    const gradient=g.createRadialGradient(0,0,.3,0,0,1)
    gradient.addColorStop(0,'rgba(0,0,0,.86)')
    gradient.addColorStop(.64,'rgba(0,0,0,.73)')
    gradient.addColorStop(1,'rgba(0,0,0,0)')
    g.fillStyle=gradient
    g.fillRect(-1,-1,2,2)
    g.restore()
  }
  return {map,size,offset,shadow}
}
