// All markup is authored locally. User and Gemini strings never enter SVG.
// Coastlines: Natural Earth, public domain, ne_110m_land (rounded to 0.1°).
import land from './land110m.json';
import { assets } from './scene.js';
import { getApiBase } from '../../lib/apiBase.js';
import { digestive, plant_cell } from './templates/biology.js';
import { engine_4stroke, gear_system, hydraulic_press, electric_motor, truss } from './templates/engineering.js';
import { fbd_incline, ray_optics, atom_bohr, galvanic_cell } from './templates/physics_chem.js';
import { earth_layers, plate_tectonics, solar_system } from './templates/geo_astro.js';
import { er_diagram, circle_geometry, probability_tree, court_hierarchy, cash_flow } from './templates/cs_law_math.js';

const blue='#087aaf', coral='#ba4547', ink='#22384c', pale='#c9eaff';
const path=(d,fill='none',stroke=ink,w=1.35)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
const dot=(x,y,r,fill,stroke=ink,w=1.2)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
const group=(x,y,scale,body)=>`<g transform="translate(${x} ${y}) scale(${scale})">${body}</g>`;
const arrow=(d,colour)=>`<path d="${d}" fill="none" stroke="${colour}" stroke-width="2" marker-end="url(#${colour===blue?'cool':'warm'})"/>`;
const cloud=path('M15 77 C-2 74 0 49 19 49 C13 32 38 18 51 34 C64 14 90 31 85 50 C103 52 101 77 85 77Z','#f6fcff','#507d9e',2)+path('M17 68 Q19 57 28 58 M53 40 Q68 32 76 44','none','#a7cfe4',3);
const sun=dot(50,50,25,'#ffdf94','#bf8132',2)+Array.from({length:12},(_,i)=>`<path d="M50 6 V16" stroke="#da983b" stroke-width="3" transform="rotate(${i*30} 50 50)"/>`).join('');
const terrain=()=>sunCloud()+
  path('M2 63L22 42L34 53L68 25L97 58V91H2Z','#a5bfc2','#507d89')+
  path('M47 46L68 25L85 44L73 38L70 43L63 36Z','#f9ffff','#6f94a5',.7)+
  path('M2 71Q25 56 53 62T98 53V94H2Z','#c4dfbb','#658c60')+
  path('M97 68Q72 53 50 69T2 78V94H97Z','#99cfa9','#598262')+
  path('M2 73Q14 70 31 76C47 79 62 70 63 65Q66 56 77 54Q69 60 69 69Q64 78 49 81Q40 87 36 94H2Z','#79cdf1',blue,1)+
  path('M6 82H20M14 87H32M29 80H38','none','white',1)+
  [76,85,92].map((x,i)=>group(x,65-i*1.7,.11,path('M0 80L34 6L68 80Z','#377759','#365e50',7)+path('M34 80V110','none',ink,8))).join('')+
  arrow('M18 67Q7 47 25 34',blue)+arrow('M42 14 Q55 9 70 14',blue)+
  arrow('M65 70Q54 78 43 78',blue)+
  [59,64,69,74].map(x=>path('M'+x+' 31l-4 8m0 4l-3 6','none',blue,1.4)).join('');
function sunCloud(){return group(0,0,.28,sun)+group(24,9,.34,cloud)+group(50,5,.34,cloud)}
// Anterior cutaway, viewer's left = anatomical right. Arrows follow blood flow.
// Reference: https://www.nhlbi.nih.gov/health/heart/blood-flow
const heart=()=>[
  path('M23 8V39Q24 44 32 45L36 36L34 8Z',pale,blue),
  path('M24 83L23 48H34L33 82Z',pale,blue),
  path('M59 44V26Q58 11 74 19L80 22L85 14Q66 1 55 10Q47 15 48 40Z','#f5ae9c',coral),
  path('M56 10L55 3M65 9L66 2M74 12L78 5','none',coral,4),
  path('M63 36L90 26L92 32L69 41M66 43L91 37L92 43L69 50','#ffd4bc',coral),
  path('M29 26C8 24 7 58 26 69Q43 85 67 93Q77 97 83 72C94 37 71 28 58 29Q45 31 29 26Z','#fac4b8','#8e484b',1.8),
  path('M20 34Q29 22 43 36L42 48Q32 55 20 47Q17 42 20 34Z','#97d6f3',blue),
  path('M25 55Q37 57 46 48Q47 69 60 82Q31 74 25 55Z','#97d6f3',blue),
  path('M51 48L50 29Q51 21 40 18L13 15L11 23L37 27Q42 28 40 47L43 61L52 61Z','#bde6f6',blue),
  path('M48 28Q59 16 86 18L86 25Q66 23 53 35','#bde6f6',blue),
  path('M58 38Q62 28 75 35L78 46Q72 51 59 47Z','#fa9989',coral),
  path('M55 51Q65 56 76 51Q80 67 70 84Q58 77 55 51Z','#f48d80',coral,1.8),
  path('M47 56Q51 75 67 87','none','#a85452',2.5),
  path('M27 51L31 55L35 51M62 50L66 55L71 51','white',ink,.9),
  arrow('M28 12V35',blue),arrow('M29 77V61',blue),arrow('M31 43L37 63',blue),
  arrow('M44 59L45 32Q44 21 24 21',blue),
  arrow('M89 30L70 39',coral),arrow('M68 43L69 65',coral),
  arrow('M67 74Q53 60 55 26Q56 6 78 17',coral),
  dot(9,91,2.3,blue,blue),dot(9,97,2.3,coral,coral),
  '<g font-family="sans-serif" font-size="4.4" fill="'+ink+'"><text x="14" y="92.4">Oxygen-poor</text><text x="14" y="98">Oxygen-rich</text></g>'
].join('');
const cell=()=>path('M9 39 C1 2 53 0 79 16S99 67 78 86S-4 91 9 39Z','#e4f6fa',blue,2.5)+
  dot(46,50,18,'#b8c4ed','#645798',2)+dot(42,48,6,'#796bab')+
  [[18,25],[64,65],[26,73],[68,32]].map(([x,y])=>group(x,y,.21,path('M4 20Q15 -9 63 4T63 53Q-6 71 4 20Z','#ffc39f',coral,5)+path('M14 32L28 12L32 42L53 15L60 36','none',coral,5))).join('')+
  path('M43 23Q58 23 67 33 M42 17Q63 17 70 28 M42 76Q31 76 23 57','none','#6b9e78',2.4);
