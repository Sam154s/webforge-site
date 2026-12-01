// Tests for the free tools: the CSV, .mbox and .eml readers, the Request Report's numbers on a fixture with known
// answers (scripts/fixtures/request-report.csv), the Gmail script on mocks, the Request Book .xlsx, and two house
// rules: no dashes used as dashes in the copy, and no network calls with anyone's data.
// Run: npm run test:free (times are read as Europe/London)
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import vm from "node:vm";
import zlib from "node:zlib";
import { MboxReader, addrOf, decodeWords, guessMapping, parseCsv, parseDate, parseEml, readCsv, rowsToMsgs } from "../src/lib/free/mail.ts";
import { NICHES, forQuery, nicheKey, wordsRe } from "../src/lib/free/niche.ts";
import { analyse, bookRows, duration, normSubject, others, report } from "../src/lib/free/report.ts";
import { aiPrompt, gmailReportScript, mailboxPrompt, outlookGuide, PA_REPORT, REPORT_SETTINGS, reportEngine } from "../src/lib/free/sources.ts";
import { bookCsv, bookXlsx, crc32, serial } from "../src/lib/free/xlsx.ts";
import { exampleMsgs } from "../src/lib/free/example.ts";

const H = 3600000;
const FIXTURE = readFileSync(new URL("./fixtures/request-report.csv", import.meta.url), "utf8");

function fromCsv(text) {
  const { rows, mapping } = readCsv(text);
  return rowsToMsgs(rows, mapping).msgs;
}
function run(msgs, niche = "engineering", own) {
  const a = analyse(msgs, NICHES[niche], own);
  const picked = new Set(a.threads.filter((t) => t.why).map((t) => t.key));
  return { a, picked, r: report(a, picked) };
}

// ---------------------------------------------------------------- CSV

test("CSV: quotes, doubled quotes, commas and line breaks inside cells, CRLF and a BOM", () => {
  const rows = parseCsv('﻿a,b,c\r\n1,"x, y","say ""hi"""\r\n2,"two\nlines",\r\n\r\n');
  assert.deepEqual(rows, [["a", "b", "c"], ["1", "x, y", 'say "hi"'], ["2", "two\nlines", ""]]);
});

test("CSV: semicolons and tabs are picked up as the separator", () => {
  assert.deepEqual(parseCsv("date;subject\n01/11/2026;Hello, there"), [["date", "subject"], ["01/11/2026", "Hello, there"]]);
  assert.deepEqual(parseCsv("date\tsubject\n1\t2"), [["date", "subject"], ["1", "2"]]);
});

test("CSV: column names are matched, and a file with no date or subject needs mapping", () => {
  const m = guessMapping(["Subject", "Received", "From: (Address)", "Conversation", "Attachments"]);
  assert.equal(m.subject, 0);
  assert.equal(m.date, 1);
  assert.equal(m.from, 2);
  assert.equal(m.thread, 3);
  assert.equal(m.files, 4);
  assert.equal(guessMapping(["When", "What"]).date, undefined);
});

test("Dates: ISO with and without a zone, UK day first, RFC 2822", () => {
  assert.equal(parseDate("2026-11-02T09:00:00Z"), Date.UTC(2026, 10, 2, 9));
  assert.equal(parseDate("2026-11-02T09:00:00+01:00"), Date.UTC(2026, 10, 2, 8));
  assert.equal(parseDate("03/11/2026 16:05"), new Date(2026, 10, 3, 16, 5).getTime());
  assert.equal(parseDate("11/30/2026"), new Date(2026, 10, 30).getTime()); // month first when it can't be day first
  assert.equal(parseDate("Tue, 3 Nov 2026 16:00:00 +0000"), Date.UTC(2026, 10, 3, 16));
  assert.ok(Number.isNaN(parseDate("next Tuesday")));
});

