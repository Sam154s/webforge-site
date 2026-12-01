"use client";

// Parts shared by the free tools: numbered balloons, copy boxes, step-by-step guides, the niche picker and a file
// save. Same look as the quote form builder (its form.css), so the tools read as one set. Nothing here sends data.
import { useEffect, useRef, useState } from "react";
import type { Val } from "@/app/quote-form/guides";
import { NICHE_KEYS, NICHES, nicheKey, type NicheKey } from "@/lib/free/niche";
import type { SourceGuide } from "@/lib/free/sources";

export function Num({ n }: { n: number | string }) { return <span className="qb-num" aria-hidden>{n}</span>; }

export function inlineJsx(text: string) {
  const out: React.ReactNode[] = [];
  const re = /\[([^\]]+)\]\(((?:https:\/\/|\/)[^\s)]+)\)|\*([^*]+)\*/g;
  let at = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > at) out.push(text.slice(at, m.index));
    out.push(m[1] ? <a key={m.index} href={m[2]} {...(m[2].startsWith("https") && { target: "_blank", rel: "noopener noreferrer" })}>{m[1]}</a> : <b key={m.index}>{m[3]}</b>);
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

export function Value({ v, id }: { v: Val; id: string }) {
  const [state, setState] = useState<"" | "ok" | "sel">("");
  const pre = useRef<HTMLPreElement>(null);
  function copy() {
    const done = (s: "ok" | "sel") => { setState(s); window.setTimeout(() => setState(""), 1800); };
    const select = () => {
      const sel = window.getSelection();
      if (sel && pre.current) { const rg = document.createRange(); rg.selectNodeContents(pre.current); sel.removeAllRanges(); sel.addRange(rg); }
      done("sel");
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(v.value).then(() => done("ok"), select);
    else select();
  }
  return (
    <div className="qb-val">
      <div className="qb-val-h">
        <span id={`${id}-l`}>{v.label}</span>
        <button type="button" className={`qb-copy${state === "ok" ? " ok" : ""}`} onClick={copy} aria-describedby={`${id}-l`}>{state === "ok" ? "Copied" : state === "sel" ? "Press Ctrl+C" : "Copy"}</button>
      </div>
      <pre ref={pre} className={`qb-val-v${v.code ? " code" : ""}${v.big ? " big" : ""}`} tabIndex={0}>{v.value}</pre>
    </div>
  );
}

export function GuideSteps({ g, id }: { g: SourceGuide; id: string }) {
  return (
    <div className="ft-guide">
      {g.parts.map((p, pi) => (
        <div key={p.h} className="qb-gpart">
          <h4 className="qb-gpart-h">{p.h}</h4>
          {p.p && <p className="qb-help">{p.p}</p>}
          <ol className="qb-gsteps">
            {p.steps.map((st, i) => (
              <li key={i}>
                <Num n={i + 1} />
                <div className="qb-gstep">
                  <p>{inlineJsx(st.text)}</p>
                  {(st.vals ?? []).map((v, vi) => <Value key={vi} v={v} id={`${id}-${pi}-${i}-${vi}`} />)}
                </div>
              </li>
            ))}
          </ol>
        </div>
      ))}
      {g.facts.length > 0 && (
        <aside className="qb-facts">
          <p className="qb-add-h">Good to know</p>
          <ul>{g.facts.map((f) => <li key={f}>{inlineJsx(f)}</li>)}</ul>
        </aside>
      )}
    </div>
  );
}

// The niche comes from ?for= on the link, and the picker changes it in place (and in the address bar, so a
// shared link keeps it). Read after mount, so the static page needs no server work.
export function useNiche(): [NicheKey, (k: NicheKey) => void] {
  const [k, setK] = useState<NicheKey>("general");
  useEffect(() => { setK(nicheKey(new URLSearchParams(window.location.search).get("for"))); }, []);
  function set(next: NicheKey) {
    setK(next);
    try {
      const u = new URL(window.location.href);
      if (next === "general") u.searchParams.delete("for"); else u.searchParams.set("for", next);
      window.history.replaceState(null, "", u.pathname + u.search + u.hash);
    } catch { /* address bar left as it was */ }
  }
  return [k, set];
}

export function NichePicker({ value, set, label = "Your trade" }: { value: NicheKey; set: (k: NicheKey) => void; label?: string }) {
  return (
    <fieldset className="qb-seg ft-niche">
      <legend>{label}</legend>
      {NICHE_KEYS.map((k) => (
        <label key={k} className={value === k ? "on" : undefined}>
          <input type="radio" name="ft-niche" value={k} checked={value === k} onChange={() => set(k)} />
          {NICHES[k].name}
        </label>
      ))}
    </fieldset>
  );
}

export function save(name: string, data: string | Uint8Array, type: string) {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
