import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPlan, assets, blank, validateScene } from '../src/pages/mentor/scene.js';
import { resolveStatusLabel } from '../src/pages/mentor/status.js';
import { gear_system } from '../src/pages/mentor/templates/engineering.js';
import { court_hierarchy } from '../src/pages/mentor/templates/cs_law_math.js';
import { digestive, plant_cell } from '../src/pages/mentor/templates/biology.js';
import { earth_layers, plate_tectonics, solar_system } from '../src/pages/mentor/templates/geo_astro.js';
import { fbd_incline, ray_optics, atom_bohr, galvanic_cell } from '../src/pages/mentor/templates/physics_chem.js';
const rect = { ...blank, id: 'layer', op: 'add_rectangle', w: 260, h: 80 };
const student = { ...rect, id: 'student', owner: 'student' };
test('continuous board restores world coordinates and limits edits to the current section', () => {
  const first = { index: 1, top: 1200, title: 'First' };
  const next = { index: 2, top: 2400, title: 'Next' };
  const before = applyPlan([student], [rect], first).scene;
  const after = applyPlan(before, [{ ...rect, id: 'other' }], next).scene;
  const restored = validateScene(JSON.parse(JSON.stringify(after)));
  assert.deepEqual(restored.slice(0, 2), before);
  assert.deepEqual(
    restored.map((o) => o.y),
    [0, 1325, 2525],
  );
  for (const op of ['highlight', 'clear_selected', 'update_object'])
    assert.throws(() => applyPlan(restored, [{ ...rect, op }], next));
  assert.throws(() => applyPlan(before, [], { ...next, top: 2000 }));
  assert.throws(() => applyPlan(before, [], { ...next, top: 122400 }));
  assert.throws(() => applyPlan(before, [{ ...rect, id: 'bad', y: 1300 }], next));
});
test('follow-up edits and highlights are scoped to existing AI objects', () => {
  const { scene } = applyPlan([student], [rect]);
  const result = applyPlan(scene, [
    { ...rect, op: 'update_object', x: 80 },
    { ...rect, op: 'highlight' },
  ]);
  assert.equal(result.scene[1].x, 80);
  assert.ok(result.scene[1].marked);
  assert.deepEqual(applyPlan(result.scene, [{ ...rect, op: 'clear_selected' }]).scene, [student]);
  assert.throws(() => applyPlan(scene, [{ ...rect, id: 'student', op: 'clear_selected' }]));
  assert.throws(() => applyPlan(scene, [rect]));
});
test('board rejects unknown code, invalid paths, duplicate ids and oversized batches', () => {
  for (const extra of [
    { op: 'eval' },
    { src: 'remote' },
    { x: Infinity },
    { w: 0 },
    { y: 999 },
    {
      op: 'add_path',
      points: [
        [0, 0],
        [1, 2],
      ],
    },
  ]) {
    assert.throws(() => applyPlan([], [{ ...rect, ...extra }]));
  }
  assert.throws(() => validateScene([student, student]));
  assert.throws(() => applyPlan([], Array(49).fill(rect)));
});

test('universal visual engine ops, styles, license_url, template assets, and searching label validate', () => {
  assert.equal(resolveStatusLabel('searching'), 'Searching educational diagrams...');
  const { scene } = applyPlan([], [
    { ...blank, id: 'd1', op: 'add_double_arrow', x: 10, y: 10, w: 120, h: 10, style: 'dashed', points: [[0, 0.5], [1, 0.5]] },
    { ...blank, id: 'c1', op: 'add_curved_arrow', x: 10, y: 40, w: 120, h: 60, style: 'dotted', points: [[0, 1], [0.5, 0], [1, 1]] },
    { ...blank, id: 'p1', op: 'add_polygon', x: 200, y: 10, w: 80, h: 80, points: [[0.5, 0], [1, 1], [0, 1]] },
    { ...blank, id: 'k1', op: 'add_callout', x: 300, y: 10, w: 180, h: 50, text: 'Key Idea' },
    { ...blank, id: 'i1', op: 'add_image', x: 10, y: 120, w: 300, h: 200, asset_id: 'a'.repeat(32), source_url: 'https://commons.wikimedia.org/wiki/File:X.png', license_url: 'https://creativecommons.org/licenses/by/4.0/' },
    { ...blank, id: 'f1', op: 'add_figure', x: 340, y: 120, w: 200, h: 200, text: 'engine_4stroke' },
  ]);
  assert.equal(scene.length, 6);
  for (const name of ['digestive', 'plant_cell', 'engine_4stroke', 'gear_system', 'hydraulic_press', 'electric_motor', 'truss', 'fbd_incline', 'ray_optics', 'atom_bohr', 'galvanic_cell', 'er_diagram', 'earth_layers', 'plate_tectonics', 'solar_system', 'circle_geometry', 'probability_tree', 'court_hierarchy', 'cash_flow']) {
    assert.ok(assets.includes(name), `Missing asset: ${name}`);
  }
  assert.throws(() => applyPlan([], [{ ...blank, id: 'bad_lic', op: 'add_image', x: 0, y: 0, w: 100, h: 100, asset_id: 'a'.repeat(32), license_url: 'http://insecure.example' }]));
  assert.throws(() => applyPlan([], [{ ...blank, id: 'bad_style', op: 'add_rectangle', x: 0, y: 0, w: 100, h: 100, style: 'zigzag' }]));
  for (const [name, fn] of [
    ['gear_system', gear_system], ['court_hierarchy', court_hierarchy], ['digestive', digestive],
    ['plant_cell', plant_cell], ['earth_layers', earth_layers], ['plate_tectonics', plate_tectonics],
    ['solar_system', solar_system], ['fbd_incline', fbd_incline], ['ray_optics', ray_optics],
    ['atom_bohr', atom_bohr], ['galvanic_cell', galvanic_cell],
  ]) {
    const markup = fn();
    assert.ok(!/&(?!amp;|lt;|gt;|quot;|#)/.test(markup), `Unescaped ampersand in template: ${name}`);
    assert.ok(!markup.includes('NaN') && !markup.includes('undefined'), `Invalid geometry token in template: ${name}`);
  }
});
