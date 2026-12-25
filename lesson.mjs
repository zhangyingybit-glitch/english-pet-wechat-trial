import {thresholds,blankGrowth,cleared,archive,finishWord} from './growth.mjs?v=12'
// Each grapheme is paired with its sound explicitly, including sh, ll and oo.
export const words=[
 ['cat','猫','c:k a:æ t:t','The cat is sleeping.','小猫正在睡觉。','c 在这里发 /k/，短促送气，末尾不加“呃”。'],
 ['mat','地垫','m:m a:æ t:t','The cat is on the mat.','小猫在地垫上。','双唇闭上，让声音从鼻子里出来。'],
 ['sat','坐下了','s:s a:æ t:t','The dog sat on the mat.','小狗坐在了地垫上。','让气流从齿间轻轻出来，像小蛇嘶嘶叫。'],
 ['dog','狗','d:d o:ɔ g:ɡ','I see a dog.','我看到一只狗。','舌尖轻抵上齿龈，再放开，发出短音。'],
 ['ball','球','b:b a:ɔ ll:l','Roll the ball.','滚一滚球。','双唇合上再打开，轻轻发声。'],
 ['cup','杯子','c:k u:ʌ p:p','A cup of milk.','一杯牛奶。','这里的 c 和 cat 的开头发音一样。'],
 ['sun','太阳','s:s u:ʌ n:n','The sun is up.','太阳升起来了。','这里的 s 和 sat 的开头发音一样。'],
 ['moon','月亮','m:m oo:uː n:n','I can see the moon.','我能看到月亮。','这里的 m 和 mat 的开头发音一样。'],
 ['fish','鱼','f:f i:ɪ sh:ʃ','The fish can swim.','小鱼会游泳。','上牙轻碰下唇，让气流出来。'],
 ['hat','帽子','h:h a:æ t:t','I like my hat.','我喜欢我的帽子。','轻轻呼气，像给小手哈气。'],
 ['book','书','b:b oo:ʊ k:k','I read a book.','我读一本书。','这里的 b 和 ball 的开头发音一样。'],
 ['bag','书包','b:b a:æ g:ɡ','This is my bag.','这是我的书包。','先闭唇再打开，和 book 的开头发音一样。'],
 ['box','盒子','b:b o:ɑ x:ks','The box is open.','盒子打开了。','这里的 b 和 bag 的开头发音一样。'],
 ['bed','床','b:b e:ɛ d:d','Time for bed.','该睡觉了。','这里的 b 和 box 的开头发音一样。'],
 ['pen','钢笔','p:p e:ɛ n:n','This is a blue pen.','这是一支蓝色的钢笔。','闭唇后送气，手心能感觉到一小股气流。']
].map(([key,cn,segments,en,zh,tip],i)=>{
 const parts=segments.split(' ').map(x=>x.split(':'));
 return {key,cn,parts,en,zh,tip,i,ipa:parts.map(p=>p[1]).join('')}
})
export function guide(w,n){
 let [g,s]=w.parts[n]
 return n===0?w.tip:({
 'æ':'嘴角向两边拉，下巴放低，发短音 /æ/。','t':'舌尖抵住上齿龈，放开气流，不加元音。','ɑ':'嘴巴张大，舌头放低。','ɡ':'舌后部抬起再落下，喉咙轻轻振动。','ɔ':'嘴唇略圆，放松下巴，发出圆润的元音。','l':'两个 l 在这里合起来发一个 /l/。','ʌ':'嘴巴放松，发一个短而轻的元音。','p':'闭上双唇，再轻轻放开。','n':'舌尖抵住上齿龈，声音从鼻子出来。','uː':'两个 o 在这里发长音，圆起嘴唇。','ɪ':'嘴角放松，发短音 /ɪ/。','ʃ':'s 和 h 一起发音，像轻轻说“嘘”。','ʊ':'两个 o 在这里发短音，嘴唇轻轻收圆。','k':'舌后部抬起再放下，轻轻送气。','ks':'这里的 x 连着发 /k/ 和 /s/ 两个音。','ɛ':'嘴微微张开，下巴比发 /æ/ 时抬高些。','d':'舌尖轻抵上齿龈，放开时不加元音。'
 })[s]
}
export const levels=['egg','baby','child','teen','adult','final'].map((file,i)=>[file,['初遇','幼年','少年','青年','成年','终极'][i],thresholds[i]])
export function level(n){return levels.findLastIndex(x=>x[2]<=n)}
const range=()=>words.map(w=>w.i)
export function create(mode=0,round=1){
 return {mode,round,growth:blankGrowth(),list:range(),pos:0,phase:'learn',step:0,heard:0,normal:false,slow:false,autoStars:false,stars:0,fallbackRead:false,parts:0,blend:false,mistakes:[],pending:[],missed:false,done:0,ratings:[],reviewed:0}
}
export const canAdvance=s=>cleared(s,words.length)
export function nextRound(s){
 if(!canAdvance(s))return false
 archive(s)
 const growth=s.growth
 delete s.receipt
 Object.assign(s,create(s.mode,s.round+1),{growth,autoRatings:[],fallbackRatings:[]})
 return true
}
export const current=s=>words[s.list[s.pos]]
export const done=s=>s.phase==='summary'
const clear=s=>Object.assign(s,{step:0,heard:0,normal:false,slow:false,autoStars:false,stars:0,fallbackRead:false,parts:0,blend:false,missed:false})
function queueReview(s){
 const i=current(s).i
 if(!s.pending.includes(i))s.pending.push(i)
}
const mark=s=>{
 const i=current(s).i
 if(!s.mistakes.includes(i))s.mistakes.push(i)
 queueReview(s)
 s.missed=true
}
function completeReading(s,stars,automatic,fallback=false){
 // An uncertain speech match or fallback pass is a suggestion, not a failed answer.
 // Only a picture/letter or spelling error can requeue a review.
 if((stars===1||fallback)&&s.phase==='learn')queueReview(s)
 s.stars=stars;s.autoStars=automatic;s.fallbackRead=fallback;s.step=2
}
// Before this version the only path to missed=true while still on the
// reading step was a graded one-star take. Require all stored evidence.
// Don't award a star to a take that wasn't finished, graded and saved.
export function resumeReading(s){
 const w=current(s)
 if(!w||!['learn','review'].includes(s.phase)||s.step!==1||s.stars!==0||
    !s.heard||!s.normal||!s.slow||!s.missed||!s.pending.includes(w.i)||
    !s.mistakes.includes(w.i))return false
 if(s.phase==='learn')s.mistakes=s.mistakes.filter(i=>i!==w.i)
 s.missed=false
 completeReading(s,1,Object.hasOwn(s,'autoStars'))
 return true
}
export function reviewLabel(s,i){
 if(s.pending.includes(i))return s.mistakes.includes(i)?'错词':'建议再练'
 if(s.mistakes.includes(i)||s.ratings[i]===1||s.ratings[i]===0)return '已复习'
 if(s.done>i)return '已完成'
 return i===s.pos?'学习中':'未开始'
}
// All persistent transitions live here. Audio events are sent only on successful playback.
export function act(s,type,arg,day){
 const w=current(s)
 if(type==='review'&&done(s)&&s.pending.length){
   s.list=[...s.pending];s.pos=0;s.phase='review';clear(s);return true
 }
 if(done(s)||!w)return false
 if(s.step===0){
  if(type==='hear'){s.heard=1;return true}
  if(type==='read'&&s.heard){s.step=1;return true}
 }else if(s.step===1){
  if(type==='normal'){s.normal=true;return true}
  if(type==='slow'&&s.normal){s.slow=true;return true}
  if(type==='assessment'&&s.normal&&s.slow&&arg?.method==='acoustic-v1'&&arg.target===w.key&&[1,2,3].includes(arg.stars)){
   completeReading(s,arg.stars,true,false)
   return true
  }
  if(type==='fallbackRead'&&s.normal&&s.slow&&arg?.target===w.key&&['model','mic','attempts'].includes(arg.reason)){
   completeReading(s,0,false,true)
   return true
  }
 }else if(s.step===2){
  if(type==='part'&&arg===s.parts&&s.parts<w.parts.length){s.parts++;return true}
  if(type==='unitUnavailable'&&arg?.key===w.key&&arg.wholePlayed===true){s.blend=true;return true}
  if(type==='blend'&&s.parts===w.parts.length){s.blend=true;return true}
  if(type===(s.mode?'onset':'picture')&&s.blend){
   if(arg!==(s.mode?w.parts[0][0]:w.key))mark(s)
   else s.step=3
   return true
  }
 }else if(s.step===3&&type==='spell'&&arg?.length===w.key.length){
  if(arg!==w.key){mark(s);return true}
  if(!s.replay&&!finishWord(s,w,day))return false
  s.step=4;return true
 }else if(s.step===4&&type==='next'){
  if(s.pos+1<s.list.length){s.pos++;clear(s)}
  else s.phase='summary'
  return true
 }
 return false
}
export function shuffle(a){const b=[...a]; for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]]}return b}
export function onsetOptions(w,mode){
 const first=w.parts[0][0],others=shuffle([...(w.i<3?'cms':'bdfhmpst')].filter(c=>c!==first))
 return shuffle([first,...others.slice(0,mode?2:1)])
}
export function letters(w,mode){
 const extra=mode?shuffle([...'bgksptmacelnu'].filter(x=>!w.key.includes(x))).slice(0,2):[]
 const pool=[...w.key,...extra],tiles=shuffle(pool)
 if(tiles.join('').startsWith(w.key))tiles.push(tiles.shift())
 return tiles
}

// Pair by meaning, independently of the word's position in a lesson.
const pictureFoils={
 cat:'mat',mat:'cat',dog:'moon',ball:'fish',cup:'hat',sun:'fish',moon:'dog',
 fish:'sun',hat:'bag',book:'moon',bag:'cup',box:'pen',bed:'hat',pen:'bed'
}
export function pictureOptions(w){
 // An action needs a contrast in posture. Keep the dog and mat identical.
 if(w.key==='sat')return shuffle([
  {key:'sat',pose:'seated',cn:'小狗坐在垫子上'},
  {key:'stood',pose:'standing',cn:'小狗站在垫子上'}
 ])
 return shuffle([w,words.find(other=>other.key===pictureFoils[w.key])])
}
