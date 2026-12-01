// The Request Book: a real .xlsx built in the browser. An .xlsx is a zip of XML files, so this writes the XML and a
// plain (stored, uncompressed) zip. Two sheets: Requests, one row per request with days waiting worked out, and
// Summary, with win rate and the rest as formulas. Excel, Google Sheets, Numbers and LibreOffice all open it.

export type BookRow = {
  request: string; customer: string; received?: number; replied?: number; quoted?: number; chased?: number;
  outcome?: "" | "Won" | "Lost"; value?: number; notes?: string;
};

const ROWS = 500; // rows with formulas ready

// ---------------------------------------------------------------- zip

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zip(files: { name: string; data: string }[]): Uint8Array {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = enc.encode(f.data);
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // names are UTF-8
    lv.setUint16(8, 0, true); // stored
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x21, true); // 1 Jan 1980
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    const cen = new Uint8Array(46 + name.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(14, 0x21, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    cen.set(name, 46);
    parts.push(local, data);
    central.push(cen);
    offset += local.length + data.length;
  }
  const cenSize = central.reduce((n, c) => n + c.length, 0);
  const endRec = new Uint8Array(22);
  const ev = new DataView(endRec.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cenSize, true);
  ev.setUint32(16, offset, true);
  const all = [...parts, ...central, endRec];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}

// ---------------------------------------------------------------- the workbook

export const xmlEsc = (s: string) =>
  s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Excel's date serial, in the visitor's own time.
export function serial(t: number): number {
  const d = new Date(t);
  const utc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes());
  return Math.round(((utc - Date.UTC(1899, 11, 30)) / 86400000) * 10000) / 10000;
}

const COLS = ["Request", "Customer", "Received", "Replied", "Quoted", "Chased", "Won or lost", "Value (£)", "Days waiting", "Notes"];
const col = (i: number) => String.fromCharCode(65 + i);

function str(ref: string, v: string, s = 0) { return `<c r="${ref}" t="inlineStr"${s ? ` s="${s}"` : ""}><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`; }
function num(ref: string, v: number, s = 0) { return `<c r="${ref}"${s ? ` s="${s}"` : ""}><v>${v}</v></c>`; }
function fx(ref: string, f: string, s = 0) { return `<c r="${ref}"${s ? ` s="${s}"` : ""}><f>${xmlEsc(f)}</f></c>`; }

