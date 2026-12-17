// 입력줄 문장 해석(규칙 기반). 예: "어제 치킨 3만원 토스 서연이랑"
const pad=n=>String(n).padStart(2,"0");
const fmt=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const rx=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
export const KW=[
["배달",["배민","요기요","쿠팡이츠","배달"]],
["택시",["택시","카카오t","타다","우티"]],
["장거리",["ktx","srt","기차","고속버스","시외버스","비행기","항공","코레일"]],
["대중교통",["지하철","버스","교통카드","티머니","환승"]],
["카페·디저트",["카페","커피","스타벅스","스벅","이디야","메가커피","컴포즈","빽다방","아메리카노","라떼","케이크","베이커리","빵","아이스크림","디저트","마카롱","성심당","와플","도넛","쿠키"]],
["장보기",["편의점","gs25","씨유","세븐일레븐","이마트","홈플러스","마트","장보기","과일","채소","정육"]],
["게임",["스팀","steam","게임","플스","닌텐도","플레이스테이션","발로란트"]],
["여가",["pc방","피씨방","영화","노래방","볼링","오락실","보드게임","전시","방탈출","당구","놀이공원","클라이밍","메가박스","cgv","롯데시네마"]],
["전자·디지털",["충전기","이어폰","케이블","키보드","마우스","아이패드","폰케이스","보조배터리","에어팟","노트북","모니터"]],
["의류",["옷","티셔츠","셔츠","바지","신발","자켓","재킷","코트","원피스","무신사","청바지","양말","속옷"]],
["생활·잡화",["다이소","생활용품","휴지","세제","잡화","올리브영","문구","화장품","샴푸","수건","가방","우산"]],
["미용",["미용실","파마","염색","커트","헤어","네일","피부관리","왁싱","두피"]],
["의료",["병원","약국","치과","의원","피부과","정형외과","내과","안과","한의원","진료"]],
["선물",["선물","기프트","기프티콘","꽃"]],
["서류발급",["증명서","등본","초본","서류","발급"]],
["식당",["치킨","밥","국밥","고기","삼겹","파스타","피자","닭갈비","초밥","스시","라멘","족발","보쌈","횟집","식당","점심","저녁","아침","분식","떡볶이","짜장","짬뽕","김밥","햄버거","버거","국수","냉면","찌개","곱창","술집","맥주","호프","이자카야","샤브","규카츠","돈까스","카레"]],
];
export function parseQuick(raw,ctx){
  const today=ctx.today||new Date();
  let t=" "+raw.trim()+" ";
  const out={date:fmt(today),amount:0,title:"",card:"",cardGuessed:false,category:"",with:[]};
  let m,done=false;
  const cut=mm=>{t=t.replace(mm[0]," ")};
  const setMD=(mo,da)=>{if(mo<1||mo>12||da<1||da>31)return false;let d=new Date(today.getFullYear(),mo-1,da);if(d>today)d=new Date(today.getFullYear()-1,mo-1,da);out.date=fmt(d);return true};
  for(const [re,n] of [[/그저께|엊그제|그제/,2],[/어제/,1],[/오늘/,0]]){if((m=t.match(re))){const d=new Date(today);d.setDate(d.getDate()-n);out.date=fmt(d);cut(m);done=true;break}}
  if(!done&&(m=t.match(/(\d{1,2})월\s*(\d{1,2})일?/))&&setMD(+m[1],+m[2])){cut(m);done=true}
  if(!done&&(m=t.match(/(?:^|\s)(\d{1,2})\/(\d{1,2})(?=\s|$)/))&&setMD(+m[1],+m[2])){cut(m);done=true}
  if(!done&&(m=t.match(/(?:^|\s)(\d{1,2})일(?=\s|$|에)/))){const da=+m[1];if(da>=1&&da<=31){let d=new Date(today.getFullYear(),today.getMonth(),da);if(d>today)d=new Date(today.getFullYear(),today.getMonth()-1,da);out.date=fmt(d);cut(m);done=true}}
  if(!done&&(m=t.match(/(월|화|수|목|금|토|일)요일/))){const idx="일월화수목금토".indexOf(m[1]);const d=new Date(today);do{d.setDate(d.getDate()-1)}while(d.getDay()!==idx);out.date=fmt(d);cut(m);done=true}
  // 금액
  const num=s=>+String(s).replace(/,/g,"");
  if((m=t.match(/(\d+(?:\.\d+)?)\s*만\s*(?:(\d+)\s*천)?(?:(\d{3,4}))?\s*원?/))){out.amount=Math.round(+m[1]*10000)+(m[2]?+m[2]*1000:0)+(m[3]?+m[3]:0);cut(m)}
  else if((m=t.match(/(\d+)\s*천\s*원?/))){out.amount=+m[1]*1000;cut(m)}
  else if((m=t.match(/(\d{1,3}(?:,\d{3})+|\d+)\s*원/))){out.amount=num(m[1]);cut(m)}
  else if((m=t.match(/(?:^|\s)만\s*원/))){out.amount=10000;cut(m)}
  else if((m=t.match(/(?:^|\s)천\s*원/))){out.amount=1000;cut(m)}
  else if((m=t.match(/(?:^|\s)(\d{1,3}(?:,\d{3})+|\d{3,})(?=\s|$)/))){out.amount=num(m[1]);cut(m)}
  // 카드
  for(const c of ctx.cards||[]){const re=new RegExp("(^|\\s)"+rx(c)+"(?:카드|로|으로|에서)?(?=\\s|$)");if((m=t.match(re))){out.card=c;t=t.replace(re,"$1 ");break}}
  if(!out.card&&(ctx.cards||[]).includes("카카오페이")&&(m=t.match(/(^|\s)카카오(?!\s*[가-힣A-Za-z])/))){out.card="카카오페이";t=t.replace(m[0],m[1]+" ")}
  if(!out.card){out.card=(ctx.cards||[])[0]||"";out.cardGuessed=true}
  // 함께한 사람(등록된 이름만)
  for(const p of ctx.people||[]){const re=new RegExp("(^|\\s)"+rx(p)+"(?:이랑|랑|하고|와|과|이|가|한테|에게)?(?=\\s|$)");if((m=t.match(re))){out.with.push(p);t=t.replace(re,"$1 ")}}
  // 제목
  out.title=t.replace(/\s+/g," ").trim().replace(/\s*(결제|썼어요?|썼음|썼다|씀|냈어요?|샀어요?|샀음|먹었어요?|먹음|했어요?)$/,"").replace(/(에서)$/,"").trim();
  // 항목: 지난 내역 → 키워드
  const lt=out.title.toLowerCase();
  if(lt){
    const h=ctx.history||[];
    let hit=h.find(x=>x.title.toLowerCase()===lt)||h.find(x=>{const y=x.title.toLowerCase();return y.length>=2&&lt.length>=2&&(y.includes(lt)||lt.includes(y))});
    if(hit)out.category=hit.category;
  }
  if(!out.category){const lc=raw.toLowerCase();for(const [cat,ws] of KW){if(ws.some(w=>lc.includes(w))){out.category=cat;break}}}
  return out;
}
