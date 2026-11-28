/** Celular brasileiro: normaliza para 55DD9XXXXXXXX e formata para exibição. */
export function normalizePhone(input: string): string | null {
  let d = (input || '').replace(/\D/g, '');
  if (d.startsWith('55') && d.length === 13) d = d.slice(2);
  d = d.replace(/^0+/, '');
  if (!/^[1-9][0-9]9[0-9]{8}$/.test(d)) return null;
  return `55${d}`;
}

export function formatPhone(normalized: string): string {
  const d = normalized.replace(/\D/g, '').replace(/^55/, '');
  if (d.length !== 11) return normalized;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Máscara progressiva para o campo de celular: (51) 99999-9999 */
export function maskPhoneInput(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
