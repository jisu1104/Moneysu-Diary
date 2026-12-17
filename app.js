import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {initializeFirestore,persistentLocalCache,collection,doc,onSnapshot,addDoc,setDoc,deleteDoc,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {firebaseConfig} from "./firebase-config.js";
import {parseQuick} from "./quick.js";

if("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(()=>{});
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const won=n=>(n<0?"-":"")+Math.abs(Math.round(n)).toLocaleString("ko-KR")+"원";
const pad=n=>String(n).padStart(2,"0");
const todayStr=()=>{const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`};
const DOW=["일","월","화","수","목","금","토"];
const DEFAULTS={cards:["토스","카카오페이","하나"],categories:["식당","카페·디저트","장보기","배달","대중교통","택시","장거리","의류","생활·잡화","전자·디지털","게임","여가","의료","미용","선물","서류발급","기타"],incomeCategories:["급여","용돈","기타"],people:[],fields:[]};

const S={user:null,settings:{...DEFAULTS},exp:[],month:todayStr().slice(0,7),tab:"home",sel:todayStr(),f:{cards:new Set(),cats:new Set(),people:new Set(),needs:new Set(),q:""},showSav:false,showTr:false,fOpen:false,onlyRev:false,reviewShown:false,reviewMode:false};
let db,uid,unsubE,unsubS;

if(!firebaseConfig.apiKey){document.body.innerHTML='<div class="center"><h1>설정 필요</h1><p class="muted">firebase-config.js 에 Firebase 설정을 넣어 주세요.</p></div>';throw new Error("no config")}
const app=initializeApp(firebaseConfig);
const auth=getAuth(app);
db=initializeFirestore(app,{localCache:persistentLocalCache()});

$("#btnLogin").onclick=async()=>{try{await signInWithPopup(auth,new GoogleAuthProvider())}catch(e){$("#loginMsg").textContent="로그인이 안 됐어요: "+(e.code||e.message)}};
onAuthStateChanged(auth,u=>{
  if(!u){S.user=null;unsubE&&unsubE();unsubS&&unsubS();$("#app").classList.add("hidden");$("#login").classList.remove("hidden");return}
  S.user=u;uid=u.uid;$("#login").classList.add("hidden");$("#app").classList.remove("hidden");
  unsubS=onSnapshot(doc(db,"users",uid,"meta","settings"),s=>{
    if(s.exists()){const d=s.data();S.settings={cards:d.cards||DEFAULTS.cards,categories:d.categories||DEFAULTS.categories,incomeCategories:d.incomeCategories||DEFAULTS.incomeCategories,people:d.people||[],fields:d.fields||[]}}
    else setDoc(doc(db,"users",uid,"meta","settings"),DEFAULTS);
    render();
  });
  unsubE=onSnapshot(collection(db,"users",uid,"expenses"),s=>{S.exp=s.docs.map(d=>({id:d.id,...d.data()}));render();if(!S.reviewShown&&S.exp.some(needsRev)){S.reviewShown=true;openReview()}else if(S.reviewMode&&!$("#sheet").classList.contains("hidden")&&$("#sheetbox").dataset.m==="review")drawReview()});
});

// ---- calc
const recv=e=>(isInc(e)||isOth(e))?0:(e.shares||[]).filter(x=>x.received).reduce((a,x)=>a+(+x.amount||0),0);
const pend=e=>(isInc(e)||isOth(e))?0:(e.shares||[]).filter(x=>!x.received).reduce((a,x)=>a+(+x.amount||0),0);
const needsRev=e=>!!e.needsReview;
const isInc=e=>e.type==="income";
const isSav=e=>e.type==="saving";
const isTr=e=>e.type==="transfer";
const isOth=e=>isSav(e)||isTr(e);
const sav=e=>isSav(e)?(+e.amount||0):0;
const net=e=>(isInc(e)||isOth(e))?0:(+e.amount||0)-recv(e);
const inc=e=>isInc(e)?(+e.amount||0):0;
function visible(e){
  const f=S.f;
  if(isSav(e)&&!S.showSav)return false;
  if(isTr(e)&&!S.showTr)return false;
  if(S.onlyRev&&!needsRev(e))return false;
  if(f.cards.size&&!f.cards.has(e.card))return false;
  if(f.cats.size&&!f.cats.has(e.category))return false;
  if(f.needs.size&&!f.needs.has(e.need||"미정"))return false;
  if(f.people.size&&!(e.with||[]).some(p=>f.people.has(p)))return false;
  if(f.q){const t=(e.memo||"")+" "+(e.title||"")+" "+Object.values(e.extra||{}).join(" ");if(!t.toLowerCase().includes(f.q.toLowerCase()))return false}
  return true;
}
const monthList=()=>S.exp.filter(e=>(e.date||"").startsWith(S.month)&&visible(e)).sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));

// ---- render
const prevMonth=m=>{const [y,mo]=m.split("-").map(Number);const d=new Date(y,mo-2,1);return `${d.getFullYear()}-${pad(d.getMonth()+1)}`};
const short=n=>n>=10000?(Math.round(n/1000)/10).toString().replace(/\.0$/,"")+"만":n.toLocaleString("ko-KR");
const spendOf=m=>S.exp.filter(e=>(e.date||"").startsWith(m)&&!isOth(e)&&!isInc(e));
function render(){
  if(!S.user)return;
  const [y,m]=S.month.split("-");$("#monthTitle").textContent=`${y}년 ${+m}월`;
  const L=monthList();
  if(S.tab==="list"){
    const tot=L.reduce((a,e)=>a+net(e),0),totIn=L.reduce((a,e)=>a+inc(e),0),totSv=L.reduce((a,e)=>a+sav(e),0),allPend=S.exp.reduce((a,e)=>a+pend(e),0);
    $("#summary").innerHTML=`<div class="pill"><span>쓴 돈</span><b>${won(tot)}</b></div><div class="pill"><span>들어온 돈</span><b style="color:var(--ok)">${won(totIn)}</b></div><div class="pill"><span>받을 돈</span><b>${won(allPend)}</b></div>${S.showSav?`<div class="pill"><span>적금</span><b style="color:#3b6fd6">${won(totSv)}</b></div>`:""}`;
  }else $("#summary").innerHTML="";
  const navTab=S.tab==="settle"?"home":S.tab;
  document.querySelectorAll("#tabs button").forEach(b=>b.classList.toggle("on",b.dataset.t===navTab));
  renderFilters();
  ({home:renderHome,list:renderList,cal:renderCal,stats:renderStats,settle:renderSettle,set:renderSet})[S.tab](L);
  const nr=S.exp.filter(needsRev).length;
  if(S.tab==="list"&&nr){$("#view").insertAdjacentHTML("afterbegin",`<button class="card" id="revBanner" style="width:100%;text-align:left;background:#fff6e5"><b>확인이 필요한 내역 ${nr}건</b><br><span class="muted">눌러서 하나씩 확인해요 ›</span></button>`);$("#revBanner").onclick=openReview}
  if(S.tab==="settle"){$("#view").insertAdjacentHTML("afterbegin",'<button class="ghost" id="back" style="margin-bottom:8px">‹ 홈</button>');$("#back").onclick=()=>{S.tab="home";render()}}
}
function renderHome(){
  const ex=spendOf(S.month),tot=ex.reduce((a,e)=>a+net(e),0);
  const ptot=spendOf(prevMonth(S.month)).reduce((a,e)=>a+net(e),0);
  const cmp=ptot>0?`지난달보다 ${Math.round(Math.abs(tot-ptot)/ptot*100)}% ${tot>=ptot?"많아요":"적어요"}`:"지난달 기록이 없어요";
  const g=group(ex,"category","항목 미정");const top=g.slice(0,4),rest=g.slice(4).reduce((a,x)=>a+x[1],0);if(rest>0)top.push(["나머지",rest]);
  const col=["#3182f6","#6aa5ff","#a9c9ff","#cfe0ff","#e3e8ef"];
  const sum=top.reduce((a,x)=>a+x[1],0)||1;
  const bar=top.length?`<div class="stack">${top.map((x,i)=>`<i style="flex:${x[1]};background:${col[i]}"></i>`).join("")}</div><div class="legend">${top.map((x,i)=>`<span><u style="background:${col[i]}"></u>${esc(x[0])} ${Math.round(x[1]/sum*100)}%</span>`).join("")}</div>`:'<div class="muted">이 달 기록이 없어요</div>';
  const nd=k=>ex.filter(e=>(e.need||"미정")===k).reduce((a,e)=>a+net(e),0);
  const allPend=S.exp.reduce((a,e)=>a+pend(e),0),nr=S.exp.filter(needsRev).length;
  const recent=ex.slice().sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)).slice(0,6);
  $("#view").innerHTML=`<div class="hero"><div class="m">${+S.month.slice(5)}월에 쓴 돈</div><div class="big">${won(tot)}</div><div class="m">${cmp}</div></div>
  <div class="card">${bar}</div>
  <div class="trio"><div class="card"><span class="m">필수</span><b>${won(nd("필수"))}</b></div><div class="card"><span class="m">선택</span><b>${won(nd("선택"))}</b></div><div class="card"><span class="m">미정</span><b>${won(nd("미정"))}</b></div></div>
  ${allPend>0?`<button class="card link" id="goSettle"><span>받을 돈 <b>${won(allPend)}</b></span><span class="m">›</span></button>`:""}
  ${nr>0?`<button class="card link warnc" id="goRev"><span>확인이 필요한 내역 <b>${nr}건</b></span><span class="m">›</span></button>`:""}
  <div class="day"><span>최근 내역</span><button class="m" id="goList">전체 보기 ›</button></div>
  <div class="grp">${recent.map(itemHTML).join("")||'<div class="empty">아래 입력줄에 적어 보세요</div>'}</div>`;
  if($("#goSettle"))$("#goSettle").onclick=()=>{S.tab="settle";render()};
  if($("#goRev"))$("#goRev").onclick=openReview;
  $("#goList").onclick=()=>{S.tab="list";render()};
  document.querySelectorAll(".item").forEach(el=>el.onclick=()=>openSheet(S.exp.find(x=>x.id===el.dataset.id)));
}
function renderCal(){
  const [y,m]=S.month.split("-").map(Number);const dim=new Date(y,m,0).getDate(),lead=new Date(y,m-1,1).getDay();
  const ex=spendOf(S.month),by={};ex.forEach(e=>by[e.date]=(by[e.date]||0)+net(e));
  if(!S.sel.startsWith(S.month))S.sel=todayStr().startsWith(S.month)?todayStr():`${S.month}-01`;
  let cells=["일","월","화","수","목","금","토"].map((w,i)=>`<div class="wd ${i==0?"sun":i==6?"sat":""}">${w}</div>`).join("")+'<div></div>'.repeat(lead);
  for(let d=1;d<=dim;d++){const ds=`${S.month}-${pad(d)}`,dow=(lead+d-1)%7;
    cells+=`<button class="cell ${ds===S.sel?"sel":""} ${ds===todayStr()?"today":""} ${dow==0?"sun":dow==6?"sat":""}" data-d="${ds}"><span>${d}</span><i>${by[ds]?short(by[ds]):""}</i></button>`}
  const dl=S.exp.filter(e=>e.date===S.sel&&!(isSav(e)&&!S.showSav)&&!(isTr(e)&&!S.showTr)).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
  const dsum=dl.reduce((a,e)=>a+net(e),0);
  $("#view").innerHTML=`<div class="card cal">${cells}</div><div class="day"><span>${+S.sel.slice(5,7)}월 ${+S.sel.slice(8)}일</span><b>${won(dsum)}</b></div>`+(dl.length?`<div class="grp">${dl.map(itemHTML).join("")}</div>`:'<div class="empty" style="padding:18px 0">이날은 기록이 없어요</div>')+`<button class="ghost" id="addDay" style="margin-top:10px;width:100%">이 날에 추가</button>`;
  document.querySelectorAll(".cell").forEach(c=>c.onclick=()=>{S.sel=c.dataset.d;render()});
  document.querySelectorAll(".item").forEach(el=>el.onclick=()=>openSheet(S.exp.find(x=>x.id===el.dataset.id)));
  $("#addDay").onclick=()=>openSheet({type:"expense",date:S.sel,amount:"",card:S.settings.cards[0]||"",category:"",title:"",memo:"",with:[],extra:{},shares:[]});
}
function chips(label,arr,set,key){
  if(!arr.length)return"";
  return `<div class="chips"><span class="chip lbl">${label}</span>${arr.map(x=>`<button class="chip ${set.has(x)?"on":""}" data-k="${key}" data-v="${esc(x)}">${esc(x)}</button>`).join("")}</div>`;
}
function renderFilters(){
  const box=$("#filters");
  if(!(S.tab==="list"||S.tab==="stats")){box.innerHTML="";return}
  const n=S.f.cards.size+S.f.cats.size+S.f.people.size+S.f.needs.size+(S.f.q?1:0)+(S.showSav?1:0)+(S.showTr?1:0)+(S.onlyRev?1:0);
  const top=`<div class="row"><input id="q" placeholder="메모·가게 검색" value="${esc(S.f.q)}"><button class="ghost" id="tf" style="white-space:nowrap">필터${n?" "+n:""} ${S.fOpen?"▴":"▾"}</button></div>`;
  box.innerHTML=top+(S.fOpen?chips("카드",S.settings.cards,S.f.cards,"cards")+chips("항목",[...S.settings.categories,...S.settings.incomeCategories.filter(x=>!S.settings.categories.includes(x))],S.f.cats,"cats")+chips("필요도",["필수","선택","미정"],S.f.needs,"needs")+chips("누구와",S.settings.people,S.f.people,"people")+`<div class="chips"><span class="chip lbl">표시</span><button class="chip ${S.showSav?"on":""}" id="tsv">적금 보기</button><button class="chip ${S.showTr?"on":""}" id="ttr">이동 보기</button><button class="chip ${S.onlyRev?"on":""}" id="trv">확인 필요만</button></div>`:"");
  $("#tf").onclick=()=>{S.fOpen=!S.fOpen;render()};
  box.querySelectorAll(".chip[data-k]").forEach(b=>b.onclick=()=>{const s=S.f[b.dataset.k];s.has(b.dataset.v)?s.delete(b.dataset.v):s.add(b.dataset.v);render()});
  if($("#tsv"))$("#tsv").onclick=()=>{S.showSav=!S.showSav;render()};
  if($("#ttr"))$("#ttr").onclick=()=>{S.showTr=!S.showTr;render()};
  if($("#trv"))$("#trv").onclick=()=>{S.onlyRev=!S.onlyRev;render()};
  $("#q").oninput=ev=>{S.f.q=ev.target.value;clearTimeout(window._qt);window._qt=setTimeout(()=>{render();const q=$("#q");q.focus();q.setSelectionRange(q.value.length,q.value.length)},250)};
}
function itemHTML(e){
  const h=itemHTML0(e);return needsRev(e)?h.replace('<div class="t">','<div class="t"><span class="badge" style="margin:0 6px 0 0">확인 필요</span>'):h;
}
function itemHTML0(e){
  if(isTr(e)){return `<div class="item" data-id="${e.id}"><div class="l"><div class="t">${esc(e.title||"내 돈 이동")}<span class="badge" style="background:#eceff3;color:#6b7684">이동</span></div><div class="s">${[e.card,e.memo].filter(Boolean).map(esc).join(" · ")}</div></div><div class="r"><b style="color:#6b7684">${won(e.amount)}</b></div></div>`}
  if(isSav(e)){return `<div class="item" data-id="${e.id}"><div class="l"><div class="t">${esc(e.title||"적금")}<span class="badge" style="background:#dde8fb;color:#3b6fd6">적금</span></div><div class="s">${[e.card,e.memo].filter(Boolean).map(esc).join(" · ")}</div></div><div class="r"><b style="color:#3b6fd6">${won(e.amount)}</b></div></div>`}
  if(isInc(e)){const sub=[e.category,e.memo].filter(Boolean).map(esc).join(" · ");
    return `<div class="item" data-id="${e.id}"><div class="l"><div class="t">${esc(e.title||e.category||"입금")}<span class="badge ok">입금</span></div><div class="s">${sub}</div></div><div class="r"><b style="color:var(--ok)">+${won(e.amount)}</b></div></div>`}
  const r=recv(e),p=pend(e);
  const badge=(e.shares||[]).length?(p>0?`<span class="badge">정산 ${won(p)} 남음</span>`:`<span class="badge ok">정산 완료</span>`):"";
  const sub=[e.title?e.category:"",e.card,(e.with||[]).length?e.with.join(", "):"",e.need,e.memo].filter(Boolean).map(esc).join(" · ");
  return `<div class="item" data-id="${e.id}"><div class="l"><div class="t">${esc(e.title||e.category||"기타")}${badge}</div><div class="s">${sub}</div></div>
  <div class="r"><b>${won(net(e))}</b>${r>0?`<small>결제 ${won(e.amount)}</small>`:""}</div></div>`;
}
function renderList(L){
  if(!L.length){$("#view").innerHTML='<div class="empty">내역이 없어요.<br>아래 입력줄에 적어 보세요.</div>';return}
  const g={};L.forEach(e=>(g[e.date]??=[]).push(e));
  $("#view").innerHTML=Object.keys(g).sort().reverse().map(d=>{
    const dt=new Date(d+"T00:00:00");const sum=g[d].reduce((a,e)=>a+net(e),0),si=g[d].reduce((a,e)=>a+inc(e),0),sv=g[d].reduce((a,e)=>a+sav(e),0);
    return `<div class="day"><span>${+d.slice(5,7)}월 ${+d.slice(8)}일 (${DOW[dt.getDay()]})</span><b>${won(sum)}${si?` <span style="color:var(--ok);font-size:14px">+${won(si)}</span>`:""}${sv?` <span style="color:#3b6fd6;font-size:14px">적금 ${won(sv)}</span>`:""}</b></div>`+'<div class="grp">'+g[d].map(itemHTML).join("")+'</div>';
  }).join("");
  document.querySelectorAll(".item").forEach(el=>el.onclick=()=>openSheet(S.exp.find(x=>x.id===el.dataset.id)));
}
function group(L,key,fb="기타"){const m={};L.forEach(e=>{const k=e[key]||fb;m[k]=(m[k]||0)+net(e)});return Object.entries(m).sort((a,b)=>b[1]-a[1])}
function group2(L){const m={};L.forEach(e=>{const k=e.category||"기타";m[k]=(m[k]||0)+inc(e)});return Object.entries(m).sort((a,b)=>b[1]-a[1])}
function renderStats(L0){
  const Lin=L0.filter(isInc),L=L0.filter(e=>!isInc(e)&&!isOth(e));
  if(!L.length&&!Lin.length){$("#view").innerHTML='<div class="empty">이 달 데이터가 없어요.</div>';return}
  const tot=L.reduce((a,e)=>a+net(e),0)||1;
  const block=(title,rows)=>{const mx=Math.max(...rows.map(r=>r[1]),1);return `<div class="card"><h4>${title}</h4>${rows.map(([k,v])=>`<div style="margin-bottom:10px"><div class="kv" style="padding:0"><span>${esc(k)}</span><b>${won(v)} <span class="muted">${Math.round(v/tot*100)}%</span></b></div><div class="bar" style="width:${Math.max(2,v/mx*100)}%"></div></div>`).join("")}</div>`};
  const days=new Set(L.map(e=>e.date)).size||1;
  $("#view").innerHTML=`<div class="card"><div class="kv"><span>합계</span><b>${won(tot)}</b></div><div class="kv"><span>쓴 날 하루 평균</span><b>${won(tot/days)}</b></div><div class="kv"><span>건수</span><b>${L.length}건</b></div></div>`+block("항목별",group(L,"category"))+block("필요도별",group(L,"need","미정"))+block("카드별",group(L,"card"))+(Lin.length?`<div class="card"><h4>들어온 돈</h4>${group2(Lin).map(([k,v])=>`<div class="kv"><span>${esc(k)}</span><b style="color:var(--ok)">+${won(v)}</b></div>`).join("")}</div>`:"");
}
function renderSettle(){
  const open=S.exp.filter(e=>pend(e)>0);
  if(!open.length){$("#view").innerHTML='<div class="empty">받을 돈이 없어요 🎉</div>';return}
  const by={};open.forEach(e=>(e.shares||[]).forEach((s,i)=>{if(!s.received)(by[s.name]??=[]).push({e,i,s})}));
  $("#view").innerHTML=Object.entries(by).map(([name,rows])=>{
    const sum=rows.reduce((a,r)=>a+(+r.s.amount||0),0);
    return `<div class="card"><h4>${esc(name)} <span style="float:right">${won(sum)}</span></h4>`+rows.sort((a,b)=>a.e.date.localeCompare(b.e.date)).map(r=>`<div class="kv"><span>${r.e.date.slice(5).replace("-","/")} ${esc(r.e.title||r.e.category||"")}<br><span class="muted">${esc(r.e.memo||"")}</span></span><span style="text-align:right"><b>${won(r.s.amount)}</b><br><button class="chip" data-r="${r.e.id}:${r.i}">받았어요</button></span></div>`).join("")+`</div>`;
  }).join("");
  document.querySelectorAll("[data-r]").forEach(b=>b.onclick=async()=>{
    const [id,i]=b.dataset.r.split(":");const e=S.exp.find(x=>x.id===id);const sh=e.shares.map((s,k)=>k==i?{...s,received:true,receivedDate:todayStr()}:s);
    await setDoc(doc(db,"users",uid,"expenses",id),{shares:sh},{merge:true});toast("정산 완료로 바꿨어요");
  });
}
function listEditor(title,key){
  const arr=S.settings[key];
  return `<div class="card"><h4>${title}</h4><div class="chips" style="flex-wrap:wrap">${arr.map((x,i)=>`<button class="chip" data-del="${key}:${i}">${esc(x)} ✕</button>`).join("")||'<span class="muted">없음</span>'}</div><div class="row" style="margin-top:10px"><input id="add_${key}" placeholder="추가"><button class="ghost" data-add="${key}">추가</button></div></div>`;
}
function renderSet(){
  $("#view").innerHTML=listEditor("카드","cards")+listEditor("항목(분류)","categories")+listEditor("입금 항목","incomeCategories")+listEditor("함께한 사람","people")+listEditor("추가 입력칸 (예: 장소, 목적)","fields")+
  `<div class="card"><div class="kv"><span>${esc(S.user.email||"")}</span><button class="ghost danger" id="out">로그아웃</button></div><button class="ghost" id="csv" style="margin-top:8px">CSV로 내려받기</button></div>`;
  const save=o=>setDoc(doc(db,"users",uid,"meta","settings"),{...S.settings,...o});
  document.querySelectorAll("[data-add]").forEach(b=>b.onclick=()=>{const k=b.dataset.add,v=$("#add_"+k).value.trim();if(v&&!S.settings[k].includes(v))save({[k]:[...S.settings[k],v]})});
  document.querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>{const [k,i]=b.dataset.del.split(":");if(confirm(`"${S.settings[k][i]}" 을(를) 목록에서 뺄까요? (기존 내역은 그대로예요)`))save({[k]:S.settings[k].filter((_,j)=>j!=i)})});
  $("#out").onclick=()=>signOut(auth);
  $("#csv").onclick=()=>{
    const rows=[["구분","날짜","제목","금액","정산받은돈","실제지출","카드","항목","누구와","메모"],...S.exp.sort((a,b)=>a.date.localeCompare(b.date)).map(e=>[isInc(e)?"입금":isSav(e)?"적금":isTr(e)?"이동":"지출",e.date,e.title||"",e.amount,recv(e),net(e),e.card||"",e.category||"",(e.with||[]).join("/"),e.memo||""])];
    const t="\ufeff"+rows.map(r=>r.map(c=>`"${String(c).replace(/"/g,'""')}"`).join(",")).join("\n");
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([t],{type:"text/csv"}));a.download="가계부.csv";a.click();
  };
}

