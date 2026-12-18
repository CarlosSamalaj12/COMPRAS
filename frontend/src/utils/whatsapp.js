import { formatDate } from './format.js';

/**
 * Normaliza un número telefónico para enlaces https://wa.me/<digitos>.
 * Si tiene 8 dígitos (formato local Guatemala), antepone 502 automáticamente.
 */
export function normalizeWhatsAppPhone(raw, defaultCountryCode = '502') {
  if (!raw) return '';
  let digits = String(raw).replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 8 && defaultCountryCode) {
    return `${defaultCountryCode}${digits}`;
  }
  return digits.length >= 10 ? digits : '';
}

export function buildWhatsAppQuoteMessage(request, supplierName = '') {
  if (!request) return '';
  const items =
    request.items?.length > 0
      ? request.items
      : [{ quantity: request.quantity || 1, description: request.description || '' }];

  const greeting = supplierName
    ? `Hola *${supplierName}*, te saludamos del Depto. de Compras.`
    : 'Hola, te saludamos del Depto. de Compras.';

  const lines = [
    greeting,
    `¿Nos podrías cotizar los siguientes productos (Solicitud #${request.id} · ${request.areaName})?`,
    ''
  ];

  items.forEach((item) => {
    lines.push(`• ${item.quantity} × ${item.description}`);
  });

  if (request.requestDate) {
    lines.push('');
    lines.push(`Fecha requerida: ${formatDate(request.requestDate)}`);
  }

  lines.push('');
  lines.push('¡Muchas gracias!');

  return lines.join('\n');
}

export function buildWhatsAppQuoteUrl(request, { phone = '', supplierName = '' } = {}) {
  const digits = normalizeWhatsAppPhone(phone);
  const text = encodeURIComponent(buildWhatsAppQuoteMessage(request, supplierName));
  return digits ? `https://wa.me/${digits}?text=${text}` : `https://wa.me/?text=${text}`;
}
