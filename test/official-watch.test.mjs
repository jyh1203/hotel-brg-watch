import test from 'node:test';import assert from 'node:assert/strict';import {officialView} from '../site/official-watch.js';
const now=Date.parse('2026-12-09T03:00:00Z'),s={id:'a',checkIn:'2027-04-03',checkOut:'2027-04-07',adults:2,booked:{currency:'EUR',room:'King',roomSubtotal:700,total:770}};
const r={status:'ok',currency:'EUR',totalAmount:600,amountBasis:'pre-tax',prepaid:false,checkIn:s.checkIn,checkOut:s.checkOut,adults:2,capturedAt:'2026-12-09T02:00:00Z',comparable:true};
const data=rate=>({runs:[{results:[{id:'a',marriott:rate}]}]});
test('same-basis verified official decline works without OTA data',()=>{assert.equal(officialView(data(r),s,now).lower,true);});
test('unknown basis, stale and failed refresh do not invent a decline',()=>{for(const rate of [{...r,amountBasis:'unknown'},{...r,capturedAt:'2026-12-01T00:00:00Z'},{...r,comparable:false}])assert.equal(officialView(data(rate),s,now).lower,false);const d=data(r);d.collectorStatus={results:[{id:'a',status:'blocked',state:'blocked'}]};assert.equal(officialView(d,s,now).rate.totalAmount,600);assert.equal(officialView(d,s,now).lower,false);});
test('different date or currency is not shown',()=>{assert.equal(officialView(data({...r,checkIn:'2027-04-04'}),s,now).rate,null);assert.equal(officialView(data({...r,currency:'USD'}),s,now).rate,null);});
test('tax included amount compares to booked total only',()=>{assert.equal(officialView(data({...r,amountBasis:'tax-included',totalAmount:750}),s,now).difference,20);});
test('latest rate wins even if history order is shuffled',()=>{const d=data({...r,totalAmount:650});d.runs.push({results:[{id:'a',marriott:{...r,totalAmount:500,capturedAt:'2026-12-08T02:00:00Z'}}]});assert.equal(officialView(d,s,now).rate.totalAmount,650);});
test('confirmed payable total is displayed and compared tax-inclusive without requiring VAT separation',()=>{
 const d=data({...r,amountBasis:'unknown',totalAmount:700,knownPayableTotal:750,taxInclusiveVerified:true,listedTaxesAndFees:50});
 const v=officialView(d,s,now);assert.equal(v.rate.totalAmount,750);assert.equal(v.rate.amountBasis,'tax-included');assert.equal(v.difference,20);
 assert.equal(officialView(data({...r,knownPayableTotal:750,taxInclusiveVerified:false}),s,now).rate.totalAmount,600);
});

test('signed-in manual access evidence is scoped, expires, and never clears collector failure',()=>{
 const s={id:'audit',checkIn:'2027-04-03',checkOut:'2027-04-07',adults:2,booked:{currency:'EUR',total:733.6}};
 const now=Date.parse('2026-12-10T12:00:00Z');
 const x={id:s.id,checkIn:s.checkIn,checkOut:s.checkOut,adults:2,children:0,rooms:1,state:'rate-list-accessible-room-unconfirmed',method:'signed-in-desktop-ui',capturedAt:'2026-12-10T11:00:00Z'};
 const d={runs:[],collectorStatus:{results:[{id:s.id,status:'error',state:'blocked'}]},manualReview:{results:[x]}};
 const v=officialView(d,s,now);assert.ok(v.manual);assert.equal(v.failed,true);assert.equal(v.rate,null);assert.equal(v.comparable,false);
 assert.equal(officialView(d,{...s,adults:1},now).manual,null);
 assert.equal(officialView(d,s,now+86400000).manual,null);
});

test('newer scoped manual quote compares a confirmed total but never changes automated failure',()=>{
 const now=Date.parse('2026-12-10T12:00:00Z');const stay={id:'b',checkIn:'2027-04-10',checkOut:'2027-04-12',adults:2,booked:{room:'Moxy Queen',currency:'EUR',total:278.8}};
 const q={id:'b',checkIn:stay.checkIn,checkOut:stay.checkOut,adults:2,children:0,rooms:1,state:'review-quote-verified',method:'signed-in-desktop-ui',capturedAt:'2026-12-10T11:30:00Z',bookedRoom:'Moxy Queen',room:'Moxy Sleeper 1 Queen',roomMatched:true,cancellationMatched:true,currency:'EUR',knownPayableTotal:210.8,taxesAndFees:9.8};
 const d={runs:[],collectorStatus:{results:[{id:'b',status:'error',state:'blocked',capturedAt:'2026-12-10T10:00:00Z'}]},manualReview:{results:[q]}};
 const v=officialView(d,stay,now);assert.equal(v.failed,true);assert.equal(v.lower,true);assert.equal(v.difference,68);assert.equal(v.rate.totalAmount,210.8);
 assert.equal(officialView(d,{...stay,booked:{...stay.booked,total:210.8}},now).lower,false);
 assert.equal(officialView(d,{...stay,booked:{...stay.booked,room:'Moxy Twin'}},now).rate,null);
 assert.equal(officialView({...d,collectorStatus:{results:[{...d.collectorStatus.results[0],capturedAt:'2026-12-10T11:45:00Z'}]}},stay,now).comparable,false);
 assert.equal(officialView(d,stay,now+86400000).manual,null);
});

test('rebooking comparison includes small savings without a BRG percentage gate',()=>{
 const s={id:'r',checkIn:'2027-04-10',checkOut:'2027-04-12',adults:2,booked:{currency:'EUR',total:210.8}};const now=Date.parse('2026-12-10T12:00:00Z');const rate={status:'ok',currency:'EUR',totalAmount:210,amountBasis:'tax-included',prepaid:false,checkIn:s.checkIn,checkOut:s.checkOut,adults:2,capturedAt:new Date(now).toISOString(),comparable:true};const v=officialView({runs:[{results:[{id:'r',marriott:rate}]}]},s,now);assert.equal(v.lower,true);assert.equal(v.difference,0.8);
});
