import type { Network } from './validation';

/** The networks offered on the card form, each with its variants (Amex has none). */
export const PICKABLE_NETWORKS = ['visa', 'mastercard', 'rupay', 'amex', 'diners'] as const;

export const VARIANTS: Record<Network, readonly string[]> = {
  visa: ['Classic', 'Gold', 'Platinum', 'Rewards', 'Signature', 'Infinite', 'Privilege', 'Other'],
  mastercard: ['Standard', 'Titanium', 'Platinum', 'World', 'World Elite', 'Other'],
  rupay: ['Classic', 'Platinum', 'Select', 'Eka', 'Other'],
  amex: [],
  diners: ['Standard', 'Premium', 'Black', 'Black Plus', 'Other'],
  discover: [],
  other: [],
};
