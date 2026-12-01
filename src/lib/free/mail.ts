// Reading email data in the browser: CSV (from our Outlook flow, our Gmail script or anything else with a column
// mapping), .mbox (Google Takeout, Thunderbird, Apple Mail) and .eml files. Only headers are read, plus the file names
// of attachments. Nothing here touches the network.

export type Dir = "in" | "out" | "skip";
export type Msg = {
  t: number; // when it arrived or was sent, ms
  dir: Dir | ""; // "" when the data doesn't say; worked out later from the firm's own addresses
  from: string; // sender address or domain, lower case
  to: string; // first recipient address or domain, lower case
  subject: string;
  thread: string; // conversation or thread id, "" if unknown
  attach: boolean;
  files: string[]; // attachment names, when known
  by: string; // who sent it, for sent mail (shared mailboxes)
};

// ---------------------------------------------------------------- CSV

export function parseCsv(text: string): string[][] {
  const s = text.replace(/^﻿/, "");
  const nl = s.search(/\r?\n/);
  const first = nl < 0 ? s : s.slice(0, nl);
  const count = (c: string) => first.split(c).length;
  const sep = count("\t") > count(",") && count("\t") > count(";") ? "\t" : count(";") > count(",") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  const endRow = () => {
    row.push(cell);
    cell = "";
    if (row.length > 1 || row[0] !== "") rows.push(row);
    row = [];
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += c;
    } else if (c === '"' && cell === "") q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      endRow();
    } else cell += c;
  }
  if (cell !== "" || row.length) endRow();
  return rows;
}

export type Field = "date" | "folder" | "from" | "to" | "subject" | "thread" | "attach" | "files" | "by";
export const FIELDS: { key: Field; label: string; need?: boolean; names: string[] }[] = [
  { key: "date", label: "Date", need: true, names: ["date", "received", "receiveddatetime", "sent", "datetime", "time", "timestamp", "date received", "received date"] },
  { key: "subject", label: "Subject", need: true, names: ["subject", "title"] },
  { key: "folder", label: "Folder (Inbox or Sent)", names: ["folder", "mailbox", "direction", "box", "label", "labels"] },
  { key: "from", label: "From", names: ["from_domain", "from", "sender", "from address", "from: (address)", "from email", "sender domain", "fromaddress"] },
  { key: "to", label: "To", names: ["to_domain", "to", "recipient", "to address", "to: (address)", "recipients"] },
  { key: "thread", label: "Conversation or thread id", names: ["conversation_id", "conversationid", "conversation", "thread_id", "threadid", "thread"] },
  { key: "attach", label: "Has attachment", names: ["has_attachment", "hasattachments", "has attachments", "has_attachments", "attachment"] },
  { key: "files", label: "Attachment names", names: ["attachments", "attachment_names", "files", "attachment names"] },
  { key: "by", label: "Sent by (shared mailbox)", names: ["by", "sent_by", "sender_address", "answered_by"] },
];
export type Mapping = Partial<Record<Field, number>>;

export function guessMapping(header: string[]): Mapping {
  const h = header.map((x) => x.trim().toLowerCase());
  const out: Mapping = {};
  const used = new Set<number>();
  for (const f of FIELDS) {
    for (const name of f.names) {
      const i = h.findIndex((x, ix) => x === name && !used.has(ix));
      if (i >= 0) { out[f.key] = i; used.add(i); break; }
    }
  }
  return out;
}

export const mappingOk = (m: Mapping) => m.date !== undefined && m.subject !== undefined;

// Dates: ISO, RFC 2822 and day-first UK dates (dd/mm/yyyy hh:mm). Returns NaN when it can't tell.
export function parseDate(v: string): number {
  const s = (v || "").trim();
  if (!s) return NaN;
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?)?$/i.exec(s);
  if (m) {
    let y = +m[3];
    if (y < 100) y += 2000;
    let h = m[4] ? +m[4] : 0;
    if (m[7]) { const pm = m[7].toLowerCase() === "pm"; if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
    let d = +m[1];
    let mo = +m[2];
    if (mo > 12 && d <= 12) [d, mo] = [mo, d]; // month first after all
    return new Date(y, mo - 1, d, h, m[5] ? +m[5] : 0, m[6] ? +m[6] : 0).getTime();
  }
  m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/.exec(s);
  if (m) {
    const base = `${m[1]}-${m[2]}-${m[3]}T${m[4] || "00"}:${m[5] || "00"}:${m[6] || "00"}`;
    if (m[7]) return Date.parse(base + (m[7].length === 5 ? m[7].slice(0, 3) + ":" + m[7].slice(3) : m[7]));
    return new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0, m[6] ? +m[6] : 0).getTime();
  }
  const t = Date.parse(s.replace(/\s*\([^)]*\)\s*$/, ""));
  return Number.isFinite(t) ? t : NaN;
}

