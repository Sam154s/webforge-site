// Made-up email data for "Try it with example data": a firm called Your Firm and customers on .example addresses,
// so nobody real appears. Seeded, so it's the same every time for a given day and trade.
import type { Msg } from "./mail";
import type { NicheKey } from "./niche";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const PARTIES = ["harlow-motion", "keel-systems", "brookside-pumps", "ridgeway-auto", "aldous-marine", "fenwick-controls", "marsh-rail", "oakden-medical", "tarn-energy", "wyre-packaging", "copse-labs", "elstow-tools"];
const SUBJECTS: Record<NicheKey, ((r: () => number) => string)[]> = {
  engineering: [
    (r) => `RFQ: ${pick(r, ["bracket", "shaft", "spacer", "manifold block", "housing", "flange"])} x ${pick(r, ["50", "200", "1,000", "12"])}`,
    (r) => `Quote request for ${pick(r, ["anodised plates", "turned pins", "welded frame", "cover plate"])}`,
    (r) => `Drawing rev ${pick(r, ["B", "C", "D"])} for ${pick(r, ["housing", "bracket", "spindle"])}`,
    (r) => `Enquiry: ${pick(r, ["316 stainless", "6082 aluminium", "EN24T"])} parts`,
    (r) => `PO ${4400 + Math.floor(r() * 300)} confirmation`,
  ],
  wholesale: [
    (r) => `Order for ${pick(r, ["Friday", "Monday", "next week"])} delivery`,
    (r) => `Price and availability: ${pick(r, ["copper fittings", "pallet wrap", "LED panels", "fixings"])}`,
    (r) => `Stock check ${pick(r, ["SKU 22817", "item 4410", "the blue range"])}`,
    (r) => `Account ${2200 + Math.floor(r() * 90)} order`,
    () => "Credit account application",
  ],
  general: [
    (r) => `Enquiry about ${pick(r, ["a quote", "your services", "availability in March"])}`,
    (r) => `Quote for ${pick(r, ["the job we discussed", "two sites", "next month"])}`,
    () => "Booking request",
    (r) => `Price for ${pick(r, ["a repeat order", "a new contract"])}`,
  ],
};
const NOISE = ["Out of office: back Monday", "November newsletter", "Webinar invitation", "Your receipt from the parking app", "Industry news this week"];
const pick = <T,>(r: () => number, xs: T[]) => xs[Math.floor(r() * xs.length)];

export const EXAMPLE_OWN = "yourfirm.example";

export function exampleMsgs(niche: NicheKey, endAt = Date.now()): Msg[] {
  const day = 86400000;
  const end = new Date(endAt);
  end.setMinutes(0, 0, 0);
  const r = rng(Math.floor(end.getTime() / day) * 7 + niche.length);
  const out: Msg[] = [];
  const team = ["dave", "sarah", "quotes"];
  let n = 0;
  const add = (m: Partial<Msg> & { t: number; dir: Msg["dir"]; subject: string; thread: string }) =>
    out.push({ from: "", to: "", attach: false, files: [], by: "", ...m });
  for (let d = 89; d >= 0; d--) {
    const date = new Date(end.getTime() - d * day);
    const wd = date.getDay();
    const count = wd === 0 || wd === 6 ? (r() < 0.2 ? 1 : 0) : Math.floor(r() * 4) + (wd === 1 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const t = new Date(date);
      t.setHours(7 + Math.floor(r() * 10), Math.floor(r() * 60), 0, 0);
      if (t.getTime() > end.getTime()) continue;
      const party = `${pick(r, PARTIES)}.example`;
      const thread = `ex${++n}`;
      const subject = pick(r, SUBJECTS[niche])(r);
      const files = niche === "engineering" && r() < 0.6 ? ["drawing.pdf", r() < 0.5 ? "part.step" : "part.dxf"] : [];
      add({ t: t.getTime(), dir: "in", from: `buyer@${party}`, to: `quotes@${EXAMPLE_OWN}`, subject, thread, attach: files.length > 0, files });
      const roll = r();
      if (roll < 0.17) continue; // never answered
      const wait = roll < 0.45 ? 0.3 + r() * 4 : roll < 0.75 ? 18 + r() * 10 : 40 + r() * 100;
      const replyAt = t.getTime() + wait * 3600000;
      if (replyAt > end.getTime()) continue;
      const by = `${pick(r, team)}@${EXAMPLE_OWN}`;
      const quoted = r() < 0.6;
      add({ t: replyAt, dir: "out", from: by, by, to: `buyer@${party}`, subject: `RE: ${subject}`, thread, attach: quoted, files: quoted ? ["quotation.pdf"] : [] });
      const next = r();
      const after = replyAt + (1 + r() * 6) * day;
      if (after > end.getTime()) continue;
      if (next < 0.35) add({ t: after, dir: "in", from: `buyer@${party}`, to: `quotes@${EXAMPLE_OWN}`, subject: `RE: ${subject}`, thread });
      else if (next < 0.5) add({ t: after, dir: "out", from: by, by, to: `buyer@${party}`, subject: `RE: ${subject}`, thread });
    }
    if (r() < 0.3) add({ t: date.getTime() + 9 * 3600000, dir: "in", from: "news@trade-mag.example", to: `quotes@${EXAMPLE_OWN}`, subject: pick(r, NOISE), thread: `nz${d}` });
    if (r() < 0.2) add({ t: date.getTime() + 11 * 3600000, dir: "in", from: `dave@${EXAMPLE_OWN}`, to: `quotes@${EXAMPLE_OWN}`, subject: "Quote for the Harlow job, can you check?", thread: `in${d}` });
  }
  return out.filter((m) => m.t <= end.getTime());
}
