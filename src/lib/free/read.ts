// Reads one dropped file in the browser, by its name and first few bytes: a CSV comes back as rows to map, an .eml or
// .mbox as messages. Large mailboxes are read in slices. Nothing is uploaded.
import { MboxReader, parseEml, readCsv, type Mapping, type Msg } from "./mail";

export type Pending = { name: string; header: string[]; rows: string[][]; mapping: Mapping };

export async function readFile(f: File, onProgress: (s: string) => void): Promise<{ msgs?: Msg[]; csv?: Pending }> {
  const name = f.name.toLowerCase();
  const head = await f.slice(0, 4096).text();
  if (/\.(csv|tsv|txt)$/.test(name) && !/^From /.test(head)) {
    const { header, rows, mapping } = readCsv(await f.text());
    return { csv: { name: f.name, header, rows, mapping } };
  }
  if (/\.eml$/.test(name) || (!/^From /.test(head) && /^[\w-]+:/m.test(head))) {
    const m = parseEml(await f.text());
    return { msgs: m ? [m] : [] };
  }
  // .mbox, or a mailbox file with no extension: read in slices so a large file never sits in memory whole.
  const r = new MboxReader();
  const step = 8 * 1024 * 1024;
  const dec = new TextDecoder("utf-8");
  for (let at = 0; at < f.size; at += step) {
    const buf = new Uint8Array(await f.slice(at, at + step).arrayBuffer());
    r.push(dec.decode(buf, { stream: at + step < f.size }));
    onProgress(`Reading ${f.name}: ${Math.min(100, Math.round(((at + step) / f.size) * 100))}%, ${r.msgs.length.toLocaleString("en-GB")} emails so far`);
  }
  return { msgs: r.end() };
}

