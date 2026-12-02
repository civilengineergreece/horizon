/* Shared validation and calculations; no network, credentials or DOM. */
(()=>{
'use strict';
const fail=message=>{throw new Error(message);};
const text=(v,max=2000)=>typeof v==='string'&&v.length<=max?v:fail('Μη έγκυρο ή πολύ μεγάλο κείμενο.');
const number=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max?v:fail('Μη έγκυρος αριθμός.');
const integer=(v,min,max)=>Number.isInteger(number(v,min,max))?v:fail('Απαιτείται ακέραιος.');
const list=(v,max)=>Array.isArray(v)&&v.length<=max?v:fail('Μη έγκυρη λίστα.');
const choice=(v,values)=>values.includes(v)?v:fail('Μη έγκυρη επιλογή.');
function date(v){if(v==='')return '';text(v,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v+'T00:00:00Z'))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)fail('Μη έγκυρη ημερομηνία.');return v;}
function time(v){text(v,5);if(v&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))fail('Μη έγκυρη ώρα.');return v;}
const minutes=v=>v?Number(v.slice(0,2))*60+Number(v.slice(3)):null;
function source(v){text(v,1000);if(!v)return '';let u;try{u=new URL(v);}catch{fail('Η πηγή πρέπει να είναι σύνδεσμος https.');}if(u.protocol!=='https:'||u.username||u.password)fail('Η πηγή πρέπει να είναι ασφαλής σύνδεσμος https.');return u.href;}
function money(v){if(v===null)return null;const n=number(v,0,1e7);if(Math.abs(n*100-Math.round(n*100))>1e-6)fail('Έως δύο δεκαδικά στα ποσά.');return n;}
const costs=['Μεταφορά','Διαμονή','Καύσιμα','Διόδια','Αποσκευές','Τοπικές μετακινήσεις','Φαγητό','Δραστηριότητες','Τέλη','Λοιπά'];
function validateReview(v){
 if(!v||typeof v!=='object')fail('Μη έγκυρος έλεγχος ταξιδιού.');
 const p=v.profile||{};
 return {profile:{pace:choice(p.pace||'normal',['relaxed','normal','active']),restStart:time(p.restStart||''),restEnd:time(p.restEnd||''),dayEnd:time(p.dayEnd||''),stroller:p.stroller===true,stepFree:p.stepFree===true},
 checks:list(v.checks||[],30).map(x=>choice(x,['cot','childSeats','ages','baggage','transfers','rooms','documents','tickets'])),
 costs:list(v.costs||[],100).map(x=>{const amount=money(x.amount),paid=money(x.paid??0);if(paid===null||paid>(amount??0))fail('Το πληρωμένο ποσό δεν μπορεί να ξεπερνά το γνωστό σύνολο.');const status=choice(x.status,['unknown','estimate','quote','confirmed']);if(status==='unknown'&&amount!==null||status!=='unknown'&&amount===null)fail('Συμπλήρωσε ποσό ή δήλωσε άγνωστο κόστος.');return {label:text(x.label,120),category:choice(x.category,costs),amount,paid,status,source:source(x.source||''),checked:date(x.checked||'')};}),
 bookings:list(v.bookings||[],50).map(x=>({label:text(x.label,120),reference:text(x.reference||'',120),status:choice(x.status,['pending','booked','cancelled']),date:date(x.date||''),time:time(x.time||''),deadline:date(x.deadline||''),contact:text(x.contact||'',300),source:source(x.source||''),notes:text(x.notes||'',2000)})),
 alternatives:list(v.alternatives||[],14).map(x=>({day:integer(x.day,1,14),rain:text(x.rain||'',2000),relaxed:text(x.relaxed||'',2000)})),
 timing:list(v.timing||[],300).map(x=>({day:integer(x.day,1,14),index:integer(x.index,0,99),text:text(x.text,2000),duration:x.duration===null?null:integer(x.duration,0,1440),transfer:x.transfer===null?null:integer(x.transfer,0,1440),opens:time(x.opens||''),closes:time(x.closes||''),source:source(x.source||''),checked:date(x.checked||''),access:choice(x.access||'unknown',['unknown','yes','no'])}))};
}
function totals(rows){let known=0,paid=0,estimate=0,unknown=0;for(const r of rows){if(r.amount===null){unknown++;continue;}known+=r.amount;paid+=r.paid;if(r.status==='estimate')estimate+=r.amount;}const round=n=>Math.round(n*100)/100;return {known:round(known),paid:round(paid),remainingKnown:round(known-paid),estimate:round(estimate),unknown};}
function familyFare(party,outbound,inbound=null){
 const count=integer(party.adults,1,12)+integer(party.children,0,8)+integer(party.infants,0,8);
 const legs=[outbound,...(inbound===null?[]:[inbound])];let known=0,unknown=0;
 for(const leg of legs){if(list(leg,28).length!==count)fail('Χρειάζεται ξεχωριστός ναύλος για κάθε ταξιδιώτη.');for(const raw of leg){const value=money(raw);if(value===null)unknown++;else known+=value;}}
 return {known:Math.round(known*100)/100,unknown,complete:unknown===0,legs:legs.length};
}
function analyse(days,review){
 const issues=[];const p=review.profile;
 if(p.restStart&&p.restEnd&&minutes(p.restEnd)<=minutes(p.restStart))issues.push('Το τέλος διαλείμματος πρέπει να είναι μετά την αρχή του.');
 for(const day of days){
  const rows=day.rows||[];
  const paceLimit={relaxed:3,normal:5,active:7}[p.pace];
  if(rows.length>paceLimit)issues.push(`Ημέρα ${day.day}: ${rows.length} στάσεις· επανεξέτασε τον φόρτο για τον επιλεγμένο ρυθμό (ενδεικτικό όριο ${paceLimit}).`);
  rows.forEach((row,index)=>{
   const a=review.timing.find(x=>x.day===day.day&&x.index===index&&x.text===row.text),start=minutes(row.time);
   const prefix=`Ημέρα ${day.day}, στάση ${index+1}`;
   if(start===null){issues.push(prefix+': λείπει ώρα.');return;}
   if(!a||a.duration===null){issues.push(prefix+': λείπει διάρκεια επίσκεψης.');return;}
   const end=start+a.duration,next=rows[index+1],nextStart=next?minutes(next.time):null;
   if(end>1440)issues.push(prefix+': η διάρκεια περνά στην επόμενη ημέρα.');
   if(next&&a.transfer===null)issues.push(prefix+': λείπει χρόνος μετάβασης στην επόμενη στάση.');
   if(nextStart!==null&&end+(a.transfer??0)>nextStart)issues.push(prefix+': δεν επαρκεί ο χρόνος μέχρι την επόμενη στάση.');
   if(a.opens&&start<minutes(a.opens)||a.closes&&end>minutes(a.closes))issues.push(prefix+': εκτός δηλωμένου ωραρίου.');
   if(a.opens&&a.closes&&minutes(a.closes)<=minutes(a.opens))issues.push(prefix+': έλεγξε το ωράριο· νυχτερινά ωράρια χρειάζονται χειροκίνητη επιβεβαίωση.');
   if(!a.source||!a.checked)issues.push(prefix+': δεν έχει καταγραφεί πηγή και ημερομηνία ελέγχου.');
   if(p.dayEnd&&end>minutes(p.dayEnd))issues.push(prefix+': ξεπερνά την επιθυμητή ώρα τέλους ημέρας.');
   if(p.restStart&&p.restEnd&&start<minutes(p.restEnd)&&end>minutes(p.restStart))issues.push(prefix+': συμπίπτει με το διάλειμμα της παρέας.');
   if((p.stroller||p.stepFree)&&a.access!=='yes')issues.push(prefix+': η πρόσβαση για τις ανάγκες σας δεν έχει δηλωθεί κατάλληλη.');
  });
 }
 return issues;
}
function scope(s,name){return JSON.stringify({name,origin:s.origin,dates:s.dates,duration:Number(s.duration),travelers:s.travelers});}
function validateBackup(v){
 if(!v||v.format!=='horizon-trip'||v.version!==1)fail('Το αρχείο δεν είναι υποστηριζόμενο αντίγραφο HORIZON.');
 const x=v.state||{},t=x.travelers||{},d=x.dates||{};
 const s={origin:text(x.origin,200),dates:{from:date(d.from),flex:integer(d.flex??0,0,3),...(d.oneWay===true?{oneWay:true}:{})},duration:integer(Number(x.duration),1,14),budget:{amount:number(x.budget?.amount,100,1e7),transport:choice(x.budget?.transport,['yes','no','all'])},travelers:{adults:integer(t.adults,1,12),children:integer(t.children,0,8),infants:integer(t.infants??0,0,8),childrenAges:list(t.childrenAges||[],8).map(a=>integer(a,2,11))},style:choice(x.style,['island','city','nature','mixed']),stay:choice(x.stay,['hotel','airbnb','camping','any']),transport:Array.isArray(x.transport)?list(x.transport,8).map(a=>text(a,40)):text(x.transport,40),interests:list(x.interests||[],50).map(a=>text(a,80)),special:text(x.special||'',3000)};
 if(!s.origin.trim()||!s.dates.from||s.travelers.childrenAges.length&&s.travelers.childrenAges.length!==s.travelers.children)fail('Ελλιπή στοιχεία ταξιδιού ή ηλικιών.');
 const it=v.itinerary||{},name=text(it.name,200),days=list(it.days,14).map((day,i)=>({day:integer(day.day,i+1,i+1),title:text(day.title,300),rows:list(day.rows,100).map(r=>({time:time(r.time),text:text(r.text,2000)})),notes:text(day.notes||'',5000),budget:{low:money(day.budget?.low),high:money(day.budget?.high)}}));
 if(!name.trim()||days.length!==s.duration||days.some(d=>d.budget.low===null||d.budget.high===null||d.budget.high<d.budget.low))fail('Οι ημέρες ή τα ημερήσια ποσά δεν συμφωνούν.');
 const timingSettings={};
 for(const k of ['arrivalAt','departureAt']){const raw=v.timingSettings?.[k]||'';if(raw){text(raw,16);if(raw.length!==16||raw[10]!=='T')fail('Μη έγκυρη ώρα άφιξης / αναχώρησης.');date(raw.slice(0,10));time(raw.slice(11));}timingSettings[k]=raw;}
 for(const k of ['checkIn','checkOut'])timingSettings[k]=time(v.timingSettings?.[k]||'');
 for(const k of ['arrivalGround','departureGround','accessibilityExtra']){const raw=v.timingSettings?.[k];timingSettings[k]=String(raw===undefined?(k==='accessibilityExtra'?0:60):integer(Number(raw),0,k==='accessibilityExtra'?180:600));}
 return {format:'horizon-trip',version:1,state:s,itinerary:{name,days,tripNotes:text(it.tripNotes||'',10000)},review:validateReview(v.review||{}),timingSettings};
}
globalThis.HORIZON_TRIP_REVIEW_CORE={validateReview,validateBackup,totals,familyFare,analyse,scope,costs,minutes};
})();
