"""Replace leftover shelf labels on products with the manager department names."""
import html
import os
import re

import psycopg

DEPARTMENTS = [
    "Rice",
    "Lentils & Pulses",
    "Atta & Flour",
    "Spices & Masala",
    "General",
    "Dry Fruits & Nuts",
    "Snacks & Namkeen",
    "Biscuits & Cookies",
    "Ready to Eat",
    "Beverages",
    "Dairy & Eggs",
    "Fresh Fruits & Vegetables",
    "Frozen Foods",
    "Sweets & Bakery",
    "Personal Care",
    "Household",
    "Pooja Items",
    "Pickles, Chutneys & Sauces",
    "Cooking Oils & Ghee",
    "Noodles, Pasta & Vermicelli",
    "Papad, Fryums & Pani Puri",
    "Breakfast & Cereals",
]
DEPT_BY_LOWER = {name.lower(): name for name in DEPARTMENTS}

ALIASES = {
    "other snacks": "Snacks & Namkeen",
    "other snack": "Snacks & Namkeen",
    "deep snacks": "Snacks & Namkeen",
    "indian snacks": "Snacks & Namkeen",
    "namkeen": "Snacks & Namkeen",
    "chips": "Snacks & Namkeen",
    "makhana": "Snacks & Namkeen",
    "oms snacks": "Snacks & Namkeen",
    "haldirams delhi": "Snacks & Namkeen",
    "haldiram's delhi": "Snacks & Namkeen",
    "kurkure": "Snacks & Namkeen",
    "lays": "Snacks & Namkeen",
    "mirch masala snacks": "Snacks & Namkeen",
    "papad": "Papad, Fryums & Pani Puri",
    "fryums": "Papad, Fryums & Pani Puri",
    "pani puri": "Papad, Fryums & Pani Puri",
    "pani-puri": "Papad, Fryums & Pani Puri",
    "golgappa": "Papad, Fryums & Pani Puri",
    "noodles": "Noodles, Pasta & Vermicelli",
    "pasta": "Noodles, Pasta & Vermicelli",
    "vermicelli": "Noodles, Pasta & Vermicelli",
    "instant noodles": "Noodles, Pasta & Vermicelli",
    "other spices": "Spices & Masala",
    "other masala": "Spices & Masala",
    "other spice": "Spices & Masala",
    "shan masala": "Spices & Masala",
    "mdh masala": "Spices & Masala",
    "everest masalas": "Spices & Masala",
    "masala & spices": "Spices & Masala",
    "spices": "Spices & Masala",
    "pattu spices": "Spices & Masala",
    "pattu spice": "Spices & Masala",
    "pattu lentils": "Lentils & Pulses",
    "dal & pulses": "Lentils & Pulses",
    "dal": "Lentils & Pulses",
    "pulses": "Lentils & Pulses",
    "lentils": "Lentils & Pulses",
    "beans": "Lentils & Pulses",
    "deep lentils": "Lentils & Pulses",
    "other lentils": "Lentils & Pulses",
    "frozen snacks": "Frozen Foods",
    "frozen vegetables": "Frozen Foods",
    "frozen fruits": "Frozen Foods",
    "frozen paratha": "Frozen Foods",
    "frozen parathas": "Frozen Foods",
    "deep frozen snacks": "Frozen Foods",
    "deep frozen paratha": "Frozen Foods",
    "ice cream": "Frozen Foods",
    "icecream": "Frozen Foods",
    "ice-cream": "Frozen Foods",
    "frozen entrees": "Frozen Foods",
    "udupi frozen entrees": "Frozen Foods",
    "groceries general": "General",
    "grocery": "General",
    "grocery & staples": "General",
    "other": "General",
    "britannia biscuits": "Biscuits & Cookies",
    "parle biscuits": "Biscuits & Cookies",
    "biscuits": "Biscuits & Cookies",
    "cookies": "Biscuits & Cookies",
    "rusk": "Biscuits & Cookies",
    "biscuits & bakery": "Biscuits & Cookies",
    "deep khari and khakra": "Biscuits & Cookies",
    "khakra": "Biscuits & Cookies",
    "khari": "Biscuits & Cookies",
    "chikki": "Biscuits & Cookies",
    "general rusk/biscuits": "Biscuits & Cookies",
    "tea/coffee": "Beverages",
    "tea": "Beverages",
    "coffee": "Beverages",
    "soft drinks": "Beverages",
    "juices": "Beverages",
    "drinks non fizzy": "Beverages",
    "fizzy drinks": "Beverages",
    "pulp": "Beverages",
    "bulk flour": "Atta & Flour",
    "deep flour": "Atta & Flour",
    "other flours": "Atta & Flour",
    "non basmati rice": "Rice",
    "basmati rice": "Rice",
    "pooja products": "Pooja Items",
    "incense": "Pooja Items",
    "pooja & religious": "Pooja Items",
    "agarbatti": "Pooja Items",
    "vegies": "Fresh Fruits & Vegetables",
    "veggies": "Fresh Fruits & Vegetables",
    "vegetables": "Fresh Fruits & Vegetables",
    "dosa batter": "Breakfast & Cereals",
    "poha/murmura": "Breakfast & Cereals",
    "poha": "Breakfast & Cereals",
    "murmura": "Breakfast & Cereals",
    "instant sauce mix": "Pickles, Chutneys & Sauces",
    "pastes": "Pickles, Chutneys & Sauces",
    "other pickle": "Pickles, Chutneys & Sauces",
    "pattu chutneys/sauces": "Pickles, Chutneys & Sauces",
    "frozen sweets": "Sweets & Bakery",
    "desert mix": "Sweets & Bakery",
    "dessert mix": "Sweets & Bakery",
    "imported sweets": "Sweets & Bakery",
    "mithai": "Sweets & Bakery",
    "sweets & desserts": "Sweets & Bakery",
    "disposables": "Household",
    "utensils": "Household",
    "household cleaning": "Household",
    "home & kitchen": "Household",
    "household essentials": "Household",
    "cosmetics": "Personal Care",
    "healthcare": "Personal Care",
    "baby care": "Personal Care",
    "cooking oil": "Cooking Oils & Ghee",
    "other oil": "Cooking Oils & Ghee",
    "bulk oil": "Cooking Oils & Ghee",
    "ghee": "Cooking Oils & Ghee",
    "bulk ghee": "Cooking Oils & Ghee",
    "oil & ghee": "Cooking Oils & Ghee",
    "oil and ghee": "Cooking Oils & Ghee",
    "cooking oils & ghee": "Cooking Oils & Ghee",
    "pickles": "Pickles, Chutneys & Sauces",
    "chutneys": "Pickles, Chutneys & Sauces",
    "pickles & chutneys": "Pickles, Chutneys & Sauces",
    "sauces & condiments": "Pickles, Chutneys & Sauces",
    "pickles, chutneys & sauces": "Pickles, Chutneys & Sauces",
    "sauces": "Pickles, Chutneys & Sauces",
    "cereals": "Breakfast & Cereals",
    "breakfast": "Breakfast & Cereals",
    "breakfast cereals": "Breakfast & Cereals",
    "corn flakes": "Breakfast & Cereals",
    "oats": "Breakfast & Cereals",
    "breakfast & cereals": "Breakfast & Cereals",
    "yoghurt": "Dairy & Eggs",
    "yogurt": "Dairy & Eggs",
    "paneer": "Dairy & Eggs",
    "milk": "Dairy & Eggs",
    "butter": "Dairy & Eggs",
    "eggs": "Dairy & Eggs",
    "egg": "Dairy & Eggs",
    "other mixes": "Ready to Eat",
    "other ready to eats": "Ready to Eat",
    "ready-to-eat meals": "Ready to Eat",
    "instant food & ready to eat": "Ready to Eat",
    "haldirams ready to eats": "Ready to Eat",
    "nuts & dry fruits": "Dry Fruits & Nuts",
    "dry fruits": "Dry Fruits & Nuts",
    "nuts & seeds": "Dry Fruits & Nuts",
    "mukhwas/ mouth freshner": "Snacks & Namkeen",
    "mukhwas": "Snacks & Namkeen",
}


