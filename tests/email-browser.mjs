import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chrome',headless:true});
const site=process.env.HORIZON_TEST_URL||'http://127.0.0.1:8765/';
try{
  for(const enabled of [false,true]){
    const page=await browser.newPage();let deliveries=0,discovery=0;
    await page.route('**/email-capabilities',route=>{
      discovery++;
      return route.fulfill({json:{ok:true,enabled,turnstileSiteKey:enabled?'public_key_test_12345':null,consentVersion:'2026-11-27'},headers:{'access-control-allow-origin':'*'}});
    });
    await page.route('**/email-pdf',async route=>{
      deliveries++;const body=route.request().postDataJSON();
      assert.equal(body.email,'recipient@example.test');assert.equal(body.consent,true);
      assert.equal(body.turnstileToken,'test_human_token');assert.ok(body.pdfBase64.startsWith('JVBER'));
      await new Promise(resolve=>setTimeout(resolve,200));
      await route.fulfill({json:{ok:true},headers:{'access-control-allow-origin':'*'}});
    });
    await page.goto(site);await page.waitForFunction(()=>window.HORIZON_PLANNER_V2_PDF);
    await page.evaluate(()=>{
      state={origin:'Αθήνα',dates:{from:'2027-03-10',flex:0},duration:3,budget:{amount:1800,transport:'yes'},travelers:{adults:2,children:0,infants:0},style:'city',stay:'hotel',transport:['plane'],interests:['history']};
      scored=[scoreDest(window.HORIZON_DESTINATIONS.find(d=>d.name==='Θεσσαλονίκη'))];
      document.getElementById('resultsCard').classList.remove('hidden');renderResults();
    });
    await page.locator('.destination .actions a').filter({hasText:'Τι να κάνεις'}).click();
    const button=page.locator('[data-email-pdf-v2]');await button.waitFor();
    await page.waitForTimeout(300);
    if(!enabled){
      assert.equal(await button.isDisabled(),false);
      await page.evaluate(()=>{window.HORIZON_PLANNER_V2_PDF.makePdf=async()=>new TextEncoder().encode('%PDF-1.7 test');});
      await button.click();await page.locator('[data-local-email-actions] a[download]').waitFor();
      assert.ok((await page.locator('[data-local-email-actions] a[href^="mailto:"]').getAttribute('href')).includes('subject='));
      assert.ok((await page.locator('.hz-email-status').innerText()).includes('Δεν έχει σταλεί'));
      assert.equal(deliveries,0);await page.close();continue;
    }
    await page.waitForFunction(()=>!!window.HORIZON_LIVE_CONFIG.emailPdfEndpoint);
    await page.locator('[data-email]').fill('recipient@example.test');
    await button.click();assert.ok((await page.locator('.hz-email-status').innerText()).includes('διαβίβαση'));
    assert.equal(deliveries,0);
    await page.locator('[data-email-consent]').check();
    await page.evaluate(()=>{
      window.turnstile={render:(_target,options)=>{window.testChallenge=options;return 1;},reset:()=>{}};
      window.HORIZON_PLANNER_V2_PDF.makePdf=async()=>new TextEncoder().encode('%PDF-1.7\nTest fixture, not a real delivery\n%%EOF');
    });
    await button.click();assert.equal(deliveries,0);
    await page.evaluate(()=>window.testChallenge.callback('test_human_token'));
    await button.click();
    await page.waitForFunction(()=>document.querySelector('.hz-email-status')?.textContent.includes('πάροχος αποδέχτηκε'));
    await page.locator('.hz-trip-notes').fill('Trigger itinerary autosave after email completion');
    await page.waitForTimeout(500);
    assert.match(await page.locator('.hz-email-status').innerText(),/πάροχος αποδέχτηκε/);
    assert.equal(deliveries,1);assert.equal(discovery,1);
    assert.equal(await page.evaluate(()=>document.querySelector('.hz-itinerary-editor')._hzEmailTurnstileToken),null);
    await page.close();
  }
  console.log('PASS: email discovery, disabled state, consent, human verification, PDF request and consumed token; no real email sent');
}finally{await browser.close();}
