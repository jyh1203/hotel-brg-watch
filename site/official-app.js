import {officialView} from './official-watch.js?v=20261212';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=(n,c)=>Number.isFinite(n)?new Intl.NumberFormat('ko-KR',{style:'currency',currency:c}).format(n):'미확인';
const time=v=>Number.isFinite(Date.parse(v))?new Date(v).toLocaleString('ko-KR'):'기록 없음';
const names={'madrid-carlton':'마드리드 · AC 칼튼','bilbao-ercilla':'빌바오 · 에르시야','bordeaux-moxy':'보르도 · 목시','barcelona-four-points':'바르셀로나 · 포포인츠'};
const shortDate=s=>s.slice(5).replace('-','.');
const total=(rows,get)=>rows.reduce((n,r)=>n+get(r),0);
async function render(){
 const response=await fetch('official-data.json?v='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error('데이터 불러오기 실패');
 const data=await response.json(),views=data.config.stays.map(s=>officialView(data,s));
 const currencies=[...new Set(views.map(v=>v.stay.booked.currency))];
 const current=views.filter(v=>v.comparable&&v.rate?.amountBasis==='tax-included');
 const group=currencies.map(c=>{const all=views.filter(v=>v.stay.booked.currency===c),known=current.filter(v=>v.stay.booked.currency===c);return `<div class="trip-total"><span>내 예약 숙박비 · ${all.length}곳</span><strong>${money(total(all,v=>v.stay.booked.total),c)}</strong><small>세금·수수료 포함 · 전체 숙박 합계</small></div><div class="trip-subtotal"><span>현재 확인된 요금 · ${known.length}/${all.length}곳</span><strong>${known.length?money(total(known,v=>v.rate.totalAmount),c):'확인 중'}</strong><small>${known.length===all.length?'전체 호텔 확인':`미확인 ${all.length-known.length}곳 제외 · 전체 여행 총액 아님`}</small></div>`}).join('');
 const latestTs=views.flatMap(v=>[v.rate?.capturedAt,v.attempt?.capturedAt]).filter(v=>Number.isFinite(Date.parse(v))).sort((a,b)=>Date.parse(b)-Date.parse(a))[0]??null;
 document.querySelector('#updated').textContent=latestTs?`최근 확인: ${time(latestTs)} · 같은 조건 · 세금 포함 총액 비교`:'같은 조건 · 세금 포함 총액 비교';
 document.querySelector('#summary').innerHTML=group;
 document.querySelector('#cards').innerHTML=views.map(v=>{
  const {stay:s,rate:r}=v,c=s.booked.currency,ready=v.comparable&&r?.amountBasis==='tax-included';
  const nights=Math.max(1,Math.round((Date.parse(s.checkOut)-Date.parse(s.checkIn))/86400000));
  const showAmount=ready||(!v.stale&&!v.failed&&r?.amountBasis==='tax-included'&&v.manual?.state!=='rate-list-accessible-room-unconfirmed');
  const delta=ready?v.difference:null;
  const state=!ready?'pending':delta>0.005?'saving':delta<-.005?'higher':'same';
  const verdict=!ready?(v.manual?.state==='rate-list-accessible-room-unconfirmed'?'동일 객실 미확인':'현재가 확인 필요'):state==='saving'?`${money(delta,c)} 절약 가능`:state==='higher'?`${money(-delta,c)} 더 비쌈`:'내 예약과 같은 가격';
  const url='https://www.marriott.com/en-us/hotels/'+encodeURIComponent(s.marriott.propertyCode.toLowerCase()+'-'+s.marriott.slug)+'/rooms/';
  const basis=r?.amountBasis==='tax-included'?'세금 포함 총액':r?.amountBasis==='pre-tax'?'세전 객실료':'세금 기준 미확인';
  const stampText=showAmount?`${r.isAlternativeRoom?'동일 객실 없음 · 대체 최저가 · ':''}세금 포함 · ${time(r.capturedAt)}`:'이전 가격을 현재가로 비교하지 않습니다';
  return `<article class="card quote-${state}" data-stay-id="${esc(s.id)}"><div class="card-head"><h2>${esc(names[s.id]??s.displayName??s.hotel)}</h2><p>${shortDate(s.checkIn)} — ${shortDate(s.checkOut)} · ${nights}박 · 성인 ${s.adults}명</p></div><section class="rate-list" aria-label="세금 포함 숙박 총액"><div class="price-row"><span>내 예약</span><div class="price-value"><strong>${money(s.booked.total,c)}</strong><small class="per-night">1박 평균 ${money(s.booked.total/nights,c)}</small></div></div><div class="price-row current-price"><span>현재 요금</span><div class="price-value"><strong>${showAmount?money(r.totalAmount,c):'확인 필요'}</strong>${showAmount?`<small class="per-night">1박 평균 ${money(r.totalAmount/nights,c)}</small>`:''}</div></div></section><p class="price-alert ${state}" role="status">${esc(verdict)}</p><p class="check-stamp">${esc(stampText)}</p><div class="card-actions"><a class="primary" target="_blank" rel="noreferrer" href="${url}">공식 요금 보기 ↗</a></div><details class="hotel-details"><summary>객실·세금·확인 내역</summary><section class="booked-room" aria-label="예약 객실"><small>내가 예약한 객실</small><strong>${esc(s.booked.room)}</strong><span>${esc(s.booked.cancellation)} · ${esc(s.booked.cancellationDeadline)}</span></section><dl class="cost-detail"><div><dt>예약 객실료</dt><dd>${money(s.booked.roomSubtotal,c)}</dd></div><div><dt>예약 세금·기타요금</dt><dd>${money(s.booked.taxesAndFees,c)}</dd></div><div><dt>예약 합계</dt><dd>${money(s.booked.total,c)}</dd></div></dl>${r?`<p class="observed-room">조회된 객실: ${esc(r.room)}${r.isAlternativeRoom?' (대체 최저가)':''}<br>관측 금액 ${money(r.totalAmount,c)} · ${basis}${Number.isFinite(r.taxesAndFees)?'<br>별도 표시 세금·기타요금 '+money(r.taxesAndFees,c):''}${r.note?'<br>'+esc(r.note):''}</p>`:''}${v.manual?.state==='rate-list-accessible-room-unconfirmed'?`<section class="manual-review"><strong>로그인 브라우저 재확인: 요금 목록 진입 가능</strong><p>${esc(time(v.manual.capturedAt))} · 동일 일정·인원으로 확인.</p><p>예약한 Standard King과 동일한 객실은 미확인입니다. Standard Plus King 등 다른 객실의 금액으로 대체하지 않았습니다.</p></section>`:''}${r?.collectionMethod==='signed-in-desktop-ui'?`<p class="desktop-quote">로그인 브라우저에서 결제 전 총액 직접 확인 · ${esc(r.rateName)}<br>무료취소: ${esc(v.manual?.freeCancellationDeadline)}<br>예약·결제는 실행하지 않았습니다.</p>`:''}<p>가격 관측: ${esc(time(r?.capturedAt))}${v.stale?' · 재확인 필요':''}</p><p>자동 수집: ${esc(time(v.attempt?.capturedAt))} · ${v.failed?'조회 실패 ('+esc(v.attempt.state??'unknown')+')':'상태 별도 확인'}</p><p>같은 객실·혜택·무료취소 조건의 총액을 비교합니다. 실제 취소비용·결제수수료가 있으면 추가 확인하며 자동 취소·예약하지 않습니다.</p></details></article>`;
 }).join('');
}
render().catch(()=>{document.querySelector('#updated').textContent='데이터 불러오기 실패';document.querySelector('#cards').innerHTML='<article class="empty">네트워크 또는 데이터 오류입니다. <button onclick="location.reload()">다시 시도</button> · Marriott 공식 사이트에서 직접 확인해 주세요.</article>';});