test("CSV: rows become messages with folder, attachments and sender", () => {
  const msgs = fromCsv(FIXTURE);
  assert.equal(msgs.length, 20);
  assert.equal(msgs[0].dir, "in");
  assert.deepEqual(msgs[0].files, ["drawing.pdf", "part.step"]);
  assert.equal(msgs[1].dir, "out");
  assert.equal(msgs[1].by, "john@acme.co.uk");
  assert.equal(msgs[4].subject, 'Quotation request for "shafts"');
  assert.equal(msgs.find((m) => m.thread === "c13").dir, "skip");
});

// ---------------------------------------------------------------- the report, on the fixture

test("Report: the fixture gives the known answers (engineering)", () => {
  const { a, r } = run(fromCsv(FIXTURE));
  assert.deepEqual(a.own, ["acme.co.uk"]);
  const keys = a.threads.filter((t) => t.why).map((t) => t.key).sort();
  assert.deepEqual(keys, ["c1", "c10", "c14", "c2", "c3", "c4", "c8", "c9"]);
  assert.equal(r.requests, 8);
  assert.equal(r.counted, 7); // c9 is under a day old and unanswered, so it isn't judged yet
  assert.equal(r.replied, 4);
  assert.equal(r.medianHours, 10); // 2, 2, 18 and 96 hours
  assert.equal(r.sameDay, 2);
  assert.equal(r.within24, 3);
  assert.equal(r.never, 3);
  assert.deepEqual(r.quotes, { sent: 2, theyReplied: 1, chased: 0, quiet: 1, recent: 0 });
  assert.deepEqual(r.unanswered.map((u) => u.subject), ["Enquiry about anodising", "PO 4471", "Parts for March", "RFQ springs"]);
  assert.equal(r.unanswered[0].days, 27);
  assert.deepEqual(r.who, [{ by: "john@acme.co.uk", n: 2 }, { by: "sarah@acme.co.uk", n: 1 }, { by: "sales@acme.co.uk", n: 1 }]);
  assert.deepEqual(r.weekdays, [3, 2, 2, 1, 0, 0, 0]);
  const weeks = Object.fromEntries(r.weeks.filter((w) => w.n).map((w) => [new Date(w.start).toISOString().slice(0, 10), w.n]));
  assert.deepEqual(weeks, { "2026-11-02": 4, "2026-11-16": 2, "2026-11-30": 2 });
  assert.equal(r.weeks.length, 14);
  assert.ok(r.filesKnown);
});

test("Report: why each one matched, and what was left out", () => {
  const { a } = run(fromCsv(FIXTURE));
  const why = Object.fromEntries(a.threads.map((t) => [t.key, t.why]));
  assert.equal(why.c14, "a .step file attached");
  assert.equal(why.c1, "“rfq” in the subject");
  assert.equal(why.c5, ""); // a spreadsheet isn't an engineering request
  assert.equal(why.c6, ""); // internal
  assert.equal(why.c7, ""); // we wrote first
  assert.equal(why.c12, ""); // automatic reply
  assert.equal(a.threads.find((t) => t.key === "c13"), undefined); // junk
  assert.equal(a.threads.find((t) => t.key === "c11"), undefined); // older than 90 days
  assert.deepEqual(others(a).map((t) => t.key).sort(), ["c12", "c5"]);
});

test("Report: unticking and ticking changes the numbers", () => {
  const { a, picked } = run(fromCsv(FIXTURE));
  picked.delete("c4");
  picked.add("c5");
  const r = report(a, picked);
  assert.equal(r.requests, 8);
  assert.equal(r.replied, 3);
  assert.equal(r.medianHours, 2);
  assert.equal(r.never, 4);
});

test("Report: the wholesale profile counts different words", () => {
  const { r, a } = run(fromCsv(FIXTURE), "wholesale");
  const why = Object.fromEntries(a.threads.filter((t) => t.why).map((t) => [t.key, t.why]));
  assert.deepEqual(Object.keys(why).sort(), ["c1", "c10", "c2", "c3", "c4", "c5", "c8"]);
  assert.equal(why.c5, "a .xlsx file attached"); // an order sheet
  assert.equal(why.c1, "a .pdf file attached");
  assert.equal(r.requests, 7);
});

