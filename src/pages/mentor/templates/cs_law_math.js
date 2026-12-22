import { amber, arrowSmall, blue, coral, dot, green, ink, labelSvg, path, rect, violet } from './primitives.js';

// Database Entity-Relationship (ER) diagram template (Student - Enrollment - Course).
export const er_diagram = () => [
  rect(2, 2, 96, 96, '#f8fbfe', '#c4d6e3', 0.9, 3),
  labelSvg(50, 8, 'ENTITY-RELATIONSHIP (ER) DIAGRAM', 3.2, '#3e5466'),
  // STUDENT entity
  rect(6, 26, 24, 34, '#ffffff', blue, 1.5, 2),
  rect(6, 26, 24, 9, '#d9f1fc', blue, 1.2, 2) + labelSvg(18, 32, 'STUDENT', 2.9, blue),
  labelSvg(8, 42, 'PK  student_id', 2.15, ink, 'start'),
  labelSvg(8, 48, '    name', 2.15, '#465e73', 'start'),
  labelSvg(8, 54, '    email', 2.15, '#465e73', 'start'),
  // ENROLLMENT join entity
  rect(38, 26, 24, 38, '#ffffff', violet, 1.5, 2),
  rect(38, 26, 24, 9, '#ede9fa', violet, 1.2, 2) + labelSvg(50, 32, 'ENROLLMENT', 2.6, violet),
  labelSvg(40, 42, 'PK  enroll_id', 2.1, ink, 'start'),
  labelSvg(40, 48, 'FK  student_id', 2.05, coral, 'start'),
  labelSvg(40, 54, 'FK  course_id', 2.05, coral, 'start'),
  labelSvg(40, 60, '    grade', 2.05, '#465e73', 'start'),
  // COURSE entity
  rect(70, 26, 24, 34, '#ffffff', green, 1.5, 2),
  rect(70, 26, 24, 9, '#e2f4e9', green, 1.2, 2) + labelSvg(82, 32, 'COURSE', 2.9, green),
  labelSvg(72, 42, 'PK  course_id', 2.15, ink, 'start'),
  labelSvg(72, 48, '    title', 2.15, '#465e73', 'start'),
  labelSvg(72, 54, '    credits', 2.15, '#465e73', 'start'),
  // Relationships (1 : N and N : 1)
  path('M30 43H38M62 43H70', 'none', ink, 1.6),
  labelSvg(34, 40, '1:N', 2.2, blue),
  labelSvg(66, 40, 'N:1', 2.2, green),
  rect(12, 74, 76, 13, '#ffffff', '#bfd3e0', 1, 2),
  labelSvg(50, 80, 'Join table resolves Many-to-Many (M:N) into two 1:N links', 2.3, ink),
  labelSvg(50, 84.5, 'PK = Primary Key (unique)  ·  FK = Foreign Key (reference)', 2.05, '#526b80'),
].join('');

// Circle geometry template (center, radius, diameter, chord, tangent, arc).
export const circle_geometry = () => [
  rect(2, 2, 96, 96, '#f8fbfe', '#c4d6e3', 0.9, 3),
  labelSvg(50, 8, 'PARTS OF A CIRCLE', 3.4, '#3e5466'),
  // Main circle
  dot(48, 50, 32, '#eef8fd', blue, 1.8),
  // Highlighted arc top-left
  path('M18 39A32 32 0 0 1 39 19.3', 'none', violet, 3.2),
  labelSvg(17, 25, 'Arc', 2.5, violet),
  // Diameter horizontal
  path('M16 50H80', 'none', ink, 1.7),
  labelSvg(36, 56, 'Diameter (d = 2r)', 2.4, ink),
  // Radius from O to rim
  path('M48 50L70 28', 'none', coral, 2),
  labelSvg(63, 41, 'r', 3.3, coral),
  // Chord across upper circle
  path('M24 29H72', 'none', green, 1.9),
  labelSvg(48, 25.5, 'Chord', 2.5, green),
  // Tangent line touching rightmost point (80, 50)
  path('M80 18V82', 'none', amber, 2),
  rect(75.5, 45.5, 4.5, 4.5, 'none', ink, 0.9, 0),
  labelSvg(87, 36, 'Tangent', 2.4, '#80570e'),
  labelSvg(87, 40.5, '(⊥ to r)', 2.0, '#80570e'),
  // Center O
  dot(48, 50, 2.5, coral, ink, 1),
  labelSvg(48, 46.5, 'O', 3, ink),
  labelSvg(50, 92, 'Circumference = 2πr   ·   Area = πr²', 2.7, ink),
].join('');

