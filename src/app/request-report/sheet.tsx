// The report itself: one A4 sheet, drawn like a technical drawing. Title block, figures in keylined cells, ink bar
// charts and a closing box. It prints to one page (see the print rules in free.css).
import { NICHES, forQuery, type NicheKey } from "@/lib/free/niche";
import { duration, pct, QUIET_DAYS, type Report } from "@/lib/free/report";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const fmt = (t: number, year = false) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(year && { year: "numeric" }) });

function Bars({ id, data, labels, title, every = 1, W = 600 }: { id: string; data: number[]; labels: string[]; title: string; every?: number; W?: number }) {
  const H = 150, top = 18, base = 122, gap = data.length > 8 ? 6 : 14;
  const max = Math.max(1, ...data);
  const bw = (W - gap * (data.length - 1)) / data.length;
  return (
    <svg className="rr-bars" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${data.map((d, i) => `${labels[i]} ${d}`).join(", ")}`}>
      <defs>
        <pattern id={id} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="5" stroke="#111" strokeWidth="1.2" />
        </pattern>
      </defs>
      {[0.5, 1].map((f) => <line key={f} x1="0" x2={W} y1={base - (base - top) * f} y2={base - (base - top) * f} stroke="#CFCBC3" strokeWidth="1" strokeDasharray="2 4" />)}
      {data.map((d, i) => {
        const h = ((base - top) * d) / max;
        const x = i * (bw + gap);
        return (
          <g key={i}>
            {d > 0 && <rect x={x} y={base - h} width={bw} height={h} fill={`url(#${id})`} stroke="#111" strokeWidth="1.4" />}
            <text x={x + bw / 2} y={base - h - 5} textAnchor="middle" fontSize="12" fontWeight="700" fill="#111">{d}</text>
            {i % every === 0 && <text x={x + bw / 2} y={base + 18} textAnchor="middle" fontSize="11.5" fill="#5E5B55">{labels[i]}</text>}
          </g>
        );
      })}
      <line x1="0" x2={W} y1={base} y2={base} stroke="#111" strokeWidth="1.6" />
    </svg>
  );
}

