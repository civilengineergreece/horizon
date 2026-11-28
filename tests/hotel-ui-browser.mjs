import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {chromium} from 'playwright';

const site=process.env.HORIZON_TEST_URL||'http://127.0.0.1:8765/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1280,height:960}});
let searches=0,detailSearches=0;
try{
  await page.route(/\/hotel-details$/,async route=>{
    detailSearches++;
    const body=route.request().postDataJSON();
    assert.equal(body.propertyToken,'ChgITestHotelRoomToken2026');
    assert.equal(body.adults,2);assert.equal(body.infants,1);
    assert.equal(body.checkInDate,'2026-12-04');
    assert.equal(body.checkOutDate,'2026-12-06');
    await route.fulfill({status:200,contentType:'application/json',
      headers:{'access-control-allow-origin':'*'},
      body:JSON.stringify({ok:true,provider:'Google Hotels Property Details via SerpApi',
        name:'Test Hotel Taxes Included',hotelClass:4,cribAdvertised:true,cribConfirmedForParty:false,
        propertyUrl:'https://example.com/hotel',propertyPhone:'+30 2310 123456',
        retrievedAt:new Date().toISOString(),
        offers:[{seller:'Test Hotel Direct',official:true,roomName:'Double Room · Cot on request',
          numGuests:2,capacityStatus:'listed_capacity_sufficient_for_non_infants',total:270,currency:'EUR',
          taxStatus:'provider_reports_after_taxes_fees',bookingUrl:'https://example.com/booking',
          freeCancellation:true,freeCancellationUntil:'2026-12-01',freeCancellationUntilTime:'6:00pm',
          breakfastIncluded:true,beds:[{type:'Queen',count:1}],
          infantCotStatus:'unverified_contact_property'}]})});
  });
  await page.route(/\/stays(\?|$)/,async route=>{
    const u=new URL(route.request().url());
    searches++;
    assert.equal(route.request().method(),'GET','Client bridge should cache equivalent hotel search as GET');
    assert.equal(u.searchParams.get('destination'),'Θεσσαλονίκη');
    assert.equal(u.searchParams.get('adults'),'2');
    assert.equal(u.searchParams.get('children'),'0');
    assert.equal(u.searchParams.get('infants'),'1');
    await route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},
      body:JSON.stringify({ok:true,provider:'Google Hotels via SerpApi',nights:2,adults:2,children:0,infants:1,currency:'EUR',
        results:[
          {id:'taxed',propertyToken:'ChgITestHotelRoomToken2026',type:'hotel',name:'Test Hotel Taxes Included',hotelClass:4,rating:4.8,nightly:120,total:250,taxStatus:'provider_reports_after_taxes_fees',totalPriceBasis:'provider_reported',currency:'EUR',amenities:['WiFi']},
          {id:'unpriced',name:'Test Hotel Nightly Only',hotelClass:3,rating:4.2,nightly:70,total:null,totalEstimate:140,taxStatus:'total_not_provided',totalPriceBasis:'estimated_nightly_times_nights',currency:'EUR',amenities:['WiFi']}
        ],retrievedAt:new Date().toISOString(),cache:{hit:false}})});
  });
  await page.goto(site,{waitUntil:'domcontentloaded',timeout:45000});
  await page.waitForFunction(()=>Array.isArray(window.HORIZON_DESTINATIONS)&&
    window.HORIZON_DESTINATIONS.some(x=>x.name==='Θεσσαλονίκη')&&
    !!document.querySelector('script[data-horizon-hotels-panel]')&&
    typeof window.renderResults==='function', {timeout:20000});
  await page.waitForTimeout(900);
  await page.evaluate(()=>{
    state={origin:'Αθήνα',dates:{from:'2026-12-04',flex:0},duration:3,
      budget:{amount:1500,transport:'all'},travelers:{adults:2,children:0,infants:1},
      style:'city',stay:'hotel',transport:'plane',interests:['history'],special:''};
    const dest=window.HORIZON_DESTINATIONS.find(x=>x.name==='Θεσσαλονίκη');
    scored=[scoreDest(dest)];
    document.getElementById('questionCard').classList.add('hidden');
    document.getElementById('resultsCard').classList.remove('hidden');
    document.querySelector('.progress-card')?.classList.add('hidden');
    window.renderResults('match','all');
  });
  const card=page.locator('.destination').filter({hasText:'Θεσσαλονίκη'});
  await card.waitFor({timeout:15000});
  await card.locator('.actions a').filter({hasText:'διαμον'}).first().click();
  await page.locator('.hz-hotels-panel .hz-stay-load').waitFor({timeout:15000});
  assert.ok((await page.locator('.hz-hotels-panel').innerText()).includes('βρέφ'));
  await page.locator('.hz-stay-load').click();
  await page.locator('.hz-stay-card').first().waitFor({timeout:15000});
  assert.equal(searches,1);
  const cards=await page.locator('.hz-stay-card').allInnerTexts();
  assert.equal(cards.length,2);
  const real=cards.find(x=>x.includes('Test Hotel Taxes Included'));
  const estimate=cards.find(x=>x.includes('Test Hotel Nightly Only'));
  assert.ok(real?.includes('250'), 'Google Hotels reported whole-trip total must be displayed');
  assert.ok(real?.includes('Η πηγή περιλαμβάνει φόρους/τέλη'), 'Clearly label reported tax basis');
  assert.ok(real?.includes('6,00'), 'Expected 4-star Dec 2026 two-night climate fee €6 should be separately shown');
  assert.ok(estimate?.includes('Εκτίμηση'), 'Nightly-only must not be shown as verified total');
  assert.ok(estimate?.includes('140'), 'Nightly-only indicative multiplication is visible as estimate');
  assert.ok(estimate?.includes('φόροι/τέλη άγνωστοι'), 'Taxes disclaimer shown');

  const choiceCard=page.locator('.hz-stay-card').filter({hasText:'Test Hotel Taxes Included'});
  const rejected=page.locator('.hz-stay-card').filter({hasText:'Test Hotel Nightly Only'});
  assert.equal(await rejected.locator('.hz-hotel-select').count(),0,'Estimated nightly stays cannot be chosen as a live quote');
  await choiceCard.locator('.hz-hotel-select').click();
  const selection=await page.evaluate(()=>{
    const key=Object.keys(localStorage).find(k=>k.startsWith('hz-hotel-selection-v1:'));
    return key?JSON.parse(localStorage.getItem(key)):null;
  });
  assert.equal(selection.total,250);
  assert.equal(selection.nights,2);
  assert.equal(selection.infants,1);
  assert.equal(selection.bookingStatus,'quote_only_not_checked_out');
  assert.equal(selection.possibleClimateFeeEUR,6,'Statutory tax exposure is recorded separately');
  assert.equal(selection.climateFeeIncluded,null,'Do not assume fee already included or excluded');
  assert.equal(selection.bookingKind,'property_list_quote');

  await choiceCard.locator('[data-hotel-details-index]').click();
  const room=page.locator('.hz-hotel-offer').filter({hasText:'Test Hotel Direct'});
  await room.waitFor({timeout:15000});
  assert.equal(detailSearches,1,'Property detail API should be requested on demand');
  const hotelContact=page.locator('.hz-hotel-detail');
  assert.equal(await hotelContact.locator('.hz-hotel-property-link').getAttribute('href'),'https://example.com/hotel');
  assert.equal(await hotelContact.locator('.hz-hotel-property-phone').getAttribute('href'),'tel:+302310123456');
  assert.ok((await hotelContact.innerText()).includes('δεν εγγυώνται δωμάτιο ή κούνια'));
  console.log('Hotel direct contact: PASS — source website and sanitized click-to-call phone');
  const detailsText=await room.innerText();
  assert.ok(detailsText.includes('Δωρεάν ακύρωση'));
  assert.ok(detailsText.includes('Η κούνια/διαμονή βρέφους δεν έχει επιβεβαιωθεί'));
  assert.ok(detailsText.includes('270,00'));
  assert.ok(detailsText.includes('Πρωινό: περιλαμβάνεται'));
  assert.ok(detailsText.includes('6:00pm'));
  assert.ok(detailsText.includes('Queen'));
  await page.waitForFunction(()=>!!window.HorizonHotelCheckoutAudit,null,{timeout:12000});
  assert.ok((await room.locator('a').getAttribute('href')).startsWith('https://example.com/booking'));
  await room.locator('[data-hotel-room-index]').click();
  const selectedRoom=await page.evaluate(()=>{
    const key=Object.keys(localStorage).find(k=>k.startsWith('hz-hotel-selection-v1:'));
    return key?JSON.parse(localStorage.getItem(key)):null;
  });
  assert.equal(selectedRoom.total,270,'Actual room replaces property list price');
  assert.equal(selectedRoom.bookingKind,'named_room_offer');
  assert.equal(selectedRoom.roomName,'Double Room · Cot on request');
  assert.equal(selectedRoom.seller,'Test Hotel Direct');
  assert.equal(selectedRoom.possibleClimateFeeEUR,6);
  assert.equal(selectedRoom.bookingStatus,'quote_only_not_checked_out');
  console.log('Room details: PASS — requested party, price, cancellation, cot disclaimer and safe link');

  await room.locator('[data-checkout-offer-index]').click();
  const audit=page.locator('.hz-hotel-checkout-audit');
  await audit.waitFor({timeout:5000});
  assert.ok((await audit.innerText()).includes('δεν επαληθεύονται αυτόματα'));
  assert.ok((await audit.locator('.hz-checkout-inquiry').inputValue()).includes('βρεφική κούνια'));

  await audit.locator('[data-hotel-audit-save]').click();
  assert.ok((await audit.locator('[data-checkout-message]').innerText()).includes('δεν αλλάζει το budget'));
  let intermediate=await page.evaluate(()=>{
    const k=Object.keys(localStorage).find(x=>x.startsWith('hz-hotel-selection-v1:'));
    return k?JSON.parse(localStorage.getItem(k)):null;
  });
  assert.equal(intermediate.total,270,'Incomplete review must preserve source room quote');

  await audit.locator('[name=checkoutSource]').selectOption('seller_checkout');
  await audit.locator('[name=checkoutTotal]').fill('286,25');
  await audit.locator('[name=totalCoverage]').selectOption('all_in');
  await audit.locator('[name=cribStatus]').selectOption('paid');
  await audit.locator('[name=cribFee]').fill('12,50');
  await audit.locator('[name=cribChargeLocation]').selectOption('included');
  await audit.locator('[name=roomsCount]').fill('1');
  await audit.locator('[name=climateStatus]').selectOption('included');
  for(const name of ['datesConfirmed','partyConfirmed','roomConfirmed','infantIncluded','infantAccepted','allRoomsConfirmed','cancellationReviewed'])
    await audit.locator('[name='+name+']').check();
  await audit.locator('[data-hotel-audit-save]').click();
  const final=await page.evaluate(()=>{
    const k=Object.keys(localStorage).find(x=>x.startsWith('hz-hotel-selection-v1:'));
    return k?JSON.parse(localStorage.getItem(k)):null;
  });
  assert.equal(final.bookingStatus,'checkout_user_reported_not_booked');
  assert.equal(final.userCheckoutTotal,286.25);
  assert.equal(final.total,286.25);
  assert.equal(final.cribFee,12.5);
  assert.equal(final.climateFeeIncluded,true);
  assert.equal(final.reviewEvidence,'manual_seller_checkout');
  assert.equal(final.possibleClimateFeeEUR,6);
  assert.ok((await audit.locator('[data-checkout-message]').innerText()).includes('ΔΕΝ πραγματοποιήθηκε κράτηση'));
  console.log('Seller checkout audit: PASS — incomplete rejected, manual all-in accepted, no doubled cot/climate fee, not booked');


  const stayBreak=card.locator('.break').filter({hasText:'δηλωμένο checkout'});
  await stayBreak.waitFor({timeout:5000});
  await page.waitForFunction(()=>[...document.querySelectorAll('.destination .break')].some(el=>el.innerText.includes('δηλωμένο checkout')&&el.innerText.includes('286,25')),null,{timeout:5000});
  assert.ok((await stayBreak.innerText()).includes('286,25'),'Manually reported all-in total should replace original room quote');
  const expected=await page.evaluate(()=>{
    const r=scored.find(x=>x.name==='Θεσσαλονίκη');
    return Math.round((r.total-r.transport-r.accommodation+286.25+305.38+30)*100)/100;
  });
  await page.evaluate(()=>{
    const key='hz-flight-selection-v2:hz-flights-v2:'+
      ['Αθήνα','Θεσσαλονίκη','2026-12-04','2026-12-06',2,0,1].join('|');
    localStorage.setItem(key,JSON.stringify({at:Date.now(),editedAt:Date.now(),
      origin:'Αθήνα',destination:'Θεσσαλονίκη',from:'2026-12-04',to:'2026-12-06',
      travelers:{adults:2,children:0,infants:1},
      fare:305.38,extras:30,scope:'roundtrip',bookingStatus:'quote_only_not_checked_out'}));
    document.dispatchEvent(new CustomEvent('horizon:live-flight-price',{detail:{destination:'Θεσσαλονίκη',selected:true}}));
  });
  await page.waitForTimeout(100);
  assert.ok((await card.locator('.cost').innerText()).includes(expected.toLocaleString('el-GR',{minimumFractionDigits:2,maximumFractionDigits:2})),
    'Hotel quote plus flight and airport ground fees should replace two estimates without double counting');
  console.log('Hotel budget: PASS — manual €286.25 checkout plus €305.38 flight and €30 ground, old hotel/air estimates removed');

  await page.evaluate(()=>{
    state.dates.oneWay=true;
    window.renderResults('match','all');
  });
  await page.waitForFunction(()=>[...document.querySelectorAll('.destination .break')].some(el=>
    el.innerText.includes('δηλωμένο checkout')&&el.innerText.includes('286,25')),null,{timeout:5000});
  assert.ok(!(await card.locator('.cost').innerText()).includes('με επιλεγμένη πτήση'),
    'Round-trip flight must be invalidated while the independently dated hotel stay remains selected');
  console.log('One-way flight: PASS — retains hotel checkout total without retaining the round-trip fare');

  await page.evaluate(()=>{
    state.dates.from='2026-12-10';
    scored=[scoreDest(window.HORIZON_DESTINATIONS.find(x=>x.name==='Θεσσαλονίκη'))];
    window.renderResults('match','all');
  });
  await page.waitForTimeout(100);
  const refreshed=page.locator('.destination').filter({hasText:'Θεσσαλονίκη'});
  assert.equal(await refreshed.locator('.break').filter({hasText:'δηλωμένο checkout'}).count(),0,
    'Hotel quote from old dates must not count after changing trip dates');
  console.log('Hotel quote date safety: PASS');

  console.log('RESULT: PASS — hotel occupancy, tax truth, selected quote budget integration and stale-date safety in Chrome');
}catch(e){
  console.error('RESULT: FAIL',e?.stack||String(e));process.exitCode=1;
  mkdirSync('artifacts',{recursive:true});
  await page.screenshot({path:'artifacts/horizon-hotel-ui-failure.png',fullPage:true}).catch(()=>{});
}finally{await browser.close();}
