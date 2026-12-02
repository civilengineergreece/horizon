import test from 'node:test';
import assert from 'node:assert/strict';
import '../road-costs.js';
const calc=globalThis.HORIZON_ROAD_COSTS.calculate;
const input={route:'rio',cars:1,category:2,kmOneWay:200,consumption:7,pricePerL:2,departure:'2026-12-10',returnDate:'2026-12-12'};
test('Olympia tolls sum exact station cents, fuel and vehicles independently of party',()=>{
 const r=calc(input);assert.equal(r.tolls,27.6);assert.equal(r.fuel,56);assert.equal(r.coveredTotal,83.6);assert.equal(r.stations.length,5);
 assert.equal(calc({...input,cars:2,children:2,infants:1}).coveredTotal,167.2);
 assert.equal(calc({...input,returnDate:null}).coveredTotal,41.8);
 assert.equal(calc({...input,route:'corinth'}).tolls,9.2);
 assert.equal(calc({...input,route:'pyrgos'}).tolls,39);
});
test('unknown next-year or mixed-year tariffs never become a valid trip total',()=>{
 for(const x of [{departure:'2027-01-02',returnDate:'2027-01-04'},{departure:'2026-12-31',returnDate:'2027-01-01'}]){const r=calc({...input,...x});assert.equal(r.tolls,null);assert.equal(r.coveredTotal,null);assert.equal(r.fuel,56);}
});
test('invalid route, occupancy of vehicles, dates and fuel assumptions rejected',()=>{
 for(const x of [{route:'unknown'},{cars:1.5},{cars:0},{category:1},{departure:'2026-02-30'},{returnDate:'2026-12-01'},{kmOneWay:0},{consumption:NaN},{pricePerL:0}])assert.throws(()=>calc({...input,...x}));
});