test("Report: no thread ids, so threads are joined on subject and the other side", () => {
  const msgs = fromCsv(FIXTURE).map((m) => ({ ...m, thread: "" }));
  const { r } = run(msgs);
  assert.equal(r.requests, 8);
  assert.equal(r.medianHours, 10);
  assert.equal(normSubject("RE: Fw: [EXT] RFQ:  bracket"), "rfq: bracket");
});

test("Report: no folder column, so what we sent is worked out from our own domain", () => {
  const msgs = fromCsv(FIXTURE).filter((m) => m.dir !== "skip").map((m) => ({ ...m, dir: "", from: m.dir === "out" ? m.by || "quotes@acme.co.uk" : `someone@${m.from}`, to: m.dir === "out" ? `buyer@${m.to}` : "quotes@acme.co.uk" }));
  const { r, a } = run(msgs);
  assert.deepEqual(a.own, ["acme.co.uk"]);
  assert.equal(r.requests, 8);
  assert.equal(r.medianHours, 10);
});

test("Report: the same email twice counts once", () => {
  const msgs = fromCsv(FIXTURE);
  const { r } = run([...msgs, ...msgs]);
  assert.equal(r.requests, 8);
  assert.equal(r.quotes.sent, 2);
});

test("Report: durations read plainly", () => {
  assert.equal(duration(0.25), "15 min");
  assert.equal(duration(1), "1 hour");
  assert.equal(duration(10), "10 hours");
  assert.equal(duration(2.46), "2.5 hours");
  assert.equal(duration(96), "4 days");
  assert.equal(duration(NaN), "None yet");
});

test("Request Book rows come from the picked threads", () => {
  const { a, picked } = run(fromCsv(FIXTURE));
  const rows = bookRows(a, picked);
  const c1 = rows.find((x) => x.request === "RFQ: bracket, 200 off");
  assert.equal(c1.customer, "buyer.com");
  assert.equal(c1.replied - c1.received, 2 * H);
  assert.equal(c1.quoted, Date.UTC(2026, 10, 4, 10));
  assert.equal(c1.chased, undefined);
});

// ---------------------------------------------------------------- the same mail as .mbox and .eml

function rfc(t) { return new Date(t).toUTCString().replace("GMT", "+0000"); }
function toMbox(msgs) {
  const first = new Map();
  let n = 0;
  return msgs.map((m) => {
    const id = `<m${++n}@test>`;
    const root = first.get(m.thread);
    if (!root) first.set(m.thread, id);
    const from = m.dir === "out" ? m.by || "quotes@acme.co.uk" : `"Buyer" <someone@${m.from}>`;
    const to = m.dir === "out" ? `buyer@${m.to}` : "Quotes <quotes@acme.co.uk>";
    const head = [
      `From someone@x ${new Date(m.t).toUTCString()}`,
      `Message-ID: ${id}`,
      ...(root ? [`In-Reply-To: ${root}`, `References: ${root}`] : []),
      ...(m.dir === "skip" ? ["X-Gmail-Labels: Spam"] : []),
      `From: ${from}`,
      `To: ${to}`,
      `Subject: ${m.subject}`,
      `Date: ${rfc(m.t)}`,
      "MIME-Version: 1.0",
    ];
    if (!m.files.length) return [...head, "Content-Type: text/plain", "", "Hello.", "From the team, a line that starts with From inside the body.", ""].join("\n");
    const parts = m.files.map((f) => `--b1\nContent-Type: application/octet-stream;\n name="${f}"\nContent-Disposition: attachment;\n filename="${f}"\nContent-Transfer-Encoding: base64\n\nAAAA\n`).join("");
    return [...head, 'Content-Type: multipart/mixed; boundary="b1"', "", "--b1", "Content-Type: text/plain", "", "See attached.", parts + "--b1--", ""].join("\n");
  }).join("\n");
}

