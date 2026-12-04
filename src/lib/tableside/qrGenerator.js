import QRCode from 'qrcode';

/**
 * Resolves the public origin (protocol + host) for an incoming Next.js Request,
 * supporting localhost, LAN IP access, and reverse proxies (e.g. Vercel).
 *
 * @param {Request} request
 * @returns {string}
 */
export function getRequestBaseUrl(request) {
  const forwardedHost = request?.headers?.get?.('x-forwarded-host');
  const forwardedProto = request?.headers?.get?.('x-forwarded-proto');

  if (forwardedHost) {
    const proto = String(forwardedProto || 'https').split(',')[0].trim();
    const host = String(forwardedHost).split(',')[0].trim();
    return `${proto}://${host}`;
  }

  const urlObj = new URL(request.url);
  return `${urlObj.protocol}//${urlObj.host}`;
}

/**
 * Generates a high-contrast, scannable QR code PNG Data URL for a table ordering link.
 * Works completely offline without external third-party QR APIs.
 *
 * @param {string} url
 * @returns {Promise<string>}
 */
export async function generateQrDataUrl(url) {
  if (!url || typeof url !== 'string') {
    throw new Error('A valid URL is required to generate a QR code.');
  }

  return await QRCode.toDataURL(url, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#3b1510',
      light: '#ffffff',
    },
  });
}