function coastline(){
  const d=land.map(ring=>'M'+ring.map(([x,y])=>((x+180)/3.6).toFixed(2)+' '+((90-y)/1.8).toFixed(2)).join('L')+'Z').join('');
  return path('M0 0H100V100H0Z','#eef9fc','#aacbdb',.3)+path(d,'#b1d6bb','#598775',.15)+path('M0 50H100 M50 0V100','none','#80abbd',.15);
}

const rect=(x,y,w,h,fill='none',stroke=ink,sw=1.35,rx=2)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const labelSvg=(x,y,t,size=4.2,fill=ink,anchor='middle')=>`<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="sans-serif" font-weight="700" font-size="${size}" fill="${fill}">${t}</text>`;

// CPU Architecture cutaway (CU, ALU, Registers, Cache, Bus, Clock, RAM/IO interface)
const cpu=()=>[
  // Outer pins
  ...[20,32,44,56,68,80].map(p=>rect(p-2,3,4,6,'#d8b467',ink,.9,1)+rect(p-2,91,4,6,'#d8b467',ink,.9,1)+rect(3,p-2,6,4,'#d8b467',ink,.9,1)+rect(91,p-2,6,4,'#d8b467',ink,.9,1)).join(''),
  // Package die
  rect(9,9,82,82,'#f2f7fa',ink,2,5),
  labelSvg(50,15.5,'CPU PACKAGE',3.6,'#50697d'),
  // Clock generator
  rect(12,11,13,9,'#ffe8ad','#b57e22',1.1,2)+path('M14 16H16V13.5H18.5V17H21V13.5H23','none',ink,.9),
  // Control Unit (left top)
  rect(13,22,33,20,'#dff2fc',blue,1.6,3)+labelSvg(29.5,31,'CONTROL UNIT',4.1,blue)+labelSvg(29.5,36.5,'Fetch · Decode',3.1,'#3a637c'),
  // ALU (right top, classic notched shape)
  path('M55 21H87V43H69L65 37L61 43H55Z','#fde4df',coral,1.6)+labelSvg(71,30,'ALU',4.5,coral)+labelSvg(71,35.5,'+ − × ÷  &amp; |',3.1,'#874042'),
  // Internal System Bus (middle horizontal channel)
  rect(13,46,74,6,'#d2e9f5',blue,1.2,1.5)+labelSvg(50,50.3,'INTERNAL SYSTEM BUS',3.2,ink),
  // Bidirectional arrows connecting blocks to bus
  arrow('M29.5 42V46',blue)+arrow('M71 43V46',coral)+arrow('M29.5 52V56',blue)+arrow('M71 52V56',blue),
  // Registers (left lower)
  rect(13,56,33,19,'#f5f2ff','#5e5399',1.5,3)+labelSvg(29.5,62,'REGISTERS',3.9,'#4b4182')+
    [64.5,68.5,72].map((y,i)=>rect(16,y,27,2.8,'#e5e1fa','#7c72b8',.7,.8)+labelSvg(29.5,y+2.2,['PC / IR','ACC','R0 – R7'][i],2.2,'#4b4182')).join(''),
  // Cache L1/L2 (right lower)
  rect(55,56,32,19,'#e5f5ea','#2f7852',1.5,3)+labelSvg(71,62.5,'CACHE',4,'#256342')+rect(58,65.5,12,7,'#c4ebd0','#2f7852',.9,1)+labelSvg(64,70,'L1',2.9,'#1f5438')+rect(72,65.5,12,7,'#d7f2df','#2f7852',.9,1)+labelSvg(78,70,'L2',2.9,'#1f5438'),
  // Bus down to RAM & I/O
  arrow('M40 75V81',ink)+arrow('M76 75V81',ink)+arrow('M58 81V75',blue),
  rect(15,80.5,46,8,'#e3edf5',ink,1.3,2)+labelSvg(38,85.7,'RAM / MAIN MEMORY',3.5,ink),
  rect(65,80.5,22,8,'#fff3d6','#b57e22',1.3,2)+labelSvg(76,85.7,'I / O',3.5,'#7f5612'),
].join('');

