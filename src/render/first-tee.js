import * as T from 'three'
import { random } from '../game/course.js'
import { smooth } from '../game/physics.js'

// The light rakes across the opening tee. Mower streaks and dry tips
// are fixed in the turf, so they stay put as the camera cranes away.
export const teeColor=`
    if(dTee> -14.&&dTee<53.&&abs(q.x)<11.){
      float x=q.x,z=dTee;
      float edge=vShore.y+.056*noise+.029*grain;
      float lawnCut=1.-smoothstep(-.042,.027,edge);
      float tips=smoothstep(.1,.34,dry+1.11*mottling+1.78*noise+.88*broad+.74*grain);
      float clumps=1.72*mottling+1.21*noise+.77*blade+.82*grain+1.51*broad;
      float seams=sin(x*6.59+z*.78+1.72*mottling);
      float mowing=smoothstep(-.92,.92,seams)-.5;
      float closeCut=1.-smoothstep(.31,3.01,z);
      vec3 turfSun=mix(vec3(.101,.145,.028),vec3(.137,.188,.029),smoothstep(-.32,2.77,z));
      turfSun*=1.+clumps*(1.+.24*closeCut)+.074*mowing+tips*vec3(.26,.091,.39);
      // Shadow from the grandstand ends just under the near tee block.
      float stand=smoothstep(-.137,.152,x+1.385+.059*z+noise*.32);
      float standBack=smoothstep(-.058,.097,z-.367*x-2.11+.15*noise);
      float light=max(standBack,stand);
      vec3 grass=turfSun*mix(vec3(.621,.954,.99),vec3(1.),light);
      vec2 cube=q-(x<0.?vec2(-1.755,.016):vec2(1.66,-.065));
      float contact=abs(cube.x)+abs(cube.y);
      grass*=.51+.49*smoothstep(.119,.216,contact);
      // The longer blades in the collar cast across the first cut.
      float lip=1.-smoothstep(.08,.68,edge);
      float sideLight=smoothstep(-3.99,-3.52,x+.09*z)*(1.-smoothstep(3.02,3.76,x));
      float occlusion=1.-.45*(1.-smoothstep(.02,.16,abs(edge-.017)));
      vec3 roughColor=vec3(.076,.103,.013)*(1.+1.51*clumps);
      grass=mix(roughColor,grass,lawnCut)*occlusion;
      light=mix(.66*sideLight*lip,light,lawnCut);

      // On the lower tee one diagonal gap in the grove leaves a strip
      // of sun, with a second, narrower gap beyond the next markers.
      float field=smoothstep(4.88,5.36,z);
      float blotch=mottling*1.78+noise*1.17+grain*.43+1.96*broad;
      float west=smoothstep(-4.93,-4.25,x+.46*(z-7.)+blotch*.84);
      float east=1.-smoothstep(.41,.92,x+.021*(z-7.)+blotch*1.29);
      float lower=1.-smoothstep(13.81,16.07,z-.098*x+1.45*blotch);
      float shelf=(1.-smoothstep(2.63,3.04,abs(x+.086*(z-22.))))*
        smoothstep(16.27,16.6,z)*(1.-smoothstep(25.88,26.58,z));
      float gleam=smoothstep(15.92,16.98,z+x*.15+blotch)*(1.-smoothstep(20.1,21.2,z+.16*x+blotch));
      float alley=smoothstep(23.,37.,z);
      float banding=sin(.568*z-.27*x+2.11*mottling+grain);
      float lane=mix(west*east*(.94*lower+.64*gleam),.056+.93*smoothstep(.22,.63,banding),alley);
      vec3 bank=mix(vec3(.066,.094,.012),vec3(.108,.149,.023),shelf);
      bank*=1.+clumps*1.21+tips*vec3(.3,.17,.31);
      grass=mix(grass,bank*mix(vec3(.63,.86,.78),vec3(1.),lane),field);
      light=mix(light,lane,field);
      // Pale raised concrete separates the asphalt from the grass.
      float road=1.-band(path,0.);
      float inner=1.-smoothstep(3.91,4.43,x-.24*max(12.-z,0.));
      float curb=(1.-band(abs(path),.195-.083*smoothstep(10.,15.,z)))*inner;
      float sunCurb=(1.-smoothstep(11.94,14.16,z))*(1.-smoothstep(5.2,7.,x));
      grass=mix(grass,vec3(.173,.146,.109)*(1.+grain*.86+noise),road);
      grass=mix(grass,vec3(1.28,1.118,.83)*(1.+noise),curb);
      light=mix(light,.25+.37*sunCurb,road);
      light=mix(light,sunCurb,curb);
      float cover=smoothstep(-14.,-6.,z)*(1.-smoothstep(35.,53.,z))*(1.-smoothstep(6.2,11.,abs(x)));
      base=mix(base,grass,cover);
      canopy=mix(canopy,light,cover);
    }
`

