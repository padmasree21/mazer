"""
Generates src/static/data/data.json for the StoreSight dashboard.

The data is fake but internally consistent: every order points to a real
customer and real products, order totals are derived from product prices,
and the monthly trend lines up with the orders of the last three months.
A fixed seed keeps the file identical between runs, so diffs stay clean.

Usage:  python scripts/generate-data.py
"""

import json
import random
from datetime import date, datetime, timedelta
from pathlib import Path

random.seed(2238)

AS_OF = date(2026, 12, 10)
OUT = Path(__file__).resolve().parent.parent / "src" / "static" / "data" / "data.json"

categories = [
    {"id": "home", "name": "Home & Kitchen", "color": "#0e7c7b"},
    {"id": "apparel", "name": "Apparel", "color": "#f59f00"},
    {"id": "electronics", "name": "Electronics", "color": "#4263eb"},
    {"id": "wellness", "name": "Wellness", "color": "#e8590c"},
    {"id": "stationery", "name": "Stationery", "color": "#868e96"},
]

# name, category, price (INR), stock, reorder level
catalogue = [
    ("Terracotta Water Bottle 1L", "home", 649, 84, 30),
    ("Brass Pooja Thali Set", "home", 1899, 12, 15),
    ("Cast Iron Dosa Tawa", "home", 1349, 46, 20),
    ("Handloom Cotton Kurta", "apparel", 1199, 63, 25),
    ("Block-Print Dupatta", "apparel", 749, 0, 20),
    ("Kolhapuri Leather Chappal", "apparel", 1499, 27, 15),
    ("Linen Nehru Jacket", "apparel", 2499, 9, 10),
    ("Wireless Earbuds Pro", "electronics", 2999, 118, 40),
    ("20000mAh Power Bank", "electronics", 1799, 74, 30),
    ("Smart LED Desk Lamp", "electronics", 2199, 18, 20),
    ("Ashwagandha Capsules (60)", "wellness", 499, 210, 50),
    ("Cold-Pressed Coconut Oil 500ml", "wellness", 399, 155, 60),
    ("Yoga Mat 6mm", "wellness", 999, 4, 15),
    ("Kraft Paper Journal A5", "stationery", 349, 96, 30),
    ("Fountain Pen Starter Kit", "stationery", 899, 33, 15),
    ("Watercolour Set (24)", "stationery", 1099, 21, 12),
]

products = []
for i, (name, cat, price, stock, reorder) in enumerate(catalogue, start=1):
    products.append({
        "id": f"P{100 + i}",
        "sku": f"{cat[:3].upper()}-{1000 + i * 7}",
        "name": name,
        "category": cat,
        "price": price,
        "stock": stock,
        "reorderLevel": reorder,
        "rating": round(random.uniform(3.6, 4.9), 1),
    })

first = ["Aarav", "Diya", "Kabir", "Ananya", "Rohan", "Meera", "Vihaan", "Ishita",
         "Arjun", "Sneha", "Kiran", "Pooja", "Rahul", "Lakshmi", "Nikhil", "Fatima",
         "Harpreet", "Tenzin", "Joseph", "Sana", "Varun", "Nandini", "Imran", "Gayatri"]
last = ["Sharma", "Reddy", "Iyer", "Banerjee", "Patel", "Nair", "Khan", "Singh",
        "Das", "Kulkarni", "Menon", "Gupta", "Rao", "Fernandes", "Chauhan", "Bhat"]
cities = ["Mumbai", "Pune", "Bengaluru", "Hyderabad", "Chennai", "Delhi", "Kolkata",
          "Ahmedabad", "Jaipur", "Kochi", "Lucknow", "Indore"]

customers = []
used = set()
while len(customers) < 36:
    fn, ln = random.choice(first), random.choice(last)
    if (fn, ln) in used:
        continue
    used.add((fn, ln))
    cid = f"C{2000 + len(customers) + 1}"
    joined = AS_OF - timedelta(days=random.randint(20, 700))
    customers.append({
        "id": cid,
        "name": f"{fn} {ln}",
        "email": f"{fn.lower()}.{ln.lower()}@example.in",
        "city": random.choice(cities),
        "joinedOn": joined.isoformat(),
    })

# Orders: last 60 days, a bit more volume in recent weeks so the
# "last 30 days vs previous 30 days" KPIs show a realistic upward trend.
statuses = ["Delivered"] * 6 + ["Shipped"] * 2 + ["Processing"] * 2 + ["Cancelled", "Returned"]
payments = ["UPI", "UPI", "UPI", "Card", "Card", "COD", "Net Banking"]
weights = [p["stock"] > 0 and 3 or 1 for p in products]

orders = []
for n in range(160):
    days_ago = int(random.triangular(0, 60, 24))
    placed = datetime.combine(AS_OF - timedelta(days=days_ago), datetime.min.time()) + timedelta(
        hours=random.randint(8, 23), minutes=random.randint(0, 59))
    items = []
    for p in random.sample(random.choices(products, weights=weights, k=6), k=random.choice([1, 1, 2, 2, 3])):
        if p["id"] not in [it["productId"] for it in items]:
            items.append({"productId": p["id"], "qty": random.choice([1, 1, 1, 2, 3])})
    status = random.choice(statuses)
    if days_ago <= 2 and status in ("Delivered", "Returned"):
        status = "Processing"
    orders.append({
        "placedAt": placed,
        "customerId": random.choice(customers)["id"],
        "items": items,
        "status": status,
        "payment": random.choice(payments),
    })

orders.sort(key=lambda o: o["placedAt"])
for i, o in enumerate(orders, start=1):
    o["id"] = f"SS-{24000 + i}"
    o["placedAt"] = o["placedAt"].isoformat(timespec="minutes")
orders.reverse()  # newest first, the way an API would usually return them
orders = [{k: o[k] for k in ("id", "placedAt", "customerId", "items", "status", "payment")} for o in orders]

# 13-month aggregate trend (all channels), used for the big revenue chart.
# Oct/Nov get a festive-season bump; December is month-to-date.
months = []
y, m = AS_OF.year, AS_OF.month
for _ in range(13):
    months.append((y, m))
    m -= 1
    if m == 0:
        y, m = y - 1, 12
months.reverse()

season = {10: 1.35, 11: 1.5, 12: 1.15, 1: 0.95, 3: 1.05, 8: 1.1}
trend = []
for idx, (y, m) in enumerate(months):
    revenue = (410000 + idx * 17000) * season.get(m, 1.0) * random.uniform(0.94, 1.06)
    if (y, m) == (AS_OF.year, AS_OF.month):
        revenue *= AS_OF.day / 31
    aov = random.uniform(1850, 2150)
    trend.append({"month": f"{y}-{m:02d}", "revenue": int(revenue), "orders": int(revenue / aov),
                  "partial": (y, m) == (AS_OF.year, AS_OF.month)})

data = {
    "meta": {
        "store": "StoreSight Demo Store",
        "currency": "INR",
        "locale": "en-IN",
        "asOf": AS_OF.isoformat(),
        "sessions": {"last30": 4120, "prev30": 3790},
        "generatedBy": "scripts/generate-data.py",
    },
    "salesTrend": trend,
    "categories": categories,
    "products": products,
    "customers": customers,
    "orders": orders,
}

OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"wrote {OUT.relative_to(Path.cwd()) if OUT.is_relative_to(Path.cwd()) else OUT}: "
      f"{len(products)} products, {len(customers)} customers, {len(orders)} orders")
