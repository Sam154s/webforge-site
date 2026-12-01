"use client";

// The Request Book: a spreadsheet made in the browser, blank or filled from the same email file the Request Report
// reads, plus the Outlook and Gmail set-up to colour-code requests. Nothing is uploaded or kept.
import { useMemo, useRef, useState } from "react";
import { GuideSteps, NichePicker, Num, save, useNiche } from "@/components/free-kit";
import { mappingOk, rowsToMsgs, type Msg } from "@/lib/free/mail";
import { NICHES, forQuery, type Niche } from "@/lib/free/niche";
import { readFile } from "@/lib/free/read";
import { analyse, bookRows } from "@/lib/free/report";
import type { SourceGuide } from "@/lib/free/sources";
import { bookCsv, bookXlsx, type BookRow } from "@/lib/free/xlsx";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function gmailQuery(n: Niche): string {
  return `subject:(${n.keywords.filter((k) => k.length > 2).slice(0, 10).map((k) => (k.includes(" ") ? `"${k}"` : k)).join(" OR ")})`;
}

function guides(n: Niche): { outlook: SourceGuide; gmail: SourceGuide } {
  return {
    outlook: {
      title: "Outlook categories",
      lede: "",
      parts: [{
        h: "Colour-code every request",
        steps: [
          { text: "In Outlook, right-click any email and choose *Categorize*, then *All categories* (in the new Outlook, *Manage categories*). Make five: New request, Quoted, Chased, Won and Lost, each a different colour." },
          { text: `Make a rule so new ${n.requests} are marked as they land: *Settings*, *Mail*, *Rules*, *Add new rule*. Condition *Subject includes* these words, one at a time. Action *Categorize*, *New request*.`, vals: [{ label: "Subject includes", value: n.keywords.filter((k) => k.length > 2).join("\n") }] },
          { text: "As you work, change the category: Quoted when you send a price, Chased when you follow up, Won or Lost when you hear." },
          { text: "To see what’s waiting, type this in the search box at the top.", vals: [{ label: "Search", value: "category:Quoted" }] },
          { text: "Once a week, copy any that moved into the Request Book so the win rate stays right." },
        ],
      }],
      facts: [],
    },
    gmail: {
      title: "Gmail labels",
      lede: "",
      parts: [{
        h: "Label every request",
        steps: [
          { text: "In Gmail, paste this in the search box, then open the search options (the sliders icon) and press *Create filter*.", vals: [{ label: "Search", value: gmailQuery(n) }] },
          { text: "Tick *Apply the label*, make a new label called Requests, and tick *Also apply filter to matching conversations*. Press *Create filter*." },
          { text: "Make four more labels for where each one stands: Quoted, Chased, Won and Lost. Move a request along as it changes." },
        ],
      }],
      facts: [],
    },
  };
}

export function Tool() {
  const [niche, setNiche] = useNiche();
  const n = NICHES[niche];
  const [rows, setRows] = useState<BookRow[]>([]);
  const [status, setStatus] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const g = useMemo(() => guides(n), [n]);

  async function fill(list: FileList | null) {
    if (!list || !list.length) return;
    try {
      const msgs: Msg[] = [];
      for (const f of Array.from(list)) {
        const got = await readFile(f, setStatus);
        if (got.msgs) msgs.push(...got.msgs);
        if (got.csv) {
          if (!mappingOk(got.csv.mapping)) { setStatus("That CSV needs its columns matching. Use the Request Report, then download the book from there."); return; }
          msgs.push(...rowsToMsgs(got.csv.rows, got.csv.mapping).msgs);
        }
      }
      const a = analyse(msgs, n);
      const picked = new Set(a.threads.filter((t) => t.why).map((t) => t.key));
      const r = bookRows(a, picked);
      setRows(r);
      setStatus(r.length ? `${r.length} ${n.requests} ready to go in. Download below.` : `No ${n.requests} found in that file.`);
    } catch {
      setStatus("That file couldn’t be read.");
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="ft-tool">
      <section className="qb-card" aria-labelledby="rb-1">
        <h3 id="rb-1" className="qb-card-h"><Num n={1} />Download it</h3>
        <p className="qb-card-p">One row per {n.request}: customer, received, replied, quoted, chased, won or lost, and value. Days waiting and your win rate work themselves out. Opens in Excel, Google Sheets or Numbers.</p>
        <NichePicker value={niche} set={setNiche} />
        <div className="qb-act">
          <button type="button" className="qb-btn" onClick={() => save("request-book.xlsx", bookXlsx(rows), XLSX)}>Download the Request Book{rows.length ? ` (${rows.length} filled in)` : ""}</button>
          <button type="button" className="qb-link" onClick={() => save("request-book.csv", bookCsv(rows), "text/csv")}>Or as a CSV</button>
        </div>
        <div className="qb-sub">
          <p className="qb-sub-h">Fill it from your inbox <em>optional</em></p>
          <p className="qb-help">Drop the same email file the <a href={`/request-report${forQuery(niche)}`}>Request Report</a> uses and the book starts with your last 90 days in it. It&rsquo;s read on this computer only. To check each match first, use the report and download the book from there.</p>
          <label className="ft-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); fill(e.dataTransfer.files); }}>
            <input ref={input} type="file" multiple className="sr-only" onChange={(e) => fill(e.target.files)} />
            <span className="ft-drop-t"><b>Choose a file</b> or drop it here</span>
            <span className="ft-drop-s">.csv, .mbox or .eml</span>
          </label>
          <p className="qb-saved" role="status" aria-live="polite">{status}</p>
        </div>
      </section>

      <section className="qb-card" aria-labelledby="rb-2">
        <h3 id="rb-2" className="qb-card-h"><Num n={2} />Mark them in your inbox</h3>
        <p className="qb-card-p">So you can see where each {n.request} stands without opening the spreadsheet.</p>
        <div className="ft-cols">
          <div><p className="qb-sub-h">{g.outlook.title}</p><GuideSteps g={g.outlook} id="rb-o" /></div>
          <div><p className="qb-sub-h">{g.gmail.title}</p><GuideSteps g={g.gmail} id="rb-g" /></div>
        </div>
      </section>
    </div>
  );
}
