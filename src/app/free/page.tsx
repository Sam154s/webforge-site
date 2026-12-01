import type { Metadata } from "next";
import Link from "next/link";
import { TrackLink } from "@/components/track-link";
import { forQuery, NICHES, nicheKey, type NicheKey } from "@/lib/free/niche";
import { social } from "@/lib/site";
import "../quote-form/form.css";
import "./free.css";

const TITLE = "Free tools for your inbox";
const DESCRIPTION = "A free report on how long your requests wait, and the tools to fix it. Everything runs on your own computer, email or AI. We never see your data.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/free" },
  ...social(`${TITLE} | Webflow Outreach`, "/free", DESCRIPTION),
};

// The one link the cold emails use. ?for=engineering or ?for=wholesale sets the wording here and is passed on to
// every tool, so they open on the same profile.
const WORDS: Record<NicheKey, { docs: string; job: string }> = {
  engineering: { docs: "RFQs, drawing title blocks, purchase orders and supplier invoices", job: "chasing quiet quotes, or filing drawings into job folders" },
  wholesale: { docs: "orders, purchase orders and supplier invoices", job: "routing orders to the right person, or sending invoices to accounts" },
  general: { docs: "enquiries, orders and invoices", job: "thanking every enquiry, or chasing quiet quotes" },
};

function Mini({ k }: { k: NicheKey }) {
  const n = NICHES[k];
  const weeks = [9, 12, 8, 14, 11, 7, 13, 10, 15, 9, 12, 6, 11];
  return (
    <div className="ft-mini" aria-hidden>
      <div className="ft-mini-sheet">
        <div className="ft-mini-tb"><b>Request report</b><span>Last 90 days · Sheet 1 of 1</span></div>
        <div className="ft-mini-k">
          <div><i>{n.requests} in</i><b>137</b></div>
          <div><i>Median reply</i><b>19 h</b></div>
          <div><i>Same day</i><b>41%</b></div>
          <div><i>Never</i><b>14%</b></div>
        </div>
        <svg viewBox="0 0 300 70">
          <defs><pattern id="ft-h" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="4" stroke="#111" strokeWidth="1" /></pattern></defs>
          {weeks.map((w, i) => <rect key={i} x={i * 23} y={64 - w * 4} width="17" height={w * 4} fill="url(#ft-h)" stroke="#111" strokeWidth="1" />)}
          <line x1="0" x2="300" y1="64" y2="64" stroke="#111" strokeWidth="1.4" />
        </svg>
        <p className="ft-mini-cap">Example figures. Yours come from your own inbox.</p>
      </div>
    </div>
  );
}

export default function Free({ searchParams }: { searchParams: { for?: string | string[] } }) {
  const k = nicheKey(Array.isArray(searchParams.for) ? searchParams.for[0] : searchParams.for);
  const n = NICHES[k];
  const q = forQuery(k);
  const w = WORDS[k];
  const tools: { h: string; p: string; href: string; cta: string; tag?: string }[] = [
    { h: "Quote request form", p: `A form for your website that sends each ${n.request} to your inbox, with automatic replies and chases.`, href: `/quote-form${q}`, cta: "Build your form" },
    { h: "Request Book", p: `A spreadsheet to log every ${n.request}, with days waiting and win rate worked out for you.`, href: `/request-book${q}`, cta: "Get the spreadsheet" },
    { h: "Document reader", p: `Prompts that pull the key details out of ${w.docs} into a table, on your own AI.`, href: `/document-reader${q}`, cta: "Get the prompts" },
    { h: "Reply kit", p: `Ready replies to acknowledge, chase a quiet quote, decline politely or ask for missing details.`, href: `/reply-kit${q}`, cta: "Get the replies" },
    { h: "One job off your desk", p: `A free 30-minute screen share. We set up one email job on your own account, like ${w.job}. No AI, and it’s yours to keep.`, href: "/start", cta: "Book the call", tag: "One per firm" },
  ];
  return (
    <main className="sb sub qb ft">
      <section className="sub-hero qb-hero">
        <div className="wrap">
          <p className="slate"><span>Free</span>{k === "general" ? "For any trade" : `For ${n.name.toLowerCase()} firms`}</p>
          <h1 className="h1 qb-h1">Free tools for your inbox.</h1>
          <p className="ft-hold">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="4" y="10.5" width="16" height="10" rx="1.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></svg>
            <span>Everything here runs on your own computer, your own email or your own AI. We never see your data.</span>
          </p>
        </div>
      </section>

      <section className="frame qb-frame" aria-label="The free tools">
        <div className="wrap">
          <article className="ft-lead">
            <div>
              <p className="ft-lead-k">Start here</p>
              <h2 className="ft-lead-h">How long do your {n.requests} wait?</h2>
              <p className="ft-lead-p">A free one-page report on the last 90 days of your inbox.</p>
              <ul>
                <li>{n.requests[0].toUpperCase() + n.requests.slice(1)} in, by week and weekday</li>
                <li>How fast you replied, and how many never got a reply</li>
                <li>Quotes sent that were never chased</li>
                <li>The oldest still waiting</li>
              </ul>
              <div className="qb-act">
                <TrackLink where="free-report" href={`/request-report${q}`} className="qb-btn">Get your free report</TrackLink>
              </div>
            </div>
            <Mini k={k} />
          </article>

          <h2 className="h2 ft-more-h">And the tools to fix it.</h2>
          <ol className="ft-tools">
            {tools.map((t, i) => (
              <li key={t.h}>
                <span className="qb-num" aria-hidden>{i + 1}</span>
                <div>
                  <h3>{t.h}{t.tag && <span className="ft-tag">{t.tag}</span>}</h3>
                  <p>{t.p}</p>
                </div>
                <TrackLink where={`free-${i + 1}`} href={t.href} className="qb-btn alt sm">{t.cta}</TrackLink>
              </li>
            ))}
          </ol>

          <p className="ft-paid">Want it done for you, live? Every {n.request} caught as it lands, chased, replies drafted, fitted to your systems and run by us. <Link href="/pricing">See pricing</Link></p>
        </div>
      </section>
    </main>
  );
}
