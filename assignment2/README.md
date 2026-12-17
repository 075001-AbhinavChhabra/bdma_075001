# Assignment 2 – Two Business Problems, Analysed With Queries

**Author:** Abhinav Chhabra

## Data source and licence
Kaggle dataset **"Food Delivery NoSQL Database (MongoDB)"** by GenerateRealData (generaterealdata.com):
https://www.kaggle.com/datasets/generaterealdata/food-delivery-nosql-database-mongodb
Licence: **CC BY 4.0** (attribution given). Accessed 16 December 2026. The data is synthetic.

## Problems
1. **Courier capacity and demand timing** (stakeholder: head of logistics) – where is courier load highest, and when is demand peaking?
2. **Which restaurants need a performance review** (stakeholder: restaurant partnerships manager) – cancellation rate with a volume floor, and whether the stored rating can be trusted.
Metrics, populations, periods, thresholds and assumptions are in the report (`Assignment2_Business_Problems_Report.pdf`).

## Data preparation
The full orders file is about 300 MB, too big for the free Atlas tier. I loaded a subset: all orders placed on or after 2025-10-01, plus the customers and reviews they reference, plus all restaurants, couriers and menu items. Nothing was edited, so references still resolve. Study period: 2025-10-01 to 2026-03-31.

| Collection | Full | Loaded |
|---|---|---|
| orders | 316,200 | 163,864 |
| customers | 59,160 | 52,714 |
| reviews | 127,500 | 66,329 |
| restaurants / couriers / menu items | 306 / 2,040 / 7,344 | same |

## Setup
1. Install MongoDB Database Tools (for `mongoimport`) and mongosh.
2. Unzip `food_delivery_subset.zip`, open PowerShell in that folder and run
   `.\load.ps1 "<your Atlas connection string>/food_delivery"`
   (type it in the terminal; do not save it in any file in this repo).
3. In mongosh:
```
use food_delivery
load("01_quality_checks.js")
load("02_problem1_courier_capacity.js")
load("03_problem2_restaurant_review.js")
```

## Expected results
- Counts: orders 163864, customers 52714, reviews 66329.
- Quality checks Q01–Q15 all pass (0). Observations: 53 / 24,500 / 17,464 / 6,927 / 30,444 / 72.
- Problem 1, deliveries per courier: New York 90.5, Seattle 85.5, Chicago 82.4, San Francisco 68.1, Austin 60.7, Los Angeles 57.3. Delivery time about 49.5 min in every city. Dinner (17–20) = 33.1% of orders.
- Problem 2: platform cancellation rate 7.97% (13,068 / 163,864); 124 restaurants have at least 400 orders; top is Kenji's Table (New York) 10.64%, z = 2.73; only 3 restaurants have z > 2 (about 2.8 expected by chance). Stored `average_rating` differs from the rating recomputed from reviews by more than 0.25 for 72 of 139 restaurants.
Every script ends with reconciliation lines that should read OK.

## Limitations
Synthetic data; hours are UTC read as local time; the 45-minute target is my own assumption; `is_active` is a current flag, so couriers are counted by having delivered at least once; the rankings are observations, not causal claims.

## AI use
I used an AI assistant (Claude) to help build the scripts and draft the report; I ran everything myself and can explain it.
