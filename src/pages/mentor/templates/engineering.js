import { amber, arrowSmall, blue, coral, dot, gearPath, green, ink, labelSvg, path, rect, violet } from './primitives.js';

// Four-stroke internal combustion engine cutaway + 4-stroke cycle strip.
export const engine_4stroke = () => [
  rect(2, 2, 96, 96, '#f8fbfe', '#c4d6e3', 0.9, 3),
  labelSvg(50, 7, 'FOUR-STROKE INTERNAL COMBUSTION ENGINE', 3.1, '#3e5466'),
  // Outer cylinder block walls
  path('M25 18H75V59H69V24H31V59H25Z', '#c9d2d9', '#4a5a66', 1.4),
  // Intake port & valve (left)
  path('M11 22H33V27H11Z', '#d6eefc', blue, 1),
  path('M35 16V26M31 26.5H39', 'none', blue, 2),
  labelSvg(17, 20, 'INTAKE', 2.2, blue),
  // Exhaust port & valve (right)
  path('M67 22H89V27H67Z', '#fce2dd', coral, 1),
  path('M65 16V26M61 26.5H69', 'none', coral, 2),
  labelSvg(83, 20, 'EXHAUST', 2.2, coral),
  // Spark plug (center top)
  rect(47.2, 8.5, 5.6, 13.5, '#f0f3f5', ink, 1.1, 1),
  path('M48.5 22H51.5V25.5', 'none', ink, 1.1),
  path('M50 26L48 29L51 30L49 33', 'none', '#e89b15', 1.3),
  labelSvg(62, 12.5, 'Spark Plug', 2.3, '#8a580c', 'start'),
  // Combustion chamber glow
  rect(31.5, 24.5, 37, 13.5, '#ffe5b8', 'none', 0, 1),
  labelSvg(50, 34, 'COMBUSTION CHAMBER', 2.2, '#8c4b14'),
  // Piston crown & rings
  rect(31.5, 38, 37, 11.5, '#adb9c4', ink, 1.3, 1.2),
  path('M31.5 41H68.5M31.5 43.8H68.5', 'none', '#596873', 0.9),
  labelSvg(50, 47.6, 'PISTON', 2.8, ink),
  // Connecting rod
  path('M48 49.5H52L54.5 68H45.5Z', '#94a3b0', ink, 1.2),
  dot(50, 48, 2.2, '#eef2f5', ink, 1),
  // Crankshaft housing + crank arm
  dot(50, 70, 11, '#e7edf2', '#647582', 1.3),
  dot(50, 70, 5.2, '#7d8f9e', ink, 1.2),
  arrowSmall('M63 66A14 14 0 0 1 60 79', coral),
  labelSvg(76, 71, 'Crankshaft', 2.4, ink, 'start'),
  // 4-stroke sequence strip
  ...[
    ['1. INTAKE', '#d9f1fc', blue],
    ['2. COMPRESS', '#f5f1ff', violet],
    ['3. POWER', '#fde2dc', coral],
    ['4. EXHAUST', '#edf2f7', ink],
  ].map(([t, bg, col], i) => rect(5 + i * 23, 85, 21, 9.5, bg, col, 1, 1.8) + labelSvg(15.5 + i * 23, 91, t, 2.2, col)),
].join('');

// Meshed spur gear train with rotation directions and ratio summary.
export const gear_system = () => [
  rect(2, 2, 96, 96, '#f8fbfe', '#c4d6e3', 0.9, 3),
  labelSvg(50, 8, 'SPUR GEAR SYSTEM &amp; RATIO', 3.4, '#3e5466'),
  // Driver gear (smaller, 12 teeth)
  path(gearPath(31, 50, 16, 12.8, 12), '#d9f1fc', blue, 1.4),
  dot(31, 50, 4.2, '#ffffff', ink, 1.3),
  arrowSmall('M21 38A15 15 0 0 1 39 36', blue),
  labelSvg(31, 27, 'DRIVER (Z₁)', 2.8, blue),
  labelSvg(31, 74, 'Higher Speed', 2.3, '#3b647d'),
  // Driven gear (larger, 18 teeth)
  path(gearPath(67, 50, 23, 19.5, 18), '#fde4df', coral, 1.4),
  dot(67, 50, 5.2, '#ffffff', ink, 1.3),
  arrowSmall('M78 30A22 22 0 0 0 56 30', coral),
  labelSvg(67, 21, 'DRIVEN (Z₂)', 2.8, coral),
  labelSvg(67, 79, 'Higher Torque', 2.3, '#8f3f41'),
  // Pitch mesh callout
  dot(45.5, 50, 2, '#f4c542', ink, 0.9),
  labelSvg(45.5, 62, 'Mesh', 2.2, '#7d5b0c'),
  // Ratio strip
  rect(10, 84, 80, 10, '#ffffff', '#bfd3e0', 1, 2),
  labelSvg(50, 90.2, 'Gear Ratio = Z₂ / Z₁  =  ω₁ / ω₂  =  τ₂ / τ₁', 2.75, ink),
].join('');

