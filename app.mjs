import {watchForUpdates} from './updates.mjs';
import {PAGE_SIZE,REWARD_SIZE,OCEAN_GOAL,solvedCount,oceanOpen,oceanKind,awardFriend,ageHint,landFriends,oceanFriends,awardMeal,turtleMeals} from './rewards.mjs';
import './garden/assets/characters.js';
import './garden/garden-geometry.js';
import './garden/garden-engine.js';
import {prepareGardenV2,withGardenLayout} from './garden/integration/legacy-adapter.mjs';
import {bindInk} from './ink.mjs';
import {groups,stages,labels,modes,variantsFor,batch,assessment,assess,record,reviewTargets,nextSuggestion,load,save,saveGardenLayout} from './math.mjs';
import {ForestAudio,pulse} from './audio.mjs';
import {names} from './profile-names.mjs';

window.GardenApp.addFriends({...landFriends,...oceanFriends});
const app = document.querySelector('#app');
const announce = document.querySelector('#announce');
const avatars = {older:'🐰',young:'🐥'};
const state = load(localStorage);
const audio = new ForestAudio();
let child = 'older', screen = 'home', group = 0, installPrompt = null;
let offlineReady = false;
let turningPage = false;
let warning = '';
let arrangement = {level:7,topic:'mixed',mode:'choice',format:'basic'};

function profile() {return state[child];}
function syncMusic() {audio.music(screen==='practice' && !document.hidden && profile().music);}
function feedback(kind,p=profile()) {
  if (!p) return;
  if (p.effects) audio.play(kind);
  else if (p.music) audio.unlock();
  if (p.haptics) pulse(kind);
}
function stopNarration() {
  window.speechSynthesis?.cancel();
  audio.duck(false);
}
function persist() {
  try {save(localStorage,state);warning='';return true;}
  catch {warning='기기 저장 공간을 사용할 수 없어요. 브라우저의 사이트 저장 설정을 확인해 주세요.';return false;}
}
const act = (action,text,classes='button',attrs='') => '<button type="button" class="'+classes+'" data-do="'+action+'" '+attrs+'>'+text+'</button>';
const muted = text=>'<p class="muted">'+text+'</p>';
const icon = (emoji,classes='')=>'<span class="emoji '+classes+'" aria-hidden="true">'+emoji+'</span>';
const stageName = id=>stages[id][0];
const levelName = id=>id===22?'두 자리 연습':id<=14?id+'단계':id>=18?'도전 '+(id-17):'보조 과정';
const topicName = id=>labels[id] ?? id+'단';
const chip = (name,value,text,active)=>act(name+':'+value,text,'chip'+(active?' selected':''),'aria-pressed="'+active+'"');
const mascot = '<span class="mascot" aria-hidden="true"></span>';
const label = (emoji,text)=>icon(emoji)+text;
const remaining = p=>p.active ? p.active.questions.length-p.active.index : 0;
function recommendations(history,level,topic) {
  const candidates=topic==='mixed'&&[7,10].includes(level)?['add','sub']:[topic];
  return candidates.map(key=>[nextSuggestion(history,level,key),key])
    .filter(([id])=>id)
    .map(([id,key])=>act('recommend:'+id+'.'+key,(candidates.length>1?labels[key]+' ':'')+id+'단계 해 보기','chip'))
    .join('');
}

