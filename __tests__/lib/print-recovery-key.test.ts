import * as Print from 'expo-print';

import { printRecoveryKey } from '@/lib/print-recovery-key';

jest.mock('expo-print', () => ({ printAsync: jest.fn(() => Promise.resolve()) }));

test('prints all six groups', async () => {
  await printRecoveryKey('AAAA-BBBB-CCCC-DDDD-EEEE-FFFF');
  const { html } = jest.mocked(Print.printAsync).mock.calls[0]?.[0] ?? {};
  for (const g of ['AAAA', 'BBBB', 'CCCC', 'DDDD', 'EEEE', 'FFFF']) {
    expect(html).toContain(`<span>${g}</span>`);
  }
});
