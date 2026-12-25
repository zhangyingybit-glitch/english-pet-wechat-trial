import {create,words,current} from './lesson.mjs?v=12'
import {migrate} from './growth.mjs?v=12'
export const key='kep.misty.r3'
function valid(s,mode){
 const validList=list=>Array.isArray(list)&&list.every(i=>Number.isInteger(i)&&!!words[i])
 return s?.mode===mode&&Number.isSafeInteger(s.round)&&s.round>=1&&
  Number.isInteger(s.done)&&s.done>=0&&s.done<=words.length&&
  ['learn','review','summary'].includes(s.phase)&&Number.isInteger(s.step)&&s.step>=0&&s.step<=4&&
  [s.list,s.pending,s.mistakes].every(validList)&&!!current(s)&&
  Array.isArray(s.ratings)&&s.ratings.every(n=>[0,1,2,3].includes(n))&&
  (!s.growth||s.growth.schema===1&&Array.isArray(s.growth.history)&&s.growth.events&&s.growth.plan&&s.growth.drills)
}
// Compare the persisted bytes before replacing an answer. A tab that has
// fallen behind must reload the other tab's answer rather than replay it.
export function openProgress(mode,storage,day){
 const id=key+mode,backup=id+'.beforeXP'
 let raw=null,state=create(mode),blocked=false,migrated=false
 try{
  raw=storage.getItem(id)??null
  if(raw!==null){
   const parsed=JSON.parse(raw)
   if(!valid(parsed,mode))throw Error('incompatible save')
   state=parsed
   migrated=migrate(state,day)
   if(migrated&&storage.getItem(backup)==null)storage.setItem(backup,raw)
  }
 }catch{blocked=true}
 function stale(){
  if(blocked)return false
  try{return (storage.getItem(id)??null)!==raw}catch{blocked=true;return false}
 }
 function save(s){
  if(stale())return 'stale'
  if(blocked)return 'blocked'
  try{
   const next=JSON.stringify(s)
   if(next!==raw)storage.setItem(id,next)
   raw=next
   return 'saved'
  }catch{return 'blocked'}
 }
 return {state,migrated,save,stale,get blocked(){return blocked}}
}
