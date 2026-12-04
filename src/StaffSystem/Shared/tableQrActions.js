/**
 * Shared client-side helpers for downloading and printing scannable table session QR codes.
 */

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Downloads a crisp, branded PNG card containing the table number and scannable QR code.
 * Falls back to the raw QR PNG data URL if canvas rendering is unavailable.
 *
 * @param {{ qrDataUrl: string, tableNumber: number|string, queueNumber?: string|null }} options
 */
export function downloadTableQrPng({ qrDataUrl, tableNumber, queueNumber = null }) {
  if (!qrDataUrl) return;

  const filename = `UNLTD199-Table-${tableNumber || 'QR'}.png`;

  const triggerDownload = (href) => {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  try {
    const img = new Image();
    img.onload = () => {
      const width = 440;
      const height = 540;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        triggerDownload(qrDataUrl);
        return;
      }

      // White card background with maroon top accent bar
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = '#5a1d16';
      ctx.fillRect(0, 0, width, 74);

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = '700 22px Inter, Segoe UI, Arial, sans-serif';
      ctx.fillText('UNLTD 199', width / 2, 34);
      ctx.font = '500 13px Inter, Segoe UI, Arial, sans-serif';
      ctx.fillStyle = '#f5dfd5';
      ctx.fillText('Samgyupsal Korean Grill House', width / 2, 56);

      ctx.fillStyle = '#5a1d16';
      ctx.font = '800 28px Inter, Segoe UI, Arial, sans-serif';
      ctx.fillText(`Table ${tableNumber}`, width / 2, 118);

      ctx.fillStyle = '#7a6b63';
      ctx.font = '500 14px Inter, Segoe UI, Arial, sans-serif';
      ctx.fillText(
        queueNumber
          ? `Session QR · Queue ${queueNumber}`
          : 'Scan with phone camera to order',
        width / 2,
        142
      );

      // Draw scannable QR image
      const qrSize = 290;
      const qrX = (width - qrSize) / 2;
      const qrY = 162;
      ctx.strokeStyle = '#e8d5c4';
      ctx.lineWidth = 2;
      ctx.strokeRect(qrX - 8, qrY - 8, qrSize + 16, qrSize + 16);
      ctx.drawImage(img, qrX, qrY, qrSize, qrSize);

      ctx.fillStyle = '#7a6b63';
      ctx.font = '500 13px Inter, Segoe UI, Arial, sans-serif';
      ctx.fillText('Valid for current dining session only', width / 2, 496);

      triggerDownload(canvas.toDataURL('image/png'));
    };
    img.onerror = () => triggerDownload(qrDataUrl);
    img.src = qrDataUrl;
  } catch {
    triggerDownload(qrDataUrl);
  }
}

/**
 * Opens a clean print dialog containing one or more table session QR cards.
 *
 * @param {Array<{ table_number: number|string, capacity?: number, url: string, qr_data_url: string }>} entries
 * @param {{ queueNumber?: string|null, pax?: number|null, customerName?: string|null }} [meta]
 */
export function printTableQrCards(entries = [], meta = {}) {
  const validEntries = entries.filter((item) => item && item.qr_data_url);
  if (validEntries.length === 0) return;

  const printWin = window.open('', '_blank', 'width=560,height=720');
  if (!printWin) {
    alert('Pop-up blocked. Please allow pop-ups to print the QR code, or use Download QR instead.');
    return;
  }

  const partyLine = meta.queueNumber
    ? `Queue ${escapeHtml(meta.queueNumber)}${meta.pax ? ` · ${escapeHtml(meta.pax)} ${Number(meta.pax) === 1 ? 'Guest' : 'Guests'}` : ''}${meta.customerName ? ` · ${escapeHtml(meta.customerName)}` : ''}`
    : '';

  const cardsHtml = validEntries
    .map(
      (entry) => `
      <div class="qr-sheet">
        <div class="qr-sheet__brand">
          <div class="qr-sheet__logo">UNLTD 199</div>
          <div class="qr-sheet__sub">Samgyupsal Korean Grill House</div>
        </div>
        <h1 class="qr-sheet__table">Table ${escapeHtml(entry.table_number)}</h1>
        ${partyLine ? `<p class="qr-sheet__party">${partyLine}</p>` : ''}
        <p class="qr-sheet__hint">Scan this QR code with your phone camera to view the menu and place orders.</p>
        <div class="qr-sheet__box">
          <img src="${escapeHtml(entry.qr_data_url)}" alt="Table ${escapeHtml(entry.table_number)} QR Code" />
        </div>
        <p class="qr-sheet__url">${escapeHtml(entry.url || '')}</p>
        <p class="qr-sheet__foot">Unique session QR · Expires automatically when this dining session ends.</p>
      </div>`
    )
    .join('');

  printWin.document.open();
  printWin.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>UNLTD 199 - Table Session QR</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: Inter, "Segoe UI", Arial, sans-serif;
      background: #f6efe7;
      color: #2a1f1b;
      padding: 24px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 24px;
    }
    .qr-sheet {
      width: 100%;
      max-width: 380px;
      background: #ffffff;
      border: 2px solid #e8d5c4;
      border-radius: 16px;
      overflow: hidden;
      text-align: center;
      padding-bottom: 22px;
      page-break-after: always;
    }
    .qr-sheet:last-child { page-break-after: auto; }
    .qr-sheet__brand {
      background: #5a1d16;
      color: #ffffff;
      padding: 16px 20px;
      margin-bottom: 18px;
    }
    .qr-sheet__logo { font-size: 1.35rem; font-weight: 800; letter-spacing: 0.04em; }
    .qr-sheet__sub { font-size: 0.78rem; color: #f1dad0; margin-top: 2px; }
    .qr-sheet__table { font-size: 1.75rem; font-weight: 800; color: #5a1d16; margin: 0 16px 6px; }
    .qr-sheet__party { font-size: 0.88rem; font-weight: 600; color: #9b3d28; margin: 0 16px 6px; }
    .qr-sheet__hint { font-size: 0.84rem; color: #7a6b63; margin: 0 22px 16px; line-height: 1.4; }
    .qr-sheet__box {
      display: inline-block;
      padding: 10px;
      border: 1.5px solid #e8d5c4;
      border-radius: 12px;
      background: #ffffff;
      margin-bottom: 12px;
    }
    .qr-sheet__box img { width: 240px; height: 240px; display: block; }
    .qr-sheet__url {
      font-family: monospace;
      font-size: 0.72rem;
      color: #5a1d16;
      word-break: break-all;
      margin: 0 20px 8px;
    }
    .qr-sheet__foot { font-size: 0.74rem; color: #8a7468; margin: 0 20px; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .qr-sheet { border-color: #cccccc; box-shadow: none; }
    }
  </style>
</head>
<body>
  ${cardsHtml}
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 180);
    };
  </script>
</body>
</html>`);
  printWin.document.close();
}
