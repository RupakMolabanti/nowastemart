const fs = require("fs");
const dir = __dirname;
const ex = JSON.parse(
  fs.readFileSync(
    "C:/Users/Rupak/.cursor/projects/c/extract_invoices.json",
    "utf8"
  )
);

function clean(n) {
  return String(n).replace(/\(\d+\)\s*$/, "").trim();
}
function chetak(lines) {
  return lines.map((l) => ({
    sku: l.sku,
    name: clean(l.name),
    quantity: l.quantity,
    unitCostPrice: l.unitCostPrice,
  }));
}

const amba = {
  supplier: "Amba Foods",
  invoiceNumber: "AMBA-PARTIAL-20260213",
  date: "2026-02-13",
  note: "Invoice # not legible; page 1 of 2 only",
  lines: [
    { sku: "P-00592", name: "Masala Mix Makhana Wirsa 80gm", quantity: 24, unitCostPrice: 4 },
    { sku: "P-00590", name: "Periperi Makhana Wirsa 80gm", quantity: 24, unitCostPrice: 4 },
    { sku: "P-00595", name: "Pudina Mint Makhana Wirsa 80gm", quantity: 24, unitCostPrice: 4 },
    { sku: "P-00591", name: "Tomato Tangy Makhana Wirsa 80gm", quantity: 24, unitCostPrice: 4 },
    { sku: "P-00791", name: "SANDWICH TRIANGLE CHAM CHAM PINK 1 KG (TH)", quantity: 5, unitCostPrice: 18 },
    { sku: "P-00790", name: "SANDWICH TRIANGLE CHAM CHAM YELLOW 1 KG (TH)", quantity: 5, unitCostPrice: 18 },
  ],
};

const c324142 = {
  supplier: "Chetak Melbourne",
  invoiceNumber: "324142",
  date: "2026-08-13",
  note: "page 2 of 2 only",
  lines: chetak([
    { sku: "CAS 202", name: "Deep Sna Puri For Bhel 340g(15)", quantity: 15, unitCostPrice: 4.25 },
    { sku: "CAS R20I", name: "Hamdard Roohafza 750ml (I) (12)", quantity: 12, unitCostPrice: 3.95 },
  ]),
};

const c324151 = {
  supplier: "Chetak Melbourne",
  invoiceNumber: "324151",
  date: "2026-08-13",
  note: "complete",
  lines: chetak([
    { sku: "CAS BHDT", name: "Bhagwati Dudhi Thepla 8Pcs(24)", quantity: 24, unitCostPrice: 2.25 },
    { sku: "CAS BHMT", name: "Bhagwati Methi Thepla 8Pcs(24)", quantity: 24, unitCostPrice: 2.25 },
    { sku: "CAS BHPT", name: "Bhagwati Palak Thepla 8Pcs(24)", quantity: 24, unitCostPrice: 2.25 },
    { sku: "CAS BR36", name: "Deep Bre F.P.Bhatura20Pcs(8)", quantity: 8, unitCostPrice: 7.95 },
    { sku: "CAS BR15", name: "Deep Bre Methi Paratha 5 pc(24)", quantity: 24, unitCostPrice: 2.95 },
    { sku: "CAS BR39", name: "Deep FP AlooParatha16PC(8)", quantity: 16, unitCostPrice: 9.95 },
    { sku: "CAS BR37", name: "Deep Bre FPPaneerParatha16P(8)", quantity: 16, unitCostPrice: 11.75 },
    { sku: "CAS IJPS", name: "Deep F S Jumbo Samosa 15pc(4)", quantity: 40, unitCostPrice: 10 },
    { sku: "CAS DIQ99", name: "Deep IQF Fro.Mango Pulp400g(24)", quantity: 24, unitCostPrice: 3.25 },
    { sku: "CAS DIQ97", name: "Deep IQF Mango Pulp 850g(12)", quantity: 12, unitCostPrice: 6.5 },
    { sku: "CAS DIQ35", name: "Deep IQF Arvi 340g(24)", quantity: 24, unitCostPrice: 1.9 },
    { sku: "CAS DIQ17", name: "Deep IQF Kantola 340g(24)", quantity: 24, unitCostPrice: 2.3 },
    { sku: "CAS DIQ18", name: "Deep IQF Karela RingCut340g(24)", quantity: 24, unitCostPrice: 1.9 },
    { sku: "CAS DIQ19", name: "Deep IQF Methi Blocks 340g(24)", quantity: 24, unitCostPrice: 2.3 },
    { sku: "CAS DIQ27", name: "Deep IQF Suran 340g(24)", quantity: 24, unitCostPrice: 1.9 },
    { sku: "CAS DIQ31", name: "Deep IQF SuratiUndhiuMx340g(24)", quantity: 24, unitCostPrice: 2.95 },
    { sku: "CAS DSPD", name: "Deep SI 8PlnDosa w/PodiPWD(24)", quantity: 24, unitCostPrice: 2.5 },
    { sku: "CAS URM", name: "Deep SI OnionRavaMasalaDos(12)", quantity: 12, unitCostPrice: 2.95 },
  ]),
};

