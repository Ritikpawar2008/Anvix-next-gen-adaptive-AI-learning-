import { amber, arrow, arrowSmall, blue, coral, dot, green, ink, labelSvg, path, rect, violet } from './primitives.js';

// Free-body diagram on an inclined plane (N, mg, friction f, angle theta).
export const fbd_incline = () => [
  rect(2, 2, 96, 96, '#f8fbfe', '#c4d6e3', 0.9, 3),
  labelSvg(50, 8, 'FREE-BODY DIAGRAM · INCLINED PLANE', 3.2, '#3e5466'),
  // Inclined ramp
  path('M14 78H86V32Z', '#dfe8ef', ink, 1.6),
  // Angle arc theta
  path('M28 78A14 14 0 0 0 25.5 70.5', 'none', ink, 1.2),
  labelSvg(33, 74.5, 'θ', 3.4, ink),
  // Block rotated along incline
  `<g transform="translate(50 51) rotate(-32.5)"><rect x="-11" y="-15" width="22" height="15" rx="1.5" fill="#f7e2bc" stroke="${ink}" stroke-width="1.6"/></g>`,
  labelSvg(47, 47, 'm', 3.6, ink),
  // Center of mass dot
  dot(46.5, 46, 1.4, ink, ink, 0.5),
  // Weight mg straight down
  arrow('M46.5 46V74', coral),
  labelSvg(51.5, 71, 'mg', 3, coral, 'start'),
  // Normal force N perpendicular to incline
  arrow('M46.5 46L34.5 27', blue),
  labelSvg(29, 25, 'N (Normal)', 2.5, blue, 'end'),
  // Friction force up the slope
  arrow('M46.5 46L66 33.5', green),
  labelSvg(71, 30, 'f (Friction)', 2.5, green, 'start'),
  // Component note
  rect(10, 84, 80, 10, '#ffffff', '#bfd3e0', 1, 2),
  labelSvg(50, 90.2, 'mg sinθ (down slope)  ·  mg cosθ = N (perpendicular)', 2.5, ink),
].join('');

// Convex lens ray optics diagram (2 principal rays forming a real inverted image).
export const ray_optics = () => [
  rect(2, 2, 96, 96, '#f8fbfe', '#c4d6e3', 0.9, 3),
  labelSvg(50, 8, 'CONVEX LENS RAY DIAGRAM', 3.3, '#3e5466'),
  // Principal axis
  path('M5 52H95', 'none', '#7d92a3', 1.2),
  // Convex lens
  path('M50 18Q58 52 50 86Q42 52 50 18Z', '#d6effc', blue, 1.6),
  path('M50 18V86', 'none', blue, 0.8),
  // Focal points F & 2F
  ...[
    [22, '2F'],
    [36, 'F'],
    [64, 'F'],
    [78, '2F'],
  ].map(([x, lbl]) => dot(x, 52, 1.5, ink, ink, 0.5) + labelSvg(x, 58, lbl, 2.5, ink)).join(''),
  // Object arrow (left beyond 2F -> real inverted smaller image between F & 2F; here at ~1.6F -> beyond 2F)
  arrow('M18 52V32', green),
  labelSvg(18, 28, 'Object', 2.4, green),
  // Ray 1: parallel to axis, refracts through right F
  path('M18 32H50L82 77', 'none', coral, 1.5),
  arrowSmall('M30 32H39', coral),
  arrowSmall('M60 46L69 59', coral),
  // Ray 2: straight through optical center O
  path('M18 32L82 77', 'none', amber, 1.4),
  // Real inverted image arrow
  arrow('M82 52V77', violet),
  labelSvg(82, 83, 'Real Image', 2.3, violet),
  rect(10, 87, 80, 7.5, '#ffffff', '#bfd3e0', 0.9, 1.6),
  labelSvg(50, 91.9, '1/f  =  1/v  −  1/u   ·   Object beyond 2F → inverted image', 2.4, ink),
].join('');

