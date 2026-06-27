import type { OfferType, PosterInput } from "./types";

export type RichPart = { text: string; highlight: boolean };

export type PosterBullet = { text: string; highlight?: string };

export type FooterBadge = { label: string; icon: "clock" | "store" | "star" | "tag" | "truck" | "shield" | "wheat" | "box" };

export type PosterContent = {
  headerTop: string;
  headerBottom: string;
  subtitleParts: RichPart[];
  bullets: PosterBullet[];
  footerBadges: FooterBadge[];
  tagline: string;
};

function highlightKeywords(text: string, keywords: RegExp): RichPart[] {
  const trimmed = text.trim();
  const match = trimmed.match(keywords);
  if (!match || match.index === undefined) {
    return [{ text: trimmed, highlight: false }];
  }
  const parts: RichPart[] = [];
  if (match.index > 0) parts.push({ text: trimmed.slice(0, match.index), highlight: false });
  parts.push({ text: match[0].toUpperCase(), highlight: true });
  const rest = trimmed.slice(match.index + match[0].length);
  if (rest) parts.push({ text: rest, highlight: false });
  return parts;
}

function imperfectSubtitle(issueDescription: string | null | undefined): RichPart[] {
  const trimmed = (issueDescription ?? "").trim();
  if (!trimmed) {
    return [
      { text: "Packaging may be ", highlight: false },
      { text: "IMPERFECT", highlight: true },
      { text: " — contents are fine", highlight: false },
    ];
  }
  const withPrefix = trimmed.toLowerCase().startsWith("product") ? trimmed : trimmed;
  const keywords = /\b(damaged|crushed|dented|torn|expired|short[- ]dated|scuffed|leaking|opened|imperfect)\b/i;
  return highlightKeywords(withPrefix, keywords);
}

export function getPosterContent(input: PosterInput): PosterContent {
  const store = input.storeName || "our store";

  switch (input.offerType) {
    case "damaged_product":
      return {
        headerTop: "IMPERFECT",
        headerBottom: "SALE",
        subtitleParts: imperfectSubtitle(input.issueDescription),
        bullets: [
          { text: "Everything inside is GOOD", highlight: "GOOD" },
          { text: "Same quality you trust!" },
        ],
        footerBadges: [
          { label: "PACKAGING\nMAY VARY", icon: "truck" },
          { label: "CONTENTS\nARE GOOD", icon: "shield" },
          { label: "PREMIUM\nQUALITY", icon: "wheat" },
          { label: "GREAT VALUE\nFOR LESS", icon: "tag" },
        ],
        tagline: "Great value — same great product!",
      };

    case "weekly_offer":
      return {
        headerTop: "WEEKLY",
        headerBottom: "DEAL",
        subtitleParts: [
          { text: "This week only at ", highlight: false },
          { text: store, highlight: true },
        ],
        bullets: [
          { text: "Valid this week only", highlight: "week" },
          { text: "Save on everyday essentials" },
        ],
        footerBadges: [
          { label: "WEEKLY\nDEAL", icon: "clock" },
          { label: "IN STORE\nNOW", icon: "store" },
          { label: "TOP\nPICKS", icon: "star" },
          { label: "SAVE\nMORE", icon: "tag" },
        ],
        tagline: `Shop this week's best deal at ${store}!`,
      };

    case "back_in_stock":
      return {
        headerTop: "BACK IN",
        headerBottom: "STOCK",
        subtitleParts: [
          { text: "Fresh stock just ", highlight: false },
          { text: "ARRIVED", highlight: true },
          { text: " — grab yours today!", highlight: false },
        ],
        bullets: [
          { text: "Popular item restocked", highlight: "restocked" },
          { text: "Available in store now" },
        ],
        footerBadges: [
          { label: "JUST\nRESTOCKED", icon: "box" },
          { label: "IN STORE\nNOW", icon: "store" },
          { label: "CUSTOMER\nFAVOURITE", icon: "star" },
          { label: "GET\nYOURS", icon: "tag" },
        ],
        tagline: `Back on shelves at ${store}!`,
      };

    case "special_offer":
    default:
      return {
        headerTop: "SPECIAL",
        headerBottom: "OFFER",
        subtitleParts: [
          { text: "Limited time savings — ", highlight: false },
          { text: "don't miss out!", highlight: true },
        ],
        bullets: [
          { text: "Limited time only", highlight: "Limited" },
          { text: "While stocks last" },
        ],
        footerBadges: [
          { label: "LIMITED\nTIME", icon: "clock" },
          { label: "IN STORE\nNOW", icon: "store" },
          { label: "TOP\nQUALITY", icon: "star" },
          { label: "GREAT\nVALUE", icon: "tag" },
        ],
        tagline: `Your deal awaits at ${store}!`,
      };
  }
}
