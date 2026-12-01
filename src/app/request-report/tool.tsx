"use client";

// The Request Report, run entirely in the browser. Files are read with the File API and parsed here; nothing is
// uploaded, stored or tracked. Closing the tab forgets everything.
import { useEffect, useMemo, useRef, useState } from "react";
import { GuideSteps, NichePicker, Num, save, useNiche, Value } from "@/components/free-kit";
import { exampleMsgs, EXAMPLE_OWN } from "@/lib/free/example";
import { FIELDS, mappingOk, rowsToMsgs, type Field, type Mapping, type Msg } from "@/lib/free/mail";
import { readFile, type Pending } from "@/lib/free/read";
import { NICHES } from "@/lib/free/niche";
import { analyse, bookRows, guessOwn, others, report, type Thread } from "@/lib/free/report";
import { aiPrompt, gmailGuide, mailboxPrompt, outlookGuide } from "@/lib/free/sources";
import { bookXlsx } from "@/lib/free/xlsx";
import { ReportSheet } from "./sheet";

type Way = "outlook" | "gmail" | "other" | "ai";
const WAYS: [Way, string][] = [["outlook", "Outlook"], ["gmail", "Gmail"], ["other", "Something else"], ["ai", "Your own AI"]];

// ---------------------------------------------------------------- 2. get your data

