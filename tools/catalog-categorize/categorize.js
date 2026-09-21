/**
 * Map product names -> "Parent / Subcategory".
 * Bakery / biscuit rules MUST run before dairy (e.g. "butter biscuits" != dairy).
 */
const SEP = " / ";

const RULES = [
  ["Baby Care", "Baby Diapers", [/\bdiaper/i, /\bnappy/i]],
  ["Baby Care", "Baby Food", [/baby\s*food/i, /cerelac/i]],
  ["Pet Care", "Dog Food", [/dog\s*food/i, /\bpedigree\b/i]],
  ["Pet Care", "Cat Food", [/cat\s*food/i, /\bwhiskas\b/i]],
  [
    "Pooja & Religious",
    "Agarbatti",
    [/agarbatti/i, /incense/i, /\bdhoop\b/i, /\bcamphor\b/i],
  ],

  // Bakery BEFORE dairy — butter biscuits / Good Day / cookies must not hit Butter
  [
    "Biscuits & Bakery",
    "Biscuits",
    [
      /\bbiscuit/i,
      /\bcookie/i,
      /\bcookies\b/i,
      /nankhatai/i,
      /\brusk\b/i,
      /khakhra/i,
      /khakhara/i,
      /khari\b/i,
      /good\s*day/i,
      /\bgoodday\b/i,
      /\bgd\s+butter\b/i,
      /britannia\s+gd\b/i,
      /bourbon/i,
      /hide\s*&?\s*seek/i,
      /marie\s*gold/i,
      /\bparle[- ]?g\b/i,
      /\bbikis\b/i,
      /milk\s*bikis/i,
      /fifty\s*fifty/i,
      /glucose\s*biscuit/i,
      /cream\s*biscuit/i,
      /butter\s*(biscuit|cookie|cookies|puff)/i,
      /(biscuit|cookie|cookies|puff).*butter/i,
      /\bcracker/i,
      /\bwaffer/i,
      /\bwaffle/i,
      /\bwafers?\b/i,
    ],
  ],
  ["Biscuits & Bakery", "Cakes", [/\bcake\b(?!.*soap)/i, /muffin/i]],
  ["Biscuits & Bakery", "Bread", [/\bbread\b/i, /\bbun\b/i, /\bpav\b/i]],
  ["Biscuits & Bakery", "Bakery Snacks", [/bakery/i]],

  ["Snacks & Namkeen", "Makhana", [/\bmakhana/i]],
  ["Snacks & Namkeen", "Papad", [/\bpapad\b/i, /\bpappad\b/i]],
  ["Snacks & Namkeen", "Chips", [/\bchips\b/i, /\bkurkure\b/i, /\blays\b/i]],
  [
    "Snacks & Namkeen",
    "Namkeen",
    [
      /\bnamkeen/i,
      /\bsev\b/i,
      /\bbhel\b/i,
      /mixture/i,
      /\bbhujia\b/i,
      /\bmathri\b/i,
      /\bchakli\b/i,
      /murukku/i,
      /muruku/i,
    ],
  ],
  [
    "Snacks & Namkeen",
    "Indian Snacks",
    [
      /\bsnack/i,
      /panipuri/i,
      /samosa(?!\s*frozen)/i,
      /kachori/i,
      /chocolate(?!\s*(milk|drink|powder))/i,
      /\bcandy\b/i,
      /popcorn/i,
      /roasted/i,
      /chikki/i,
    ],
  ],

  ["Sweets & Desserts", "Ladoo", [/\bladoo\b/i, /\bladu\b/i]],
  [
    "Sweets & Desserts",
    "Barfi",
    [/\bbarfi\b/i, /\bburfi\b/i, /\bpeda\b/i, /kaju\s*katli/i],
  ],
  [
    "Sweets & Desserts",
    "Mithai",
    [
      /\bmithai\b/i,
      /gulab\s*jamun/i,
      /rasgulla/i,
      /\bhalwa\b/i,
      /\bsweet\b/i,
      /dessert/i,
    ],
  ],

  [
    "Frozen Foods",
    "Frozen Paratha",
    [/\bparatha\b/i, /\bthepla\b/i, /\broti\b/i],
  ],
  [
    "Frozen Foods",
    "Frozen Snacks",
    [/\bsamosa\b/i, /spring\s*roll/i, /\bfrozen\b/i],
  ],
  ["Frozen Foods", "Ice Cream", [/ice\s*cream/i]],

  [
    "Instant Food & Ready to Eat",
    "Instant Noodles",
    [/\bnoodles?\b/i, /\bmaggi\b/i, /\byippee\b/i],
  ],
  ["Instant Food & Ready to Eat", "Pasta", [/\bpasta\b/i]],
  ["Instant Food & Ready to Eat", "Soup", [/\bsoup\b/i]],
  [
    "Instant Food & Ready to Eat",
    "Ready-to-Eat Meals",
    [/ready\s*to\s*eat/i, /\brte\b/i],
  ],
  [
    "Instant Food & Ready to Eat",
    "Instant Mixes",
    [/instant\s*mix/i, /dosa\s*mix/i, /idli\s*mix/i, /upma/i, /\bpoha\b/i],
  ],

  ["Beverages", "Coconut Water", [/coconut\s*water/i]],
  ["Beverages", "Tea", [/\btea\b/i, /\bchai\b/i]],
  ["Beverages", "Coffee", [/\bcoffee\b/i]],
  [
    "Beverages",
    "Soft Drinks",
    [
      /\bpepsi\b/i,
      /\bcoke\b/i,
      /\bcola\b/i,
      /\bfanta\b/i,
      /\bsprite\b/i,
      /soft\s*drink/i,
      /thumbs?\s*up/i,
    ],
  ],
  ["Beverages", "Juices", [/\bjuice\b/i, /mango\s*pulp/i]],
  [
    "Beverages",
    "Health Drinks",
    [/horlicks/i, /\bboost\b/i, /bourvita/i, /complan/i],
  ],
  ["Grocery & Staples", "Masala & Spices", [/kewra\s*water/i, /keora\s*water/i, /rose\s*water/i, /\bkewra\b/i, /\bkeora\b/i]],
  ["Beverages", "Water", [/\bwater\b(?!.*(coco|rose|kewra|keora))/i]],

  // Dairy AFTER bakery
  ["Dairy & Eggs", "Paneer", [/\bpaneer\b/i]],
  [
    "Dairy & Eggs",
    "Yogurt",
    [/\byoghurt\b/i, /\byogurt\b/i, /\bdahi\b/i, /\bcurd\b/i],
  ],
  [
    "Dairy & Eggs",
    "Milk",
    [
      /\bmilk\b(?!.*(powder|cake|barfi|peda|cookie|biscuit))/i,
      /\blassi\b/i,
      /buttermilk/i,
    ],
  ],
  [
    "Dairy & Eggs",
    "Butter",
    [
      /\b(table|cooking|white|salted|unsalted)\s+butter\b/i,
      /\bamul\s+butter\b(?!.*(cookie|biscuit|cookies))/i,
      /\bbutter\s*\d+\s*(g|gm|gms|kg|ml)\b/i,
      /\bbutter\b(?!.*(cookie|biscuit|cookies|puff|good\s*day|goodday|rusk|bakery|chicken))/i,
    ],
  ],
  ["Dairy & Eggs", "Cheese", [/\bcheese\b/i]],
  [
    "Dairy & Eggs",
    "Cream",
    [/\bcream\b(?!.*(biscuit|cookie|cookies))/i],
  ],
  ["Dairy & Eggs", "Eggs", [/\beggs?\b/i]],

  [
    "Grocery & Staples",
    "Masala & Spices",
    [
      /\bmasala\b/i,
      /butter\s*chicken/i,
      /\bspice/i,
      /chilli/i,
      /chili/i,
      /\bturmeric\b/i,
      /\bhaldi\b/i,
      /coriander/i,
      /\bcumin\b/i,
      /jeera/i,
      /mustard\s*seed/i,
      /chutney/i,
      /pickle/i,
      /sauce/i,
      /ketchup/i,
      /\bkewra\b/i,
      /\bkeora\b/i,
      /rose\s*water/i,
    ],
  ],
  ["Grocery & Staples", "Cooking Oils", [/\boil\b/i]],
  ["Grocery & Staples", "Ghee", [/\bghee\b/i]],
  ["Grocery & Staples", "Jaggery", [/\bjaggery\b/i, /\bgur\b/i]],
  ["Grocery & Staples", "Sugar", [/\bsugar\b/i]],
  ["Grocery & Staples", "Salt", [/\bsalt\b(?!.*shana|.*vatana)/i]],
  [
    "Grocery & Staples",
    "Dry Fruits",
    [/dry\s*fruit/i, /kishmish/i, /\braisin/i, /\bdates\b/i],
  ],
  [
    "Grocery & Staples",
    "Nuts & Seeds",
    [
      /\balmond/i,
      /\bcashew/i,
      /\bkaju\b(?!.*katli|.*cookie)/i,
      /\bpista\b/i,
      /\bwalnut/i,
      /\bpeanut/i,
    ],
  ],
  [
    "Grocery & Staples",
    "Atta & Flour",
    [
      /\batta\b/i,
      /\bflour\b/i,
      /\bbesan\b/i,
      /\bragi\b/i,
      /\bbajra\b/i,
      /\bsooji\b/i,
      /\brava\b/i,
      /maida/i,
    ],
  ],
  ["Grocery & Staples", "Rice", [/\brice\b/i, /\bbasmati\b/i, /\bsella\b/i]],
  [
    "Grocery & Staples",
    "Dal & Pulses",
    [
      /\bdal\b/i,
      /\bdhal\b/i,
      /\btoor\b/i,
      /\bmoong\b/i,
      /\bmasoor\b/i,
      /chana\s*dal/i,
      /\bpulses\b/i,
      /\blentil/i,
    ],
  ],
  [
    "Grocery & Staples",
    "Beans",
    [/\bbean\b/i, /\brajma\b/i, /chickpea/i, /\bchana\b(?!.*dal)/i],
  ],
  ["Grocery & Staples", "Millets", [/millet/i]],
  [
    "Grocery & Staples",
    "Grains",
    [/\bpoha\b/i, /murmura/i, /\boats\b/i, /\bwheat\b/i],
  ],

  [
    "Home & Kitchen",
    "Paper Products",
    [/plate|bowl|cup|tray|container|foil|cling/i],
  ],
  ["Household Cleaning", "Dishwash", [/dish\s*wash/i, /\bvim\b/i]],
  [
    "Household Cleaning",
    "Laundry Detergent",
    [/detergent/i, /washing\s*powder/i],
  ],
  ["Personal Care", "Hair Oil", [/hair\s*oil/i]],
  ["Personal Care", "Soap", [/\bsoap\b/i, /body\s*wash/i]],
  ["Personal Care", "Oral Care", [/toothpaste/i, /toothbrush/i]],
  ["Personal Care", "Shampoo", [/\bshampoo\b/i]],
  [
    "Health & Wellness",
    "Ayurvedic Products",
    [/ayurved/i, /chyawanprash/i],
  ],
  ["Household Essentials", "Batteries", [/\bbatter(y|ies)\b/i]],
  ["Household Essentials", "Tissues", [/tissue/i, /toilet\s*paper/i]],
];