export function ReportSheet({ r, niche, firm, source }: { r: Report; niche: NicheKey; firm: string; source: string }) {
  const n = NICHES[niche];
  const q = forQuery(niche);
  const Req = n.requests[0].toUpperCase() + n.requests.slice(1);
  const nothing = r.requests === 0;
  const fixes: [string, string, string][] = [];
  if (r.never > 0 || r.medianHours > 4) fixes.push([`Thank every ${n.request} the moment it lands, with a free form and automatic replies.`, `/quote-form`, "webflowoutreach.com/quote-form"]);
  if (r.quotes.quiet > 0 || r.never > 0) fixes.push(["Chase quiet quotes and missing details with ready-made replies.", `/reply-kit${q}`, "webflowoutreach.com/reply-kit"]);
  fixes.push([`Keep every ${n.request} on one list, with its status.`, `/request-book${q}`, "webflowoutreach.com/request-book"]);
  fixes.push(["We set up one email job on your own account, free, in 30 minutes.", "/start", "webflowoutreach.com/start"]);
  return (
    <article className="rr-sheet" aria-label="Your request report">
      <header className="rr-tb">
        <div className="rr-tb-name">
          <p className="rr-k">Request report</p>
          <h3 className="rr-title">{firm.trim() || "Your inbox"}, last 90 days</h3>
        </div>
        <dl className="rr-tb-cells">
          <div><dt>Period</dt><dd>{fmt(r.start)} to {fmt(r.end, true)}</dd></div>
          <div><dt>Counting</dt><dd>{Req}</dd></div>
          <div><dt>From</dt><dd>{source}</dd></div>
          <div><dt>Sheet</dt><dd>1 of 1</dd></div>
        </dl>
      </header>

      <dl className="rr-kpis">
        <div><dt>{Req} in</dt><dd>{r.requests}</dd></div>
        <div><dt>Median first reply</dt><dd>{duration(r.medianHours)}</dd></div>
        <div><dt>Same day</dt><dd>{pct(r.sameDay, r.counted)}%</dd></div>
        <div><dt>Within 24 hours</dt><dd>{pct(r.within24, r.counted)}%</dd></div>
        <div className={r.never ? "rr-flag" : undefined}><dt>Never answered</dt><dd>{pct(r.never, r.counted)}%<small> {r.never} of {r.counted}</small></dd></div>
      </dl>

      {nothing ? (
        <p className="rr-empty">Nothing counted. Tick the {n.requests} you want in the list above.</p>
      ) : (
        <>
          <div className="rr-row rr-charts">
            <section>
              <h4 className="rr-h">{Req} by week</h4>
              <Bars id="rr-hatch-w" title={`${Req} by week`} data={r.weeks.map((w) => w.n)} labels={r.weeks.map((w) => fmt(w.start))} every={r.weeks.length > 10 ? 2 : 1} />
            </section>
            <section>
              <h4 className="rr-h">By weekday</h4>
              <Bars id="rr-hatch-d" W={330} title={`${Req} by weekday`} data={r.weekdays} labels={DAYS} />
            </section>
          </div>

          <div className="rr-row rr-pair">
            <section>
              <h4 className="rr-h">Quotes sent</h4>
              <table className="rr-t rr-q">
                <tbody>
                  <tr><th scope="row">Replies with an attachment</th><td>{r.quotes.sent}</td></tr>
                  <tr><th scope="row">Customer wrote back</th><td>{r.quotes.theyReplied}</td></tr>
                  <tr><th scope="row">You followed up</th><td>{r.quotes.chased}</td></tr>
                  <tr className={r.quotes.quiet ? "rr-flag" : undefined}><th scope="row">Nothing since, {QUIET_DAYS} days or more</th><td>{r.quotes.quiet}</td></tr>
                  <tr><th scope="row">Too recent to tell</th><td>{r.quotes.recent}</td></tr>
                </tbody>
              </table>
            </section>
            <section>
              <h4 className="rr-h">Who sends the first reply</h4>
              {r.who.length ? (
                <table className="rr-t">
                  <tbody>
                    {r.who.slice(0, 5).map((w) => <tr key={w.by}><th scope="row">{w.by}</th><td>{w.n}</td><td className="rr-dim">{pct(w.n, r.replied)}%</td></tr>)}
                  </tbody>
                </table>
              ) : <p className="rr-note">Your data doesn&rsquo;t say who replied.</p>}
            </section>
          </div>

          <section className="rr-old">
            <h4 className="rr-h">Oldest with no reply <span>subjects show only on your screen and your printout</span></h4>
            {r.unanswered.length ? (
              <div className="rr-scroll">
                <table className="rr-t rr-list">
                  <thead><tr><th scope="col">Arrived</th><th scope="col">Waiting</th><th scope="col">From</th><th scope="col">Subject</th></tr></thead>
                  <tbody>
                    {r.unanswered.map((u, i) => <tr key={i}><td>{fmt(u.t)}</td><td>{u.days} {u.days === 1 ? "day" : "days"}</td><td>{u.party}</td><td>{u.subject || "(no subject)"}</td></tr>)}
                  </tbody>
                </table>
              </div>
            ) : <p className="rr-note">Every {n.request} counted got a reply.</p>}
          </section>
        </>
      )}

      <p className="rr-bench">
        <b>For scale.</b> Firms that replied within an hour were nearly 7 times as likely to have a real conversation with the buyer as firms that waited longer, and 23% of firms never replied at all.
        <cite> Oldroyd, McElheran and Elkington, The Short Life of Online Sales Leads, Harvard Business Review, March 2011.</cite>
      </p>

      <aside className="rr-fix">
        <h4 className="rr-h">What would fix this</h4>
        <ol>
          {fixes.map(([t, href, print]) => <li key={href}>{t} <a href={href}>{print}</a></li>)}
        </ol>
        <p className="rr-paid">Or have it done for you, live: every {n.request} caught as it lands, chased, replies drafted, fitted to your systems and run by us. <a href="/pricing">webflowoutreach.com/pricing</a></p>
      </aside>

      <footer className="rr-foot">
        <span>Rough count from dates, subjects and attachments, checked by you. Clock hours. &ldquo;Never&rdquo; counts {n.requests} at least a day old.</span>
        <span>Built in your browser. Nothing was sent to anyone.</span>
      </footer>
    </article>
  );
}
