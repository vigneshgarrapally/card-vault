import { render, screen } from '@testing-library/react-native';

import { GIFT_BRAND_CATALOG } from '@/data/gift-brand-catalog';
import { brandLogo } from '@/gifts/brand-logos';
import { GiftTile } from '@/gifts/gift-row';

test('built-in brands map to bundled logos; Amazon variants share one; others have none', () => {
  const amazon = brandLogo('Amazon');
  expect(amazon).toBeDefined();
  for (const v of ['Amazon Pay', 'amazon shopping voucher', 'Amazon Fresh', 'Amazon Gold']) {
    expect(brandLogo(v)).toBe(amazon);
  }
  expect(brandLogo('Flipkart')).not.toBe(amazon);
  expect(brandLogo('Ajio')).toBeUndefined(); // no clean logo found
  expect(brandLogo('Lulu Mall')).toBeUndefined(); // custom
  expect(GIFT_BRAND_CATALOG.filter((b) => brandLogo(b.name))).toHaveLength(61);
});

test('the tile shows the logo when there is one, else the letter code', async () => {
  await render(<GiftTile brand="Tanishq" category="beauty" />);
  expect(screen.queryByText('TNQ')).toBeNull();
  await render(<GiftTile brand="Ajio" category="marketplaces" />);
  expect(screen.getByText('AJ')).toBeTruthy();
  await render(<GiftTile brand="Lulu Mall" category={null} />);
  expect(screen.getByText('LM')).toBeTruthy();
});