function header() {
  return '<header class="bar">'+act('home',mascot+'<span>거북이 <b>수학숲</b></span>','brand','aria-label="하은이의 숲 홈"')+
    '<div class="bar-actions">'+(installPrompt?act('install',label('⇩','홈 화면에 추가'),'status-button'):'')+
    (screen==='practice'?act('music-toggle',profile().music?'♫':'♩','status-button music-toggle','aria-label="배경음악 '+(profile().music?'끄기':'켜기')+'" title="배경음악 '+(profile().music?'끄기':'켜기')+'" aria-pressed="'+profile().music+'"'):'')+
    (child?act('home',icon(avatars[child])+names[child]+'의 숲','profile-badge'):'<span class="ready"><i></i>'+(offlineReady?'오프라인 이용 가능':'기기에 학습 저장')+'</span>')+(screen==='home'?act('curriculum',icon('📖')+'교육과정','profile-badge'):'')+'</div></header>';
}
function curriculumView(){
  const rows=[
    ['유아 만 3~5세','놀이 속에서 개수와 양을 비교하고, 모양·위치·반복되는 규칙을 탐색해요.','나뭇잎을 하나씩 짚어 세고 어느 바구니에 더 많은지 살펴봐요.','숫자 놀이 1~3단계'],
    ['초등 1~2학년','네 자리 이하의 수, 두 자리 수의 덧셈·뺄셈, 곱셈구구를 배워요. 시각과 길이를 재고 자료를 표로 정리해요.','28 + 7을 30 + 5로 바꾸어 계산하고, 4개씩 3묶음을 곱셈식으로 나타내요.','10까지·20까지·두 자리 계산·곱셈, 수 감각 놀이터'],
    ['초등 3~4학년','큰 수와 나눗셈, 분수와 소수의 뜻을 익혀요. 각도를 재고 막대그래프와 꺾은선그래프를 읽어요.','84 ÷ 4를 계산하고, 한 판을 똑같이 4등분한 조각 하나를 ¼로 나타내요.','도전 연산 1~4에서 자연수 계산 연습'],
    ['초등 5~6학년','분수와 소수의 곱셈·나눗셈, 비와 비율을 배워요. 넓이와 부피를 구하고 자료의 평균을 해석해요.','전체 20개 중 5개가 차지하는 비율을 25%로 나타내요.','현재 앱에서는 기초 연산 복습 가능']
  ];
  const p=profile(), session=p.active;
  const level=session?.questions?.[session.index]?.level??session?.level??p.level;
  const bands=[[1,2,3],[4,5,6,7,8,9,10,22,11,12,13,14,15,16,17],[18,19,20,21],[]];
  const status=session?'지금 푸는 단계':'현재 선택 단계';
  const body=rows.map(([age,goal,example],i)=>{
    const current=bands[i].includes(level);
    const buttons=bands[i].map(id=>act('curriculum-practice:'+id,
      (id===level?status+' · ':'')+stageName(id),'chip',id===level?'aria-current="step"':'')).join('');
    return '<tr class="'+(current?'current-band':'')+'"><th scope="row">'+age+'</th><td>'+goal+'</td><td>'+example+'</td><td><div class="curriculum-steps">'+(buttons||'이 학년군의 전용 연습은 아직 없어요.')+'</div></td></tr>';
  }).join('');
  return '<main class="page curriculum">'+act('home','← 하은이의 숲','quiet')+'<h1>수학 교육과정</h1><p>하은이의 '+status+' · <strong>'+stageName(level)+'</strong> ('+rows[bands.findIndex(ids=>ids.includes(level))][0]+')</p><p>연습할 단계를 누르면 문제를 열어요. 학년군은 연습 내용과 연결한 참고 범위예요.</p><table><thead><tr><th>연령·학년군</th><th>교육과정에서 배우는 내용</th><th>활동 예시</th><th>앱에서 연습하기</th></tr></thead><tbody>'+body+'</tbody></table><p>2026학년도에는 초등 1~6학년 모두 2022 개정 교육과정을 적용해요. 2022는 개정 연도이며 2026년 3월에 5~6학년까지 적용됐어요. <a href="https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=2100000273516">시행 일정</a></p><p>교육부 원문　<a href="https://www.moe.go.kr/boardCnts/viewRenew.do?boardID=312&amp;boardSeq=79419&amp;lev=0">2019 개정 누리과정</a> · <a href="https://www.moe.go.kr/boardCnts/viewRenew.do?boardID=141&amp;boardSeq=93458&amp;lev=0">2022 개정 교육과정 · 별책 8 수학과</a></p></main>';
}
function profilesView() {
  return '<main class="page welcome"><section class="hero"><div class="hero-art" role="img" aria-label="꽃이 핀 숲속 연못과 웃는 아기 거북이"></div>'+
    '<div class="hero-caption">'+icon('🌿')+'숲속 친구들과 함께 배우는 수와 연산</div></section>'+
    '<section class="welcome-content"><p class="eyebrow"><i></i>거북이 수학숲</p><h1>누구의 숲으로<br>갈까요?</h1>'+
    '<p class="welcome-copy">거북이와 함께, 내 속도로 수학을 배워요.</p><div class="profile-list">'+
    Object.keys(names).map(id=>act('child:'+id,
      '<span class="avatar '+id+'">'+icon(avatars[id])+'</span><span class="profile-text"><strong>'+names[id]+'의 숲</strong><small>'+
      (state[id].active?'풀던 '+remaining(state[id])+'문제 이어 하기':state[id].history.length?'내 연습과 정원 보기':id==='older'?'한 장씩 쓰는 연산 노트':'그림과 함께하는 수놀이')+'</small></span><span class="chevron" aria-hidden="true">›</span>','profile-card')).join('')+
    '</div><p class="privacy">'+icon('✦')+'연습 기록과 정원은 아이마다 따로 저장돼요.</p></section></main>';
}
function homeView() {
  if(child==='older')return notebookHome();
  const p=profile();
  const advice=p.checkpoint;
  const next=recommendations(p.history,p.level,p.topic);
  return '<main class="page"><div class="trail">'+act('profiles','프로필 고르기','quiet')+'</div>'+
    '<div class="home-grid"><section class="home-main panel"><p class="eyebrow"><i></i>'+names[child]+'의 숲</p><h1>오늘은 어디로<br>가 볼까요?</h1>'+
    muted(p.active?levelName(p.active.level)+' '+stageName(p.active.level)+' · '+remaining(p)+'문제 남음':levelName(p.level)+' '+stageName(p.level))+
    '<div class="home-buttons">'+act('resume',label('▶',p.active?'이어 하기':p.history.length?'지난 단계 이어 하기':'연습 시작'),'button primary')+
    act('levels',label('🌿','단계 고르기'))+act('review',label('🍂','오늘의 복습'))+'</div></section>'+
    '<aside class="home-side"><section class="picture-card"><div class="picture-note">'+mascot+'<div><strong>'+names[child]+'의 정원</strong><small>모은 보상 '+(p.rewards+(p.extraRewards?.length??0))+'개</small></div>'+act('garden','정원 보기','button mini')+'</div></section>'+
    '<section class="panel advice"><h2>내 시작점 알아보기</h2>'+
    (advice?'<p>덧셈 <b>'+advice.add+'단계</b> · 뺄셈 <b>'+advice.sub+'단계</b></p><div class="compact">'+act('advice:add','덧셈 연습','chip')+act('advice:sub','뺄셈 연습','chip')+(advice.ten?act('pick:5','10 만들기','chip'):'')+'</div>':muted(child==='older'?'10 묶음과 10을 넘는 계산을 짧게 확인해요.':'작은 수량, 숫자와 개수, 하나 더·덜을 확인해요.'))+
    act('check',advice?'시작 확인 다시 하기':'시작 확인','quiet')+
    (next?'<p>요즘 혼자 잘 풀었어요.</p><div class="compact">'+next+'</div>':'')+'</section></aside></div>'+
    '<div class="footer-actions">'+act('settings','학습·소리 설정','quiet')+act('history','학습 기록','quiet')+mapLinks(p)+'</div></main>';
}
function levelsView() {
  return '<main class="page"><div class="trail">'+act('home',names[child]+'의 숲','quiet')+'</div><div class="page-heading"><div><h1>단계 고르기</h1>'+muted('연습하고 싶은 묶음을 골라요.')+'</div></div>'+
    '<div class="group-grid">'+groups.map(([title,emoji,description,items],i)=>act('group:'+i,
      icon(emoji,'tile-icon')+'<strong>'+title+'</strong><small>'+description+'</small><span class="range">'+(i<5?items[0]+'–'+items.at(-1)+'단계':'보조 과정')+'</span>','group-card group-'+i)).join('')+'</div></main>';
}
function groupView() {
  const [title,emoji,,items]=groups[group];
  return '<main class="page"><div class="trail">'+act('levels','단계 고르기','quiet')+'</div><div class="page-heading"><h1>'+icon(emoji)+title+'</h1></div>'+
    '<div class="stage-list">'+items.map(id=>act('pick:'+id,
      '<span class="stage-index">'+(id<=14?id:icon('✦'))+'</span><strong>'+stageName(id)+'</strong>'+
      '<small class="stage-age">참고 '+ageHint(id)+'</small>'+(profile().level===id?'<span class="range">지난 단계</span>':'')+'<span class="chevron" aria-hidden="true">›</span>','stage-card')).join('')+'</div></main>';
}
function setupView(settings=false) {
  const {level,topic,mode,format}=arrangement;
  const options=stages[level][1];
  const formats=settings?['basic','understand']:topic==='bundle'?[]:['basic','understand',...variantsFor(level)];
  const showFormats=settings||formats.length>2;
  return '<main class="page"><div class="trail">'+act(settings?'home':'level-back',settings?names[child]+'의 숲':groups[group][0],'quiet')+'</div><section class="panel setup">'+
    '<p class="eyebrow"><i></i>'+(settings?names[child]+'의 설정':levelName(level))+'</p><h1>'+(settings?'입력·학습 설정':stageName(level))+'</h1>'+
    (!settings&&options.length>1?'<fieldset><legend>연습 내용</legend><div class="compact">'+options.map(key=>chip('topic',key,topicName(key),topic===key)).join('')+'</div></fieldset>':'')+
    '<fieldset><legend>답 입력</legend><div class="compact">'+Object.entries(modes).map(([key,title])=>chip('mode',key,title,mode===key)).join('')+'</div></fieldset>'+
    (showFormats?'<fieldset><legend>문제 구성</legend><div class="compact">'+formats.map(key=>chip('format',key,labels[key],format===key)).join('')+'</div></fieldset>':'')+
    (settings?'<fieldset><legend>소리와 진동</legend><div class="compact">'+
      [['music','배경음악'],['effects','효과음'],['sound','문제 읽기'],['haptics','진동']].map(([key,title])=>
        chip('toggle',key,title+(profile()[key]?' 켜짐':' 꺼짐'),profile()[key])).join('')+'</div></fieldset>':'')+
    act(settings?'settings-save':'start',settings?'설정 저장':'연습 시작','button primary')+'</section></main>';
}
function apples(n,mini=false,frame=0) {
  if (frame) return '<span class="ten-frame" role="img" aria-label="전체 '+frame+'칸 중 '+n+'칸 채움">'+Array.from({length:frame},(_,i)=>'<span aria-hidden="true">'+(i<n?'<i class="berry"></i>':'')+'</span>').join('')+'</span>';
  if (!n) return '<span class="objects empty" aria-label="0개"><span aria-hidden="true">비어 있어요</span></span>';
  if (n>15) {
    return '<span class="place-objects" role="img" aria-label="'+n+'">'+String(n).split('').map((digit,i,all)=>'<span class="place-tile"><small>'+['낱개','십','백','천'][all.length-i-1]+'</small><b>'+digit+'</b></span>').join('')+'</span>';
  }
  return '<span class="objects '+(mini?'tiny':'')+'" role="img" aria-label="열매 '+n+'개">'+Array.from({length:n},()=>'<i class="berry" aria-hidden="true"></i>').join('')+'</span>';
}
function helpMarkup(q) {
  const showBridge=q.variant==='calc' && (q.level===8||q.level===9);
  const showExchange=q.variant==='calc' && (q.level===11||q.level===12);
  return '<div class="hint"><strong>거북이의 도움</strong><span>'+q.hint+'</span>'+
    (showBridge?apples(q.a%10,true,10):'')+
    (showExchange?'<div class="hint-place">'+apples(q.a,true)+'<span>'+(q.op==='+'?'더하기':'빼기')+'</span>'+apples(q.b,true)+'</div>':'')+'</div>';
}
function questionVisual(q,mode) {
  if (q.visual) return '<div class="count-area" aria-label="문제의 열매 그림">'+q.visual.map((n,i)=>'<span class="count-group">'+apples(n,q.visual.length>2,i===0?q.frame:0)+'</span>').join('')+'</div>';
  if (!q.cards && mode!=='picture' && (q.level===1 || q.topic==='zero')) return '<div class="count-area"><span class="count-group">'+apples(q.answer)+'</span></div>';
  return '';
}
function cardMarkup(q,card,index,mode) {
  const number='<span class="option-number">'+(index+1)+'</span>';
  if (q.compare && q.level===2) return number+apples(card.quantity,true);
  if (q.compare&&mode==='picture') return number+apples(card.quantity,true);
  if (mode==='picture' && q.variant==='story') return number+icon(card.text.includes('+')?'➕':'➖','tile-icon')+'<strong>'+card.text+'</strong>';
  return number+'<strong>'+card.text+'</strong>';
}
function practiceView() {
  if(child==='older')return sheetView();
  const p=profile(), s=p.active, q=s.questions[s.index], a=s.attempt;
  const locked=a.correct;
  const mode=p.mode;
  const renderAlternatives=q.cards||mode!=='pad';
  const stateText=locked?'정답이에요!':a.wrong?'한 번 더 생각해 봐요.':'';
  const instruction=!q.cards && mode!=='picture' && (q.level===1||q.topic==='zero')?'열매가 몇 개일까요?':q.instruction;
  const headerTitle=s.kind==='check'?'시작 확인':s.kind==='review'?'오늘의 복습':stageName(s.level);
  return '<main class="page practice'+(turningPage?' page-turn':'')+'"><div class="practice-nav">'+act('home','저장하고 나가기','quiet')+
    '<div class="progress" aria-label="'+(s.index+1)+' / '+s.questions.length+' 문제"><span>'+(s.index+1)+' / '+s.questions.length+'</span><progress max="'+s.questions.length+'" value="'+(s.index+(locked?1:0))+'"></progress></div><span class="practice-title">'+headerTitle+'</span></div>'+
    '<div class="practice-grid"><div><section class="question panel"><div class="question-head"><p>'+instruction+'</p>'+
    (p.sound?act('speak','🔊','listen','aria-label="문제 읽어 주기"'):'')+'</div>'+
    (q.expression?'<div class="expression">'+q.expression+'</div>':'')+questionVisual(q,mode)+
    (a.hint?helpMarkup(q):'')+'</section>'+
    '<div class="guide">'+mascot+'<div><strong>'+stateText+'</strong>'+(!stateText?act('hint','도움 보기','quiet',locked?'disabled':''):'')+'</div>'+
    (a.wrong&&!locked?act('hint','도움 보기','quiet'):'')+
    (s.kind==='check'&&!locked?act('skip','아직 모르겠어요','quiet'):'')+'</div></div>'+
    '<section class="answers panel"><h2>'+(q.cards&&mode==='pad'?'식이나 그림의 번호를 입력해요':q.cards?'알맞은 것을 골라요':mode==='picture'?'그림으로 답하기':mode==='choice'?'답을 골라요':'답을 써요')+'</h2>'+
    (renderAlternatives?'<div class="choices '+(q.choices.length===5?'five':'')+(mode==='picture'?' picture':'')+(q.cards?' with-cards':'')+(mode==='pad'?' examples':'')+'">'+q.choices.map((n,i)=>{
      const content=q.cards?cardMarkup(q,q.cards[i],i,mode):mode==='picture'?apples(n,true):String(n);
      return mode==='pad'?'<div class="choice-card">'+content+'</div>':act('answer:'+n,content,'choice-card'+(locked&&n===q.answer?' correct':'')+(a.wrong&&n===a.answers.at(-1)?' incorrect':''),locked?'disabled':'');
    }).join('')+'</div>':'')+
    (mode==='pad'&&locked?'<output class="pad-value" aria-label="정답">'+q.answer+'</output>':'')+
    (mode==='pad'&&!locked?'<div class="pad"><output class="pad-value" aria-label="입력한 답">'+(a.draft||'&nbsp;')+'</output><div class="keys">'+
      [1,2,3,4,5,6,7,8,9,'del',0,'submit'].map(n=>act('key:'+n,n==='del'?'⌫':n==='submit'?'확인':n,'key'+(n==='submit'?' submit':''),(n==='del'?'aria-label="한 자리 지우기" ':'')+(locked||n==='submit'&&!a.draft?'disabled':''))).join('')+'</div></div>':'')+
    (locked?act('next',s.index===s.questions.length-1?'결과 보기':'다음 문제','button primary next'):'')+'</section></div>'+
    (!locked?'<div class="modes" aria-label="답 입력 바꾸기">'+Object.entries(modes).map(([id,title])=>chip('during',id,title,mode===id)).join('')+'</div>':'')+'</main>';
}
const expeditions={
  space:{title:'우주 관측소',goal:400,objects:['🌙','🪐','☄️','🛰️','🌟','🟤','🛸','👽','🚀'],names:['달','토성 · 타이탄','혜성','인공위성','별','명왕성 · 카론','UFO','외계인','우주선'],complete:'별자리가 이어졌어요!'},
  underground:{title:'땅속 탐험집',goal:600,objects:['🦴','💎','🐚'],names:['공룡 뼈','수정','조개 화석'],complete:'땅속 전시실이 완성됐어요!'}
};
function expeditionView(){
  const w=expeditions[screen],found=profile().discoveries?.[screen]??[];
  return '<main class="expedition '+screen+'"><header>'+act('home','← 하은이의 숲','button')+'<h1>'+w.title+'</h1></header>'+(screen==='space'&&found.length===w.objects.length?'<svg class="constellation" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M20 49L51 62L85 39" fill="none" stroke="#fff2b8" stroke-width=".4" stroke-dasharray="1 1"/></svg>':'')+'<div class="sky-objects">'+w.objects.map((obj,i)=>act('discover:'+i,(screen==='space'&&[1,5].includes(i)?'<span class="planet-pair">'+obj+'<i aria-hidden="true">●</i></span>':obj)+'<small>'+w.names[i]+'</small>','discovery item-'+i+(found.includes(i)?' found':''))).join('')+'</div><footer role="status">'+(found.length===w.objects.length?w.complete:'탐험할 곳을 톡 눌러요 · '+found.length+' / '+w.objects.length)+'</footer></main>';
}
function mapLinks(p) {
  const done=solvedCount(p);
  return (p.result?.giftPending?act('gift','새 선물 보기','button'):'')
    +Object.entries(expeditions).map(([id,w])=>done>=w.goal?act(id,w.title,'button'):done>=OCEAN_GOAL?'<small class="ocean-progress">'+w.title+' '+done+' / '+w.goal+'</small>':'').join('')
    +(done>=OCEAN_GOAL?act('ocean','바닷속 지도','button'):'<small class="ocean-progress">바닷속까지 '+done+' / '+OCEAN_GOAL+'문제</small>');
}
function giftView() {
  const {gift,openedOcean,meal}=profile().result;
  const [foodName,foodIcon]=turtleMeals[meal]??[];
  const name=gift?window.GardenApp.labels[gift]:foodName;
  return '<main class="gift-page"><div class="gift-sparkles" aria-hidden="true">✦　✧　✦</div>'
    +'<div class="gift-art" aria-hidden="true">'+(gift?window.GardenApp.artwork(gift,'earned-gift'):icon(foodIcon,'tg-emoji'))+'</div>'
    +'<h1>'+name+' 선물을 받았어요!</h1>'
    +(gift&&meal?'<p>'+foodIcon+' 초롱이 간식도 받았어요. '+foodName+'</p>':'')
    +(openedOcean?'<p>'+OCEAN_GOAL+'문제 달성! 바닷속 지도가 열렸어요.</p>':'')
    +'<div class="compact center">'+act(oceanKind(gift)?'ocean':'garden',oceanKind(gift)?'바닷속 가기':'정원에 놓으러 가기','button primary')
    +(openedOcean&&!oceanKind(gift)?act('ocean','바닷속 가기','button'):'')
    +act('dismiss-gift','풀이 결과 보기','button')+'</div></main>';
}
function resultView() {
  const p=profile(), r=p.result;
  if (!r) return homeView();
  const count=status=>r.items.filter(x=>x.status===status).length;
  const advice=p.checkpoint;
  const next=recommendations(p.history,r.level,r.topic);
  return '<main class="page"><div class="trail">'+act('home',names[child]+'의 숲','quiet')+'</div><section class="panel result">'+
    mascot+'<p class="eyebrow"><i></i>'+(r.kind==='check'?'시작 확인':'연습 완료')+'</p><h1>'+(r.kind==='check'?'여기서 시작해 봐요!':'끝까지 잘했어요!')+'</h1>'+
    (r.kind==='check'?'<p>덧셈은 <b>'+advice.add+'단계</b>, 뺄셈은 <b>'+advice.sub+'단계</b>부터 연습해 봐요.</p>'+
      (advice.ten?muted('10 만들기도 함께 연습해요.'):'')+(advice.unconfirmed?muted('건너뛴 문제는 아직 확인하지 않았어요.'):'')+
      '<div class="compact center">'+act('advice:add','덧셈 시작','button primary')+act('advice:sub','뺄셈 시작','button')+'</div>':
      '<div class="result-stats">'+[['independent','처음에 혼자'],['hint','도움 받고'],['retry','다시 도전']].map(([id,title])=>'<div><strong>'+count(id)+'</strong><small>'+title+'</small></div>').join('')+'</div>'+
      (r.gift?'<p>'+window.GardenApp.labels[r.gift]+' 선물을 받았어요.</p>':r.meal?'<p>'+turtleMeals[r.meal][0]+' 간식을 받았어요.</p>':'')+
      (r.openedOcean?act('ocean',OCEAN_GOAL+'문제 달성 · 바닷속 가기','button'):'')+
      (next?'<div class="compact center">'+next+'</div>':'')+
      '<div class="compact center">'+act('garden','정원 꾸미기','button primary')+act('home','내 숲으로','button')+'</div>')+'</section></main>';
}
let gardenController;
function gardenView() {
  return '<main id="garden-host" aria-label="친구들과 노는 정원" tabindex="-1"></main>';
}
function mountGarden() {
  const profileId=child, p=profile(), host=app.querySelector('#garden-host');
  const ocean=screen==='ocean';
  try {
    const {items,warnings}=prepareGardenV2(p);
    if(warnings.length) console.warn('Garden migration',warnings);
    gardenController=window.GardenApp.mountGarden(host,{
      profileId, ocean, items:items.filter(item=>oceanKind(item.kind)===ocean),
      backgroundUrl:new URL('./garden/assets/garden-background.webp',import.meta.url).href,
      effects:Boolean(p.effects), voiceEnabled:Boolean(p.sound),
      menu:turtleMeals, food:p.turtleFood,
      onFeed(kind) {
        const count=p.turtleFood?.[kind]??0;
        if(child!==profileId||!host.isConnected||count<1)return false;
        p.turtleFood[kind]--;
        if(persist())return true;
        p.turtleFood[kind]=count;
        return false;
      },
      onChange(layout) {
        if (child!==profileId||screen!==(ocean?'ocean':'garden')||!host.isConnected) return;
        const next=withGardenLayout(p,layout).gardenV2;
        const status=host.querySelector('.garden-storage-status');
        try {
          saveGardenLayout(localStorage,profileId,next);
          p.gardenV2=next;
          status.hidden=true;
        } catch(error) {
          status.textContent='정원 배치를 저장하지 못했어요. 기기의 저장 공간을 확인해 주세요.';
          status.hidden=false;
          throw error;
        }
      },
      onExit() {go('home');},
      onMap:ocean?()=>go('garden'):oceanOpen(p)?()=>go('ocean'):null,
    });
    host.insertAdjacentHTML('beforeend','<p class="garden-storage-status warning" role="alert" hidden></p>');
  } catch(error) {
    console.error('Garden could not open',error);
    host.innerHTML='<div class="page"><h1>정원을 열 수 없어요</h1><p>저장된 정원 데이터를 확인해 주세요.</p>'+act('home','내 숲으로')+'</div>';
  }
}
function historyView() {
  const p=profile();
  const last=p.history.slice(-20).reverse();
  const status={independent:'처음에 혼자',hint:'도움 받고',retry:'다시 도전',skipped:'건너뜀'};
  return '<main class="page"><div class="trail">'+act('home',names[child]+'의 숲','quiet')+'</div><h1>학습 기록</h1>'+
    (!last.length?muted('문제를 풀면 여기에 기록이 쌓여요.'):'<div class="panel history"><p>최근 '+last.length+'문제 · 전체 '+p.history.length+'문제</p>'+
    last.map(x=>'<div class="history-row"><span><strong>'+stageName(x.level)+'</strong><small>'+(x.expression||x.instruction)+' · 정답 '+x.answer+'</small></span><span>'+status[x.status]+(x.hint&&x.status!=='hint'?' · 도움':'')+(x.wrong.length?' · 오답 '+x.wrong.join(', '):'')+'</span><time>'+x.day+'</time></div>').join('')+'</div>')+'</main>';
}
const views={curriculum:curriculumView,space:expeditionView,underground:expeditionView,home:homeView,levels:levelsView,group:groupView,setup:setupView,settings:()=>setupView(true),practice:practiceView,result:resultView,gift:giftView,garden:gardenView,ocean:gardenView,history:historyView};
function notebookHome() {
  const p=profile();
  const choices=groups.map(([title,,,ids])=>'<optgroup label="'+title+'">'+ids.map(id=>'<option value="'+id+'" '+(id===p.level?'selected':'')+'>'+levelName(id)+' · '+stageName(id)+' ('+ageHint(id)+' 참고)</option>').join('')+'</optgroup>').join('');
  return '<main class="desk"><section class="bookcover"><div><small>연산 연습장</small><h1>'+names.older+'의 수학 노트</h1><p>다섯 문제씩 두 장을 풀면 새 친구를 만나요.</p><label>학습 단계<select id="notebook-stage">'+choices+'</select></label>'+act('resume',p.active?'풀던 연습 이어 하기':'연습장 펼치기','button primary')+'</div><img src="./forest.webp" alt="연못가의 거북이"></section><nav class="booknav">'+act('check','시작 확인','quiet')+act('review','오늘의 복습','quiet')+act('garden','나의 정원','quiet')+act('history','학습 기록','quiet')+mapLinks(p)+'<a class="music-credit" href="./credits.txt" target="_blank">음악 · 자료 출처</a></nav></main>';
}
function rowsFor(s) {
  if(!s.rows) s.rows=s.questions.map((q,i)=>{
    const done=s.items[i];
    return done?{...emptyAttempt(),correct:true,draft:String(q.answer),item:done}:i===s.index?{...s.attempt}:emptyAttempt();
  });
  return s.rows;
}
function sheetPrompt(q) {
  if(q.cards)return q.instruction+' '+q.cards.map((c,i)=>(i+1)+'번 '+c.text).join(' · ');
  if(q.variant==='relation')return q.instruction+' '+q.expression;
  if(q.level===16)return q.expression+' · '+q.instruction;
  if(q.level===3)return q.instruction;
  if(q.expression)return q.expression.replace(/□$/,'');
  if(q.visual)return q.visual.map(n=>'●'.repeat(n)).join('　');
  if(q.level===1||q.topic==='zero')return q.answer?'● '.repeat(q.answer):'빈 바구니의 열매 수';
  return q.instruction;
}
function sheetView(){
  const s=profile().active,rows=rowsFor(s),i=s.index,row=rows[i],q=s.questions[i],count=rows.filter(r=>r.correct).length;
  const offset=Math.floor(i/PAGE_SIZE)*PAGE_SIZE;
  const stamp=s.message || (row.correct?'참 잘했어요!':row.wrong?'다시 생각해 봐요.':'답칸을 눌러 써 봐요.');
  return '<main class="desk"><header class="sheethead"><div><small>'+names.older+'의 연산 노트</small><h1>'+stageName(s.level)+'</h1></div><label class="sheet-progress"><b>'+count+' / '+rows.length+' 완료</b><progress value="'+count+'" max="'+rows.length+'"></progress></label>'+act('home','저장하고 닫기','chip')+'</header><div class="spread'+(turningPage?' page-turn':'')+'"><section class="paper">'+s.questions.slice(offset,offset+PAGE_SIZE).map((item,j)=>{
    const n=offset+j,r=rows[n],prompt=sheetPrompt(item);
    return '<div class="sumline '+(n===i?'current':'')+'"><small>'+String(n+1).padStart(2,'0')+'</small><strong class="'+(prompt.length>17?'long':'')+'">'+prompt+'</strong>'+act('ink-row:'+n,r.draft||'　','answerbox','aria-label="'+(n+1)+'번 답 쓰기"')+'</div>';
  }).join('')+'</section><aside class="writing"><div class="stamp '+(stamp==='참 잘했어요!'?'praised':'')+'"><img src="./icon-192.png" alt="거북이"><b>'+stamp+'</b></div>'+
  (!row.correct?'<h2>'+(i+1)+'번 답 쓰기</h2><p>왼쪽 칸부터 한 자리씩 써요.</p><div class="inkboxes" style="--places:'+Math.max(2,String(q.answer).length)+'">'+Array.from({length:Math.max(2,String(q.answer).length)},()=>'<canvas class="ink-box" width="128" height="128"></canvas>').join('')+'</div><output class="ink-value" hidden>'+row.draft+'</output><div class="compact">'+act('ink-clear','다시 쓰기','chip')+act('ink-submit','답 확인','button primary',row.draft?'':'disabled')+'</div>'+act('ink-hint','도움 보기','quiet')+(row.hint?'<p>'+q.hint+'</p>':'')+(s.kind==='check'?act('ink-skip','아직 모르겠어요','quiet'):''):act('ink-next',count===rows.length?'결과 보기':'다음 문제','button primary'))+
  '</aside></div></main>';
}
function sheetAction(action,value) {
  const p=profile(),s=p.active,rows=rowsFor(s),i=s.index,r=rows[i],q=s.questions[i];
  if(action==='ink-row'){s.index=Number(value);s.message='';}
  if(action==='ink-clear'){r.strokes=[];r.draft='';s.message='';}
  if(action==='ink-hint')r.hint=true;
  if(action==='ink-submit'||action==='ink-skip'){
    if(r.correct||(!r.draft&&action==='ink-submit'))return;
    const skip=action==='ink-skip';
    if(!skip)r.answers.push(Number(r.draft));
    r.correct=skip||Number(r.draft)===q.answer;r.wrong=!r.correct;
    if(!skip)feedback(r.correct?'right':'wrong');
    s.message=skip?'다음에 다시 만나요.':r.correct?'참 잘했어요!':'다시 생각해 봐요.';
    if(r.correct){
      r.item=record(q,r.answers,r.hint,skip);
      if(s.kind!=='check')p.history.push(r.item);
      s.items=rows.filter(x=>x.item).map(x=>x.item);
      const next=rows.findIndex(x=>!x.correct);
      if(next>=0){
        turningPage=Math.floor(i/PAGE_SIZE)!==Math.floor(next/PAGE_SIZE);
        s.index=next;
      } else if(s.kind!=='check'){
        s.attempt=r;
        advance();
        return;
      }
    }else{r.strokes=[];r.draft='';}
  }
  if(action==='ink-next'){
    const next=rows.findIndex(x=>!x.correct);
    if(next<0){s.index=rows.length-1;s.attempt={...rows.at(-1),correct:true};advance();return;}
    s.index=next;s.message='';
  }
  s.attempt=rows[s.index];persist();render();
}
app.addEventListener('change',event=>{
  if(event.target.id==='notebook-stage'){
    arrangement={level:Number(event.target.value),topic:'mixed',mode:'pad',format:'basic'};
    start('practice');
  }
});


