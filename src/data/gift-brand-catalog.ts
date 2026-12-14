/** Picker headings, in order. A brand with no category (custom, left on Other) sits under Other. */
export const GIFT_CATEGORIES = [
  { key: 'marketplaces', label: 'Marketplaces', color: '#3A3F1F' },
  { key: 'electronics', label: 'Electronics', color: '#1F5F5A' },
  { key: 'fashion', label: 'Fashion & lifestyle', color: '#7A2E5A' },
  { key: 'beauty', label: 'Beauty, eyewear & jewellery', color: '#5E2A2A' },
  { key: 'home', label: 'Home & family', color: '#2E4A7A' },
  { key: 'food', label: 'Food & grocery', color: '#8A4B1F' },
  { key: 'travel', label: 'Travel, rides, movies & wallets', color: '#8A2D3C' },
  { key: 'other', label: 'Other', color: '#3A3F45' },
] as const;

type GiftCategory = (typeof GIFT_CATEGORIES)[number]['key'];

export const categoryOf = (key: string | null) =>
  GIFT_CATEGORIES.find((c) => c.key === key) ?? GIFT_CATEGORIES[7];

interface CatalogBrand {
  name: string;
  code: string;
  category: GiftCategory;
}

const group = (category: GiftCategory, list: [string, string][]): CatalogBrand[] =>
  list.map(([name, code]) => ({ name, code, category }));

/**
 * Built-in gift card brands (owner's list, 13 Dec 2026). Names only, taken as facts; the codes
 * are our own initials, shown on the category's colour when a brand has no logo (src/gifts/
 * brand-logos.ts). Names are how old typed brands link, so don't rename one.
 */
export const GIFT_BRAND_CATALOG: readonly CatalogBrand[] = [
  ...group('marketplaces', [
    ['Amazon', 'AMZ'],
    ['Amazon Pay', 'APY'],
    ['Amazon Shopping Voucher', 'ASV'],
    ['Amazon Fresh', 'AF'],
    ['Amazon Gold', 'AG'],
    ['Flipkart', 'FLP'],
    ['Myntra', 'MYN'],
    ['Ajio', 'AJ'],
    ['Nykaa', 'NYK'],
    ['Tata CLiQ', 'TC'],
    ['Meesho', 'MSH'],
    ['Snapdeal', 'SNP'],
    ['JioMart', 'JMR'],
    ['Tata Neu', 'TN'],
  ]),
  ...group('electronics', [
    ['Croma', 'CRM'],
    ['Reliance Digital', 'RD'],
    ['Vijay Sales', 'VS'],
    ['Samsung', 'SMS'],
    ['Apple', 'APL'],
    ['Google Play', 'GP'],
    ['OnePlus', 'OP'],
  ]),
  ...group('fashion', [
    ['Shoppers Stop', 'SS'],
    ['Lifestyle', 'LFS'],
    ['Pantaloons', 'PTL'],
    ['Westside', 'WS'],
    ['Max Fashion', 'MF'],
    ['Reliance Trends', 'RT'],
    ['Fabindia', 'FAB'],
    ['H&M', 'HM'],
    ['Zara', 'ZRA'],
    ['Uniqlo', 'UNQ'],
    ['Marks & Spencer', 'MS'],
    ['Nike', 'NKE'],
    ['Adidas', 'ADI'],
    ['Puma', 'PMA'],
    ['Bata', 'BTA'],
    ['Bewakoof', 'BWK'],
    ['Decathlon', 'DCT'],
  ]),
  ...group('beauty', [
    ['Purplle', 'PRP'],
    ['Lenskart', 'LNS'],
    ['Titan', 'TTN'],
    ['Tanishq', 'TNQ'],
    ['CaratLane', 'CL'],
    ['Joyalukkas', 'JOY'],
  ]),
  ...group('home', [
    ['IKEA', 'IKA'],
    ['Pepperfry', 'PPF'],
    ['Urban Company', 'UC'],
    ['FirstCry', 'FC'],
    ['Hamleys', 'HML'],
  ]),
  ...group('food', [
    ['Swiggy', 'SWG'],
    ['Zomato', 'ZMT'],
    ['Blinkit', 'BLK'],
    ['Zepto', 'ZPT'],
    ['BigBasket', 'BB'],
    ["Spencer's", 'SPN'],
    ['Starbucks', 'SBX'],
    ["Domino's", 'DOM'],
    ["McDonald's", 'MCD'],
    ['KFC', 'KFC'],
    ['Pizza Hut', 'PH'],
  ]),
  ...group('travel', [
    ['MakeMyTrip', 'MKM'],
    ['Cleartrip', 'CLR'],
    ['Yatra', 'YTR'],
    ['Uber', 'UBR'],
    ['Ola', 'OLA'],
    ['PVR INOX', 'PVR'],
    ['BookMyShow', 'BMS'],
    ['Taj', 'TAJ'],
    ['Paytm', 'PTM'],
    ['PhonePe', 'PPE'],
  ]),
];

/** A built-in brand's id is fixed, so two phones (and their backups) agree on it. */
export const builtinBrandId = (name: string) =>
  `gb-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const catalogBrand = (name: string) => GIFT_BRAND_CATALOG.find((b) => same(b.name, name));

/** A brand's tile: the built-in code, else up to three initials (or letters) of its name. */
export function brandCode(name: string) {
  const built = catalogBrand(name);
  if (built) return built.code;
  const words = name.toUpperCase().match(/[A-Z0-9]+/g) ?? [];
  const [first = ''] = words;
  return (words.length > 1 ? words.map((w) => w[0]).join('') : first).slice(0, 3);
}
