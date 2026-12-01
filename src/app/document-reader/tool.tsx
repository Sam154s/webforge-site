"use client";

// The document reader: copy-ready prompts for any AI, and an optional call from this page straight to Anthropic or
// OpenAI on the visitor's own key. The key lives only in this component's memory: it is never stored, logged or sent
// anywhere but the provider they picked. The document goes from their browser to that provider and nowhere else.
import { useMemo, useState } from "react";
import { NichePicker, Num, save, useNiche, Value } from "@/components/free-kit";
import { DOCS, docPrompt, docPromptJson, parseExtracted, type DocType, type Extracted } from "@/lib/free/docs";

type Provider = "anthropic" | "openai";
const MODELS: Record<Provider, string> = { anthropic: "claude-opus-5-5", openai: "gpt-5" };

function b64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...Array.from(bytes.subarray(i, i + 0x8000)));
  return btoa(s);
}

async function ask(p: Provider, key: string, model: string, file: File, prompt: string): Promise<string> {
  const data = b64(await file.arrayBuffer());
  const type = file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/png");
  const pdf = type === "application/pdf";
  if (p === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
      body: JSON.stringify({
        model, max_tokens: 16000,
        messages: [{ role: "user", content: [pdf ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } } : { type: "image", source: { type: "base64", media_type: type, data } }, { type: "text", text: prompt }] }],
      }),
    });
    const j = await res.json();
    if (!res.ok) throw new Error(j?.error?.message || `Anthropic said ${res.status}`);
    if (j.stop_reason === "refusal") throw new Error("The model declined this document.");
    return (j.content || []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("\n");
  }
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: [pdf ? { type: "file", file: { filename: file.name, file_data: `data:application/pdf;base64,${data}` } } : { type: "image_url", image_url: { url: `data:${type};base64,${data}` } }, { type: "text", text: prompt }] }],
    }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(j?.error?.message || `OpenAI said ${res.status}`);
  return j.choices?.[0]?.message?.content ?? "";
}

