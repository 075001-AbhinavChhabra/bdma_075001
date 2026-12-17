(function () {
// =====================================================================
// 03_queries.js  -  MongoDB basics on the CLEAN data
// Run in mongosh:   load("03_queries.js")    (or paste one query at a time)
// =====================================================================
const d = db.getSiblingDB("bookstore");
const show = (title, cursorOrDoc) => {
  print("\n=== " + title + " ===");
  const r = (cursorOrDoc && cursorOrDoc.toArray) ? cursorOrDoc.toArray() : cursorOrDoc;
  printjson(r);
};

// ---- A. FILTERS ----
show("A1 Delivered orders worth more than 2000",
  d.orders.find({status:"delivered", total:{$gt:2000}}, {total:1, status:1}).limit(5));
show("A2 Gold customers in Delhi or Mumbai",
  d.customers.find({tier:"gold", city:{$in:["Delhi","Mumbai"]}}, {name:1, city:1, tier:1}));
show("A3 Customers with NO city recorded (missing value allowed)",
  d.customers.find({city:{$exists:false}}, {name:1}));

// ---- B. PROJECTIONS ----
show("B1 Only customerId, date and total (hide _id)",
  d.orders.find({status:"shipped"}, {_id:0, customerId:1, orderDate:1, total:1}).limit(5));

// ---- C. SORTING (+ limit) ----
show("C1 Top 5 most expensive books",
  d.books.find({}, {_id:0, title:1, price:1}).sort({price:-1}).limit(5));
show("C2 Five most recent orders",
  d.orders.find({}, {customerId:1, orderDate:1, total:1}).sort({orderDate:-1}).limit(5));

// ---- D. COUNTS ----
show("D1 Number of orders", d.orders.countDocuments());
show("D2 Orders per status",
  d.orders.aggregate([{$group:{_id:"$status", orders:{$sum:1}}}, {$sort:{orders:-1}}]));
show("D3 Distinct book categories", d.books.distinct("category"));

// ---- E. EMBEDDED data (items live inside each order) ----
show("E1 Orders containing book B005",
  d.orders.find({"items.bookId":"B005"}, {customerId:1, "items.$":1}).limit(5));
show("E2 Orders with a line of qty >= 3 AND unitPrice > 500 (same line -> $elemMatch)",
  d.orders.find({items:{$elemMatch:{qty:{$gte:3}, unitPrice:{$gt:500}}}}, {total:1}).limit(5));
show("E3 Orders with exactly 3 line items", d.orders.countDocuments({items:{$size:3}}));

// ---- F. REFERENCED data (relationship-aware: $lookup = join) ----
show("F1 Order + customer name (orders.customerId -> customers._id)",
  d.orders.aggregate([
    {$match:{status:"delivered"}}, {$limit:3},
    {$lookup:{from:"customers", localField:"customerId", foreignField:"_id", as:"customer"}},
    {$unwind:"$customer"},
    {$project:{_id:1, total:1, "customer.name":1, "customer.city":1}}
  ]));
show("F2 Revenue per city (orders -> customers)",
  d.orders.aggregate([
    {$match:{status:{$ne:"cancelled"}}},
    {$lookup:{from:"customers", localField:"customerId", foreignField:"_id", as:"c"}}, {$unwind:"$c"},
    {$group:{_id:"$c.city", revenue:{$sum:"$total"}, orders:{$sum:1}}}, {$sort:{revenue:-1}}
  ]));
show("F3 Revenue per book category (embedded items -> books)",
  d.orders.aggregate([
    {$match:{status:{$ne:"cancelled"}}}, {$unwind:"$items"},
    {$lookup:{from:"books", localField:"items.bookId", foreignField:"_id", as:"b"}}, {$unwind:"$b"},
    {$group:{_id:"$b.category", units:{$sum:"$items.qty"}, revenue:{$sum:{$multiply:["$items.qty","$items.unitPrice"]}}}},
    {$sort:{revenue:-1}}
  ]));
show("F4 Customers who never ordered",
  d.customers.aggregate([
    {$lookup:{from:"orders", localField:"_id", foreignField:"customerId", as:"o"}},
    {$match:{o:{$size:0}}}, {$project:{name:1, city:1}}
  ]));

// ---- G. INTEGRITY CHECK (should print 0 after cleaning) ----
show("G1 Orders whose customer does not exist",
  d.orders.aggregate([
    {$lookup:{from:"customers", localField:"customerId", foreignField:"_id", as:"c"}},
    {$match:{c:{$size:0}}}, {$count:"broken"}
  ]));
})();
