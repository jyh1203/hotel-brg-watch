import test from 'node:test';import assert from 'node:assert/strict';import {chromium} from 'playwright';
import {readMarriottQuoteSnapshot,parseMarriottQuote,assertPublicVerification} from '../src/marriott-quote.mjs';
const stay={booked:{currency:'EUR'},match:{roomPatterns:['standard'],bedPatterns:['king'],excludedPatterns:['twin']},checkIn:'2027-04-03',checkOut:'2027-04-07'};
test('quote reader exports only scoped public price tokens, never guest/account/payment summaries',async()=>{
 const b=await chromium.launch();try{const p=await b.newPage();await p.setContent('<main><div>Guest Information</div><div>Example Person</div><div>example@example.test</div><div>Payment Details Visa •••• 1234</div><span>Standard King Room, Guest room, 1 King</span><p>All rates are quoted exclusive of VAT.</p><section><h2>Summary of Charges</h2><div>Room 1 x 4 Nights</div><div>760.00 EUR</div><div>Est. Taxes and Fees</div><div>76.00 EUR</div><div>Total for Stay</div><div>836.00 EUR</div></section></main>');
 const snapshot=await p.evaluate(readMarriottQuoteSnapshot);assert.equal(snapshot.room,'Standard King Room, Guest room, 1 King');assert.ok(snapshot.priceLines.includes('760.00 EUR'));assert.doesNotMatch(JSON.stringify(snapshot),/Example Person|example@|1234|Guest Information|Payment Details/);assert.doesNotThrow(()=>assertPublicVerification(snapshot));
 const price=parseMarriottQuote(snapshot,stay);assert.equal(price.preTaxAmount,760);assert.equal(price.totalAmount,836);assert.equal(price.preTaxVerified,true);
 assert.equal(parseMarriottQuote({...snapshot,room:'Standard 2 Twins Room, Guest room, 2 Twin'},stay),null);
 }finally{await b.close();}
});
test('writer rejects account-like output and inclusive/unknown VAT cannot become verified pretax',()=>{
 for(const text of ['Guest Information','Payment Details','example@example.test','Visa •••• 1234'])assert.throws(()=>assertPublicVerification({evidence:{text}}),/non-public/);
 const snapshot={room:'Standard King Room, Guest room, 1 King',priceLines:['Room 1 x 4 Nights','760.00 EUR','Est. Taxes and Fees','76.00 EUR','Total for Stay','836.00 EUR'],vatStatement:'All rates are quoted inclusive of VAT.'};assert.equal(parseMarriottQuote(snapshot,stay).preTaxVerified,false);assert.equal(parseMarriottQuote({...snapshot,vatStatement:null},stay).preTaxVerified,false);
});
test('reconciled inclusive quote retains payable total without inventing pretax amounts',()=>{
 const q={room:'Standard King Room, Guest room, 1 King',priceLines:['Room 1 x 4 Nights','760.00 EUR','Est. Taxes and Fees','76.00 EUR','Total for Stay','836.00 EUR'],vatStatement:'All rates are quoted inclusive of VAT.'};
 const p=parseMarriottQuote(q,stay);assert.equal(p.taxInclusiveVerified,true);assert.equal(p.knownPayableTotal,836);assert.equal(p.preTaxAmount,undefined);
 assert.equal(parseMarriottQuote({...q,priceLines:q.priceLines.map(x=>x==='836.00 EUR'?'999.00 EUR':x)},stay),null);
});
test('quote room can have nested formatting outside a main tag',async()=>{
 const b=await chromium.launch();try{const p=await b.newPage();await p.setContent('<article><div>Standard King Room, <strong>Guest room,</strong> 1 King</div></article>');assert.equal((await p.evaluate(readMarriottQuoteSnapshot)).room,'Standard King Room, Guest room, 1 King');}finally{await b.close();}
});
test('current reviewguestinformation room wording verifies Classic King and exact nightly total',async()=>{
 const b=await chromium.launch();try{const p=await b.newPage();await p.setContent('<div>1 King Bed, Classic Room</div><section><h1>Summary of Charges</h1><p>Tue, Apr 13, 2027</p><p>185.00EUR</p><p>Wed, Apr 14, 2027</p><p>185.00EUR</p><p>Thu, Apr 15, 2027</p><p>185.00EUR</p><p>Estimated Taxes and Fees</p><p>110.94EUR</p><p>Total for Stay</p><p>665.94EUR</p></section>');const snap=await p.evaluate(readMarriottQuoteSnapshot);const s={booked:{currency:'EUR'},checkIn:'2027-04-13',checkOut:'2027-04-16',match:{roomPatterns:['classic'],bedPatterns:['king'],excludedPatterns:['twin']}};const q=parseMarriottQuote(snap,s);assert.equal(q.knownPayableTotal,665.94);assert.equal(q.roomDisplayAmount,555);assert.equal(q.preTaxVerified,false);assert.equal(parseMarriottQuote({...snap,room:'2 Twin Beds, Classic Room'},s),null);
 }finally{await b.close();}
});
