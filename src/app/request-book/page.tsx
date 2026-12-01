import type { Metadata } from "next";
import { social } from "@/lib/site";
import { Tool } from "./tool";
import "../quote-form/form.css";
import "../free/free.css";

const TITLE = "A free Request Book";
const DESCRIPTION = "A spreadsheet to log every request, with days waiting and win rate worked out. Made on your computer, yours to keep.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/request-book" },
  ...social(`${TITLE} | Webflow Outreach`, "/request-book", DESCRIPTION),
};

// The workbook is built in the visitor's browser. No backend route, nothing stored.
export default function RequestBook() {
  return (
    <main className="sb sub qb ft">
      <section className="sub-hero qb-hero">
        <div className="wrap">
          <p className="slate"><span>Free</span>Request Book</p>
          <h1 className="h1 qb-h1">Every request on one list.</h1>
          <p className="lede">A spreadsheet with days waiting and win rate worked out, and the set-up to colour-code requests in Outlook or Gmail. Made on your computer. It&rsquo;s yours.</p>
        </div>
      </section>
      <section className="frame qb-frame" aria-label="The Request Book">
        <div className="wrap">
          <Tool />
        </div>
      </section>
    </main>
  );
}
