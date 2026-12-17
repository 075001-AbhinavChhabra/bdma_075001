// 03_problem2_restaurant_review.js - Problem 2: which restaurants deserve a performance review?
// Run in mongosh:  use food_delivery   then   load("03_problem2_restaurant_review.js")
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
  const PLACED = N;
  const CANC = d.orders.countDocuments({ ...WIN, status: "cancelled" });
  const P = CANC / PLACED;           // platform-wide cancellation rate = baseline for the comparison
  print("Baseline: " + CANC + " cancelled / " + PLACED + " placed = " + (P * 100).toFixed(2) + " %");

  // P2-A  Platform-wide cancellation rate (cancelled / placed)
  const R_P2_A = run("P2-A", "Platform-wide cancellation rate (cancelled / placed)", "orders", [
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
      "_id": null,
      "placed": {
        "$sum": 1
      },
      "cancelled": {
        "$sum": {
          "$cond": [
            {
              "$eq": [
                "$status",
                "cancelled"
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
      "placed": 1,
      "cancelled": 1,
      "rate": {
        "$divide": [
          "$cancelled",
          "$placed"
        ]
      },
      "rate_pct": {
        "$round": [
          {
            "$multiply": [
              {
                "$divide": [
                  "$cancelled",
                  "$placed"
                ]
              },
              100
            ]
          },
          2
        ]
      }
    }
  }
]);

  // P2-B  Ten highest cancellation rates among restaurants with >= 400 placed orders
  const R_P2_B = run("P2-B", "Ten highest cancellation rates among restaurants with >= 400 placed orders", "orders", [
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
      "_id": "$restaurant_id",
      "placed": {
        "$sum": 1
      },
      "cancelled": {
        "$sum": {
          "$cond": [
            {
              "$eq": [
                "$status",
                "cancelled"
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
    "$match": {
      "placed": {
        "$gte": 400
      }
    }
  },
  {
    "$addFields": {
      "rate": {
        "$divide": [
          "$cancelled",
          "$placed"
        ]
      }
    }
  },
  {
    "$addFields": {
      "se": {
        "$sqrt": {
          "$divide": [
            {
              "$multiply": [
                P,
                {
                  "$subtract": [
                    1,
                    P
                  ]
                }
              ]
            },
            "$placed"
          ]
        }
      }
    }
  },
  {
    "$addFields": {
      "z": {
        "$divide": [
          {
            "$subtract": [
              "$rate",
              P
            ]
          },
          "$se"
        ]
      }
    }
  },
  {
    "$sort": {
      "rate": -1,
      "_id": 1
    }
  },
  {
    "$limit": 10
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
    "$project": {
      "_id": 1,
      "name": {
        "$first": "$r.name"
      },
      "city": {
        "$first": "$r.city"
      },
      "placed": 1,
      "cancelled": 1,
      "rate_pct": {
        "$round": [
          {
            "$multiply": [
              "$rate",
              100
            ]
          },
          2
        ]
      },
      "z": {
        "$round": [
          "$z",
          2
        ]
      }
    }
  }
]);

  // P2-C  How many eligible restaurants look 'high' (z > 2), versus how many chance alone would produce
  const R_P2_C = run("P2-C", "How many eligible restaurants look 'high' (z > 2), versus how many chance alone would produce", "orders", [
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
      "_id": "$restaurant_id",
      "placed": {
        "$sum": 1
      },
      "cancelled": {
        "$sum": {
          "$cond": [
            {
              "$eq": [
                "$status",
                "cancelled"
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
    "$match": {
      "placed": {
        "$gte": 400
      }
    }
  },
  {
    "$addFields": {
      "rate": {
        "$divide": [
          "$cancelled",
          "$placed"
        ]
      }
    }
  },
  {
    "$addFields": {
      "se": {
        "$sqrt": {
          "$divide": [
            {
              "$multiply": [
                P,
                {
                  "$subtract": [
                    1,
                    P
                  ]
                }
              ]
            },
            "$placed"
          ]
        }
      }
    }
  },
  {
    "$addFields": {
      "z": {
        "$divide": [
          {
            "$subtract": [
              "$rate",
              P
            ]
          },
          "$se"
        ]
      }
    }
  },
  {
    "$group": {
      "_id": null,
      "eligible_restaurants": {
        "$sum": 1
      },
      "z_above_2": {
        "$sum": {
          "$cond": [
            {
              "$gt": [
                "$z",
                2
              ]
            },
            1,
            0
          ]
        }
      },
      "z_below_minus2": {
        "$sum": {
          "$cond": [
            {
              "$lt": [
                "$z",
                -2
              ]
            },
            1,
            0
          ]
        }
      },
      "min_rate_pct": {
        "$min": {
          "$multiply": [
            "$rate",
            100
          ]
        }
      },
      "max_rate_pct": {
        "$max": {
          "$multiply": [
            "$rate",
            100
          ]
        }
      }
    }
  },
  {
    "$project": {
      "_id": 0,
      "eligible_restaurants": 1,
      "z_above_2": 1,
      "z_below_minus2": 1,
      "expected_by_chance_each_side": {
        "$round": [
          {
            "$multiply": [
              "$eligible_restaurants",
              0.0228
            ]
          },
          1
        ]
      },
      "min_rate_pct": {
        "$round": [
          "$min_rate_pct",
          2
        ]
      },
      "max_rate_pct": {
        "$round": [
          "$max_rate_pct",
          2
        ]
      }
    }
  }
]);

  // P2-D  Reconciliation: stored average_rating vs rating recomputed from reviews (restaurants with >= 150 reviews)
  const R_P2_D = run("P2-D", "Reconciliation: stored average_rating vs rating recomputed from reviews (restaurants with >= 150 reviews)", "reviews", [
  {
    "$group": {
      "_id": "$restaurant_id",
      "n": {
        "$sum": 1
      },
      "computed": {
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
    "$addFields": {
      "gap": {
        "$abs": {
          "$subtract": [
            "$r.average_rating",
            "$computed"
          ]
        }
      }
    }
  },
  {
    "$group": {
      "_id": null,
      "restaurants": {
        "$sum": 1
      },
      "mean_abs_gap": {
        "$avg": "$gap"
      },
      "gap_over_025": {
        "$sum": {
          "$cond": [
            {
              "$gt": [
                "$gap",
                0.25
              ]
            },
            1,
            0
          ]
        }
      },
      "min_computed": {
        "$min": "$computed"
      },
      "max_computed": {
        "$max": "$computed"
      },
      "min_stored": {
        "$min": "$r.average_rating"
      },
      "max_stored": {
        "$max": "$r.average_rating"
      }
    }
  },
  {
    "$project": {
      "_id": 0,
      "restaurants": 1,
      "mean_abs_gap": {
        "$round": [
          "$mean_abs_gap",
          2
        ]
      },
      "gap_over_025": 1,
      "computed_range": [
        {
          "$round": [
            "$min_computed",
            2
          ]
        },
        {
          "$round": [
            "$max_computed",
            2
          ]
        }
      ],
      "stored_range": [
        {
          "$round": [
            "$min_stored",
            2
          ]
        },
        {
          "$round": [
            "$max_stored",
            2
          ]
        }
      ]
    }
  }
]);

  // P2-E  Five lowest-rated restaurants by recomputed rating (>= 150 reviews), with share of 1-2 star reviews
  const R_P2_E = run("P2-E", "Five lowest-rated restaurants by recomputed rating (>= 150 reviews), with share of 1-2 star reviews", "reviews", [
  {
    "$group": {
      "_id": "$restaurant_id",
      "reviews": {
        "$sum": 1
      },
      "avg": {
        "$avg": "$rating"
      },
      "low": {
        "$sum": {
          "$cond": [
            {
              "$lte": [
                "$rating",
                2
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
    "$match": {
      "reviews": {
        "$gte": 150
      }
    }
  },
  {
    "$sort": {
      "avg": 1,
      "_id": 1
    }
  },
  {
    "$limit": 5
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
    "$project": {
      "_id": 1,
      "name": {
        "$first": "$r.name"
      },
      "city": {
        "$first": "$r.city"
      },
      "reviews": 1,
      "avg_rating": {
        "$round": [
          "$avg",
          2
        ]
      },
      "low_pct": {
        "$round": [
          {
            "$multiply": [
              {
                "$divide": [
                  "$low",
                  "$reviews"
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

  // ---- reconciliation ----
  print("\n=== RECONCILIATION ===");
  const a = R_P2_A[0];
  print((a.placed === PLACED && a.cancelled === CANC ? "OK  " : "BAD ") + " P2-A matches direct counts: " + a.cancelled + " / " + a.placed);
  print((PLACED === d.orders.countDocuments({ ...WIN, status: "delivered" }) + CANC ? "OK  " : "BAD ") + " delivered + cancelled = placed");
  const byRest = d.orders.aggregate([{ $match: WIN }, { $group: { _id: "$restaurant_id", n: { $sum: 1 } } }, { $group: { _id: null, restaurants: { $sum: 1 }, orders: { $sum: "$n" } } }]).toArray()[0];
  print((byRest.orders === PLACED ? "OK  " : "BAD ") + " per-restaurant counts add to all orders: " + byRest.orders + " vs " + PLACED + " (" + byRest.restaurants + " restaurants, " + R_P2_C[0].eligible_restaurants + " eligible with >= 400 orders)");
})();