test("mbox: the fixture as a mailbox gives the same report, read in small chunks", () => {
  const text = toMbox(fromCsv(FIXTURE));
  const reader = new MboxReader();
  for (let i = 0; i < text.length; i += 97) reader.push(text.slice(i, i + 97));
  const msgs = reader.end();
  assert.equal(msgs.length, 20);
  assert.deepEqual(msgs[0].files, ["drawing.pdf", "part.step"]);
  assert.equal(msgs[0].from, "someone@buyer.com");
  const { r, a } = run(msgs);
  assert.deepEqual(a.own, ["acme.co.uk"]);
  assert.equal(r.requests, 8);
  assert.equal(r.counted, 7);
  assert.equal(r.medianHours, 10);
  assert.equal(r.never, 3);
  assert.deepEqual(r.quotes, { sent: 2, theyReplied: 1, chased: 0, quiet: 1, recent: 0 });
  assert.deepEqual(r.weekdays, [3, 2, 2, 1, 0, 0, 0]);
});

test("mbox: Gmail's thread id and labels are used when they're there", () => {
  const text = [
    "From 1@xxx Mon Nov 02 09:00:00 +0000 2026",
    "X-GM-THRID: 1717",
    "X-Gmail-Labels: Inbox,Important",
    "From: a@buyer.com",
    "To: me@acme.co.uk",
    "Subject: RFQ",
    "Date: Mon, 2 Nov 2026 09:00:00 +0000",
    "",
    "body",
    "",
    "From 2@xxx Mon Nov 02 10:00:00 +0000 2026",
    "X-GM-THRID: 1717",
    "X-Gmail-Labels: Sent",
    "From: me@acme.co.uk",
    "To: a@buyer.com",
    "Subject: Different subject",
    "Date: Mon, 2 Nov 2026 10:00:00 +0000",
    "",
    "body",
  ].join("\r\n");
  const r = new MboxReader();
  r.push(text);
  const msgs = r.end();
  assert.deepEqual(msgs.map((m) => [m.thread, m.dir]), [["1717", "in"], ["1717", "out"]]);
});

test("eml: encoded subject, folded headers and an encoded attachment name", () => {
  const m = parseEml([
    "Received: from x",
    "\tby y",
    "From: =?UTF-8?B?Sm9zw6k=?= <jose@buyer.com>",
    "To: quotes@acme.co.uk, other@acme.co.uk",
    "Subject: =?UTF-8?Q?Pre=C3=A7o_for?=",
    " =?UTF-8?Q?_brackets?=",
    "Date: Tue, 3 Nov 2026 16:00:00 +0000",
    'Content-Type: multipart/mixed; boundary="zz"',
    "",
    "--zz",
    "Content-Type: text/plain",
    "",
    "Hi",
    "--zz",
    'Content-Type: application/pdf; name="=?UTF-8?B?ZHJhd2luZyByZXYgQy5wZGY=?="',
    "Content-Disposition: attachment; filename*=UTF-8''drawing%20rev%20C.pdf",
    "",
    "AAAA",
    "--zz",
    "Content-Type: image/png; name=logo.png",
    "Content-Disposition: inline; filename=logo.png",
    "",
    "AAAA",
    "--zz--",
  ].join("\r\n"));
  assert.equal(m.subject, "Preço for brackets");
  assert.equal(m.from, "jose@buyer.com");
  assert.equal(m.to, "quotes@acme.co.uk");
  assert.equal(m.t, Date.UTC(2026, 10, 3, 16));
  assert.deepEqual(m.files, ["drawing rev C.pdf"]);
  assert.ok(m.attach);
  assert.equal(decodeWords("=?iso-8859-1?Q?caf=E9?="), "café");
  assert.equal(addrOf('"Smith, Jo" <Jo@Firm.co.uk>'), "jo@firm.co.uk");
});