function render(focusAction) {
  gardenController?.destroy();
  gardenController=null;
  app.innerHTML=(['garden','ocean','gift','space','underground'].includes(screen)?'':header())+views[screen]()+ (warning?'<div role="alert" class="warning">'+warning+'</div>':'');
  turningPage=false;
  if(screen==='garden'||screen==='ocean')mountGarden();
  if(child==='older'&&screen==='practice')bindInk(app,rowsFor(profile().active)[profile().active.index],persist);
  if (focusAction) {
    const target=[...app.querySelectorAll('button[data-do]')].find(node=>node.dataset.do===focusAction&&!node.disabled);
    target?.focus({preventScroll:true});
  }
}
function go(page) {
  if (screen==='practice' && page!=='practice') stopNarration();
  screen=page;
  if(updateReady&&(page==='home'||page==='profiles')){location.reload();return;}
  syncMusic();
  window.scrollTo(0,0);
  render();
  const heading=app.querySelector('h1') || app.querySelector('.question');
  if (heading) {heading.tabIndex=-1;heading.focus({preventScroll:true});}
}
function openStage(level,topic) {
  const p=profile();
  group=groups.findIndex(item=>item[3].includes(level));
  const topics=stages[level][1];
  const format=variantsFor(level).includes(p.format)||p.format==='understand'?p.format:'basic';
  arrangement={level,topic:topics.includes(topic)?topic:p.level===level&&topics.includes(p.topic)?p.topic:topics[0],mode:p.mode,format};
  go('setup');
}
const emptyAttempt=()=>({answers:[],hint:false,correct:false,wrong:false,draft:''});
function start(kind) {
  const p=profile();
  const setup=kind==='practice'?arrangement:p;
  const {level,mode,format}=setup;
  const topic=stages[level][1].includes(setup.topic)?setup.topic:stages[level][1][0];
  if (p.active) {
    if (!window.confirm('풀던 연습을 새 연습으로 바꿀까요? 지금까지의 풀이 기록은 저장돼요.')) return;
    const {attempt}=p.active;
    if (!attempt.correct&&(attempt.answers.length||attempt.hint)) note(true);
    if (p.active.kind==='check') p.unfinishedCheck=p.active.items;
  }
  if (kind==='practice') Object.assign(p,{level,topic,mode,format});
  const questions=kind==='check'?adaptQuestions(assessment(child)):[];
  p.active={kind,level,topic,format,questions,index:0,attempt:emptyAttempt(),items:[],oceanAtStart:oceanOpen(p)};
  extendPractice(p);
  persist();
  go('practice');
  maybeSpeak();
}
function adaptQuestions(questions) {
  if(child==='older')for(const q of questions){
    if(q.compare){const values=q.cards.map(card=>card.quantity);q.answer=q.cards[q.answer-1].quantity;
      q.instruction=values.join(' · ')+' 중 '+(q.instruction.includes('많은')?'큰 수':'작은 수')+'를 써요.';delete q.cards;}
    else if(q.variant==='story'){q.answer=q.op==='+'?q.a+q.b:q.a-q.b;q.instruction+=q.op==='+'?' 모두 몇 개일까요?':' 몇 개 남았을까요?';delete q.cards;}
  }
  return questions;
}
function extendPractice(p) {
  const s=p.active;
  if(s.kind==='check'||s.questions.length>=REWARD_SIZE) return;
  s.oceanAtStart??=oceanOpen(p);
  // Convert an older saved worksheet before appending to preserve its answered rows.
  if(child==='older') rowsFor(s);
  while(s.questions.length<REWARD_SIZE){
    const skip=s.questions.map(q=>q.signature);
    const page=batch(s.level,s.topic,s.format??p.format,s.kind==='review'?reviewTargets(p.history):[],skip);
    const extra=adaptQuestions(page.slice(0,REWARD_SIZE-s.questions.length));
    s.questions.push(...extra);
    if(s.rows) s.rows.push(...extra.map(emptyAttempt));
  }
}
function speak(showMessage=true) {
  const p=profile(), q=p.active?.questions[p.active.index];
  if (!q||!p.sound) return;
  const synth=window.speechSynthesis;
  const localVoice=synth?.getVoices().find(voice=>voice.lang.toLowerCase().startsWith('ko')&&voice.localService);
  if (!localVoice) {
    if (showMessage) announce.textContent='이 기기에서 오프라인 한국어 음성을 찾지 못했어요. 화면의 안내를 읽어 주세요.';
    if (showMessage) showSpeechMessage();
    return;
  }
  const instruction=!q.cards&&p.mode!=='picture'&&(q.level===1||q.topic==='zero')?'열매가 몇 개일까요?':q.speech||q.instruction;
  stopNarration();
  const utterance=new SpeechSynthesisUtterance(instruction);
  utterance.voice=localVoice;
  utterance.lang='ko-KR';
  utterance.rate=0.88;
  audio.duck(true);
  utterance.onend=utterance.onerror=()=>audio.duck(false);
  synth.speak(utterance);
}
function showSpeechMessage() {
  const guide=app.querySelector('.guide strong');
  if (guide) guide.textContent=announce.textContent;
}
function maybeSpeak() {if (child==='young') speak(false);}
function note(skip=false) {
  const p=profile(), s=p.active, a=s.attempt;
  const item=record(s.questions[s.index],a.answers,a.hint,skip);
  s.items.push(item);
  if (s.kind!=='check') p.history.push(item);
}
function mark(value) {
  const p=profile(), s=p.active, a=s.attempt;
  if (a.correct) return;
  a.answers.push(Number(value));
  a.correct=Number(value)===s.questions[s.index].answer;
  a.wrong=!a.correct;
  feedback(a.correct?'right':'wrong');
  if (a.correct) note();
  else a.draft='';
  persist();
  announce.textContent=a.correct?'정답이에요!':'한 번 더 생각해 봐요.';
  render(a.correct?'next':p.mode==='pad'?'key:'+value:'answer:'+value);
}
function advance(skip=false) {
  const p=profile(), s=p.active;
  if (!s.attempt.correct&&!skip) return;
  if (skip) note(true);
  if (s.index===s.questions.length-1) {
    if (s.kind==='check') {
      p.checkpoint=assess(child,s.items);
      p.checkpoint.items=s.items;
    }
    const gift=s.kind==='check'?null:awardFriend(p,s.items);
    const meal=s.kind==='check'?null:awardMeal(p,s.items);
    const openedOcean=s.oceanAtStart===false&&oceanOpen(p);
    p.result={kind:s.kind,level:s.level,topic:s.topic,items:s.items,gift,meal,openedOcean,giftPending:Boolean(gift||meal)};
    p.active=null;
    persist();
    go(gift||meal?'gift':'result');
    return;
  }
  s.index++;
  turningPage=s.index%PAGE_SIZE===0;
  s.attempt=emptyAttempt();
  persist();
  go('practice');
  maybeSpeak();
}

