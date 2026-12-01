"use client";

// The reply kit: four replies with the firm's own names filled in, and how to save them as Outlook templates or
// Gmail templates. What's typed here stays on this page.
import { useMemo, useState } from "react";
import { GuideSteps, NichePicker, Num, save, useNiche, Value } from "@/components/free-kit";
import { kitText, replies, WITHIN, type Kit } from "@/lib/free/replies";
import type { SourceGuide } from "@/lib/free/sources";

const SAVE: { outlook: SourceGuide; gmail: SourceGuide } = {
  outlook: {
    title: "Save them in Outlook",
    lede: "",
    parts: [{
      h: "Outlook templates",
      steps: [
        { text: "New Outlook and Outlook on the web: start a new email, then *Apps* (or the three dots), *My templates*, *+ Template*. Paste the title and the reply, and *Save*. Next time, open *My templates* and click it." },
        { text: "Classic Outlook: paste the reply into a new email, select it all, then *Insert*, *Quick Parts*, *Save Selection to Quick Part Gallery*. Give it a short name like ack. Next time, type ack and press F3." },
      ],
    }],
    facts: [],
  },
  gmail: {
    title: "Save them in Gmail",
    lede: "",
    parts: [{
      h: "Gmail templates",
      steps: [
        { text: "Switch templates on once: *Settings* (the cog), *See all settings*, *Advanced*, *Templates*, *Enable*, *Save changes*." },
        { text: "Start a new email, paste the subject and the reply, then the three dots at the bottom, *Templates*, *Save draft as template*, *Save as new template*." },
        { text: "Next time, open a reply, then the three dots, *Templates*, and pick it." },
      ],
    }],
    facts: [],
  },
};

export function Tool() {
  const [niche, setNiche] = useNiche();
  const [kit, setKit] = useState<Kit>({ name: "", firm: "", within: WITHIN[1], chaseDays: 5 });
  const list = useMemo(() => replies(niche, kit), [niche, kit]);
  return (
    <div className="ft-tool">
      <section className="qb-card" aria-labelledby="rk-1">
        <h3 id="rk-1" className="qb-card-h"><Num n={1} />Your details</h3>
        <p className="qb-card-p">They go into the replies below. Nothing typed here leaves this page.</p>
        <NichePicker value={niche} set={setNiche} />
        <div className="qb-grid2">
          <label className="qb-field"><span>Your name</span><input value={kit.name} onChange={(e) => setKit({ ...kit, name: e.target.value })} autoComplete="name" /></label>
          <label className="qb-field"><span>Your firm</span><input value={kit.firm} onChange={(e) => setKit({ ...kit, firm: e.target.value })} autoComplete="organization" /></label>
          <label className="qb-field">
            <span>You usually reply within</span>
            <select value={kit.within} onChange={(e) => setKit({ ...kit, within: e.target.value })}>{WITHIN.map((w) => <option key={w} value={w}>{w}</option>)}</select>
          </label>
          <label className="qb-field">
            <span>Chase a quiet quote after</span>
            <select value={kit.chaseDays} onChange={(e) => setKit({ ...kit, chaseDays: +e.target.value })}>{[3, 5, 7, 10, 14].map((d) => <option key={d} value={d}>{d} days</option>)}</select>
          </label>
        </div>
      </section>

      <section className="qb-card" aria-labelledby="rk-2">
        <div className="qb-prev-bar">
          <h3 id="rk-2" className="qb-card-h"><Num n={2} />The replies</h3>
          <button type="button" className="qb-btn alt sm" onClick={() => save("reply-kit.txt", kitText(list), "text/plain")}>Download all four</button>
        </div>
        <ol className="qb-gsteps">
          {list.map((r, i) => (
            <li key={r.key}>
              <Num n={i + 1} />
              <div className="qb-gstep">
                <p><b>{r.title}.</b> {r.when}</p>
                <Value v={{ label: "Subject", value: r.subject }} id={`rk-s${i}`} />
                <Value v={{ label: "Reply", value: r.body, big: true }} id={`rk-b${i}`} />
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="qb-card" aria-labelledby="rk-3">
        <h3 id="rk-3" className="qb-card-h"><Num n={3} />Keep them one click away</h3>
        <div className="ft-cols">
          <div><p className="qb-sub-h">{SAVE.outlook.title}</p><GuideSteps g={SAVE.outlook} id="rk-o" /></div>
          <div><p className="qb-sub-h">{SAVE.gmail.title}</p><GuideSteps g={SAVE.gmail} id="rk-g" /></div>
        </div>
        <p className="qb-help qb-gend">Want the thank-you and the chase sent for you? The <a href="/quote-form">quote form</a> comes with automatic replies and chases.</p>
      </section>
    </div>
  );
}
