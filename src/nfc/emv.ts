import { randomBytes } from 'react-native-quick-crypto';

import { luhnValid } from '@/data/validation';

/**
 * Read a contactless payment card's number, expiry and (sometimes) name, as a payment
 * terminal would: SELECT the payment app, GET PROCESSING OPTIONS, READ RECORD.
 * Only reads; nothing is written to the card and no payment is started.
 */

export type Transceive = (apdu: number[]) => Promise<number[]>;

export interface CardRead {
  number: string;
  expiry_month: number;
  expiry_year: number;
  name: string | null;
}

export class CardReadError extends Error {
  override name = 'CardReadError';
  /** Steps and status words only (never card data), e.g. "SELECT PPSE 9000 · GPO(16) 6985". */
  trace = '';
}

/** The card refused GET PROCESSING OPTIONS and every record: its chip blocks contactless reads. */
export class CardBlockedError extends CardReadError {
  override name = 'CardBlockedError';
}

/** One line per command for the trace: command, AID or record, and the card's status word. */
function step(apdu: number[], res: number[]): string {
  const sw = toHex(res.slice(-2));
  switch (apdu[1]) {
    case 0xa4: {
      const aid = apdu.slice(5, 5 + (apdu[4] ?? 0));
      return `SELECT ${toHex(aid) === toHex(PPSE) ? 'PPSE' : toHex(aid)} ${sw}`;
    }
    case 0xa8:
      return `GPO(${String(apdu[6] ?? 0)}) ${sw}`;
    case 0xb2:
      return `READ ${String((apdu[3] ?? 0) >> 3)}/${String(apdu[2] ?? 0)} ${sw}`;
    default:
      return `${hexByte(apdu[1] ?? 0)} ${sw}`;
  }
}

interface Tlv {
  tag: string;
  value: number[];
  children: Tlv[];
}

/** BER-TLV as used by EMV. Padding bytes (00/FF) between objects are skipped. */
function parseTlv(bytes: number[]): Tlv[] {
  const out: Tlv[] = [];
  let i = 0;
  const at = (k: number) => bytes[k] ?? 0;
  while (i < bytes.length) {
    if (at(i) === 0x00 || at(i) === 0xff) {
      i++;
      continue;
    }
    const start = i;
    const constructed = (at(i) & 0x20) !== 0;
    if ((at(i++) & 0x1f) === 0x1f) while (at(i++) & 0x80);
    const tag = bytes.slice(start, i).map(hexByte).join('');
    let len = at(i++);
    if (len & 0x80) {
      const n = len & 0x7f;
      len = 0;
      for (let k = 0; k < n; k++) len = (len << 8) | at(i++);
    }
    const value = bytes.slice(i, i + len);
    i += len;
    out.push({ tag, value, children: constructed ? parseTlv(value) : [] });
  }
  return out;
}

const hexByte = (b: number) => b.toString(16).toUpperCase().padStart(2, '0');
const toHex = (bytes: number[]) => bytes.map(hexByte).join('');

const tagNames = (tlvs: Tlv[]): string =>
  tlvs.map((t) => (t.children.length ? `${t.tag}(${tagNames(t.children)})` : t.tag)).join(' ');

function findAll(tlvs: Tlv[], tag: string): Tlv[] {
  return tlvs.flatMap((t) => [...(t.tag === tag ? [t] : []), ...findAll(t.children, tag)]);
}
const find = (tlvs: Tlv[], tag: string) => findAll(tlvs, tag)[0]?.value;

/** Send a command; follow 61xx (more data) and 6Cxx (wrong length); throw unless 90 00. */
async function send(transceive: Transceive, apdu: number[]): Promise<number[]> {
  let r = await transceive(apdu);
  for (let tries = 0; tries < 4; tries++) {
    const [sw1, sw2] = [r.at(-2), r.at(-1) ?? 0];
    if (sw1 === 0x61) r = await transceive([0x00, 0xc0, 0x00, 0x00, sw2]);
    else if (sw1 === 0x6c) r = await transceive([...apdu.slice(0, -1), sw2]);
    else break;
  }
  if (r.length < 2 || r.at(-2) !== 0x90 || r.at(-1) !== 0x00)
    throw new CardReadError('Card refused');
  return r.slice(0, -2);
}

