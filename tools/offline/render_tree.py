import bpy, math, sys, os
from mathutils import Vector
name,angle,sun,size,samples=sys.argv[sys.argv.index('--')+1:]
angle=float(angle);sun=float(sun)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.abspath(f'models/{name}/{name}.gltf'))
world=bpy.data.worlds.new('Pacific')
sc.world=world
world.use_nodes=True
nt=world.node_tree
bg=nt.nodes['Background']
bg.inputs[0].default_value=(.5,.7,1,1)
bg.inputs[1].default_value=.47
for m in bpy.data.materials:
 if m.node_tree is None:continue
 nt=m.node_tree
 bs=nt.nodes.get('Principled BSDF')
 if not bs:continue
 if 'leaves' in m.name:
  mix=nt.nodes.new('ShaderNodeMixShader')
  trans=nt.nodes.new('ShaderNodeBsdfTranslucent')
  if bs.inputs[0].is_linked:nt.links.new(bs.inputs[0].links[0].from_socket,trans.inputs[0])
  mix.inputs[0].default_value=.24
  nt.links.new(bs.outputs[0],mix.inputs[1])
  nt.links.new(trans.outputs[0],mix.inputs[2])
  nt.links.new(mix.outputs[0],nt.nodes['Material Output'].inputs[0])
  bs.inputs['Specular IOR Level'].default_value=.18
bpy.ops.object.light_add(type='SUN')
light=bpy.context.object
light.data.energy=7.2
light.data.color=(1.0,.84,.62)
light.data.angle=.042
axis=math.radians(sun+angle)
light.rotation_euler=(-Vector((math.sin(axis),-math.cos(axis),.36))).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add()
cam=bpy.context.object;sc.camera=cam
cam.data.type='ORTHO'
h={'island_tree_01':5.1,'tree_small_02':4.6,'jacaranda_tree':19.6}[name]
cam.data.ortho_scale=h*1.38
a=math.radians(angle)
cam.location=Vector((math.sin(a)*40,-math.cos(a)*40,h*.5))
cam.rotation_euler=(Vector((0,0,h*.5))-cam.location).to_track_quat('-Z','Y').to_euler()
sc.render.engine='CYCLES'
sc.cycles.samples=int(samples)
sc.cycles.use_denoising=False
sc.cycles.use_adaptive_sampling=True
sc.cycles.adaptive_threshold=.055
sc.cycles.max_bounces=3
sc.cycles.diffuse_bounces=2
sc.cycles.glossy_bounces=1
sc.render.resolution_x=sc.render.resolution_y=int(size)
sc.render.resolution_percentage=100
sc.render.film_transparent=True
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGBA'
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.render.filepath=os.path.abspath(f'canopy/{name}_{int(angle)}_{int(sun)}.png')
bpy.ops.render.render(write_still=True)