app.addEventListener('click',event=>{
  const button=event.target.closest('button[data-do]');
  if (!button || button.disabled) return;
  const [action,value]=button.dataset.do.split(':');
  if (action!=='answer' && !(action==='key' && value==='submit')) feedback('tap',action==='child'?state[value]:profile());
  if (action==='install') {installPrompt?.prompt();return;}
  if (action==='profiles') {go('home');return;}
  if (action==='child') {go('home');return;}
  if (!child) return;
  const p=profile();
  if(action.startsWith('ink-')){sheetAction(action,value);return;}
  switch (action) {
    case 'home': go('home');break;
    case 'levels': go('levels');break;
    case 'group': group=Number(value);go('group');break;
    case 'level-back': go('group');break;
    case 'pick': openStage(Number(value));break;
    case 'recommend': {
      const [level,topic]=value.split('.');
      openStage(Number(level),topic);
      break;
    }
    case 'advice': openStage(p.checkpoint[value],value);break;
    case 'settings': arrangement={level:p.level,topic:p.topic,mode:p.mode,format:p.format==='basic'?'basic':'understand'};go('settings');break;
    case 'mode': case 'topic': case 'format': arrangement[action]=value;render(button.dataset.do);break;
    case 'toggle': p[value]=!p[value];persist();render(button.dataset.do);break;
    case 'music-toggle':
      p.music=!p.music;
      if (p.music) audio.unlock();
      syncMusic();
      persist();
      render(button.dataset.do);
      break;
    case 'settings-save': Object.assign(p,{mode:arrangement.mode,format:arrangement.format});persist();go('home');break;
    case 'resume':
      if (p.active) {extendPractice(p);persist();go('practice');maybeSpeak();}
      else {arrangement={level:p.level,topic:p.topic,mode:p.mode,format:p.format};start('practice');}
      break;
    case 'check':start('check');break;
    case 'review':start('review');break;
    case 'start':start('practice');break;
    case 'speak':speak();break;
    case 'during':p.mode=value;persist();render(button.dataset.do);break;
    case 'hint':
      if (!p.active.attempt.correct) {p.active.attempt.hint=true;persist();render(button.dataset.do);}
      break;
    case 'answer':mark(value);break;
    case 'skip':advance(true);break;
    case 'next':advance();break;
    case 'key':handleKey(value);break;
    case 'curriculum-practice':{
      const level=Number(value);
      if(!stages[level])break;
      const current=p.active;
      if(current&&(current.questions[current.index]?.level??current.level)===level){go('practice');break;}
      arrangement={level,topic:'mixed',mode:'pad',format:'basic'};
      start('practice');break;
    }
    case 'curriculum':go('curriculum');break;
    case 'history':go('history');break;
    case 'gift':if(p.result?.giftPending)go('gift');break;
    case 'dismiss-gift':p.result.giftPending=false;persist();go('result');break;
    case 'space':case 'underground':
      if(solvedCount(p)>=expeditions[action].goal)go(action);
      break;
    case 'discover':{
      if(!expeditions[screen])break;
      p.discoveries??={};
      const found=p.discoveries[screen]??=[];
      const index=Number(value);
      if(!found.includes(index)){found.push(index);persist();}
      render();break;
    }
    case 'ocean':
    case 'garden':
      if(action==='ocean'&&!oceanOpen(p))break;
      if(screen==='gift'){p.result.giftPending=false;persist();}
      go(action);break;
  }
});
function handleKey(value) {
  const a=profile().active?.attempt;
  if (!a||a.correct) return;
  if (value==='submit') {if (a.draft) mark(a.draft);return;}
  if (value==='del') a.draft=a.draft.slice(0,-1);
  else if (a.draft.length<4) a.draft=a.draft==='0'?value:a.draft+value;
  persist();
  render('key:'+value);
}
document.addEventListener('keydown',event=>{
  if (child==='older'||screen!=='practice'||profile().mode!=='pad'||profile().active.attempt.correct||event.ctrlKey||event.altKey||event.metaKey) return;
  if (/^\d$/.test(event.key)) {event.preventDefault();feedback('tap');handleKey(event.key);}
  else if (event.key==='Backspace') {event.preventDefault();feedback('tap');handleKey('del');}
  else if (event.key==='Enter'&&document.activeElement?.tagName!=='BUTTON') {event.preventDefault();handleKey('submit');}
});
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;render();});
window.addEventListener('appinstalled',()=>{installPrompt=null;render();});
document.addEventListener('visibilitychange',syncMusic);
let updateReady=false;
function offerUpdate() {
  if(updateReady)return;
  updateReady=true;
  if(screen==='profiles'||screen==='home'){location.reload();return;}
  const button=document.createElement('button');
  button.className='button primary app-update';
  button.textContent='새 버전 적용';
  button.addEventListener('click',()=>location.reload(),{once:true});
  document.body.appendChild(button);
}
void watchForUpdates(offerUpdate,()=>{
  offlineReady=true;
  if(screen==='profiles')render();
}).catch(()=>{offlineReady=false;});

render();
window.speechSynthesis?.getVoices();

