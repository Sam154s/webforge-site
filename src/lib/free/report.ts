// The Request Report's sums. Messages are grouped into threads, threads that start with an outside email whose
// subject or attachments fit the niche become candidate requests, the visitor unticks wrong ones, and the report is
// worked out from what's left. Clock hours throughout, in the visitor's own time zone. Pure functions, no network.
import { domainOf, type Dir, type Msg } from "./mail";
import { NOT_REQUESTS, wordsRe, type Niche } from "./niche";

export const HOUR = 3600000;
export const DAY = 24 * HOUR;
export const WINDOW_DAYS = 90;
export const QUIET_DAYS = 7; // a quote with nothing after it for this long counts as never followed up

const WEBMAIL = new Set(["gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "hotmail.co.uk", "live.com", "live.co.uk", "yahoo.com", "yahoo.co.uk", "icloud.com", "me.com", "aol.com", "btinternet.com", "sky.com", "virginmedia.com", "protonmail.com", "proton.me"]);

// The firm's own addresses and domains, guessed from the data: the commonest recipient of incoming mail, and the
// senders of mail marked as sent.
export function guessOwn(msgs: Msg[]): string[] {
  const tally = new Map<string, number>();
  const add = (k: string, n = 1) => { if (k) tally.set(k, (tally.get(k) ?? 0) + n); };
  for (const m of msgs) {
    if (m.dir === "out") { add(ownKey(m.from), 3); add(ownKey(m.by), 3); }
    else if (m.dir !== "skip") add(ownKey(m.to));
  }
  const best = Array.from(tally.entries()).sort((a, b) => b[1] - a[1]);
  if (!best.length) return [];
  const top = best[0][1];
  return best.filter(([, n]) => n >= top * 0.6).slice(0, 3).map(([k]) => k);
}
// A firm domain stands for everyone at the firm; a webmail address stands only for itself.
function ownKey(a: string): string {
  if (!a) return "";
  const d = domainOf(a);
  return WEBMAIL.has(d) && a.includes("@") ? a : d;
}
export function isOwn(a: string, own: string[]): boolean {
  if (!a) return false;
  const d = domainOf(a);
  return own.some((o) => (o.includes("@") ? o === a : o === d));
}

export function normSubject(s: string): string {
  let t = s.toLowerCase().trim();
  for (let i = 0; i < 6; i++) {
    const n = t.replace(/^(re|fw|fwd|aw|wg|sv|antw|tr|r)\s*(\[\d+\])?\s*:\s*/i, "").replace(/^\[(ext|external)\]\s*/i, "").trim();
    if (n === t) break;
    t = n;
  }
  return t.replace(/\s+/g, " ");
}

export type Thread = {
  key: string;
  subject: string;
  party: string; // the outside domain
  msgs: { t: number; dir: Dir; attach: boolean; files: string[]; by: string }[];
  first: number; // first message in the window
  starts: Dir; // who wrote first
  why: string; // why it was matched, "" if not
  internal: boolean;
};

export type Analysis = { start: number; end: number; threads: Thread[]; own: string[]; total: number; dropped: number };

// end defaults to the newest message, so the same file always gives the same report.
export function analyse(all: Msg[], niche: Niche, ownIn?: string[], endAt?: number): Analysis {
  const own = ownIn && ownIn.length ? ownIn : guessOwn(all);
  const end = endAt ?? all.reduce((x, m) => Math.max(x, m.t), 0);
  const start = end - WINDOW_DAYS * DAY;
  const kw = wordsRe(niche.keywords);
  const no = wordsRe(NOT_REQUESTS);
  const map = new Map<string, Thread>();
  let dropped = 0;
  const seen = new Set<string>();
  for (const m of all) {
    if (m.t < start || m.t > end) { dropped++; continue; }
    const id = `${m.t}|${m.from}|${m.subject}|${m.dir}`; // the same email twice, as a resumed export can give
    if (seen.has(id)) continue;
    seen.add(id);
    const dir: Dir = m.dir || (isOwn(m.from, own) ? "out" : "in");
    if (dir === "skip") continue;
    const party = domainOf(dir === "out" ? m.to : m.from);
    const key = m.thread || `${normSubject(m.subject)}|${party}`;
    let t = map.get(key);
    if (!t) {
      t = { key, subject: m.subject, party: "", msgs: [], first: m.t, starts: dir, why: "", internal: false };
      map.set(key, t);
    }
    t.msgs.push({ t: m.t, dir, attach: m.attach, files: m.files, by: dir === "out" ? m.by || m.from : "" });
    if (m.t < t.first) { t.first = m.t; t.starts = dir; t.subject = m.subject; }
    if (!t.party && party && !isOwn(dir === "out" ? m.to : m.from, own)) t.party = party;
    if (dir === "in" && !isOwn(m.from, own) && party) t.party = t.party || party;
  }
  const threads = Array.from(map.values());
  for (const t of threads) {
    t.msgs.sort((a, b) => a.t - b.t);
    t.starts = t.msgs[0].dir;
    t.first = t.msgs[0].t;
    t.internal = !t.party;
    if (t.starts !== "in" || t.internal) continue;
    const subj = normSubject(t.subject);
    if (no && no.test(subj)) continue;
    const word = kw ? kw.exec(subj) : null;
    if (word) { t.why = `“${word[2]}” in the subject`; continue; }
    const ext = niche.files.length ? t.msgs.filter((m) => m.dir === "in").flatMap((m) => m.files).map((f) => (/\.[a-z0-9]+$/i.exec(f)?.[0] ?? "").toLowerCase()).find((e) => niche.files.includes(e)) : undefined;
    if (ext) t.why = `a ${ext} file attached`;
  }
  threads.sort((a, b) => a.first - b.first);
  return { start, end, threads, own, total: all.length, dropped };
}

// Threads someone could have meant as a request but that weren't matched: outside, started by them, not robots.
export function others(a: Analysis): Thread[] {
  return a.threads.filter((t) => !t.why && t.starts === "in" && !t.internal);
}

const median = (xs: number[]) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const h = Math.floor(s.length / 2);
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
};
const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();
function weekStart(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

export type Report = {
  start: number; end: number;
  requests: number; counted: number; // counted: old enough to judge (replied, or waiting a day or more)
  replied: number; medianHours: number;
  sameDay: number; within24: number; never: number;
  weeks: { start: number; n: number }[];
  weekdays: number[]; // Monday first
  quotes: { sent: number; theyReplied: number; chased: number; quiet: number; recent: number };
  unanswered: { subject: string; party: string; t: number; days: number }[];
  who: { by: string; n: number }[];
  filesKnown: boolean;
};

export function report(a: Analysis, picked: Set<string>): Report {
  const req = a.threads.filter((t) => picked.has(t.key));
  const hours: number[] = [];
  let counted = 0, same = 0, within = 0, never = 0;
  const unanswered: Report["unanswered"] = [];
  const who = new Map<string, number>();
  const q = { sent: 0, theyReplied: 0, chased: 0, quiet: 0, recent: 0 };
  const weekdays = [0, 0, 0, 0, 0, 0, 0];
  const weekMap = new Map<number, number>();
  for (let w = weekStart(a.start); w <= a.end; w += 7 * DAY) weekMap.set(weekStart(w + HOUR * 12), 0);

  for (const t of req) {
    const got = t.first;
    weekdays[(new Date(got).getDay() + 6) % 7]++;
    const wk = weekStart(got);
    weekMap.set(wk, (weekMap.get(wk) ?? 0) + 1);
    const reply = t.msgs.find((m) => m.dir === "out" && m.t >= got);
    if (reply) {
      counted++;
      const h = (reply.t - got) / HOUR;
      hours.push(h);
      if (sameDay(reply.t, got)) same++;
      if (h <= 24) within++;
      if (reply.by) who.set(reply.by, (who.get(reply.by) ?? 0) + 1);
    } else {
      if (a.end - got >= DAY) { counted++; never++; }
      unanswered.push({ subject: t.subject, party: t.party, t: got, days: Math.floor((a.end - got) / DAY) });
    }
    const quote = t.msgs.find((m) => m.dir === "out" && m.attach && (!m.files.length || m.files.some((f) => !/\.(png|jpe?g|gif|bmp|ics)$/i.test(f))));
    if (quote) {
      q.sent++;
      const after = t.msgs.filter((m) => m.t > quote.t);
      if (after.some((m) => m.dir === "in")) q.theyReplied++;
      else if (after.some((m) => m.dir === "out")) q.chased++;
      else if (a.end - quote.t >= QUIET_DAYS * DAY) q.quiet++;
      else q.recent++;
    }
  }
  unanswered.sort((x, y) => x.t - y.t);
  return {
    start: a.start, end: a.end,
    requests: req.length, counted, replied: hours.length, medianHours: median(hours),
    sameDay: same, within24: within, never,
    weeks: Array.from(weekMap.entries()).sort((x, y) => x[0] - y[0]).map(([start, n]) => ({ start, n })),
    weekdays,
    quotes: q,
    unanswered: unanswered.slice(0, 10),
    who: Array.from(who.entries()).map(([by, n]) => ({ by, n })).sort((x, y) => y.n - x.n),
    filesKnown: req.some((t) => t.msgs.some((m) => m.files.length > 0)),
  };
}

export const pct = (n: number, of: number) => (of ? Math.round((100 * n) / of) : 0);

export function duration(h: number): string {
  if (!Number.isFinite(h)) return "None yet";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${h < 10 ? Math.round(h * 10) / 10 : Math.round(h)} hours`.replace(/^1 hours/, "1 hour");
  return `${Math.round(h / 24)} days`;
}

// The picked requests as Request Book rows: received, first reply, quote and the first message after the quote.
export function bookRows(a: Analysis, picked: Set<string>) {
  return a.threads.filter((t) => picked.has(t.key)).map((t) => {
    const reply = t.msgs.find((m) => m.dir === "out");
    const quote = t.msgs.find((m) => m.dir === "out" && m.attach);
    const chase = quote ? t.msgs.find((m) => m.dir === "out" && m.t > quote.t) : undefined;
    return { request: t.subject, customer: t.party, received: t.first, replied: reply?.t, quoted: quote?.t, chased: chase?.t };
  });
}
