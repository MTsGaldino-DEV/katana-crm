// Telefone brasileiro em dígitos com DDI 55, ou null. Cópia do MTsGaldino-SuperCRM.
function normalizePhone(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const text = String(raw).trim();
  const digits = text.replace(/\D/g, '');
  if (text.startsWith('+') && !digits.startsWith('55')) return null; // DDI estrangeiro explícito
  if (/^[1-9]\d{9,10}$/.test(digits)) return '55' + digits;
  return /^55[1-9]\d{9,10}$/.test(digits) ? digits : null;
}

module.exports = { normalizePhone };