// Bohr Atomic Model (K, L, M electron shells).
export const atom_bohr = () => [
  rect(2, 2, 96, 96, '#f8fbfe', '#c4d6e3', 0.9, 3),
  labelSvg(50, 8, 'BOHR ATOMIC STRUCTURE', 3.4, '#3e5466'),
  // Shells K, L, M
  dot(50, 50, 36, 'none', '#8ea8bd', 1.2),
  dot(50, 50, 25, 'none', '#5c8aa8', 1.3),
  dot(50, 50, 14.5, 'none', blue, 1.4),
  // Nucleus cluster
  dot(50, 50, 8, '#f7c5be', coral, 1.5),
  dot(48, 48, 2.2, coral, ink, 0.4),
  dot(52, 49, 2.2, '#b9c8d6', ink, 0.4),
  dot(49.5, 52.5, 2.2, coral, ink, 0.4),
  dot(52.5, 52, 2, '#b9c8d6', ink, 0.4),
  labelSvg(50, 62.5, 'Nucleus', 2.3, coral),
  // Electrons (e.g. Na-like 2,8,1 simplified visual)
  ...[
    [50, 35.5],
    [50, 64.5],
    [25, 50],
    [75, 50],
    [50, 25],
    [50, 75],
    [32.3, 32.3],
    [67.7, 32.3],
    [32.3, 67.7],
    [67.7, 67.7],
    [86, 50],
  ].map(([x, y]) => dot(x, y, 2.4, blue, '#063d59', 0.8)).join(''),
  labelSvg(50, 33, 'K (n=1)', 2.2, blue),
  labelSvg(50, 21.5, 'L (n=2)', 2.2, '#285e7d'),
  labelSvg(50, 12.2, 'M (n=3)', 2.2, '#4f6d82'),
  labelSvg(50, 93, '2n² shell capacity  ·  Sodium example (2, 8, 1)', 2.5, ink),
].join('');

// Galvanic (Daniell) electrochemical cell: Zn anode (-) -> e- -> Cu cathode (+).
export const galvanic_cell = () => [
  rect(2, 2, 96, 96, '#f8fbfe', '#c4d6e3', 0.9, 3),
  labelSvg(50, 8, 'GALVANIC ELECTROCHEMICAL CELL', 3.2, '#3e5466'),
  // External wire & Voltmeter
  path('M24 44V20H43M57 20H76V44', 'none', ink, 1.5),
  dot(50, 20, 7, '#fff7dc', amber, 1.6) + labelSvg(50, 21.5, 'V', 4, '#7d5610'),
  arrowSmall('M29 17.5H40', coral),
  labelSvg(34.5, 15, 'e⁻ flow', 2.4, coral),
  // Left beaker (ZnSO4) & Right beaker (CuSO4)
  path('M11 45H39V80H11Z', '#eef6fc', ink, 1.4),
  rect(12, 57, 26, 22, '#dcecf7', 'none', 0, 0.5),
  path('M61 45H89V80H61Z', '#eef6fc', ink, 1.4),
  rect(62, 57, 26, 22, '#9bd6f2', 'none', 0, 0.5),
  // Electrodes
  rect(19.5, 38, 8, 36, '#aebac4', ink, 1.3, 1),
  rect(72.5, 38, 8, 36, '#d68158', '#874427', 1.3, 1),
  // Salt bridge
  path('M31 64V40Q31 35 37 35H63Q69 35 69 40V64', 'none', '#e8edf2', 5),
  path('M31 64V40Q31 35 37 35H63Q69 35 69 40V64', 'none', '#6e8191', 1),
  labelSvg(50, 32.5, 'Salt Bridge', 2.4, ink),
  labelSvg(23.5, 86, 'Zn Anode (−)', 2.4, ink),
  labelSvg(23.5, 90, 'Oxidation', 2.1, coral),
  labelSvg(76.5, 86, 'Cu Cathode (+)', 2.4, ink),
  labelSvg(76.5, 90, 'Reduction', 2.1, blue),
].join('');
