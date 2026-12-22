import test from 'node:test'
import assert from 'node:assert/strict'
import {MeshStandardMaterial} from 'three'
import {built,finishOf} from '../src/render/built.js'

test('flat colours stand for the surfaces they were chosen for',()=>{
  assert.equal(finishOf(0xf1eee6),'PANEL')
  assert.equal(finishOf(0xdad6cc),'PANEL')
  assert.equal(finishOf(0x243743),'GLASS')
  assert.equal(finishOf(0x4d6271),'GLASS')
  assert.equal(finishOf(0x766e5d),'RAIL')
  assert.equal(finishOf(0x414347),'RAIL')
})

test('every kind of surface gets its own program',()=>{
  const keys=['PANEL','GLASS','RAIL','STUCCO','PRINT','MIXED'].map(kind=>built(new MeshStandardMaterial(),kind).customProgramCacheKey())
  assert.equal(new Set(keys).size,keys.length)
})