const select = (aid: number[]) => [0x00, 0xa4, 0x04, 0x00, aid.length, ...aid, 0x00];
const PPSE = Array.from('2PAY.SYS.DDF01', (c) => c.charCodeAt(0));

/** Payment apps tried when the card has no directory (PPSE). */
const KNOWN_AIDS = [
  'A0000000031010', // Visa
  'A0000000041010', // Mastercard
  'A0000005241010', // RuPay
  'A00000002501', // Amex
  'A0000000043060', // Maestro
  'A0000000032010', // Visa Electron
  'A0000001523010', // Discover / Diners
];
const fromHex = (h: string) => (h.match(/../g) ?? []).map((b) => parseInt(b, 16));

async function paymentApps(transceive: Transceive): Promise<number[][]> {
  try {
    const fci = parseTlv(await send(transceive, select(PPSE)));
    const apps = findAll(fci, '61')
      .map((e) => ({
        aid: find(e.children, '4F'),
        prio: (find(e.children, '87')?.[0] ?? 0xff) & 0x0f,
      }))
      .filter((a): a is { aid: number[]; prio: number } => a.aid !== undefined)
      .sort((a, b) => a.prio - b.prio);
    if (apps.length) return apps.map((a) => a.aid);
  } catch (e) {
    if (!(e instanceof CardReadError)) throw e;
  }
  return KNOWN_AIDS.map(fromHex);
}

/** Terminal values the card may ask for in its PDOL; anything else is sent as zeros. */
function terminalValue(tag: string, today: Date): number[] {
  const bcd = (n: number) => ((Math.floor(n / 10) % 10) << 4) | (n % 10);
  switch (tag) {
    case '9F66': // Terminal transaction qualifiers: contactless EMV, contact chip, online PIN, signature
      return [0x36, 0x00, 0x40, 0x00];
    case '9F1A': // Terminal country: India
    case '5F2A': // Currency: INR
      return [0x03, 0x56];
    case '9A':
      return [bcd(today.getFullYear() % 100), bcd(today.getMonth() + 1), bcd(today.getDate())];
    case '9F37': // Unpredictable number
      return [...randomBytes(4)];
    case '9F6E': // Amex reader capabilities: contact, mag stripe, EMV, mobile; online PIN, signature, CDCVM
      return [0xd8, 0xe0, 0x00, 0x00];
    case '9F35': // Terminal type: attended, offline with online capability
      return [0x22];
    default:
      return [];
  }
}

function pdolData(pdol: number[] | undefined, today: Date): number[] {
  if (!pdol) return [];
  const out: number[] = [];
  let i = 0;
  while (i < pdol.length) {
    const start = i;
    if (((pdol[i++] ?? 0) & 0x1f) === 0x1f) while ((pdol[i++] ?? 0) & 0x80);
    const tag = toHex(pdol.slice(start, i));
    const len = pdol[i++] ?? 0;
    const v = terminalValue(tag, today).slice(-len);
    out.push(...new Array<number>(len - v.length).fill(0), ...v);
  }
  return out;
}

async function readApp(
  transceive: Transceive,
  aid: number[],
  today: Date,
  log: string[],
): Promise<Tlv[]> {
  const fci = parseTlv(await send(transceive, select(aid)));
  const pdol = find(fci, '9F38');
  log.push(`FCI ${tagNames(fci)}`); // tag names only, never values
  if (pdol) log.push(`PDOL ${toHex(pdol)}`); // the tags the card asks for, not card data
  const data = pdolData(pdol, today);
  const gpoApdu = [0x80, 0xa8, 0x00, 0x00, data.length + 2, 0x83, data.length, ...data, 0x00];
  let gpo: Tlv[];
  try {
    gpo = parseTlv(await send(transceive, gpoApdu));
  } catch (e) {
    if (!(e instanceof CardReadError)) throw e;
    // Some Mastercards refuse GPO from a phone but still let their records be read.
    const records = await readAnyRecords(transceive, fci);
    if (!hasNumber(records)) throw new CardBlockedError('Card blocks phone reads');
    return records;
  }
  const found = [...fci, ...gpo];
  // Format 1 (tag 80): AIP (2 bytes) then AFL. Format 2 (tag 77): AFL in tag 94.
  const afl = find(gpo, '94') ?? find(gpo, '80')?.slice(2) ?? [];
  if (hasNumber(found)) return found;
  for (let k = 0; k + 3 < afl.length; k += 4) {
    const sfi = (afl[k] ?? 0) >> 3;
    for (let rec = afl[k + 1] ?? 1; rec <= (afl[k + 2] ?? 0); rec++) {
      found.push(...((await readRecord(transceive, sfi, rec)) ?? []));
      if (hasNumber(found)) return found;
    }
  }
  return found;
}

