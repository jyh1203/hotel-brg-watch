import {officialView} from './official-watch.js?v=20261210';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=(n,c)=>Number.isFinite(n)?new Intl.NumberFormat('ko-KR',{style:'currency',currency:c}).format(n):'미확인';
const time=v=>Number.isFinite(Date.parse(v))?new Date(v).toLocaleString('ko-KR'):'기록 없음';
async function render(){
 const response=await fetch('official-data.json?v='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error('공식가 데이터를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.');
 const data=await response.json(),views=data.config.stays.map(s=>officialView(data,s));
 document.querySelector('#updated').textContent='공식가 관측 시각은 호텔별로 표시합니다 · 외부 요금 수집과 분리';
 document.querySelector('#summary').innerHTML='<div><b>'+views.filter(v=>v.lower).length+'곳</b><span>동일 기준 공식가 인하 확인</span></div><div><b>'+views.filter(v=>!v.comparable).length+'곳</b><span>현재가 또는 조건 확인 필요</span></div>';
 document.querySelector('#cards').innerHTML=views.map(v=>{
 const {stay:s,rate:r}=v,c=s.booked.currency;
 const label=r?.amountBasis==='pre-tax'?'세전 객실료':r?.amountBasis==='tax-included'?'세금 포함 총액':'세금 기준 미확인 표시가';
 const verdict=v.lower?'예약보다 '+money(v.difference,c)+' 낮음 · 재예약 조건 확인':v.comparable?'동일 기준 공식가 인하 없음':r?'가격 관측됨 · 인하 판정 보류':'공식가 확인 기록 없음';
 const url='https://www.marriott.com/en-us/hotels/'+encodeURIComponent(s.marriott.propertyCode.toLowerCase()+'-'+s.marriott.slug)+'/rooms/';
 return '<article class="card" data-stay-id="'+esc(s.id)+'"><h2>'+esc(s.displayName??s.hotel)+'</h2><section class="booked-room" aria-label="예약 객실"><small>내가 예약한 객실 · 저장된 예약 기준</small><strong>'+esc(s.booked.room)+'</strong><span>'+esc(s.booked.cancellation)+' · '+esc(s.booked.cancellationDeadline)+'</span></section><p>'+esc(s.checkIn)+' → '+esc(s.checkOut)+' · 성인 '+s.adults+'명</p><p class="price-alert">'+esc(verdict)+'</p><section class="rate-list"><div class="price-row"><div>내 예약</div><div class="price-value"><strong>'+money(s.booked.total,c)+'</strong><small>세금 포함 총액</small><small>객실료 '+money(s.booked.roomSubtotal,c)+'</small></div></div><div class="price-row"><div>Marriott 공식가</div><div class="price-value"><strong>'+money(r?.totalAmount,c)+'</strong><small>'+label+'</small>'+(Number.isFinite(r?.taxesAndFees)?'<small>세금·기타요금 '+money(r.taxesAndFees,c)+'</small>':'')+'</div></div></section>'+(r?.room?'<p class="observed-room">조회된 객실: '+esc(r.room)+'<br><small>예약 객실과의 일치 여부는 별도 확인</small></p>':'')+(v.manual?'<section class="manual-review"><strong>로그인 브라우저 재확인: 요금 목록 진입 가능</strong><p>'+esc(time(v.manual.capturedAt))+' · 동일 일정·인원으로 확인. 자동 수집의 접근 제한과는 별개입니다.</p><p>예약한 Standard King과 동일한 객실은 미확인입니다. Standard Plus King 등 다른 객실의 금액으로 대체하지 않았습니다.</p></section>':'')+'<p>가격 관측: '+esc(time(r?.capturedAt))+(v.stale?' · 24시간 경과':'')+'</p><p>최근 시도: '+esc(time(v.attempt?.capturedAt))+' · '+(v.failed?'조회 실패 ('+esc(v.attempt.state??'unknown')+') · 이전 가격 보존':'수집 상태와 요금 조건은 별도 확인')+'</p><a class="primary" target="_blank" rel="noreferrer" href="'+url+'">공식 요금 확인 ↗</a><details><summary>비교 기준</summary><p>'+esc(s.booked.room)+' · '+esc(s.booked.cancellationDeadline)+'</p><p>같은 통화·세금 기준과 객실·취소조건이 확인되고 최신 조회가 성공한 경우만 인하로 판정합니다. 기준 미확인 표시가는 세전·세후로 추정하지 않습니다.</p></details></article>';
 }).join('');
}
render().catch(()=>{document.querySelector('#updated').textContent='데이터 불러오기 실패';document.querySelector('#cards').innerHTML='<article class="empty">네트워크 또는 데이터 오류입니다. <button onclick="location.reload()">다시 시도</button> · Marriott 공식 사이트에서 직접 확인해 주세요.</article>';});
