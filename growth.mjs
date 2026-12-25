// One record per learning mode. The lesson, reward receipts, due dates and
// archive always travel together in the same localStorage write.
export const thresholds=[0,10,60,150,300,450]
export const points={learn:10,repeat:5,fix:3,daily:10,due:3}
export const intervals=[1,3,7,14,30]
export const localDay=(d=new Date())=>[d.getFullYear(),d.getMonth()+1,d.getDate()].map(x=>String(x).padStart(2,'0')).join('-')
export function after(day,n){
 const d=new Date(day+'T00:00:00Z')
 d.setUTCDate(d.getUTCDate()+n)
 return d.toISOString().slice(0,10)
}
export const blankGrowth=()=>({schema:1,events:{},plan:{},history:[],drills:{}})
export const total=s=>Object.values(s.growth.events).reduce((n,e)=>n+e.xp,0)
export const roundXP=s=>Object.values(s.growth.events).reduce((n,e)=>n+(e.round===s.round?e.xp:0),0)
const newPlan=day=>({at:after(day,1),interval:0})
function credit(s,id,kind,day,extra={}){
 const ledger=s.growth.events
 if(Object.hasOwn(ledger,id))return 0
 const xp=points[kind]
 ledger[id]={kind,xp,day,round:s.round,...extra}
 return xp
}
// v10's round number was also advanced by the restart button. Only its
// completed prefix proves any XP. Never infer points from the round number.
export function migrate(s,day=localDay()){
 if(s.growth)return false
 s.growth=blankGrowth()
 s.growth.imported={round:s.round,done:s.done,day}
 for(let i=0;i<s.done;i++){
  credit(s,`word:${s.round}:${i}`,'learn',day,{i,legacy:true})
  s.growth.plan[i]=newPlan(day)
 }
 return true
}
export function finishWord(s,w,day=localDay()){
 const {plan,events}=s.growth,i=w.i,learning=s.phase==='learn'
 const id=`${learning?'word':'fix'}:${s.round}:${i}`
 if(Object.hasOwn(events,id))return false
 const before=total(s)
 if(learning){
  if(s.done!==s.pos)return false
  const kind=plan[i]?'repeat':'learn'
  credit(s,id,kind,day,{i})
  if(!plan[i]||((s.missed||s.stars<=1)&&plan[i].at>day))plan[i]=newPlan(day)
  s.done++;s.ratings.push(s.stars);(s.autoRatings??=[])[i]=!!s.autoStars;(s.fallbackRatings??=[])[i]=!!s.fallbackRead
 }else{
  if(s.phase!=='review'||!s.pending.includes(i))return false
  s.reviewed++
  if(!s.missed){
   s.pending=s.pending.filter(n=>n!==i)
   credit(s,id,'fix',day,{i})
  }else if(plan[i]?.at>day)plan[i]=newPlan(day)
 }
 s.receipt={before,xp:total(s)-before,kind:events[id]?.kind||'retry'}
 return true
}
export const cleared=(s,len)=>s.phase==='summary'&&s.done===len&&!s.pending.length
export function archive(s){
 const {round,ratings,autoRatings,fallbackRatings,mistakes,reviewed,done,pending}=s
 s.growth.history.push({round,ratings:[...ratings],autoRatings:[...(autoRatings||[])],fallbackRatings:[...(fallbackRatings||[])],mistakes:[...mistakes],
  reviewed,done,pending:[...pending],xp:roundXP(s),closed:localDay()})
}
export function dueList(s,day=localDay()){
 const plan=s.growth.plan
 return Object.keys(plan).map(Number).filter(i=>plan[i].at<=day)
  .sort((a,b)=>plan[a].at.localeCompare(plan[b].at)||a-b)
}
export function practiceStatus(s,day=localDay()){
 const {plan,events,drills}=s.growth
 const dates=Object.values(plan).map(p=>p.at).sort()
 return {due:dueList(s,day).length,soon:dates.find(d=>d>day),known:dates.length,
  dailyDone:!!events['daily:'+day],dailyPos:drills.daily?.pos||0}
}
function shortList(s){
 const ids=Object.keys(s.growth.plan).map(Number)
 const prior=s.growth.history.at(-1)
 const weight=i=>s.pending.includes(i)?0:s.mistakes.includes(i)||prior?.mistakes.includes(i)?1:2
 // Rotate equally strong items so that the whole set gets a turn.
 const offset=Object.keys(s.growth.events).filter(id=>id.startsWith('daily:')).length*3%ids.length
 return ids.slice(offset).concat(ids.slice(0,offset)).sort((a,b)=>weight(a)-weight(b)||
  (s.ratings[a]??prior?.ratings[a]??3)-(s.ratings[b]??prior?.ratings[b]??3)).slice(0,3)
}
export function startPractice(s,kind,day=localDay()){
 const {drills,events}=s.growth
 if(!['daily','due'].includes(kind)||kind==='daily'&&events['daily:'+day])return null
 if(drills[kind])return drills[kind]
 const list=kind==='due'?dueList(s,day):shortList(s)
 if(!list.length||kind==='daily'&&list.length<3)return null
 return drills[kind]={kind,list,pos:0,missed:false}
}
// A response is bound to the displayed word. Old callbacks, a duplicate
// tap or another copy of the same due item cannot pay for the next word.
export function practiceAnswer(s,kind,w,choice,day=localDay()){
 const {drills,plan}=s.growth,q=drills[kind]
 if(!q||q.list[q.pos]!==w.i||!choice)return null
 const task=plan[w.i]
 if(!task||kind==='due'&&task.at>day)return null
 if(choice!==(s.mode?w.key[0]:w.key)){
  q.missed=true
  if(task.at>day)plan[w.i]=newPlan(day)
  return {correct:false}
 }
 const last=q.pos===q.list.length-1,before=total(s)
 let xp=0
 if(kind==='due'){
  const interval=q.missed?0:Math.min(task.interval+1,intervals.length-1)
  xp=credit(s,`due:${w.i}:${task.at}`,'due',day,{i:w.i,missed:q.missed})
  plan[w.i]={at:after(day,intervals[interval]),interval}
 }else if(last)xp=credit(s,'daily:'+day,'daily',day,{list:q.list})
 const result={correct:true,last,xp,before,i:w.i,pos:++q.pos,size:q.list.length,kind,
  next:plan[w.i].at,missed:q.missed}
 q.missed=false
 if(last)delete drills[kind]
 return result
}
