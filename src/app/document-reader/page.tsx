import type { Metadata } from "next";
import { social } from "@/lib/site";
import { Tool } from "./tool";
import "../quote-form/form.css";
import "../free/free.css";

const TITLE = "A free document reader for your own AI";
const DESCRIPTION = "Prompts that pull the key details out of RFQs, drawings, orders and invoices into a table, on your own AI. We never see your documents.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/document-reader" },
  ...social(`${TITLE} | Webflow Outreach`, "/document-reader", DESCRIPTION),
};

// The prompts are copied by hand. The optional in-page call goes from the visitor's browser to the AI provider they
// pick, on their own key. There is no backend route and nothing passes through us.
export default function DocumentReader() {
  return (
    <main className="sb sub qb ft">
      <section className="sub-hero qb-hero">
        <div className="wrap">
          <p className="slate"><span>Free</span>Document reader</p>
          <h1 className="h1 qb-h1">The details, without the retyping.</h1>
          <p className="lede">Prompts that pull the key fields out of an RFQ, a drawing, an order or an invoice into a table, on your own AI. We never see your documents.</p>
        </div>
      </section>
      <section className="frame qb-frame" aria-label="The document reader">
        <div className="wrap">
          <Tool />
        </div>
      </section>
    </main>
  );
}