// Web Browser & Rendering Engine architecture
const browser=()=>[
  rect(4,6,92,88,'#f8fbfe',ink,1.9,5),
  // Browser chrome / address bar
  rect(4,6,92,14,'#e4eef5',ink,1.5,5)+dot(11,13,2.2,'#e06c6c',ink,.7)+dot(17,13,2.2,'#ecc05e',ink,.7)+dot(23,13,2.2,'#6bc286',ink,.7),
  rect(29,9.5,62,7,'white','#7a97ab',1,3)+labelSvg(58,14.2,'https://anvix.edu  (Address Bar)',2.9,'#35546a'),
  // Networking / DNS
  rect(8,25,30,19,'#dff2fc',blue,1.4,3)+labelSvg(23,32.5,'NETWORK',3.7,blue)+labelSvg(23,38,'DNS · HTTP/TLS',2.8,'#3a637c'),
  // CSS Parser / CSSOM
  rect(42,25,24,19,'#f5f2ff','#5e5399',1.4,3)+labelSvg(54,32.5,'CSSOM',3.7,'#4b4182')+labelSvg(54,38,'Styles',2.8,'#5e5399'),
  // JS Engine
  rect(70,25,22,19,'#fff3d6','#b57e22',1.4,3)+labelSvg(81,32.5,'JS ENGINE',3.5,'#875c10')+labelSvg(81,38,'Logic · Events',2.6,'#875c10'),
  // HTML Parser / DOM Tree
  rect(8,52,30,22,'#e5f5ea','#2f7852',1.4,3)+labelSvg(23,58.5,'DOM TREE',3.7,'#256342')+
    dot(23,63.5,2,'#2f7852',ink,.5)+dot(16,70,1.8,'#7ac797',ink,.5)+dot(30,70,1.8,'#7ac797',ink,.5)+path('M23 65L16 68.5M23 65L30 68.5','none','#2f7852',1),
  // Render Tree / Layout
  rect(43,52,24,22,'#fde4df',coral,1.4,3)+labelSvg(55,59.5,'RENDER',3.6,coral)+labelSvg(55,65,'TREE',3.6,coral)+labelSvg(55,70.5,'Layout',2.6,'#874042'),
  // Paint / Display
  rect(71,52,21,22,'#dff2fc',blue,1.6,3)+labelSvg(81.5,60,'PAINT',3.7,blue)+labelSvg(81.5,66,'GPU Screen',2.6,'#3a637c'),
  // Arrows between stages
  arrow('M23 44V51.5',blue)+arrow('M54 44V51.5',coral)+arrow('M70 34.5H66',blue)+arrow('M38 63H42.5',ink)+arrow('M67 63H70.5',coral),
  // Bottom storage/cookies bar
  rect(14,80,72,10,'#edf2f7','#647c90',1.2,2.5)+labelSvg(50,86.3,'COOKIES · LOCAL STORAGE · CACHE',3.2,'#3f5669'),
  arrow('M23 74V80','#647c90'),
].join('');

// Database architecture
const database=()=>[
  rect(6,8,88,84,'#f8fbfe',ink,1.5,5),
  rect(10,13,24,18,'#dff2fc',blue,1.4,3)+labelSvg(22,21,'CLIENT / API',3.3,blue)+labelSvg(22,26.5,'SQL / Read',2.7,'#3a637c'),
  rect(39,13,25,18,'#f5f2ff','#5e5399',1.4,3)+labelSvg(51.5,21,'QUERY',3.4,'#4b4182')+labelSvg(51.5,26.5,'Planner',2.8,'#5e5399'),
  rect(69,13,21,18,'#fff3d6','#b57e22',1.4,3)+labelSvg(79.5,21,'CACHE',3.4,'#875c10')+labelSvg(79.5,26.5,'Hot Data',2.7,'#875c10'),
  arrow('M34 22H39',blue)+arrow('M64 22H69',blue),
  // B-Tree Index (left)
  rect(10,41,34,34,'#e5f5ea','#2f7852',1.4,3)+labelSvg(27,48,'B-TREE INDEX',3.3,'#256342')+
    dot(27,54,2.7,'#b5e6c5','#2f7852',1)+dot(18,65,2.4,'#b5e6c5','#2f7852',1)+dot(27,65,2.4,'#b5e6c5','#2f7852',1)+dot(36,65,2.4,'#b5e6c5','#2f7852',1)+
    path('M27 56.7L18 62.5M27 56.7V62.5M27 56.7L36 62.5','none','#2f7852',1.1),
  // Storage cylinder (right)
  `<ellipse cx="69" cy="46" rx="18" ry="6" fill="#bfe4f7" stroke="${blue}" stroke-width="1.6"/>`+
    path(`M51 46V69A18 6 0 0 0 87 69V46Z`,'#dff2fc',blue,1.6)+
    `<ellipse cx="69" cy="54" rx="18" ry="5" fill="none" stroke="${blue}" stroke-width="1.1"/>`+
    `<ellipse cx="69" cy="62" rx="18" ry="5" fill="none" stroke="${blue}" stroke-width="1.1"/>`+
    labelSvg(69,69,'TABLES &amp; ROWS',3,ink),
  arrow('M51.5 31V39L60 40',ink)+arrow('M44 58H50.5',blue)+arrow('M48 31L33 40',blue),
  rect(49,80,40,8.5,'#fde4df',coral,1.2,2)+labelSvg(69,85.5,'WAL LOG · BACKUP',3,'#874042'),
  arrow('M69 75V80',coral),
].join('');

