const CODE39_PATTERNS: Record<string, string> = {
  '0': 'nnnwwnwnn',
  '1': 'wnnwnnnnw',
  '2': 'nnwwnnnnw',
  '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw',
  '5': 'wnnwwnnnn',
  '6': 'nnwwwnnnn',
  '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn',
  '9': 'nnwwnnwnn',
  E: 'wnnnwwnnn',
  '*': 'nwnnwnwnn',
};

export interface BarcodeBar {
  x: number;
  width: number;
}

export function buildCode39Bars(code: string): { totalWidth: number; bars: BarcodeBar[] } {
  const sanitized = code.toUpperCase().replace(/[^0-9E]/g, '');
  const full = `*${sanitized}*`;
  let x = 0;
  const bars: BarcodeBar[] = [];

  for (const ch of full) {
    const pattern = CODE39_PATTERNS[ch];
    if (!pattern) continue;
    for (let i = 0; i < 9; i++) {
      const width = pattern[i] === 'w' ? 3 : 1;
      if (i % 2 === 0) {
        bars.push({ x, width });
      }
      x += width;
    }
    x += 1;
  }

  return { totalWidth: Math.max(1, x), bars };
}

export function buildCode39SvgString(code: string): string {
  const { totalWidth, bars } = buildCode39Bars(code);
  const rects = bars
    .map((b) => `<rect x="${b.x}" width="${b.width}" height="60" fill="#000"/>`)
    .join('');
  return `<svg viewBox="0 0 ${totalWidth} 60" preserveAspectRatio="none" role="img" aria-label="Barcode ${code}">${rects}</svg>`;
}
