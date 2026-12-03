import test from 'node:test';
import assert from 'node:assert/strict';
import '../ktel-sources.js';
const lookup=globalThis.HORIZON_KTEL_SOURCES.lookup;
test('KTEL references apply only to verified Athens routes and never imply family pricing',()=>{
  const nafplio=lookup('Αθήνα','Ναύπλιο');
  assert.equal(nafplio.oneWay,15.7);
  assert.equal(nafplio.roundTrip,29);
  assert.equal(lookup('Athens','Άργος').roundTrip,27);
  for(const name of ['Ναύπλιο','Άργος','Δελφοί']){
    const r=lookup('Αθήνα',name);
    assert.equal(r.live,false);
    assert.equal(r.familyTotal,null);
    assert.equal(r.childFare,null);
    assert.equal(r.infantFare,null);
    assert.equal(lookup('Θεσσαλονίκη',name),null);
  }
  assert.equal(lookup('Αθήνα','Δελφοί').oneWay,null);
  assert.equal(lookup('Αθήνα','Επίδαυρος'),null);
  assert.equal(lookup('', 'Ναύπλιο'),null);
});
