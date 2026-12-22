import { amber, blue, coral, dot, green, ink, labelSvg, path, rect, arrowSmall } from './primitives.js';

// Human digestive tract schematic (anterior view; viewer left = anatomical right).
export const digestive = () => [
  rect(2, 2, 96, 96, '#f8fbfe', '#c4d6e3', 0.9, 3),
  labelSvg(50, 6.8, 'HUMAN DIGESTIVE SYSTEM', 3.0, '#415b70'),
  '<g transform="translate(0 4) scale(1 0.95)">',
  // Head & torso silhouette
  path('M37 8Q50 4 63 8Q66 17 61 23L62 28Q76 30 78 44L77 88Q50 94 23 88L22 44Q24 30 38 28L39 23Q34 17 37 8Z', '#f6efe8', '#b8a898', 1),
  // Mouth cavity
  path('M44 13Q50 11 56 13Q55 18 50 18Q45 18 44 13Z', '#f5a8a0', coral, 1.1),
  labelSvg(76, 15, 'Mouth', 2.6, ink, 'start'),
  // Esophagus tube
  rect(47.5, 18, 5, 22, '#f2b7ad', '#99484b', 1, 1.5),
  arrowSmall('M50 21V37', coral),
  labelSvg(76, 29, 'Esophagus', 2.5, ink, 'start'),
  // Liver (viewer left = anatomical right)
  path('M27 38Q37 33 49 38Q48 47 36 49Q26 48 27 38Z', '#b9695b', '#73382f', 1.2),
  labelSvg(19, 41, 'Liver', 2.4, '#6b3229', 'end'),
  // Gallbladder under liver
  dot(40, 50, 2.7, '#75b56d', '#346330', 0.9),
  labelSvg(19, 52, 'Gallbladder', 2.1, '#2d5c2a', 'end'),
  // Stomach (J-shaped, viewer right = anatomical left)
  path('M50 38Q65 36 68 46Q70 57 57 56Q48 55 48 48Q49 44 50 38Z', '#f7b99b', '#a84f32', 1.4),
  labelSvg(76, 46, 'Stomach', 2.5, '#8f3f26', 'start'),
  // Pancreas behind stomach
  path('M48 56Q57 53 66 56Q64 60 55 59Q49 59 48 56Z', '#f4db89', '#a68222', 0.9),
  labelSvg(76, 58, 'Pancreas', 2.2, '#7d6116', 'start'),
  // Large intestine frame
  path('M31 79V58Q32 54 38 55H64Q69 55 69 60V79Q68 83 62 82H53V88H47V82H37Q31 83 31 79Z', '#dfb597', '#8c5a3d', 2.2),
  // Small intestine coils inside frame
  path('M39 62Q46 59 54 62T61 67Q54 70 46 67T39 72Q46 75 56 72T60 76Q51 79 44 76', 'none', '#e88b76', 3.4),
  path('M39 62Q46 59 54 62T61 67Q54 70 46 67T39 72Q46 75 56 72T60 76Q51 79 44 76', 'none', '#a34937', 0.8),
  labelSvg(19, 67, 'Colon', 2.3, '#6e452e', 'end'),
  labelSvg(76, 70, 'Small', 2.2, '#993d2d', 'start'),
  labelSvg(76, 74, 'intestine', 2.1, '#993d2d', 'start'),
  // Rectum
  rect(47.2, 82, 5.6, 8.5, '#d19879', '#7d4d35', 1, 1),
  labelSvg(50, 94.5, 'Rectum', 2.6, ink),
  '</g>',
].join('');

// Eukaryotic Plant Cell cutaway (rigid cell wall + large central vacuole + chloroplasts).
export const plant_cell = () => [
  rect(2, 2, 96, 96, '#f7fbf6', '#bdd1bb', 0.9, 3),
  labelSvg(50, 7.5, 'PLANT CELL STRUCTURE', 3.3, '#2d5c2f'),
  // Outer rigid cell wall (hexagonal rounded frame)
  path('M14 20L28 11H72L86 20V78L72 88H28L14 78Z', '#c9e0bd', '#3a6e3e', 3),
  // Inner cell membrane
  path('M18 23L30 15H70L82 23V75L70 84H30L18 75Z', '#eef8ea', '#56945b', 1.4),
  // Large central vacuole
  path('M44 33Q72 30 74 52Q74 75 52 75Q39 73 41 53Q41 39 44 33Z', '#cdecf9', blue, 1.5),
  labelSvg(58, 53, 'CENTRAL', 2.8, '#0c4f70'),
  labelSvg(58, 57.5, 'VACUOLE', 2.8, '#0c4f70'),
  labelSvg(58, 62, 'Water · Turgor', 2.1, '#26698a'),
  // Nucleus + nucleolus
  dot(32, 36, 10.5, '#d4d0f2', '#5e5399', 1.6),
  dot(31, 35, 3.8, '#877ec4', '#4b4182', 0.9),
  labelSvg(32, 49, 'Nucleus', 2.5, '#4b4182'),
  // Chloroplasts with stacked thylakoids
  ...[
    [28, 69],
    [40, 79],
    [68, 22],
  ].map(([x, y]) =>
    `<g transform="translate(${x} ${y})"><ellipse cx="0" cy="0" rx="8.2" ry="4.6" fill="#77bf76" stroke="#256129" stroke-width="1.2"/><path d="M-4 -1.2H4M-3 1.2H3" stroke="#1e4f21" stroke-width="1"/></g>`
  ),
  labelSvg(29, 77, 'Chloroplast', 2.2, '#1e5722'),
  // Mitochondria
  `<g transform="translate(75 30) rotate(22)"><ellipse cx="0" cy="0" rx="7" ry="3.8" fill="#f7c1a6" stroke="${coral}" stroke-width="1.1"/><path d="M-4 0L-2 -2L0 2L2 -2L4 0" fill="none" stroke="${coral}" stroke-width="0.9"/></g>`,
  labelSvg(73, 39, 'Mitochondria', 2.1, coral),
  // Endoplasmic reticulum & Golgi accents
  path('M22 25Q29 21 37 25M21 53Q27 56 35 53', 'none', amber, 1.3),
  labelSvg(11, 41, 'Cell', 2.2, '#2d5c2f'),
  labelSvg(11, 44.5, 'wall', 2.2, '#2d5c2f'),
  labelSvg(50, 93.5, 'Rigid Wall + Chloroplasts + Large Vacuole', 2.6, green),
].join('');