function toCsv(x: Extracted): string {
  const cell = (v: string) => { const s = /^[=+\-@]/.test(v) ? `'${v}` : v; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const out = ["Field,Value", ...x.fields.map((f) => `${cell(f.field)},${cell(f.value)}`)];
  if (x.lines.length) {
    const cols = Object.keys(x.lines[0]);
    out.push("", cols.map(cell).join(","), ...x.lines.map((l) => cols.map((c) => cell(l[c] ?? "")).join(",")));
  }
  return out.join("\r\n") + "\r\n";
}

function OwnKey({ doc }: { doc: DocType }) {
  const [p, setP] = useState<Provider>("anthropic");
  const [key, setKey] = useState("");
  const [model, setModel] = useState(MODELS.anthropic);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [out, setOut] = useState<Extracted | null>(null);
  const [raw, setRaw] = useState("");

  async function go() {
    if (!file || !key.trim()) return;
    setBusy(true); setErr(""); setOut(null); setRaw("");
    try {
      const text = await ask(p, key.trim(), model.trim() || MODELS[p], file, docPromptJson(doc));
      const x = parseExtracted(text);
      if (x) setOut(x); else setRaw(text);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "That didn’t work.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="qb-card" aria-labelledby="dr-3">
      <h3 id="dr-3" className="qb-card-h"><Num n={3} />Or run it here, on your own key <span className="ft-tag">optional</span></h3>
      <p className="qb-card-p">Your document goes from this page straight to Anthropic or OpenAI, on your account. Your key stays in this tab&rsquo;s memory and is gone when you close it. It never comes to us.</p>
      <fieldset className="qb-seg">
        <legend className="sr-only">AI provider</legend>
        {(["anthropic", "openai"] as Provider[]).map((k) => (
          <label key={k} className={p === k ? "on" : undefined}>
            <input type="radio" name="dr-p" checked={p === k} onChange={() => { setP(k); setModel(MODELS[k]); }} />
            {k === "anthropic" ? "Anthropic (Claude)" : "OpenAI (ChatGPT)"}
          </label>
        ))}
      </fieldset>
      <div className="qb-grid2">
        <label className="qb-field">
          <span>Your API key</span>
          <input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} data-1p-ignore data-lpignore="true" />
        </label>
        <label className="qb-field">
          <span>Model <em>change it if yours differs</em></span>
          <input value={model} onChange={(e) => setModel(e.target.value)} spellCheck={false} />
        </label>
      </div>
      <label className="qb-field">
        <span>The document <em>PDF or a photo</em></span>
        <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp,image/gif" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <div className="qb-act">
        <button type="button" className="qb-btn" disabled={busy || !file || !key.trim()} onClick={go}>{busy ? "Reading..." : `Read the ${doc.name.toLowerCase()}`}</button>
      </div>
      <p className="qb-saved" role="status" aria-live="polite">{err && <span className="qb-bad">{err}</span>}</p>
      {out && (
        <>
          <div className="ft-out">
            <table>
              <thead><tr><th scope="col">Field</th><th scope="col">Value</th></tr></thead>
              <tbody>{out.fields.map((f, i) => <tr key={i}><th scope="row">{f.field}</th><td>{f.value}</td></tr>)}</tbody>
            </table>
          </div>
          {out.lines.length > 0 && (
            <div className="ft-out">
              <table>
                <thead><tr>{Object.keys(out.lines[0]).map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
                <tbody>{out.lines.map((l, i) => <tr key={i}>{Object.keys(out.lines[0]).map((c) => <td key={c}>{l[c]}</td>)}</tr>)}</tbody>
              </table>
            </div>
          )}
          <div className="qb-act"><button type="button" className="qb-btn alt sm" onClick={() => save(`${doc.key}-details.csv`, toCsv(out), "text/csv")}>Download as CSV</button></div>
        </>
      )}
      {raw && <div className="ft-out"><pre>{raw}</pre></div>}
      <p className="qb-help">Check the result against the document before you rely on it. AI can misread.</p>
    </section>
  );
}

export function Tool() {
  const [niche, setNiche] = useNiche();
  const docs = DOCS[niche];
  const [pick, setPick] = useState(docs[0].key);
  const doc = useMemo(() => docs.find((d) => d.key === pick) ?? docs[0], [docs, pick]);
  return (
    <div className="ft-tool">
      <section className="qb-card" aria-labelledby="dr-1">
        <h3 id="dr-1" className="qb-card-h"><Num n={1} />What are you reading?</h3>
        <NichePicker value={niche} set={(k) => { setNiche(k); setPick(DOCS[k][0].key); }} />
        <fieldset className="qb-seg">
          <legend>Document</legend>
          {docs.map((d) => (
            <label key={d.key} className={doc.key === d.key ? "on" : undefined}>
              <input type="radio" name="dr-doc" checked={doc.key === d.key} onChange={() => setPick(d.key)} />
              {d.name}
            </label>
          ))}
        </fieldset>
        <ul className="ft-fields" aria-label="Fields it pulls out">{doc.fields.map((f) => <li key={f}>{f}</li>)}</ul>
        {doc.lines && <p className="qb-help">Plus a line for each item: {doc.lines.join(", ").toLowerCase()}.</p>}
      </section>

      <section className="qb-card" aria-labelledby="dr-2">
        <h3 id="dr-2" className="qb-card-h"><Num n={2} />Paste it into your own AI</h3>
        <p className="qb-card-p">Copilot, ChatGPT, Claude or Gemini. Attach the PDF or a photo, paste this, and you get the details as a table. CAD files like STEP or DXF need a PDF of the drawing.</p>
        <Value v={{ label: `Prompt: ${doc.name}`, value: docPrompt(doc), big: true }} id="dr-p" />
      </section>

      <OwnKey doc={doc} />
    </div>
  );
}