// Lateral human brain cutaway
const brain=()=>[
  path('M18 52C12 33 27 17 50 18C74 16 88 30 85 50C83 62 73 66 64 64C54 67 45 64 36 63C24 63 20 59 18 52Z','#f7d2cb','#8c4f53',2),
  // Frontal
  path('M18 52C14 35 28 19 46 19Q43 37 42 54Q28 58 18 52Z','#fbe2dc','#8c4f53',1.3),
  // Parietal
  path('M46 19C60 17 72 22 76 34Q60 42 42 40Q43 29 46 19Z','#dff2fc',blue,1.3),
  // Occipital
  path('M76 34C87 38 87 54 78 62Q68 62 66 49Q70 40 76 34Z','#e5f5ea','#2f7852',1.3),
  // Temporal
  path('M35 55Q45 45 65 49Q62 64 46 65Q35 63 35 55Z','#fff3d6','#b57e22',1.3),
  // Gyri folds
  path('M24 34Q32 28 38 35M23 45Q33 41 37 48M50 26Q60 22 68 30M50 35Q60 33 67 39M42 55Q51 52 59 56','none','#996b6e',1.1),
  // Cerebellum
  path('M58 64Q71 60 79 69Q78 81 64 81Q55 76 58 64Z','#e8dff5','#5e5399',1.5)+
    path('M60 70Q70 67 77 71M61 75Q69 73 75 76','none','#6f63aa',1),
  // Brainstem
  path('M45 64H55L57 90H45Z','#f3e5d0','#8c6e46',1.5),
  labelSvg(31,39,'Frontal',3.4,ink)+labelSvg(58,29,'Parietal',3.2,blue)+labelSvg(77,48,'Occipital',2.9,'#256342')+labelSvg(50,58,'Temporal',3,'#7f5612')+labelSvg(68,74,'Cerebellum',2.7,'#4b4182'),
].join('');

// Human Respiratory System (Lungs)
const lungs=()=>[
  // Trachea with rings
  rect(46,7,8,28,'#e5eff5',blue,1.5,2)+[13,18,23,28,33].map(y=>path(`M46 ${y}H54`,'none',blue,1)).join(''),
  // Bronchi
  path('M46 34Q38 38 33 47M54 34Q62 38 67 47','none',blue,3.8),
  // Right lung (viewer left)
  path('M45 34C32 22 14 34 15 62C15 76 26 79 39 74C44 72 45 55 45 34Z','#f7c4c4','#a3474c',1.8),
  // Left lung (viewer right)
  path('M55 34C68 22 86 34 85 62C85 76 74 79 61 74C56 72 55 55 55 34Z','#f7c4c4','#a3474c',1.8),
  // Bronchial branches
  path('M33 47L24 55M33 47L32 62M24 55L20 65M24 55L28 66M67 47L76 55M67 47L68 62M76 55L72 66M76 55L80 65','none',blue,1.3),
  // Alveoli grape cluster
  dot(20,67,2.4,'#dff2fc',blue,.9)+dot(23.5,69,2.4,'#dff2fc',blue,.9)+dot(26,67,2.2,'#dff2fc',blue,.9)+dot(78,67,2.4,'#dff2fc',blue,.9)+dot(74,69,2.4,'#dff2fc',blue,.9),
  // Diaphragm dome
  path('M14 82Q50 71 86 82Q86 88 81 88Q50 78 19 88Q14 88 14 82Z','#d7b5a8','#8a5846',1.5),
  labelSvg(50,94,'Diaphragm',3.4,'#6e4334'),
].join('');

// DNA Double Helix
const dna=()=>{
  const rungs=[];
  for(let i=0;i<9;i++){
    const y=12+i*9.5, t=i*0.85, x1=50+24*Math.sin(t), x2=50-24*Math.sin(t);
    const mid=(x1+x2)/2, c1=i%2===0?blue:'#2f7852', c2=i%2===0?'#d6872d':coral;
    rungs.push(`<line x1="${x1.toFixed(1)}" y1="${y}" x2="${mid.toFixed(1)}" y2="${y}" stroke="${c1}" stroke-width="3.2"/>`);
    rungs.push(`<line x1="${mid.toFixed(1)}" y1="${y}" x2="${x2.toFixed(1)}" y2="${y}" stroke="${c2}" stroke-width="3.2"/>`);
  }
  const s1='M'+Array.from({length:33},(_,k)=>{const y=10+k*2.5;return (50+24*Math.sin(k*0.26)).toFixed(1)+' '+y.toFixed(1);}).join('L');
  const s2='M'+Array.from({length:33},(_,k)=>{const y=10+k*2.5;return (50-24*Math.sin(k*0.26)).toFixed(1)+' '+y.toFixed(1);}).join('L');
  return rungs.join('')+path(s1,'none','#22384c',4)+path(s2,'none','#7c4996',4)+
    labelSvg(50,95,'A–T  ·  G–C  Base Pairs',3.5,ink);
};

// Simple electric circuit schematic
const circuit=()=>[
  // Wires loop
  path('M16 22H34M50 22H60M82 22H86V40M86 60V78H16V59M16 42V22','none',ink,2.4),
  // Battery (left)
  path('M8 42H24M11 47H21M8 53H24M11 58H21','none',ink,2.6)+labelSvg(26,44,'+',4.5,coral)+labelSvg(26,60,'−',4.5,blue)+labelSvg(16,66,'Source',3,ink),
  // Switch (top left)
  dot(34,22,2.3,'white',ink,1.4)+dot(50,22,2.3,'white',ink,1.4)+path('M35.5 21L48 13','none',blue,2.2)+labelSvg(42,10.5,'Switch',3,blue),
  // Resistor zig-zag (top right)
  path('M60 22L62.5 16L66 28L69.5 16L73 28L76.5 16L79.5 28L82 22','none',coral,2.2)+labelSvg(71,12.5,'Resistor',3,coral),
  // Bulb / Load (right)
  dot(86,50,10,'#fff0b5','#b57e22',2)+path('M81 45L91 55M91 45L81 55','none','#b57e22',1.6)+labelSvg(71,51.5,'Load',3,'#7f5612'),
  // Current flow arrow
  arrow('M62 78H38',blue)+labelSvg(50,86,'Current Flow (I)',3.2,blue)+labelSvg(50,92,'V = I × R',3.5,ink),
].join('');