// ---------------------------------------------------------------- niches

test("Niche: ?for= is read safely and passed on", () => {
  assert.equal(nicheKey("engineering"), "engineering");
  assert.equal(nicheKey("<script>"), "general");
  assert.equal(nicheKey(null), "general");
  assert.equal(forQuery("wholesale"), "?for=wholesale");
  assert.equal(forQuery("general"), "");
  const re = wordsRe(NICHES.engineering.keywords);
  assert.ok(re.test("Drawing Rev C"));
  assert.ok(!re.test("Review of the week"));
  assert.ok(!re.test("Report on the pond")); // "po" only as a word
  assert.ok(re.test("Purchase  order 12"));
});

test("Example data builds a report for every trade", () => {
  for (const k of ["engineering", "wholesale", "general"]) {
    const { r } = run(exampleMsgs(k, Date.UTC(2026, 11, 1, 12)), k);
    assert.ok(r.requests > 60, `${k}: ${r.requests}`);
    assert.ok(r.never > 0 && r.quotes.sent > 0);
  }
});

// ---------------------------------------------------------------- Gmail script, on mocks

function mockGoogle({ threads, me = "me@acme.co.uk", slow = 0 }) {
  let clock = Date.UTC(2026, 11, 1, 12);
  const sheet = { rows: [["header"]], formats: [] };
  const triggers = [];
  const store = new Map();
  const msg = (t, from, subject, files = [], draft = false) => ({
    getDate: () => new Date(t), getFrom: () => from, getTo: () => "Quotes <quotes@acme.co.uk>", getSubject: () => subject,
    isDraft: () => draft, getAttachments: () => files.map((n) => ({ getName: () => n })),
  });
  const ts = threads.map((list, i) => ({ getId: () => `t${i}`, getMessages: () => list.map((x) => msg(...x)) }));
  const d = {
    now: () => clock,
    session: { getEffectiveUser: () => ({ getEmail: () => me }) },
    gmail: { getAliases: () => [], search: (q, start, max) => { clock += slow; d.lastQuery = q; return ts.slice(start, start + max); } },
    sheets: {
      create: () => ({ getId: () => "sheet1", getUrl: () => "https://docs.google.com/x", getSheets: () => [sheetApi] }),
      openById: () => ({ getSheets: () => [sheetApi] }),
    },
    props: { getUserProperties: () => ({ getProperty: (k) => store.get(k) ?? null, setProperty: (k, v) => store.set(k, v), deleteProperty: (k) => store.delete(k) }) },
    triggers: {
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: (t) => triggers.splice(triggers.indexOf(t), 1),
      newTrigger: (fn) => ({ timeBased: () => ({ after: () => ({ create: () => triggers.push({ getHandlerFunction: () => fn }) }) }) }),
    },
  };
  const sheetApi = {
    getLastRow: () => sheet.rows.length,
    getRange: (r, c, n, w) => ({ setNumberFormat: (f) => sheet.formats.push(f), setValues: (v) => { assert.equal(v.length, n); v.forEach((row) => assert.equal(row.length, w)); if (r === 1) sheet.rows[0] = v[0]; else sheet.rows.push(...v); } }),
  };
  return { d, sheet, triggers };
}

