(function () {
// =====================================================================
// 02_clean.js  -  CLEAN + VALIDATE  (raw collections are never modified)
// Run in mongosh:   load("02_clean.js")
// Reads  : customers_raw, books_raw, orders_raw
// Writes : customers, books, orders (clean, schema-validated),
//          orders_quarantine (rejected orders + reason), cleaning_log
// =====================================================================
const d = db.getSiblingDB("bookstore");
["customers","books","orders","orders_quarantine","cleaning_log"].forEach(n => d.getCollection(n).drop());

const log = (collection, issue, found, action, before, after) => {
  d.cleaning_log.insertOne({collection, issue, found, action, before, after});
  print([collection, issue, "found="+found, action, before+" -> "+after].join(" | "));
};
const titleCase = s => s.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
function parseDate(v){
  if (v instanceof Date) return v;
  if (typeof v !== "string") return null;
  v = v.trim(); let m;
  if ((m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/)))   return new Date(Date.UTC(+m[1], +m[2]-1, +m[3]));
  if ((m = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/))) return new Date(Date.UTC(+m[3], +m[2]-1, +m[1]));
  return null;
}

// ============================ CUSTOMERS ============================
const rawC = d.customers_raw.find().sort({_id:1}).toArray();
const cityMap = {bangalore:"Bengaluru", bombay:"Mumbai"};
let nCity=0, nTier=0, nTierMissing=0, nJoined=0;
const seenEmail = {}, custRemap = {}, cleanC = [];
for (const c of rawC){
  const doc = {...c};
  doc.email = String(c.email).trim().toLowerCase();
  if (c.city !== undefined){
    const k = String(c.city).trim().toLowerCase();
    doc.city = cityMap[k] || titleCase(k);
    if (doc.city !== c.city) nCity++;
  }
  if (c.tier === undefined){ doc.tier = "standard"; nTierMissing++; }
  else { doc.tier = String(c.tier).trim().toLowerCase(); if (doc.tier !== c.tier) nTier++; }
  if (!(c.joined instanceof Date)){ const p = parseDate(c.joined); if (p){ doc.joined = p; nJoined++; } }
  if (seenEmail[doc.email]){ custRemap[c._id] = seenEmail[doc.email]; continue; }  // duplicate person
  seenEmail[doc.email] = c._id; cleanC.push(doc);
}
d.createCollection("customers", {validator:{$jsonSchema:{
  bsonType:"object", required:["_id","name","email","tier","joined"],
  properties:{ email:{bsonType:"string", pattern:"^\\S+@\\S+\\.\\S+$"},
               tier:{enum:["standard","silver","gold"]}, joined:{bsonType:"date"} }}}});
d.customers.insertMany(cleanC);
d.customers.createIndex({email:1},{unique:true});
log("customers","duplicate customers (same email ignoring case/space)", rawC.length-cleanC.length, "kept first _id, removed rest", rawC.length, cleanC.length);
log("customers","city spelling/case variants", nCity, "trim + title-case, Bangalore->Bengaluru", "-", "-");
log("customers","tier case variants", nTier, "trim + lowercase", "-", "-");
log("customers","missing tier (required)", nTierMissing, "defaulted to 'standard'", "-", "-");
log("customers","joined stored as text", nJoined, "converted to Date", "-", "-");
log("customers","missing city (optional)", cleanC.filter(c=>c.city===undefined).length, "left missing - allowed", "-", "-");

// ============================== BOOKS ==============================
const rawB = d.books_raw.find().sort({_id:1}).toArray();
const catMap = {sci:"Science"};
let nPriceStr=0, nPriceNeg=0, nStockNeg=0, nCat=0;
const seenBook = {}, bookRemap = {}, cleanB = [];
for (const b of rawB){
  const doc = {...b};
  doc.title = b.title.trim(); doc.author = b.author.trim();
  const k = b.category.trim().toLowerCase();
  doc.category = catMap[k] || titleCase(k);
  if (doc.category !== b.category) nCat++;
  if (typeof b.price === "string"){ doc.price = Number(b.price); nPriceStr++; }
  if (doc.price < 0){ doc.price = Math.abs(doc.price); nPriceNeg++; }
  if (doc.stock < 0){ doc.stock = 0; nStockNeg++; }
  const key = doc.title.toLowerCase()+"|"+doc.author.toLowerCase();
  if (seenBook[key]){ bookRemap[b._id] = seenBook[key]; continue; }
  seenBook[key] = b._id; cleanB.push(doc);
}
d.createCollection("books", {validator:{$jsonSchema:{
  bsonType:"object", required:["_id","title","author","category","price","stock"],
  properties:{ category:{enum:["Fiction","Science","History","Technology","Children"]},
               price:{bsonType:["int","double","long"], minimum:1}, stock:{bsonType:["int","double","long"], minimum:0} }}}});