// Stack & Heap Memory diagram
const memory=()=>[
  rect(14,8,72,84,'#f8fbfe',ink,1.8,4),
  // High address label
  labelSvg(50,13.5,'MEMORY ADDRESS SPACE',3.2,'#50697d'),
  // Stack (grows down)
  rect(18,17,64,24,'#dff2fc',blue,1.5,2.5)+labelSvg(42,24,'STACK (LIFO)',3.8,blue)+
    rect(22,27,56,5,'white',blue,1,1)+labelSvg(50,30.7,'main() frame  ·  x = 10',2.7,ink)+
    rect(22,33.5,56,5,'#bfe6f8',blue,1,1)+labelSvg(50,37.2,'fn() frame  ·  ptr → heap',2.7,ink)+
    arrow('M77 20V41',blue),
  // Free space
  rect(18,44,64,13,'#f4f7fa','#8ca3b5',1.1,2)+labelSvg(50,51.5,'↕  FREE SPACE',3.1,'#617a8c'),
  // Heap (grows up)
  rect(18,60,64,15,'#fff3d6','#b57e22',1.5,2.5)+labelSvg(42,66.5,'HEAP (DYNAMIC)',3.6,'#875c10')+
    rect(22,69,24,4.5,'white','#b57e22',.9,1)+labelSvg(34,72.2,'obj A',2.4,ink)+
    rect(50,69,22,4.5,'white','#b57e22',.9,1)+labelSvg(61,72.2,'arr[ ]',2.4,ink)+
    arrow('M77 73V61','#b57e22'),
  // Static & Code
  rect(18,77.5,31,11,'#e5f5ea','#2f7852',1.3,2)+labelSvg(33.5,84.2,'GLOBAL / STATIC',2.5,'#256342'),
  rect(51,77.5,31,11,'#f5f2ff','#5e5399',1.3,2)+labelSvg(66.5,84.2,'CODE / TEXT',2.7,'#4b4182'),
].join('');

// Clean subject symbol icons (used in architecture, flow, compare, cycle, network)
const bank=c=>path('M10 34L50 10L90 34Z',pale,c,2.2)+rect(14,34,72,7,'#e4eef5',ink,1.6,1)+
  [21,37,55,71].map(x=>rect(x,41,8,34,'white',ink,1.5,1)).join('')+
  rect(10,75,80,8,'#e4eef5',ink,1.8,1)+rect(6,83,88,7,pale,c,1.6,1)+labelSvg(50,28,'₹',9,ink);
const laptop=c=>rect(14,16,72,50,'#2b3e4f',ink,2,4)+rect(19,21,62,40,'#f4fbff',c,1.2,1.5)+
  path('M28 33L36 39L28 45M40 45H54','none',blue,2.4)+path('M6 66H94L88 82H12Z','#d7e3ec',ink,2,2)+rect(41,71,18,4,'#8ca3b5','none',0,1);
const packet=c=>rect(12,24,76,52,'white',c,2.2,5)+path('M14 27L50 53L86 27','none',c,2.2)+
  rect(26,59,48,7,pale,ink,1,2)+labelSvg(50,64.2,'JSON / DATA',3.2,ink);
const shield=c=>path('M50 8L84 22V50C84 72 67 85 50 93C33 85 16 72 16 50V22Z',pale,c,2.3)+
  rect(38,44,24,20,'#fff',ink,1.8,3)+path('M42 44V37A8 8 0 0 1 58 37V44','none',ink,2.2)+dot(50,53,3,c,ink,.8);