/** One record, or nothing if the card refuses it. */
async function readRecord(transceive: Transceive, sfi: number, rec: number): Promise<Tlv[] | null> {
  try {
    return parseTlv(await send(transceive, [0x00, 0xb2, rec, (sfi << 3) | 4, 0x00]));
  } catch (e) {
    if (!(e instanceof CardReadError)) throw e;
    return null;
  }
}

/** No AFL to go by: try files 1–10, records 1–10, moving on at the first missing record. */
async function readAnyRecords(transceive: Transceive, fci: Tlv[]): Promise<Tlv[]> {
  const found = [...fci];
  for (let sfi = 1; sfi <= 10; sfi++) {
    for (let rec = 1; rec <= 10; rec++) {
      const r = await readRecord(transceive, sfi, rec);
      if (!r) break;
      found.push(...r);
      if (hasNumber(found)) return found;
    }
  }
  return found;
}

/** Track 2 holds number and expiry; otherwise both the number (5A) and expiry (5F24) are needed. */
const hasNumber = (tlvs: Tlv[]) =>
  find(tlvs, '57') !== undefined ||
  find(tlvs, '9F6B') !== undefined ||
  (find(tlvs, '5A') !== undefined && find(tlvs, '5F24') !== undefined);

function extract(tlvs: Tlv[]): CardRead {
  const track2 = find(tlvs, '57') ?? find(tlvs, '9F6B');
  const [t2pan, t2rest] = track2 ? toHex(track2).split('D') : [];
  const number = (find(tlvs, '5A') ? toHex(find(tlvs, '5A') ?? []) : (t2pan ?? '')).replace(
    /F+$/,
    '',
  );
  const exp = find(tlvs, '5F24') ? toHex(find(tlvs, '5F24') ?? []) : (t2rest ?? '').slice(0, 4);
  if (!number) throw new CardReadError('No card number');
  if (!luhnValid(number)) throw new CardReadError('Card number failed its check digit');
  const expiry_year = 2000 + Number(exp.slice(0, 2));
  const expiry_month = Number(exp.slice(2, 4));
  if (!(expiry_month >= 1 && expiry_month <= 12)) throw new CardReadError('No expiry date');
  return { number, expiry_month, expiry_year, name: cardholder(find(tlvs, '5F20')) };
}

/** "SURNAME/GIVEN" → "GIVEN SURNAME"; blank or "/" → null. */
function cardholder(bytes: number[] | undefined): string | null {
  if (!bytes) return null;
  const raw = String.fromCharCode(...bytes).trim();
  const [surname = '', given = ''] = raw.split('/').map((s) => s.trim());
  return [given, surname].filter(Boolean).join(' ') || null;
}

export async function readEmvCard(transceive: Transceive, today = new Date()): Promise<CardRead> {
  const log: string[] = [];
  const traced: Transceive = async (apdu) => {
    const res = await transceive(apdu);
    log.push(step(apdu, res));
    return res;
  };
  let last = new CardReadError('Not a payment card');
  for (const aid of await paymentApps(traced)) {
    try {
      return extract(await readApp(traced, aid, today, log));
    } catch (e) {
      if (!(e instanceof CardReadError)) throw e;
      last = e;
    }
  }
  last.trace = log.join(' · ');
  throw last;
}
