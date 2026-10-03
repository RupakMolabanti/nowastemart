"""Apply DisplayName to all products from Product.Name using deterministic cleaner rules."""
import os, re, sys
import psycopg

cs = os.environ["ConnectionStrings__DefaultConnection"]

def g(key: str):
    m = re.search(rf"(?i){re.escape(key)}=([^;]+)", cs)
    return m.group(1) if m else None

BRAND = {
    "HF": "Haldiram's", "HR": "Haldiram's", "HRN": "Haldiram's", "HALDIRAM": "Haldiram's", "HALDIRAMS": "Haldiram's",
    "DEEP": "Deep", "SWAD": "Swad", "AMUL": "Amul", "TRS": "TRS", "NATCO": "Natco", "HEERA": "Heera", "LAXMI": "Laxmi",
    "BANSI": "Bansi", "PATTU": "Pattu", "CQV": "CQV", "SWASTIK": "Swastik", "SWASTICK": "Swastik",
    "AMMAS": "Ammas", "MTR": "MTR", "GITS": "Gits", "ASHOKA": "Ashoka", "MDH": "MDH", "EVEREST": "Everest",
    "CATCH": "Catch", "TATA": "Tata", "FORTUNE": "Fortune", "KOHINOOR": "Kohinoor", "TRUSPICE": "Truspice",
    "KATOOMBA": "Katoomba", "AHMED": "Ahmed", "PATEL": "Patel", "GARVI": "Garvi", "SURATI": "Surati", "BRAR": "Brar",
    "GE": "GE", "KF": "KF", "OM": "OM", "HC": "HC", "TOP": "Top", "ADUKALE": "Adukale", "AMBA": "Amba",
    "WAGH": "Wagh", "BAKRI": "Bakri", "CHERABS": "Cherabs", "MM": "MM",
}
ABBREV = {
    "MSLA": "Masala", "MASALA": "Masala", "DBL": "Double", "PIC": "Pickle", "PICK": "Pickle",
    "CHIL": "Chilli", "CHILI": "Chilli", "CHILLI": "Chilli", "CHLKA": "Chilka", "CHILKA": "Chilka",
    "UDAD": "Urad", "URID": "Urad", "URAD": "Urad", "MUNG": "Moong", "MOONG": "Moong",
    "TOOR": "Toor", "TOOVAR": "Toor", "TUVAR": "Toor", "ARHAR": "Toor",
    "MASOOR": "Masoor", "MASUR": "Masoor", "CHANA": "Chana", "CHANNA": "Chana",
    "DHAL": "Dal", "DAAL": "Dal", "DAL": "Dal", "LTR": "L", "LITRE": "L", "LITER": "L",
    "PCS": "pcs", "PC": "pc", "PKT": "Pack", "PK": "Pack", "RTE": "Ready to Eat",
    "FRZN": "Frozen", "FZ": "Frozen", "ORG": "Organic", "WHL": "Whole", "SPL": "Special", "SPCL": "Special",
    "SLT": "Salted", "SLTD": "Salted", "RST": "Roasted", "RSTD": "Roasted", "PWD": "Powder", "PWDR": "Powder",
    "ATTG": "Atta", "RAJMA": "Rajma", "RAJMAH": "Rajma", "RASEELA": "Raseela", "AUST": "Australian",
    "DK": "Dark", "GOBI": "Gobi", "KULCHA": "Kulcha", "PARATHA": "Paratha", "CORIANDER": "Coriander",
}
PHRASES = [
    (r"\bINDIA\s*GATE\b", "India Gate"), (r"\bEAST\s*END\b", "East End"), (r"\bLAL\s*QILLA\b", "Lal Qilla"),
    (r"\bREADY\s*TO\s*EAT\b", "Ready to Eat"), (r"\bWAGH\s*BAKRI\b", "Wagh Bakri"),
    (r"\bTOOR\s*DAL\b", "Toor Dal"), (r"\bMOONG\s*DAL\b", "Moong Dal"), (r"\bMUNG\s*DAL\b", "Moong Dal"),
    (r"\bMASOOR\s*DAL\b", "Masoor Dal"), (r"\bCHANA\s*DAL\b", "Chana Dal"),
    (r"\bURAD\s*DAL\b", "Urad Dal"), (r"\bUDAD\s*DAL\b", "Urad Dal"),
]
SMALL = {"and", "or", "of", "with", "the", "a", "an", "in", "for", "to"}
KEEP = {"MTR", "MDH", "TRS", "CQV", "GE", "KF", "OM", "HC", "MM"}