// Hydroelectric Power Plant cutaway (all 9 core components + energy transformation strip)
const arrowSmall=(d,colour)=>`<path d="${d}" fill="none" stroke="${colour}" stroke-width="1.05" marker-end="url(#${colour===blue||colour==='#044d73'?'cool':'warm'})"/>`;
const hydroelectric=()=>[
  // Sky backdrop & distant ridge
  rect(2,2,96,96,'#f6fbfe','#c4d6e3',.9,3),
  path('M2 58L2 20Q16 14 27 21L46 29L64 38L98 34V58Z','#e6f1f6','none'),
  path('M2 67L22 50L34 45L45 55L66 56L84 52L98 54V82H2Z','#b8cfb6','#769473',.8),
  // Bedrock earth foundation
  path('M2 75H98V83H2Z','#7c5d49','#594032',.9),
  // Upper Reservoir water (left, elevated)
  path('M2 23Q8 21.5 14 23T26.5 23V62H2Z','#62b9e8',blue,1.1),
  path('M2 23Q8 21.5 14 23T26.5 23','none','#dff5ff',1.4),
  path('M5 31H17M8 38H21M5 45H15','none','#bde8fc',1),
  labelSvg(13.5,29,'RESERVOIR',2.9,'#0c4566'),
  labelSvg(13.5,33.5,'Stored Water',2.3,'#0c4566'),
  // Concrete Gravity Dam wall
  path('M25.5 14H33L33 21L43.5 58L45 75H24.5V62L25.5 62Z','#c7cdd1','#586670',1.4),
  path('M25.5 14H33V16.8H25.5Z','#9aa6b0','#4d5b66',.9),
  path('M27 22L27 60M31.5 24L38 61','none','#aeb8bf',.8),
  labelSvg(29.8,11.5,'DAM',2.8,ink),
  // Intake + trash rack gate
  rect(20.5,46,6.5,17,'#385568',ink,1,1),
  path('M22.2 47.5V61.5M23.8 47.5V61.5M25.4 47.5V61.5','none','#b9d7e8',.9),
  rect(21.5,43.5,4.5,3,'#889aa6',ink,.8,.6),
  arrowSmall('M11 54.5H19.4','#044d73'),
  labelSvg(12.2,50.8,'INTAKE',2.55,'#044d73'),
  // Pressurized sloping Penstock conduit
  path('M27 51L50 65.5L49 71.5L27 58Z','#5db3e3','#344f61',1.4),
  path('M27 51L50 65.5','none','#9aaab5',1.3),
  path('M27 58L49 71.5','none','#3b4c57',1.3),
  arrowSmall('M30.5 55.6L39.5 61.1','#044d73'),
  arrowSmall('M41 62L46.8 65.6','#044d73'),
  rect(27.2,67.5,15.6,4.6,'#eef5fa','#9ab3c4',.6,1.2)+labelSvg(35,70.7,'PENSTOCK',2.35,'#044d73'),
  // Powerhouse building cutaway
  rect(43.5,35,19,29,'#f0f3f5','#51616e',1.4,1.5),
  rect(42.5,33,21,3,'#7d8d99',ink,1,1),
  labelSvg(53,39,'POWERHOUSE',2.4,'#3f505c'),
  // Scroll casing & Turbine chamber
  dot(53,69,7.8,'#6ec0eb','#334d5e',1.4),
  path('M47 69Q53 63.5 59 69Q53 74.5 47 69Z','#e4eaf0',ink,1),
  path('M49.5 66L53 69L56.5 66M49.5 72L53 69L56.5 72','none','#3d515f',1.1),
  dot(53,69,1.8,'#4f616e',ink,.8),
  // Curved rotation arrow around turbine
  arrowSmall('M46.5 64A8 8 0 0 1 59.5 64',coral),
  rect(46.2,78.5,13.6,4.2,'#fff4f2','#e0a6a1',.6,1)+labelSvg(53,81.4,'TURBINE',2.35,coral),
  // Vertical drive shaft
  rect(51.8,54.5,2.4,13,'#9aa7b2',ink,.9,.5),
  // Generator (stator + copper rotor coils)
  rect(46,42.5,14,12,'#d4dfe6',ink,1.3,1.5),
  rect(47.8,44.3,10.4,8.4,'#f7ceb8',coral,1,1),
  rect(49.5,45.8,7,5.4,'#97d6f3',blue,.9,.8),
  path('M53 45.8V51.2','none',ink,.8),
  labelSvg(53,49.5,'GEN',2.4,ink),
  labelSvg(53,41.6,'GENERATOR',2.1,blue),
  // Draft tube / Water outlet / Tailrace discharging into lower river
  path('M50 74.5V77.5Q52 80.5 58 79.5L65 76H98V66H64L59 71H56.5V74.5Z','#75c7f0',blue,1.1),
  path('M66 69H78M74 73.5H88M83 68H94','none','#e0f6ff',1),
  arrowSmall('M61 72.5H73.5','#044d73'),
  arrowSmall('M79 71H91.5','#044d73'),
  rect(70.5,77.6,21.5,4.2,'#eef8fd','#8cc2de',.6,1)+labelSvg(81.2,80.6,'OUTLET / RIVER',2.25,'#044d73'),
  // Cables from Generator to Step-up Transformer
  path('M60 46H69.5M60 49H69.5M60 52H69.5','none','#e09f1f',1.5),
  // Step-up Transformer
  rect(69.5,44.5,10,13.5,'#c9d2d9',ink,1.2,1.2),
  path('M71.5 47V56M73.5 47V56M75.5 47V56M77.5 47V56','none','#6b7a85',1),
  path('M71.8 44.5V40.8M74.5 44.5V40.2M77.2 44.5V40.8','none','#7a5c46',1.3),
  dot(71.8,40.4,1,'#f2c55c',ink,.6)+dot(74.5,39.8,1,'#f2c55c',ink,.6)+dot(77.2,40.4,1,'#f2c55c',ink,.6),
  labelSvg(74.5,61,'TRANSFORMER',2.3,'#7c5310'),
  // High-voltage Transmission Tower (Pylon)
  path('M86 54L89.5 19L93 54M87.4 44H91.6M88.2 35H90.8M84.5 27H94.5M85.8 32H93.2','none','#475966',1.3),
  path('M86.5 50L92.2 44M92.5 50L86.8 44M87.6 40L91.1 35M91.4 40L87.9 35','none','#637787',.8),
  // Overhead Power Lines
  path('M74.5 40.2Q81 36 85.2 27.5M77.2 40.5Q82 37 86.2 32.5','none','#d69010',1.1),
  path('M94.5 27Q96.8 29 99 26.5M93.2 32Q96 34 99 31.5','none','#d69010',1.2),
  labelSvg(88,16,'TRANSMISSION',2.4,'#8a5a08'),
  // Energy Transformation summary strip
  rect(4,86,92,10.5,'#ffffff','#bfd3e0',1.1,2.2),
  rect(6,88,20,6.5,'#d9f1fc',blue,.8,1.3)+labelSvg(16,92.1,'Potential',2.45,blue),
  path('M26.8 91.2H29.1M28.2 90.1L29.3 91.2L28.2 92.3','none',ink,.9),
  rect(30,88,18,6.5,'#dff2ff','#0f5c87',.8,1.3)+labelSvg(39,92.1,'Kinetic',2.45,'#0f5c87'),
  path('M48.8 91.2H51.1M50.2 90.1L51.3 91.2L50.2 92.3','none',ink,.9),
  rect(52,88,20,6.5,'#fde6df',coral,.8,1.3)+labelSvg(62,92.1,'Mechanical',2.3,coral),
  path('M72.8 91.2H75.1M74.2 90.1L75.3 91.2L74.2 92.3','none',ink,.9),
  rect(76,88,18,6.5,'#fff2cf','#b57e22',.8,1.3)+labelSvg(85,92.1,'Electrical',2.35,'#7f5612'),
].join('');

