// A minimal PDF writer: one JPEG per page, stored as it is. LinkedIn shows such a file as a carousel.

/** Width, height and colour channels, read from the JPEG's frame header. */
function jpegInfo(b) {
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) break;
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: b[i + 5] << 8 | b[i + 6], w: b[i + 7] << 8 | b[i + 8], channels: b[i + 9] };
    i += 2 + (b[i + 2] << 8 | b[i + 3]);
  }
  throw new Error('The image could not be read.');
}

/** @param images [Uint8Array] JPEG files, one for each page */
export function makePdf(images, title = '') {
  const enc = new TextEncoder(), parts = [], at = [];
  let size = 0;
  const put = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); size += b.length; };
  const object = (n, dict, stream) => {
    at[n] = size;
    put(`${n} 0 obj\n${dict}\n`);
    if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); }
    put('endobj\n');
  };
  const hex = [...`\ufeff${title}`].flatMap((c) => c.split('')).map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');

  put('%PDF-1.4\n');
  put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // Marks the file as binary.
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${images.length} /Kids [${images.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}] >>`);
  object(3, `<< /Title <${hex}> >>`);
  images.forEach((bytes, i) => {
    const { w, h, channels } = jpegInfo(bytes), n = 4 + i * 3, draw = enc.encode(`q ${w} 0 0 ${h} 0 0 cm /I Do Q`);
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /I ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    object(n + 1, `<< /Length ${draw.length} >>`, draw);
    object(n + 2, `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /BitsPerComponent 8 /ColorSpace /${channels === 1 ? 'DeviceGray' : 'DeviceRGB'} /Filter /DCTDecode /Length ${bytes.length} >>`, bytes);
  });
  const start = size, count = at.length;
  put(`xref\n0 ${count}\n0000000000 65535 f \n${at.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  put(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