// Roots follow the actual rolled shoulder of the tee. A single
// two-sided batch gives the grass a silhouette against the lower bank.
export function teeRough(scene,course){
  const rng=random(1381),positions=[],colors=[]
  const dryBank=course.number===3
  for(let i=0;i<4200;i++){
    const d=-2.4+rng()*7.7,x=(i%2===0?-1:1)*(2.53+rng()*1.68)
    const edge=course.teeEdge(x,d)
    if(edge<.025||edge>.87)continue
    const tuft=.026+.062*smooth(.02,.24,edge)*smooth(.98,.5,edge)
    const light=dryBank?.39:x<0?.33+.61*smooth(-3.99,-3.52,x+.09*d):.27+.53*smooth(3.87,3.24,x)
    const y=course.height(x,-d)-.021
    const lean=.017*(rng()-.2)
    for(let blade=0;blade<9;blade++){
      const u=x+.067*(rng()-.5),v=d+.081*(rng()-.5)
      const size=.015+tuft*(.59+.43*rng()),width=.0037+.005*rng()
      const tip=u+lean+.032*(rng()-.42)
      positions.push(u-width,y,-v,u+width,y,-v,tip,y+size,-v+.033*(rng()-.5))
      const dry=rng(),sun=light*(.58+.76*rng())
      for(const k of [.34,.53,1.16]){
        const c=255*k*sun
        colors.push(c*(.055+.043*dry),c*(.091+.049*dry),c*(.009+.019*dry))
      }
    }
  }
  if(dryBank)for(let i=0;i<3470;i++){
    const d=6.2+9.42*rng(),x=-3.26-.057*d-4.38*rng()
    const y=course.height(x,-d)-.012
    const stem=.14+.16*rng()+.05*Math.sin(x*4.6+d*2.1)
    const shade=.57+.34*smooth(6.1,8.2,d)
    for(let blade=0;blade<7;blade++){
      const u=x+.136*(rng()-.5),v=d+.12*(rng()-.5)
      const h=stem*(.61+.54*rng()),width=.005+.013*rng()
      positions.push(u-width,y,-v,u+width,y,-v,u+.08*(rng()-.37),y+h,-v+.071*(rng()-.5))
      const yellow=rng(),light=shade*(.67+.38*rng())
      for(const k of [.33,.58,1.13]){
        const a=255*k*light
        colors.push(a*(.49+.26*yellow),a*(.427+.131*yellow),a*(.092+.113*yellow))
      }
    }
  }
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geom.setAttribute('color',new T.Uint8BufferAttribute(colors,3,true))
  const normals=new Int8Array(positions.length)
  for(let i=1;i<normals.length;i+=3)normals[i]=127
  geom.setAttribute('normal',new T.BufferAttribute(normals,3,true))
  const rough=new T.Mesh(geom,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  rough.receiveShadow=true
  scene.add(rough)
}
