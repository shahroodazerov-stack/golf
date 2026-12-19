import { facadeBatch } from './facades.js'

// Two rows of low houses on the hill behind the green. Cool window
// reflections and the white return walls show through gaps between trees.
export function fifteenthHouses(scene,c){
  const {building,finish}=facadeBatch(scene,c)
  function villa(x,d,angle,w,depth,eave,clay=false,bright=false){
    const {block,plane,triangle}=building(x,d,angle)
    const roof=clay?0x6c4740:bright?0x535957:0x5c6773
    const ridge=clay?0x887060:bright?0x626765:0xb1c0c3
    const hip=clay?0x9a7266:0xc3d1d4
    const wall=bright?0xe8e5d9:clay?0xbab6a2:0x737a74
    const side=bright?0xa6a295:0x525954
    const pane=bright?0x365159:0x263939
    const trim=bright?0xc4c6ba:0x8c958e
    function hipRoof(x,z,width,depth,y){
      const edge=depth*.5+.49,tall=depth*.152
      const l=x-width*.5-.51,r=x+width*.5+.51
      const a=[l,y,z+edge], b=[r,y,z+edge]
      const p=[l,y,z-edge], q=[r,y,z-edge]
      const delta=Math.min(.53*depth,.42*width)
      const i=[l+delta,y+tall,z],j=[r-delta,y+tall,z]
      plane(roof,a,b,j,i)
      triangle(hip,a,i,p)
      triangle(roof,b,j,q)
      plane(side,p,q,j,i)
      block(x,z,y+tall-.01,y+tall+.09,r-l-2*delta+.09,.15,ridge,hip)
      block(x,z,y-.21,y,r-l,edge*2,0x383835,0x3f4240)
      block(x,z,y-.07,y,r-l+.03,edge*2+.04,ridge,hip)
    }
    block(0,0,-1.56,eave,w,depth,wall,side)
    hipRoof(0,0,w,depth,eave)
    for(let dx=-.5*w+1.27;dx<.5*w-1.01;dx+=2.55){
      block(dx,depth*.5,eave-2.42,eave-.51,1.66,.16,pane,pane)
      block(dx,depth*.5+.107,eave-2.42,eave-.51,.078,.06,trim,side)
      block(dx,depth*.5+.07,eave-2.52,eave-2.39,1.83,.23,trim,side)
      block(dx,depth*.5+.15,eave-.66,eave-.54,1.93,.3,trim,side)
    }
    if(!bright){
      // Recessed entrance and covered veranda.
      const reach=.49*depth+1.03
      const lintel=eave-.51
      hipRoof(.14*w,reach,.51*w,2.55,lintel)
      block(.14*w,reach,-1.09,lintel-2.43,.51*w,2.58,side,trim)
      for(let j=0;j<4;j++){
        block((.167*j-.11)*w,reach+1.19,lintel-2.57,lintel,.145,.15,trim,side)
      }
      block(.19*w,depth*.5,lintel-2.48,lintel,1.73,.25,0x392f27,side)
    }
    block(-.204*w,-.16*depth,eave,eave+1.71,.72,1.27,trim,side)
    block(-.204*w,-.16*depth,eave+1.61,eave+1.81,.82,1.4,0x5f5b55,0x494949)
  }
  villa(-18.34,409,.31,9.83,6.46,3.57)
  villa(-8.84,416,.35,8.42,6.28,4.15)
  villa(-26.82,427,-.18,7.95,7.24,3.15)
  villa(7.29,410,.14,16.61,7.4,4.63,true)
  villa(21.02,414,-.276,12.17,6.39,5.49,true)
  // The stone boundary wall follows a shallow rise past the scoring tower.
  for(let j=0;j<19;j++){
    const x=-44+3.09*j,d=397+.063*(x+14)
    const {block}=building(x,d,-.063)
    block(0,0,-1.06,1.54,3.11,.45,0x5a5648,0x332f29)
    block(0,0,1.53,1.68,3.13,.51,0x818078,0x4c4638)
    block(1.51,0,-1.04,1.83,.33,.7,0x716e64,0x565143)
  }

  // Looking back up the slope, the long lens compresses the clubhouse
  // and the spectator platform behind the tee into the last line of trees.
  villa(14.14,-36.38,Math.PI+.31,18.93,12.84,5.26,true,true)
  villa(26.31,-50.5,Math.PI-.145,18.66,9.72,5.86,false,true)
  const platform=building(-6.64,-32.6,Math.PI-.128)
  const white=0xecf0e9,steel=0x8e958c,wall=0xd2d5cf
  const {block}=platform
  block(0,0,-2.12,6.46,18.15,9.52,wall,0xb9bdb8)
  block(0,0,6.42,6.72,18.52,9.91,white,wall)
  block(0,-1.17,6.73,14.94,16.42,6.68,0x38434a,0x334145)
  for(let i=-4;i<=4;i++){
    block(i*2.18,4.7,6.61,8.85,.15,.17,steel,wall)
    if(i%2===0)block(i*2.21,3.3,6.71,15.29,.47,.49,white,wall)
  }
  for(let i=0;i<3;i++)block(0,4.77,7.16+.83*i,7.28+.83*i,18.03,.16,white,steel)
  block(0,0,15.06,15.62,19.2,10.62,white,wall)
  block(6.91,4.82,3.01,4.66,1.71,.13,0x446b83,steel)
  block(5.16,4.82,3.88,4.23,1.13,.13,0x69757f,steel)
  const sign=building(31.57,119.42,Math.PI+.42)
  sign.block(0,0,.17,2.39,1.65,.13,white,steel)
  sign.block(.29,.06,.81,.94,.73,.06,wall,steel)
  sign.block(.29,.06,1.04,1.16,.73,.06,wall,steel)
  sign.block(-.63,0,.16,2.65,.42,.39,white,wall)
  for(const x of [-.57,.57])sign.block(x,0,-.38,.21,.091,.095,wall,steel)
  finish()
}