// Styles: 0 plain, 1 header, 2 date, 3 money, 4 whole number, 5 percent, 6 label.
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="&quot;£&quot;#,##0"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9F24A"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="medium"><color rgb="FF111111"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="7">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="1" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function requestsSheet(rows: BookRow[]): string {
  const n = Math.max(ROWS, rows.length + 50);
  const out: string[] = [`<row r="1">${COLS.map((c, i) => str(`${col(i)}1`, c, 1)).join("")}</row>`];
  for (let i = 0; i < n; i++) {
    const r = i + 2;
    const x = rows[i];
    const cells: string[] = [];
    if (x) {
      cells.push(str(`A${r}`, x.request), str(`B${r}`, x.customer));
      ([["C", x.received], ["D", x.replied], ["E", x.quoted], ["F", x.chased]] as const).forEach(([c, v]) => { if (v) cells.push(num(`${c}${r}`, serial(v), 2)); });
      if (x.outcome) cells.push(str(`G${r}`, x.outcome));
      if (x.value) cells.push(num(`H${r}`, x.value, 3));
    }
    // Days from received to the first reply; still counting while there's no reply.
    cells.push(fx(`I${r}`, `IF(C${r}="","",IF(D${r}="",TODAY()-C${r},D${r}-C${r}))`, 4));
    if (x?.notes) cells.push(str(`J${r}`, x.notes));
    out.push(`<row r="${r}">${cells.join("")}</row>`);
  }
  const widths = [44, 26, 12, 12, 12, 12, 13, 12, 13, 40];
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>
<sheetData>${out.join("")}</sheetData>
<autoFilter ref="A1:J${n + 1}"/>
<dataValidations count="2">
<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="G2:G${n + 1}"><formula1>"Won,Lost"</formula1></dataValidation>
<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" sqref="C2:F${n + 1}"><formula1>1</formula1></dataValidation>
</dataValidations>
</worksheet>`;
}

const R = `Requests!`;
export const SUMMARY: [string, string, number][] = [
  ["Requests", `COUNTA(${R}A2:A${ROWS + 1000})`, 4],
  ["Not replied yet", `COUNTIFS(${R}C2:C${ROWS + 1000},"<>",${R}D2:D${ROWS + 1000},"")`, 4],
  ["Average days to first reply", `IFERROR(AVERAGEIFS(${R}I2:I${ROWS + 1000},${R}D2:D${ROWS + 1000},"<>"),"")`, 0],
  ["Quoted", `COUNT(${R}E2:E${ROWS + 1000})`, 4],
  ["Quoted, not chased, no result", `COUNTIFS(${R}E2:E${ROWS + 1000},"<>",${R}F2:F${ROWS + 1000},"",${R}G2:G${ROWS + 1000},"")`, 4],
  ["Won", `COUNTIF(${R}G2:G${ROWS + 1000},"Won")`, 4],
  ["Lost", `COUNTIF(${R}G2:G${ROWS + 1000},"Lost")`, 4],
  ["Win rate", `IFERROR(B7/(B7+B8),"")`, 5],
  ["Value won", `SUMIF(${R}G2:G${ROWS + 1000},"Won",${R}H2:H${ROWS + 1000})`, 3],
];

function summarySheet(): string {
  const rows = SUMMARY.map(([label, f, s], i) => `<row r="${i + 2}">${str(`A${i + 2}`, label, 6)}${fx(`B${i + 2}`, f, s)}</row>`);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<cols><col min="1" max="1" width="34" customWidth="1"/><col min="2" max="2" width="14" customWidth="1"/></cols>
<sheetData><row r="1">${str("A1", "Summary", 1)}${str("B1", "", 1)}</row>${rows.join("")}</sheetData>
</worksheet>`;
}

export function bookXlsx(rows: BookRow[]): Uint8Array {
  return zip([
    { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>` },
    { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: "xl/workbook.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="Requests" sheetId="1" r:id="rId1"/><sheet name="Summary" sheetId="2" r:id="rId2"/></sheets>
<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Requests!$A$1:$J$${Math.max(ROWS, rows.length + 50) + 1}</definedName></definedNames>
<calcPr calcId="191029" fullCalcOnLoad="1"/>
</workbook>` },
    { name: "xl/_rels/workbook.xml.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>` },
    { name: "xl/styles.xml", data: STYLES },
    { name: "xl/worksheets/sheet1.xml", data: requestsSheet(rows) },
    { name: "xl/worksheets/sheet2.xml", data: summarySheet() },
  ]);
}

// The same columns as a CSV, for anyone who'd rather. Cells that a spreadsheet would run as a formula are quoted
// with a leading apostrophe.
export function bookCsv(rows: BookRow[]): string {
  const d = (t?: number) => {
    if (!t) return "";
    const x = new Date(t);
    return `${String(x.getDate()).padStart(2, "0")}/${String(x.getMonth() + 1).padStart(2, "0")}/${x.getFullYear()}`;
  };
  const cell = (v: string) => {
    const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [COLS.join(",")];
  for (const r of rows) lines.push([r.request, r.customer, d(r.received), d(r.replied), d(r.quoted), d(r.chased), r.outcome ?? "", r.value ? String(r.value) : "", "", r.notes ?? ""].map(cell).join(","));
  return lines.join("\r\n") + "\r\n";
}

// Excel rejects a text cell that starts like a formula only when it's a formula; inline strings are always text,
// so subjects such as "=SUM(...)" stay as words. Exported for the tests.
export const _internal = { requestsSheet, summarySheet };
