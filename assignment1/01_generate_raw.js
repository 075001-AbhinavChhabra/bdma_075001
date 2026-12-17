(function () {
// =====================================================================
// 01_generate_raw.js  -  SYNTHETIC DATA GENERATOR (seeded => reproducible)
// Domain : PageTurn Books (fictional online bookstore)
// Run in mongosh:   load("01_generate_raw.js")
//
// ALL DATA HERE IS SYNTHETIC. Generation rules:
//  * Random numbers come from a seeded generator (seed = 42), so every run
//    produces the same dataset.
//  * 40 customers, 30 books, 120 orders (1-3 distinct books per order,
//    qty 1-4, order dates in 2024, price INR 199-899, stock 0-120).
//  * delivered orders get deliveredDate = orderDate + 2..7 days.
//  * Then DEFECTS are planted on purpose so the cleaning step has real work:
//    duplicates, string numbers/dates, case/spelling variants, negative or
//    zero values, a future date, a missing total, wrong totals and broken
//    references (customer C999, book B999).
// Output: customers_raw, books_raw, orders_raw  (the untouched "dirty" data)
// =====================================================================
const d = db.getSiblingDB("bookstore");
["customers_raw","books_raw","orders_raw","customers","books","orders","orders_quarantine","cleaning_log"]
  .forEach(n => d.getCollection(n).drop());

function mulberry32(a){ return function(){ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
const rnd  = mulberry32(42);
const int  = (lo,hi) => lo + Math.floor(rnd()*(hi-lo+1));
const pick = a => a[Math.floor(rnd()*a.length)];
const pad  = (p,n,w) => p + String(n).padStart(w,"0");
const day  = (y,m,dd) => new Date(Date.UTC(y,m-1,dd));
const cp   = o => ({...o, items: o.items ? o.items.map(i => ({...i})) : undefined});

const first = ["Aarav","Diya","Rohan","Meera","Kabir","Ananya","Vihaan","Isha","Arjun","Saanvi","Neel","Tara"];
const last  = ["Sharma","Iyer","Patel","Khan","Das","Reddy","Nair","Singh","Gupta","Menon"];
const cities = ["Delhi","Mumbai","Bengaluru","Chennai","Kolkata","Pune"];

// ---------- 1. clean base data ----------
const customers = [];
for (let i=1;i<=40;i++){
  const fn=pick(first), ln=pick(last);
  customers.push({
    _id: pad("C",i,3), name: fn+" "+ln,
    email: (fn+"."+ln+i).toLowerCase()+"@example.com",
    city: pick(cities), tier: pick(["standard","silver","gold"]),
    joined: day(2023,int(1,12),int(1,28))
  });
}
const adj  = ["Silent","Hidden","Golden","Last","Broken","Little","Distant","Crimson"];
const noun = ["Orchard","River","Algorithm","Empire","Garden","Signal","Harbour","Archive"];
const books = [];
for (let i=0;i<30;i++){
  books.push({
    _id: pad("B",i+1,3), title: "The "+adj[i%8]+" "+noun[Math.floor(i/8)%8],
    author: pick(first)+" "+pick(last),
    category: pick(["Fiction","Science","History","Technology","Children"]),
    price: int(199,899), stock: int(0,120)
  });
}
const orders = [];
for (let i=1;i<=120;i++){
  const cust = pick(customers), n = int(1,3), chosen = new Set(), items = [];
  while (items.length < n){
    const b = pick(books);
    if (chosen.has(b._id)) continue;
    chosen.add(b._id);
    items.push({bookId:b._id, title:b.title, qty:int(1,4), unitPrice:b.price});
  }
  const orderDate = day(2024,int(1,12),int(1,28));
  const status = pick(["placed","shipped","delivered","cancelled"]);
  const o = {_id:pad("O",i,4), customerId:cust._id, orderDate, status, items,
             total: items.reduce((s,x)=>s+x.qty*x.unitPrice,0)};
  if (status==="delivered") o.deliveredDate = new Date(orderDate.getTime()+int(2,7)*86400000);
  if (rnd()<0.3) o.discountCode = pick(["WELCOME10","FESTIVE15"]);
  orders.push(o);
}

// ---------- 2. plant defects ----------
// customers: 3 duplicates (same person, email in other case + spaces)
[4,12,20].forEach((src,k) => customers.push({...customers[src], _id:pad("C",41+k,3), email:customers[src].email.toUpperCase()+" "}));
customers[1].city="mumbai ";  customers[2].city="Bangalore"; customers[3].city="delhi";   // city variants
customers[5].tier="Gold";     customers[6].tier="SILVER";                                  // tier variants
customers[7].joined="2023-05-14"; customers[8].joined="14/05/2023";                        // dates as text
delete customers[13].tier;                                                                 // missing required value
delete customers[9].city; delete customers[10].city;                                       // missing optional value (valid)

// books: 1 duplicate title, price as text, negative price, negative stock, category variants
books.push({...books[10], _id:"B031", title:books[10].title.toLowerCase()+" "});
books[2].price = String(books[2].price);
books[3].price = -books[3].price;
books[5].stock = -4;
books[6].category="fiction"; books[7].category="Sci"; books[8].category="TECHNOLOGY ";

// orders
[11,12,13].forEach((src,k) => orders.push({...cp(orders[src]), _id:pad("O",121+k,4)}));      // duplicate orders
orders[0].items[0].qty = String(orders[0].items[0].qty);                                    // qty as text
orders[1].items[0].qty = -1;                                                                // invalid qty
orders[2].orderDate = "2024-06-15"; orders[3].orderDate = "15/06/2024";                     // dates as text
orders[4].status = orders[4].status.toUpperCase(); orders[5].status = orders[5].status+" "; // status variants
orders[6].status = "canceled"; delete orders[6].deliveredDate;                              // spelling variant
orders[7].customerId = "C999";                                                              // broken ref
orders[8].items[0].bookId = "B999";                                                         // broken ref
delete orders[9].total;                                                                     // missing derived value
orders[10].total = 99999;                                                                   // wrong total
orders[14].orderDate = day(2031,1,1);                                                       // future date

// ---------- 3. insert raw ----------
d.customers_raw.insertMany(customers);
d.books_raw.insertMany(books);
d.orders_raw.insertMany(orders);
print("RAW counts -> customers_raw:", d.customers_raw.countDocuments(),
      "| books_raw:", d.books_raw.countDocuments(),
      "| orders_raw:", d.orders_raw.countDocuments());
})();