function GetData({ niche }: { niche: ReturnType<typeof useNiche>[0] }) {
  const [way, setWay] = useState<Way>("outlook");
  const outlook = useMemo(outlookGuide, []);
  const gmail = useMemo(gmailGuide, []);
  const n = NICHES[niche];
  return (
    <section className="qb-card" aria-labelledby="rr-get-h">
      <h3 id="rr-get-h" className="qb-card-h"><Num n={2} />Get your email data</h3>
      <p className="qb-card-p">Dates, subjects and who it was from. Never the words inside an email.</p>
      <fieldset className="qb-seg qb-plat">
        <legend className="sr-only">Your email</legend>
        {WAYS.map(([k, label]) => (
          <label key={k} className={way === k ? "on" : undefined}>
            <input type="radio" name="rr-way" value={k} checked={way === k} onChange={() => setWay(k)} />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="qb-sub">
        {way === "outlook" && <><p className="qb-sub-h">{outlook.title}</p><p className="qb-help">{outlook.lede}</p><GuideSteps g={outlook} id="rr-o" /></>}
        {way === "gmail" && <><p className="qb-sub-h">{gmail.title}</p><p className="qb-help">{gmail.lede}</p><GuideSteps g={gmail} id="rr-g" /></>}
        {way === "other" && (
          <>
            <p className="qb-sub-h">Any other email</p>
            <ol className="qb-gsteps">
              <li><Num n={1} /><div className="qb-gstep"><p><b>Gmail, the long way:</b> <a href="https://takeout.google.com" target="_blank" rel="noopener noreferrer">Google Takeout</a>, tick only Mail, and you get an .mbox file.</p></div></li>
              <li><Num n={2} /><div className="qb-gstep"><p><b>Apple Mail:</b> select your Inbox, then <b>Mailbox</b>, <b>Export Mailbox</b>. Do the same for Sent. Each gives a folder with a file called mbox inside.</p></div></li>
              <li><Num n={3} /><div className="qb-gstep"><p><b>Thunderbird:</b> the free ImportExportTools NG add-on exports a folder as .mbox. Do Inbox and Sent.</p></div></li>
              <li><Num n={4} /><div className="qb-gstep"><p><b>Single emails:</b> drag them out of your mail app as .eml files. You can drop lots at once.</p></div></li>
              <li><Num n={5} /><div className="qb-gstep"><p><b>A spreadsheet or CSV</b> from any system: drop it in and match up the columns. It needs a date and a subject; the rest helps.</p></div></li>
            </ol>
            <p className="qb-help">Only the headers are read: date, from, to, subject, thread and attachment names. The rest of the file is skipped.</p>
          </>
        )}
        {way === "ai" && (
          <>
            <p className="qb-sub-h">Run it on your own AI</p>
            <p className="qb-help">Get the file from Outlook or Gmail first, then paste this into Copilot, ChatGPT, Claude or Gemini with the file attached. It gives you the same report. Your data goes to the AI you choose, under your own account, so check your firm is happy with that.</p>
            <Value v={{ label: "Prompt, with your file attached", value: aiPrompt(n), big: true }} id="rr-ai1" />
            <p className="qb-help ft-gap">No file? Copilot in Outlook and Gemini in Gmail can look at your mailbox directly. It&rsquo;s rougher: they often see only some of your emails.</p>
            <Value v={{ label: "Prompt for Copilot in Outlook or Gemini in Gmail", value: mailboxPrompt(n), big: true }} id="rr-ai2" />
          </>
        )}
      </div>
      <p className="qb-error ft-fallback">Locked down, or short of time? We&rsquo;ll run it with you on a 20-minute screen share. <a href="/start">Book it</a></p>
    </section>
  );
}

// ---------------------------------------------------------------- 3. drop the file

function Drop({ onMsgs, onExample, source }: { onMsgs: (m: Msg[], source: string) => void; onExample: () => void; source: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);

  async function take(list: FileList | null) {
    if (!list || !list.length) return;
    setBusy(true);
    setPending(null);
    const msgs: Msg[] = [];
    let csv: Pending | null = null;
    let label = list.length === 1 ? list[0].name : `${list.length} files`;
    try {
      for (const f of Array.from(list)) {
        const got = await readFile(f, setStatus);
        if (got.msgs) msgs.push(...got.msgs);
        if (got.csv) { csv = got.csv; label = f.name; }
      }
      if (csv && !msgs.length) {
        if (mappingOk(csv.mapping)) {
          const { msgs: m, bad } = rowsToMsgs(csv.rows, csv.mapping);
          setStatus(`Read ${m.length.toLocaleString("en-GB")} emails from ${label}.${bad ? ` ${bad} rows had no date we could read.` : ""}`);
          onMsgs(m, label);
        } else {
          setPending(csv);
          setStatus("Match up the columns below.");
        }
      } else {
        setStatus(msgs.length ? `Read ${msgs.length.toLocaleString("en-GB")} emails from ${label}.` : "No emails found in that. Is it the right file?");
        if (msgs.length) onMsgs(msgs, label);
      }
    } catch {
      setStatus("That file couldn’t be read. Try another, or the screen share.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <section className="qb-card" aria-labelledby="rr-drop-h">
      <h3 id="rr-drop-h" className="qb-card-h"><Num n={3} />Drop your file here</h3>
      <p className="qb-card-p">.csv, .mbox or .eml. It&rsquo;s read on this computer. Nothing is uploaded.</p>
      <label
        className={`ft-drop${over ? " over" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}
      >
        <input ref={input} type="file" multiple className="sr-only" onChange={(e) => take(e.target.files)} />
        <span className="ft-drop-k" aria-hidden>
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M4 15v4h16v-4" /></svg>
        </span>
        <span className="ft-drop-t"><b>Choose a file</b> or drop it here</span>
        <span className="ft-drop-s">{busy ? "Reading..." : source ? `Using ${source}` : "Your email data from step 2"}</span>
      </label>
      <p className="qb-saved" role="status" aria-live="polite">{status}</p>
      {pending && <MapColumns p={pending} done={(m) => { const r = rowsToMsgs(pending.rows, m); setPending(null); setStatus(`Read ${r.msgs.length.toLocaleString("en-GB")} emails from ${pending.name}.`); onMsgs(r.msgs, pending.name); }} />}
      <div className="qb-act">
        <button type="button" className="qb-btn alt sm" onClick={onExample}>Try it with example data</button>
      </div>
    </section>
  );
}

function MapColumns({ p, done }: { p: Pending; done: (m: Mapping) => void }) {
  const [m, setM] = useState<Mapping>(p.mapping);
  return (
    <div className="qb-sub">
      <p className="qb-sub-h">Match the columns</p>
      <div className="qb-grid2">
        {FIELDS.map((f) => (
          <label key={f.key} className="qb-field">
            <span>{f.label}{f.need ? "" : <em>optional</em>}</span>
            <select value={m[f.key] ?? ""} onChange={(e) => setM({ ...m, [f.key]: e.target.value === "" ? undefined : +e.target.value } as Record<Field, number>)}>
              <option value="">{f.need ? "Choose a column" : "Not in my file"}</option>
              {p.header.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
            </select>
          </label>
        ))}
      </div>
      <p className="qb-help">No folder column? We work out which emails you sent from your own address, in step 4.</p>
      <div className="qb-act"><button type="button" className="qb-btn sm" disabled={!mappingOk(m)} onClick={() => done(m)}>Use these columns</button></div>
    </div>
  );
}

// ---------------------------------------------------------------- 4. check the matches

const SHOW = 60;
function Row({ t, on, flip }: { t: Thread; on: boolean; flip: () => void }) {
  return (
    <li>
      <label className="ft-pick">
        <input type="checkbox" checked={on} onChange={flip} />
        <span className="ft-pick-t">
          <b>{t.subject || "(no subject)"}</b>
          <span>{new Date(t.first).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · {t.party || "unknown"}{t.why ? ` · ${t.why}` : ""}</span>
        </span>
      </label>
    </li>
  );
}

function Check({ threads, extra, picked, setPicked, own, setOwn, noun }: {
  threads: Thread[]; extra: Thread[]; picked: Set<string>; setPicked: (s: Set<string>) => void; own: string; setOwn: (s: string) => void; noun: string;
}) {
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const [more, setMore] = useState(false);
  const match = (t: Thread) => !q || `${t.subject} ${t.party}`.toLowerCase().includes(q.toLowerCase());
  const flip = (k: string) => { const s = new Set(picked); if (s.has(k)) s.delete(k); else s.add(k); setPicked(s); };
  const list = threads.filter(match);
  const rest = extra.filter(match);
  const counted = threads.filter((t) => picked.has(t.key)).length + extra.filter((t) => picked.has(t.key)).length;
  return (
    <section className="qb-card" aria-labelledby="rr-check-h">
      <h3 id="rr-check-h" className="qb-card-h"><Num n={4} />Check what counts</h3>
      <p className="qb-card-p">It&rsquo;s a rough count from subject lines. Untick anything that isn&rsquo;t a real {noun}, and tick any we missed.</p>
      <div className="qb-row">
        <label className="qb-field qb-inline">
          <span>Search</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Subject or company" />
        </label>
        <label className="qb-field qb-inline">
          <span>Your own domain <em>so we know what you sent</em></span>
          <input value={own} onChange={(e) => setOwn(e.target.value)} placeholder="yourfirm.co.uk" spellCheck={false} />
        </label>
      </div>
      <p className="qb-saved ft-count" role="status" aria-live="polite"><b>{counted}</b> counted, out of {threads.length} likely and {extra.length} other conversations started by someone outside.</p>
      <ul className="qb-list ft-picks">
        {(all ? list : list.slice(0, SHOW)).map((t) => <Row key={t.key} t={t} on={picked.has(t.key)} flip={() => flip(t.key)} />)}
        {!list.length && <li className="ft-none">Nothing here{q ? " for that search" : ""}.</li>}
      </ul>
      <div className="qb-act">
        {list.length > SHOW && <button type="button" className="qb-link" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${list.length}`}</button>}
        <button type="button" className="qb-link" onClick={() => setPicked(new Set([...Array.from(picked), ...list.map((t) => t.key)]))}>Tick all</button>
        <button type="button" className="qb-link" onClick={() => { const s = new Set(picked); list.forEach((t) => s.delete(t.key)); setPicked(s); }}>Untick all</button>
        {extra.length > 0 && <button type="button" className="qb-link" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Hide" : "Show"} the {extra.length} not counted</button>}
      </div>
      {more && (
        <ul className="qb-list ft-picks">
          {rest.slice(0, 300).map((t) => <Row key={t.key} t={t} on={picked.has(t.key)} flip={() => flip(t.key)} />)}
          {rest.length > 300 && <li className="ft-none">Showing 300 of {rest.length}. Search to find the rest.</li>}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- the tool

export function Tool() {
  const [niche, setNiche] = useNiche();
  const [firm, setFirm] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [source, setSource] = useState("");
  const [own, setOwn] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const n = NICHES[niche];

  const ownList = useMemo(() => own.split(/[,\s]+/).map((x) => x.trim().toLowerCase().replace(/^@/, "")).filter(Boolean), [own]);
  const a = useMemo(() => (msgs.length ? analyse(msgs, n, ownList) : null), [msgs, n, ownList]);
  const matched = useMemo(() => (a ? a.threads.filter((t) => t.why) : []), [a]);
  const extra = useMemo(() => (a ? others(a) : []), [a]);
  useEffect(() => { setPicked(new Set(matched.map((t) => t.key))); }, [matched]);
  const r = useMemo(() => (a ? report(a, picked) : null), [a, picked]);

  function load(m: Msg[], label: string, ownGuess?: string) {
    setMsgs(m);
    setSource(label);
    setOwn(ownGuess ?? guessOwn(m).join(", "));
  }

  function book() {
    if (!a) return;
    save(`request-book${firm.trim() ? "-" + firm.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : ""}.xlsx`, bookXlsx(bookRows(a, picked)), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  }

  return (
    <div className="ft-tool">
      <section className="qb-card" aria-labelledby="rr-trade-h">
        <h3 id="rr-trade-h" className="qb-card-h"><Num n={1} />What counts as a request</h3>
        <p className="qb-card-p">This sets the words we look for in subject lines, like &ldquo;{n.example}&rdquo;.</p>
        <NichePicker value={niche} set={setNiche} />
        <label className="qb-field ft-narrow">
          <span>Your firm&rsquo;s name <em>optional, only for the top of your report</em></span>
          <input value={firm} onChange={(e) => setFirm(e.target.value)} autoComplete="organization" />
        </label>
      </section>

      <GetData niche={niche} />

      <Drop source={source} onMsgs={(m, s) => load(m, s)} onExample={() => load(exampleMsgs(niche), "Example data", EXAMPLE_OWN)} />

      {a && <Check threads={matched} extra={extra} picked={picked} setPicked={setPicked} own={own} setOwn={setOwn} noun={n.request} />}

      {a && r && (
        <section className="qb-card ft-report" aria-labelledby="rr-rep-h">
          <div className="qb-prev-bar">
            <h3 id="rr-rep-h" className="qb-card-h"><Num n={5} />Your report</h3>
            <div className="qb-act ft-act-tight">
              <button type="button" className="qb-btn sm" onClick={() => window.print()}>Print or save as PDF</button>
              <button type="button" className="qb-btn alt sm" onClick={book}>Download as a Request Book</button>
            </div>
          </div>
          <p className="qb-card-p">Only on this computer. Close the tab and it&rsquo;s gone. The Request Book is a spreadsheet of the {n.requests} you ticked, ready to keep up.</p>
          <div className="ft-sheet-wrap"><ReportSheet r={r} niche={niche} firm={firm} source={source} /></div>
        </section>
      )}
    </div>
  );
}
