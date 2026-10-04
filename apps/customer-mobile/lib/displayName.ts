/**
 * Customer-facing product titles (display_name): expand common POS abbreviations,
 * title-case ALL-CAPS Idealpos names, and surface pack size when present in the name.
 * POS raw_name stays unchanged for admin/manager.
 */

const ABBREVIATIONS: Record<string, string> = {
  dbl: "Double",
  msla: "Masala",
  msala: "Masala",
  pic: "Pickle",
  chil: "Chilli",
  chilli: "Chilli",
  chilly: "Chilli",
  hf: "Haldiram's",
  pkt: "Packet",
  pwd: "Powder",
  pwr: "Powder",
  frzn: "Frozen",
  frz: "Frozen",
  whl: "Whole",
  grd: "Ground",
  sce: "Sauce",
  chut: "Chutney",
  swt: "Sweet",
  frsh: "Fresh",
  org: "Organic",
  sm: "Small",
  lg: "Large",
  med: "Medium",
  pcs: "Pieces",
  pc: "Piece",
  btl: "Bottle",
  ctn: "Carton",
  tin: "Tin",
  ndl: "Noodles",
  bisc: "Biscuit",
  ckies: "Cookies",
  choco: "Chocolate",
  veg: "Veg",
  nonveg: "Non-Veg",
  pnr: "Paneer",
  atta: "Atta",
  dal: "Dal",
  toor: "Toor",
  /** Idealpos often shortens Onion to a lone O (e.g. "Paneer O Paratha"). */
  o: "Onion",
};

/** Matches 200g, 1kg, 1.5L, 500ML, 2 pack, etc. including glued tokens like 200G. */
const PACK_RE = /(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|ltr|litre|liter|oz|pack|pk)\b/gi;

function normalizePack(match: string): string {
  const m = match.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|ltr|litre|liter|oz|pack|pk)/i);
  if (!m) return match.trim();
  const n = m[1].replace(",", ".");
  let unit = m[2].toLowerCase();
  if (unit === "ltr" || unit === "litre" || unit === "liter") unit = "L";
  else if (unit === "l") unit = "L";
  else if (unit === "pk") unit = "pack";
  else if (unit === "g") unit = "g";
  else if (unit === "kg") unit = "kg";
  else if (unit === "ml") unit = "ml";
  else if (unit === "oz") unit = "oz";
  return `${n}${unit === "pack" ? " pack" : unit}`;
}

export function extractPackSize(name: string): string | null {
  const matches = [...(name ?? "").matchAll(PACK_RE)];
  if (!matches.length) return null;
  return normalizePack(matches[matches.length - 1][0]);
}

function expandToken(token: string): string {
  // Normalize glued pack sizes: 10KG → 10kg, 1L → 1L, 400G → 400g
  if (/^\d+(?:[.,]\d+)?(kg|g|ml|l|ltr|oz|pk)$/i.test(token)) {
    return normalizePack(token);
  }
  const bare = token.replace(/[^A-Za-z']/g, "");
  if (!bare) return token;
  const mapped = ABBREVIATIONS[bare.toLowerCase()];
  if (!mapped) return token;
  const suffix = token.slice(bare.length);
  return mapped + suffix;
}

function titleCaseWord(word: string): string {
  if (!word) return word;
  if (/^\d/.test(word)) return word;
  if (word.includes("'")) {
    return word
      .split("'")
      .map((part, i) =>
        i === 0 ? part.charAt(0).toUpperCase() + part.slice(1).toLowerCase() : part.toLowerCase()
      )
      .join("'");
  }
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/** Expand POS abbreviations and soften ALL-CAPS catalogue names for shop UI. */
export function toCustomerProductName(name: string, packSize?: string | null): string {
  const raw = (name ?? "").trim();
  if (!raw) return raw;

  const expanded = raw
    .split(/\s+/)
    .map((token) => expandToken(token))
    .join(" ");

  const letters = expanded.replace(/[^A-Za-z]/g, "");
  const upperRatio = letters.length ? expanded.replace(/[^A-Z]/g, "").length / letters.length : 0;
  let display =
    upperRatio >= 0.6
      ? expanded
          .split(/\s+/)
          .map((word) => (word ? titleCaseWord(word) : word))
          .join(" ")
      : expanded
          .split(/\s+/)
          .map((token) => {
            const bare = token.replace(/[^A-Za-z']/g, "");
            return ABBREVIATIONS[bare.toLowerCase()] ? expandToken(token) : token;
          })
          .join(" ");

  const fromName = extractPackSize(display);
  const pack = (packSize ?? "").trim() || fromName || "";
  if (pack) {
    const packNorm = normalizePack(pack);
    const already = PACK_RE.test(display);
    PACK_RE.lastIndex = 0;
    if (!already) display = `${display} (${packNorm})`;
  }

  return display.replace(/\s+/g, " ").trim();
}