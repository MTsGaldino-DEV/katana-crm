// Telefone brasileiro em dígitos com DDI 55, ou null. Cópia do MTsGaldino-SuperCRM.
function normalizePhone(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const text = String(raw).trim();
  const digits = text.replace(/\D/g, '');
  if (text.startsWith('+') && !digits.startsWith('55')) return null; // DDI estrangeiro explícito
  if (/^[1-9]\d{9,10}$/.test(digits)) return '55' + digits;
  return /^55[1-9]\d{9,10}$/.test(digits) ? digits : null;
}

// Celular: 11 dígitos nacionais com 9 depois do DDD. Fixo: 10. O resto não é telefone de contato.
function tipoDeTelefone(raw) {
  const nacional = normalizePhone(raw)?.slice(2);
  if (!nacional) return null;
  if (nacional.length === 11) return nacional[2] === '9' ? 'celular' : null;
  return /^[2-5]/.test(nacional.slice(2)) ? 'fixo' : null;
}

const linkDoWhatsapp = (raw) => (tipoDeTelefone(raw) === 'celular' ? `https://wa.me/${normalizePhone(raw)}` : null);

module.exports = { normalizePhone, tipoDeTelefone, linkDoWhatsapp };
