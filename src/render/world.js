import { material, prepareMaterials } from './materials.js'
import { CanopyMap, crowdCaster, structureCaster, underCanopy } from './shade.js'
import { GrassField } from './grass.js'
import { texture } from './common.js'
import { crowdDetail, crowdScale } from './spectatorLOD.js'

const detail={low:.5,medium:.75,high:1,ultra:1.5}

// Everything that has to be drawn before the picture itself: the shade of
// the trees, sunlight on the ground, the nearest trees and blades of grass.
export class World{
  constructor(renderer,tier='high'){
    this.renderer=renderer
    this.detail=detail[tier]??1
    this.samples=tier==='low'?1:4
    crowdDetail.scale=crowdScale[tier]??1
    this.field=new GrassField(renderer,tier)
  }

  prepare(scene,camera,{light,time=0,height=720,ball,wind}){
    prepareMaterials(this.renderer)
    const data=scene.userData,{ground,stand}=data
    if(!ground||!light)return
    if(!data.dressed){
      data.dressed=true
      underCanopy(scene)
    }
    const direction=light.userData.direction
    let fresh=false
    const ready=!stand||texture('trees-albedo.webp',true,false).image?.width
    if(ready){
      data.canopy??=new CanopyMap(ground.course,this.detail)
      data.structures??=structureCaster(scene)
      data.audience??=crowdCaster(scene)
      fresh=data.canopy.update(this.renderer,[...(stand?[stand]:[]),data.structures,data.audience].map(from=>from.cast.bind(from)),direction)
      data.canopy.apply()
      if(fresh)ground.baked.bake(this.renderer,ground.mesh,direction)
    }
    ground.state.lightDir.value.copy(direction)
    stand?.update(camera,time,this.samples,height)
    data.ocean?.update(this.renderer,scene,camera,light,height)
    this.field.update(scene,camera,{height,time,ball:ball??ground.state.ball.value,direction,wind,fresh})
  }

  // Release what a scene keeps outside of its own objects.
  static release(scene){
    const {canopy,ground,stand,ocean,structures,audience}=scene.userData
    canopy?.dispose()
    structures?.dispose()
    audience?.dispose()
    ground?.baked.dispose()
    stand?.dispose()
    ocean?.dispose()
    for(const key of ['canopy','structures','audience','ground','stand','ocean','trees','dressed'])delete scene.userData[key]
  }
}

export function preloadGround(){
  for(const name of ['short','long','sand','stone','litter','bark','pique','twill','leather'])material(name)
}
