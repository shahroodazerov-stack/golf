import { grounds, greens, winds } from './conditions.js'

// Choices that outlive a visit, and the round in progress. Private windows
// and full disks refuse storage, so every access may fail quietly.
const SETTINGS='golf.settings',ROUND='golf.round',BEST='golf.best'

export const skills=Object.freeze({
  relaxed:{label:'Relaxed',error:.3,help:true},
  standard:{label:'Standard',error:.7,help:true},
  pro:{label:'Pro',error:1,help:false}
})
export const qualities=Object.freeze({
  auto:{label:'Auto'},low:{label:'Low'},medium:{label:'Medium'},high:{label:'High'},ultra:{label:'Ultra'}
})
export const choices=Object.freeze({
  wind:{label:'Wind',options:winds,value:'course'},
  ground:{label:'Fairways',options:grounds,value:'normal'},
  green:{label:'Greens',options:greens,value:'normal'},
  skill:{label:'Swing',options:skills,value:'standard'},
  quality:{label:'Graphics',options:qualities,value:'auto'}
})

const store=()=>{try{return globalThis.localStorage}catch{return null}}
function read(key){
  try{return JSON.parse(store()?.getItem(key)??'null')}catch{return null}
}
function write(key,value){
  try{
    if(value===null)store()?.removeItem(key)
    else store()?.setItem(key,JSON.stringify(value))
  }catch{/* Play on without a record. */}
}

export function loadSettings(){
  const saved=read(SETTINGS)??{}
  return Object.fromEntries(Object.entries(choices).map(([key,{options,value}])=>
    [key,Object.hasOwn(options,saved[key]??'')?saved[key]:value]))
}
export const saveSettings=settings=>write(SETTINGS,settings)

// Check a stored round before trusting it. It may come from an older version.
export function loadRound(){
  const r=read(ROUND)
  const number=v=>Number.isFinite(v)
  if(!r||!Number.isInteger(r.hole)||r.hole<1||r.hole>18||!Number.isInteger(r.strokes)||r.strokes<0||
    !Array.isArray(r.scores)||!r.scores.every(v=>v===null||Number.isInteger(v))||!Array.isArray(r.history)||
    !Array.isArray(r.origin)||r.origin.length!==3||!r.origin.every(number)||!r.conditions||!number(r.conditions.seed)||
    r.lay&&!(number(r.lay.deep)&&number(r.lay.mean)))return null
  return r
}
export const saveRound=round=>write(ROUND,round)

export function recordBest(score){
  const best=read(BEST)
  if(Number.isFinite(best)&&best<=score)return {best,record:false}
  write(BEST,score)
  return {best:score,record:true}
}
