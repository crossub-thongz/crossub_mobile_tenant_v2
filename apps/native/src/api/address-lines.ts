/** Street on the first line. Suburb, state and postcode on the second, when the address has them. */
export function addressLines(full: string, suburb = ''): { street: string; locality: string } {
  const address = full.trim();
  const extra = suburb.trim();
  if (!address) return { street: 'Your property', locality: extra };
  const comma = address.indexOf(',');
  if (comma > 0) {
    const locality = address.slice(comma + 1).trim();
    return { street: address.slice(0, comma).trim(), locality: locality || extra };
  }
  if (extra && address.toLowerCase().endsWith(extra.toLowerCase()) && address.length > extra.length) {
    return {
      street: address.slice(0, address.length - extra.length).replace(/[,\s]+$/, ''),
      locality: extra,
    };
  }
  return { street: address, locality: extra && extra.toLowerCase() !== address.toLowerCase() ? extra : '' };
}
