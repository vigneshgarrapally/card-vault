import { CardBlockedError, CardReadError, readEmvCard, type Transceive } from '@/nfc/emv';

// Fake cards only: test numbers from the networks' published test ranges.

const hex = (s: string) => (s.replace(/\s/g, '').match(/../g) ?? []).map((b) => parseInt(b, 16));
const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));
const OK = [0x90, 0x00];

/** One TLV: tag in hex, value bytes (short or 0x81 long form length). */
function tlv(tag: string, value: number[]): number[] {
  const len = value.length < 0x80 ? [value.length] : [0x81, value.length];
  return [...hex(tag), ...len, ...value];
}

const PPSE = hex('00A404000E 325041592E5359532E4444463031 00');
const selectAid = (aid: string) => [...hex('00A40400'), hex(aid).length, ...hex(aid), 0x00];

/** A fake card: maps a command (hex) to a response. Unknown commands get "file not found". */
function card(script: Record<string, number[]>) {
  const sent: string[] = [];
  const transceive: Transceive = (apdu) => {
    const key = apdu
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
    sent.push(key);
    return Promise.resolve(script[key] ?? [0x6a, 0x82]);
  };
  return { transceive, sent };
}
const key = (bytes: number[]) =>
  bytes
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();

const ppseResponse = (...aids: [string, number][]) => [
  ...tlv('6F', [
    ...tlv('84', ascii('2PAY.SYS.DDF01')),
    ...tlv('A5', [
      ...tlv(
        'BF0C',
        aids.flatMap(([aid, prio]) => tlv('61', [...tlv('4F', hex(aid)), ...tlv('87', [prio])])),
      ),
    ]),
  ]),
  ...OK,
];

const VISA = 'A0000000031010';
const MASTERCARD = 'A0000000041010';

