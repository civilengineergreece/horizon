import base from './index.js';

const JSON_HEADERS={'content-type':'application/json; charset=utf-8'};
const MCP_URL='https://mcp.ferryhopper.com/mcp';
const FERRY_TTL=30*60;

function cors(request,env){
  const origin=request.headers.get('Origin')||'';
  const allowed=env.ALLOWED_ORIGIN||'https://civilengineergreece.github.io';
  const ok=!origin||origin===allowed||origin.startsWith('http://localhost:')||origin.startsWith('http://127.0.0.1:');
  return {'access-control-allow-origin':ok?(origin||allowed):allowed,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type','access-control-expose-headers':'cf-cache-status,x-horizon-cache','access-control-max-age':'86400','vary':'Origin'};
}
function reply(request,env,data,status=200,extra={}){return new Response(JSON.stringify(data),{status,headers:{...JSON_HEADERS,...cors(request,env),...extra}});}
function clean(v,max=180){return String(v??'').trim().slice(0,max);}
function norm(v){return String(v||'').trim().toLocaleLowerCase('el-GR').normalize('NFD').replace(/[\u0300-\u036f]/g,'');}
function iso(v){const s=String(v||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s?s:null;}
function num(v){
  if(v&&typeof v==='object')return num(v.amount??v.value??v.min??v.lowest);
  if(v===null||v===undefined||String(v).trim()==='')return null;
  const n=Number(v);return Number.isFinite(n)&&n>=0?n:null;
}
function safeUrl(v){try{const u=new URL(String(v||''));return u.protocol==='https:'?u.toString():null;}catch{return null;}}
function parseMcp(text){
  try{return JSON.parse(text);}catch{}
  const lines=String(text||'').split(/\r?\n/);
  const events=[];
  for(const line of lines){if(line.startsWith('data:')){try{events.push(JSON.parse(line.slice(5).trim()));}catch{}}}
  return events.length?events[events.length-1]:null;
}
async function postMcp(payload,session){
  const headers={'content-type':'application/json','accept':'application/json, text/event-stream',
    'user-agent':'horizon-travel-planner/1.1.0'};
  if(payload.method!=='initialize')headers['mcp-protocol-version']='2025-06-18';
  if(session)headers['mcp-session-id']=session;
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),18000);
  try{
    const res=await fetch(MCP_URL,{method:'POST',headers,body:JSON.stringify(payload),signal:controller.signal});
    const text=await res.text();const data=parseMcp(text);
    if(!res.ok||data?.error){const e=new Error(data?.error?.message||`Ferryhopper MCP HTTP ${res.status}`);e.status=res.status;e.details=data||text;throw e;}
    return {data,session:res.headers.get('mcp-session-id')||session||null};
  }finally{clearTimeout(timer);}
}
async function searchTrips(origin,destination,date){
  const init=await postMcp({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'horizon-travel-planner',title:'Horizon Travel Planner',version:'1.1.0'}}});
  const session=init.session;
  try{await postMcp({jsonrpc:'2.0',method:'notifications/initialized',params:{}},session);}catch{}
  const call=await postMcp({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'search_trips',arguments:{departureLocation:origin,arrivalLocation:destination,date}}},session);
  const result=call.data?.result??call.data;
  if(result?.isError||result?.structuredContent?.error)throw new Error('Ferryhopper search failed');
  if(!result||typeof result!=='object')throw new Error('Invalid Ferryhopper response');
  return result;
}
function structured(result){
  if(result?.structuredContent)return result.structuredContent;
  if(Array.isArray(result?.content)){
    for(const x of result.content){if(x?.type==='text'&&x.text){try{return JSON.parse(x.text);}catch{}}}
  }
  return result;
}
function pick(obj,names){for(const n of names){const v=obj?.[n];if(v!==undefined&&v!==null&&v!=='')return v;}return null;}
function normalizeTrip(x){
  if(!x||typeof x!=='object'||Array.isArray(x))return null;
  const dep=pick(x,['departureDateTime','departure_datetime','departureTime','departure_time','departure']);
  const arr=pick(x,['arrivalDateTime','arrival_datetime','arrivalTime','arrival_time','arrival']);
  const operator=pick(x,['operatorName','operator','company','carrier','ownerCompany']);
  const vessel=pick(x,['vesselName','vessel','shipName','ship']);
  const priceRaw=pick(x,['price','lowestPrice','minPrice','fare','startingPrice','priceFrom']);
  const price=num(priceRaw);
  const currency=clean((priceRaw&&typeof priceRaw==='object'&&(priceRaw.currency||priceRaw.currencyCode))||x.currency||x.currencyCode||'EUR',8);
  const bookingUrl=safeUrl(pick(x,['bookingUrl','booking_url','redirectUrl','redirect_url','deeplink','url']));
  const duration=num(pick(x,['durationMinutes','duration_minutes','duration']));
  // Recursive MCP objects may contain price-only fields unrelated to trips.
  // Never turn those into a phantom ferry departure.
  if(!dep||!arr)return null;
  return {operator:clean(operator&&typeof operator==='object'?(operator.name||operator.label):operator,100)||null,vessel:clean(vessel&&typeof vessel==='object'?(vessel.name||vessel.label):vessel,100)||null,departure:clean(typeof dep==='object'?(dep.dateTime||dep.time||dep.value):dep,100)||null,arrival:clean(typeof arr==='object'?(arr.dateTime||arr.time||arr.value):arr,100)||null,durationMinutes:duration,price,currency,bookingUrl,source:'Ferryhopper',priceBasis:price===null?'not_returned':'starting_fare_per_option_unverified_passengers',
    includesPassengerParty:false,includesVehicle:false,includesCabin:false,includesInfantFare:false,booked:false};
}
function collect(root){
  const out=[],seen=new Set();
  // Official search_trips schema: preserve the option's booking link, and
  // convert accommodation cents to euros once. Never expose a connection's
  // individual segments as complete origin-to-destination sailings.
  if(Array.isArray(root?.foundDirectItinerariesForTrip)){
    for(const option of root.foundDirectItinerariesForTrip){
      if(!Array.isArray(option?.segments)||option.segments.length!==1)continue;
      const segment=option.segments[0];
      const prices=(Array.isArray(segment?.accommodations)?segment.accommodations:[])
        .map(a=>a?.expectedPrice?.totalPriceInCents)
        .filter(p=>typeof p==='number'&&Number.isSafeInteger(p)&&p>=0);
      const trip=normalizeTrip({...segment,price:prices.length?Math.min(...prices)/100:null,
        currency:'EUR',bookingUrl:option.deepLink});
      if(trip)out.push(trip);
    }
    return out.slice(0,30);
  }
  function walk(v,depth=0){
    if(depth>8||v==null)return;
    if(Array.isArray(v)){for(const x of v)walk(x,depth+1);return;}
    if(typeof v!=='object')return;
    const t=normalizeTrip(v);
    if(t){const k=JSON.stringify([t.operator,t.vessel,t.departure,t.arrival,t.price,t.bookingUrl]);if(!seen.has(k)){seen.add(k);out.push(t);}}
    for(const x of Object.values(v))walk(x,depth+1);
  }
  walk(root);return out.slice(0,30);
}
const ATHENS=new Set(['αθηνα','athens','athina']);
const RAFINA_FIRST=new Set(['ανδρος','τηνος','μυκονος']);
const LAVRIO_FIRST=new Set(['κεα','κυθνος']);
function ports(origin,destination){
  if(!ATHENS.has(norm(origin)))return [origin];
  const d=norm(destination);
  if(RAFINA_FIRST.has(d))return ['Rafina','Piraeus','Lavrio'];
  if(LAVRIO_FIRST.has(d))return ['Lavrio','Piraeus','Rafina'];
  return ['Piraeus','Rafina','Lavrio'];
}
async function oneDirection(origin,destination,date){
  const raw=structured(await searchTrips(origin,destination,date));
  return collect(raw).filter(t=>{
    // A provider time-only string has not independently proved its date,
    // but an explicit source timestamp on a different day is invalid.
    const dep=String(t.departure||'');
    const m=/^(\d{4}-\d{2}-\d{2})[T ]/.exec(dep);
    return !m||m[1]===date;
  });
}
async function ferries(request,env,url){
  const origin=clean(url.searchParams.get('origin'),100),destination=clean(url.searchParams.get('destination'),100),date=iso(url.searchParams.get('date')),returnDate=iso(url.searchParams.get('returnDate'));
  if(origin.length<2||destination.length<2)return reply(request,env,{ok:false,error:'Χρειάζονται αφετηρία και προορισμός.'},400,{'cache-control':'no-store'});
  if(!date)return reply(request,env,{ok:false,error:'Χρειάζεται έγκυρη ημερομηνία αναχώρησης.'},400,{'cache-control':'no-store'});
  if(url.searchParams.has('returnDate')&&!returnDate)return reply(request,env,{ok:false,error:'Μη έγκυρη ημερομηνία επιστροφής.'},422,{'cache-control':'no-store'});
  if(returnDate&&returnDate<date)return reply(request,env,{ok:false,error:'Η επιστροφή προηγείται της αναχώρησης.'},422,{'cache-control':'no-store'});
  const candidates=ports(origin,destination);let lastError=null;
  for(const port of candidates){
    try{
      const outbound=await oneDirection(port,destination,date);
      if(!outbound.length&&port!==candidates[candidates.length-1])continue;
      let inbound=[];
      if(returnDate&&returnDate>=date)inbound=await oneDirection(destination,port,returnDate);
      return reply(request,env,{ok:true,provider:'Ferryhopper MCP',requestedOrigin:origin,ferryPort:port,destination,date,returnDate:returnDate||null,outbound,inbound,priceNote:'Οι τιμές Ferryhopper είναι ενδεικτικές τιμές έναρξης ανά επιλογή, όχι συνολικό ποσό ταξιδιού, επιβατών ή οχήματος. Ο τύπος επιβάτη, βρέφος, όχημα, καμπίνα, φόροι και επιστροφή απαιτούν ξεχωριστό checkout.',priceBasis:'per_option_starting_fare',pricingScope:{passengerMixApplied:false,vehicleIncluded:false,cabinIncluded:false,returnFareGuaranteed:false,finalCheckoutVerified:false},retrievedAt:new Date().toISOString(),meta:{outbound:outbound.length,inbound:inbound.length},cache:{enabled:false,ttlSeconds:0}},200,{'cache-control':'no-store','x-horizon-cache':'BYPASS'});
    }catch(e){lastError=e;}
  }
  return reply(request,env,{ok:false,error:'Δεν ολοκληρώθηκε η live αναζήτηση πλοίων.',details:clean(lastError?.message||'Δεν βρέθηκαν δρομολόγια από τα διαθέσιμα λιμάνια της Αττικής.',300),code:'FERRYHOPPER_MCP_ERROR'},502,{'cache-control':'no-store'});
}

export default {
  async fetch(request,env,ctx){
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors(request,env)});
    const url=new URL(request.url);
    if(url.pathname==='/ferries'){
      if(request.method!=='GET')return reply(request,env,{ok:false,error:'Χρησιμοποίησε GET.'},405,{'cache-control':'no-store'});
      return ferries(request,env,url);
    }
    if(url.pathname==='/ground')return reply(request,env,{ok:false,error:'Η σύνδεση Omio Meta Search API χρειάζεται partner credentials.',code:'OMIO_PARTNER_ACCESS_REQUIRED',provider:'Omio Meta Search API',modes:['train','bus'],readyForIntegration:true},503,{'cache-control':'no-store'});
    if(url.pathname==='/health'){
      const r=await base.fetch(request,env,ctx);const data=await r.clone().json().catch(()=>({ok:true,service:'Horizon Live API'}));
      data.providers={...(data.providers||{}),ferryhopper:{enabled:true,via:'Official MCP',sessionMode:'stateless-compatible'},omio:{enabled:false,via:'Meta Search API',status:'partner-access-required'}};
      return reply(request,env,data,r.status,{'cache-control':'no-store'});
    }
    return base.fetch(request,env,ctx);
  }
};
