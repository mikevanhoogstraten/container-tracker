export const maxCartons = 2147483647;
export const maxInvoiceReferenceLength = 120;

export function isCambaySupplier(name) {
  return typeof name === 'string' && /^(cambay|cambay technopack pvt ltd)$/i.test(name.trim());
}

export function parseCartonTotal(raw) {
  const value = raw.trim();
  if (!value) return null;
  if (!/^\d+$/.test(value) || Number(value) > maxCartons) {
    throw new Error('Vul een heel aantal dozen in, zonder punten of komma’s.');
  }
  return Number(value);
}