describe('Visa style: PDOL, then track 2 straight from GET PROCESSING OPTIONS', () => {
  const pdol = hex('9F6604 9F0206 9F3704 5F2A02');
  const gpoReply = [
    ...tlv('77', [
      ...tlv('82', [0x20, 0x00]),
      ...tlv('57', hex('4111111111111111 D2903201 000000000F')),
    ]),
    ...OK,
  ];

  test('reads number and expiry', async () => {
    const { transceive, sent } = card({
      [key(PPSE)]: ppseResponse([VISA, 1]),
      [key(selectAid(VISA))]: [
        ...tlv('6F', [...tlv('84', hex(VISA)), ...tlv('A5', tlv('9F38', pdol))]),
        ...OK,
      ],
    });
    // GPO carries random bytes, so answer any 80A8 command.
    const t: Transceive = async (apdu) =>
      apdu[0] === 0x80 && apdu[1] === 0xa8 ? (sent.push(key(apdu)), gpoReply) : transceive(apdu);
    expect(await readEmvCard(t, new Date(2026, 11, 5))).toEqual({
      number: '4111111111111111',
      expiry_month: 3,
      expiry_year: 2029,
      name: null,
    });
    const gpo = hex(sent.find((s) => s.startsWith('80A8')) ?? '');
    // 80 A8 00 00 Lc 83 len [TTQ 4][amount 6][UN 4][currency 2] 00
    expect(gpo.slice(0, 7)).toEqual([0x80, 0xa8, 0x00, 0x00, 18, 0x83, 16]);
    expect(gpo.slice(7, 11)).toEqual([0x36, 0x00, 0x40, 0x00]);
    expect(gpo.slice(11, 17)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(gpo.slice(21, 23)).toEqual([0x03, 0x56]); // INR
    expect(gpo.at(-1)).toBe(0x00);
  });
});

describe('Mastercard style: no PDOL, data in a record listed by the AFL', () => {
  const records = [
    ...tlv('70', [
      ...tlv('5A', hex('5555555555554444')),
      ...tlv('5F24', hex('290331')),
      ...tlv('5F20', ascii('PERSON/TEST     ')),
    ]),
    ...OK,
  ];
  const script = {
    [key(PPSE)]: ppseResponse([MASTERCARD, 1]),
    [key(selectAid(MASTERCARD))]: [...tlv('6F', tlv('84', hex(MASTERCARD))), ...OK],
    '80A8000002830000': [...tlv('80', [0x19, 0x80, ...hex('08010100')]), ...OK],
    '00B2010C00': records,
  };

  test('reads number, expiry and name (SURNAME/GIVEN becomes GIVEN SURNAME)', async () => {
    expect(await readEmvCard(card(script).transceive)).toEqual({
      number: '5555555555554444',
      expiry_month: 3,
      expiry_year: 2029,
      name: 'TEST PERSON',
    });
  });

  test('61xx: fetches the rest with GET RESPONSE', async () => {
    const { transceive } = card({
      ...script,
      '00B2010C00': [0x61, records.length - 2],
      [`00C00000${(records.length - 2).toString(16).toUpperCase().padStart(2, '0')}`]: records,
    });
    expect((await readEmvCard(transceive)).number).toBe('5555555555554444');
  });

  test('6Cxx: resends with the length the card asked for', async () => {
    const { transceive } = card({
      ...script,
      '00B2010C00': [0x6c, 0x20],
      '00B2010C20': records,
    });
    expect((await readEmvCard(transceive)).number).toBe('5555555555554444');
  });
});

test('Amex: 15 digits padded with F', async () => {
  const AMEX = 'A00000002501';
  const { transceive } = card({
    [key(PPSE)]: ppseResponse([AMEX, 1]),
    [key(selectAid(AMEX))]: [...tlv('6F', tlv('84', hex(AMEX))), ...OK],
    '80A8000002830000': [
      ...tlv('77', [...tlv('5A', hex('378282246310005F')), ...tlv('5F24', hex('300131'))]),
      ...OK,
    ],
  });
  expect(await readEmvCard(transceive)).toMatchObject({
    number: '378282246310005',
    expiry_month: 1,
    expiry_year: 2030,
  });
});

test('no PPSE: tries the known payment apps (RuPay here)', async () => {
  const RUPAY = 'A0000005241010';
  const { transceive, sent } = card({
    [key(selectAid(RUPAY))]: [...tlv('6F', tlv('84', hex(RUPAY))), ...OK],
    '80A8000002830000': [...tlv('77', tlv('57', hex('6522000000000006D3012201'))), ...OK],
  });
  // 6522000000000006 passes Luhn
  expect(await readEmvCard(transceive)).toMatchObject({
    number: '6522000000000006',
    expiry_year: 2030,
  });
  expect(sent[0]).toBe(key(PPSE));
});

test('two payment apps: the higher priority one is read first, the next is tried if it fails', async () => {
  const { transceive, sent } = card({
    [key(PPSE)]: ppseResponse([VISA, 2], [MASTERCARD, 1]),
    [key(selectAid(MASTERCARD))]: [0x6a, 0x82],
    [key(selectAid(VISA))]: [...tlv('6F', tlv('84', hex(VISA))), ...OK],
    '80A8000002830000': [...tlv('77', tlv('57', hex('4111111111111111D2903201'))), ...OK],
  });
  expect((await readEmvCard(transceive)).number).toBe('4111111111111111');
  expect(sent.indexOf(key(selectAid(MASTERCARD)))).toBeLessThan(sent.indexOf(key(selectAid(VISA))));
});

test('Amex: the PDOL asks for reader capabilities (9F6E), which must not be zeros', async () => {
  const AMEX = 'A000000025010402';
  let gpo: number[] = [];
  const { transceive } = card({
    [key(PPSE)]: ppseResponse([AMEX, 1]),
    [key(selectAid(AMEX))]: [
      ...tlv('6F', [...tlv('84', hex(AMEX)), ...tlv('A5', tlv('9F38', hex('9F3501 9F6E04')))]),
      ...OK,
    ],
  });
  const t: Transceive = (apdu) => {
    if (apdu[1] !== 0xa8) return transceive(apdu);
    gpo = apdu;
    return Promise.resolve([...tlv('77', tlv('57', hex('378282246310005D3001201F'))), ...OK]);
  };
  expect((await readEmvCard(t)).number).toBe('378282246310005');
  expect(gpo.slice(5, 12)).toEqual([0x83, 5, 0x22, 0xd8, 0xe0, 0x00, 0x00]);
});

test('GPO refused and no number anywhere: the card blocks phone reads; each file stops at its first missing record', async () => {
  const { transceive, sent } = card({
    [key(PPSE)]: ppseResponse([MASTERCARD, 1]),
    [key(selectAid(MASTERCARD))]: [...tlv('6F', tlv('84', hex(MASTERCARD))), ...OK],
    '80A8000002830000': [0x69, 0x85],
    '00B2010C00': [...tlv('70', tlv('9F42', [0x03, 0x56])), ...OK],
  });
  await expect(readEmvCard(transceive)).rejects.toThrow(CardBlockedError);
  expect(sent).toContain('00B2020C00'); // file 1, record 2 tried
  expect(sent).not.toContain('00B2030C00'); // and no further
  expect(sent).toContain('00B2015400'); // file 10 reached
});

test('GPO refused, number in file 2 record 1', async () => {
  const { transceive } = card({
    [key(PPSE)]: ppseResponse([MASTERCARD, 1]),
    [key(selectAid(MASTERCARD))]: [...tlv('6F', tlv('84', hex(MASTERCARD))), ...OK],
    '80A8000002830000': [0x69, 0x85],
    '00B2011400': [
      ...tlv('70', [...tlv('5A', hex('5555555555554444')), ...tlv('5F24', hex('290331'))]),
      ...OK,
    ],
  });
  expect((await readEmvCard(transceive)).number).toBe('5555555555554444');
});

test('a blank name ("/") is no name', async () => {
  const { transceive } = card({
    [key(PPSE)]: ppseResponse([VISA, 1]),
    [key(selectAid(VISA))]: [...tlv('6F', tlv('84', hex(VISA))), ...OK],
    '80A8000002830000': [
      ...tlv('77', [...tlv('57', hex('4111111111111111D2903201')), ...tlv('5F20', ascii(' /'))]),
      ...OK,
    ],
  });
  expect((await readEmvCard(transceive)).name).toBeNull();
});

test('not a payment card: the error carries a trace of steps and status words', async () => {
  const err = await readEmvCard(card({}).transceive).catch((e: unknown) => e);
  expect(err).toBeInstanceOf(CardReadError);
  const trace = (err as CardReadError).trace;
  expect(trace).toMatch(/^SELECT PPSE 6A82 · SELECT A0000000031010 6A82 · /);
  expect(trace.split(' · ')).toHaveLength(8); // PPSE + the 7 known apps
});

test('the trace lists the PDOL tags and GPO status, never card data', async () => {
  const { transceive } = card({
    [key(PPSE)]: ppseResponse([VISA, 1]),
    [key(selectAid(VISA))]: [
      ...tlv('6F', [...tlv('84', hex(VISA)), ...tlv('A5', tlv('9F38', hex('9F6604')))]),
      ...OK,
    ],
  });
  const t: Transceive = (apdu) =>
    apdu[1] === 0xa8 ? Promise.resolve([0x69, 0x85]) : transceive(apdu);
  const err = (await readEmvCard(t).catch((e: unknown) => e)) as CardReadError;
  expect(err.trace).toContain(
    'SELECT PPSE 9000 · SELECT A0000000031010 9000 · FCI 6F(84 A5(9F38)) · PDOL 9F6604 · GPO(4) 6985',
  );
});

test('a number that fails the check digit is refused', async () => {
  const { transceive } = card({
    [key(PPSE)]: ppseResponse([VISA, 1]),
    [key(selectAid(VISA))]: [...tlv('6F', tlv('84', hex(VISA))), ...OK],
    '80A8000002830000': [...tlv('77', tlv('57', hex('4111111111111112D2903201'))), ...OK],
  });
  await expect(readEmvCard(transceive)).rejects.toThrow(CardReadError);
});

test('records past the first are read, and a refused record is skipped', async () => {
  const MC = MASTERCARD;
  const { transceive, sent } = card({
    [key(PPSE)]: ppseResponse([MC, 1]),
    [key(selectAid(MC))]: [...tlv('6F', tlv('84', hex(MC))), ...OK],
    '80A8000002830000': [
      ...tlv('77', [...tlv('82', [0x19, 0x80]), ...tlv('94', hex('08010200 10010100'))]),
      ...OK,
    ],
    '00B2010C00': [0x6a, 0x83],
    '00B2020C00': [...tlv('70', tlv('9F42', [0x03, 0x56])), ...OK],
    '00B2011400': [
      ...tlv('70', [...tlv('5A', hex('5555555555554444')), ...tlv('5F24', hex('290331'))]),
      ...OK,
    ],
  });
  expect((await readEmvCard(transceive)).number).toBe('5555555555554444');
  expect(sent).toContain('00B2011400');
});

test('a card that answers but holds no number', async () => {
  const { transceive } = card({
    [key(PPSE)]: ppseResponse([VISA, 1]),
    [key(selectAid(VISA))]: [...tlv('6F', tlv('84', hex(VISA))), ...OK],
    '80A8000002830000': [...tlv('80', [0x19, 0x80]), ...OK],
  });
  await expect(readEmvCard(transceive)).rejects.toThrow('No card number');
});
