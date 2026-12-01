// How a firm gets its own email data out for the Request Report, without us: a Power Automate flow for Outlook, an
// Apps Script for Gmail, and prompts for their own AI. Each writes or reads the same columns.
import type { Part, Val } from "@/app/quote-form/guides";
import type { Niche } from "./niche";

export const COLUMNS = ["date", "folder", "from_domain", "to_domain", "subject", "conversation_id", "has_attachment", "attachments", "by"];
export const START_URL = "https://webflowoutreach.com/start";

export type SourceGuide = { title: string; lede: string; parts: Part[]; facts: string[] };

// ---------------------------------------------------------------- Outlook: Power Automate and Microsoft Graph

// "Get emails (V3)" returns about 25 messages a call and has no way to skip on, so the flow uses the Outlook
// connector's own "Send an HTTP request" to Microsoft Graph instead: 250 messages a page, following @odata.nextLink
// until there are no more. It runs on the person's own Outlook connection, so no app consent is needed.
const NL = "decodeUriComponent('%0A')";
const SELECT = "receivedDateTime,isDraft,from,sender,toRecipients,subject,conversationId,hasAttachments,parentFolderId";
export const PA_REPORT = {
  sentUri: "https://graph.microsoft.com/v1.0/me/mailFolders/sentitems?$select=id",
  junkUri: "https://graph.microsoft.com/v1.0/me/mailFolders/junkemail?$select=id",
  next: `concat('https://graph.microsoft.com/v1.0/me/messages?$top=250&$select=${SELECT}&$filter=receivedDateTime%20ge%20', formatDateTime(addDays(utcNow(), -90), 'yyyy-MM-ddTHH:mm:ssZ'))`,
  header: `concat('${COLUMNS.join(",")}', ${NL})`,
  until: "@equals(variables('next'), '')",
  page: "variables('next')",
  from: "body('Page')?['value']",
  row: [
    "concat(",
    "item()?['receivedDateTime'], ',',",
    "if(equals(item()?['isDraft'], true), 'draft', if(equals(item()?['parentFolderId'], body('Sent_folder')?['id']), 'sent', if(equals(item()?['parentFolderId'], body('Junk_folder')?['id']), 'junk', 'inbox'))), ',',",
    "toLower(last(split(coalesce(item()?['from']?['emailAddress']?['address'], ''), '@'))), ',',",
    "toLower(last(split(coalesce(first(coalesce(item()?['toRecipients'], json('[]')))?['emailAddress']?['address'], ''), '@'))), ',',",
    "'\"', replace(replace(replace(coalesce(item()?['subject'], ''), '\"', '\"\"'), decodeUriComponent('%0D'), ' '), decodeUriComponent('%0A'), ' '), '\"', ',',",
    "item()?['conversationId'], ',',",
    "if(equals(item()?['hasAttachments'], true), '1', '0'), ',,',",
    "if(equals(item()?['parentFolderId'], body('Sent_folder')?['id']), toLower(coalesce(item()?['sender']?['emailAddress']?['address'], '')), '')",
    ")",
  ].join("\n"),
  append: `concat(join(body('Select'), ${NL}), ${NL})`,
  nextLink: "coalesce(body('Page')?['@odata.nextLink'], '')",
  fileName: "concat('request-report-', formatDateTime(utcNow(), 'yyyy-MM-dd-HHmm'), '.csv')",
  content: "variables('csv')",
};

const code = (label: string, value: string, big = false): Val => ({ label, value, code: true, big });