// Artificial Neural Network cutaway (Input -> Hidden 1 -> Hidden 2 -> Output + Backprop)
const neural_network=()=>{
  const inYs=[24,40,56,70], h1Ys=[20,34,48,62,74], h2Ys=[26,42,58,72], outYs=[36,58];
  const edges=[];
  const connect=(x1,ys1,x2,ys2)=>{
    ys1.forEach((y1,i)=>ys2.forEach((y2,j)=>{
      const strong=(i+j)%3===0, neg=(i*2+j)%5===0;
      const col=neg?coral:strong?blue:'#8fb2c9';
      const sw=strong?1.15:0.65;
      edges.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${sw}" opacity="${strong?.78:.48}"/>`);
    }));
  };
  connect(16,inYs,42,h1Ys);
  connect(42,h1Ys,64,h2Ys);
  connect(64,h2Ys,85,outYs);
  const nodes=(x,ys,fill,stroke,r=4.2)=>ys.map(y=>dot(x,y,r,fill,stroke,1.4)).join('');
  return [
    rect(2,2,96,96,'#f9fcfe','#c4d6e3',.9,3),
    // Layer bands
    rect(9,13,14,64,'#edf7fc','#a9d0e6',.9,3)+labelSvg(16,10.5,'INPUT',2.7,blue),
    rect(35,13,14,66,'#f4f1fc','#c2b8e8',.9,3)+labelSvg(42,10.5,'HIDDEN 1',2.6,'#4b4182'),
    rect(57,13,14,64,'#edf7f0','#a8d6ba',.9,3)+labelSvg(64,10.5,'HIDDEN 2',2.6,'#256342'),
    rect(78,24,14,44,'#fdf0ec','#e8b6ad',.9,3)+labelSvg(85,20.5,'OUTPUT',2.7,coral),
    // Forward pass bar
    arrow('M19 6H82',blue)+labelSvg(50,4.8,'FORWARD PASS  →  PREDICTION',2.3,blue),
    // Weighted edges
    edges.join(''),
    // Nodes
    nodes(16,inYs,'#d9f1fc',blue),
    nodes(42,h1Ys,'#e6e0fa','#5e5399'),
    nodes(64,h2Ys,'#d5f0de','#2f7852'),
    nodes(85,outYs,'#fadad3',coral,4.6),
    // Node labels
    ...inYs.map((y,i)=>labelSvg(16,y+1.1,`x${i+1}`,2.4,ink)),
    ...outYs.map((y,i)=>labelSvg(85,y+1.1,`ŷ${i+1}`,2.5,ink)),
    // Activation mini-badge
    rect(46.5,11.5,13.5,7.2,'#fff8e1','#c7922c',.9,1.6)+path('M48.5 17H52.5L58 13','none','#b57e22',1.1)+labelSvg(53.2,21.5,'ReLU / σ',2,'#7f5612'),
    // Weight legend
    labelSvg(29,21,'w·x + b',2.3,'#415b70'),
    // Loss + Backpropagation loop
    rect(68,82,24,8.5,'#fde6df',coral,1.1,2)+labelSvg(80,87.1,'LOSS (Error)',2.35,coral),
    arrowSmall('M85 63V81.4',coral),
    path('M67.5 86.2H19Q14 86.2 14 80.5','none','#5e5399',1.5)+arrowSmall('M58 86.2H28','#5e5399'),
    labelSvg(42,92.5,'←  BACKPROPAGATION (Update Weights)',2.45,'#4b4182'),
  ].join('');
};

