import { synthesize,rate } from './synthesis.js'

// Transfer the channel buffers once. The main thread only has to schedule
// sources while a ball is moving.
for(const key of ['swing','wood','iron','driver','putt','bounce','cup','splash','leaves','wood-hit','stick','wind','gallery','coast','closing']){
  const channels=synthesize(key)
  self.postMessage({key,rate,channels},channels.map(channel=>channel.buffer))
}
self.close()