export function outlookGuide(): SourceGuide {
  const P = PA_REPORT;
  return {
    title: "Your Outlook data, with Power Automate",
    lede: "One small flow in your own Microsoft 365. It reads the date, subject and a few details of each email from the last 90 days, never the words inside, and saves a file to your own OneDrive.",
    parts: [
      {
        h: "Make the flow",
        steps: [
          { text: "Go to [make.powerautomate.com](https://make.powerautomate.com) and sign in with the account that gets your requests. Choose *Create*, then *Instant cloud flow*, pick *Manually trigger a flow* and press *Create*." },
          { text: "Press + under the trigger and add *Send an HTTP request* from Office 365 Outlook. Rename it *Sent folder* (click its title). *URI*: paste this. *Method*: *GET*.", vals: [{ label: "URI", value: P.sentUri }] },
          { text: "Add another *Send an HTTP request* and rename it *Junk folder*. *URI*: this. *Method*: *GET*.", vals: [{ label: "URI", value: P.junkUri }] },
          { text: "Add *Initialize variable*. *Name*: next. *Type*: *String*. *Value*: click in the box, choose *Insert expression* (the fx button), paste this and press *Add*.", vals: [code("Value", P.next)] },
          { text: "Add another *Initialize variable*. *Name*: csv. *Type*: *String*. *Value*: insert this expression. It's the top row of the file.", vals: [code("Value", P.header)] },
        ],
      },
      {
        h: "Page through your mail",
        p: "Microsoft hands over 250 emails at a time. This loop keeps asking until there are none left.",
        steps: [
          { text: "Add *Do until* (Control). Switch its condition to the expression editor (or *Edit in advanced mode*) and paste this.", vals: [code("Loop until", P.until)] },
          { text: "Open the loop’s *Change limits* (or *Settings*) and set *Count* to 200, so a busy mailbox isn’t cut short." },
          { text: "Inside the loop add *Send an HTTP request* from Office 365 Outlook and rename it *Page*. *URI*: insert this expression. *Method*: *GET*.", vals: [code("URI", P.page)] },
          { text: "Add *Select* (Data Operation). *From*: insert this expression.", vals: [code("From", P.from)] },
          { text: "Next to *Map*, switch to text mode (the small T icon), then insert this expression. It turns each email into one line, with the subject in quotes.", vals: [code("Map", P.row, true)] },
          { text: "Add *Append to string variable*. *Name*: csv. *Value*: insert this expression.", vals: [code("Value", P.append)] },
          { text: "Add *Set variable*. *Name*: next. *Value*: insert this expression. When there’s no next page it’s empty and the loop stops.", vals: [code("Value", P.nextLink)] },
        ],
      },
      {
        h: "Save the file",
        steps: [
          { text: "Below the loop (not inside it) add *Create file* from OneDrive for Business. *Folder Path*: /. *File Name*: insert this expression.", vals: [code("File Name", P.fileName)] },
          { text: "*File Content*: insert this expression.", vals: [code("File Content", P.content)] },
          { text: "*Save*, then *Test*, *Manually*, *Run flow*. A busy mailbox takes a few minutes." },
          { text: "Open OneDrive. The file is in the top folder, called request-report and today’s date. Download it and drop it in step 3 below. Then delete the flow if you like." },
        ],
      },
    ],
    facts: [
      "It uses only standard Outlook actions on your own connection. No premium licence, and no app for your IT admin to approve.",
      "It reads dates, sender and recipient domains, subjects, conversation ids and whether there’s an attachment. Never the body of an email.",
      "Requests in a shared mailbox? In all three URIs, swap me for users/ and the shared address, for example users/quotes@yourfirm.co.uk. Your account needs access to it.",
      "If Create is greyed out, your IT admin has switched flows off. Use the screen share instead.",
      "Keep the action names as written. The expressions use them.",
    ],
  };
}

// ---------------------------------------------------------------- Gmail: Apps Script

export type ReportSettings = { batch: number; budget: number; days: number; cols: string[] };

