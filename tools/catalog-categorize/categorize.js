/**
 * Map product names + legacy categories -> "Parent / Subcategory"
 * Matches CatalogCategoryTaxonomy in the API.
 */
const SEP = " / ";

const RULES = [
  ["Home & Kitchen", "Paper Products", [/plate\b/i, /\bbowl\b/i, /cup\b/i, /tray\b/i, /container/i, /lunch\s*box/i, /foil/i, /cling/i]],
  ["Home & Kitchen", "Kitchen Accessories", [/spoon/i, /fork/i, /knife/i, /straw/i, /napkin/i]],
  ["Frozen Foods", "Frozen Paratha", [/\bparatha\b/i, /\bthepla\b/i, /\brotla\b/i, /\bmuthia\b/i]],
  ["Frozen Foods", "Frozen Snacks", [/\bnaan\b/i, /\broti\b/i, /\bpuri\b(?!.*bhel|.*pan)/i, /tandoori/i, /\bsamosa\b/i, /spring.?roll/i, /\bfrozen\b/i]],
  ["Frozen Foods", "Ice Cream", [/ice\s*cream/i]],
  ["Frozen Foods", "Frozen Vegetables", [/frozen\s*veg/i]],
  ["Sweets & Desserts", "Ladoo", [/\bladoo\b/i, /\bladu\b/i, /motichoor/i]],
  ["Sweets & Desserts", "Barfi", [/\bbarfi\b/i, /\bburfi\b/i, /kalakand/i, /\bpeda\b/i, /kaju\s*katli/i, /milk\s*cake/i]],
  ["Sweets & Desserts", "Mithai", [/\bmithai\b/i, /gulab\s*jamun/i, /rasgulla/i, /cham\s*cham/i, /\bhalwa\b/i, /malai\s*roll/i, /mysore\s*pak/i]],
  ["Sweets & Desserts", "Indian Sweets", [/\bsweet\b/i, /dessert/i]],
  ["Dairy & Eggs", "Paneer", [/\bpaneer\b/i]],
  ["Dairy & Eggs", "Yogurt", [/\byoghurt\b/i, /\byogurt\b/i, /\bdahi\b/i, /\bcurd\b/i]],
  ["Dairy & Eggs", "Milk", [/\bmilk\b(?!.*(powder|cake|barfi|peda|cookie))/i, /\blassi\b/i, /buttermilk/i]],
  ["Dairy & Eggs", "Butter", [/\bbutter\b(?!.*cookie|.*biscuit)/i]],
  ["Dairy & Eggs", "Cheese", [/\bcheese\b/i]],
  ["Dairy & Eggs", "Cream", [/\bcream\b(?!.*biscuit|.*cookie)/i]],
  ["Beverages", "Coconut Water", [/coconut\s*water/i]],
  ["Beverages", "Tea", [/\btea\b/i, /red\s*label/i, /taj\s*mahal/i, /\bchai\b/i]],
  ["Beverages", "Coffee", [/\bcoffee\b/i]],
  ["Beverages", "Soft Drinks", [/thumps?\s*up/i, /\blimca\b/i, /\bpepsi\b/i, /\bcoke\b/i, /\bcola\b/i, /\bfanta\b/i, /\bsprite\b/i, /soft\s*drink/i]],
  ["Beverages", "Juices", [/\bjuice\b/i, /mango\s*pulp/i, /nimbu\s*pani/i]],
  ["Beverages", "Health Drinks", [/\beno\b/i, /fruit\s*salt/i, /horlicks/i, /\bboost\b/i, /bournvita/i]],
  ["Beauty & Cosmetics", "Hair Care", [/hair\s*colou?r/i, /\bbigen\b/i, /\bhenna\b/i, /mehndi/i]],
  ["Personal Care", "Hair Oil", [/hair\s*oil/i]],
  ["Personal Care", "Soap", [/\bsoap\b/i, /body\s*wash/i]],
  ["Personal Care", "Oral Care", [/toothpaste/i, /toothbrush/i, /mouthwash/i]],
  ["Personal Care", "Shampoo", [/\bshampoo\b/i]],
  ["Household Cleaning", "Dishwash", [/dish\s*wash/i, /\bvim\b/i]],
  ["Household Cleaning", "Laundry Detergent", [/detergent/i, /washing\s*powder/i]],
  ["Pooja & Religious", "Agarbatti", [/agarbatti/i, /incense/i, /\bdhoop\b/i, /\bcamphor\b/i, /\bdiya\b/i]],
  ["Instant Food & Ready to Eat", "Instant Noodles", [/\bmaggi\b.*noodle/i, /\bnoodles?\b/i, /\byippee\b/i]],
  ["Instant Food & Ready to Eat", "Ready-to-Eat Meals", [/ready\s*to\s*eat/i, /\brte\b/i, /heat\s*&?\s*eat/i]],
  ["Instant Food & Ready to Eat", "Soup", [/\bsoup\b/i]],
  ["Instant Food & Ready to Eat", "Instant Mixes", [/instant\s*mix/i, /dosa\s*mix/i, /idli\s*mix/i]],
  ["Instant Food & Ready to Eat", "Pasta", [/\bpasta\b/i]],
  ["Biscuits & Bakery", "Cookies", [/cookie/i, /biscuit/i, /nankhatai/i, /\brusk\b/i, /khakhra/i, /khakhara/i, /cake\s*rusk/i]],
  ["Biscuits & Bakery", "Cakes", [/\bcake\b/i, /muffin/i]],
  ["Biscuits & Bakery", "Bread", [/\bbread\b/i, /\bbun\b/i, /\bpav\b/i]],
  ["Snacks & Namkeen", "Makhana", [/\bmakhana\b/i, /fox\s*nut/i]],
  ["Snacks & Namkeen", "Papad", [/\bpapad\b/i, /\bpappad\b/i]],
  ["Snacks & Namkeen", "Chips", [/\bchips?\b/i, /\bkurkure\b/i, /\blays\b/i]],
  ["Snacks & Namkeen", "Namkeen", [/\bnamkeen\b/i, /\bsev\b/i, /\bbhel\b/i, /gup\s*shup/i, /mixture/i, /\bbhujia\b/i, /cha?t\s*papdi/i, /shakkar\s*para/i, /\bmathi\b/i, /\bchikki\b/i]],
  ["Snacks & Namkeen", "Indian Snacks", [/\bsnack/i, /panipuri/i, /pani\s*puri/i, /murukku/i, /chakli/i, /chocolate/i, /five\s*star/i, /\bperk\b/i, /\bcandy\b/i]],
  ["Snacks & Namkeen", "Roasted Snacks", [/\brstd\b/i, /roasted/i, /vatana/i]],
  ["Grocery & Staples", "Masala & Spices", [/\bmasala\b/i, /\bspice/i, /chilli/i, /chili/i, /\bturmeric\b/i, /\bhaldi\b/i, /coriander/i, /\bcumin\b/i, /\bjeera\b/i, /mustard\s*seed/i, /\bajwain\b/i, /\bfennel\b/i, /\bsaunf\b/i, /cinnamon/i, /cardamom/i, /\belaichi\b/i, /\bpepper\b/i, /\bgaram\b/i, /poppy\s*seed/i, /chutney/i, /\bpickle\b/i, /\bpkl\b/i, /sandwich\s*spread/i, /ketchup/i, /\bsauce\b/i, /concentrate/i]],
  ["Grocery & Staples", "Cooking Oils", [/\boil\b/i]],
  ["Grocery & Staples", "Ghee", [/\bghee\b/i]],
  ["Grocery & Staples", "Jaggery", [/\bjaggery\b/i, /\bgur\b/i, /\bgud\b/i]],
  ["Grocery & Staples", "Sugar", [/\bsugar\b/i]],
  ["Grocery & Staples", "Salt", [/\bsalt\b(?!.*chana|.*vatana|.*kabuli)/i]],
  ["Grocery & Staples", "Dry Fruits", [/dry\s*fruit/i, /kishmish/i, /\braisin/i, /\bdates?\b/i, /\banjeer\b/i]],
  ["Grocery & Staples", "Nuts & Seeds", [/\balmond/i, /\bcashew/i, /\bkaju\b(?!.*katli|.*pista\s*roll|.*cookie)/i, /\bpista\b(?!.*roll)/i, /\bwalnut/i, /\bpeanut/i]],
  ["Grocery & Staples", "Atta & Flour", [/\batta\b/i, /\bflour\b/i, /\bbesan\b/i, /\bragi\b/i, /\bbajra\b/i, /\bbajri\b/i, /\bjawar\b/i, /\bjowar\b/i, /\bmakki\b/i, /\bsooji\b/i, /\brava\b/i, /multigrain/i, /chakki/i, /bhakri/i, /chapati\s*fl/i]],
  ["Grocery & Staples", "Rice", [/\brice\b/i, /\bbasmati\b/i, /\bsella\b/i, /masuri/i, /masoori/i]],
  ["Grocery & Staples", "Dal & Pulses", [/\bdal\b/i, /\bdhal\b/i, /\btoor\b/i, /\btuar\b/i, /\bmoong\b/i, /\bmasoor\b/i, /chana\s*dal/i, /channa\s*dal/i, /\burad\b/i, /\bpulses?\b/i, /\blentil/i]],
  ["Grocery & Staples", "Beans", [/\bbean\b/i, /\brajma\b/i, /chickpea/i, /\bkabuli\b/i, /\bchanna\b(?!.*dal)/i, /\bchana\b(?!.*dal)/i]],
  ["Grocery & Staples", "Millets", [/millet/i]],
  ["Grocery & Staples", "Grains", [/\bpoha\b/i, /murmura/i, /\bdalia\b/i, /\boats?\b/i, /quinoa/i, /\bwheat\b/i]],
  ["Health & Wellness", "Ayurvedic Products", [/ayurved/i, /chyawanprash/i]],
];