def parse_cs(raw: str) -> dict[str, str]:
    parts = {}
    for chunk in raw.split(";"):
        chunk = chunk.strip()
        if not chunk or "=" not in chunk:
            continue
        key, value = chunk.split("=", 1)
        parts[key.strip().lower()] = value.strip()
    return parts


def alias(label: str) -> str | None:
    key = label.strip().lower()
    if not key:
        return None
    if key in DEPT_BY_LOWER:
        return DEPT_BY_LOWER[key]
    return ALIASES.get(key)


def department_for(raw: str | None) -> str:
    if raw is None or not raw.strip():
        return "General"
    text = html.unescape(raw).replace("\xa0", " ").strip()
    text = re.sub(r"\s*/\s*", " / ", text)
    known = alias(text)
    if known and text.lower() in DEPT_BY_LOWER:
        return known
    parent, _, sub = text.partition(" / ")
    parent = parent.strip()
    sub = sub.strip()
    if sub:
        from_sub = alias(sub)
        if from_sub:
            return from_sub
    if parent.lower() in DEPT_BY_LOWER:
        return DEPT_BY_LOWER[parent.lower()]
    return alias(parent) or "General"


def main() -> None:
    raw = os.environ["ConnectionStrings__DefaultConnection"]
    p = parse_cs(raw)
    conninfo = (
        f"host={p.get('host') or p.get('server')} port={p.get('port') or '5432'} "
        f"dbname={p.get('database') or p.get('initial catalog')} "
        f"user={p.get('username') or p.get('user id') or p.get('userid')} "
        f"password={p['password']} sslmode=require"
    )
    with psycopg.connect(conninfo) as conn:
        with conn.cursor() as cur:
            cur.execute('SELECT DISTINCT "Category" FROM "Products"')
            labels = [row[0] for row in cur.fetchall()]
            changed = 0
            for label in labels:
                target = department_for(label)
                if label == target:
                    continue
                cur.execute(
                    """
                    UPDATE "Products"
                    SET "Category" = %s, "UpdatedAtUtc" = NOW()
                    WHERE "Category" IS NOT DISTINCT FROM %s
                    """,
                    (target, label),
                )
                print(f"{cur.rowcount} | {label!r} -> {target}")
                changed += cur.rowcount
            conn.commit()
            print(f"UPDATED {changed}")
            cur.execute(
                """
                SELECT "Category", COUNT(*)
                FROM "Products"
                GROUP BY "Category"
                ORDER BY COUNT(*) DESC
                """
            )
            print("REMAINING")
            for name, count in cur.fetchall():
                print(f"{count} | {name!r}")


if __name__ == "__main__":
    main()
