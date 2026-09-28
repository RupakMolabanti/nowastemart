/**
 * Map product names -> "Parent" or "Parent / Subcategory".
 *
 * Rule order matters. Food-form cues (biscuit/cookie/namkeen/peanut snack)
 * MUST beat ingredient words (butter, masala, milk, paneer, egg).
 */
const SEP = " / ";

function cat(parent, sub) {
  if (!sub) return parent;
  return parent + SEP + sub;
}

/** [parent, sub|null, RegExp[]] — first match wins */
const RULES = [
  // ----- Biscuits & Cookies (before dairy / spices) -----
  [
    "Biscuits & Cookies",
    null,
    [
      /\bbiscuit/i,
      /\bcookies?\b/i,
      /\brusk\b/i,
      /\bkhari\b/i,
      /\bkhakra\b/i,
      /\bkhakhra\b/i,
      /\bnankhatai\b/i,
      /\bcracker/i,
      /\bwafers?\b/i,
      /\bwaffer/i,
      /\bwaffle/i,
      /good\s*day/i,
      /\bgoodday\b/i,
      /\bgd\s+butter\b/i,
      /britannia\s+gd\b/i,
      /\bbourbon\b/i,
      /\bboubon\b/i,
      /hide\s*&?\s*seek/i,
      /hide\s+and\s+seek/i,
      /marie\s*gold/i,
      /\bparle[- ]?g\b/i,
      /\bbikis\b/i,
      /milk\s*bikis/i,
      /fifty\s*fifty/i,
      /50[- ]?50/i,
      /time\s*pass/i,
      /krackjack/i,
      /\bmonaco\b/i,
      /\boreo\b/i,
      /\btiger\b.*\b(biscuit|value)/i,
      /jim\s*jam/i,
      /maska\s*chaska/i,
      /little\s*hearts/i,
      /bakeri\s+(classic|biscuit|cookie|cookies|rusk|khari)/i,
      /butter\s*(biscuit|cookie|cookies|puff)/i,
      /(biscuit|cookie|cookies|puff).*butter/i,
    ],
  ],

  // ----- Snacks: masala peanuts / namkeen BEFORE spices -----
  [
    "Snacks & Namkeen",
    "Noodles",
    [/\bnoodles?\b/i, /\bmaggi\b/i, /\byippee\b/i, /\bhakka\b/i, /ching'?s/i],
  ],
  [
    "Snacks & Namkeen",
    "Chips",
    [/\bchips\b/i, /\bkurkure\b/i, /\blays\b/i],
  ],
  [
    "Snacks & Namkeen",
    "Namkeen",
    [
      /\bnamkeen/i,
      /\bsev\b/i,
      /\bbhel\b/i,
      /\bmixture\b/i,
      /\bbhujia\b/i,
      /\bmathri\b/i,
      /\bchakli\b/i,
      /shankarpali/i,
      /shankarpale/i,
      /\bwadi\b/i,
      /\bhajmola\b/i,
      /roast(ed)?\s*salted/i,
      /murukku/i,
      /muruku/i,
      /\bboondi\b/i,
      /\bkodubale\b/i,
      /\bkodbole\b/i,
      /\bganthia\b/i,
      /\bfarsan\b/i,
      /\bchivda\b/i,
      /\bchiwda\b/i,
      /\bnippattu\b/i,
      /\bfulwadi\b/i,
      /\bmathia\b/i,
      /\bfafda\b/i,
      /\bmenduvada\b/i,
      /\bmaddur\s*vade\b/i,
      /\bpakora\b/i,
      /\bgathia\b/i,
      /\bbhakarwadi\b/i,
      /bhakrwd/i,
      /delhi\s*ki\s*chat/i,
      /kashmiri\s*mix/i,
      /malwa\s*mix/i,
      /mastana\s*mix/i,
      /mumbai\s*mix/i,
      /\ball\s*in\s*(1|one)\b/i,
    ],
  ],
  [
    "Snacks & Namkeen",
    "Snacks",
    [
      /\bmakhana/i,
      /\bpapad\b/i,
      /\bpappad\b/i,
      /\bpapd/i,
      /\bsnack/i,
      /panipuri/i,
      /pani\s*puri/i,
      /\bbhelpuri\b/i,
      /kachori/i,
      /samosa(?!\s*(frozen|mix))/i,
      /\bpopcorn\b/i,
      /\bchikki\b/i,
      /\broasted\b/i,
      /\bmurmura\b/i,
      /\bnuchinna\b/i,
      /congress\s*kadle/i,
      /\bkadle\b/i,
      /sandige/i,
      /onion\s*rings/i,
      /masala\s*(groundnut|groundnuts|peanut|peanuts|nuts?)\b/i,
      /(groundnut|groundnuts|peanut|peanuts).{0,20}masala/i,
      /\bmasala\s+nuts?\b/i,
      /spicy\s*(peanut|groundnut)/i,
      /salted\s*(peanut|groundnut)/i,
      /\btrail\s*mix\b/i,
      /\bcandy\b/i,
      /chocolate(?!\s*(milk|drink|powder|sauce))/i,
    ],
  ],

  // ----- Sweets & Bakery -----
  [
    "Sweets & Bakery",
    "Indian Sweets",
    [
      /\bladoo\b/i,
      /\bladu\b/i,
      /\bbarfi\b/i,
      /\bburfi\b/i,
      /\bpeda\b/i,
      /kaju\s*katli/i,
      /\bmithai\b/i,
      /gulab\s*jamun/i,
      /rasgulla/i,
      /\bhalwa\b/i,
      /\bjalebi\b/i,
      /\bsweet\b/i,
      /\bgulkand\b/i,
      /\bmuraba\b/i,
      /\bmurraba\b/i,
      /gurpara/i,
    ],
  ],
  [
    "Sweets & Bakery",
    "Cakes & Desserts",
    [/\bcake\b(?!.*soap)/i, /muffin/i, /dessert/i, /pastry/i, /\bjelly\b/i, /\bjam\b/i],
  ],
  [
    "Sweets & Bakery",
    "Bakery",
    [/\bbread\b/i, /\bbun\b/i, /\bpav\b(?!.*bhaji)/i, /\bbakery\b/i],
  ],

  // ----- Frozen -----
  [
    "Frozen Foods",
    null,
    [
      /\bfrozen\b/i,
      /\bfro\b/i,
      /ice\s*cream/i,
      /\bparatha\b/i,
      /\bthepla\b/i,
      /\bthelpa\b/i,
      /\bspring\s*roll/i,
      /\bnugget/i,
      /\bnaan\b/i,
      /\bnan\b/i,
      /\broti\b/i,
      /\bphulka\b/i,
      /\bkulcha\b/i,
      /\bbhatura\b/i,
      /puran\s*poli/i,
      /\bchapati\b/i,
      /\baloo\s*puri\b/i,
      /\bpatra\b/i,
      /malai\s*kofta/i,
      /veg\s*cutlet/i,
      /undhiu/i,
      /sarson\s*ka\s*saag/i,
      /\bsarson\b/i,
      // Deep / HF frozen veg & snacks (often omit the word "frozen")
      /\b(deep|hf|hr|vadilal|haldiram)\b.{0,50}\b(bhindi|okra|green\s*chilli|green\s*chili|baby\s*onion|peas|corn|mix\s*veg|methi|palak|spinach|fruit|berry|berries|amla|arvi|guvar|kantola|karela|kareli|ratalu|suran|tindora|tinda|tuvar|lilva|chikoo|mango|drumsticks?|coconut|kofta|cutlets?|shahi\s*paneer|paneer)\b/i,
      /\bdeep\b.{0,40}\b(samosa|spring|patty|tikki|cutlet|kebab|kabab|naan|roti)\b/i,
    ],
  ],

  // ----- Ready to Eat -----
  [
    "Ready to Eat",
    null,
    [
      /ready\s*to\s*eat/i,
      /\brte\b/i,
      /instant\s*mix/i,
      /dosa\s*mix/i,
      /dose\s*mix/i,
      /idli\s*mix/i,
      /upma\s*mix/i,
      /\bupma\b/i,
      /\bpoha\b(?!.*namkeen)/i,
      /dhokla\s*mix/i,
      /vadai?\s*mix/i,
      /ambode\s*mix/i,
      /nuchinna\s*unde\s*mix/i,
      /gulab\s*jamun\s*mix/i,
      /rasam\s*(mix|powder|pwd|pwdr)/i,
      /sambar\s*(mix|powder|pwd|pwdr)/i,
      /sambhar\s*(mix|powder|pwd|pwdr)/i,
      /bisibelebath/i,
      /vangi\s*bhath/i,
      /gojjina/i,
      /menthya\s*hittu/i,
      /shavige\s*payasam/i,
      /biryani\s*mix/i,
      /pulav\s*mix/i,
      /pulao\s*mix/i,
      /pasta\b/i,
      /\bsoup\b/i,
      /\bgits\b/i,
      /\bsoya\s*chunks?\b/i,
      /\bsabudana\b/i,
    ],
  ],

  // ----- Beverages (tea masala before Spices) -----
  [
    "Beverages",
    "Tea & Coffee",
    [
      /\btea\s*masala\b/i,
      /masala\s*tea\b/i,
      /\btea\b/i,
      /\bchai\b/i,
      /\bcoffee\b/i,
      /filter\s*coffee/i,
      /decoction/i,
      /city\s*roast/i,
      /wagh\s*bakri/i,
      /navchetan/i,
      /horlicks/i,
      /\bboost\b/i,
      /bournvita/i,
      /complan/i,
    ],
  ],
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
      /soda\b/i,
      /fizzy/i,
    ],
  ],
  [
    "Beverages",
    "Juices",
    [/\bjuice\b/i, /mango\s*pulp/i, /coconut\s*water/i, /\bbev\b/i, /squash\b/i, /nectar/i],
  ],

  // ----- Personal Care -----
  [
    "Personal Care",
    "Baby Care",
    [/baby\s*(oil|soap|lotion|powder|shampoo|wipes?|food|cream)/i, /\bdiaper/i, /\bnappy/i, /cerelac/i],
  ],
  [
    "Personal Care",
    "Hair Care",
    [/hair\s*oil/i, /\bshampoo\b/i, /conditioner/i, /hair\s*cream/i, /eucalyptus\s*oil/i],
  ],
  [
    "Personal Care",
    "Oral Care",
    [/toothpaste/i, /toothbrush/i, /mouthwash/i, /\bmeswak\b/i],
  ],
  [
    "Personal Care",
    "Bath & Body",
    [/\bsoap\b/i, /body\s*wash/i, /hand\s*wash/i, /deodorant/i, /talc/i],
  ],
  [
    "Personal Care",
    "Skin Care",
    [/face\s*wash/i, /moisturizer/i, /sunscreen/i, /lotion/i, /face\s*cream/i],
  ],

  // ----- Household -----
  [
    "Household",
    "Laundry",
    [/detergent/i, /washing\s*powder/i, /fabric\s*softener/i, /\bsurf\b/i, /\bariel\b/i],
  ],
  [
    "Household",
    "Cleaning",
    [/dish\s*wash/i, /\bvim\b/i, /floor\s*clean/i, /toilet\s*clean/i, /phenyl/i, /disinfectant/i, /harpic/i, /lizol/i],
  ],
  [
    "Household",
    "Kitchen & Household",
    [/foil|cling|tissue|garbage\s*bag|batter(y|ies)|matchbox|candle|bulb/i, /paper\s*(plate|cup|bowl)/i],
  ],

  // ----- Pooja -----
  [
    "Pooja Items",
    null,
    [/agarbatti/i, /incense/i, /\bdhoop\b/i, /\bcamphor\b/i, /\bdiya\b/i, /pooja/i, /puja/i, /kumkum/i, /vibhuti/i],
  ],

  // ----- Spice brands before dairy (Everest Shahi Paneer is a masala, not dairy) -----
  [
    "Spices & Masala",
    null,
    [
      /\beverest\b(?!.*\btea\b)/i,
      /\bmdh\b/i,
      /\bshan\b(?!.*soap)/i,
    ],
  ],

  // ----- Dairy & Eggs -----
  [
    "Dairy & Eggs",
    "Eggs",
    [/\beggs?\b(?!.*curry)/i],
  ],
  [
    "Dairy & Eggs",
    "Dairy",
    [
      /\bpaneer\b(?!.*(masala|everest|mdh|shan|shahi))/i,
      /\byoghurt\b/i,
      /\byogurt\b/i,
      /\bdahi\b/i,
      /\bcurd\b/i,
      /\blassi\b/i,
      /buttermilk/i,
      /\bcheese\b/i,
      /\bcream\b(?!.*(biscuit|cookie|cookies|bourbon))/i,
      /\bmilk\b(?!.*(biscuit|cookie|cookies|powder|cake|barfi|peda|bikis|rusk))/i,
      /\b(table|cooking|white|salted|unsalted)\s+butter\b/i,
      /\bamul\s+butter\b(?!.*(cookie|biscuit|cookies))/i,
      /\bbutter\s*\d+\s*(g|gm|gms|kg|ml)\b/i,
      /\bbutter\b(?!.*(cookie|biscuit|cookies|puff|good\s*day|goodday|\bgd\b|rusk|bakery|chicken|masala))/i,
    ],
  ],

  // Fresh produce is rare in this catalog; keep rules very strict and late (after pantry).
  // (Intentionally no early fruit/veg keyword matching.)

  // ----- Staples: flour before rice (rice flour) -----
  [
    "Atta & Flour",
    null,
    [
      /\batta\b/i,
      /\baata\b/i,
      /\bflour\b/i,
      /\bbesan\b/i,
      /\bragi\b/i,
      /\bbajra\b/i,
      /\bbajri\b/i,
      /\bjuwar\b/i,
      /\bjowar\b/i,
      /\bsooji\b/i,
      /\brava\b/i,
      /\bmaida\b/i,
      /\bmultigrain\b/i,
      /chapati\s*flour/i,
      /bhakri\s*flour/i,
      /ladu\s*flour/i,
      /rice\s*fl(our)?\b/i,
      /\bfl\b\s*\d/i,
      /dhokla\s*fl/i,
      /handva\s*fl/i,
      /semolina/i,
      /semolia/i,
      /crackwheat|crackwhear|kansar|fada|singoda|moraiyo|sago/i,
      /bulgor|bulgur/i,
      /barley/i,
      /\bmillet\b/i,
      /barnyard|browntop|foxtail|kodo|proso/i,
      /juvar\s*dhani/i,
    ],
  ],
  [
    "Rice",
    null,
    [
      /\brice\b(?!.*(flour|fl\b|dose|upma|kodubale|paper|vinegar))/i,
      /\bbasmati\b/i,
      /\bsella\b/i,
      /\bsona\s*masoori\b/i,
      /\bdaawat\b/i,
      /\bbiriyani\b/i,
      /\bbiryani\b(?!.*mix|.*masala)/i,
    ],
  ],
  [
    "Lentils & Pulses",
    null,
    [
      /\bdal\b/i,
      /\bdhal\b/i,
      /\btoor\b/i,
      /\bmoong\b(?!.*masala\s*khakra)/i,
      /\bmung\b/i,
      /\bmasoor\b/i,
      /\budad\b/i,
      /\burad\b/i,
      /\burid\b/i,
      /\bpulses?\b/i,
      /\blentil/i,
      /\brajma\b/i,
      /chickpea|chick\./i,
      /\bchana\b/i,
      /\bbeans?\b/i,
      /fried\s*gram/i,
      /\bkala\s*channa?\b/i,
      /kidney\s*bean/i,
      /lima\s*bean/i,
      /adzuki/i,
      /split\s*peas/i,
      /soya\s*bean/i,
      /blue\s*peas/i,
      /\bvatana\b/i,
      /\bcowpeas?\b/i,
      /\bkwati\b/i,
      /\bmuthaylu\b/i,
      /\bmuthyalu\b/i,
    ],
  ],

  // ----- Spices (late) -----
  [
    "Spices & Masala",
    null,
    [
      /\bmasala\b/i,
      /\bspice/i,
      /\bchilli\b(?!.*sauce|.*pickle|.*pkl|.*pic)/i,
      /\bchili\b(?!.*sauce|.*pickle|.*pkl|.*pic)/i,
      /\bchil\b/i,
      /\bturmeric\b/i,
      /\bhaldi\b/i,
      /\bcoriander\b(?!.*chutney|.*leaves)/i,
      /\bcumin\b/i,
      /\bjeera\b(?!.*(cookie|khari|khakra))/i,
      /mustard\s*seeds?\b/i,
      /\brai\s*kuria\b/i,
      /\bfennel\b/i,
      /\belaichi\b/i,
      /cardamom/i,
      /\bcloves?\b/i,
      /\bcinnamon\b/i,
      /\bpepper\b/i,
      /\basafoetida\b/i,
      /\bhing\b/i,
      /\bkewra\b/i,
      /\bkeora\b/i,
      /rose\s*water/i,
      /butter\s*chicken/i,
      /\bajwain\b/i,
      /\bamchur\b/i,
      /ginger\s*pwd/i,
      /ginger\s*garlic/i,
      /aniseed/i,
      /\bsesame\b(?!.*oil)/i,
      /\btamarind\b/i,
      /\bimli\b/i,
      /\bchargoond\b/i,
    ],
  ],

  // ----- Dry fruits -----
  [
    "Dry Fruits & Nuts",
    null,
    [
      /dry\s*fruit/i,
      /\bkishmish\b/i,
      /\braisin/i,
      /\bdates?\b/i,
      /\balmond/i,
      /\bcashew/i,
      /\bkaju\b(?!.*(katli|cookie|cookies))/i,
      /\bpista\b(?!.*(cookie|cookies|barfi|good\s*day|goodday))/i,
      /\bpistachio\b(?!.*(cookie|cookies|good\s*day))/i,
      /\bwalnut/i,
      /\bpeanut\b(?!.*oil|.*masala|.*roasted|.*spicy)/i,
      /\bgroundnut\b(?!.*oil|.*masala|.*chutney|.*roasted)/i,
      /dry\s*coconut/i,
      /coconut\s*(fine|shredded|desiccated)/i,
    ],
  ],

  // ----- General pantry -----
  [
    "General",
    "Oil & Ghee",
    [
      /\bghee\b/i,
      /sunflower\s*oil/i,
      /mustard\s*oil/i,
      /coconut\s*oil/i,
      /groundnut\s*oil/i,
      /peanut\s*oil/i,
      /vegetable\s*oil/i,
      /olive\s*oil/i,
      /sesame\s*oil/i,
      /\boil\b(?!.*(hair|baby|eucalyptus|engine|massage))/i,
    ],
  ],
  ["General", "Sugar & Jaggery", [/\bjaggery\b/i, /\bgur\b/i, /\bsugar\b/i]],
  ["General", "Salt", [/\bsalt\b(?!.*(shana|vatana|peanut|snack))/i]],
  [
    "General",
    "Pickles & Chutneys",
    [
      /\bpickle\b/i,
      /\bpickl\b/i,
      /\bpikl/i,
      /\bpikcle\b/i,
      /\bpick\b/i,
      /\bpkl\b/i,
      /\bpic\b/i,
      /\bachaar\b/i,
      /\bachar\b/i,
      /\bchutney\b/i,
      /\bcht\b/i,
      /\bchu\b/i,
      /\bchundo\b/i,
      /\bgorkeri\b/i,
      /\bamba\s*haldar\b/i,
      /teek\s*mango/i,
      /mango(?!.*pulp).{0,20}(pick|pkl|pic|pik)/i,
    ],
  ],
  [
    "General",
    "Sauces & Condiments",
    [
      /\bsauce\b/i,
      /\bketchup\b/i,
      /\bvinegar\b/i,
      /\bmayonnaise\b/i,
      /\bmustard\b(?!.*oil|.*seed)/i,
      /\bspread\b/i,
      /tomato\s*paste/i,
      /\bgojju\b/i,
    ],
  ],
  [
    "Snacks & Namkeen",
    "Snacks",
    [/\bred\s*hot\b/i, /\boms\b/i],
  ],
  [
    "General",
    "Baking",
    [/baking\s*powder/i, /baking\s*soda/i, /\byeast\b/i, /vanilla\s*essence/i, /food\s*colour/i],
  ],
  [
    "Household",
    "Kitchen & Household",
    [/\bplate\b/i, /\bbowl\b/i, /\btray\b/i, /comp\b.*inch/i, /foil|cling|tissue|garbage\s*bag|batter(y|ies)|matchbox|candle|bulb/i, /paper\s*(plate|cup|bowl)/i],
  ],
  // Strict fresh produce (almost unused for packaged grocery)
  [
    "Fresh Fruits & Vegetables",
    "Herbs",
    [/fresh\s*(coriander|mint|methi|curry\s*leaves|herbs?)/i],
  ],
  [
    "Fresh Fruits & Vegetables",
    "Fruits",
    [/fresh\s*(apple|banana|mango|orange|grapes?|fruit)/i],
  ],
  [
    "Fresh Fruits & Vegetables",
    "Vegetables",
    [/fresh\s*(vegetable|onion|potato|tomato|carrot|cabbage)/i],
  ],
];

