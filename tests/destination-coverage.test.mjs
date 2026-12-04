import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const context={window:{addEventListener(){}},console};vm.createContext(context);
vm.runInContext(readFileSync('destinations-data.js','utf8'),context);
const all=context.window.HORIZON_DESTINATIONS,coverage=context.window.HORIZON_DESTINATION_COVERAGE;
test('complete coverage sets resolve to distinct, usable catalog entries',()=>{
  assert.equal(coverage.europeanCapitals.length,51);assert.equal(coverage.prefectureCapitals.length,51);assert.equal(coverage.populousIslands.length,50);
  assert.equal(new Set(all.map(d=>d.name)).size,all.length);
  for(const rows of [coverage.europeanCapitals,coverage.prefectureCapitals]){assert.equal(new Set(rows.map(x=>x.name)).size,rows.length);for(const row of rows)assert.ok(all.some(d=>d.name===row.name),row.name);}
  assert.equal(new Set(coverage.populousIslands).size,50);
  for(const name of coverage.populousIslands)assert.ok(all.find(d=>d.name===name)?.coverageGroups.includes('islands50'),name);
  for(const d of all){assert.ok(d.transport.length,d.name);for(const field of ['daily','travel','activity'])assert.ok(Number.isFinite(d[field])&&d[field]>0,`${d.name}: ${field}`);}
});
test('prefecture seats, capitals and population selection handle common mistakes',()=>{
  const seat=p=>coverage.prefectureCapitals.find(x=>x.prefecture===p)?.name;
  assert.equal(seat('Αιτωλοακαρνανίας'),'Μεσολόγγι');assert.equal(seat('Πέλλας'),'Έδεσσα');assert.equal(seat('Κυκλάδων'),'Ερμούπολη');assert.equal(seat('Λασιθίου'),'Άγιος Νικόλαος');
  for(const name of ['Βέρνη','Βαλέτα','Λευκωσία','Άγκυρα','Αστάνα','Πρίστινα','Πόλη του Βατικανού'])assert.ok(coverage.europeanCapitals.some(x=>x.name===name),name);
  for(const name of ['Σαλαμίνα','Σπέτσες','Πόρος','Ύδρα','Παξοί','Αντίπαρος','Φούρνοι','Κάσος'])assert.ok(coverage.populousIslands.includes(name),name);
  for(const name of ['Ψαρά','Σίκινος','Άγιος Ευστράτιος'])assert.ok(!coverage.populousIslands.includes(name),name+' is an area-list trap');
  for(const name of ['Ρόδος','Κέρκυρα','Λευκάδα','Χίος','Ζάκυνθος','Σάμος']){assert.ok(all.find(d=>d.name===name)?.island);assert.equal(all.find(d=>d.name===`${name} (πόλη)`)?.type,'city');}
});
test('transport does not invent island airports or mainland access for island cities',()=>{
  for(const name of ['Ύδρα','Σπέτσες','Αντίπαρος','Φούρνοι','Ιθάκη','Αμοργός'])assert.deepEqual([...all.find(d=>d.name===name).transport],['ferry']);
  for(const name of ['Εύβοια','Λευκάδα'])assert.deepEqual([...all.find(d=>d.name===name).transport],['car','bus']);
  for(const name of ['Μυτιλήνη','Ερμούπολη','Ρόδος (πόλη)'])assert.ok(!all.find(d=>d.name===name).transport.includes('car'));
  assert.ok(all.find(d=>d.name==='Σύρος').transport.includes('plane'));
});
