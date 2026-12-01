// The reply kit: four replies per niche, with the firm's name, the sender's name and the reply time filled in.
import type { NicheKey } from "./niche";

export type Kit = { name: string; firm: string; within: string; chaseDays: number };
export type Reply = { key: string; title: string; when: string; subject: string; body: string };

const sign = (k: Kit) => `Thanks,\n${k.name.trim() || "Your name"}\n${k.firm.trim() || "Your firm"}`;

export const WITHIN = ["the same day", "1 working day", "2 working days", "3 working days"];

export function replies(n: NicheKey, k: Kit): Reply[] {
  const s = sign(k);
  if (n === "engineering") return [
    { key: "ack", title: "Acknowledge an RFQ", when: "The moment it lands.", subject: "Re: your RFQ", body: `Hi,\n\nThanks for your RFQ. We’ve got it and the drawings, and we’ll come back to you with a price within ${k.within}.\n\nIf the quantity or revision changes before then, just reply to this email.\n\n${s}` },
    { key: "chase", title: "Chase a quiet quote", when: `${k.chaseDays} days after the quote, if you’ve heard nothing.`, subject: "Re: our quote", body: `Hi,\n\nJust checking our quote reached you. Happy to go through it, or look again at quantity, material or lead time if that helps.\n\nIs it still live on your side?\n\n${s}` },
    { key: "decline", title: "Decline politely", when: "When it isn’t for you.", subject: "Re: your RFQ", body: `Hi,\n\nThanks for thinking of us. We’re going to pass on this one, as it isn’t a good fit for our machines and lead times right now.\n\nWe’d be glad to look at the next one.\n\n${s}` },
    { key: "missing", title: "Ask for missing details", when: "Before you can price it.", subject: "Re: your RFQ", body: `Hi,\n\nThanks for the RFQ. To price it properly we need a few things:\n\n- the latest drawing, as a PDF, and a STEP file if you have one\n- the quantities, and whether it’s a one-off or repeat\n- material and finish, if they aren’t on the drawing\n- the date you need them by\n\nSend those over and we’ll come back to you within ${k.within}.\n\n${s}` },
  ];
  if (n === "wholesale") return [
    { key: "ack", title: "Acknowledge an order", when: "The moment it lands.", subject: "Re: your order", body: `Hi,\n\nThanks for your order. We’ve got it and we’ll confirm stock and delivery within ${k.within}.\n\nIf anything changes before then, just reply to this email.\n\n${s}` },
    { key: "chase", title: "Chase a quiet quote", when: `${k.chaseDays} days after the prices, if you’ve heard nothing.`, subject: "Re: our prices", body: `Hi,\n\nJust checking our prices reached you. Happy to look again at quantities or delivery if that helps.\n\nShall we go ahead?\n\n${s}` },
    { key: "decline", title: "Decline politely", when: "When you can’t supply it.", subject: "Re: your enquiry", body: `Hi,\n\nThanks for asking. We can’t supply this one at the moment, so we won’t keep you waiting.\n\nWe’d be glad to help with the next order.\n\n${s}` },
    { key: "missing", title: "Ask for missing details", when: "Before you can process it.", subject: "Re: your order", body: `Hi,\n\nThanks for the order. So we get it right, can you send:\n\n- your account number\n- the product codes and quantities\n- the delivery address and the day you need it\n- your PO number, if you use one\n\nWe’ll confirm within ${k.within} of hearing back.\n\n${s}` },
  ];
  return [
    { key: "ack", title: "Acknowledge an enquiry", when: "The moment it lands.", subject: "Re: your enquiry", body: `Hi,\n\nThanks for getting in touch. We’ve got your enquiry and we’ll come back to you within ${k.within}.\n\nIf anything changes before then, just reply to this email.\n\n${s}` },
    { key: "chase", title: "Chase a quiet quote", when: `${k.chaseDays} days after the quote, if you’ve heard nothing.`, subject: "Re: our quote", body: `Hi,\n\nJust checking our quote reached you. Happy to talk it through or change anything that doesn’t fit.\n\nIs it still something you’d like to go ahead with?\n\n${s}` },
    { key: "decline", title: "Decline politely", when: "When it isn’t for you.", subject: "Re: your enquiry", body: `Hi,\n\nThanks for thinking of us. We’re going to pass on this one, as it isn’t something we can do well right now.\n\nWe’d be glad to hear from you again.\n\n${s}` },
    { key: "missing", title: "Ask for missing details", when: "Before you can quote.", subject: "Re: your enquiry", body: `Hi,\n\nThanks for your enquiry. To give you a proper price we need a few things:\n\n- what you need, in as much detail as you have\n- where, and by when\n- any photos or drawings\n\nSend those over and we’ll come back to you within ${k.within}.\n\n${s}` },
  ];
}

// One text file with every reply, to keep or share round the office.
export function kitText(list: Reply[]): string {
  return list.map((r) => `${r.title.toUpperCase()}\nUse: ${r.when}\nSubject: ${r.subject}\n\n${r.body}\n`).join("\n\n");
}
