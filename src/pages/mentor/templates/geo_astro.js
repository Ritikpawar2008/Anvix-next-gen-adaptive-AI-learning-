import { arrowSmall, blue, coral, dot, ink, labelSvg, path, rect } from './primitives.js';

// Earth's internal layers cutaway (crust, mantle, outer core, inner core).
export const earth_layers = () => [
  rect(2, 2, 96, 96, '#f6fbfe', '#c4d6e3', 0.9, 3),
  labelSvg(50, 8, "EARTH'S INTERNAL LAYERS", 3.4, '#3e5466'),
  // Full concentric cutaway
  dot(50, 52, 38, '#5f7d5b', '#3a5237', 1.6),
  dot(50, 52, 35.5, '#d66838', '#8c3d1b', 1.2),
  dot(50, 52, 21.5, '#f2ab38', '#99640c', 1.2),
  dot(50, 52, 10.5, '#fff0a8', '#b88212', 1.2),
  // Top-right label guides
  labelSvg(50, 17, 'CRUST', 2.2, '#ffffff'),
  labelSvg(50, 29, 'MANTLE', 3.1, '#ffffff'),
  labelSvg(50, 41, 'OUTER CORE', 2.5, '#593305'),
  labelSvg(50, 53.3, 'INNER', 2.3, '#593305'),
  labelSvg(50, 57, 'CORE', 2.3, '#593305'),
  // Legend strip
  rect(6, 91, 88, 6.2, '#ffffff', '#bfd3e0', 0.9, 1.4),
  labelSvg(50, 95.1, 'Crust (solid) · Mantle (silicate rock) · Outer Core (liquid) · Inner Core (solid Fe-Ni)', 1.95, ink),
].join('');

// Tectonic plate boundaries cross-section (divergent ridge + convergent subduction).
export const plate_tectonics = () => [
  rect(2, 2, 96, 96, '#f6fbfe', '#c4d6e3', 0.9, 3),
  labelSvg(50, 8, 'PLATE TECTONICS BOUNDARIES', 3.3, '#3e5466'),
  // Ocean band & sky
  rect(4, 24, 92, 12, '#c8ebfa', 'none', 0, 0),
  // Mantle magma base
  rect(4, 52, 92, 34, '#e07a47', '#8c3e1b', 1.2, 1),
  labelSvg(50, 76, 'HOT MANTLE / CONVECTION', 3, '#fff6eb'),
  // Divergent plates separating (left)
  path('M4 35H21L24 31V50H4Z', '#7c96a6', ink, 1.2),
  path('M27 31L30 35H52L60 50H27Z', '#88a1b0', ink, 1.2),
  // Rising magma plume at mid-ocean ridge
  path('M22 65L24.5 34L26.5 34L29 65Z', '#f5b342', coral, 0.9),
  arrowSmall('M19 30H9', blue),
  arrowSmall('M31 30H43', blue),
  labelSvg(25.5, 21, 'Divergent Ridge', 2.4, coral),
  // Convergent subduction zone (right)
  path('M58 35H96V52H68L58 45Z', '#a8bf9b', '#4d6640', 1.2),
  path('M47 35H58L75 68L68 72L52 44H47Z', '#698394', ink, 1.2),
  // Volcano puff above subduction
  path('M76 35L81 26L86 35Z', '#8c7063', ink, 1),
  arrowSmall('M52 29L64 34', coral),
  labelSvg(76, 21, 'Convergent / Subduction', 2.3, '#523426'),
  labelSvg(50, 93, 'Crust plates float on slow convection currents in the mantle', 2.3, ink),
].join('');

// Solar system planet order diagram (illustrative spacing, NOT to scale).
export const solar_system = () => {
  const planets = [
    [23, 2.1, '#a6a09a', 'Mercury', 63],
    [29, 3.0, '#e3be84', 'Venus', 39],
    [36, 3.2, '#4b98d9', 'Earth', 63],
    [43, 2.5, '#d66847', 'Mars', 39],
    [59, 8.2, '#d9b28a', 'Jupiter', 68],
    [73, 6.4, '#e5cf9b', 'Saturn', 36],
    [84, 4.3, '#8dd4e8', 'Uranus', 64],
    [93, 4.1, '#4c6ec7', 'Neptune', 38],
  ];
  return [
    '<defs><clipPath id="ssClip"><rect x="2" y="2" width="96" height="96" rx="3"/></clipPath></defs>',
    rect(2, 2, 96, 96, '#0d1b2a', '#263e57', 1, 3),
    '<g clip-path="url(#ssClip)">',
    labelSvg(50, 9, 'SOLAR SYSTEM · ORDER OF PLANETS', 3.2, '#e2eef7'),
    // Sun arc on left
    `<circle cx="-4" cy="50" r="20" fill="#ffcf4a" stroke="#f59e0b" stroke-width="2"/>`,
    labelSvg(9, 51, 'SUN', 3.2, '#3d2200'),
    // Asteroid belt dots
    ...[34, 39, 44, 48, 53, 58, 63, 67].map((y, i) => dot(48.8 + (i % 2) * 1.4, y, 0.65, '#9cb0c2', 'none', 0)).join(''),
    labelSvg(49.5, 29, 'Asteroid Belt', 1.8, '#9cb0c2'),
    // Orbital guides + planets + crisp labels
    ...planets.map(([cx, r, col, name, ly]) => {
      const rings =
        name === 'Saturn'
          ? `<ellipse cx="${cx}" cy="50" rx="${r * 1.85}" ry="${r * 0.45}" fill="none" stroke="#d4bd89" stroke-width="1.3" transform="rotate(-16 ${cx} 50)"/>`
          : '';
      return rings + dot(cx, 50, r, col, '#dce8f2', 0.5) + labelSvg(cx, ly, name, 2.35, '#e8f1f8');
    }).join(''),
    labelSvg(50, 88, 'My Very Educated Mother Just Served Us Noodles', 2.2, '#9ec9e6'),
    labelSvg(50, 93.5, 'Illustrative sizes and distances — NOT to scale', 2.05, '#7c93a8'),
    '</g>',
  ].join('');
};
