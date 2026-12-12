import fs from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const history = JSON.parse(await fs.readFile(path.join(root, "data/history.json"), "utf8"));
const config = JSON.parse(await fs.readFile(path.join(root, "config/stays.json"), "utf8"));
let manualReview = {results:[]};
try { manualReview = JSON.parse(await fs.readFile(path.join(root, 'data/manual-review.json'), 'utf8')); } catch (e) { if(e.code !== 'ENOENT') throw e; }
// Publish only the closed diagnostic schema, never account/browser content.
manualReview={results:(manualReview.results??[]).filter(x=>['rate-list-accessible-room-unconfirmed','review-quote-verified'].includes(x.state)&&x.method==='signed-in-desktop-ui').map(x=>Object.fromEntries(['id','capturedAt','checkIn','checkOut','adults','children','rooms','state','method','bookedRoom','room','rateName','currency','knownPayableTotal','taxesAndFees','freeCancellationDeadline','cancellationMatched','roomMatched'].map(k=>[k,x[k]])))};
let collectorStatus = null;
try { collectorStatus = JSON.parse(await fs.readFile(path.join(root, "data/marriott-status.json"), "utf8")); } catch {}
let googleStatus = null;
let otaStatus = null;
try { otaStatus = JSON.parse(await fs.readFile(path.join(root, "data/ota-status.json"), "utf8")); } catch {}
try { googleStatus = JSON.parse(await fs.readFile(path.join(root, "data/google-status.json"), "utf8")); } catch {}
await fs.writeFile(path.join(root, "site/data.json"), `${JSON.stringify({ ...history, config, collectorStatus, googleStatus, otaStatus }, null, 2)}\n`);
console.log(`Built dashboard data with ${history.runs.length} run(s).`);

// Small official-only payload: no OTA histories, diagnostics, account or policy text.
const publicRate = r => r ? Object.fromEntries(['status','currency','totalAmount','amountBasis','prepaid','checkIn','checkOut','adults','capturedAt','comparable','knownPayableTotal','taxInclusiveVerified','listedTaxesAndFees','taxesAndFees','room','rateName','isAlternativeRoom','note'].filter(k=>r[k]!==undefined).map(k=>[k,r[k]])) : null;
const compactRuns=[];
for(const stay of config.stays){
 const rows=history.runs.filter(run=>run.results?.some(x=>x.id===stay.id&&x.marriott?.status==='ok')).slice(-2);
 for(const run of rows)compactRuns.push({capturedAt:run.capturedAt,results:run.results.filter(x=>x.id===stay.id).map(x=>({id:x.id,marriott:publicRate(x.marriott)}))});
}
const compactStatus={results:(collectorStatus?.results??[]).map(x=>{const o=x.verification?.official,f=o?.facts;return {id:x.id,status:x.status,state:x.state,capturedAt:x.capturedAt,...(o?{verification:{official:{rate:publicRate(o.rate),capturedAt:o.capturedAt,facts:f?{hotelId:f.hotelId,search:f.search,roomIdentity:f.roomIdentity,availabilityVerified:f.availabilityVerified,price:f.price?{currency:f.price.currency,preTaxVerified:f.price.preTaxVerified,preTaxAmount:f.price.preTaxAmount,knownPayableTotal:f.price.knownPayableTotal,taxesAndFees:f.price.taxesAndFees}:null}:null}}}:{})};})};
await fs.writeFile(path.join(root,'site/official-data.json'),JSON.stringify({config:{stays:config.stays.map(s=>({id:s.id,hotel:s.hotel,displayName:s.displayName,checkIn:s.checkIn,checkOut:s.checkOut,adults:s.adults,children:s.children,rooms:s.rooms,booked:s.booked,marriott:s.marriott}))},runs:compactRuns,collectorStatus:compactStatus,manualReview}));