const symbols={
  world:coastline,heart,digestive,cell,plant_cell,terrain,earth_layers,plate_tectonics,solar_system,
  cloud:()=>cloud,sun:()=>sun,cpu,browser,database,er_diagram,brain,lungs,dna,circuit,memory,
  hydroelectric,neural_network,engine_4stroke,gear_system,hydraulic_press,electric_motor,truss,
  fbd_incline,ray_optics,atom_bohr,galvanic_cell,circle_geometry,probability_tree,court_hierarchy,cash_flow,
  bank,laptop,packet,shield,
  atom:c=>dot(50,50,47,'none',c,.9)+dot(50,50,15,c,c)+path('M43 50H57M50 43V57','none','white',2),
  cart:c=>path('M7 69L5 50L25 44L39 22H71L86 47L96 54V69Z',pale,ink,2)+path('M36 43L44 29H65L75 43Z','white',ink)+dot(25,70,11,ink)+dot(77,70,11,ink)+dot(25,70,4,'white')+dot(77,70,4,'white')+path('M4 83H96M3 29H20M10 36H15','none',c,2),
  force_block:c=>path('M6 76H94',ink,ink,3)+path('M24 38H68V75H24Z','#f5e6cc',ink,2.4)+path('M33 48H59M33 58H52','none','#c6a273',1.6)+arrow('M70 56H94',c)+arrow('M22 68H6',ink)+path('M46 37V14',blue,blue,2.2)+path('M41 20L46 13L51 20',blue,blue,2),
  rocket:c=>path('M50 8C64 22 68 42 66 64H34C32 42 36 22 50 8Z','#f4f9fc',ink,2.4)+path('M34 52L20 68L34 65Z',coral,ink,1.8)+path('M66 52L80 68L66 65Z',coral,ink,1.8)+dot(50,36,8,pale,blue,2)+path('M41 65L50 93L59 65Z','#ffb866',coral,1.8)+arrow('M82 54V22',blue)+arrow('M18 68V92',c),
  person:c=>dot(50,28,19,'#f6c5a9')+path('M17 93Q16 53 50 53T83 93Z',pale,c,2)+path('M31 29Q29 5 53 8Q71 9 70 26Q50 12 31 29',ink),
  book:c=>path('M6 17Q29 9 50 26Q71 9 94 17V83Q72 76 50 93Q28 76 6 83Z','white',ink,2.4)+path('M50 26V93 M14 33L40 40 M14 45L40 52 M60 39L86 32 M60 51L86 44','none',c,3),
  tile:c=>path('M2 28L16 4H98V74L84 96H2Z','#dbedf2',ink,1)+path('M2 28H84L98 4V74L84 96V28','none',c,1)+path('M3 30H83V93H3Z','#f4fbfd','none'),
  pin:()=>path('M50 98Q-10 38 20 14Q50 -9 80 14Q110 38 50 98Z',coral,ink,3)+dot(50,33,13,'white'),
  flag:()=>path('M17 95V8Q33 4 52 13T93 8L80 27L93 52Q70 61 48 49T17 50',pale,ink,3),
  server:c=>[8,38,68].map(y=>group(0,y,1,path('M8 1H92V24H8Z',pale,ink,2)+dot(21,12,5,c)+path('M40 12H80','none',ink,2))).join(''),
  bulb:()=>path('M39 76Q39 65 26 47C-2 1 99 -12 78 44Q61 68 61 76Z','#ffe5a0',ink,2)+path('M38 83H62 M43 91H57 M49 73L42 42L57 42L52 73','none',ink,3),
  leaf:()=>path('M16 83C1 29 44 24 88 7Q94 84 16 83Z','#a7dfb3','#316d4b',2)+path('M7 95L72 27 M28 70L28 50 M45 54L68 57','none','#316d4b',2)
};
export function artwork(name,colour,points=[]){
  if(!assets.includes(name))throw Error('Unknown illustration');
  const defs=[blue,coral].map(c=>`<marker id="${c===blue?'cool':'warm'}" markerWidth="3" markerHeight="3" refX="2.5" refY="1.5" orient="auto"><path d="M0 0L3 1.5L0 3Z" fill="${c}"/></marker>`).join('');
  let view='0 0 100 100';
  if(name==='world'&&points.length===2){
    const values=points.flat();
    if(values.length!==4||!values.every(n=>Number.isFinite(n)&&n>=0&&n<=1)||values[2]<.01||values[3]<.01)throw Error('Invalid map extent');
    view=values.map(n=>100*n).join(' ');
  }
  const ratio = name === 'tile' ? 'none' : 'xMidYMid meet';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="${name==='world'?1028:name==='tile'?288:1440}" viewBox="${view}" preserveAspectRatio="${ratio}" stroke-linejoin="round" stroke-linecap="round"><defs>${defs}</defs>${symbols[name](colour==='sky'?coral:blue)}</svg>`;
}

const cache=new Map();
const imageCache=new Map();

function loadRemoteImage(assetId, accessToken) {
  if (!/^[a-f0-9]{32}$/.test(assetId || '')) {
    const broken = new Image();
    return { image: broken, ready: Promise.resolve(false) };
  }
  if (!imageCache.has(assetId)) {
    const image = new Image();
    const base = getApiBase();
    const ready = (async () => {
      if (base === null || typeof accessToken !== 'function') return false;
      const url = base + '/api/v1/mentor/images/' + assetId;
      let token = await accessToken();
      let resp = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
      if (resp.status === 401) {
        token = await accessToken(token);
        resp = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
      }
      if (!resp.ok) {
        imageCache.delete(assetId);
        return false;
      }
      const blob = await resp.blob();
      if (!blob.type.startsWith('image/')) {
        imageCache.delete(assetId);
        return false;
      }
      const objUrl = URL.createObjectURL(blob);
      image.src = objUrl;
      await image.decode();
      return true;
    })().catch(() => {
      imageCache.delete(assetId);
      return false;
    });
    imageCache.set(assetId, { image, ready });
    if (imageCache.size > 30) {
      const oldestKey = imageCache.keys().next().value;
      const oldest = imageCache.get(oldestKey);
      if (oldest?.image?.src?.startsWith('blob:')) URL.revokeObjectURL(oldest.image.src);
      imageCache.delete(oldestKey);
    }
  }
  return imageCache.get(assetId);
}

export function picture(c, accessToken) {
  if (c.op === 'add_image') return loadRemoteImage(c.asset_id, accessToken);
  const key=c.text+':'+(c.color==='sky'?'warm':'cool')+(c.text==='world'?JSON.stringify(c.points):'');
  if(!cache.has(key)){
    const image=new Image();
    image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(artwork(c.text,c.color,c.points));
    const ready=image.decode().then(()=>true,()=>{cache.delete(key);return false;});
    cache.set(key,{image,ready});
    if(cache.size>30)cache.delete(cache.keys().next().value);
  }
  return cache.get(key);
}
export async function prepareArtwork(commands, accessToken) {
  const targets = commands.filter(c => c.op === 'add_figure' || c.op === 'add_image');
  const results = await Promise.all(targets.map(c => picture(c, accessToken).ready));
  if(results.includes(false))throw Error('Illustration unavailable. Try replaying this step.');
}