// Copied into the script as source text, so it uses no imports or outside names, and is written in plain old
// JavaScript so the build leaves it alone. Google's services are passed in, which lets the tests run it on mocks.
/* eslint-disable @typescript-eslint/no-explicit-any, no-var */
export function reportEngine(S: ReportSettings, d: any) {
  var props = d.props.getUserProperties();
  function now(): number { return d.now ? d.now() : Date.now(); }
  function addr(s: unknown): string {
    var t = String(s || "");
    var m = /<([^>]+)>/.exec(t);
    return (m ? m[1] : t).trim().toLowerCase();
  }
  function domain(a: string): string { var i = a.lastIndexOf("@"); return i >= 0 ? a.slice(i + 1) : a; }
  function mine(): string[] {
    var list: string[] = [];
    try { list.push(d.session.getEffectiveUser().getEmail()); } catch { /* no address */ }
    try { list = list.concat(d.gmail.getAliases()); } catch { /* no aliases */ }
    return list.map(addr);
  }
  function state(): any { var v = props.getProperty("report"); return v ? JSON.parse(v) : null; }
  function keep(s: any) { props.setProperty("report", JSON.stringify(s)); }
  function clear() {
    d.triggers.getProjectTriggers().forEach(function (t: any) { if (t.getHandlerFunction() === "run") d.triggers.deleteTrigger(t); });
  }
  function row(msg: any, me: string[], thread: string): string[] {
    var from = addr(msg.getFrom());
    var sent = me.indexOf(from) >= 0;
    var files: string[] = [];
    try { msg.getAttachments({ includeInlineImages: false }).forEach(function (a: any) { files.push(String(a.getName())); }); } catch { /* none */ }
    var to = addr(String(msg.getTo() || "").split(",")[0]);
    return [
      msg.getDate().toISOString(), sent ? "sent" : "inbox", domain(from), domain(to),
      String(msg.getSubject() || "").replace(/\s+/g, " "), thread, files.length ? "1" : "0", files.join("; "), sent ? from : "",
    ];
  }

  function run(): string {
    var started = now();
    var s = state();
    if (!s) return "Choose setup and press Run first.";
    if (s.done) return "Finished: " + s.n + " emails. Open your data: " + s.url;
    var sheet = d.sheets.openById(s.id).getSheets()[0];
    var me = mine();
    while (now() - started < S.budget) {
      var threads = d.gmail.search(s.q, s.at, S.batch);
      var rows: string[][] = [];
      for (var i = 0; i < threads.length; i++) {
        var id = String(threads[i].getId());
        var msgs = threads[i].getMessages();
        for (var j = 0; j < msgs.length; j++) {
          var m = msgs[j];
          if (m.isDraft && m.isDraft()) continue;
          if (m.getDate().getTime() < s.since) continue;
          rows.push(row(m, me, id));
        }
      }
      if (rows.length) {
        var range = sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, S.cols.length);
        range.setNumberFormat("@"); // plain text, so no subject line can turn into a formula
        range.setValues(rows);
      }
      s.at += threads.length;
      s.n += rows.length;
      if (threads.length < S.batch) {
        s.done = true;
        keep(s);
        clear();
        return "Finished: " + s.n + " emails. Open your data: " + s.url + " then File, Download, Comma-separated values.";
      }
      keep(s);
    }
    clear();
    d.triggers.newTrigger("run").timeBased().after(60 * 1000).create();
    return "So far " + s.n + " emails. It carries on by itself in a minute; the log says Finished when it's done.";
  }

  function setup(): string {
    clear();
    var since = now() - S.days * 86400000;
    var day = new Date(since);
    var q = "after:" + day.getFullYear() + "/" + (day.getMonth() + 1) + "/" + day.getDate() + " -in:chats";
    var ss = d.sheets.create("Request report data");
    var sheet = ss.getSheets()[0];
    var head = sheet.getRange(1, 1, 1, S.cols.length);
    head.setNumberFormat("@");
    head.setValues([S.cols]);
    keep({ id: ss.getId(), url: ss.getUrl(), q: q, since: since, at: 0, n: 0, done: false });
    return run();
  }

  function stop(): string { clear(); props.deleteProperty("report"); return "Stopped. The sheet is still in your Drive."; }

  return { setup: setup, run: run, stop: stop };
}
/* eslint-enable @typescript-eslint/no-explicit-any, no-var */

export const REPORT_SETTINGS: ReportSettings = { batch: 50, budget: 270000, days: 90, cols: COLUMNS };

export function gmailReportScript(): string {
  return `// Request report data. Runs in your own Google account; nothing goes to anyone else.
// Made at webflowoutreach.com/request-report. Choose setup and press Run. It reads dates, addresses, subjects and
// attachment names from the last 90 days, never the words inside, and writes them to a new Google Sheet in your Drive.

var SETTINGS = ${JSON.stringify(REPORT_SETTINGS)};

var app = (${reportEngine.toString()})(SETTINGS, {
  gmail: GmailApp, sheets: SpreadsheetApp, props: PropertiesService, triggers: ScriptApp, session: Session
});

function setup() { Logger.log(app.setup()); }
function run() { Logger.log(app.run()); }
function stop() { Logger.log(app.stop()); }
`;
}