test("Gmail script: writes one row per email from the last 90 days, skips drafts, marks what you sent", () => {
  const now = Date.UTC(2026, 11, 1, 12);
  const { d, sheet, triggers } = mockGoogle({
    threads: [
      [[now - 5 * 86400000, "Buyer <a@buyer.com>", "RFQ: brackets", ["drawing.pdf", "part.step"]], [now - 4 * 86400000, "Me <me@acme.co.uk>", "RE: RFQ: brackets", ["quote.pdf"]], [now - 4 * 86400000, "Me <me@acme.co.uk>", "draft", [], true]],
      [[now - 100 * 86400000, "old@old.com", "RFQ old"], [now - 2 * 86400000, "old@old.com", "=HYPERLINK(\"x\")"]],
    ],
  });
  const app = reportEngine(REPORT_SETTINGS, d);
  const out = app.setup();
  assert.match(out, /^Finished: 3 emails/);
  assert.match(d.lastQuery, /^after:2026\/9\/2 -in:chats$/);
  assert.deepEqual(sheet.rows[0], REPORT_SETTINGS.cols);
  assert.equal(sheet.rows.length, 4);
  assert.deepEqual(sheet.rows[1].slice(1), ["inbox", "buyer.com", "acme.co.uk", "RFQ: brackets", "t0", "1", "drawing.pdf; part.step", ""]);
  assert.deepEqual(sheet.rows[2].slice(1, 3), ["sent", "acme.co.uk"]);
  assert.equal(sheet.rows[2][8], "me@acme.co.uk");
  assert.ok(sheet.formats.every((f) => f === "@")); // plain text, so the =HYPERLINK subject stays words
  assert.equal(triggers.length, 0);
  // The sheet it writes reads straight back in.
  const csv = sheet.rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const back = fromCsv(csv);
  assert.equal(back.length, 3);
  assert.equal(back[1].dir, "out");
});

test("Gmail script: a big mailbox carries on by itself and finishes", () => {
  const now = Date.UTC(2026, 11, 1, 12);
  const threads = Array.from({ length: 220 }, (_, i) => [[now - (i % 80) * 86400000, `x@c${i}.com`, `RFQ ${i}`]]);
  const { d, sheet, triggers } = mockGoogle({ threads, slow: 200000 });
  const app = reportEngine(REPORT_SETTINGS, d);
  assert.match(app.setup(), /carries on by itself/);
  assert.equal(triggers.length, 1);
  assert.match(app.run(), /carries on by itself/);
  assert.match(app.run(), /^Finished: 220 emails/);
  assert.equal(triggers.length, 0);
  assert.equal(sheet.rows.length, 221);
});

test("Gmail script: the pasted script is valid JavaScript", () => {
  const src = gmailReportScript();
  assert.doesNotThrow(() => new vm.Script(src));
  assert.match(src, /function setup\(\)/);
});

// ---------------------------------------------------------------- Outlook flow and prompts

test("Outlook flow: the row expression writes the same nine columns, in order", () => {
  const row = PA_REPORT.row;
  const opens = (row.match(/\(/g) || []).length;
  const closes = (row.match(/\)/g) || []).length;
  assert.equal(opens, closes);
  // Eight separators for nine columns: each ',' literal is one, the ',,' (no attachment names) is two.
  assert.equal((row.match(/','/g) || []).length + 2 * (row.match(/',,'/g) || []).length, 8);
  assert.match(PA_REPORT.next, /graph\.microsoft\.com\/v1\.0\/me\/messages\?\$top=250/);
  assert.equal(outlookGuide().parts.length, 3);
});

test("Prompts name the niche's words and the HBR line", () => {
  for (const k of ["engineering", "wholesale", "general"]) {
    const p = aiPrompt(NICHES[k]);
    assert.ok(p.includes(NICHES[k].keywords[0]));
    assert.match(p, /Short Life of Online Sales Leads/);
    assert.ok(mailboxPrompt(NICHES[k]).includes(NICHES[k].requests));
  }
});

// ---------------------------------------------------------------- the Request Book

function unzip(bytes) {
  const files = {};
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  while (v.getUint32(at, true) === 0x04034b50) {
    const crc = v.getUint32(at + 14, true);
    const size = v.getUint32(at + 18, true);
    const nameLen = v.getUint16(at + 26, true);
    const name = new TextDecoder().decode(bytes.slice(at + 30, at + 30 + nameLen));
    const data = bytes.slice(at + 30 + nameLen, at + 30 + nameLen + size);
    assert.equal(crc32(data), crc, `${name} crc`);
    assert.equal(zlib.crc32(data), crc);
    files[name] = new TextDecoder().decode(data);
    at += 30 + nameLen + size;
  }
  assert.equal(v.getUint32(bytes.length - 22, true), 0x06054b50);
  return files;
}

