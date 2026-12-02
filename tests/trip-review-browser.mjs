import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chrome',headless:true});
const site=process.env.HORIZON_TEST_URL||'http://127.0.0.1:8780/';
try{
 const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(site);await page.waitForFunction(()=>window.HORIZON_TRIP_REVIEW&&window.HORIZON_PLANNER_V2_PDF);
 await page.evaluate(()=>{state={origin:'Αθήνα',dates:{from:'2027-03-10',flex:0},duration:3,budget:{amount:1800,transport:'yes'},travelers:{adults:2,children:1,infants:1,childrenAges:[7]},style:'city',stay:'hotel',transport:['plane'],interests:['history'],special:'Καρότσι'};scored=[scoreDest(window.HORIZON_DESTINATIONS.find(d=>d.name==='Θεσσαλονίκη'))];document.getElementById('questionCard').classList.add('hidden');document.getElementById('resultsCard').classList.remove('hidden');renderResults();});
 await page.locator('.destination .actions a').filter({hasText:'Τι να κάνεις'}).click();
 const box=page.locator('.hz-itinerary-editor .hz-trip-review');await box.waitFor();
 assert.match(await box.locator('[data-review-summary]').innerText(),/τελικό σύνολο παραμένει άγνωστο/);
 await box.locator('summary').filter({hasText:'οικογενειακός έλεγχος ναύλων'}).click();
 await box.locator('[data-family-calculate]').click();assert.match(await box.locator('[data-family-result]').innerText(),/Λείπουν 8/);
 await box.locator('[data-family-direction]').selectOption('oneway');
 for(const [i,value] of ['20','20','10','0'].entries())await box.locator(`[data-family-out="${i}"]`).fill(value);
 await box.locator('[data-family-calculate]').click();assert.match(await box.locator('[data-family-result]').innerText(),/50,00/);

 await box.locator('[data-road-costs] summary').click();
 await box.locator('[data-road-km]').fill('200');await box.locator('[data-road-consumption]').fill('7');await box.locator('[data-road-price]').fill('2');
 await box.locator('[data-road-calculate]').click();assert.match(await box.locator('[data-road-result]').innerText(),/Επιβεβαίωσε/);
 await box.locator('[data-road-confirm]').check();await box.locator('[data-road-calculate]').click();assert.match(await box.locator('[data-road-result]').innerText(),/εκτός του επιβεβαιωμένου/);
 await page.locator('.hz-slot-text').first().fill('Δική μου στάση <script>no execution</script>');
 await box.locator('summary').filter({hasText:'Αναλυτικό κόστος'}).click();
 const cost=box.locator('[data-cost-row]').first();
 await cost.locator('[data-review-field="amount"]').fill('200');await cost.locator('[data-review-field="paid"]').fill('50');await cost.locator('[data-review-field="status"]').selectOption('confirmed');
 await box.locator('[data-review-save]').click();assert.match(await box.locator('[data-review-summary]').innerText(),/50,00/);
 await box.locator('summary').filter({hasText:'Φάκελος κρατήσεων'}).click();await box.locator('[data-review-add-booking]').click();
 const booking=box.locator('[data-booking-row]');await booking.locator('[data-review-field="label"]').fill('Ξενοδοχείο δοκιμής');await booking.locator('[data-review-field="reference"]').fill('TEST-123');
 await box.locator('[data-review-save]').click();
 const downloadPromise=page.waitForEvent('download');await box.locator('[data-review-export]').click();const dl=await downloadPromise;const bytes=await readFile(await dl.path()),data=JSON.parse(bytes);
 assert.equal(data.review.costs[0].paid,50);assert.equal(data.review.bookings[0].reference,'TEST-123');assert.equal(data.state.travelers.infants,1);
 // Import into a fresh browser context; preview never mutates state.
 const other=await browser.newPage({viewport:{width:390,height:844}});await other.goto(site);await other.waitForFunction(()=>window.HORIZON_TRIP_REVIEW);
 await other.locator('[data-trip-file]').setInputFiles({name:'trip.json',mimeType:'application/json',buffer:bytes});await other.locator('[data-import-apply]').waitFor();assert.equal(await other.evaluate(()=>state.origin),undefined);
 await other.locator('[data-import-apply]').click();await other.locator('.destination .actions a').filter({hasText:'Τι να κάνεις'}).click();await other.locator('.hz-itinerary-editor .hz-trip-review').waitFor();
 assert.match(await other.locator('.hz-slot-text').first().inputValue(),/Δική μου στάση/);
 assert.match(await other.locator('.hz-trip-review [data-review-summary]').innerText(),/50,00/);
 assert.equal(await other.locator('[data-booking-row] [data-review-field="reference"]').inputValue(),'TEST-123');
 assert.equal(await other.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 await other.locator('.hd-close').click();await other.locator('[data-trip-file]').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"format":"other"}')});await other.waitForFunction(()=>document.querySelector('[data-import-preview]').textContent.includes('Δεν έγινε εισαγωγή'));
 assert.equal(await other.evaluate(()=>state.origin),'Αθήνα');assert.equal(await other.locator('[data-import-apply]').isVisible(),false);
 await page.locator('.hd-close').click();await page.evaluate(()=>{state.dates.from='2027-03-11';renderResults();});await page.locator('.destination .actions a').filter({hasText:'Τι να κάνεις'}).click();await page.locator('.hz-itinerary-editor .hz-trip-review').waitFor();assert.equal(await page.locator('[data-booking-row]').count(),0);
 await page.locator('.hz-itinerary-editor .hz-trip-review').scrollIntoViewIfNeeded();await mkdir('artifacts',{recursive:true});await page.screenshot({path:'artifacts/trip-review-mobile.png'});
 assert.deepEqual(errors,[]);console.log('PASS: cost provenance, bookings, mobile backup/import roundtrip, escaped text, preview confirmation, invalid import and changed-trip isolation');
}finally{await browser.close();}
