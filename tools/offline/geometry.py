import numpy as np,json
from pathlib import Path
class Model:
 def __init__(self,name):
  self.root=Path('models')/name
  self.d=json.load(open(self.root/(name+'.gltf')))
  self.bin=(self.root/self.d['buffers'][0]['uri']).read_bytes()
 def read(self,i):
  a=self.d['accessors'][i];b=self.d['bufferViews'][a['bufferView']]
  typ={5123:'uint16',5125:'uint32',5126:'float32',5121:'uint8'}[a['componentType']]
  return np.frombuffer(self.bin,dtype=typ,offset=b.get('byteOffset',0)+a.get('byteOffset',0),count=b['byteLength']//np.dtype(typ).itemsize).reshape((a['count'],-1))
 def parts(self):
  for m in self.d['meshes']:
   for p in m['primitives']:
    material=self.d['materials'][p['material']]
    idx=material['pbrMetallicRoughness']['baseColorTexture']['index']
    file=self.root/self.d['images'][self.d['textures'][idx]['source']]['uri']
    yield file,self.read(p['indices']).reshape(-1,3),*[self.read(p['attributes'][k]) for k in ('POSITION','NORMAL','TEXCOORD_0')]
if __name__=='__main__':
 for f in Path('models').glob('*/*.gltf'):
  m=Model(f.stem)
  for file,tri,pos,norm,uv in m.parts():
   print(file.name,len(tri),pos.shape,pos.min(0),pos.max(0),uv.min(0),uv.max(0))