// ---- review
function openReview(){S.reviewMode=true;drawReview();$("#sheet").classList.remove("hidden")}
function drawReview(){
  const L=S.exp.filter(needsRev).sort((a,b)=>a.date.localeCompare(b.date));
  const box=$("#sheetbox");box.dataset.m="review";
  if(!L.length){S.reviewMode=false;box.innerHTML='<h3>다 확인했어요 🎉</h3><button class="primary" id="rvClose" style="width:100%">닫기</button>';$("#rvClose").onclick=closeSheet;return}
  box.innerHTML=`<h3>확인이 필요한 내역 ${L.length}건</h3><p class="muted" style="margin-top:-6px">에이전트가 확신하지 못해서 표시했어요. 고치거나 "맞아요"를 눌러 주세요.</p>`+L.map(e=>`<div class="card"><div class="kv" style="padding:0"><b>${esc(e.title||e.category||"")}</b><b>${isInc(e)?"+":""}${won(e.amount)}</b></div><div class="muted">${e.date.slice(5).replace("-","/")} · ${esc(e.card||"")} · ${esc(e.category||"항목 없음")}${isSav(e)?" · 적금":""}${isTr(e)?" · 이동":""}</div><div style="margin:6px 0;color:var(--warn)">${esc(e.reviewNote||"확인이 필요해요")}</div><div class="row"><button class="ghost" data-fix="${e.id}" style="flex:1">고치기</button><button class="primary" data-ok="${e.id}" style="flex:1;padding:10px">맞아요</button></div></div>`).join("")+'<button class="ghost" id="rvClose" style="width:100%">나중에 할게요</button>';
  box.querySelectorAll("[data-fix]").forEach(b=>b.onclick=()=>openSheet(S.exp.find(x=>x.id===b.dataset.fix)));
  box.querySelectorAll("[data-ok]").forEach(b=>b.onclick=async()=>{await setDoc(doc(db,"users",uid,"expenses",b.dataset.ok),{needsReview:false,reviewNote:""},{merge:true})});
  $("#rvClose").onclick=()=>{S.reviewMode=false;closeSheet()};
}
// ---- sheet
let draft;
function sel(id,arr,val){return `<select id="${id}"><option value="">선택</option>${arr.map(x=>`<option ${x===val?"selected":""}>${esc(x)}</option>`).join("")}${val&&!arr.includes(val)?`<option selected>${esc(val)}</option>`:""}</select>`}
function openSheet(e){
  $("#sheetbox").dataset.m="edit";draft=e?JSON.parse(JSON.stringify(e)):{type:"expense",date:todayStr(),amount:"",card:S.settings.cards[0]||"",category:"",title:"",memo:"",with:[],extra:{},shares:[]};
  drawSheet();$("#sheet").classList.remove("hidden");
}
function drawSheet(){
  const d=draft,st=S.settings;
  const people=[...new Set([...st.people,...(d.with||[])])];
  const I=d.type==="income",V=d.type==="saving",T=d.type==="transfer";
  $("#sheetbox").innerHTML=`<div class="grab"></div>
  ${d.needsReview?`<div class="card" style="background:#fff6e5;border-color:#f0c27a"><b>확인 필요</b><div>${esc(d.reviewNote||"")}</div><button class="ghost" id="okRev" style="margin-top:8px">이대로 맞아요</button></div>`:""}
  <div class="chips" style="margin-bottom:12px"><button class="chip ${I||V||T?"":"on"}" id="tE">지출</button><button class="chip ${I?"on":""}" id="tI">입금</button><button class="chip ${V?"on":""}" id="tV">적금</button><button class="chip ${T?"on":""}" id="tT">이동</button></div>
  <div class="amt"><input type="number" inputmode="numeric" id="fa" value="${d.amount}" placeholder="0"><span>원</span></div>
  <div class="f"><input id="ft" value="${esc(d.title)}" placeholder="${I?"누구에게서 / 무엇":"어디서 / 무엇 (예: 치킨집)"}"></div>
  <div class="f"><label>날짜</label><input type="date" id="fd" value="${d.date}"></div>
  ${I?"":`<div class="f"><label>카드</label><div class="chips wrap">${st.cards.map(c=>`<button class="chip ${d.card===c?"on":""}" data-card="${esc(c)}">${esc(c)}</button>`).join("")}</div></div>`}
  ${V||T?"":`<div class="f"><label>항목</label><div class="chips wrap">${(I?st.incomeCategories:st.categories).map(c=>`<button class="chip ${d.category===c?"on":""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("")}</div></div>`}
  ${I||V||T?"":`<div class="f"><label>필요도</label><div class="chips wrap">${["필수","선택"].map(n=>`<button class="chip ${d.need===n?"on":""}" data-need="${n}">${n}</button>`).join("")}</div></div>`}
  <details class="more" ${(d.with||[]).length||d.memo||(d.shares||[]).length||Object.keys(d.extra||{}).length?"open":""}><summary>메모 · 누구와 · 정산</summary>
  ${I||V||T?"":`<div class="f"><label>누구와</label><div class="chips" style="flex-wrap:wrap">${people.map(p=>`<button class="chip ${d.with.includes(p)?"on":""}" data-p="${esc(p)}">${esc(p)}</button>`).join("")}</div><div class="row" style="margin-top:8px"><input id="np" placeholder="새 사람 이름"><button class="ghost" id="addp">추가</button></div></div>`}
  <div class="f"><label>메모</label><textarea id="fm" rows="2">${esc(d.memo)}</textarea></div>
  ${st.fields.map(k=>`<div class="f"><label>${esc(k)}</label><input data-x="${esc(k)}" value="${esc(d.extra?.[k]||"")}"></div>`).join("")}
  ${I||V||T?"":`<div class="f"><label>정산 (내가 결제하고 받을 돈)</label>
    ${(d.shares||[]).map((s,i)=>`<div class="row" style="margin-bottom:6px"><input data-sn="${i}" value="${esc(s.name)}" placeholder="이름" style="flex:1.2"><input data-sa="${i}" type="number" inputmode="numeric" value="${s.amount}" placeholder="금액" style="flex:1"><label style="white-space:nowrap"><input type="checkbox" data-sr="${i}" ${s.received?"checked":""} style="width:auto"> 받음</label><button data-sx="${i}">✕</button></div>`).join("")}
    <div class="row"><button class="ghost" id="adds">＋ 받을 사람 추가</button><button class="ghost" id="split">N빵 나누기</button></div>
  </div>`}
  </details>
  <div class="row" style="margin-top:16px"><button class="primary" id="save" style="flex:1">저장</button>${d.id?'<button class="ghost danger" id="del">삭제</button>':""}<button class="ghost" id="cancel">닫기</button></div>`;
  const sync=()=>{d.date=$("#fd").value;d.amount=$("#fa").value;d.title=$("#ft").value.trim();d.memo=$("#fm").value.trim();
    d.extra={};document.querySelectorAll("[data-x]").forEach(i=>{if(i.value.trim())d.extra[i.dataset.x]=i.value.trim()});
    document.querySelectorAll("[data-sn]").forEach(i=>d.shares[+i.dataset.sn].name=i.value.trim());
    document.querySelectorAll("[data-sa]").forEach(i=>d.shares[+i.dataset.sa].amount=i.value);
    document.querySelectorAll("[data-sr]").forEach(i=>{const s=d.shares[+i.dataset.sr];if(i.checked&&!s.received)s.receivedDate=todayStr();s.received=i.checked})};
  $("#tE").onclick=()=>{sync();d.type="expense";d.category="";drawSheet()};
  $("#tT").onclick=()=>{sync();d.type="transfer";d.category="이동";d.with=[];d.shares=[];drawSheet()};
  $("#tV").onclick=()=>{sync();d.type="saving";d.category="적금";d.with=[];d.shares=[];drawSheet()};
  $("#tI").onclick=()=>{sync();d.type="income";d.category="";d.card="";d.with=[];d.shares=[];drawSheet()};
  document.querySelectorAll("[data-card]").forEach(b=>b.onclick=()=>{sync();d.card=d.card===b.dataset.card?"":b.dataset.card;drawSheet()});
  document.querySelectorAll("[data-cat]").forEach(b=>b.onclick=()=>{sync();d.category=d.category===b.dataset.cat?"":b.dataset.cat;drawSheet()});
  document.querySelectorAll("[data-need]").forEach(b=>b.onclick=()=>{sync();d.need=d.need===b.dataset.need?"":b.dataset.need;drawSheet()});
  document.querySelectorAll("[data-p]").forEach(b=>b.onclick=()=>{sync();const p=b.dataset.p;d.with=d.with.includes(p)?d.with.filter(x=>x!==p):[...d.with,p];drawSheet()});
  if($("#addp"))$("#addp").onclick=async()=>{sync();const v=$("#np").value.trim();if(!v)return;if(!d.with.includes(v))d.with.push(v);if(!st.people.includes(v))await setDoc(doc(db,"users",uid,"meta","settings"),{...st,people:[...st.people,v]});drawSheet()};
  if($("#adds"))$("#adds").onclick=()=>{sync();d.shares.push({name:"",amount:"",received:false});drawSheet()};
  if($("#split"))$("#split").onclick=()=>{sync();const others=d.with.length?d.with:d.shares.map(s=>s.name).filter(Boolean);const n=others.length+1;const tot=+d.amount;if(!others.length||!tot){toast("금액과 '누구와'를 먼저 정해요");return}
    const each=Math.round(tot/n);const old=Object.fromEntries(d.shares.map(s=>[s.name,s]));
    d.shares=others.map(p=>({name:p,amount:each,received:!!old[p]?.received,receivedDate:old[p]?.receivedDate||null}));drawSheet();toast(`1인당 ${won(each)} (나 포함 ${n}명)`)};
  document.querySelectorAll("[data-sx]").forEach(b=>b.onclick=()=>{sync();d.shares.splice(+b.dataset.sx,1);drawSheet()});
  $("#cancel").onclick=()=>{S.reviewMode&&S.exp.some(needsRev)?drawReview():closeSheet()};
  if($("#okRev"))$("#okRev").onclick=async()=>{await setDoc(doc(db,"users",uid,"expenses",d.id),{needsReview:false,reviewNote:""},{merge:true});S.reviewMode&&S.exp.some(x=>needsRev(x)&&x.id!==d.id)?drawReview():closeSheet()};
  if($("#del"))$("#del").onclick=async()=>{if(confirm("이 내역을 삭제할까요?")){await deleteDoc(doc(db,"users",uid,"expenses",d.id));closeSheet();toast("삭제했어요")}};
  $("#save").onclick=async()=>{sync();
    if(!d.date||!(+d.amount>0)){toast("날짜와 금액을 확인해요");return}
    const shares=(d.shares||[]).filter(s=>s.name&&+s.amount>0).map(s=>({name:s.name,amount:+s.amount,received:!!s.received,receivedDate:s.receivedDate||null}));
    const data={type:d.type==="income"?"income":d.type==="saving"?"saving":d.type==="transfer"?"transfer":"expense",date:d.date,amount:+d.amount,title:d.title||"",card:d.card||"",category:d.category||"",memo:d.memo||"",with:d.with||[],extra:d.extra||{},shares,need:d.need||"",source:d.source||"app",needsReview:false,reviewNote:""};
    if(d.id)await setDoc(doc(db,"users",uid,"expenses",d.id),data,{merge:true});
    else await addDoc(collection(db,"users",uid,"expenses"),{...data,createdAt:serverTimestamp()});
    S.month=d.date.slice(0,7);toast("저장했어요");render();if(S.reviewMode&&S.exp.some(x=>needsRev(x)&&x.id!==d.id))drawReview();else closeSheet();
  };
}
function closeSheet(){S.reviewMode=false;$("#sheet").classList.add("hidden")}
$("#sheet").onclick=ev=>{if(ev.target.id==="sheet")closeSheet()};
const qctx=()=>({today:new Date(),cards:S.settings.cards,people:S.settings.people,history:S.exp.filter(e=>!isInc(e)&&!isOth(e)&&e.category&&e.title&&!e.needsReview).map(e=>({title:e.title,category:e.category}))});
let qBusy=false;
function quickSend(){
  if(qBusy)return;const raw=$("#qin").value.trim();if(!raw)return;
  const r=parseQuick(raw,qctx());
  if(!r.amount){openSheet({type:"expense",date:r.date,amount:"",card:r.card,category:r.category,title:r.title||raw,memo:"",with:r.with,extra:{},shares:[]});toast("금액을 못 읽었어요. 금액을 넣어 주세요");return}
  qBusy=true;
  const data={type:"expense",date:r.date,amount:r.amount,title:r.title,card:r.card,category:r.category,memo:"",with:r.with,extra:{},shares:[],need:"",source:"app-quick",needsReview:!r.category,reviewNote:r.category?"":"항목을 못 정했어요",quickText:raw};
  const ref=doc(collection(db,"users",uid,"expenses"));
  setDoc(ref,{...data,createdAt:serverTimestamp()}).catch(()=>toast("저장이 안 됐어요"));
  $("#qin").value="";S.month=r.date.slice(0,7);S.sel=r.date;render();
  toast(`${r.title||"(이름 없음)"} ${won(r.amount)} · ${r.card}${r.cardGuessed?"(기본)":""} · ${r.category||"항목 미정"} · ${+r.date.slice(5,7)}/${+r.date.slice(8)}`,{label:"고치기",fn:()=>openSheet({id:ref.id,...data})});
  qBusy=false;
}
$("#qsend").onclick=quickSend;
$("#qin").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing)quickSend()});
$("#qplus").onclick=()=>{const raw=$("#qin").value.trim();if(!raw){openSheet();return}const r=parseQuick(raw,qctx());openSheet({type:"expense",date:r.date,amount:r.amount||"",card:r.card,category:r.category,title:r.title||raw,memo:"",with:r.with,extra:{},shares:[]});$("#qin").value=""};
$("#prev").onclick=()=>shift(-1);$("#next").onclick=()=>shift(1);
function shift(n){const [y,m]=S.month.split("-").map(Number);const d=new Date(y,m-1+n,1);S.month=`${d.getFullYear()}-${pad(d.getMonth()+1)}`;render()}
document.querySelectorAll("#tabs button").forEach(b=>b.onclick=()=>{S.tab=b.dataset.t;render()});
function toast(t,act){const e=$("#toast");e.textContent=t;if(act){const b=document.createElement("button");b.textContent=act.label;b.onclick=()=>{e.classList.add("hidden");act.fn()};e.appendChild(b)}e.classList.remove("hidden");clearTimeout(window._tt);window._tt=setTimeout(()=>e.classList.add("hidden"),act?7000:2200)}