const c324467 = {
  supplier: "Chetak Melbourne",
  invoiceNumber: "324467",
  date: "2026-08-27",
  note: "pages 2-3 of 4 only",
  lines: chetak([
    { sku: "CAS DDA", name: "Deep F A Daabeli w/ Sev 8pc(12)", quantity: 12, unitCostPrice: 6.5 },
    { sku: "CAS DF11", name: "Deep F A Patra 400g(24)", quantity: 24, unitCostPrice: 2.5 },
    { sku: "CAS DF14", name: "Deep F A PatraVata Slice1Kg(10)", quantity: 20, unitCostPrice: 4.95 },
    { sku: "CAS 30MPS", name: "Deep F S 30Punj.Cockt.Samos(12)", quantity: 12, unitCostPrice: 5.25 },
    { sku: "CAS I5C", name: "Deep F S Cktl.Dal Smsa 50pc(24)", quantity: 24, unitCostPrice: 3.25 },
    { sku: "CAS I5P", name: "Deep F S CktlPotatoSmsa50pc(24)", quantity: 24, unitCostPrice: 3.25 },
    { sku: "CAS DDSC", name: "Deep F S Del.Samo.w/Chut680(12)", quantity: 12, unitCostPrice: 6.5 },
    { sku: "CAS CZ5P", name: "Deep F S Easy Bake Smsa354g(18)", quantity: 18, unitCostPrice: 4.5 },
    { sku: "CAS DF13", name: "Deep F S Onion Pakora 283g(24)", quantity: 24, unitCostPrice: 2.95 },
    { sku: "CAS FC12", name: "Deep Fro CorianderChtny283g(12)", quantity: 12, unitCostPrice: 2.5 },
    { sku: "CAS FC16", name: "Deep Fro GreenChiliChutney(12)", quantity: 12, unitCostPrice: 2.5 },
    { sku: "CAS FC13", name: "Deep Fro Mint Chutney 283g(12)", quantity: 12, unitCostPrice: 2.5 },
    { sku: "CAS DIQ89", name: "Deep IQF Tur.YellowHaldi340g(24)", quantity: 24, unitCostPrice: 2.5 },
    { sku: "CAS DIQ42", name: "Deep IQF ShreddedCoconut340(24)", quantity: 48, unitCostPrice: 3.25 },
    { sku: "CAS DIQ73", name: "Deep IQF Amla 340g(24)", quantity: 24, unitCostPrice: 1.9 },
    { sku: "CAS DIQ13", name: "Deep IQF Chikoo Slices340g(24)", quantity: 24, unitCostPrice: 2.5 },
    { sku: "CAS DIQ98", name: "Deep IQF GreenMango340g(24)", quantity: 48, unitCostPrice: 2.5 },
    { sku: "CAS DIQ93", name: "Deep IQF Jamun 340g(24)", quantity: 24, unitCostPrice: 3.95 },
    { sku: "CAS DIQ88", name: "Deep IQF Green Peas 340g(24)", quantity: 24, unitCostPrice: 1.9 },
    { sku: "CAS DIQ63", name: "Deep IQF Green Peas 907g(12)", quantity: 12, unitCostPrice: 3.5 },
    { sku: "CAS DIQ18", name: "Deep IQF Karela RingCut340g(24)", quantity: 24, unitCostPrice: 1.9 },
    { sku: "CAS DIQ19", name: "Deep IQF Methi Blocks 340g(24)", quantity: 24, unitCostPrice: 2.3 },
    { sku: "CAS DIQ32", name: "Deep IQF Tindora 340g(24)", quantity: 48, unitCostPrice: 1.9 },
    { sku: "CAS DIQ38", name: "Deep IQF Tindora 680g(12)", quantity: 12, unitCostPrice: 3.5 },
    { sku: "CAS DIQ45", name: "Deep IQF Tuvar Lilva 340g(24)", quantity: 48, unitCostPrice: 2.3 },
    { sku: "CAS DIQ26", name: "Deep IQF Tuvar Lilva 680g(12)", quantity: 12, unitCostPrice: 4.3 },
    { sku: "CAS DIQ34", name: "Deep IQF Val Papdi 340g(24)", quantity: 48, unitCostPrice: 1.9 },
    { sku: "CAS UMD", name: "Deep SI Masala Dosa 4pc(12)", quantity: 12, unitCostPrice: 2.95 },
    { sku: "CAS UMV", name: "Deep SI Mendu Vada 8pc(12)", quantity: 12, unitCostPrice: 2.95 },
    { sku: "CAS URM", name: "Deep SI OnionRavaMasalaDos(12)", quantity: 12, unitCostPrice: 2.95 },
    { sku: "CAS P23", name: "Deep Pas Garlic Paste 283g(12)", quantity: 12, unitCostPrice: 3.25 },
    { sku: "TRY P23L", name: "Deep Pas GarlicPaste723g(12)", quantity: 12, unitCostPrice: 7.95 },
    { sku: "TRY P84", name: "Deep Pas GingerGrlicPast283(12)", quantity: 12, unitCostPrice: 2.75 },
    { sku: "CAS BY1", name: "Deep SI By.who.redchilli20(20)", quantity: 20, unitCostPrice: 3.5 },
    { sku: "CAS K121", name: "Deep SI Byadgi ChiliPwd200(20)", quantity: 20, unitCostPrice: 3.95 },
    { sku: "CAS S55", name: "Deep Spi Cumin Seeds 200g(20)", quantity: 20, unitCostPrice: 3.25 },
    { sku: "CAS S15", name: "Deep Spi Cumin Seeds 400g(20)", quantity: 20, unitCostPrice: 6.25 },
    { sku: "CAS S145", name: "Deep Spi Cumin Seeds 800g(10)", quantity: 10, unitCostPrice: 11.75 },
    { sku: "CAS UP15", name: "Deep Upv UpvasRajgaroFlr800(10)", quantity: 10, unitCostPrice: 4.5 },
    { sku: "PK S20", name: "Vandevi Vandevi Hing 100g(5)", quantity: 10, unitCostPrice: 2.1 },
    { sku: "PK S24", name: "Vandevi Vandevi-Hing 49g(10)", quantity: 20, unitCostPrice: 1.25 },
  ]),
};

