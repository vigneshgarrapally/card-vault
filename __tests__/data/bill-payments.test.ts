import { listBillPayments, setBillPaid } from '@/data/bill-payments';
import { getCard, listCards } from '@/data/cards';

import { addCard } from '../../test-utils/fixtures';
import { vaultDb } from '../../test-utils/node-db';

test('marking a bill paid keeps every due date; Undo removes only that one', async () => {
  const db = await vaultDb();
  const { id } = await addCard(db);
  const { id: other } = await addCard(db, { name: 'Other' });
  await setBillPaid(db, id, '2026-11-18', true);
  await setBillPaid(db, id, '2026-12-18', true);
  await setBillPaid(db, id, '2026-12-18', true); // a second tap changes nothing
  await setBillPaid(db, other, '2026-12-18', true);

  const mine = await listBillPayments(db, id);
  expect(mine.map((p) => p.due_date)).toEqual(['2026-11-18', '2026-12-18']);
  expect(mine.every((p) => !Number.isNaN(Date.parse(p.marked_at)))).toBe(true);
  expect((await getCard(db, id))?.paid_dues?.split(',').sort()).toEqual([
    '2026-11-18',
    '2026-12-18',
  ]);

  await setBillPaid(db, id, '2026-12-18', false);
  expect((await listBillPayments(db, id)).map((p) => p.due_date)).toEqual(['2026-11-18']);
  expect(await listBillPayments(db)).toHaveLength(2);
  const cards = await listCards(db);
  expect(cards.find((c) => c.id === other)?.paid_dues).toBe('2026-12-18');
});
