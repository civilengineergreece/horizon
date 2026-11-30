import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});const requests=[];
 await page.goto(process.env.HORIZON_TEST_URL||'http://127.0.0.1:8780/');
 await page.route('**/stays?*',async route=>{
  const q=new URL(route.request().url()).searchParams;requests.push({adults:Number(q.get('adults')),children:Number(q.get('children')),infants:Number(q.get('infants')),childrenAges:q.get('childrenAges')?.split(',').map(Number)||[]});
  await route.fulfill({json:{ok:true,retrievedAt:new Date().toISOString(),results:[{name:'Test Hotel',total:120,currency:'EUR'}]},headers:{'access-control-allow-origin':'*'}});
 });
 await page.waitForFunction(()=>window.HorizonHotels);
 await page.evaluate(()=>{
  state.travelers={adults:4,children:1,childrenAges:[7],infants:1};state.duration=3;state.dates={from:'2027-03-10'};
  const overlay=document.createElement('div');overlay.className='horizon-detail-overlay';overlay.style.cssText='position:static;display:block;overflow:visible';
  overlay.innerHTML='<div class="hd-head"><h3>Room Test</h3></div><div data-pane="stay"></div>';document.body.replaceChildren(overlay);window.HorizonHotels.refresh();
 });
 assert.equal(await page.locator('.hz-hotels-panel .hz-stay-load').count(),1);
 assert.equal(await page.locator('.hz-hotels-panel .hz-hotel-detail').count(),1);
 await page.locator('.hz-room-comparison summary').click();
 await page.locator('[data-room-adults]').first().fill('1');
 await page.locator('[data-room-search]').click();
 assert.equal(requests.length,0);assert.match(await page.locator('[data-room-status]').innerText(),/άθροισμα/);
 await page.locator('[data-room-adults]').first().fill('2');
 await page.locator('[data-room-search]').click();
 await page.waitForFunction(()=>!document.querySelector('[data-room-search]').disabled);assert.match(await page.locator('[data-room-status]').innerText(),/Η σύγκριση ολοκληρώθηκε/);
 assert.equal(requests.length,2);assert.deepEqual(requests.map(r=>[r.adults,r.children,r.infants]),[[2,1,1],[2,0,0]]);
 assert.deepEqual(requests[0].childrenAges,[7]);
 assert.equal(await page.locator('[data-room-results] section').count(),2);
 assert.equal(await page.locator('[data-room-results] button').count(),0);
 await page.locator('[data-room-search]').click();
 await page.waitForFunction(()=>!document.querySelector('[data-room-search]').disabled);assert.match(await page.locator('[data-room-status]').innerText(),/Η σύγκριση ολοκληρώθηκε/);
 assert.equal(requests.length,2);
 await page.locator('[data-room-infants]').first().fill('0');
 assert.equal(await page.locator('[data-room-results] section').count(),0);
 console.log('PASS: room allocation validation, exact per-room occupancy, separate prices, cache reuse and stale results cleared');
}finally{await browser.close();}
