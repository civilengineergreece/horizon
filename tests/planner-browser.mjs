import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {chromium} from 'playwright';

const site=process.env.HORIZON_TEST_URL||'http://127.0.0.1:8765/';
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[];
const page=await browser.newPage({viewport:{width:390,height:844}});
page.on('pageerror',e=>errors.push(e.message));
const ready=async()=>{await page.goto(site);await page.waitForFunction(()=>window.__HZ_UNSURE_BIND__&&window.HORIZON_PLANNER_V2_PDF);};
const next=()=>page.locator('#nextBtn').click();
const step=()=>page.evaluate(()=>current);
const checkWidth=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Mobile page must not overflow horizontally');
try{
  await ready();
  await next();assert.equal(await step(),0);
  await page.locator('#value').fill('Αθήνα');await next();
  await page.locator('.hz-day[data-date]:not([disabled])').first().click();await next();
  await page.locator('#hzDurationCustom').fill('2.5');await next();assert.equal(await step(),2);
  await page.locator('#hzDurationCustom').fill('0');await next();assert.equal(await step(),2);
  await page.locator('#hzDurationCustom').fill('15');await next();assert.equal(await step(),2);
  await page.locator('#hzDurationCustom').fill('3');await next();
  await page.locator('#budgetAmount').fill('99');await next();assert.equal(await step(),3);
  await page.locator('#budgetAmount').fill('1500');await next();
  await page.locator('#adults').fill('0');await next();assert.equal(await step(),4);
  await page.locator('#adults').fill('1.5');await next();assert.equal(await step(),4);
  await page.locator('#adults').fill('31');await next();assert.equal(await step(),4);
  await page.locator('#adults').fill('2');
  await page.locator('#infants').fill('1');await next();
  await page.locator('[data-choice="city"]').click();await next();
  await page.locator('[data-choice="hotel"]').click();await next();
  await page.locator('[data-choice="plane"]').click();await next();
  await page.locator('[data-choice="any"]').click();
  await ready();assert.deepEqual(await page.evaluate(()=>state.interests),['any']);
  await next();await page.locator('#value').fill('Βρεφικό κρεβάτι');
  await page.locator('#backBtn').click();await next();
  assert.equal(await page.locator('#value').inputValue(),'Βρεφικό κρεβάτι');
  await next();await page.locator('.destination').first().waitFor();await checkWidth();
  assert.ok(!(await page.locator('#resultsCard').innerText()).includes('NaN'));
  mkdirSync('artifacts',{recursive:true});
  await page.screenshot({path:'artifacts/planner-mobile.png',fullPage:true});
  const action=page.locator('.destination .actions a').first();await action.click();
  await page.locator('.horizon-detail-overlay').waitFor();
  assert.ok(await page.evaluate(()=>document.querySelector('.horizon-detail-overlay').contains(document.activeElement)));
  await page.keyboard.press('Shift+Tab');
  assert.ok(await page.evaluate(()=>document.querySelector('.horizon-detail-overlay').contains(document.activeElement)));
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.horizon-detail-overlay').count(),0);
  await page.setViewportSize({width:1440,height:1000});await checkWidth();
  await page.screenshot({path:'artifacts/planner-desktop.png',fullPage:true});
  for(const modes of [['any'],['car'],['train'],['ferry'],['bus'],['plane','car']]){
    await page.evaluate(modes=>{state.transport=modes;state.style='mixed';state.interests=['any'];scored=destinations.map(scoreDest);renderResults();},modes);
    await page.waitForTimeout(350);
    assert.ok(!(await page.locator('#resultsCard').innerText()).includes('NaN'));
  }
  for(const saved of ['null','[]','{"_step":-1}','{"_step":2.5}']){
    await page.evaluate(s=>localStorage.setItem('horizon-planner-v1',s),saved);await ready();
    assert.ok(Number.isInteger(await step())&&(await step())>=0);
    assert.equal(await page.locator('#nextBtn').count(),1);
  }
  await page.evaluate(()=>localStorage.clear());
  await page.addInitScript(()=>{for(const k of ['getItem','setItem','removeItem'])Storage.prototype[k]=()=>{throw new DOMException('Blocked','SecurityError');};});
  await ready();await page.locator('#value').fill('Αθήνα');await next();assert.equal(await step(),1);
  assert.equal(await page.locator('#storageNotice').isVisible(),true);
  await page.evaluate(()=>{state.dates={from:'2020-01-01',flex:0};});
  assert.equal(await page.evaluate(()=>validate()),false);
  assert.deepEqual(errors,[]);
  console.log('PASS: full mobile planner, validation, persistence, reload recovery, storage denial, desktop layout and modal keyboard focus');
}finally{await browser.close();}