const LEGACY = {
  "britannia biscuits": cat("Biscuits & Cookies"),
  "pak biscuits": cat("Biscuits & Cookies"),
  "parle biscuits": cat("Biscuits & Cookies"),
  "cherab biscuits": cat("Biscuits & Cookies"),
  "deep khari and khakra": cat("Biscuits & Cookies"),
  "general rusk/biscuits": cat("Biscuits & Cookies"),
  "tea/coffee": cat("Beverages", "Tea & Coffee"),
  "cooking oil": cat("General", "Oil & Ghee"),
  yoghurt: cat("Dairy & Eggs", "Dairy"),
  yogurt: cat("Dairy & Eggs", "Dairy"),
  paneer: cat("Dairy & Eggs", "Dairy"),
  ghee: cat("General", "Oil & Ghee"),
  noodles: cat("Snacks & Namkeen", "Noodles"),
  "frozen snacks": cat("Frozen Foods"),
  "frozen vegetables": cat("Frozen Foods"),
  "deep frozen snacks": cat("Frozen Foods"),
  "deep frozen paratha": cat("Frozen Foods"),
  "other snacks": cat("Snacks & Namkeen", "Snacks"),
  "deep snacks": cat("Snacks & Namkeen", "Snacks"),
  papad: cat("Snacks & Namkeen", "Snacks"),
  "nuts & dry fruits": cat("Dry Fruits & Nuts"),
  "bulk flour": cat("Atta & Flour"),
  "deep flour": cat("Atta & Flour"),
  "other flours": cat("Atta & Flour"),
  "non basmati rice": cat("Rice"),
  "other oil": cat("General", "Oil & Ghee"),
  "bulk oil": cat("General", "Oil & Ghee"),
  "bulk ghee": cat("General", "Oil & Ghee"),
  "shan masala": cat("Spices & Masala"),
  "mdh masala": cat("Spices & Masala"),
  "everest masalas": cat("Spices & Masala"),
  "other spices": cat("Spices & Masala"),
  "other masala": cat("Spices & Masala"),
  "other mixes": cat("Ready to Eat"),
  "other ready to eats": cat("Ready to Eat"),
  "haldiram's delhi": cat("Snacks & Namkeen", "Namkeen"),
  "imported sweets": cat("Sweets & Bakery", "Indian Sweets"),
  "drinks non fizzy": cat("Beverages", "Juices"),
  "fizzy drinks": cat("Beverages", "Soft Drinks"),
};

function fromLegacy(category) {
  if (!category) return null;
  const key = String(category).trim().toLowerCase();
  if (key === "general" || key === "other") return null;
  if (String(category).includes(SEP)) return null;
  return LEGACY[key] || null;
}

function fromName(name) {
  const text = String(name || "");
  for (const [parent, sub, patterns] of RULES) {
    for (const re of patterns) {
      if (re.test(text)) return cat(parent, sub);
    }
  }
  return null;
}

function categorize(product) {
  const byName = fromName(product.name);
  if (byName) return byName;
  const legacy = fromLegacy(product.category);
  if (legacy) return legacy;
  return "General";
}

module.exports = { categorize, cat, SEP, RULES };
