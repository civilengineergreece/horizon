/* Published toll schedule, not a routing engine or a live traffic feed. */
(()=>{
'use strict';
const source='https://www.olympiaodos.gr/Diodia-OLYMPIA-PASS/Times-diodion/';
const stations=[['elefsina','Ελευσίνα',250],['isthmos','Ισθμός',210],['kiato','Κιάτο',270],['eleonas','Ελαιώνας',380],['rio','Ρίο',270],['patra','Πάτρα',360],['pyrgos','Πύργος',210]];
const routes={corinth:{label:'Ελευσίνα → Ισθμός: μετωπικοί σταθμοί Ελευσίνας και Ισθμού',ids:['elefsina','isthmos']},rio:{label:'Ελευσίνα → Ρίο: πέντε μετωπικοί σταθμοί',ids:['elefsina','isthmos','kiato','eleonas','rio']},pyrgos:{label:'Ελευσίνα → Πύργος: επτά μετωπικοί σταθμοί',ids:stations.map(x=>x[0])}};
function dateValid(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;}
function numeric(v,min,max){if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw Error('Συμπλήρωσε έγκυρα στοιχεία καυσίμου, απόστασης και οχημάτων.');return v;}
function calculate(input){
 const route=routes[input.route];if(!route)throw Error('Επίλεξε έναν από τους τεκμηριωμένους άξονες.');
 const cars=numeric(input.cars,1,10);if(!Number.isInteger(cars))throw Error('Ο αριθμός οχημάτων πρέπει να είναι ακέραιος.');
 if(!dateValid(input.departure)||input.returnDate!==null&&!dateValid(input.returnDate))throw Error('Χρειάζονται έγκυρες ημερομηνίες μετάβασης και επιστροφής.');
 if(input.returnDate!==null&&input.returnDate<input.departure)throw Error('Η επιστροφή προηγείται της αναχώρησης.');
 if(input.category!==2)throw Error('Η παρούσα έκδοση καλύπτει μόνο την κατηγορία 2 της Ολυμπίας Οδού.');
 const legs=input.returnDate===null?1:2,km=numeric(input.kmOneWay,0.1,3000),consumption=numeric(input.consumption,0.1,50),price=numeric(input.pricePerL,0.01,10);
 const applicable=[input.departure,...(input.returnDate===null?[]:[input.returnDate])].every(d=>d>='2026-01-01'&&d<='2026-12-31');
 const selected=route.ids.map(id=>stations.find(s=>s[0]===id));
 const tollCents=selected.reduce((sum,s)=>sum+s[2],0)*legs*cars;
 const fuelCents=Math.round(km*legs*cars*consumption/100*price*100);
 return {route:route.label,stations:selected.map(s=>({name:s[1],perPass:s[2]/100})),cars,legs,distanceKm:km*legs*cars,fuel:fuelCents/100,tolls:applicable?tollCents/100:null,coveredTotal:applicable?(fuelCents+tollCents)/100:null,tariffApplicable:applicable,source,checked:'2026-12-02',validThrough:'2026-12-31'};
}
function mount(ed,box){
 const origin=String(typeof state==='undefined'?'':state.origin||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 if(!['αθηνα','athens'].includes(origin)||box.querySelector('[data-road-costs]'))return;
 const part=document.createElement('details');part.dataset.roadCosts='1';
 part.innerHTML=`<summary>ΙΧ από Αθήνα: καύσιμα και διόδια Ολυμπίας Οδού</summary><p>Υπολογισμός για συγκεκριμένο άξονα και τους αναγραφόμενους μετωπικούς σταθμούς, με δημοσιευμένες τιμές 2026. Δεν εντοπίζεται αυτόματα η διαδρομή σου. Αττική Οδός, Μορέας, πλευρικές είσοδοι/έξοδοι, στάθμευση και πλοίο δεν περιλαμβάνονται. Οι εκπτώσεις πομποδέκτη δεν εφαρμόζονται.</p><div class="hz-review-grid"><label>Άξονας που διασχίζεις ολόκληρο<select data-road-route>${Object.entries(routes).map(([id,r])=>`<option value="${id}">${r.label}</option>`).join('')}</select></label><label>Μετάβαση / επιστροφή<select data-road-direction><option value="return">Με επιστροφή από τον ίδιο άξονα</option><option value="oneway">Μόνο μετάβαση</option></select></label><label>Οχήματα κατηγορίας 2<input data-road-cars type="number" min="1" max="10" step="1" value="1"></label><label>Χιλιόμετρα μονής διαδρομής ανά όχημα<input data-road-km type="number" min="0.1" max="3000" step="0.1" placeholder="Από τη διαδρομή στον χάρτη"></label><label>Κατανάλωση λίτρα / 100 km<input data-road-consumption type="number" min="0.1" max="50" step="0.1" placeholder="Από το όχημά σου"></label><label>Τιμή καυσίμου € / λίτρο<input data-road-price type="number" min="0.01" max="10" step="0.001" placeholder="Τιμή πρατηρίου"></label></div><p>Κατηγορία 2: όχημα με ή χωρίς ρυμουλκούμενο, ύψους έως 2,20 m. Τα διόδια χρεώνονται ανά όχημα, όχι ανά ενήλικο, παιδί ή βρέφος. Δήλωσε τα οχήματα που πράγματι χρειάζεστε με τις θέσεις και τα παιδικά καθίσματα.</p><label><input type="checkbox" data-road-confirm> Έλεγξα ότι διασχίζω ολόκληρο τον επιλεγμένο άξονα και ότι το όχημα ανήκει στην κατηγορία 2.</label><button type="button" data-road-calculate>Υπολόγισε καύσιμα και διόδια</button><div data-road-result role="status">Συμπλήρωσε απόσταση, κατανάλωση και τιμή καυσίμου.</div><p><a href="${source}" target="_blank" rel="noopener noreferrer">Επίσημος τιμοκατάλογος Ολυμπίας Οδού</a> · έλεγχος 02/12/2026. Μετά το 2026 δεν εμφανίζεται σύνολο διοδίων μέχρι νέο έλεγχο.</p><p>Πρόχειρος υπολογισμός, χωρίς αποθήκευση ή αυτόματη προσθήκη στο budget. Στο αναλυτικό κόστος αντικατάστησε την αντίστοιχη εκτίμηση· μην προσθέσεις τα ίδια έξοδα δεύτερη φορά.</p>`;
 box.querySelector('[data-review-summary]').after(part);
 const result=part.querySelector('[data-road-result]'),v=name=>part.querySelector('[data-road-'+name+']').value;
 const clear=()=>{result.textContent='Τα στοιχεία άλλαξαν. Υπολόγισε ξανά.';};part.addEventListener('input',clear);part.addEventListener('change',clear);
 part.querySelector('[data-road-calculate]').onclick=()=>{
  try{
   if(!part.querySelector('[data-road-confirm]').checked)throw Error('Επιβεβαίωσε τον άξονα και την κατηγορία οχήματος.');
   const s=typeof state==='undefined'?{}:state,departure=s.dates?.from||'';
   const days=Number(s.duration);if(!Number.isInteger(days)||days<1||days>14)throw Error('Έλεγξε τη διάρκεια του ταξιδιού.');
   const returnDate=v('direction')==='oneway'?null:dateValid(departure)?new Date(Date.parse(departure+'T00:00:00Z')+(days-1)*86400000).toISOString().slice(0,10):'';
   const r=calculate({route:v('route'),cars:Number(v('cars')),category:2,kmOneWay:Number(v('km')),consumption:Number(v('consumption')),pricePerL:Number(v('price')),departure,returnDate});
   const money=n=>new Intl.NumberFormat('el-GR',{style:'currency',currency:'EUR'}).format(n);
   result.replaceChildren();const p=document.createElement('p');p.textContent=`${r.cars} όχημα/οχήματα · ${r.legs} κατεύθυνση/κατευθύνσεις · ${r.distanceKm.toFixed(1)} km συνολικά. Καύσιμα βάσει των στοιχείων σου: ${money(r.fuel)}.`;result.append(p);
   const list=document.createElement('ul');for(const station of r.stations){const li=document.createElement('li');li.textContent=station.name+': '+money(station.perPass)+' ανά διέλευση/όχημα — τιμοκατάλογος 2026';list.append(li);}result.append(list);
   const total=document.createElement('p');total.textContent=r.tariffApplicable?`Διόδια επιλεγμένου άξονα: ${money(r.tolls)}. Καύσιμα + αυτά τα διόδια: ${money(r.coveredTotal)}. Δεν είναι το πλήρες κόστος ταξιδιού.`:'Οι ημερομηνίες είναι εκτός του επιβεβαιωμένου τιμοκαταλόγου 2026. Διόδια και συνολικό ποσό: άγνωστα — οι παραπάνω τιμές εμφανίζονται μόνο ως ιστορική αναφορά.';result.append(total);
  }catch(e){result.textContent=e.message;}
 };
}
globalThis.HORIZON_ROAD_COSTS={calculate,mount,source,routes};
})();
