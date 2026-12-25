import {companions,petStage,petImage} from './pets.mjs?v=12'
import {grade,warmup} from './evaluate.mjs?v=4'
import {canAdvance,nextRound,act,resumeReading,reviewLabel,words,current,letters,onsetOptions,pictureOptions,guide,done} from './lesson.mjs?v=12'
import {icon as I} from './icons.mjs'
import {silence,play,wordAudio,sound,ding,record,finishTake,loadTake,configureSound,starNote,preload,primeAudio,context,hasTake,playTake,clearTake,zeroBuffer} from './audio.mjs?v=10'
import {earlierStage,caughtUp} from './revisit.mjs?v=12'
import {prompts,voice,hasGuide,saveGuide,resetGuide} from './guide.mjs?v=5'
import {total,points,roundXP,dueList,practiceStatus,startPractice,practiceAnswer,localDay} from './growth.mjs?v=12'
import {openProgress,key} from './progress-store.mjs?v=12'
const $=sel=>document.querySelector(sel),app=$('#app'),dialog=$('#popup')
const storage={getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v)}
let mode=0,volatile=false,pendingMode=null
function load(id,def){try{return JSON.parse(localStorage.getItem(key+id))??def}catch{return def}}
const prefs={volume:65,theme:0,...load('fx',{})}
configureSound(prefs.volume/100,prefs.theme)
mode=load('mode',0)===1?1:0
const buddy=()=>companions[mode], stages=()=>buddy().stages, level=n=>petStage(mode,n), art=(f,thumb=false)=>petImage(mode,f,thumb)
let store=openProgress(mode,storage),live=null,s=store.state,u={},seq=0,toastTimer,shown=0,modal='',audition=0
const currentState=()=>live||s
function clearRetryBuf(){if(u.retry){zeroBuffer(u.retry);u.retry=null}}
function readState(next={}){
 return {
  fails:u.fails||0,
  modelFailed:!!u.modelFailed,
  micBlocked:!!u.micBlocked,
  fallbackReason:u.fallbackReason||'',
  ...next
 }
}
const canFallback=()=>Boolean(u.modelFailed||u.micBlocked||(u.fails||0)>=2)
function fallbackHint(){
 if(u.micBlocked)return '麦克风暂时无法使用也没关系，大声跟着读一遍就可以继续哦。'
 if(u.modelFailed)return '离线评分模型加载偏慢，大声跟着读一遍就可以继续哦。'
 return '已经勇敢读过啦！也可以先继续学拼读，之后再回来多练。'
}
function sync(){
 if(!store.stale())return false
 reset();if(dialog.open)close()
 live=null;store=openProgress(mode,storage);s=store.state;volatile=false
 if(resumeReading(s)||store.migrated)save()
 render();toast('已同步这个浏览器里最新的进度。')
 return true
}
function save(){
 if(live)return true
 const result=store.save(s)
 if(result==='stale'){sync();return false}
 volatile=result==='blocked'
 if(volatile)toast('进度暂时无法保存，原记录已保留。')
 return true
}
function toast(msg){$('#toast').textContent=msg;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').textContent='',3000)}
let previews=[]
function reset(){seq++;silence();clearRetryBuf();clearTake();u={}}
function restoreLive(){if(!live)return false;s=live;live=null;return true}
function returnToLive(){
 if(!restoreLive())return
 reset();render()
}
function goBack(target=s.step-1){
 if(!Number.isInteger(target)||target<0||target>=s.step)return
 const previous=earlierStage(live||s,target+1)
 if(!previous)return
 live??=s
 reset();s=previous;render()
}
function finishRevisit(){
 if(!caughtUp(live,s))return false
 returnToLive();return true
}
function stopDemo(){previews.forEach(clearTimeout);previews=[]}
function setEffects(){
 configureSound(prefs.volume/100,prefs.theme)
 try{localStorage.setItem(key+'fx',JSON.stringify(prefs))}catch{}
}
function preview(){
 stopDemo();silence()
 try{context()}catch{return}
 for(const i of [0,1,2])previews.push(setTimeout(()=>starNote(i),i*290))
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function illustration(w,cls){
 // Exact cells in the 1254px storybook sheet. The drawings have slightly
 // different margins, so crop each view independently.
 const [x,y,size]=[[0,0,312],[314,0,312],[619,0,310],[931,0,317],
 [0,312,311],[312,311,308],[619,312,310],[939,312,310],
 [0,624,312],[313,624,310],[627,624,314],[940,624,314],
 [0,941,312],[312,940,313],[625,949,292]][w.i]
 return `<span class="sprite story ${cls}" role="img" aria-label="${w.zh}" style="background-size:${125400/size}%;background-position:${x*100/(1254-size)}% ${y*100/(1254-size)}%"></span>`
}
function button(id,body,cls='',disabled=false,label=''){
 return `<button type="button" class="${cls}" data-action="${id}" ${disabled?'disabled':''} ${label?'aria-label="'+label+'"':''}>${body}</button>`
}
function puppy(pose,label,cls=''){
 return `<span role="img" aria-label="${label}" class="sprite puppy ${pose} ${cls}"></span>`
}
function img(i,cls='',alt=words[i]?.cn||'猫'){
 if(words[i]?.key==='sat')return puppy('seated','小狗坐在垫子上',cls)
 return `<span role="img" aria-label="${alt}" class="sprite ${cls}" style="background-position:${i%4*100/3}% ${Math.floor(i/4)*100/3}%"></span>`
}
const star=n=>`<span class="stars" aria-label="${n} 星">${I('star',18).repeat(n)}</span>`
function top(){
 const state=currentState(),items=dueList(state),due=items.length
 const count=new Set([...state.pending,...items]).size
 return `<header>
 <div class="logo"><img src="paw.svg" alt="">Kids English <b>Pet</b></div>
 <div class="mode" aria-label="学习模式">${['入门','进阶'].map((name,i)=>`<button type="button" data-action="mode:${i}" aria-pressed="${mode===i}">${I(i?'rocket':'sprout',20)}${name}</button>`).join('')}</div>
 ${button('notes',I('notes')+'<span>复习本</span><b>'+count+'</b>','notes',false,'复习本，本轮 '+currentState().pending.length+' 个，到期 '+due+' 个')}
 ${button('settings',I('gear',24),'settings',false,'学习设置')}
 </header>`
}
function progress(){
 const n=s.list.length,ix=s.pos
 return `<div class="progress"><div>${s.phase==='review'?'单词复习':'本轮进度'} <b>${ix+1}</b><span> / ${n}</span></div>
 <div class="ticks" aria-label="当前第 ${ix+1} 词，共 ${n} 词">${s.list.map((_,i)=>`<i class="${i<ix||i===ix&&s.step===4?'past':i===ix?'now':''}"></i>`).join('')}</div>
 ${I('flag',25)}</div>`
}
const stageNames=['学单词','跟读','自然拼读','拼写']
function steps(viewStep=s.step){
 return `<ol class="steps" aria-label="学习环节">${stageNames.map((label,i)=>{
  const past=i<viewStep,content=I(past?'check':['headphones','mic','wave','pencil'][i],22)+label
  return `<li class="${viewStep===i?'on':past?'past':''}" ${viewStep===i?'aria-current="step"':''}>${past?button('stageVisit:'+i,content,'stageLink',false,'返回'+label):content}</li>`
 }).join('<i aria-hidden="true"></i>')}</ol>`
}
function pet(){
 const xp=total(currentState()),lv=level(xp),[file,title]=stages()[lv],next=stages()[lv+1]?.[2],cap=stages().at(-1)[2]
 return `<aside>
 <div class="petTop"><h2><img alt="" src="paw.svg">我的伙伴</h2>${button('atlas',I('book',19)+'图鉴','album',false,'成长图鉴')}</div>
 <button class="scene ${mode?'dragon':''}" data-action="pet" aria-label="摸摸${buddy().name}"><i></i><i></i><i></i><i></i><img alt="${buddy().name} · ${title}" src="${art(file)}"></button>
 <div class="petName">${buddy().name} <span>${title}</span></div>
 <div class="xp" aria-live="polite"><div>${I('star',21)}成长值 <b>${xp} <em>${next?'/ '+cap+' ':''}XP</em></b></div>
 <div class="bar" role="progressbar" aria-label="伙伴成长" aria-valuemin="0" aria-valuemax="${cap}" aria-valuenow="${Math.min(cap,xp)}" aria-valuetext="累计 ${xp} XP，第 ${lv+1} 阶，共 6 阶"><i style="width:${Math.min(100,xp*100/cap)}%"></i>${stages().slice(1,-1).map(([,,mark])=>`<span style="left:${mark*100/cap}%"></span>`).join('')}</div>
 <p>${next?`再得 <strong>${next-xp} XP</strong> 就到${stages()[lv+1][1]}啦！`:buddy().finish}</p></div>
 </aside>`
}
const leadPlaying=()=>['word','gap','sentence'].includes(u.lead)
function learn(w){
 const sentence=w.en.replace(new RegExp('\\b'+w.key+'\\b','i'),'<b>$&</b>')
 const lead=u.lead,showSentence=lead==='sentence'||lead==='done',busy=leadPlaying()
 const prompt=lead==='word'?'正在听单词':lead==='sentence'?'正在听例句':lead==='gap'?'接下来听例句':lead==='done'?'例句听完了。准备好再开始跟读。':u.retrySentence?'例句没播完，点一下再试':'先听单词，再听例句'
 return `<div class="learn ${mode?'advanced':''}">
 <div class="hero">${showSentence?illustration(w,'mainArt featured'):img(w.i===0?15:w.i,'mainArt',w.cn)}
 <div class="word"><h1 lang="en">${w.key}</h1><div class="def"><span>/${w.ipa}/</span><i></i>${w.cn}</div>
 <div class="listen">${busy?button('stopLead','停止播放','secondary'):lead==='done'?button('hear','再听一遍','secondary')+button('read',I('mic',22)+'开始跟读','primary'):button('hear',I('volume',26)+(u.retrySentence?'重听例句':'听单词和例句'),'primary')}</div>
 <p class="listenStatus" role="status">${prompt}</p>
 </div></div>
 <div class="example">${button('scene',illustration(w,'miniArt'),'zoomArt',busy,'放大例句配图')}<div><div lang="en">${sentence}</div><small>${w.zh}</small></div>
 ${button('example',I('volume',23),'circle',busy,'听例句')}</div></div>`
}
async function startLead(){
 if(s.step!==0||done(s)||dialog.open||leadPlaying())return
 const token=++seq,w=current(s),startAtSentence=!!u.retrySentence
 const active=()=>token===seq&&s.step===0&&current(s)===w&&!dialog.open&&!document.hidden
 const show=lead=>{u.lead=lead;render()}
 try{
  if(!startAtSentence){
   show('word')
   if(!await play(wordAudio(w,'normal'))||!active())return
   act(s,'hear');if(!save())return;show('gap')
   await delay(260)
   if(!active())return
  }
  show('sentence')
  if(!await play(wordAudio(w,'example'))||!active())return
  u.retrySentence=false;show('done')
 }catch{
  if(active()){
   u.retrySentence=u.lead==='sentence'&&!!s.heard;u.lead=null;render()
   toast(u.retrySentence?'例句没有播完，点「重听例句」再试。':'点「听单词和例句」开启声音。')
  }
 }
}
function mini(w,hidden=false){
 return `<div class="smallWord">${img(w.i===0?15:w.i,'',w.cn)}<div>${hidden?'':`<b lang="en">${w.key}</b>`}<span>${w.cn}</span></div>${button('repeat',I('volume',20),'circle',false,'听整词')}</div>`
}
function starRow(count=0,settled=false){
 return `<div class="starRow ${settled?'settled':''}" aria-label="${count} 颗星">${[0,1,2].map(n=>`<span class="popStar ${n<count?'bright':''}">${I('star',50)}</span>`).join('')}</div>`
}
function read(w){
 const ready=s.normal&&s.slow,busy=u.recording||u.waiting||u.scoring
 const selfPlay=hasTake()?button('playTake',I('volume',22)+'听听我的声音','secondary takePlay',busy):''
 const fallbackBtn=canFallback()?`<div class="fallbackBox"><p class="fallbackHint">${fallbackHint()}</p>${button('fallbackRead',I('check',20)+'我已跟读，继续','secondary fallbackBtn')}</div>`:''
 let action
 if(u.readDone){
  const result=['','勇敢开口啦！','读对啦！','读得真清楚！'][u.result||1]
  const nextLabel=caughtUp(live,s)?'回到当前进度':'继续 · 自然拼读'
  action=`<div class="rating done" role="status">${starRow(u.result||1,true)}<h2>${result}</h2>
  <div class="row readActions">${selfPlay}${button('toPhonics',nextLabel,'primary')}</div>
  <p class="cue">录音只留在当前页面，点继续后会立刻清空。</p></div>`
 }else if(!ready)action=`<p class="cue">${s.normal?'再听一次慢速，准备开口读。':'先听常速，再听慢速。'}</p>`
 else if(u.scoring){
  const result=['本机正在听…','勇敢开口啦！','读对啦！','读得真清楚！'][u.result||0]
  action=`<div class="rating" role="status">${starRow()}<h2>${result}</h2><p class="cue">${u.result?'亮星啦，马上可以听听自己的声音':'正在核对是不是这个单词'}</p></div>`
 }else if(busy){
  action=u.recording?`<div class="recording"><div class="meter"><i></i></div>${button('stop',I('stop')+'结束录音','primary red')}<p class="cue">读出 ${w.key}，说完会自动停下来</p></div>`:`<p class="cue">正在准备录音</p>${button('redo','取消','plain')}`
 }else if(u.retry){
  action=`<p class="cue error">本机评分模型暂时没有响应，录音只在本页。</p>
  <div class="row readActions">${selfPlay}${button('retry','重新评分','secondary')}${button('redo','重录','plain')}</div>
  ${fallbackBtn}`
 }else action=`<div class="row readActions">${button('record',I('mic',24)+(u.error?'再读一次':'开始录音'),'primary')}${selfPlay}</div>
 <p class="cue ${u.error?'error':''}">${u.error||'有效开口后会亮星，还可以听听自己的声音。1 星建议再练；星级不是标准发音分数。'}</p>
 ${fallbackBtn}
 ${button('file','选择本机跟读录音','plain file')}`
 return `<div class="activity">${mini(w)}
 <div class="row">${button('normal',I(s.normal?'check':'volume')+'常速','secondary '+(s.normal?'checked':''),busy)}
 ${button('slow',I(s.slow?'check':'turtle')+'慢速','secondary '+(s.slow?'checked':''),!s.normal||busy)}</div>
 <div class="speak">${action}</div></div>`
}
function pictureTitle(w){return w.key==='sat'?'听一听，选动作':'听一听，点图片'}
function pictureHint(w,wrong){
 if(w.key==='sat')return wrong?'这只小狗站着呢，再听一次。':'看看小狗在做什么。'
 return wrong?'再听一次，换一个试试。':'点一点听到的那张图。'
}
function pictureButtons(options,command,wrong){
 return options.map(q=>{
  const art=q.pose?puppy(q.pose,q.cn):img(q.i===0?15:q.i,'',q.cn)
  return button(command+':'+q.key,art,'imageOption '+(wrong===q.key?'bad':''),false,q.cn)
 }).join('')
}
function quiz(w,lead){
 const replay=button('onsetHear',I('volume',25)+(mode?'听开头':'再听一次'),'secondary')
 const content=mode?u.options.map(c=>button('onset:'+c,c,'tile '+(u.wrong===c?'bad':''))).join(''):pictureButtons(u.options,'picture',u.wrong)
 return `<div class="activity phonics quiz">${lead}
 <h2>${mode?'听开头，选字母':pictureTitle(w)}</h2>
 <div class="row quizButtons">${replay}${button('how',I('headphones',20)+'听题','plain')}</div>
 <div class="row pick">${content}</div>
 <p class="cue ${u.wrong?'error':''}">${mode?(u.wrong?'再听一次，换一个试试。':'找出发这个音的字母。'):pictureHint(w,u.wrong)}</p></div>`
}
function clearPlaying(){
 document.querySelectorAll('.playing').forEach(b=>b.classList.remove('playing','loadingAudio'))
}
const action=id=>document.querySelector('[data-action="'+id+'"]')
const taskTitle=title=>`<div class="taskTitle"><h2>${title}</h2>${button('how',I('headphones',19)+'听题','plain')}</div>`
async function askQuestion(w,explain=true,wait=0){
 const token=++seq
 silence();clearPlaying()
 const spell=s.step===3,quiz=s.step===2&&s.blend
 const kind=spell?(mode?'challenge':'spell'):quiz?(mode?'choose':'picture'):s.parts===w.parts.length?'blend':'parts'
 const btn=action(explain?'how':'onsetHear')
 if(!btn)return
 if(wait)await delay(wait)
 if(token!==seq||!btn.isConnected)return
 btn.classList.add('playing')
 try{
  if(explain){
   try{
    if(kind==='blend')u.blendExplained=true
    if(!await play(voice(kind))||token!==seq)return
    await delay(165)
   }catch{if(token===seq)toast('读题暂时没有加载好，可以再点「听题」。')}
  }
  if(token!==seq||!spell&&!quiz)return
  if(quiz&&mode){
   try{await play(sound(w.parts[0]));return}
   catch{if(token!==seq)return;toast('开头音暂时无法播放，请听整词的开头。')}
  }
  await play(wordAudio(w,'normal'))
 }catch{if(token===seq)toast('请点喇叭再听一遍。')}
 finally{if(token===seq)btn.classList.remove('playing')}
}
async function joinSounds(w,btn,learn){
 const token=++seq
 silence();clearPlaying()
 btn.classList.add('playing')
 let missing=false,lit
 try{
  if(learn&&!u.blendExplained){
   try{if(!await play(voice('blend')))return;await delay(180)}catch{}
   if(token!==seq)return
   u.blendExplained=true
  }
  for(const [i,p] of w.parts.entries()){
   lit=action((learn?'part:':'demo:')+i)
   lit?.classList.add('playing')
   try{
    if(!await play(sound(p))||token!==seq)return
    if(learn&&act(s,'part',i)&&!save())return
    if(learn)lit?.classList.add('checked')
   }catch{if(token!==seq)return;missing=true;break}
   lit?.classList.remove('playing')
   await delay(i===w.parts.length-1?250:120)
   if(token!==seq)return
  }
  lit?.classList.remove('playing')
  if(missing)toast('分音暂时无法加载，先听整词吧。')
  if(!await play(wordAudio(w,'normal'))||token!==seq)return
  if(learn&&move(missing?'unitUnavailable':'blend',missing?{key:w.key,wholePlayed:true}:null))askQuestion(w,true,320)
 }catch{if(token===seq)toast('声音暂时没有加载好，请重新听一次。')}
 finally{if(token===seq)clearPlaying()}
}
function phonics(w){
 const n=s.parts,completed=n===w.parts.length
 u.options??=mode?onsetOptions(w,1):pictureOptions(w)
 const highlight=u.highlight??(n-1)
 const readBadge=s.stars?`${star(s.stars)} 跟读完成`:'<span class="fallbackTag">兜底跟读 · 已通过</span>'
 const lead=`<div class="stepTitle"><span>${readBadge}</span>${button('audioInfo','音素试听 · 待验收','badge')}</div>`
 if(s.blend)return quiz(w,lead)
 const segments=`<div class="segments">${w.parts.map(([g,p],i)=>button('part:'+i,`<b>${g}</b><span>/${p}/</span>`,'phon '+(highlight===i?'highlight ':'')+(n>i||u.heard?.has(i)?'checked':''),false,'听 '+g+' 的发音 /'+p+'/')).join('<i>·</i>')}</div>`
 return `<div class="activity phonics">${lead}
 ${taskTitle(completed?'合起来读一读':'点一点，听分音')}
 ${segments}
 <p class="cue">${highlight>=0?guide(w,highlight):['听听开头，再听后面的 at。','和 cat 比一比，哪个音变了？','和 cat、mat 一样，结尾都是 at。'][w.i]||'点字母听发音，也可以一次听完。'}</p>
 ${button('blend',I('wave')+'合起来读','primary')}
 <div class="hint">先听每个音，再听完整的 ${w.key}</div></div>`
}
function spelling(w){
 u.tiles??=letters(w,mode);u.selected??=[]
 const a=u.selected
 return `<div class="activity spelling">
 ${mini(w,true)}${taskTitle(mode?'听声音，拼单词':'按顺序点字母')}
 <div class="slots ${u.bad?'bad':''}">${[...w.key].map((c,i)=>`<span>${a[i]!=null?u.tiles[a[i]]:!mode&&i===0?'<em>'+c+'</em>':''}</span>`).join('')}
 ${button('back',I('back',26),'plain',!a.length,'删除最后一个字母')}</div>
 <div class="row tiles">${u.tiles.map((c,i)=>button('tile:'+i,c,'tile',a.includes(i)&&!u.bad)).join('')}</div>
 <p class="cue ${u.bad?'error':''}">${u.bad?'顺序不对，再点字母试一次。':mode?'有两个多余的字母，仔细听哦。':'每个字母都要用到哦。'}</p></div>`
}
function evolution(before,after){
 const [file,title]=stages()[level(after)]
 return `<div class="evolution"><img alt="进化前" src="${art(stages()[level(before)][0])}"><span>${I('star',22)}</span><img src="${art(file)}" alt="进化后的${buddy().name} · ${title}"></div>`
}
function reward(w){
 const r=s.receipt,after=r&&r.before+r.xp,grow=r&&level(after)>level(r.before),last=s.pos===s.list.length-1
 const label={learn:'新词完成',repeat:'再学一遍',fix:'复习过关'}
 const gain=r?.xp?I('star')+(u.newReward?label[r.kind]+' +':'已记入 ')+r.xp+' XP':s.phase==='review'?(s.missed?'再练一次就能过关':'复习完成'):'成长值已计入'
 return `<div class="activity reward">
 ${grow?evolution(r.before,after):img(w.i===0?15:w.i,'winArt')}
 <h2>${grow?buddy().name+(level(after)===1?'破壳':'进化到'+stages()[level(after)][1])+'啦！':'拼对啦！'}</h2>
 <div class="answer">${w.key} <span>${w.cn}</span> ${button('repeat',I('volume'),'circle',false,'听整词')}</div>
 <div class="gain" role="status">${gain}</div>
 ${button('next',last?'查看学习报告':'下一个单词','primary')}</div>`
}
function summary(){
 const clean=!s.pending.length,xp=roundXP(s)
 const {due,dailyDone,dailyPos}=practiceStatus(s)
 return `<div class="activity summary">
 <div class="trophy">${I('trophy',52)}</div><h1>${s.reviewed&&clean?'复习完成啦！':'完成了 '+s.done+' 个单词！'}</h1>
 <div class="stats">${[[s.done-s.mistakes.length,'一次答对'],[s.pending.length,'本轮待练'],['+'+xp,'本轮 XP']].map(([n,t])=>`<div><b>${n}</b>${t}</div>`).join('')}</div>
 <div class="errors">${s.pending.map(i=>button('listen:'+i,I('volume',17)+words[i].key,'secondary')).join('')}</div>
 <p class="cue">${clean?'第 '+s.round+' 轮完成 · 累计 '+total(s)+' XP':'复习时，一星也可以继续。选对、拼对就完成啦！'}</p>
 ${clean?button('new','再学一轮','primary'):button('review',I('again')+'开始复习（'+s.pending.length+'）','primary')}
 ${due?button('drill:due','到期复习 · '+due+' 词','secondary'):!dailyDone?button('drill:daily',dailyPos?'继续今日强化 · '+dailyPos+'/3':'今日强化 · 3 词 +10 XP','secondary'):button('notes',I('check',20)+'今日强化已完成','plain')}
 <div class="row">${button('results','逐词记录','plain')+button('history','成长记录','plain')}</div></div>`
}
function render(){
 const w=current(s)
 const viewStep=u.readDone&&s.step===2&&w?.key===u.readDone?1:s.step
 app.innerHTML=`<div class="shell">${top()}<main>
 ${volatile||store.blocked?'<p class="saveWarning" role="alert">进度无法保存，原存档已保留。请检查本机存储空间与浏览器权限。</p>':''}
 ${done(s)?'':progress()}<div class="board"><section class="panel" aria-label="学习卡片">
 ${done(s)?summary():steps(viewStep)+((viewStep||live)?`<nav class="lessonNav" aria-label="返回已学环节">${viewStep?button('stageBack','上一步：'+stageNames[viewStep-1],'plain'):''}${live?button('resumeStage','回到当前进度','secondary'):''}</nav>`:'')+[learn,read,phonics,spelling,reward][viewStep](w)}
 </section>${pet()}</div></main></div>`
 if(!done(s)&&w)preload(w,words[s.list[s.pos+1]])
 if(s.step===1&&!done(s)&&!u.modelFailed){
  const curWord=w
  warmup().catch(()=>{
   if(s.step===1&&current(s)===curWord&&!done(s)&&!u.readDone&&!u.modelFailed){
    u.modelFailed=true
    u.fallbackReason||='model'
    if(s.normal&&s.slow&&!u.recording&&!u.waiting&&!u.scoring)render()
   }
  })
 }
 if(u.recording||u.waiting||u.scoring)app.querySelectorAll('button:not([data-action="stop"]):not([data-action="redo"]):not([data-action="stageBack"]):not([data-action="resumeStage"]):not([data-action^="stageVisit:"])').forEach(b=>b.disabled=true)
}

let guideId='choose',draft=null,guideStatus=''
function guideDialog(){
 const recording=guideStatus==='录音中，读完请点停止。'
 const ready=!!draft
 const own=hasGuide(guideId)
 return ['读题声音',`<div class="guideList">${Object.entries(prompts).map(([id,script])=>button('guideSelect:'+id,`<span>${script}</span><small>${hasGuide(id)?'家长':'默认'}</small>`,'guideItem'+(id===guideId?' picked':''),recording)).join('')}</div>
 <p class="guideState" role="status">${guideStatus||(own?'当前使用家长录音。':'默认使用普通话合成语音。')}</p>
 <div class="row guideActions">${recording?button('guideStop',I('stop')+'停止录音','primary red'):button('guidePlay',I('volume',19)+(ready?'试听录音':'试听'),'secondary')+button('guideRecord',I('mic',19)+(ready||own?'重录':'家长录音'),'secondary')}</div>
 ${!recording&&ready?`<div class="row guideActions">${button('guideCancel','放弃','plain')+button('guideSave','保存并使用','primary')}</div>`:!recording&&own?button('guideClear','删除录音，恢复默认','plain danger'):''}
 <p>选一句，让家长用自己的声音读题。每句最长 4 秒，保存后只在这个浏览器使用。跟读评分的录音不会保留。</p>`]
}
function guideView(message=''){
 guideStatus=message;pop('guides')
}
async function parentTake(){
 draft=null;guideView('正在打开麦克风…')
 const token=++seq
 try{
  const b=await record(()=>{
   if(token!==seq)return
   guideStatus='录音中，读完请点停止。'
   fillDialog('guides')
  },()=>{},true)
  if(token!==seq||!b)return
  draft=b;guideView('录好了，试听满意后再保存。')
 }catch(e){
  if(token===seq)guideView(e.name==='NotAllowedError'?'请先允许麦克风权限。':'没有录到清晰的声音，请再试一次。')
 }
}
// The parent preview reuses the actual cards without dispatching lesson events.
let previewCards=[]
function previewPictures(){
 const w=words[audition]
 previewCards=pictureOptions(w)
 preload(w)
 pop('pictures')
}
function tryPicture(btn,value){
 const w=words[audition],right=value===w.key
 seq++;silence();clearPlaying()
 dialog.querySelectorAll('.imageOption').forEach(b=>b.classList.remove('bad','right'))
 btn.classList.add(right?'right':'bad')
 const message=dialog.querySelector('.pictureMessage')
 message.textContent=right?(w.key==='sat'?'答对啦！小狗坐下了。':'答对啦！') : pictureHint(w,true)
 if(right)ding()
 else listen(action('pictureListen'),wordAudio(w,'normal'))
}
const prettyDay=day=>day===localDay()?'今天':Number(day.slice(5,7))+' 月 '+Number(day.slice(8,10))+' 日'
const ruleText=()=>`新词完成 +${points.learn} XP，新一轮再学每词 +${points.repeat} XP。本轮待练词首次过关 +${points.fix} XP。重听、返回和查看报告都不加分。`
function wordList(state){
 return `<div class="list">${words.map((w,i)=>{
  const hasRating=i<state.ratings.length
  const badge=state.ratings[i]?star(state.ratings[i])+(state.autoRatings?.[i]?'':'原'):(hasRating&&state.ratings[i]===0?'<span class="fallbackTag">兜底通过</span>':'')
  return `<div class="item">${img(i)}<b>${w.key}</b>${badge}<small>${reviewLabel(state,i)}</small></div>`
 }).join('')}</div>`
}
function historyPanel(){
 const state=currentState(),{history,imported,events}=state.growth
 const xp=total(state),lv=level(xp),next=stages()[lv+1]
 const rows=Object.values(events),sources=[['learn','首次学习'],['repeat','新轮再学'],['fix','本轮复习'],['daily','今日强化'],['due','到期复习']]
 const old=imported&&[0,mode?1:0,3,6,10,15].findLastIndex(t=>t<=imported.done)
 return ['成长记录',`<div class="ledger">
 <div class="recordHero"><img src="${art(stages()[lv][0],true)}" alt=""><div>${mode?'进阶':'入门'} · ${buddy().name} · ${stages()[lv][1]}
 <b>${xp} XP</b>${next?'距'+next[1]+'还差 '+(next[2]-xp)+' XP':'已到终极形态，继续累计积分'}</div></div>
 <div class="balance">${sources.map(([kind,name])=>{
  const entries=rows.filter(e=>e.kind===kind)
  return entries.length?`<div>${name} × ${entries.length}<b>+${entries.reduce((a,b)=>a+b.xp,0)} XP</b></div>`:''
 }).join('')}</div>
 <h3>第 ${state.round} 轮 · 已完成 ${state.done}/${words.length} 词</h3>
 <p>${done(state)?'已学完本轮单词':(state.phase==='review'?'复习':'当前')+' · '+current(state).key+' · '+(stageNames[state.step]||'已完成')}　待练 ${state.pending.length} 词　+${roundXP(state)} XP</p>
 <div class="row">${button('results','逐词记录','secondary')+button('notes','复习本','secondary')}</div>
 ${history.length?`<h3>以前的学习</h3>${[...history].reverse().map(h=>`<details><summary>第 ${h.round} 轮 · ${h.done} 词 · +${h.xp} XP</summary><p>${h.closed} 存档，复习 ${h.reviewed} 词次。</p>${wordList(h)}</details>`).join('')}`:''}
 ${imported?`<p class="legacy">旧版第 ${imported.round} 轮保留了 ${imported.done} 个已学词和 ${imported.done*10} XP。旧版形态为「${stages()[old][1]}」，现在按累计积分成长。更早未留存的轮次不补算。</p>`:''}
 <p>${ruleText()} 进度保存在这个浏览器，入门与进阶各自累计。</p></div>
 ${button('atlas','打开成长图鉴','plain')}`]
}
function practicePanel(){
 const state=currentState(),report=practiceStatus(state)
 const {dailyDone,dailyPos,due,soon,known}=report
 const dailyLabel=dailyDone?'今日强化已完成':dailyPos?'继续强化 · '+dailyPos+'/3':'今日强化 · 3 词'
 const hint=dailyDone?'今天的 10 XP 已记入，明天再来吧。':known<3?'再学 '+(3-known)+' 个新词就能开启。':'优先练习易错词，每天完成一次 +10 XP。'
 return `<div class="practiceList">
 <div>${button('drill:daily',I(dailyDone?'check':'star',21)+dailyLabel,'secondary',dailyDone||known<3)}
 <p>${hint}</p></div>
 <div>${button('drill:due',I('again',20)+'到期复习 · '+due+' 词','secondary',!due)}
 <p>${due?'每个到期词答对 +3 XP，答错再试，明天再练。':soon?'下一次在 '+prettyDay(soon)+'，到时再来听一听。':'每个新词学完后，次日再练。'}</p></div>
 </div>`
}
let quizState=null
function startDrill(kind,explain=true){
 if(restoreLive()){reset();render()}
 const q=startPractice(s,kind)
 if(!q){pop('notes');return}
 if(!save())return
 const w=words[q.list[q.pos]]
 quizState={kind,w,options:mode?onsetOptions(w,1):pictureOptions(w),heard:false}
 pop('drill')
 playDrill(explain)
}
async function playDrill(explain=false){
 if(modal!=='drill'||!quizState)return
 const quiz=quizState,btn=action('drillListen'),token=++seq
 const active=()=>token===seq&&quiz===quizState&&modal==='drill'
 btn.classList.add('playing')
 try{
  if(explain){
   try{
    if(!await play(voice(mode?'choose':'picture'))||!active())return
    await delay(165)
   }catch{/* The approved word recording can still play without the prompt. */}
  }
  if(!active()||!await play(wordAudio(quiz.w,'normal'))||!active())return
  quiz.heard=true;quiz.failed=false;fillDialog('drill')
 }catch{
  if(active()){quiz.failed=true;fillDialog('drill')}
 }finally{btn.classList.remove('playing')}
}
function answerDrill(choice){
 if(modal!=='drill'||!quizState?.heard)return
 const {kind,w}=quizState
 const result=practiceAnswer(s,kind,w,choice)
 if(!result||!save())return
 if(!result.correct){
  quizState.wrong=choice;quizState.heard=false
  pop('drill');playDrill();return
 }
 quizState={...result,w,heard:false}
 render();pop('drillResult');ding(level(total(s))>level(result.before)||result.last)
}
function drillPanel(id){
 const {kind,w,wrong,options,heard}=quizState
 const title=kind==='daily'?'今日强化':'到期复习'
 if(id==='drillResult'){
  const {last,pos,size,xp,missed,next,before}=quizState
  const after=total(s),grew=level(after)>level(before)
  const feedback=kind==='due'?(missed?'明天再练一次':'下次复习在 '+prettyDay(next)):last?'今天的强化完成啦！':'还差 '+(size-pos)+' 个词就能拿到 10 XP'
  return [title+' · '+pos+'/'+size,`<div class="drillPanel">
  ${grew?evolution(before,after):img(w.i===0?15:w.i,'winArt')}
  <h3>${grew?buddy().name+'进化到'+stages()[level(after)][1]+'啦！':'答对啦！'}</h3>
  <div class="answer">${w.key}<span>${w.cn}</span>${button('listen:'+w.i,I('volume',20),'circle',false,'再听一次')}</div>
  <div class="gain" role="status">${I('star',20)}${xp?'+'+xp+' XP · 累计 '+after+' XP':'已完成 '+pos+' / '+size}</div>
  <p>${feedback}</p>
  ${last?button('close','完成','primary'):button('drillNext','下一个','primary')}
  </div>`]
 }
 const q=s.growth.drills[kind]
 const picks=mode?options.map(c=>button('drillChoice:'+c,c,'tile '+(wrong===c?'bad':''))).join(''):pictureButtons(options,'drillChoice',wrong)
 return [title+' · '+(q.pos+1)+'/'+q.list.length,`<div class="drillPanel">
 <h3>${mode?'听一听，补上第一个字母':pictureTitle(w)}</h3>
 ${mode?`<div class="gapWord" lang="en"><span>_</span>${w.key.slice(1)}</div>`:''}
 ${button('drillListen',I('volume',24)+(heard?'再听一次':'听单词'),'primary')}
 <fieldset class="row pick" ${heard?'':'disabled'}>${picks}</fieldset>
 <p role="status" class="${wrong?'error':''}">${quizState.failed?'播放失败，点「听单词」再试。':wrong?(mode?'再听听开头，换一个试试。':pictureHint(w,true)):heard?(mode?'点一点缺少的字母。':pictureHint(w,false)):'先听完单词，再选一选。'}</p>
 </div>`]
}
function modalBody(id){
 if(id==='history')return historyPanel()
 if(id==='drill'||id==='drillResult')return drillPanel(id)
 if(id==='guides')return guideDialog()
 const w=words[audition]
 if(id==='pictures')return [pictureTitle(w),`<div class="pictureDemo">
 ${button('pictureListen',I('volume',24)+'听单词','primary')}
 <div class="row pick">${pictureButtons(previewCards,'tryPicture')}</div>
 <p class="pictureMessage" role="status">${pictureHint(w,false)}</p>
 <div class="previewFooter"><span>试玩不计入学习进度</span>${button('pictures',I('again',17)+'再试一次','plain')}</div>
 </div>`]
 if(id==='scene'){
  const item=current(s)
  return ['看图听句子',`<div class="fullScene">${illustration(item,'')}<h2 lang="en">${item.en}</h2><p>${item.zh}</p>${button('example',I('volume')+'听例句','primary')}</div>`]
 }
 if(id==='atlas'){
  const lv=level(total(currentState())),[f,n,t]=stages()[shown]
  return ['成长图鉴',`<div class="gallery"><div class="galleryMain"><img src="${art(f)}" alt="${buddy().name} · ${n}"><b>${n} · ${shown===lv?'当前第 '+(lv+1)+' / 6 阶':shown<lv?'已解锁':t+' XP 解锁'}</b></div><div class="galleryList">${stages().map(([f,n,t],i)=>button('show:'+i,`<img src="${art(f,true)}" alt="">${n}${i>lv?I('lock',14):''}`,shown===i?'picked':'')).join('')}</div>
  <p>${ruleText()} 提前看图鉴不会解锁形态。</p></div>${button('history','查看成长记录','secondary')}`]
 }
 if(id==='notes'){
 const s=currentState()
 return ['复习本',`${practicePanel()}<h3>本轮待练 · ${s.pending.length} 词</h3><p>${s.pending.length?(done(s)?'点单词听读音，准备好就开始复习。':'先学完本轮，再一起复习。'):'暂时没有待复习的单词。'}</p>
 <div class="list">${s.pending.map(i=>button('listen:'+i,img(i,'')+'<b>'+words[i].key+'</b><small>'+reviewLabel(s,i)+'</small>'+I('volume'),'item')).join('')}</div>
 <p>跟读一星会标为「建议再练」。选错或拼错才标为「错词」。复习时完成跟读，第一次就选对、拼对，这个词就能移出。</p>
 ${s.pending.length&&done(s)?button('review','开始复习','primary'):button('close','知道了','secondary')}`]
 }
 if(id==='switchMode'){
  const target=pendingMode===1?1:0
  const targetBuddy=companions[target]
  const targetWho=target===1?'哥哥的星辰飞龙（进阶）':'弟弟的雾灯狐（入门）'
  const curWho=mode===1?'星辰飞龙（进阶）':'雾灯狐（入门）'
  return ['切换学习伙伴？',`<div class="modeConfirm">
  <img src="${art(stages()[level(total(currentState()))][0],true)}" alt="${buddy().name}">
  <span class="modeArrow" aria-hidden="true">→</span>
  <img src="${petImage(target,'baby',true)}" alt="${targetBuddy.name}">
  </div>
  <p class="modeConfirmLead">要切换到<strong>${targetWho}</strong>吗？</p>
  <p>当前<strong>${curWho}</strong>的进度会自动保存，随时可以切回来。</p>
  <div class="row modeConfirmActions">${button('close','继续玩'+buddy().name,'primary')}${button('confirmMode','确认切换','secondary')}</div>`]
 }
 if(id==='settings')return ['学习设置',`${button('history',I('star',20)+'成长记录 · '+total(currentState())+' XP','secondary')}<div class="soundOptions">
 <div><h3>${I('star',20)} 亮星音效</h3>${button('mutefx',prefs.volume?'已开启':'已关闭','fxSwitch '+(prefs.volume?'enabled':''),false,prefs.volume?'关闭音效':'开启音效')}</div>
 <div>${['星星铃','泡泡音'].map((t,i)=>button('tone:'+i,t,'secondary '+(prefs.theme===i?'checked':''))).join('')}${button('preview',I('volume',18)+'试听','plain',!prefs.volume)}</div>
 <label>音量 <input type="range" min="0" max="100" value="${prefs.volume}" aria-label="奖励音量" id="volume"><output>${prefs.volume}%</output></label></div>
 <h3>${mode?'进阶':'入门'}模式 · 第 ${s.round} 轮</h3>
 <p>小班建议用入门，和雾灯狐一起听音选图，拼写有首字母提示。大班可用进阶，和星辰飞龙一起听音选字母，拼写多两个干扰字母。两种进度分别保存在本机。</p>
 <div class="guideOption">${button('guides',I('mic',20)+'读题声音','secondary')}<span>默认普通话合成语音<br>也可以录下家长的声音</span></div>
 <h3>AI 怎么给星？</h3><p>听完常速和慢速，再读一遍。AI 用英语语音识别和示范音对比给星。一星表示 AI 没有把握，二星表示匹配，三星表示匹配更清晰。亮星后可以听听自己的声音再进入自然拼读；若麦克风受限、模型超时或连续未识别，可点「我已跟读，继续」兜底通过（不伪造高星）。仅供跟读练习，童声、口音和噪声可能影响结果，不能判断每个音素是否标准。录音只在本机内存临时处理，离开后立即清空。</p>
 ${button('audioInfo',I('headphones')+'发音试听与说明','secondary')+button('results','查看逐词记录','plain')+(canAdvance(s)?button('new','再学一轮','plain'):'<p>完成本轮和待练词后可以再学一轮，已有进度会保留。</p>')}`]
 if(id==='new')return ['再学一轮？',`<p>第 ${s.round} 轮会存入成长记录。${buddy().name}保留 ${total(s)} XP 和当前形态，到期复习也会保留。下一轮还是这 ${words.length} 个词，每个词完成后 +${points.repeat} XP。</p><div class="row">${button('close','取消','secondary')+button('confirmNew','开始新一轮','primary')}</div>`]
 if(id==='audioInfo')return ['发音试听',`<p class="sampleIntro">选一个词，点字母听分音。试听不会改变学习进度。</p>
 <div class="samples sampleWords">${words.map((v,i)=>button('sample:'+i,v.key,i===audition?'secondary checked':'secondary')).join('')}</div>
 <div class="sampleHeading"><b lang="en">${w.key}</b> /${w.ipa}/ <span>${w.cn}</span></div>
 <div class="segments">${w.parts.map(([g,p],i)=>button('demo:'+i,`<b>${g}</b><span>/${p}/</span>`,'phon',false,'听 '+g+' 的发音 /'+p+'/')).join('')}</div>
 <div class="row samples clips">${['常速','慢速','连读','例句'].map((v,i)=>button('clip:'+['normal','slow','blend','example'][i],v,'secondary')).join('')}</div>
 <button type="button" class="sampleStory" data-action="clip:example" aria-label="听例句 ${w.en}">${illustration(w,'')}<span lang="en">${w.en}</span>${I('volume',21)}</button>
 <p>整词为真人美音，慢速保持原音高。分音和连读为试听版，教学准确性待验收。${w.i<3?['请留意 /k/、/t/ 后面有没有多出元音。','请留意 /m/ 的鼻音是否清楚。','请留意 /s/ 的气流声是否清楚。'][w.i]:guide(w,1)}</p>
 <div class="row sampleActions">${button('pictures','试试选图','secondary')}${button('guides',I('mic',19)+'读题声音','secondary')}</div>
 <details class="sources"><summary>查看语音来源与许可</summary>
 <p>整词由 Dvortygirl 录制，源自 Wikimedia Commons。做了裁切、响度调整、滤波和采样率转换，慢速为保留音高的 0.79 倍速。以下原录音和调整版均按 <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 3.0</a> 提供，fish 已由作者放入公有领域。</p>
 <div class="attributions">${words.map(({key})=>`<a target="_blank" rel="noopener noreferrer" href="https://commons.wikimedia.org/wiki/File:En-us-${key==='sun'?'son':key}.ogg">${key}</a>`).join(' ')}</div>
 <p>sun 使用英语词典 <a target="_blank" rel="noopener noreferrer" href="https://en.wiktionary.org/wiki/sun#English">sun 词条</a>收录的同音词 son 的美式录音。</p>
 <p>分音选自 Open Letter Sounds（美式，经过筛选的合成样音，<a href="voice/LICENSE-OLS.txt">CC0</a>）和 Buzzphonics（英式，© 2022 Debbie Dann，<a href="voice/LICENSE-Buzz.txt">MIT</a>）。部分元音的口音和时长与整词会有差别。x 组合了 /k/ 和 /s/。</p>
 <p>例句和默认中文读题由 Kokoro-82M v1.0 合成（af_heart、zf_xiaobei，Apache 2.0）。例句使用未拉长的原声；中文读题不变。本地跟读评测使用 SoundSwallower 和英语声学模型。</p>
 <a href="voice/listening.json" target="_blank" rel="noopener">录音与分音清单</a>　<a href="voice/manifest.json" target="_blank" rel="noopener">例句</a>　<a href="voice/additional.json" target="_blank" rel="noopener">补充例句</a>　<a href="ai/LICENSE.txt" target="_blank" rel="noopener">模型许可</a></details>`]
 if(id==='results'){
  const s=currentState()
  return ['逐词记录',`<p>第 ${s.round} 轮已完成 ${s.done} 词，复习 ${s.reviewed} 词次。旧版手动评分标有「原」，兜底跟读标有「兜底通过」。</p>${wordList(s)}${button('history','查看成长记录','secondary')}`]
 }
}
function pop(id){
 if(leadPlaying()){reset();render()}
 seq++;silence();stopDemo();modal=id
 clearPlaying()
 fillDialog(id)
}
function fillDialog(id){
 const [title,body]=modalBody(id)
 dialog.innerHTML=`<div class="dialogHead"><h2 id="heading">${title}</h2>${button('close',I('close'),'circle',false,'关闭')}</div>${body}`
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
}
function close(){draft=null;guideStatus='';pendingMode=null;stopDemo();seq++;silence();modal='';dialog.close()}
dialog.addEventListener('cancel',e=>{e.preventDefault();close()})
dialog.addEventListener('click',e=>{if(e.target===dialog&&e.clientX&&(e.clientX<dialog.getBoundingClientRect().left||e.clientX>dialog.getBoundingClientRect().right))close()})
function move(action,param){
 if(!act(s,action,param))return false
 if(finishRevisit())return true
 if(!save())return false
 reset();render()
 if(action==='next'||action==='review'){
  window.scrollTo(0,0)
  if(s.step===0&&!done(s))startLead()
 }
 return true
}
async function listen(btn,source,onDone,error){
 const token=++seq
 clearPlaying();btn.classList.add('playing')
 const pending=setTimeout(()=>{if(seq===token&&btn.isConnected)btn.classList.add('loadingAudio')},360)
 const ready=()=>{clearTimeout(pending);if(token===seq)btn.classList.remove('loadingAudio')}
 try{if(await play(source,ready)&&token===seq)onDone?.()}
 catch{if(token===seq)toast(error||'播放失败，请检查网络和音量后重试。')}
 finally{clearTimeout(pending);if(seq===token)btn.classList.remove('playing','loadingAudio')}
}
async function listenTake(btn){
 const token=++seq
 clearPlaying();btn.classList.add('playing')
 try{await playTake()}
 catch(e){if(token===seq)toast(e?.message||'暂时无法播放刚才的录音，请检查音量后重试。')}
 finally{if(token===seq)btn.classList.remove('playing')}
}
async function assess(buf,token){
 const w=current(s)
 u=readState({scoring:true});render()
 let rating
 try{rating=await grade(buf,w.key)}
 catch{
  if(token===seq){
   u=readState({retry:buf,modelFailed:true,fallbackReason:'model'})
   render()
  }else zeroBuffer(buf)
  return
 }
 if(token!==seq){zeroBuffer(buf);return}
 zeroBuffer(buf)
 if(!rating.stars){
  const fails=(u.fails||0)+1
  u=readState({fails,error:'没听清，请靠近一点，只读一个单词。',fallbackReason:u.fallbackReason||(fails>=2?'attempts':'')})
  render();return
 }
 u.result=rating.stars;render()
 // Persist a finished grade before the animation. A reload or app switch
 // during the chime should resume at phonics rather than require a new take.
 if(!act(s,'assessment',rating)){reset();render();return}
 if(!save())return
 const row=$('.starRow')
 for(let i=0;i<rating.stars;i++){
  if(token!==seq)return
  row?.children[i]?.classList.add('bright')
  row?.setAttribute('aria-label',(i+1)+' 颗星')
  starNote(i)
  await delay(310)
 }
 await delay(420)
 if(token!==seq)return
 u=readState({readDone:w.key,result:rating.stars})
 render()
}
async function take(file){
 silence();clearRetryBuf()
 const token=++seq
 u=readState({waiting:true});render()
 try{
  const buf=file?await loadTake(file):await record(()=>{u=readState({recording:true});render()},n=>{if($('.meter i'))$('.meter i').style.width=(n*100)+'%'})
  if(token===seq&&buf)await assess(buf,token)
 }catch(e){
  if(token!==seq)return
  const micIssue=e?.code==='MIC_UNAVAILABLE'||['NotAllowedError','PermissionDeniedError','NotFoundError','DevicesNotFoundError','NotReadableError','SecurityError'].includes(e?.name)
  const msg=e?.name==='NotAllowedError'||e?.name==='PermissionDeniedError'?'麦克风未授权，请在浏览器设置中允许录音，或直接点下方继续。':e?.name==='NotFoundError'||e?.name==='DevicesNotFoundError'?'没有检测到麦克风，可选择本机录音或直接继续。':(e?.message?.match(/[\u4e00-\u9fa5]/)?e.message:'无法读取声音，请尝试用系统浏览器或选择音频文件。')
  const fails=micIssue?(u.fails||0):(u.fails||0)+1
  const micBlocked=!!u.micBlocked||micIssue
  const fallbackReason=u.fallbackReason||(micIssue?'mic':fails>=2?'attempts':'')
  u=readState({error:msg,fails,micBlocked,fallbackReason})
  render()
 }
}
function applyMode(i){
 if(mode===i)return
 reset();restoreLive();mode=i;store=openProgress(i,storage);s=store.state;volatile=false
 try{localStorage.setItem(key+'mode',JSON.stringify(i))}catch{}
 if(resumeReading(s)||store.migrated)save()
 render();toast((i?'进阶':'入门')+'模式 · '+(i?'听开头选字母，拼写多两个干扰字母':'听音选图片，拼写有提示'))
}
$('#file').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f&&s.step===1&&s.slow)take(f)}
function click(btn){
 if(!btn||btn.isConnected===false||btn.disabled||btn.classList.contains('playing')||sync())return
 const [a,value]=btn.dataset.action.split(':'),i=Number(value),w=current(s)
 const audio=(kind,cb)=>listen(btn,wordAudio(w,kind),cb)
 switch(a){
 case 'close':close();break
 case 'guides':guideId=mode?'choose':'picture';draft=null;guideView();break
 case 'guideSelect':if(guideId!==value){guideId=value;draft=null;guideView()}break
 case 'guidePlay':listen(btn,draft||voice(guideId));break
 case 'guideRecord':parentTake();break
 case 'guideCancel':draft=null;guideView();break
 case 'guideStop':finishTake();break
 case 'guideSave':
  try{if(draft){saveGuide(guideId,draft);draft=null;guideView('已保存，下一次听题会用这段录音。')}}
  catch{guideView('保存失败，请检查浏览器的可用空间。')}
  break
 case 'guideClear':
  try{resetGuide(guideId);guideView('已恢复默认读题。')}catch{guideView('无法删除，请检查浏览器存储设置。')}
  break
 case 'scene':pop('scene');break
 case 'mutefx':
  prefs.volume=prefs.volume?0:(prefs.lastVolume||65);setEffects();pop('settings');if(prefs.volume)preview();break
 case 'tone':
  prefs.theme=i;if(!prefs.volume)prefs.volume=prefs.lastVolume||65
  setEffects();pop('settings');preview();break
 case 'preview':preview();break
 case 'mode':
  if(mode===i)return
  if(app.hidden){applyMode(i);break}
  pendingMode=i;pop('switchMode');break
 case 'confirmMode':
  if(modal==='switchMode'&&(pendingMode===0||pendingMode===1)){
   const next=pendingMode
   close()
   applyMode(next)
  }
  break
 case 'atlas':shown=level(total(currentState()));pop(a);break
 case 'drill':startDrill(value);break
 case 'drillListen':playDrill();break
 case 'drillChoice':answerDrill(value);break
 case 'drillNext':if(modal==='drillResult'&&!quizState.last)startDrill(quizState.kind,false);break
 case 'show':shown=i;pop('atlas');break
 case 'pet':
  if(btn.classList.contains('jump'))return
  btn.classList.add('jump');btn.insertAdjacentHTML('beforeend','<span>'+I('heart',28)+'</span>');setTimeout(()=>{btn.classList.remove('jump');btn.querySelector('span')?.remove()},950);break
 case 'settings':case 'notes':case 'results':case 'history':pop(a);break
 case 'new':if(canAdvance(s))pop(a);break
 case 'audioInfo':audition=w.i;pop(a);break
 case 'pictures':previewPictures();break
 case 'pictureListen':listen(btn,wordAudio(words[audition],'normal'));break
 case 'tryPicture':tryPicture(btn,value);break
 case 'sample':audition=i;pop('audioInfo');preload(words[i]);break
 case 'clip':if(value==='blend')joinSounds(words[audition],btn,false);else listen(btn,wordAudio(words[audition],value));break
 case 'demo':listen(btn,sound(words[audition].parts[i]));break
 case 'listen':listen(btn,wordAudio(words[i],'normal'));break
 case 'confirmNew':
  if(modal!=='new'||live||!nextRound(s))break
  close();reset();if(!save())break
  render();window.scrollTo(0,0);startLead();break
 case 'review':if(dialog.open)close();restoreLive();move(a);break
 case 'hear':startLead();break
 case 'stopLead':reset();render();break
 case 'stageBack':goBack(u.readDone?0:s.step-1);break
 case 'stageVisit':goBack(i);break
 case 'read':if(s.step===0&&u.lead==='done')move('read');break
 case 'resumeStage':returnToLive();break
 case 'example':{
   const main=$('.hero .mainArt')
   if(!dialog.open&&main){
    main.outerHTML=illustration(w,'mainArt featured')
    const id=seq+1
    clearTimeout(u.restore)
    u.restore=setTimeout(()=>{const art=$('.hero .featured');if(art&&current(s)===w&&id<=seq)art.outerHTML=img(w.i===0?15:w.i,'mainArt',w.cn)},3400)
   }
   audio(a);break
  }
 case 'next':move(a);break
 case 'normal':case 'slow':audio(a,()=>{if(act(s,a)){save();render()}});break
 case 'repeat':audio('normal');break
 case 'record':if(s.slow)take();break
 case 'playTake':if(hasTake())listenTake(btn);break
 case 'toPhonics':
  if(u.readDone){
   if(finishRevisit()){if(s.step===2)askQuestion(current(s));break}
   reset();render();askQuestion(current(s))
  }
  break
 case 'fallbackRead':
  if(s.step===1&&s.normal&&s.slow&&canFallback()){
   const reason=u.fallbackReason||(u.micBlocked?'mic':u.modelFailed?'model':'attempts')
   if(act(s,'fallbackRead',{target:w.key,reason})){
    if(finishRevisit()){if(s.step===2)askQuestion(current(s));break}
    if(!save())break
    reset();render();askQuestion(current(s))
   }
  }
  break
 case 'file':if(s.slow)$('#file').click();break
 case 'stop':finishTake();break
 case 'redo':
  seq++;silence()
  if(u.retry){clearRetryBuf();clearTake()}
  u=readState({});render();break
 case 'retry':if(u.retry){const retryBuf=u.retry;u.retry=null;assess(retryBuf,++seq)}break
 case 'part':{
  listen(btn,sound(w.parts[i]),()=>{
   const completed=s.parts===w.parts.length
   u.highlight=i
   u.heard??=new Set()
   u.heard.add(i)
   while(s.parts<w.parts.length&&u.heard.has(s.parts))act(s,'part',s.parts)
   if(!save())return
   render()
   if(!completed&&s.parts===w.parts.length)askQuestion(w,true,250)
  },'这个音暂时没加载好，点「合起来读」试试。')
  break
 }
 case 'blend':joinSounds(w,btn,true);break
 case 'onsetHear':askQuestion(w,false);break
 case 'how':askQuestion(w,true);break
 case 'picture':case 'onset':
  if(act(s,a,value)){
   if(finishRevisit())break
   if(!save())break
   if(s.step===3){reset();ding();render();askQuestion(w,true,430)}
   else{u.wrong=value;render();askQuestion(w,false)}
  }
  break
 case 'back':u.selected?.pop();u.bad=false;render();break
 case 'tile':
  if(!u.tiles||s.step!==3)return
  seq++;silence();clearPlaying()
  if(u.bad){u.selected=[];u.bad=false}
  if(u.selected.includes(i))return
  u.selected.push(i)
  if(u.selected.length===w.key.length){
   const answer=u.selected.map(j=>u.tiles[j]).join('')
   if(!act(s,'spell',answer)||finishRevisit()||!save())break
   if(s.step===4){reset();u.newReward=true;ding(level(total(s))>level(s.receipt.before)||s.pos===s.list.length-1)}
   else u.bad=true
  }
  render();break
 }
}
dialog.addEventListener('input',e=>{
 if(e.target.id!=='volume')return
 prefs.volume=Number(e.target.value)
 if(prefs.volume)prefs.lastVolume=prefs.volume
 stopDemo();setEffects()
 $('output').textContent=prefs.volume+'%'
 const btn=$('.fxSwitch')
 btn.classList.toggle('enabled',!!prefs.volume)
 btn.textContent=prefs.volume?'已开启':'已关闭'
 btn.setAttribute('aria-label',prefs.volume?'关闭音效':'开启音效')
 $('[data-action="preview"]').disabled=!prefs.volume
})
dialog.addEventListener('change',e=>{if(e.target.id==='volume')preview()})
for(const type of ['pointerdown','touchend','keydown'])document.addEventListener(type,e=>{
 if(!e.isTrusted||e.repeat)return
 primeAudio()
},{capture:true,passive:true})
document.addEventListener('click',e=>click(e.target.closest('button[data-action]')))
document.addEventListener('keydown',e=>{
 if(dialog.open||s.step!==3||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return
 if(e.key==='Backspace'){e.preventDefault();click($('[data-action="back"]'))}
 if(e.key.length===1){let i=u.tiles.findIndex((c,i)=>c===e.key.toLowerCase()&&(u.bad||!u.selected.includes(i)))
 if(i>=0)click($('[data-action="tile:'+i+'"]'))}
})
function discard(){reset();restoreLive();if(dialog.open)close();render()}
window.addEventListener('pagehide',discard)
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(leadPlaying()||u.recording||u.waiting||u.scoring||u.retry||u.readDone||modal==='guides'))discard()})
window.addEventListener('storage',e=>{if(e.key===key+mode||e.key===null)sync()})
window.addEventListener('pageshow',()=>{if(!sync()&&done(s))render()})
if(resumeReading(s)||store.migrated)save()
render()
function openSampleLink(){
 const url=new URL(location.href)
 if(url.hash==='#growth'){pop('history');return}
 const picture=url.searchParams.get('picture')
 const index=words.findIndex(w=>picture?w.key===picture:location.hash==='#'+w.key)
 if(index<0)return
 url.searchParams.delete('picture')
 try{history.replaceState(null,'',url.pathname+url.search)}catch{}
 if(u.recording||u.waiting||u.scoring)return
 audition=index
 if(picture)return previewPictures()
 preload(words[index]);pop('audioInfo')
}
window.addEventListener('hashchange',openSampleLink)
openSampleLink()
