import test from 'node:test';import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {chromium} from 'playwright';
test('official home isolates OTA failures and renders mobile, desktop and network recovery',async()=>{
 const server=spawn(process.execPath,['src/server.mjs'],{stdio:'ignore',env:{...process.env,PORT:'4186'}});const browser=await chromium.launch();
 try{for(let i=0;i<30;i++){if((await fetch('http://127.0.0.1:4186/').catch(()=>null))?.ok)break;await new Promise(r=>setTimeout(r,100));}
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/data.json*',r=>r.abort());
 await page.goto('http://127.0.0.1:4186/',{waitUntil:'networkidle'});assert.equal(await page.locator('.card').count(),4);assert.equal(await page.locator('.booked-room').count(),4);for(const room of ['Standard King Room / Guest Room / 1 King','Stylish Room / Guest Room / 1 Double Bed','Moxy Sleeper / Guest Room / 1 Queen','Classic Room / 1 King Bed']){assert.equal(await page.getByText(room,{exact:true}).first().isVisible(),true);}assert.match(await page.locator('body').innerText(),/공식가 인하는 재예약 검토용/);for(const [id,total] of [['bordeaux-moxy','210.80'],['bilbao-ercilla','521.00'],['barcelona-four-points','665.94']]){const card=page.locator('[data-stay-id="'+id+'"]');assert.match(await card.locator('.price-row').nth(1).innerText(),new RegExp(total.replace('.','\\.')));assert.match(await card.locator('.desktop-quote').innerText(),/결제 전 총액 직접 확인/);}assert.match(await page.locator('[data-stay-id="bordeaux-moxy"] .price-row').first().innerText(),/210\.80/);
 for(const width of [390,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
 assert.match(await page.locator('[data-stay-id="madrid-carlton"] .manual-review').innerText(),/요금 목록 진입 가능/);assert.match(await page.locator('[data-stay-id="madrid-carlton"] .manual-review').innerText(),/다른 객실의 금액으로 대체하지/);assert.deepEqual(errors,[]);await page.route('**/official-data.json*',r=>r.fulfill({status:500,body:'failed'}));await page.reload({waitUntil:'networkidle'});assert.match(await page.locator('#cards').innerText(),/다시 시도/);
 }finally{await browser.close();server.kill('SIGTERM');}
});
test('official card renders verified payable total instead of the room-only headline',async()=>{
 const server=spawn(process.execPath,['src/server.mjs'],{stdio:'ignore',env:{...process.env,PORT:'4187'}});const browser=await chromium.launch();
 try{for(let i=0;i<30;i++){if((await fetch('http://127.0.0.1:4187/').catch(()=>null))?.ok)break;await new Promise(r=>setTimeout(r,100));}
 const page=await browser.newPage();const data=await (await fetch('http://127.0.0.1:4187/official-data.json')).json();const s=data.config.stays.find(s=>s.id==='barcelona-four-points');
 data.runs=[{results:[{id:s.id,marriott:{status:'ok',currency:'EUR',totalAmount:555,amountBasis:'unknown',knownPayableTotal:665.94,taxInclusiveVerified:true,listedTaxesAndFees:110.94,prepaid:false,checkIn:s.checkIn,checkOut:s.checkOut,adults:s.adults,capturedAt:new Date().toISOString(),comparable:false}}]}];data.collectorStatus={results:[]};
 await page.route('**/official-data.json*',r=>r.fulfill({json:data}));await page.goto('http://127.0.0.1:4187/',{waitUntil:'networkidle'});
 const row=page.locator('[data-stay-id="barcelona-four-points"] .price-row').nth(1);assert.match(await row.innerText(),/665\.94/);assert.match(await row.innerText(),/세금 포함 총액/);assert.doesNotMatch(await row.locator('strong').innerText(),/555/);
 }finally{await browser.close();server.kill('SIGTERM');}
});