const lc = (s: string | undefined) => (s || "").trim().toLowerCase();
export function folderDir(v: string): Dir | "" {
  const s = lc(v);
  if (!s) return "";
  if (/junk|spam|trash|deleted|draft|\bbin\b/.test(s)) return "skip";
  if (/sent|^out/.test(s)) return "out";
  return "in";
}
export function truthy(v: string): boolean {
  return /^(1|true|yes|y)$/i.test((v || "").trim());
}
export function splitFiles(v: string): string[] {
  return (v || "").split(/[;|]/).map((x) => x.trim()).filter(Boolean);
}

export function rowsToMsgs(rows: string[][], m: Mapping): { msgs: Msg[]; bad: number } {
  const msgs: Msg[] = [];
  let bad = 0;
  const get = (r: string[], k: Field) => (m[k] === undefined ? "" : r[m[k]!] ?? "");
  for (const r of rows) {
    const t = parseDate(get(r, "date"));
    if (!Number.isFinite(t)) { bad++; continue; }
    let files = splitFiles(get(r, "files"));
    const att = get(r, "attach");
    if (!files.length && /\.\w{2,5}\b/.test(att)) files = splitFiles(att);
    msgs.push({
      t,
      dir: folderDir(get(r, "folder")),
      from: addrOf(get(r, "from")),
      to: addrOf(get(r, "to").split(/[;,]/)[0] || ""),
      subject: get(r, "subject").replace(/\s+/g, " ").trim(),
      thread: get(r, "thread").trim(),
      attach: files.length > 0 || truthy(att),
      files,
      by: addrOf(get(r, "by")),
    });
  }
  return { msgs, bad };
}

export function readCsv(text: string): { header: string[]; rows: string[][]; mapping: Mapping } {
  const all = parseCsv(text);
  const header = all[0] ?? [];
  return { header, rows: all.slice(1), mapping: guessMapping(header) };
}

// ---------------------------------------------------------------- headers

// "Jo Bloggs <jo@firm.co.uk>" becomes "jo@firm.co.uk"; a bare domain stays a domain.
export function addrOf(v: string): string {
  const s = (v || "").trim();
  const m = /<([^>]+)>/.exec(s);
  const a = (m ? m[1] : s).trim().replace(/^mailto:/i, "").toLowerCase();
  const e = /[^\s"<>,;]+@[^\s"<>,;]+/.exec(a);
  return e ? e[0] : a.replace(/^"|"$/g, "");
}
export function domainOf(a: string): string {
  const i = a.lastIndexOf("@");
  return (i >= 0 ? a.slice(i + 1) : a).toLowerCase();
}

