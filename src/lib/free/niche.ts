// The niche profiles shared by every free tool. A profile is plain data: the words and file types that mark a
// request in a subject line, plus the wording each page uses. Swap the profile, the tools follow.
export type NicheKey = "engineering" | "wholesale" | "general";

export type Niche = {
  key: NicheKey;
  name: string; // shown in the picker
  request: string; // what one request is called: "RFQ", "order", "request"
  requests: string;
  example: string; // one example subject line
  keywords: string[]; // whole words or phrases, matched in the subject, any case
  files: string[]; // attachment types that mark a request when the file names are known
};

export const NICHES: Record<NicheKey, Niche> = {
  engineering: {
    key: "engineering",
    name: "Engineering",
    request: "RFQ",
    requests: "RFQs",
    example: "RFQ: bracket, 200 off, drawing rev C",
    keywords: ["rfq", "rfqs", "quote", "quotes", "quotation", "quotations", "enquiry", "enquiries", "inquiry", "drawing", "drawings", "rev", "revision", "po", "purchase order", "tender"],
    files: [".pdf", ".step", ".stp", ".dxf", ".dwg", ".igs", ".iges"],
  },
  wholesale: {
    key: "wholesale",
    name: "Wholesale",
    request: "order",
    requests: "orders",
    example: "Order for Friday delivery, account 2231",
    keywords: ["order", "orders", "price", "prices", "pricing", "price list", "availability", "available", "stock", "account", "delivery", "credit", "quote", "quotation", "enquiry", "po", "purchase order"],
    files: [".pdf", ".xlsx", ".xls", ".csv"],
  },
  general: {
    key: "general",
    name: "Any trade",
    request: "request",
    requests: "requests",
    example: "Enquiry about a quote for next month",
    keywords: ["enquiry", "enquiries", "inquiry", "quote", "quotation", "request", "booking", "price", "prices", "order", "availability", "estimate", "po", "job", "can you"],
    files: [],
  },
};

export const NICHE_KEYS: NicheKey[] = ["engineering", "wholesale", "general"];

// Mail that is never a request, whatever the profile: robots, receipts, calendars and newsletters.
export const NOT_REQUESTS = [
  "out of office", "automatic reply", "auto reply", "autoreply", "auto-reply", "undeliverable", "delivery status notification",
  "mail delivery", "delivery has failed", "newsletter", "unsubscribe", "webinar", "password", "verify your", "security alert",
  "receipt", "accepted:", "declined:", "invitation:", "updated invitation", "tentative:",
];

export function nicheKey(v: unknown): NicheKey {
  return NICHE_KEYS.includes(v as NicheKey) ? (v as NicheKey) : "general";
}

// The ?for= part of a link, so every tool opens on the same profile. General is the default and adds nothing.
export function forQuery(k: NicheKey): string {
  return k === "general" ? "" : `?for=${k}`;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function wordsRe(list: string[]): RegExp | null {
  if (!list.length) return null;
  return new RegExp(`(^|[^a-z0-9])(${list.map((w) => esc(w.toLowerCase()).replace(/ /g, "\\s+")).join("|")})(?![a-z0-9])`, "i");
}
