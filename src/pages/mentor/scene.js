// Only this finite scene vocabulary crosses the network. Never hydrate Fabric JSON.
export const SECTION_HEIGHT = 1200;
export const MAX_HEIGHT = 122400;
export const HEADER = 125;
export function validateSection(section) {
  if (
    !section ||
    !Number.isInteger(section.index) ||
    section.index < 1 ||
    section.index > 100 ||
    typeof section.title !== 'string' ||
    section.title.length > 100 ||
    !Number.isInteger(section.top) ||
    section.top < 0 ||
    section.top % SECTION_HEIGHT ||
    section.top + SECTION_HEIGHT > MAX_HEIGHT
  )
    throw Error('This board section could not be restored.');
  return section;
}
const shapes = [
  'add_rectangle',
  'add_circle',
  'add_text',
  'add_equation',
  'add_arrow',
  'add_double_arrow',
  'add_curved_arrow',
  'add_line',
  'add_path',
  'add_polygon',
  'add_callout',
  'add_figure',
  'add_image',
];
const actions = ['highlight', 'clear_selected', 'update_object', 'focus_region'];
const allowed = ['op', 'id', 'x', 'y', 'w', 'h', 'text', 'points', 'color', 'style', 'owner', 'marked', 'note', 'asset_id', 'attribution', 'source_url', 'license_url'];
export const assets = [
  'heart', 'digestive', 'cell', 'plant_cell', 'terrain', 'earth_layers', 'plate_tectonics',
  'solar_system', 'atom', 'atom_bohr', 'galvanic_cell', 'cart', 'force_block', 'rocket',
  'fbd_incline', 'ray_optics', 'server', 'person', 'cloud', 'sun', 'book', 'tile', 'pin',
  'flag', 'world', 'bulb', 'leaf', 'cpu', 'browser', 'database', 'er_diagram', 'brain',
  'lungs', 'dna', 'circuit', 'bank', 'laptop', 'packet', 'shield', 'memory',
  'hydroelectric', 'neural_network', 'engine_4stroke', 'gear_system', 'hydraulic_press',
  'electric_motor', 'truss', 'circle_geometry', 'probability_tree', 'court_hierarchy',
  'cash_flow',
];
const number = (v, max) => Number.isFinite(v) && v >= 0 && v <= max;
function check(c, stored) {
  if (
    !c ||
    Object.keys(c).some((k) => !allowed.includes(k)) ||
    (!shapes.includes(c.op) && (stored || !actions.includes(c.op))) ||
    typeof c.id !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,64}$/.test(c.id) ||
    (stored ? !['ai', 'student'].includes(c.owner) : 'owner' in c) ||
    !['ink', 'sky', 'grey', 'marker'].includes(c.color) ||
    (c.style !== undefined && !['solid', 'dashed', 'dotted'].includes(c.style)) ||
    typeof c.marked !== 'boolean' ||
    typeof c.text !== 'string' ||
    c.text.length > 500 ||
    (c.note!==undefined&&(typeof c.note!=='string'||c.note.length>200)) ||
    (c.asset_id!==undefined&&(typeof c.asset_id!=='string'||c.asset_id.length>64)) ||
    (c.attribution!==undefined&&(typeof c.attribution!=='string'||c.attribution.length>240)) ||
    (c.source_url!==undefined&&(typeof c.source_url!=='string'||c.source_url.length>400||(c.source_url&&!c.source_url.startsWith('https://')))) ||
    (c.license_url!==undefined&&(typeof c.license_url!=='string'||c.license_url.length>400||(c.license_url&&!c.license_url.startsWith('https://')))) ||
    (c.op==='add_figure'&&!assets.includes(c.text)) ||
    (c.op==='add_image'&&!/^[a-f0-9]{32}$/.test(c.asset_id||'')) ||
    !number(c.x, 1600) ||
    !number(c.y, stored ? MAX_HEIGHT : 1000) ||
    !number(c.w, 1600) ||
    !number(c.h, 1000) ||
    !c.w ||
    !c.h ||
    c.x + c.w > 1600 ||
    c.y + c.h > (stored ? MAX_HEIGHT : 1000) ||
    !Array.isArray(c.points) ||
    c.points.length > 512 ||
    c.points.some((p) => !Array.isArray(p) || p.length !== 2 || p.some((n) => !number(n, 1))) ||
    ((c.op === 'add_path' || c.op === 'add_polygon') && c.points.length < 2) ||
    (['add_text', 'add_equation', 'add_callout'].includes(c.op) && !c.text.trim())
  )
    throw Error('Invalid drawing instruction.');
}
export function validateScene(scene) {
  if (
    !Array.isArray(scene) ||
    scene.length > 5000 ||
    new Set(scene.map((c) => c.id)).size !== scene.length
  )
    throw Error('Board limit reached or duplicate object.');
  scene.forEach((c) => check(c, true));
  return scene;
}
export function applyPlan(scene, commands, section) {
  if (section) validateSection(section);
  if (!Array.isArray(commands) || commands.length > 48) throw Error('Invalid diagram.');
  const map = new Map(validateScene(scene).map((c) => [c.id, c]));
  let focus;
  for (const command of commands) {
    check(command, false);
    const c = section ? { ...command, y: command.y + section.top + HEADER } : command;
    if (c.op === 'focus_region') {
      focus = c;
      continue;
    }
    const old = map.get(c.id);
    if (section && old && (old.y < section.top || old.y >= section.top + SECTION_HEIGHT))
      throw Error('Cannot modify an earlier section.');
    if (shapes.includes(c.op)) {
      if (old) throw Error('This diagram would replace an existing object.');
      map.set(c.id, { ...c, owner: 'ai' });
    } else {
      if (old?.owner !== 'ai') throw Error('Only existing Mentor objects can be changed.');
      if (c.op === 'clear_selected') map.delete(c.id);
      if (c.op === 'highlight') map.set(c.id, { ...old, marked: true });
      if (c.op === 'update_object')
        map.set(c.id, {
          ...old,
          x: c.x,
          y: c.y,
          w: c.w,
          h: c.h,
          color: c.color,
          text: c.text || old.text,
          marked: c.marked,
        });
    }
  }
  return { scene: validateScene([...map.values()]), focus };
}
export const blank = { x: 0, y: 0, w: 1, h: 1, color: 'ink', text: '', points: [], marked: false };
