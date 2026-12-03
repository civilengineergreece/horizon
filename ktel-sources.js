(()=>{
'use strict';
const checked='2026-12-03';
const argolida={operator:'ΚΤΕΛ Αργολίδας',website:'https://www.ktelargolida.gr/',
  booking:'https://ktelbus.gr/arg/ticketweb/#/',
  fares:'https://www.ktelargolida.gr/τιμές-εισιτηρίων/'};
const routes={
  'ναυπλιο':{...argolida,destination:'Ναύπλιο',oneWay:15.70,roundTrip:29},
  'αργος':{...argolida,destination:'Άργος',oneWay:14.30,roundTrip:27},
  'δελφοι':{operator:'ΚΤΕΛ Φωκίδας',destination:'Δελφοί',website:'https://www.ktel-fokidas.gr/',
    timetable:'https://www.ktel-fokidas.gr/χειμερινά-δρομολόγια/delfoi-athina-delfoi/',
    booking:'https://ktelbus.gr/fok/ticketweb/',oneWay:null,roundTrip:null}
};
function norm(v){return String(v||'').trim().toLocaleLowerCase('el-GR').normalize('NFD').replace(/[\u0300-\u036f]/g,'');}
function lookup(origin,destination){
  if(!['αθηνα','athens','athina'].includes(norm(origin)))return null;
  const route=routes[norm(destination)];
  return route?{...route,checked,origin:'Αθήνα',live:false,childFare:null,infantFare:null,familyTotal:null}:null;
}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function euro(n){return new Intl.NumberFormat('el-GR',{style:'currency',currency:'EUR'}).format(n);}
function render(target,origin,destination,dates,travelers){
  const route=lookup(origin,destination);if(!route)return false;
  const link=(url,label)=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>';
  const prices=route.oneWay===null?'<p>Δεν έχει επαληθευτεί τιμοκατάλογος για αυτή τη διαδρομή.</p>':
    '<p>Δημοσιευμένος κανονικός ναύλος ανά εισιτήριο: <b>'+euro(route.oneWay)+' απλό</b> ή <b>'+euro(route.roundTrip)+' με επιστροφή</b>. Οι όροι χρήσης του εισιτηρίου επιστροφής χρειάζονται επιβεβαίωση.</p>';
  target.innerHTML='<div class="hz-surface-note" data-ktel-source><b>'+esc(route.operator)+' · Αθήνα → '+esc(route.destination)+'</b>'+
    '<p>Επίσημες πηγές · έλεγχος συνδέσμων/τιμοκαταλόγου: '+checked+'. Δεν υπάρχει live επιβεβαίωση θέσεων ή τιμής για τις ημερομηνίες σου.</p>'+
    '<p>Αναχώρηση: '+esc(dates?.from||'δεν ορίστηκε')+' · επιστροφή: '+esc(dates?.to||'δεν ορίστηκε')+'.</p>'+prices+
    '<p>'+link(route.website,'Επίσημη ιστοσελίδα')+' · '+link(route.booking,'Αναζήτηση / εισιτήρια στον επίσημο πωλητή')+
    (route.fares?' · '+link(route.fares,'Επίσημος τιμοκατάλογος'):'')+
    (route.timetable?' · '+link(route.timetable,'Δημοσιευμένο πρόγραμμα — έλεγξε εποχή και εξαιρέσεις'):'')+'</p>'+
    '<p>Στον πωλητή συμπλήρωσε ξανά διαδρομή, ημερομηνίες και επιβάτες. Οι σύνδεσμοι δεν μεταφέρουν αυτόματα τις επιλογές σου.</p>'+
    '<p>Για την παρέα σου ('+esc(travelers?.adults??0)+' ενήλικες, '+esc(travelers?.children??0)+' παιδιά, '+esc(travelers?.infants??0)+' βρέφη), επιβεβαίωσε ηλικιακά όρια, ξεχωριστή θέση/εισιτήριο βρέφους, καρότσι, αποσκευές και το συνολικό ποσό και των δύο σκελών.</p>'+
    '<p><b>Οικογενειακό τελικό κόστος: άγνωστο.</b> Δεν εφαρμόζεται αυτόματη παιδική έκπτωση ούτε μηδενική χρέωση βρέφους. Ο τιμοκατάλογος αποτελεί καταγραφή πηγής, όχι εγγυημένη μελλοντική τιμή, και δεν αλλάζει το budget.</p></div>';
  return true;
}
globalThis.HORIZON_KTEL_SOURCES={lookup,render};
})();