def normalize_size(t: str) -> str:
    t = t.upper()
    t = re.sub(r"\b(\d+(?:\.\d+)?)\s*LTRS?\b", r"\1L", t)
    t = re.sub(r"\b(\d+(?:\.\d+)?)\s*LITRES?\b", r"\1L", t)
    t = re.sub(r"\b(\d+(?:\.\d+)?)\s*LITERS?\b", r"\1L", t)
    t = re.sub(r"\b(\d+(?:\.\d+)?)\s*KGS?\b", r"\1kg", t)
    t = re.sub(r"\b(\d+(?:\.\d+)?)\s*GMS?\b", r"\1g", t)
    t = re.sub(r"\b(\d+(?:\.\d+)?)\s*GRAMS?\b", r"\1g", t)
    t = re.sub(r"\b(\d+(?:\.\d+)?)G\b", r"\1g", t)
    t = re.sub(r"\b(\d+)\s*PCS?\b", r"\1 pcs", t)
    return t

def title_token(tok: str, index: int) -> str:
    if re.fullmatch(r"\d+(?:\.\d+)?(?:kg|g|l|ml|pcs?)", tok, flags=re.I):
        m = re.match(r"(\d+(?:\.\d+)?)([A-Za-z]+)", tok)
        return f"{m.group(1)}{m.group(2).lower()}" if m else tok
    up = tok.upper()
    if up in ABBREV: return ABBREV[up]
    if up in BRAND: return BRAND[up]
    if index > 0 and tok.lower() in SMALL: return tok.lower()
    if len(tok) <= 3 and tok.isalpha() and up in KEEP: return up
    return tok[:1].upper() + tok[1:].lower() if tok else tok

def clean(raw: str) -> str:
    if not raw or not str(raw).strip():
        return ""
    t = str(raw).strip().replace("_", " ").replace("/", " ")
    t = re.sub(r"[^\w\s.\-']", " ", t)
    t = normalize_size(t)
    for pat, repl in PHRASES:
        t = re.sub(pat, repl, t, flags=re.I)
    t = re.sub(r"\s+", " ", t).strip()
    tokens = t.split(" ")
    brand = None
    rest = tokens
    if tokens and tokens[0].upper() in BRAND:
        brand = BRAND[tokens[0].upper()]
        rest = tokens[1:]
    out = []
    if brand:
        out.append(brand)
    for i, tok in enumerate(rest):
        if not tok:
            continue
        if brand and tok.upper() == brand.upper().replace("'S", "").replace("'", ""):
            continue
        out.append(title_token(tok, i))
    display = " ".join(out)
    display = re.sub(r"\s+", " ", display).strip()
    display = re.sub(r"\b(\d+(?:\.\d+)?)(kg|g|l|ml)\b", lambda m: m.group(1) + m.group(2).lower(), display, flags=re.I)
    return display[:300]

def log(msg: str) -> None:
    print(msg, flush=True)

conn = psycopg.connect(
    host=g("Host"),
    port=g("Port") or "5432",
    dbname=g("Database"),
    user=g("Username") or g("User Id"),
    password=g("Password"),
    sslmode="require",
    connect_timeout=30,
    options="-c statement_timeout=120000",
)
conn.autocommit = True
log("Connected")

with conn.cursor() as cur:
    log("Ensuring DisplayName column…")
    cur.execute("""
        ALTER TABLE "Products"
        ADD COLUMN IF NOT EXISTS "DisplayName" character varying(300) NULL
    """)
    log("Column ready; loading products…")
    cur.execute('SELECT "Id", "Name", "DisplayName" FROM "Products"')
    rows = cur.fetchall()

log(f"Loaded {len(rows)} products")

updates = []
samples = []
for pid, name, existing in rows:
    display = clean(name)
    if not display:
        continue
    if existing and str(existing).strip() == display:
        continue
    updates.append((display, pid))
    if len(samples) < 12:
        samples.append((name, display))

log(f"Prepared {len(updates)} updates")
BATCH = 200
with conn.cursor() as cur:
    for i in range(0, len(updates), BATCH):
        chunk = updates[i : i + BATCH]
        cur.executemany('UPDATE "Products" SET "DisplayName"=%s WHERE "Id"=%s', chunk)
        log(f"  wrote {min(i + BATCH, len(updates))}/{len(updates)}")

log(f"Updated {len(updates)} DisplayName values")
for a, b in samples:
    log(f"  {a!r} -> {b!r}")
sys.exit(0)
