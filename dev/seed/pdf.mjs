/* Small PDFs of plain text, with a drawing of every page for the previews. */

const escapeXml = (text) =>
  text.replace(
    /[&<>]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c],
  );

// The standard fonts know the characters of Windows-1252 only.
const encode = (text) =>
  Buffer.from(
    text
      .replaceAll('–', '\x96')
      .replaceAll('„', '\x84')
      .replaceAll('“', '\x93')
      .replaceAll('€', '\x80')
      .replaceAll('…', '\x85')
      .replace(/[\\()]/g, '\\$&'),
    'latin1',
  ).toString('latin1');

function drawing({ title, lines }) {
  const text = lines
    .map(
      (line, i) =>
        `<text x="60" y="${140 + i * 24}" font-size="13">${escapeXml(line)}</text>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 595 842" font-family="Helvetica, Arial, sans-serif" fill="#1a1a1a"><rect width="595" height="842" fill="#fff"/><text x="60" y="90" font-size="20" font-weight="700">${escapeXml(title)}</text>${text}</svg>`;
}

/** `pages`: `{ title, lines }` each. */
export function pdf(pages) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];
  pages.forEach(({ title, lines }, i) => {
    const content = [
      `BT /F2 20 Tf 60 752 Td (${encode(title)}) Tj ET`,
      ...lines.map(
        (line, n) =>
          `BT /F1 13 Tf 60 ${702 - n * 24} Td (${encode(line)}) Tj ET`,
      ),
    ].join('\n');
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${6 + i * 2} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`,
      `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
    );
  });

  let file = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = file.length;
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    file += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return { bytes: Buffer.from(file, 'latin1'), pages: pages.map(drawing) };
}