function decodeBytes(bytes: Uint8Array, charset: string): string {
  try { return new TextDecoder(charset.toLowerCase() === "utf8" ? "utf-8" : charset).decode(bytes); } catch { return new TextDecoder("latin1").decode(bytes); }
}
function b64Bytes(s: string): Uint8Array {
  const bin = atob(s.replace(/[^A-Za-z0-9+/=]/g, ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
// RFC 2047 encoded words, as in "=?UTF-8?B?...?=" and "=?iso-8859-1?Q?...?=".
export function decodeWords(v: string): string {
  return v
    .replace(/(=\?[^?]+\?[bq]\?[^?]*\?=)\s+(?==\?)/gi, "$1")
    .replace(/=\?([^?*]+)(?:\*[^?]*)?\?([bq])\?([^?]*)\?=/gi, (all, cs: string, enc: string, data: string) => {
      try {
        if (enc.toLowerCase() === "b") return decodeBytes(b64Bytes(data), cs);
        const bytes: number[] = [];
        const q = data.replace(/_/g, " ");
        for (let i = 0; i < q.length; i++) {
          if (q[i] === "=" && /^[0-9a-f]{2}$/i.test(q.slice(i + 1, i + 3))) { bytes.push(parseInt(q.slice(i + 1, i + 3), 16)); i += 2; } else bytes.push(q.charCodeAt(i) & 255);
        }
        return decodeBytes(new Uint8Array(bytes), cs);
      } catch { return all; }
    });
}

export type Headers = Record<string, string>;
export function parseHeaders(lines: string[]): Headers {
  const h: Headers = {};
  let last = "";
  for (const raw of lines) {
    if (/^[ \t]/.test(raw)) { if (last) h[last] += " " + raw.trim(); continue; }
    const i = raw.indexOf(":");
    if (i <= 0) { last = ""; continue; }
    const k = raw.slice(0, i).trim().toLowerCase();
    if (h[k] !== undefined) { last = ""; continue; } // keep the first, as mail clients do
    last = k;
    h[k] = raw.slice(i + 1).trim();
  }
  return h;
}

const ids = (v: string | undefined) => (v || "").match(/<[^>]+>/g) ?? [];

export function headersToMsg(h: Headers, files: string[], attachHint: boolean): Msg | null {
  const t = parseDate(h.date || "");
  if (!Number.isFinite(t)) return null;
  const labels = lc(h["x-gmail-labels"]);
  let dir: Dir | "" = "";
  if (labels) {
    if (/\bsent\b/.test(labels)) dir = "out";
    else if (/\b(spam|trash|drafts?)\b/.test(labels)) dir = "skip";
    else dir = "in";
  }
  const thread = h["x-gm-thrid"] || ids(h.references)[0] || ids(h["in-reply-to"])[0] || ids(h["message-id"])[0] || "";
  return {
    t,
    dir,
    from: addrOf(decodeWords(h.from || "")),
    to: addrOf(decodeWords((h.to || "").split(",")[0] || "")),
    subject: decodeWords(h.subject || "").replace(/\s+/g, " ").trim(),
    thread,
    attach: files.length > 0 || attachHint,
    files,
    by: addrOf(decodeWords(h.sender || h.from || "")),
  };
}

// A message is its header block, then a body we skim only for the part headers that name attached files.
const NAME_RE = /\b(?:file)?name\*?(?:0\*?)?=\s*(?:"([^"]*)"|([^;\s]+))/i;
class OneMessage {
  head: string[] = [];
  inHead = true;
  files: string[] = [];
  hint = false;
  partHead = false;
  part: string[] = [];
  line(l: string) {
    if (this.inHead) {
      if (l === "") this.inHead = false;
      else this.head.push(l);
      return;
    }
    if (/^--\S/.test(l)) { this.partHead = true; this.part = []; return; }
    if (!this.partHead) return;
    if (l !== "") { this.part.push(l); return; }
    this.partHead = false;
    const h = parseHeaders(this.part);
    const disp = h["content-disposition"] || "";
    const type = h["content-type"] || "";
    if (/^attachment/i.test(disp)) this.hint = true;
    const m = NAME_RE.exec(disp) || NAME_RE.exec(type);
    if (m && (/^attachment/i.test(disp) || !/^inline/i.test(disp))) {
      const raw = decodeWords(m[1] ?? m[2] ?? "").replace(/^utf-8''/i, "");
      let n = raw;
      try { n = decodeURIComponent(raw); } catch { n = raw; }
      if (n) this.files.push(n);
    }
  }
  done(): Msg | null {
    const h = parseHeaders(this.head);
    return headersToMsg(h, Array.from(new Set(this.files)), this.hint);
  }
}

export function parseEml(text: string): Msg | null {
  const one = new OneMessage();
  for (const l of text.split(/\r?\n/)) one.line(l);
  return one.done();
}

// An .mbox streams through in chunks, so a file of several gigabytes never sits in memory.
export class MboxReader {
  msgs: Msg[] = [];
  private cur: OneMessage | null = null;
  private rest = "";
  private blank = true;
  push(chunk: string) {
    const lines = (this.rest + chunk).split("\n");
    this.rest = lines.pop() ?? "";
    for (const l of lines) this.line(l.endsWith("\r") ? l.slice(0, -1) : l);
  }
  end(): Msg[] {
    if (this.rest) this.line(this.rest.replace(/\r$/, ""));
    this.rest = "";
    this.close();
    return this.msgs;
  }
  private close() {
    if (this.cur) { const m = this.cur.done(); if (m) this.msgs.push(m); }
    this.cur = null;
  }
  private line(l: string) {
    if (this.blank && l.startsWith("From ")) { this.close(); this.cur = new OneMessage(); this.blank = false; return; }
    this.blank = l === "";
    if (this.cur) this.cur.line(l);
  }
}
