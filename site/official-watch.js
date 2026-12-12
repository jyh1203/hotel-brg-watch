// Official monitoring deliberately has no OTA/BRG module dependency.
export function officialView(data,stay,now=Date.now()){
 const valid=r=>r?.status==='ok'&&r.currency===stay.booked.currency&&Number.isFinite(r.totalAmount)&&r.totalAmount>0&&r.checkIn===stay.checkIn&&r.checkOut===stay.checkOut&&r.adults===stay.adults&&r.prepaid===false;
 const attempt=data.collectorStatus?.results?.find(x=>x.id===stay.id);
 const manual=(data.manualReview?.results??[]).filter(x=>x.id===stay.id&&x.checkIn===stay.checkIn&&x.checkOut===stay.checkOut&&x.adults===stay.adults&&x.children===(stay.children??0)&&x.rooms===(stay.rooms??1)&&['rate-list-accessible-room-unconfirmed','review-quote-verified'].includes(x.state)&&x.method==='signed-in-desktop-ui'&&Number.isFinite(Date.parse(x.capturedAt))&&now-Date.parse(x.capturedAt)>=0&&now-Date.parse(x.capturedAt)<=86400000).sort((a,b)=>Date.parse(b.capturedAt)-Date.parse(a.capturedAt))[0]??null;
 const observations=[];
 for(const run of data.runs??[]){const r=run.results?.find(x=>x.id===stay.id)?.marriott;if(valid(r))observations.push({...r,...(r.taxInclusiveVerified===true&&Number.isFinite(r.knownPayableTotal)?{totalAmount:r.knownPayableTotal,amountBasis:'tax-included',taxesAndFees:r.listedTaxesAndFees,comparable:true}:{}),capturedAt:r.capturedAt??run.capturedAt});}
 const v=attempt?.verification,o=v?.official,f=o?.facts;
 if(valid(o?.rate)&&f?.hotelId===stay.id&&f.search?.checkIn===stay.checkIn&&f.search?.checkOut===stay.checkOut&&f.search?.adults===stay.adults&&f.search?.children===(stay.children??0)&&f.search?.rooms===(stay.rooms??1)&&f.roomIdentity===stay.booked.room){
  const p=f.price,verified=p?.preTaxVerified===true&&p.currency===stay.booked.currency&&Number.isFinite(p.preTaxAmount);
  observations.push({...o.rate,capturedAt:o.rate.capturedAt??o.capturedAt,amountBasis:verified?'pre-tax':'unknown',totalAmount:verified?p.preTaxAmount:o.rate.totalAmount,comparable:verified&&f.availabilityVerified===true,knownPayableTotal:verified?p.knownPayableTotal:null,taxesAndFees:verified?p.taxesAndFees:null});
 }
 if(manual?.state==='review-quote-verified'&&manual.bookedRoom===stay.booked.room&&manual.roomMatched===true&&manual.cancellationMatched===true&&manual.currency===stay.booked.currency&&Number.isFinite(manual.knownPayableTotal)&&manual.knownPayableTotal>0){observations.push({status:'ok',currency:manual.currency,totalAmount:manual.knownPayableTotal,amountBasis:'tax-included',prepaid:false,checkIn:stay.checkIn,checkOut:stay.checkOut,adults:stay.adults,capturedAt:manual.capturedAt,comparable:true,room:manual.room,rateName:manual.rateName,taxesAndFees:manual.taxesAndFees,collectionMethod:'signed-in-desktop-ui'});}
 observations.sort((a,b)=>(Date.parse(b.capturedAt)||0)-(Date.parse(a.capturedAt)||0));
 const rate=observations[0]??null,age=rate?now-Date.parse(rate.capturedAt):NaN;
 const stale=!Number.isFinite(age)||age<0||age>86400000;
 const failed=Boolean(attempt&&!['ok','not-collected'].includes(attempt.status));
 const basis=rate?.amountBasis;
 const baseline=basis==='pre-tax'?stay.booked.roomSubtotal:basis==='tax-included'?stay.booked.total:null;
 const difference=rate&&Number.isFinite(baseline)?Math.round((baseline-rate.totalAmount)*100)/100:null;
 const manualCurrent=rate?.collectionMethod==='signed-in-desktop-ui'&&(!attempt?.capturedAt||Date.parse(rate.capturedAt)>=Date.parse(attempt.capturedAt));
 const comparable=Boolean(rate&&rate.comparable===true&&!stale&&(!failed||manualCurrent)&&difference!==null);
 return {stay,rate,attempt,manual,stale,failed,difference,comparable,lower:comparable&&difference>0.005};
}