const LEGACY = {
  "britannia biscuits": ["Biscuits & Bakery", "Biscuits"],
  "pak biscuits": ["Biscuits & Bakery", "Biscuits"],
  "parle biscuits": ["Biscuits & Bakery", "Biscuits"],
  "cherab biscuits": ["Biscuits & Bakery", "Cookies"],
  "deep khari and khakra": ["Biscuits & Bakery", "Cookies"],
  "general rusk/biscuits": ["Biscuits & Bakery", "Rusk"],
  "tea/coffee": ["Beverages", "Tea"],
  "cooking oil": ["Grocery & Staples", "Cooking Oils"],
  yoghurt: ["Dairy & Eggs", "Yogurt"],
  paneer: ["Dairy & Eggs", "Paneer"],
  ghee: ["Grocery & Staples", "Ghee"],
  noodles: ["Instant Food & Ready to Eat", "Instant Noodles"],
  "frozen snacks": ["Frozen Foods", "Frozen Snacks"],
  "frozen vegetables": ["Frozen Foods", "Frozen Vegetables"],
  "deep frozen snacks": ["Frozen Foods", "Frozen Snacks"],
  "deep frozen paratha": ["Frozen Foods", "Frozen Paratha"],
  "other snacks": ["Snacks & Namkeen", "Indian Snacks"],
  "deep snacks": ["Snacks & Namkeen", "Indian Snacks"],
  papad: ["Snacks & Namkeen", "Papad"],
  "nuts & dry fruits": ["Grocery & Staples", "Dry Fruits"],
  "bulk flour": ["Grocery & Staples", "Atta & Flour"],
  "deep flour": ["Grocery & Staples", "Atta & Flour"],
  "other flours": ["Grocery & Staples", "Atta & Flour"],
  "non basmati rice": ["Grocery & Staples", "Rice"],
  "other oil": ["Grocery & Staples", "Cooking Oils"],
  "bulk oil": ["Grocery & Staples", "Cooking Oils"],
  "bulk ghee": ["Grocery & Staples", "Ghee"],
  "shan masala": ["Grocery & Staples", "Masala & Spices"],
  "mdh masala": ["Grocery & Staples", "Masala & Spices"],
  "everest masalas": ["Grocery & Staples", "Masala & Spices"],
  "other spices": ["Grocery & Staples", "Masala & Spices"],
  "other masala": ["Grocery & Staples", "Masala & Spices"],
  "other mixes": ["Instant Food & Ready to Eat", "Instant Mixes"],
  "other ready to eats": ["Instant Food & Ready to Eat", "Ready-to-Eat Meals"],
  "haldiram's delhi": ["Snacks & Namkeen", "Namkeen"],
  "imported sweets": ["Sweets & Desserts", "Indian Sweets"],
  "drinks non fizzy": ["Beverages", "Juices"],
  "fizzy drinks": ["Beverages", "Soft Drinks"],
};

function format(parent, sub) {
  if (parent === "General" || sub === "General") return "General";
  return parent + SEP + sub;
}

function fromLegacy(category) {
  if (!category) return null;
  const key = String(category).trim().toLowerCase();
  if (key === "general") return null;
  if (String(category).includes(SEP)) return String(category);
  const hit = LEGACY[key];
  if (hit) return format(hit[0], hit[1]);
  return null;
}

function fromName(name) {
  const text = String(name || "");
  for (const [parent, sub, patterns] of RULES) {
    for (const re of patterns) {
      if (re.test(text)) return format(parent, sub);
    }
  }
  return "General";
}

function categorize(product) {
  const byName = fromName(product.name);
  if (byName !== "General") return byName;
  const legacy = fromLegacy(product.category);
  if (legacy) return legacy;
  return "General";
}

module.exports = { categorize, format, SEP, RULES };
