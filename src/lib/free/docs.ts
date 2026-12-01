// The document reader's field lists, per niche, and the prompts built from them. The prompt works pasted into any
// AI; the JSON version is for the optional in-page call on the visitor's own key.
import type { NicheKey } from "./niche";

export type DocType = { key: string; name: string; fields: string[]; lines?: string[] };

const INVOICE: DocType = {
  key: "invoice", name: "Supplier invoice",
  fields: ["Supplier", "Invoice number", "Invoice date", "Your PO number", "Net total", "VAT", "Total due", "Due date", "Payment terms"],
  lines: ["Description", "Quantity", "Unit price", "Line total"],
};
const PO: DocType = {
  key: "po", name: "Purchase order",
  fields: ["Customer", "PO number", "PO date", "Buyer name", "Buyer email", "Delivery address", "Delivery date", "Payment terms", "Order total"],
  lines: ["Part number", "Description", "Revision", "Quantity", "Unit price", "Line total", "Due date"],
};

export const DOCS: Record<NicheKey, DocType[]> = {
  engineering: [
    {
      key: "rfq", name: "RFQ",
      fields: ["Customer", "Contact name", "Contact email", "RFQ reference", "Date received", "Quote needed by", "Delivery wanted by", "Delivery address", "Certificates or inspection needed"],
      lines: ["Part number", "Description", "Drawing number", "Revision", "Material", "Finish or treatment", "Quantities asked for"],
    },
    {
      key: "drawing", name: "Drawing title block",
      fields: ["Drawing number", "Title", "Revision", "Revision date", "Customer or company", "Material", "Finish", "General tolerance", "Units", "Scale", "Sheet", "Drawn by", "Approved by", "Notes that affect price (threads, heat treatment, critical tolerances)"],
    },
    PO,
    INVOICE,
  ],
  wholesale: [
    {
      key: "order", name: "Customer order",
      fields: ["Customer", "Account number", "Contact name", "Contact email or phone", "Their order reference", "Date ordered", "Delivery address", "Delivery date wanted", "Special instructions"],
      lines: ["Product code", "Description", "Quantity", "Unit", "Price quoted, if given"],
    },
    {
      key: "enquiry", name: "Price or stock enquiry",
      fields: ["Customer", "Account number", "Contact", "Date", "Needed by", "Delivery address"],
      lines: ["Product code", "Description", "Quantity", "Question (price, stock or lead time)"],
    },
    PO,
    INVOICE,
  ],
  general: [
    {
      key: "enquiry", name: "Enquiry",
      fields: ["Customer", "Contact name", "Email", "Phone", "What they want", "Where", "When by", "Budget, if given", "How they found you, if given"],
    },
    PO,
    INVOICE,
  ],
};

const RULES = `If a field isn't shown, write "Not shown". Don't guess and don't work anything out. Copy numbers, codes and dates exactly as written.`;

export function docPrompt(d: DocType): string {
  return `Read the attached ${d.name.toLowerCase()} and pull out these details into a table with two columns, Field and Value:
${d.fields.map((f) => `- ${f}`).join("\n")}
${d.lines ? `\nThen add a second table with one row per line on it, with these columns: ${d.lines.join(", ")}.\n` : ""}
${RULES}

Several documents? Give me one table instead, with one row per document and the fields above as the columns.`;
}

// For the in-page call: the same instructions, answered as JSON so the page can draw the table.
export function docPromptJson(d: DocType): string {
  return `Read the attached ${d.name.toLowerCase()}. ${RULES}

Reply with JSON only, no other text, in this shape:
{"fields": [{"field": "...", "value": "..."}]${d.lines ? `, "lines": [{${d.lines.map((l) => JSON.stringify(l) + ": \"...\"").join(", ")}}]` : ""}}

Fields, in this order: ${d.fields.join("; ")}.${d.lines ? ` One entry in "lines" per line on the document.` : ""}`;
}

export type Extracted = { fields: { field: string; value: string }[]; lines: Record<string, string>[] };

export function parseExtracted(text: string): Extracted | null {
  const s = text.indexOf("{");
  const e = text.lastIndexOf("}");
  if (s < 0 || e <= s) return null;
  try {
    const j = JSON.parse(text.slice(s, e + 1));
    const fields = Array.isArray(j.fields) ? j.fields.filter((f: unknown) => f && typeof f === "object").map((f: Record<string, unknown>) => ({ field: String(f.field ?? ""), value: String(f.value ?? "") })) : [];
    const lines = Array.isArray(j.lines) ? j.lines.filter((l: unknown) => l && typeof l === "object").map((l: Record<string, unknown>) => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, String(v ?? "")]))) : [];
    return fields.length || lines.length ? { fields, lines } : null;
  } catch {
    return null;
  }
}