let keshav = [];
let aaha = [];
let swastikLines = [];
const skipSku = new Set(["PAS 037", "S000916", "S000917", "S000949", "SGB 031", "SGB 033"]);
for (const inv of ex.invoices) {
  if (/keshav/i.test(inv.supplier)) {
    keshav = inv.lines.map((l) => ({
      name: l.name,
      quantity: l.quantity,
      unitCostPrice: l.unitCostPrice,
    }));
  }
  if (/aaha/i.test(inv.supplier)) {
    aaha = inv.lines.map((l) => ({
      sku: l.sku,
      name: l.name,
      quantity: l.quantity,
      unitCostPrice: l.unitCostPrice,
    }));
  }
  if (/swastik/i.test(inv.supplier)) {
    for (const l of inv.lines) {
      if (skipSku.has(l.sku)) continue;
      swastikLines.push({
        sku: l.sku,
        name: l.name,
        quantity: l.quantity,
        unitCostPrice: l.unitCostPrice,
      });
    }
  }
}
const seen = new Set();
swastikLines = swastikLines.filter((l) => {
  const k = `${l.sku}|${l.name}`;
  if (seen.has(k)) return false;
  seen.add(k);
  return true;
});

const invoices = [
  amba,
  c324142,
  c324151,
  c324467,
  { supplier: "Keshav Sweets", invoiceNumber: "005159", date: "2026-08-25", lines: keshav },
  {
    supplier: "Swastik Imports",
    invoiceNumber: "00002289",
    date: "2026-07-23",
    note: "pages 1-3 of 5; X/0 skipped; cardamom handwritten prices",
    lines: swastikLines,
  },
  { supplier: "Aaha Food", invoiceNumber: "INV00000925", date: "2026-08-15", lines: aaha },
];

const lineCount = invoices.reduce((s, i) => s + i.lines.length, 0);
const preview = {
  status: "preview",
  note: "NOT written to DB.",
  lineCount,
  invoices: invoices.map((i) => ({
    supplier: i.supplier,
    invoice: i.invoiceNumber,
    date: i.date,
    note: i.note || null,
    lines: i.lines.length,
  })),
  data: invoices,
};
fs.writeFileSync(`${dir}/preview.json`, JSON.stringify(preview, null, 2));
console.log("lineCount=" + lineCount);
invoices.forEach((i) =>
  console.log(`${i.invoiceNumber} ${i.supplier} lines=${i.lines.length} ${i.note || ""}`)
);
