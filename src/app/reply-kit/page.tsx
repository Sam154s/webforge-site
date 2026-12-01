import type { Metadata } from "next";
import { social } from "@/lib/site";
import { Tool } from "./tool";
import "../quote-form/form.css";
import "../free/free.css";

const TITLE = "A free reply kit";
const DESCRIPTION = "Ready replies to acknowledge a request, chase a quiet quote, decline politely or ask for missing details, as Outlook or Gmail templates.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/reply-kit" },
  ...social(`${TITLE} | Webflow Outreach`, "/reply-kit", DESCRIPTION),
};

// Text only, filled in on the page. No backend route, nothing stored.
export default function ReplyKit() {
  return (
    <main className="sb sub qb ft">
      <section className="sub-hero qb-hero">
        <div className="wrap">
          <p className="slate"><span>Free</span>Reply kit</p>
          <h1 className="h1 qb-h1">Four replies you send every week.</h1>
          <p className="lede">Acknowledge, chase a quiet quote, decline politely and ask for missing details. With your names in, ready to save as Outlook or Gmail templates.</p>
        </div>
      </section>
      <section className="frame qb-frame" aria-label="The reply kit">
        <div className="wrap">
          <Tool />
        </div>
      </section>
    </main>
  );
}