// Hydraulic press (Pascal's Law: equal fluid pressure transmits force multiplication).
export const hydraulic_press = () => [
  rect(2, 2, 96, 96, '#f8fbfe', '#c4d6e3', 0.9, 3),
  labelSvg(50, 8, "HYDRAULIC SYSTEM · PASCAL'S LAW", 3.3, '#3e5466'),
  // U-shaped cylinder container filled with fluid
  path('M16 36H32V62H56V36H88V79H16Z', '#d6e3eb', '#4d6170', 1.6),
  path('M17.5 44H30.5V63.5H57.5V44H86.5V77.5H17.5Z', '#74c4ec', blue, 1),
  // Small input piston (A1)
  rect(17, 36, 14, 7.5, '#7c8f9e', ink, 1.3, 0.8),
  rect(22.2, 22, 3.6, 14, '#aebbc4', ink, 1),
  arrowSmall('M24 11V21', coral),
  labelSvg(24, 10.5, 'F₁ (Small Input)', 2.4, coral),
  labelSvg(24, 52, 'A₁', 3.1, '#083a54'),
  // Large output piston (A2)
  rect(57, 36, 30, 8, '#7c8f9e', ink, 1.3, 0.8),
  rect(69.5, 22, 5, 14, '#aebbc4', ink, 1),
  arrowSmall('M72 21V11', blue),
  labelSvg(72, 10.5, 'F₂ (Large Output)', 2.4, blue),
  labelSvg(72, 52, 'A₂', 3.4, '#083a54'),
  // Pressure arrows inside fluid
  arrowSmall('M24 68H44', '#044d73'),
  arrowSmall('M46 70H68', '#044d73'),
  arrowSmall('M72 68V47', '#044d73'),
  labelSvg(44, 75, 'Equal Pressure P throughout fluid', 2.4, '#053b57'),
  // Formula bar
  rect(12, 84, 76, 10, '#ffffff', '#bfd3e0', 1, 2),
  labelSvg(50, 90.2, 'P = F₁ / A₁  =  F₂ / A₂   →   F₂ = F₁ · (A₂ / A₁)', 2.8, ink),
].join('');

// DC Electric Motor schematic.
export const electric_motor = () => [
  rect(2, 2, 96, 96, '#f8fbfe', '#c4d6e3', 0.9, 3),
  labelSvg(50, 8, 'DC ELECTRIC MOTOR PRINCIPLE', 3.3, '#3e5466'),
  // North and South magnet poles
  rect(8, 28, 18, 34, '#f7beb8', coral, 1.6, 2) + labelSvg(17, 47, 'N', 6.5, coral),
  rect(74, 28, 18, 34, '#cce9fa', blue, 1.6, 2) + labelSvg(83, 47, 'S', 6.5, blue),
  // Magnetic field lines
  ...[34, 45, 56].map((y) => `<path d="M27 ${y}H73" stroke="#9ab8cc" stroke-dasharray="3 2" stroke-width="1"/>`).join(''),
  labelSvg(50, 23, 'Magnetic Field (B) →', 2.4, '#466980'),
  // Armature coil loop
  path('M37 34H63V56H54V66M46 66V56H37Z', 'none', '#d47c24', 2.6),
  arrowSmall('M37 48V38', coral),
  arrowSmall('M63 41V51', blue),
  labelSvg(50, 46, 'COIL', 2.8, '#8a4c0e'),
  // Split-ring commutator
  path('M43 68A7 7 0 0 1 49 68M51 68A7 7 0 0 1 57 68', 'none', amber, 3.2),
  labelSvg(72, 71, 'Commutator', 2.2, '#7a520c', 'start'),
  // Carbon brushes
  rect(36.5, 67, 5, 6.5, '#465461', ink, 1, 0.8),
  rect(58.5, 67, 5, 6.5, '#465461', ink, 1, 0.8),
  labelSvg(24, 71, 'Brushes', 2.2, ink),
  // DC battery wires
  path('M39 73.5V86H45M61 73.5V86H55', 'none', ink, 1.4),
  path('M46 82V90M49 84V88M52 82V90M55 84V88', 'none', ink, 2),
  labelSvg(50, 94.5, '+  DC Battery  −', 2.5, ink),
].join('');

// Simply supported triangular truss (Warren-style).
export const truss = () => [
  rect(2, 2, 96, 96, '#f8fbfe', '#c4d6e3', 0.9, 3),
  labelSvg(50, 8, 'SIMPLY SUPPORTED STRUCTURAL TRUSS', 3.1, '#3e5466'),
  // Applied load arrow at apex
  arrowSmall('M50 12V28', coral),
  labelSvg(50, 11, 'Load P', 2.8, coral),
  // Truss outline: bottom chord (tension), top chords (compression), diagonals
  path('M15 66H85', 'none', blue, 3),
  path('M15 66L50 31L85 66', 'none', coral, 3),
  path('M32.5 48.5L50 66L67.5 48.5M50 31V66', 'none', ink, 1.9),
  // Pin joints
  ...[
    [15, 66],
    [50, 66],
    [85, 66],
    [32.5, 48.5],
    [67.5, 48.5],
    [50, 31],
  ].map(([x, y]) => dot(x, y, 2.5, '#ffffff', ink, 1.3)).join(''),
  // Pin support (left) + Roller support (right)
  path('M15 66L9 76H21Z', '#cad6df', ink, 1.2) + path('M6 76H24', 'none', ink, 1.6),
  path('M85 66L79 74H91Z', '#cad6df', ink, 1.2) + dot(81.5, 76.2, 1.9, '#ffffff', ink, 1) + dot(88.5, 76.2, 1.9, '#ffffff', ink, 1) + path('M76 78.2H94', 'none', ink, 1.6),
  // Reactions
  arrowSmall('M15 86V77.5', green),
  arrowSmall('M85 86V79.5', green),
  labelSvg(15, 90, 'Pin (R₁)', 2.3, green),
  labelSvg(85, 90, 'Roller (R₂)', 2.3, green),
  labelSvg(27, 41, 'Compression', 2.2, coral),
  labelSvg(73, 41, 'Compression', 2.2, coral),
  labelSvg(50, 73, '←  Bottom Chord: Tension  →', 2.3, blue),
].join('');
