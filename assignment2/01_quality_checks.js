// 01_quality_checks.js - data quality evidence (checks only; nothing is modified)
// Run in mongosh:  use food_delivery   then   load("01_quality_checks.js")
// Study period: placed_at from 2025-10-01 (inclusive) to 2026-04-01 (exclusive).
(function () {
  const d = db.getSiblingDB("food_delivery");
  const WIN = { placed_at: { $gte: ISODate("2025-10-01"), $lt: ISODate("2026-04-01") } };
  const run = (id, title, coll, pipe) => {
    print("\n=== " + id + "  " + title + " ===");
    const out = d.getCollection(coll).aggregate(pipe, { allowDiskUse: true }).toArray();
    out.forEach(x => print("   " + JSON.stringify(x)));
    return out;
  };
  print("\nDocument counts (expected from the load: orders 163864, customers 52714, reviews 66329, restaurants 306, couriers 2040, restaurant_menu_items 7344)");
  ["orders","customers","reviews","restaurants","couriers","restaurant_menu_items"].forEach(c => print("   " + c + ": " + d.getCollection(c).countDocuments()));
  const count = (coll, pipe) => { const r = d.getCollection(coll).aggregate(pipe, { allowDiskUse: true }).toArray(); return r.length ? r[0].n : 0; };
  let fails = 0;
  const check = (id, title, coll, pipe, expect) => {
    const t = Date.now(), n = count(coll, pipe);
    const tag = expect === null ? "INFO" : (n === expect ? "PASS" : (fails++, "FAIL"));
    print(tag + "  " + String(n).padStart(7) + "  " + id + "  " + title + "  (" + Math.round((Date.now() - t) / 1000) + " s)");
  };
  print("\nChecks - rule broken by N documents (PASS = 0); INFO = observation kept and documented");
  check("Q01", "Completeness - orders missing a required field", "orders", [
  {
    "$match": {
      "$or": [
        {
          "customer_id": {
            "$exists": false
          }
        },
        {
          "restaurant_id": {
            "$exists": false
          }
        },
        {
          "courier_id": {
            "$exists": false
          }
        },
        {
          "placed_at": {
            "$exists": false
          }
        },
        {
          "status": {
            "$exists": false
          }
        },
        {
          "total": {
            "$exists": false
          }
        },
        {
          "subtotal": {
            "$exists": false
          }
        },
        {
          "items": {
            "$exists": false
          }
        },
        {
          "payment_method": {
            "$exists": false
          }
        }
      ]
    }
  },
  {
    "$count": "n"
  }
], 0);
  check("Q02", "Uniqueness - customers sharing an email", "customers", [
  {
    "$group": {
      "_id": "$email",
      "n": {
        "$sum": 1
      }
    }
  },
  {
    "$match": {
      "n": {
        "$gt": 1
      }
    }
  },
  {
    "$count": "n"
  }
], 0);
  check("Q03", "Integrity - orders.customer_id has no customer", "orders", [
  {
    "$lookup": {
      "from": "customers",
      "localField": "customer_id",
      "foreignField": "_id",
      "as": "_r"
    }
  },
  {
    "$match": {
      "_r": {
        "$size": 0
      }
    }
  },
  {
    "$count": "n"
  }
], 0);
  check("Q04", "Integrity - orders.restaurant_id has no restaurant", "orders", [
  {
    "$lookup": {
      "from": "restaurants",
      "localField": "restaurant_id",
      "foreignField": "_id",
      "as": "_r"
    }
  },
  {
    "$match": {
      "_r": {
        "$size": 0
      }
    }
  },
  {
    "$count": "n"
  }
], 0);
  check("Q05", "Integrity - orders.courier_id has no courier", "orders", [
  {
    "$lookup": {
      "from": "couriers",
      "localField": "courier_id",
      "foreignField": "_id",
      "as": "_r"
    }
  },
  {
    "$match": {
      "_r": {
        "$size": 0
      }
    }
  },
  {
    "$count": "n"
  }
], 0);
  check("Q06", "Integrity - ordered menu_item_id has no menu item", "orders", [
  {
    "$unwind": "$items"
  },
  {
    "$lookup": {
      "from": "restaurant_menu_items",
      "localField": "items.menu_item_id",
      "foreignField": "_id",
      "as": "_r"
    }
  },
  {
    "$match": {
      "_r": {
        "$size": 0
      }
    }
  },
  {
    "$count": "n"
  }
], 0);
  check("Q07", "Integrity - reviews.order_id has no order", "reviews", [
  {
    "$lookup": {
      "from": "orders",
      "localField": "order_id",
      "foreignField": "_id",
      "as": "_r"
    }
  },
  {
    "$match": {
      "_r": {
        "$size": 0
      }
    }
  },
  {
    "$count": "n"
  }
], 0);
  check("Q08", "Integrity - reviews.restaurant_id has no restaurant", "reviews", [
  {
    "$lookup": {
      "from": "restaurants",
      "localField": "restaurant_id",
      "foreignField": "_id",
      "as": "_r"
    }
  },
  {
    "$match": {
      "_r": {
        "$size": 0
      }
    }
  },
  {
    "$count": "n"
  }
], 0);
  check("Q09", "Validity - review rating outside 1-5", "reviews", [
  {
    "$match": {
      "$or": [
        {
          "rating": {
            "$lt": 1
          }
        },
        {
          "rating": {
            "$gt": 5
          }
        }
      ]
    }
  },
  {
    "$count": "n"
  }
], 0);
  check("Q10", "Validity - tip present but outside 1-12", "orders", [
  {
    "$match": {
      "tip": {
        "$exists": true
      }
    }
  },
  {
    "$match": {
      "$expr": {
        "$or": [
          {
            "$lt": [
              {
                "$toDouble": "$tip"
              },
              1
            ]
          },
          {
            "$gt": [
              {
                "$toDouble": "$tip"
              },
              12
            ]
          }
        ]
      }
    }
  },
  {
    "$count": "n"
  }
], 0);
  check("Q11", "Validity - item quantity below 1", "orders", [
  {
    "$unwind": "$items"
  },
  {
    "$match": {
      "items.quantity": {
        "$lt": 1
      }
    }
  },
  {
    "$count": "n"
  }
], 0);
  check("Q12", "Consistency - subtotal differs from sum of line totals", "orders", [
  {
    "$match": {
      "$expr": {
        "$gt": [
          {
            "$abs": {
              "$subtract": [
                {
                  "$toDouble": "$subtotal"
                },
                {
                  "$sum": {
                    "$map": {
                      "input": "$items",
                      "in": {
                        "$toDouble": "$$this.line_total"
                      }
                    }
                  }
                }
              ]
            }
          },
          0.011
        ]
      }
    }
  },
  {
    "$count": "n"
  }
], 0);
  check("Q13", "Consistency - total differs from subtotal+fee+tip-discount (floored at 0)", "orders", [
  {
    "$match": {
      "$expr": {
        "$gt": [
          {
            "$abs": {
              "$subtract": [
                {
                  "$toDouble": "$total"
                },
                {
                  "$max": [
                    0,
                    {
                      "$subtract": [
                        {
                          "$add": [
                            {
                              "$toDouble": "$subtotal"
                            },
                            {
                              "$toDouble": "$delivery_fee"
                            },
                            {
                              "$ifNull": [
                                {
                                  "$toDouble": "$tip"
                                },
                                0
                              ]
                            }
                          ]
                        },
                        {
                          "$toDouble": "$discount"
                        }
                      ]
                    }
                  ]
                }
              ]
            }
          },
          0.011
        ]
      }
    }
  },
  {
    "$count": "n"
  }
], 0);
  check("Q14", "Consistency - timestamps out of order (placed<accepted<picked up<delivered)", "orders", [
  {
    "$match": {
      "status": "delivered",
      "$expr": {
        "$not": {
          "$and": [
            {
              "$lte": [
                "$placed_at",
                "$accepted_at"
              ]
            },
            {
              "$lte": [
                "$accepted_at",
                "$picked_up_at"
              ]
            },
            {
              "$lte": [
                "$picked_up_at",
                "$delivered_at"
              ]
            }
          ]
        }
      }
    }
  },
  {
    "$count": "n"
  }
], 0);
  check("Q15", "Consistency - cancelled with delivery time, or delivered without one", "orders", [
  {
    "$match": {
      "$or": [
        {
          "status": "cancelled",
          "delivered_at": {
            "$exists": true
          }
        },
        {
          "status": "delivered",
          "delivered_at": {
            "$exists": false
          }
        }
      ]
    }
  },
  {
    "$count": "n"
  }
], 0);
  check("O01", "Observation - orders whose discount wiped out the bill (total floored at 0)", "orders", [
  {
    "$match": {
      "$expr": {
        "$eq": [
          {
            "$toDouble": "$total"
          },
          0
        ]
      }
    }
  },
  {
    "$count": "n"
  }
], null);
  check("O02", "Observation - tip absent (optional field)", "orders", [
  {
    "$match": {
      "tip": {
        "$exists": false
      }
    }
  },
  {
    "$count": "n"
  }
], null);
  check("O03", "Observation - orders delivered by a courier now flagged inactive", "orders", [
  {
    "$match": {
      "status": "delivered"
    }
  },
  {
    "$lookup": {
      "from": "couriers",
      "localField": "courier_id",
      "foreignField": "_id",
      "as": "c"
    }
  },
  {
    "$match": {
      "c.is_active": false
    }
  },
  {
    "$count": "n"
  }
], null);
  check("O04", "Observation - orders at a restaurant now flagged inactive", "orders", [
  {
    "$lookup": {
      "from": "restaurants",
      "localField": "restaurant_id",
      "foreignField": "_id",
      "as": "r"
    }
  },
  {
    "$match": {
      "r.is_active": false
    }
  },
  {
    "$count": "n"
  }
], null);
  check("O05", "Observation - orders placed outside the restaurant's opening hours", "orders", [
  {
    "$lookup": {
      "from": "restaurants",
      "localField": "restaurant_id",
      "foreignField": "_id",
      "as": "r"
    }
  },
  {
    "$unwind": "$r"
  },
  {
    "$addFields": {
      "h": {
        "$hour": "$placed_at"
      },
      "o": {
        "$toInt": {
          "$substr": [
            "$r.opening_hour",
            0,
            2
          ]
        }
      },
      "c": {
        "$cond": [
          {
            "$eq": [
              "$r.closing_hour",
              "00:00"
            ]
          },
          24,
          {
            "$toInt": {
              "$substr": [
                "$r.closing_hour",
                0,
                2
              ]
            }
          }
        ]
      }
    }
  },
  {
    "$match": {
      "$expr": {
        "$or": [
          {
            "$lt": [
              "$h",
              "$o"
            ]
          },
          {
            "$gte": [
              "$h",
              "$c"
            ]
          }
        ]
      }
    }
  },
  {
    "$count": "n"
  }
], null);
  check("O06", "Observation - restaurants whose stored average_rating is >0.25 away from the average of their reviews", "reviews", [
  {
    "$group": {
      "_id": "$restaurant_id",
      "n": {
        "$sum": 1
      },
      "avg": {
        "$avg": "$rating"
      }
    }
  },
  {
    "$match": {
      "n": {
        "$gte": 150
      }
    }
  },
  {
    "$lookup": {
      "from": "restaurants",
      "localField": "_id",
      "foreignField": "_id",
      "as": "r"
    }
  },
  {
    "$unwind": "$r"
  },
  {
    "$match": {
      "$expr": {
        "$gt": [
          {
            "$abs": {
              "$subtract": [
                "$r.average_rating",
                "$avg"
              ]
            }
          },
          0.25
        ]
      }
    }
  },
  {
    "$count": "n"
  }
], null);
  print("\nSummary: " + fails + " failed check(s)");
})();
