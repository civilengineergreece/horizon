(()=>{
'use strict';
const CONSENT_VERSION='2026-11-27';
const SCRIPT='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let turnstilePromise;
let capabilityRequest=null,capabilityCheckedAt=0;
const API_BASE=String(window.HORIZON_LIVE_CONFIG?.apiBase||'').replace(/\/$/,'');
function isReady(){const c=window.HORIZON_LIVE_CONFIG||{};return !!(c.emailPdfEndpoint&&c.turnstileSiteKey);}
async function discoverEmail(){
  if(capabilityRequest||Date.now()-capabilityCheckedAt<60000||!API_BASE)return;
  capabilityCheckedAt=Date.now();
  capabilityRequest=(async()=>{
    const config=window.HORIZON_LIVE_CONFIG;
    try{
      const response=await fetch(API_BASE+'/email-capabilities',{cache:'no-store',signal:AbortSignal.timeout(8000)});
      const data=await response.json();
      if(!response.ok||data.ok!==true||data.enabled!==true||data.consentVersion!==CONSENT_VERSION||
        !/^[A-Za-z0-9_-]{10,100}$/.test(data.turnstileSiteKey||''))throw new Error('Email unavailable');
      config.emailPdfEndpoint=API_BASE+'/email-pdf';config.turnstileSiteKey=data.turnstileSiteKey;
    }catch{delete config.emailPdfEndpoint;delete config.turnstileSiteKey;}
    finally{capabilityRequest=null;patch();}
  })();
  await capabilityRequest;
}
function status(editor,text,ok=false){
  let el=editor.querySelector('.hz-email-status');
  if(!el){el=document.createElement('p');el.className='hz-email-status';el.setAttribute('role','status');el.setAttribute('aria-live','polite');(editor.querySelector('.hz-pdf-box')||editor).append(el);}
  el.textContent=text;el.style.color=ok?'#8ae5b5':'#c3d0db';
}
function bytesToBase64(bytes){
  let bin='';const u=new Uint8Array(bytes),step=0x8000;
  for(let i=0;i<u.length;i+=step)bin+=String.fromCharCode(...u.subarray(i,i+step));
  return btoa(bin);
}
function patch(){
  const buttons=document.querySelectorAll('.hz-itinerary-editor [data-email-pdf],.hz-itinerary-editor [data-email-pdf-v2]');
  buttons.forEach(btn=>{
    btn.removeAttribute('data-email-pdf');
    btn.setAttribute('data-email-pdf-v2','1');
    const enabled=isReady();
    btn.disabled=btn.dataset.sending==='1';btn.textContent=enabled?'Αποστολή PDF στο email':'PDF μέσω της εφαρμογής email';
    btn.title=enabled?'':'Δωρεάν, χωρίς νέο λογαριασμό. Η αποστολή ολοκληρώνεται από εσένα στην εφαρμογή σου.';
    const editor=btn.closest('.hz-itinerary-editor');
    const consent=editor.querySelector('.hz-email-consent');
    if(consent){consent.hidden=!enabled;consent.style.display=enabled?'':'none';}
    const note=editor.querySelector('.hz-email-privacy');
    if(note)note.textContent=enabled?'Η αποστολή είναι προαιρετική. Μπορείς πάντα να κατεβάσεις το PDF χωρίς email.':'Χωρίς νέο λογαριασμό: ετοίμασε το PDF και άνοιξε την εφαρμογή email. Αν η συσκευή δεν υποστηρίζει κοινοποίηση αρχείων, επισύναψε το κατεβασμένο PDF χειροκίνητα. Δεν γίνεται αυτόματη αποστολή.';
  });
  if(buttons.length)void discoverEmail();
}
function burst(){[0,90,240,650,1300].forEach(ms=>setTimeout(patch,ms));}
function loadTurnstile(){
  if(window.turnstile?.render)return Promise.resolve(window.turnstile);
  if(!turnstilePromise)turnstilePromise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=SCRIPT;script.async=true;script.referrerPolicy='no-referrer';
    script.onload=()=>window.turnstile?.render?resolve(window.turnstile):
      reject(new Error('Αποτυχία φόρτωσης ελέγχου ασφαλείας'));
    script.onerror=()=>reject(new Error('Δεν φορτώθηκε ο έλεγχος ασφαλείας'));
    document.head.appendChild(script);
  }).catch(err=>{turnstilePromise=null;throw err;});
  return turnstilePromise;
}
async function initializeChallenge(editor,siteKey){
  const target=editor.querySelector('[data-email-turnstile]');
  if(!target)throw new Error('Δεν βρέθηκε η φόρμα ασφαλείας.');
  if(editor._hzEmailTurnstileWidget!==undefined)return;
  const widget=await loadTurnstile();
  // The token is not stored in localStorage, cookies or URL.
  editor._hzEmailTurnstileToken=null;
  editor._hzEmailTurnstileWidget=widget.render(target,{
    sitekey:siteKey,action:'email_pdf',theme:'dark',
    callback:token=>{editor._hzEmailTurnstileToken=token;status(editor,'Ο έλεγχος ολοκληρώθηκε. Πάτησε ξανά αποστολή PDF.');},
    'expired-callback':()=>{editor._hzEmailTurnstileToken=null;status(editor,'Ο έλεγχος έληξε. Ολοκλήρωσέ τον ξανά.');},
    'error-callback':()=>{editor._hzEmailTurnstileToken=null;status(editor,'Ο έλεγχος ασφαλείας απέτυχε. Μπορείς να κατεβάσεις το PDF.');}
  });
}
async function sendPdf(editor,btn){
  if(!isReady()){await localEmail(editor,btn);return;}
  const email=editor.querySelector('[data-email]')?.value?.trim()||'';
  if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)){
    status(editor,'Συμπλήρωσε έγκυρο email παραλαβής.');return;
  }
  if(editor.querySelector('[data-email-consent]')?.checked!==true){
    status(editor,'Πριν την αποστολή χρειάζεται να αποδεχτείς τη διαβίβαση του PDF και του email.');return;
  }
  const endpoint=window.HORIZON_LIVE_CONFIG?.emailPdfEndpoint;
  const siteKey=window.HORIZON_LIVE_CONFIG?.turnstileSiteKey;
  if(!endpoint||!siteKey){
    status(editor,'Η ασφαλής αποστολή email δεν έχει ενεργοποιηθεί. Κατέβασε δωρεάν το PDF.');return;
  }
  if(!editor._hzEmailTurnstileToken){
    await initializeChallenge(editor,siteKey);
    if(!editor._hzEmailTurnstileToken)status(editor,'Ολοκλήρωσε τον έλεγχο ασφαλείας και πάτησε ξανά αποστολή.');
    return;
  }
  const token=editor._hzEmailTurnstileToken;
  // A token is consumed exactly once, even if the request times out.
  editor._hzEmailTurnstileToken=null;
  try{
    btn.dataset.sending='1';
    btn.disabled=true;
    const api=window.HORIZON_PLANNER_V2_PDF;
    if(!api)throw new Error('Ο δημιουργός PDF δεν είναι διαθέσιμος.');
    status(editor,'Δημιουργία Planner PDF…');
    const data=api.collect(editor),bytes=await api.makePdf(data);
    status(editor,'Ασφαλής αποστολή PDF…');
    const res=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({email,filename:`Horizon-${api.fileName(data.name)}-Planner-v2.pdf`,
        pdfBase64:bytesToBase64(bytes),consent:true,consentVersion:CONSENT_VERSION,turnstileToken:token})});
    const result=await res.json().catch(()=>({}));
    if(!res.ok){
      if(['EMAIL_DISABLED','EMAIL_PROTECTION_UNAVAILABLE'].includes(result.code)){
        status(editor,'Η ασφαλής αποστολή δεν είναι ενεργή. Κατέβασε το PDF στη συσκευή σου.');return;
      }
      throw new Error(result.error||`Email HTTP ${res.status}`);
    }
    status(editor,'Ο πάροχος αποδέχτηκε το αίτημα αποστολής PDF. Έλεγξε το email σου.',true);
  }catch(err){
    // Avoid logging email address, PDF content or verification tokens.
    status(editor,'Η αποστολή απέτυχε: '+String(err?.message||'άγνωστο σφάλμα')+
      '. Μπορείς να κατεβάσεις το PDF.');
  }finally{
    try{if(editor._hzEmailTurnstileWidget!==undefined)
      window.turnstile?.reset(editor._hzEmailTurnstileWidget);}catch{}
    delete btn.dataset.sending;
    btn.disabled=!isReady();
  }
}
async function localEmail(editor,btn){
  btn.dataset.sending='1';btn.disabled=true;
  try{
    const api=window.HORIZON_PLANNER_V2_PDF;
    if(!api)throw new Error('Ο δημιουργός PDF δεν είναι ακόμη διαθέσιμος.');
    status(editor,'Δημιουργία PDF στη συσκευή σου…');
    const data=api.collect(editor),bytes=await api.makePdf(data);
    const file=new File([bytes],`Horizon-${api.fileName(data.name)}-Planner.pdf`,{type:'application/pdf'});
    let actions=editor.querySelector('[data-local-email-actions]');
    if(!actions){actions=document.createElement('div');actions.dataset.localEmailActions='1';btn.parentElement.after(actions);}
    actions.replaceChildren();
    const download=document.createElement('a');
    if(editor._localPdfUrl)URL.revokeObjectURL(editor._localPdfUrl);
    editor._localPdfUrl=URL.createObjectURL(file);
    download.href=editor._localPdfUrl;download.download=file.name;download.textContent='1. Κατέβασε το PDF';
    const draft=document.createElement('a');
    const email=editor.querySelector('[data-email]')?.value?.trim()||'';
    const recipient=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)?email:'';
    draft.href='mailto:'+encodeURIComponent(recipient)+'?subject='+encodeURIComponent('Το ταξίδι μου — HORIZON')+'&body='+encodeURIComponent('Το PDF ταξιδιού μου από το HORIZON.\n\nΠριν την αποστολή: επισύναψε το PDF που κατέβασες.');
    draft.textContent='2. Άνοιξε email και επισύναψε το PDF';
    actions.append(download,document.createElement('br'),draft);
    if(navigator.canShare?.({files:[file]})){
      const share=document.createElement('button');share.type='button';share.textContent='Κοινοποίηση PDF στην εφαρμογή μου';
      share.onclick=async()=>{try{await navigator.share({files:[file],title:'HORIZON Planner'});status(editor,'Το PDF παραδόθηκε στην εφαρμογή κοινοποίησης. Η παράδοση email δεν επιβεβαιώνεται από το HORIZON.');}catch(e){status(editor,e.name==='AbortError'?'Η κοινοποίηση ακυρώθηκε.':'Η κοινοποίηση δεν ολοκληρώθηκε. Χρησιμοποίησε τη λήψη PDF.');}};
      actions.prepend(share,document.createElement('br'));
    }
    status(editor,'Το PDF είναι έτοιμο. Επίλεξε κοινοποίηση ή λήψη και άνοιγμα email. Δεν έχει σταλεί email.',true);
  }catch(e){status(editor,String(e.message||'Δεν δημιουργήθηκε το PDF.'));}
  finally{delete btn.dataset.sending;btn.disabled=false;}
}
function install(){
  burst();
  document.addEventListener('click',event=>{
    const btn=event.target.closest?.('[data-email-pdf-v2]');
    if(!btn){burst();return;}
    event.preventDefault();event.stopImmediatePropagation();
    const editor=btn.closest('.hz-itinerary-editor');
    if(!editor||btn.disabled)return;
    sendPdf(editor,btn).catch(()=>status(editor,'Η αποστολή δεν είναι διαθέσιμη. Κατέβασε το PDF.'));
  },true);
}
if(document.readyState==='loading')
  document.addEventListener('DOMContentLoaded',install,{once:true});
else install();
})();
