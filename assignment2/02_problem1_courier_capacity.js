// 02_problem1_courier_capacity.js - Problem 1: where is courier capacity thinnest, and when is demand highest?
// Run in mongosh:  use food_delivery   then   load("02_problem1_courier_capacity.js")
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
  const N = d.orders.countDocuments(WIN);
  const DELIVERED = d.orders.countDocuments({ ...WIN, status: "delivered" });
  print("Orders placed in period: " + N + " | delivered: " + DELIVERED);

  // P1-A  Orders placed per hour of day (demand curve)
  const R_P1_A = run("P1-A", "Orders placed per hour of day (demand curve)", "orders", [
  {
    "$match": {
      "placed_at": {
        "$gte": ISODate("2025-10-01"),
        "$lt": ISODate("2026-04-01")
      }
    }
  },
  {
    "$group": {
      "_id": {
        "$hour": "$placed_at"
      },
      "orders": {
        "$sum": 1
      }
    }
  },
  {
    "$sort": {
      "_id": 1
    }
  },
  {
    "$project": {
      "_id": 0,
      "hour": "$_id",
      "orders": 1,
      "share_pct": {
        "$round": [
          {
            "$multiply": [
              {
                "$divide": [
                  "$orders",
                  N
                ]
              },
              100
            ]
          },
          1
        ]
      }
    }
  }
]);

  // P1-B  Orders by service window (share of all orders placed)
  const R_P1_B = run("P1-B", "Orders by service window (share of all orders placed)", "orders", [
  {
    "$match": {
      "placed_at": {
        "$gte": ISODate("2025-10-01"),
        "$lt": ISODate("2026-04-01")
      }
    }
  },
  {
    "$addFields": {
      "h": {
        "$hour": "$placed_at"
      }
    }
  },
  {
    "$group": {
      "_id": {
        "$switch": {
          "branches": [
            {
              "case": {
                "$lt": [
                  "$h",
                  6
                ]
              },
              "then": "1 night 00-05"
            },
            {
              "case": {
                "$lt": [
                  "$h",
                  11
                ]
              },
              "then": "2 morning 06-10"
            },
            {
              "case": {
                "$lt": [
                  "$h",
                  14
                ]
              },
              "then": "3 lunch 11-13"
            },
            {
              "case": {
                "$lt": [
                  "$h",
                  17
                ]
              },
              "then": "4 afternoon 14-16"
            },
            {
              "case": {
                "$lt": [
                  "$h",
                  21
                ]
              },
              "then": "5 dinner 17-20"
            }
          ],
          "default": "6 late 21-23"
        }
      },
      "orders": {
        "$sum": 1
      }
    }
  },
  {
    "$sort": {
      "_id": 1
    }
  },
  {
    "$project": {
      "_id": 0,
      "window": "$_id",
      "orders": 1,
      "share_pct": {
        "$round": [
          {
            "$multiply": [
              {
                "$divide": [
                  "$orders",
                  N
                ]
              },
              100
            ]
          },
          1
        ]
      }
    }
  }
]);

  // P1-C  Courier load by city: delivered orders per courier who delivered at least once
  const R_P1_C = run("P1-C", "Courier load by city: delivered orders per courier who delivered at least once", "orders", [
  {
    "$match": {
      "placed_at": {
        "$gte": ISODate("2025-10-01"),
        "$lt": ISODate("2026-04-01")
      },
      "status": "delivered"
    }
  },
  {
    "$group": {
      "_id": "$courier_id",
      "deliveries": {
        "$sum": 1
      }
    }
  },
  {
    "$lookup": {
      "from": "couriers",
      "localField": "_id",
      "foreignField": "_id",
      "as": "c"
    }
  },
  {
    "$unwind": "$c"
  },
  {
    "$group": {
      "_id": "$c.city",
      "working_couriers": {
        "$sum": 1
      },
      "deliveries": {
        "$sum": "$deliveries"
      }
    }
  },
  {
    "$project": {
      "_id": 0,
      "city": "$_id",
      "working_couriers": 1,
      "deliveries": 1,
      "deliveries_per_courier": {
        "$round": [
          {
            "$divide": [
              "$deliveries",
              "$working_couriers"
            ]
          },
          1
        ]
      }
    }
  },
  {
    "$sort": {
      "deliveries_per_courier": -1
    }
  }
]);

  // P1-D  Service level by city: average minutes placed to delivered, and share over 45 minutes
  const R_P1_D = run("P1-D", "Service level by city: average minutes placed to delivered, and share over 45 minutes", "orders", [
  {
    "$match": {
      "placed_at": {
        "$gte": ISODate("2025-10-01"),
        "$lt": ISODate("2026-04-01")
      },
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
    "$unwind": "$c"
  },
  {
    "$addFields": {
      "mins": {
        "$divide": [
          {
            "$subtract": [
              "$delivered_at",
              "$placed_at"
            ]
          },
          60000
        ]
      }
    }
  },
  {
    "$group": {
      "_id": "$c.city",
      "delivered": {
        "$sum": 1
      },
      "avg_min": {
        "$avg": "$mins"
      },
      "over45": {
        "$sum": {
          "$cond": [
            {
              "$gt": [
                "$mins",
                45
              ]
            },
            1,
            0
          ]
        }
      }
    }
  },
  {
    "$project": {
      "_id": 0,
      "city": "$_id",
      "delivered": 1,
      "avg_min": {
        "$round": [
          "$avg_min",
          1
        ]
      },
      "over45_pct": {
        "$round": [
          {
            "$multiply": [
              {
                "$divide": [
                  "$over45",
                  "$delivered"
                ]
              },
              100
            ]
          },
          1
        ]
      }
    }
  },
  {
    "$sort": {
      "city": 1
    }
  }
]);

  // P1-E  Courier roster by city (all couriers vs is_active flag)
  const R_P1_E = run("P1-E", "Courier roster by city (all couriers vs is_active flag)", "couriers", [
  {
    "$group": {
      "_id": "$city",
      "roster": {
        "$sum": 1
      },
      "flagged_active": {
        "$sum": {
          "$cond": [
            "$is_active",
            1,
            0
          ]
        }
      }
    }
  },
  {
    "$project": {
      "_id": 0,
      "city": "$_id",
      "roster": 1,
      "flagged_active": 1
    }
  },
  {
    "$sort": {
      "city": 1
    }
  }
]);

  // ---- reconciliation: every summary must add back to the source count ----
  const sum = (arr, f) => arr.reduce((s, x) => s + x[f], 0);
  print("\n=== RECONCILIATION ===");
  print((sum(R_P1_A, "orders") === N ? "OK  " : "BAD ") + " hourly orders add to all orders placed: " + sum(R_P1_A, "orders") + " vs " + N);
  print((sum(R_P1_B, "orders") === N ? "OK  " : "BAD ") + " service windows add to all orders placed: " + sum(R_P1_B, "orders") + " vs " + N);
  print((sum(R_P1_C, "deliveries") === DELIVERED ? "OK  " : "BAD ") + " city deliveries add to delivered orders: " + sum(R_P1_C, "deliveries") + " vs " + DELIVERED);
  print((sum(R_P1_D, "delivered") === DELIVERED ? "OK  " : "BAD ") + " service-level rows add to delivered orders: " + sum(R_P1_D, "delivered") + " vs " + DELIVERED);
})();