// Two-stage probability tree diagram (example P(A) = 0.6, P(A') = 0.4).
export const probability_tree = () => [
  rect(2, 2, 96, 96, '#f8fbfe', '#c4d6e3', 0.9, 3),
  labelSvg(50, 8, 'PROBABILITY TREE DIAGRAM', 3.3, '#3e5466'),
  // Start node
  dot(11, 50, 4.2, '#d9f1fc', blue, 1.5) + labelSvg(11, 58, 'Start', 2.3, ink),
  // Stage 1 branches
  path('M15 48L36 30M15 52L36 70', 'none', blue, 1.6),
  labelSvg(24, 34, '0.6', 2.4, blue),
  labelSvg(24, 68, '0.4', 2.4, coral),
  dot(39, 30, 5, '#d9f1fc', blue, 1.4) + labelSvg(39, 31.2, 'A', 2.8, blue),
  dot(39, 70, 5, '#fde4df', coral, 1.4) + labelSvg(39, 71.2, "A'", 2.8, coral),
  // Stage 2 branches
  path('M44 28L66 20M44 32L66 40', 'none', ink, 1.4),
  path('M44 68L66 60M44 72L66 80', 'none', ink, 1.4),
  labelSvg(55, 21, '0.7', 2.1, green),
  labelSvg(55, 41, '0.3', 2.1, coral),
  labelSvg(55, 61, '0.5', 2.1, green),
  labelSvg(55, 81, '0.5', 2.1, coral),
  // Outcomes
  labelSvg(70, 21, 'AB = 0.42', 2.35, ink, 'start'),
  labelSvg(70, 41, "AB' = 0.18", 2.35, ink, 'start'),
  labelSvg(70, 61, "A'B = 0.20", 2.35, ink, 'start'),
  labelSvg(70, 81, "A'B' = 0.20", 2.35, ink, 'start'),
  rect(10, 88, 80, 7, '#ffffff', '#bfd3e0', 0.9, 1.6),
  labelSvg(50, 92.6, 'Check sum: 0.42 + 0.18 + 0.20 + 0.20  =  1.00', 2.4, green),
].join('');

// General Court Hierarchy diagram (appeals flow upward).
export const court_hierarchy = () => [
  rect(2, 2, 96, 96, '#f8fbfe', '#c4d6e3', 0.9, 3),
  labelSvg(50, 8, 'COURT HIERARCHY (GENERAL MODEL)', 3.1, '#3e5466'),
  // Tiers (narrow apex -> broad base)
  rect(28, 15, 44, 13, '#d9f1fc', blue, 1.6, 2.5) + labelSvg(50, 21.5, 'SUPREME COURT', 2.9, blue) + labelSvg(50, 25.5, 'Final Apex Authority', 2, ink),
  rect(22, 36, 56, 13, '#ede9fa', violet, 1.5, 2.5) + labelSvg(50, 42.5, 'HIGH COURTS', 2.9, violet) + labelSvg(50, 46.5, 'State / Regional Appeals', 2, ink),
  rect(15, 57, 70, 13, '#e2f4e9', green, 1.5, 2.5) + labelSvg(50, 63.5, 'DISTRICT &amp; SESSIONS COURTS', 2.6, green) + labelSvg(50, 67.5, 'Civil &amp; Serious Criminal Cases', 2, ink),
  rect(9, 78, 82, 12, '#fff5db', amber, 1.5, 2.5) + labelSvg(50, 84, 'SUBORDINATE / MAGISTRATE COURTS', 2.4, '#7c5310') + labelSvg(50, 88, 'Local &amp; Initial Filings', 1.9, ink),
  // Upward appeal arrows
  arrowSmall('M50 77V71', ink),
  arrowSmall('M50 56V50', ink),
  arrowSmall('M50 35V29', ink),
  labelSvg(8, 52, 'A', 2.1, coral),
  labelSvg(8, 55.5, 'P', 2.1, coral),
  labelSvg(8, 59, 'P', 2.1, coral),
  labelSvg(8, 62.5, 'E', 2.1, coral),
  labelSvg(8, 66, 'A', 2.1, coral),
  labelSvg(8, 69.5, 'L', 2.1, coral),
  labelSvg(50, 95.3, 'Illustrative structure (e.g. India) — verify local jurisdiction', 1.95, '#526b80'),
].join('');

// Cash flow bridge diagram (Operating + Investing + Financing -> Net Cash).
export const cash_flow = () => [
  rect(2, 2, 96, 96, '#f8fbfe', '#c4d6e3', 0.9, 3),
  labelSvg(50, 8, 'CASH FLOW STATEMENT STRUCTURE', 3.2, '#3e5466'),
  rect(6, 26, 20, 42, '#d9f1fc', blue, 1.5, 2.5) + labelSvg(16, 40, 'OPERATING', 2.45, blue) + labelSvg(16, 45.5, 'Core Sales', 2, ink) + labelSvg(16, 50, '− Expenses', 2, ink) + labelSvg(16, 58, '+/-', 3, green),
  rect(30, 26, 20, 42, '#fde4df', coral, 1.5, 2.5) + labelSvg(40, 40, 'INVESTING', 2.45, coral) + labelSvg(40, 45.5, 'Equipment', 2, ink) + labelSvg(40, 50, 'Assets', 2, ink) + labelSvg(40, 58, '+/-', 3, coral),
  rect(54, 26, 20, 42, '#ede9fa', violet, 1.5, 2.5) + labelSvg(64, 40, 'FINANCING', 2.45, violet) + labelSvg(64, 45.5, 'Debt / Equity', 2, ink) + labelSvg(64, 50, 'Dividends', 2, ink) + labelSvg(64, 58, '+/-', 3, violet),
  arrowSmall('M26.5 47H29.5', ink),
  arrowSmall('M50.5 47H53.5', ink),
  arrowSmall('M74.5 47H77.5', blue),
  rect(78, 30, 17, 34, '#e2f4e9', green, 1.8, 2.5) + labelSvg(86.5, 44, 'NET', 2.9, green) + labelSvg(86.5, 49.5, 'CASH', 2.9, green) + labelSvg(86.5, 55, 'CHANGE', 2.1, green),
  rect(8, 79, 84, 12, '#ffffff', '#bfd3e0', 1, 2),
  labelSvg(50, 86, 'Ending Cash = Beginning Cash + Operating + Investing + Financing', 2.25, ink),
].join('');
