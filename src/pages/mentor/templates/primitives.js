// Shared local SVG primitives for validated educational templates (0..100 viewBox).
export const blue = '#087aaf';
export const coral = '#ba4547';
export const green = '#2f7852';
export const amber = '#b57e22';
export const violet = '#5e5399';
export const ink = '#22384c';
export const pale = '#c9eaff';

export const path = (d, fill = 'none', stroke = ink, w = 1.35) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;

export const dot = (x, y, r, fill, stroke = ink, w = 1.2) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;

export const rect = (x, y, w, h, fill = 'none', stroke = ink, sw = 1.35, rx = 2) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;

export const arrow = (d, colour = blue) =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="1.8" marker-end="url(#${colour === blue || colour === '#044d73' ? 'cool' : 'warm'})"/>`;

export const arrowSmall = (d, colour = blue) =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="1.15" marker-end="url(#${colour === blue || colour === '#044d73' ? 'cool' : 'warm'})"/>`;

export const escXml = (s) =>
  String(s).replace(/&(?!amp;|lt;|gt;|quot;|#)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const labelSvg = (x, y, t, size = 3.2, fill = ink, anchor = 'middle') =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="sans-serif" font-weight="700" font-size="${size}" fill="${fill}">${escXml(t)}</text>`;

export function gearPath(cx, cy, rOuter, rInner, teeth) {
  const pts = [];
  const step = (2 * Math.PI) / (teeth * 2);
  for (let i = 0; i < teeth * 2; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = i * step;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join('L')}Z`;
}
