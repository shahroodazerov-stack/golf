import { facadeBatch } from './facades.js'
import { hamlet } from './house.js'

// Two rows of low houses on the hill behind the green. Cool window
// reflections and the white return walls show through gaps between trees.
export function fifteenthHouses(scene,c){
  const {building,finish}=facadeBatch(scene,c)
  const homes=hamlet(scene,c)
  const villa=(x,d,angle,width,depth,eave,clay=false,bright=false)=>homes.cottage(x,d,-angle,
    {width,depth,eave:bright?eave:Math.min(eave,3.6),style:clay?'mission':bright?'slate':'ranch'})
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
  // into the last line of trees.
  villa(14.14,-36.38,Math.PI+.31,18.93,12.84,5.26,true,true)
  villa(26.31,-50.5,Math.PI-.145,18.66,9.72,5.86,false,true)
  const white=0xecf0e9,steel=0x8e958c,wall=0xd2d5cf
  const sign=building(31.57,119.42,Math.PI+.42)
  sign.block(0,0,.17,2.39,1.65,.13,white,steel)
  sign.block(.29,.06,.81,.94,.73,.06,wall,steel)
  sign.block(.29,.06,1.04,1.16,.73,.06,wall,steel)
  sign.block(-.63,0,.16,2.65,.42,.39,white,wall)
  for(const x of [-.57,.57])sign.block(x,0,-.38,.21,.091,.095,wall,steel)
  homes.finish()
  finish()
}
