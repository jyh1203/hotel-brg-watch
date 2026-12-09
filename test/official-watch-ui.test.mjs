import test from 'node:test';import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {chromium} from 'playwright';
test('official home isolates OTA failures and renders mobile, desktop and network recovery',async()=>{
 const server=spawn(process.execPath,['src/server.mjs'],{stdio:'ignore',env:{...process.env,PORT:'4186'}});const browser=await chromium.launch();
 try{for(let i=0;i<30;i++){if((await fetch('http://127.0.0.1:4186/').catch(()=>null))?.ok)break;await new Promise(r=>setTimeout(r,100));}
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/data.json*',r=>r.abort());
 await page.goto('http://127.0.0.1:4186/',{waitUntil:'networkidle'});assert.equal(await page.locator('.card').count(),4);assert.equal(await page.locator('.booked-room').count(),4);for(const room of ['Standard King Room / Guest Room / 1 King','Stylish Room / Guest Room / 1 Double Bed','Moxy Sleeper / Guest Room / 1 Queen','Classic Room / 1 King Bed']){assert.equal(await page.getByText(room,{exact:true}).first().isVisible(),true);}assert.match(await page.locator('body').innerText(),/공식가 인하는 재예약 검토용/);
 for(const width of [390,1440]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
 assert.deepEqual(errors,[]);await page.route('**/official-data.json*',r=>r.fulfill({status:500,body:'failed'}));await page.reload({waitUntil:'networkidle'});assert.match(await page.locator('#cards').innerText(),/다시 시도/);
 }finally{await browser.close();server.kill('SIGTERM');}
});
