# Assignment 1 – MongoDB Basics & Data Preparation

**Author:** Abhinav Chhabra

## Problem
Create my own dataset, model it in MongoDB, explain the relationships, clean and validate it, and query it.
Domain: an online bookstore (PageTurn Books), database `bookstore`, on MongoDB Atlas.

## Data source (synthetic)
All data is **synthetic**. `01_generate_raw.js` generates it with a seeded random generator (seed 42), so every run produces the same data. Defects (duplicates, missing values, wrong types, case variants, negative values, a future date, broken references) are planted on purpose so there is real cleaning to do.
Raw collections: `customers_raw` (43), `books_raw` (31), `orders_raw` (123).

## Design
One order document embeds its line items (`items[]`, with title and unit price at time of order). Customers and books are referenced by `customerId` / `bookId`. The reasons, the data dictionary, sample documents and the cleaning log are in the report (`Assignment1_MongoDB_Report.pdf`).

## Run order
Connect with mongosh (keep the connection string out of the repo; use a local `.env` that is git-ignored), then from the folder containing the scripts:
```
use bookstore
load("01_generate_raw.js")
load("02_clean.js")
load("03_queries.js")
```

## Expected results
| Collection | Before | After |
|---|---|---|
| customers | 43 | 40 |
| books | 31 | 30 |
| orders | 123 | 117 |

3 orders go to `orders_quarantine` (broken customer C999, broken book B999, future date 2031). 21 cleaning actions are recorded in `cleaning_log`. After cleaning there are 0 broken references. `$jsonSchema` validators and a unique index are applied to the clean collections.

## Limitations
Synthetic data, small size, one year of orders; results illustrate technique, not real book sales.

## AI use
I used an AI assistant (Claude) to help write and debug the scripts and to draft the report; I ran everything myself and can explain it.
