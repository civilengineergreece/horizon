import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
const url=process.env.HORIZON_TEST_URL||'http://127.0.0.1:8765/';
try{
  for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
    const page=await browser.newPage({viewport});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>new URL(route.request().url()).origin===new URL(url).origin?route.continue():route.abort());
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__HZ_MM_SCORE_PATCH__&&window.__HORIZON_RESULTS_TRUTH__);
    await page.waitForTimeout(700);
    const counts=await page.evaluate(()=>{
      state={origin:'Αθήνα',dates:{from:'2027-06-15',flex:0},duration:4,budget:{amount:6000,transport:'all'},travelers:{adults:2,children:1,infants:1},style:'mixed',stay:'hotel',transport:['any'],interests:[],special:''};
      window.__HZ_MM_SELECTED=['any'];scored=destinations.map(scoreDest);
      document.getElementById('questionCard').classList.add('hidden');document.getElementById('resultsCard').classList.remove('hidden');
      renderResults();return {total:destinations.length,options:document.getElementById('destinationResults').options.length};
    });
    assert.ok(counts.total>230);assert.equal(counts.options,counts.total+1,'every destination is selectable without hard filters');
    for(const name of ['Βέρνη','Αστάνα','Πρίστινα','Μεσολόγγι','Ρόδος (πόλη)','Ρόδος','Φούρνοι','Αντίπαρος','Ερμούπολη']){
      await page.selectOption('#destinationResults',name);
      await page.waitForTimeout(120);
      assert.deepEqual(await page.locator('#resultsCard .destination h4').allTextContents(),[name]);
      await page.selectOption('#sortResults','cheap');
      assert.equal(await page.inputValue('#destinationResults'),name,'sort preserves destination');
    }
    await page.selectOption('#regionResults','Βαλτική');
    assert.equal(await page.inputValue('#destinationResults'),'all','region resets destination');
    assert.equal(await page.locator('#resultsCard .destination').count(),3);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile overflow');
    await page.goto(new URL('destination-coverage.html',url).href);
    assert.equal(await page.locator('#europe li').count(),51);assert.equal(await page.locator('#prefectures li').count(),51);assert.equal(await page.locator('#islands li').count(),50);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('Destination coverage: desktop/mobile selection, sorting, regions, all coverage sets passed.');
}finally{await browser.close();}
