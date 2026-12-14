import { accountCopyText, cardCopyText } from '@/data/copy-all';

test('card: labelled lines, blanks skipped, CVV only when given', () => {
  expect(
    cardCopyText({
      name: 'Infinia',
      bank: 'HDFC Bank',
      name_on_card: 'TEST PERSON',
      number: '4111111111111111',
      expiry_month: 3,
      expiry_year: 2029,
    }),
  ).toBe(
    'Card: Infinia\nBank: HDFC Bank\nName on card: TEST PERSON\nNumber: 4111 1111 1111 1111\nExpiry: 03/29',
  );
  expect(
    cardCopyText({
      name: 'X',
      bank: 'B',
      name_on_card: null,
      number: '4111111111111111',
      expiry_month: 1,
      expiry_year: 2030,
    }),
  ).not.toContain('Name on card');
  expect(
    cardCopyText({
      name: 'X',
      bank: 'B',
      name_on_card: null,
      number: '4111111111111111',
      expiry_month: 1,
      expiry_year: 2030,
      cvv: '123',
    }),
  ).toBe('Card: X\nBank: B\nNumber: 4111 1111 1111 1111\nExpiry: 01/30\nCVV: 123');
});

test('account: holder name, number, IFSC, branch, UPI; blanks skipped, never the owner', () => {
  expect(
    accountCopyText({
      holder_name: 'Test Person',
      number: '50100123454521',
      ifsc: 'HDFC0001234',
      upi_id: 'test@hdfc',
      branch: 'Test branch',
    }),
  ).toBe(
    'Account holder: Test Person\nAccount number: 50100123454521\nIFSC: HDFC0001234\nBranch: Test branch\nUPI ID: test@hdfc',
  );
  expect(
    accountCopyText({
      holder_name: null,
      number: '50100123454521',
      ifsc: null,
      upi_id: null,
      branch: null,
    }),
  ).toBe('Account number: 50100123454521');
});