d.books.insertMany(cleanB);
log("books","duplicate books (same title+author, ignoring case/space)", rawB.length-cleanB.length, "kept first _id, removed rest", rawB.length, cleanB.length);
log("books","price stored as text", nPriceStr, "converted to number", "-", "-");
log("books","negative price", nPriceNeg, "sign typo -> absolute value", "-", "-");
log("books","negative stock", nStockNeg, "set to 0", "-", "-");
log("books","category spelling/case variants", nCat, "trim, map 'Sci'->Science, title-case", "-", "-");

// ============================== ORDERS =============================
const rawO = d.orders_raw.find().sort({_id:1}).toArray();
const custIds = new Set(cleanC.map(c=>c._id)), bookIds = new Set(cleanB.map(b=>b._id));
const statusMap = {canceled:"cancelled"};
const now = new Date();
const n = {qtyStr:0, qtyBad:0, date:0, status:0, total:0, dup:0};
const keys = new Set(), cleanO = [], quarantine = [], qReasons = {};
for (const o of rawO){
  const doc = {...o};
  doc.customerId = custRemap[o.customerId] || o.customerId;
  doc.items = [];
  for (const it of o.items){
    const x = {...it};
    if (typeof x.qty === "string"){ x.qty = Number(x.qty); n.qtyStr++; }
    if (!(x.qty >= 1)){ n.qtyBad++; continue; }                     // drop invalid line
    x.bookId = bookRemap[x.bookId] || x.bookId;
    doc.items.push(x);
  }
  if (!(o.orderDate instanceof Date)){ const p = parseDate(o.orderDate); if (p){ doc.orderDate = p; n.date++; } }
  const s = String(o.status).trim().toLowerCase();
  doc.status = statusMap[s] || s;
  if (doc.status !== o.status) n.status++;

  const why = [];
  if (!custIds.has(doc.customerId))                    why.push("broken customer reference");
  if (doc.items.some(i => !bookIds.has(i.bookId)))      why.push("broken book reference");
  if (doc.items.length === 0)                           why.push("no valid items");
  if (!(doc.orderDate instanceof Date) || doc.orderDate > now) why.push("invalid or future orderDate");
  if (why.length){ quarantine.push({...doc, _reasons:why}); why.forEach(w => qReasons[w]=(qReasons[w]||0)+1); continue; }

  const t = doc.items.reduce((s,i)=>s+i.qty*i.unitPrice, 0);
  if (doc.total !== t){ doc.total = t; n.total++; }

  const key = doc.customerId+"|"+doc.orderDate.toISOString()+"|"+JSON.stringify(doc.items.map(i=>[i.bookId,i.qty]));
  if (keys.has(key)){ n.dup++; continue; }
  keys.add(key); cleanO.push(doc);
}
d.createCollection("orders", {validator:{$jsonSchema:{
  bsonType:"object", required:["_id","customerId","orderDate","status","items","total"],
  properties:{ status:{enum:["placed","shipped","delivered","cancelled"]}, orderDate:{bsonType:"date"},
               items:{bsonType:"array", minItems:1}, total:{bsonType:["int","double","long"], minimum:0} }}}});
d.orders.insertMany(cleanO);
if (quarantine.length) d.orders_quarantine.insertMany(quarantine);
d.orders.createIndex({customerId:1}); d.orders.createIndex({orderDate:1}); d.orders.createIndex({"items.bookId":1});

log("orders","duplicate orders (same customer+date+items)", n.dup, "kept first, removed rest", rawO.length, cleanO.length);
log("orders","qty stored as text", n.qtyStr, "converted to number", "-", "-");
log("orders","invalid qty (<1) line items", n.qtyBad, "line removed", "-", "-");
log("orders","orderDate stored as text", n.date, "converted to Date", "-", "-");
log("orders","status case/spelling variants", n.status, "trim, lowercase, canceled->cancelled", "-", "-");
log("orders","missing or wrong total", n.total, "recomputed = sum(qty*unitPrice)", "-", "-");
Object.keys(qReasons).forEach(r => log("orders","rejected: "+r, qReasons[r], "moved to orders_quarantine", "-", "-"));
log("orders","delivered<->deliveredDate mismatch", cleanO.filter(o => (o.status==="delivered") !== (o.deliveredDate!==undefined)).length, "none needed", "-", "-");

// ============================ FINAL CHECK ==========================
print("\nFINAL: customers", rawC.length,"->",d.customers.countDocuments(),
      "| books", rawB.length,"->",d.books.countDocuments(),
      "| orders", rawO.length,"->",d.orders.countDocuments(),
      "(+", d.orders_quarantine.countDocuments(), "quarantined)");
})();
