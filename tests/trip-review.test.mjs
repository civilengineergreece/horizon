import test from 'node:test';
import assert from 'node:assert/strict';
import '../trip-review-core.js';
const C=globalThis.HORIZON_TRIP_REVIEW_CORE;
const expense=(amount,status='estimate',paid=0)=>({label:'Μεταφορά',category:'Μεταφορά',amount,paid,status});
const backup=()=>({format:'horizon-trip',version:1,state:{origin:'Αθήνα',dates:{from:'2027-03-10'},duration:1,budget:{amount:1000,transport:'yes'},travelers:{adults:2,children:1,infants:1,childrenAges:[7]},style:'city',stay:'hotel',transport:['plane'],interests:['history'],special:''},itinerary:{name:'Θεσσαλονίκη',days:[{day:1,title:'Πρώτη',rows:[{time:'10:00',text:'Μουσείο'}],budget:{low:10,high:20}}]},review:{}});
test('known, paid, remaining and unknown expenses are distinct and not double counted',()=>{
 const r=C.validateReview({costs:[expense(200,'confirmed',50),expense(20),expense(null,'unknown')]});
 assert.deepEqual(C.totals(r.costs),{known:220,paid:50,remainingKnown:170,estimate:20,unknown:1});
});
test('rejects negative amounts, excess payments, false zero unknowns and unsafe links',()=>{
 for(const row of [expense(-1),expense(10,'confirmed',11),expense(0,'unknown'),expense(null,'quote'),{...expense(10),source:'javascript:alert(1)'},expense(1.234)])assert.throws(()=>C.validateReview({costs:[row]}));
 assert.equal(C.validateReview({costs:[expense(0,'confirmed')]}).costs[0].amount,0);
});
test('backup reconstructs only permitted fields and preserves infant/child identity',()=>{
 const b=backup();b.state.email='private@test.test';b.state.apiKey='never';b.extra='ignored';
 const v=C.validateBackup(b);assert.equal(v.state.travelers.infants,1);assert.deepEqual(v.state.travelers.childrenAges,[7]);assert.equal(v.state.email,undefined);assert.equal(v.state.apiKey,undefined);assert.equal(v.extra,undefined);
 assert.equal(C.validateBackup(JSON.parse(JSON.stringify(v))).itinerary.days[0].rows[0].text,'Μουσείο');
});
test('backup rejects invalid version, dates, guest counts, budgets and mismatched days',()=>{
 for(const mutate of [b=>b.version=2,b=>b.state.dates.from='2027-02-30',b=>b.state.travelers.adults=0,b=>b.state.travelers.childrenAges=[1],b=>b.itinerary.days=[],b=>b.itinerary.days[0].budget.high=1,b=>b.itinerary.days[0].rows[0].time='25:00']){const b=backup();mutate(b);assert.throws(()=>C.validateBackup(b));}
});
test('timing checks include transfer, opening times, family break and access',()=>{
 const r=C.validateReview({profile:{restStart:'11:00',restEnd:'12:00',dayEnd:'11:30',stroller:true},timing:[{day:1,index:0,text:'Μουσείο',duration:120,transfer:30,opens:'10:30',closes:'11:00'}]});
 const issues=C.analyse([{day:1,rows:[{time:'10:00',text:'Μουσείο'},{time:'12:10',text:'Γεύμα'}]}],r).join(' ');
 for(const pattern of [/επαρκεί/,/ωραρίου/,/διάλειμμα/,/τέλους/,/πρόσβαση/,/πηγή/])assert.match(issues,pattern);
});
test('changed activity invalidates prior evidence; missing times stay unknown',()=>{
 const r=C.validateReview({timing:[{day:1,index:0,text:'Παλιά στάση',duration:30,transfer:0}]});
 assert.match(C.analyse([{day:1,rows:[{time:'10:00',text:'Νέα στάση'}]}],r).join(' '),/λείπει διάρκεια/);
 assert.match(C.analyse([{day:1,rows:[{time:'',text:'Νέα στάση'}]}],r).join(' '),/λείπει ώρα/);
});
test('trip scope changes with dates, origin, destination and exact child ages',()=>{
 const s=backup().state,k=C.scope(s,'Αθήνα');for(const x of [{...s,origin:'Πάτρα'},{...s,dates:{from:'2027-03-11'}},{...s,travelers:{...s.travelers,childrenAges:[8]}}])assert.notEqual(C.scope(x,'Αθήνα'),k);
 assert.notEqual(C.scope(s,'Σύρος'),k);
});
test('arrival/departure settings survive backup and reject invalid timestamps',()=>{
 const b=backup();b.timingSettings={arrivalAt:'2027-03-10T10:00',departureAt:'2027-03-10T20:00',arrivalGround:'45'};
 assert.equal(C.validateBackup(b).timingSettings.arrivalGround,'45');b.timingSettings.arrivalAt='2027-02-30T10:00';assert.throws(()=>C.validateBackup(b));
});

test('family fares require every adult, child and infant on both legs',()=>{
 const party={adults:2,children:1,infants:1};
 assert.deepEqual(C.familyFare(party,[20,20,10,null],[25,25,12.5,0]),{known:112.5,unknown:1,complete:false,legs:2});
 assert.deepEqual(C.familyFare(party,[20,20,10,0]),{known:50,unknown:0,complete:true,legs:1});
 assert.throws(()=>C.familyFare(party,[20,20,10]));
 assert.throws(()=>C.familyFare(party,[20,20,10,-1]));
});
