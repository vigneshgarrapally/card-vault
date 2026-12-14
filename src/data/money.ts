const rupees = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

/** Integer paise → "₹10,00,000" (Indian digit grouping). */
export const formatRupees = (paise: number) => `₹${rupees.format(paise / 100)}`;