export function gmailGuide(): SourceGuide {
  return {
    title: "Your Gmail data, with a short script",
    lede: "A script you paste into your own Google account. It writes one line per email from the last 90 days to a new Google Sheet in your Drive. Dates, addresses, subjects and attachment names only.",
    parts: [
      {
        h: "Run it",
        steps: [
          { text: "Go to [script.google.com](https://script.google.com), signed in to the Gmail account that gets your requests. Press *New project*." },
          { text: "Delete everything in *Code.gs*, paste this script and press *Save*.", vals: [{ label: "Script", value: gmailReportScript(), code: true, big: true }] },
          { text: "In the toolbar pick *setup* from the list of functions and press *Run*." },
          { text: "Google asks for permission. Press *Review permissions*, choose your account, then *Advanced* and *Go to Untitled project (unsafe)*. That warning is normal: it’s your own script. Press *Allow*." },
          { text: "Wait for the log. A busy inbox takes more than one go; it carries on by itself every minute until the log says Finished." },
          { text: "Open the sheet from the link in the log, then *File*, *Download*, *Comma-separated values*. Drop that file in step 3 below." },
        ],
      },
    ],
    facts: [
      "It runs as you, from your account. Nothing is sent to us or anyone else.",
      "Done with it? Run *stop*, then delete the project and the sheet.",
      "On Google Workspace your admin may have to allow Apps Script.",
    ],
  };
}

// ---------------------------------------------------------------- your own AI

export function aiPrompt(n: Niche): string {
  return `I've attached a CSV of my work email from the last 90 days. Columns: ${COLUMNS.join(", ")}. "folder" is inbox or sent. Work through it exactly as below and show your counts.

1. Ignore rows where folder is draft or junk. Group the rest into conversations by conversation_id. If it's blank, group by subject (without Re: or Fw:) and the other side's domain.
2. Our own domain is the one most of the inbox emails were sent to. Emails from our own domain are internal.
3. A ${n.request} is a conversation whose first email is in the inbox, from outside our domain, with any of these in the subject: ${n.keywords.join(", ")}.${n.files.length ? ` Or with an attached file ending ${n.files.join(", ")}.` : ""} Leave out automatic replies, out of office, delivery failures, newsletters, receipts and calendar invitations.
4. First reply: the first sent email in the conversation after the ${n.request} arrived. Use clock hours.
5. A quote: a sent email in the conversation with an attachment. Never followed up: nothing at all in the conversation after the quote, and the quote is more than 7 days old.

Then give me a one-page report:
- ${n.requests} in, by week and by weekday
- median time to first reply
- share answered the same day, within 24 hours and never (count "never" only for ${n.requests} at least a day old)
- quotes sent, and how many were never followed up
- the 10 oldest ${n.requests} with no reply: date, subject, domain
- who sends the first replies (the "by" column), if it's filled in
- one line: in the HBR study The Short Life of Online Sales Leads (2011), firms that replied within an hour were nearly seven times as likely to have a real conversation with the buyer as firms that waited longer, and 23% never replied at all.

Call it a rough count. Finally, list the subject of every conversation you counted, so I can tell you which ones are wrong, and recount when I do.`;
}

export function mailboxPrompt(n: Niche): string {
  return `Look at my inbox and sent mail for the last 90 days. Find emails from outside my company that are ${n.requests}: the subject mentions ${n.keywords.slice(0, 8).join(", ")} or similar. Leave out automatic replies and newsletters.

For each one, tell me when it arrived, and when I first replied, if I did. Then give me:
- how many came in
- the typical time to my first reply
- how many I answered the same day, within 24 hours, and never
- quotes I sent with an attachment where nothing happened afterwards for more than a week
- the 10 oldest with no reply, with the date and subject

If you can't see every email, say how many you looked at.`;
}
