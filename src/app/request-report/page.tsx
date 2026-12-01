import type { Metadata } from "next";
import { social } from "@/lib/site";
import { Tool } from "./tool";
import "../quote-form/form.css";
import "../free/free.css";

const TITLE = "A free report on your requests";
const DESCRIPTION = "How many came in over the last 90 days, how fast you replied, and which were never chased. Built on your own computer. We never see it.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/request-report" },
  ...social(`${TITLE} | Webflow Outreach`, "/request-report", DESCRIPTION),
};

// Everything happens in the visitor's browser: their file is read with the File API and never uploaded. There is
// no backend route for this page.
export default function RequestReport() {
  return (
    <main className="sb sub qb ft">
      <section className="sub-hero qb-hero">
        <div className="wrap">
          <p className="slate"><span>Free</span>Request report</p>
          <h1 className="h1 qb-h1">How long do your requests wait?</h1>
          <p className="lede">A one-page report on the last 90 days of your inbox: how many requests came in, how fast you replied, and which were never chased. It&rsquo;s built on your own computer. We never see it.</p>
        </div>
      </section>
      <section className="frame qb-frame" aria-label="The report builder">
        <div className="wrap">
          <Tool />
        </div>
      </section>
    </main>
  );
}