test("Request Book: a valid zip with both sheets, formulas and escaped text", () => {
  const rows = [{ request: 'RFQ <brackets> & "shafts"', customer: "=cmd|' /C calc'!A0", received: Date.UTC(2026, 10, 2, 9), replied: Date.UTC(2026, 10, 2, 11), outcome: "Won", value: 1200 }];
  const files = unzip(bookXlsx(rows));
  assert.deepEqual(Object.keys(files).sort(), ["[Content_Types].xml", "_rels/.rels", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml"]);
  const s1 = files["xl/worksheets/sheet1.xml"];
  assert.ok(s1.includes("RFQ &lt;brackets&gt; &amp; &quot;shafts&quot;"));
  assert.ok(s1.includes('t="inlineStr"'));
  assert.ok(!s1.includes("<f>=cmd")); // text, never a formula
  assert.ok(s1.includes(`<v>${serial(Date.UTC(2026, 10, 2, 9))}</v>`));
  assert.ok(s1.includes("<f>IF(C2=&quot;&quot;,&quot;&quot;,IF(D2=&quot;&quot;,TODAY()-C2,D2-C2))</f>"));
  assert.ok(s1.includes('<formula1>"Won,Lost"</formula1>'));
  const s2 = files["xl/worksheets/sheet2.xml"];
  assert.ok(s2.includes("Win rate"));
  assert.ok(s2.includes("<f>IFERROR(B7/(B7+B8),&quot;&quot;)</f>"));
  for (const [name, xml] of Object.entries(files)) assert.match(xml, /^<\?xml/, name);
  assert.equal(serial(new Date(2026, 0, 1).getTime()), 46023);
});

test("Request Book: the CSV quotes cells and defuses formulas", () => {
  const csv = bookCsv([{ request: "Order, urgent", customer: "=1+1", received: new Date(2026, 10, 2).getTime() }]);
  assert.equal(csv.split("\r\n")[1], `"Order, urgent",'=1+1,02/11/2026,,,,,,,`);
});

// ---------------------------------------------------------------- house rules

const NEW = ["src/lib/free", "src/app/free", "src/app/request-report", "src/app/request-book", "src/app/document-reader", "src/app/reply-kit", "src/components/free-kit.tsx"];
function files(p) {
  const full = join(process.cwd(), p);
  return statSync(full).isDirectory() ? readdirSync(full).flatMap((f) => files(join(p, f))) : [p];
}

test("No em or en dashes anywhere in the free tools", () => {
  for (const f of NEW.flatMap(files)) {
    const text = readFileSync(f, "utf8");
    assert.ok(!/[\u2013\u2014]/.test(text), `${f} has a dash`);
  }
});

test("No network calls with anyone's data: fetch only in the document reader, to the AI they chose", () => {
  for (const f of NEW.flatMap(files)) {
    const text = readFileSync(f, "utf8");
    assert.ok(!/XMLHttpRequest|sendBeacon|new WebSocket|EventSource|localStorage|sessionStorage|indexedDB|document\.cookie/.test(text), `${f} stores or sends`);
    const calls = text.match(/\bfetch\(/g) || [];
    if (f.includes("document-reader")) continue;
    assert.equal(calls.length, 0, `${f} calls fetch`);
  }
  const reader = NEW.filter((p) => p.includes("document-reader")).flatMap(files).map((f) => readFileSync(f, "utf8")).join("\n");
  const urls = Array.from(reader.matchAll(/fetch\(\s*"([^"]+)"/g)).map((m) => m[1]);
  assert.deepEqual(urls.sort(), ["https://api.anthropic.com/v1/messages", "https://api.openai.com/v1/chat/completions"]);
});