const LEGACY = {
  "pattu lentils": ["Grocery & Staples", "Dal & Pulses"],
  "deep lentils": ["Grocery & Staples", "Dal & Pulses"],
  "shan masala": ["Grocery & Staples", "Masala & Spices"],
  "mdh masalas": ["Grocery & Staples", "Masala & Spices"],
  "everest masalas": ["Grocery & Staples", "Masala & Spices"],
  "other spices": ["Grocery & Staples", "Masala & Spices"],
  "pattu spices": ["Grocery & Staples", "Masala & Spices"],
  "deep powdered spices": ["Grocery & Staples", "Masala & Spices"],
  "pattu powdered spices": ["Grocery & Staples", "Masala & Spices"],
  "mothers pickles": ["Grocery & Staples", "Masala & Spices"],
  "deep pickles": ["Grocery & Staples", "Masala & Spices"],
  "pattu chutneys/sauces": ["Grocery & Staples", "Masala & Spices"],
  "frozen vegetables": ["Frozen Foods", "Frozen Vegetables"],
  "deep frozen snacks": ["Frozen Foods", "Frozen Snacks"],
  "deep frozen paratha": ["Frozen Foods", "Frozen Paratha"],
  "frozen parathas": ["Frozen Foods", "Frozen Paratha"],
  "ghee": ["Grocery & Staples", "Ghee"],
  "deep flour": ["Grocery & Staples", "Atta & Flour"],
  "bulk flour": ["Grocery & Staples", "Atta & Flour"],
  "britannia biscuits": ["Biscuits & Bakery", "Biscuits"],
  "pak biscuits": ["Biscuits & Bakery", "Biscuits"],
  "cherab biscuits": ["Biscuits & Bakery", "Cookies"],
  "deep khari and khakra": ["Biscuits & Bakery", "Cookies"],
  "tea/coffee": ["Beverages", "Tea"],
  "deep snacks": ["Snacks & Namkeen", "Indian Snacks"],
  "mirch masala snacks": ["Snacks & Namkeen", "Namkeen"],
  "papad": ["Snacks & Namkeen", "Papad"],
  "poha/murmura": ["Grocery & Staples", "Grains"],
  "groceries general": ["Grocery & Staples", "Grains"],
  "cooking oil": ["Grocery & Staples", "Cooking Oils"],
  "yoghurt": ["Dairy & Eggs", "Yogurt"],
  "cosmetics": ["Beauty & Cosmetics", "Skincare"],
  "other mixes": ["Instant Food & Ready to Eat", "Instant Mixes"],
  "other snacks": ["Snacks & Namkeen", "Indian Snacks"],
  "oms snacks": ["Snacks & Namkeen", "Indian Snacks"],
  "haldirams delhi": ["Snacks & Namkeen", "Namkeen"],
  "chikki": ["Snacks & Namkeen", "Indian Snacks"],
  "desert mix": ["Sweets & Desserts", "Indian Sweets"],
  "imported sweets": ["Sweets & Desserts", "Indian Sweets"],
  "frozen sweets": ["Frozen Foods", "Frozen Desserts"],
  "frozen fruits": ["Frozen Foods", "Frozen Fruits"],
  "frozen snacks": ["Frozen Foods", "Frozen Snacks"],
  "udupi frozen entrees": ["Frozen Foods", "Frozen Snacks"],
  "gits mixes": ["Instant Food & Ready to Eat", "Instant Mixes"],
  "other mixes": ["Instant Food & Ready to Eat", "Instant Mixes"],
  "other ready to eats": ["Instant Food & Ready to Eat", "Ready-to-Eat Meals"],
  "haldirams ready to eats": ["Instant Food & Ready to Eat", "Ready-to-Eat Meals"],
  "noodles": ["Instant Food & Ready to Eat", "Instant Noodles"],
  "other flours": ["Grocery & Staples", "Atta & Flour"],
  "grewal flours": ["Grocery & Staples", "Atta & Flour"],
  "pastes": ["Grocery & Staples", "Masala & Spices"],
  "other powdered spices": ["Grocery & Staples", "Masala & Spices"],
  "other masalas": ["Grocery & Staples", "Masala & Spices"],
  "other sauces": ["Grocery & Staples", "Masala & Spices"],
  "sohna pickles": ["Grocery & Staples", "Masala & Spices"],
  "shan / ahmed pickles": ["Grocery & Staples", "Masala & Spices"],
  "mirch masala chutneys": ["Grocery & Staples", "Masala & Spices"],
  "parle biscuits": ["Biscuits & Bakery", "Biscuits"],
  "general rusk/biscuits": ["Biscuits & Bakery", "Rusk"],
  "non basmati rice": ["Grocery & Staples", "Rice"],
  "other oils": ["Grocery & Staples", "Cooking Oils"],
  "bulk oil": ["Grocery & Staples", "Cooking Oils"],
  "bulk ghee": ["Grocery & Staples", "Ghee"],
  "nuts &amp; dry fruits": ["Grocery & Staples", "Dry Fruits"],
  "nuts & dry fruits": ["Grocery & Staples", "Dry Fruits"],
  "paneer": ["Dairy & Eggs", "Paneer"],
  "healthcare": ["Health & Wellness", "Wellness Products"],
  "mukhwas/ mouth freshner": ["Snacks & Namkeen", "Indian Snacks"],
  "drinks non fizzy": ["Beverages", "Juices"],
  "fizzy drinks": ["Beverages", "Soft Drinks"],
  "utensils": ["Home & Kitchen", "Kitchen Accessories"],
  "kozhikodens": ["Snacks & Namkeen", "Indian Snacks"],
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

module.exports = { categorize, format, SEP };
