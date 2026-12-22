import { Canvas, Point, Rect, Ellipse, Textbox, Polyline, Polygon, Path, Group, Shadow, FabricImage } from 'fabric';
import { picture, prepareArtwork } from './illustrations';
import { blank, validateScene, validateSection, SECTION_HEIGHT, HEADER } from './scene';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const W = 1600,
  H = 1000;

function computeSheet(viewW, viewH, pageH) {
  if (!viewW || !viewH) return { left: 0, width: W };
  const aspect = viewW / viewH;
  if (aspect <= 1.38) return { left: 0, width: W };
  const desired = Math.round(pageH * aspect * 0.94);
  const width = clamp(desired, W, 2640);
  return { left: Math.round((W - width) / 2), width };
}

function buildSectionLayouts(items, sheet) {
  const extra = sheet.width - W;
  const layouts = new Map();
  if (extra < 80) return layouts;
  const byPage = new Map();
  for (const c of items) {
    if (c.owner !== 'ai') continue;
    const pTop = Math.floor(c.y / SECTION_HEIGHT) * SECTION_HEIGHT;
    if (!byPage.has(pTop)) byPage.set(pTop, []);
    byPage.get(pTop).push(c);
  }
  for (const [pTop, group] of byPage) {
    let split = null;
    for (const splitX of [915, 870, 710]) {
      const hasLeft = group.some((c) => c.x + c.w < splitX && c.op !== 'add_arrow' && c.op !== 'add_line');
      const hasRight = group.some((c) => c.x >= splitX - 20 && (c.op === 'add_text' || c.op === 'add_equation'));
      if (hasLeft && hasRight) {
        split = splitX;
        break;
      }
    }
    if (split !== null) {
      const leftZone = group.filter((c) => c.x + c.w < split);
      const minY = Math.min(...leftZone.map((c) => c.y));
      const maxY = Math.max(...leftZone.map((c) => c.y + c.h));
      const minX = Math.min(...leftZone.map((c) => c.x));
      const maxX = Math.max(...leftZone.map((c) => c.x + c.w));
      const bodyTop = pTop + HEADER;
      const bodyBottom = pTop + SECTION_HEIGHT - 22;
      const roomY = Math.max(1, bodyBottom - (bodyTop + 14));
      const rawSpanY = Math.max(1, maxY - minY);
      const scale =
        split === 915 ? clamp(Math.min(1 + (extra / W) * 0.24, roomY / rawSpanY), 1, 1.09) : 1;
      const cx0 = (minX + maxX) / 2;
      const cy0 = (minY + maxY) / 2;
      const shiftL = Math.round(extra * (split === 915 ? 0.3 : 0.26));
      const shiftR = Math.round(extra * (split === 915 ? 0.2 : 0.16));
      const railGrow = Math.round(extra * 0.16);
      layouts.set(pTop, { mode: 'split', split, scale, cx0, cy0, shiftL, shiftR, railGrow, bodyTop, bodyBottom });
    } else if (group.length >= 2) {
      const spread = clamp((sheet.width - 140) / W, 1, 1.38);
      layouts.set(pTop, { mode: 'spread', spread, growW: Math.min(1.2, 1 + (spread - 1) * 0.55) });
    }
  }
  return layouts;
}

function mapDisplayItem(c, layouts) {
  if (c.owner !== 'ai') return c;
  const pTop = Math.floor(c.y / SECTION_HEIGHT) * SECTION_HEIGHT;
  const L = layouts.get(pTop);
  if (!L) return c;
  const isPoly = ['add_line', 'add_arrow', 'add_double_arrow', 'add_curved_arrow', 'add_path', 'add_polygon'].includes(c.op);
  const isText = c.op === 'add_text' || c.op === 'add_equation' || c.op === 'add_callout';
  if (L.mode === 'spread') {
    const mapX = (x) => W / 2 + (x - W / 2) * L.spread;
    if (isPoly) {
      const base =
        c.points.length >= 2
          ? c.points
          : [
              [0, 0],
              [1, 1],
            ];
      const world = base.map(([u, v]) => [mapX(c.x + u * c.w), c.y + v * c.h]);
      const xs = world.map((p) => p[0]);
      const ys = world.map((p) => p[1]);
      const x = Math.min(...xs),
        y = Math.min(...ys);
      const w = Math.max(1, Math.max(...xs) - x);
      const h = Math.max(1, Math.max(...ys) - y);
      return { ...c, x, y, w, h, points: world.map(([wx, wy]) => [(wx - x) / w, (wy - y) / h]) };
    }
    const w = isText ? c.w * L.growW : c.w;
    const cx = mapX(c.x + c.w / 2);
    return { ...c, x: cx - w / 2, w };
  }
  const mapLeft = (wx, wy) => [
    L.cx0 + (wx - L.cx0) * L.scale - L.shiftL,
    clamp(L.cy0 + (wy - L.cy0) * L.scale, L.bodyTop + 8, L.bodyBottom),
  ];
  if (isPoly) {
    const base =
      c.points.length >= 2
        ? c.points
        : [
            [0, 0],
            [1, 1],
          ];
    const world = base.map(([u, v]) => {
      const wx = c.x + u * c.w;
      const wy = c.y + v * c.h;
      if (wx >= L.split - 10) return [wx + L.shiftR, wy];
      if (wx < L.split - 45) return mapLeft(wx, wy);
      return [wx + (L.shiftR - L.shiftL) * 0.35, wy];
    });
    const xs = world.map((p) => p[0]);
    const ys = world.map((p) => p[1]);
    const x = Math.min(...xs),
      y = Math.min(...ys);
    const w = Math.max(1, Math.max(...xs) - x);
    const h = Math.max(1, Math.max(...ys) - y);
    return { ...c, x, y, w, h, points: world.map(([wx, wy]) => [(wx - x) / w, (wy - y) / h]) };
  }
  if (c.x >= L.split - 20) {
    // Only grow wide explanation labels; keep narrow numbered badge chips compact.
    return { ...c, x: c.x + L.shiftR, w: isText && c.w > 90 ? c.w + L.railGrow : c.w };
  }
  if (c.x + c.w < L.split) {
    const [x, y] = mapLeft(c.x, c.y);
    return { ...c, x, y, w: c.w * L.scale, h: c.h * L.scale };
  }
  return c;
}

function fitImageBox(c, nw, nh) {
  const s = Math.min(c.w / nw, c.h / nh);
  return { s, left: c.x + (c.w - nw * s) / 2, top: c.y + (c.h - nh * s) / 2 };
}

const blankCanvas =
  typeof document !== 'undefined'
    ? Object.assign(document.createElement('canvas'), { width: 1, height: 1 })
    : null;

function fallbackObjectFor(c, colors, reason = 'Visual unavailable') {
  const x = clamp(Number.isFinite(c?.x) ? c.x : 80, 0, W - 260);
  const y = clamp(Number.isFinite(c?.y) ? c.y : 120, 0, MAX_FALLBACK_Y);
  const w = clamp(Number.isFinite(c?.w) ? c.w : 420, 220, W - x);
  const h = clamp(Number.isFinite(c?.h) ? c.h : 120, 84, 700);
  const rect = new Rect({
    left: x,
    top: y,
    originX: 'left',
    originY: 'top',
    width: w,
    height: h,
    rx: 14,
    ry: 14,
    fill: '#f1f7fb',
    stroke: colors.sky || '#087aaf',
    strokeWidth: 2,
    strokeDashArray: [8, 6],
    selectable: false,
    evented: false,
  });
  const label = (c?.text || reason).slice(0, 120);
  const caption = new Textbox(`${label}\n(${reason})`, {
    left: x + 18,
    top: y + 18,
    originX: 'left',
    originY: 'top',
    width: Math.max(120, w - 36),
    fontSize: 24,
    fontFamily: 'Kalam, sans-serif',
    fill: colors.ink || '#22384c',
    selectable: false,
    evented: false,
  });
  const grp = new Rect({ left: 0, top: 0, originX: 'left', originY: 'top', width: 1, height: 1, opacity: 0, selectable: false, evented: false });
  rect.sceneItem = c;
  rect.displayItem = c;
  caption.sceneItem = c;
  caption.displayItem = c;
  grp._fallbackParts = [rect, caption];
  grp.sceneItem = c;
  grp.displayItem = c;
  return grp;
}
const MAX_FALLBACK_Y = 122000;

function objectFor(raw, colors, layouts = new Map(), accessToken) {
  const c = mapDisplayItem(raw, layouts);
  const stroke = colors[c.color];
  const strokeDash = c.style === 'dashed' ? [12, 8] : c.style === 'dotted' ? [3, 7] : undefined;
  const options = {
    left: c.x,
    top: c.y,
    originX: 'left',
    originY: 'top',
    stroke,
    strokeWidth: 3,
    strokeUniform: true,
    ...(strokeDash ? { strokeDashArray: strokeDash } : {}),
    fill: 'transparent',
    lockRotation: true,
    lockScalingFlip: true,
    borderColor: colors.sky,
    cornerColor: colors.sky,
    cornerSize: 10,
    transparentCorners: false,
  };
  let obj;
  if (c.op==='add_figure'){
    const {image}=picture(c);
    const loaded = image.complete && image.naturalWidth > 0 && image.naturalHeight > 0;
    obj=new FabricImage(loaded ? image : blankCanvas,{...options, stroke:null, strokeWidth:0,
      width:loaded ? image.naturalWidth : 1,height:loaded ? image.naturalHeight : 1,
      scaleX:c.w/(loaded ? image.naturalWidth : 1),scaleY:c.h/(loaded ? image.naturalHeight : 1),
      lockMovementX:true,lockMovementY:true,lockScalingX:true,lockScalingY:true,
      hasControls:false,hoverCursor:'help'});
  } else if (c.op === 'add_image') {
    const { image } = picture(c, accessToken);
    const loaded = image.complete && image.naturalWidth > 0 && image.naturalHeight > 0;
    const nw = loaded ? image.naturalWidth : 1;
    const nh = loaded ? image.naturalHeight : 1;
    const { s, left, top } = loaded ? fitImageBox(c, nw, nh) : { s: 1, left: c.x, top: c.y };
    obj = new FabricImage(loaded ? image : blankCanvas, {
      ...options,
      left,
      top,
      stroke: null,
      strokeWidth: 0,
      width: nw,
      height: nh,
      scaleX: loaded ? s : c.w,
      scaleY: loaded ? s : c.h,
      lockMovementX: true,
      lockMovementY: true,
      lockScalingX: true,
      lockScalingY: true,
      hasControls: false,
      hoverCursor: 'pointer',
      shadow: new Shadow({ color: 'rgba(15, 23, 42, 0.14)', blur: 10, offsetY: 3 }),
    });
  }
  else if (c.op === 'add_rectangle')
    obj = new Rect({
      ...options,
      width: c.w,
      height: c.h,
      rx: 12,
      ry: 12,
      ...(c.note === 'Source code / steps' ? { fill: '#f4f7fb', strokeWidth: 2 } : {}),
    });
  else if (c.op === 'add_circle') obj = new Ellipse({ ...options, rx: c.w / 2, ry: c.h / 2 });
  else if (c.op === 'add_polygon') {
    const pts = (c.points.length >= 2 ? c.points : [[0, 1], [0.5, 0], [1, 1]]).map(([x, y]) => ({
      x: x * c.w,
      y: y * c.h,
    }));
    obj = new Polygon(pts, {
      ...options,
      fill: c.color === 'sky' ? 'rgba(8, 122, 175, 0.08)' : 'rgba(34, 56, 76, 0.04)',
      strokeLineJoin: 'round',
    });
    obj.set({
      left: c.x + Math.min(...pts.map((p) => p.x)),
      top: c.y + Math.min(...pts.map((p) => p.y)),
    });
  } else if (c.op === 'add_callout') {
    const bg = new Rect({
      width: c.w,
      height: c.h,
      rx: Math.min(20, c.h / 2),
      ry: Math.min(20, c.h / 2),
      fill: c.color === 'sky' ? '#eaf6fc' : '#f4f7fa',
      stroke,
      strokeWidth: 2,
      ...(strokeDash ? { strokeDashArray: strokeDash } : {}),
    });
    const txt = new Textbox(c.text, {
      left: 14,
      top: 8,
      width: Math.max(40, c.w - 28),
      fontSize: 28,
      fontFamily: 'Kalam, sans-serif',
      fill: colors.ink,
      lineHeight: 1.1,
    });
    while (txt.height > c.h - 10 && txt.fontSize > 16) {
      txt.set('fontSize', txt.fontSize - 2);
      txt.initDimensions();
    }
    obj = new Group([bg, txt], {
      ...options,
      stroke: null,
      strokeWidth: 0,
      fill: 'transparent',
    });
  } else if (c.op === 'add_curved_arrow') {
    const pts = (c.points.length >= 2 ? c.points : [[0, 1], [0.5, 0], [1, 0.5]]).map(([x, y]) => ({
      x: x * c.w,
      y: y * c.h,
    }));
    const p0 = pts[0];
    const pEnd = pts.at(-1);
    const ctrl = pts.length >= 3 ? pts[1] : { x: (p0.x + pEnd.x) / 2, y: Math.min(p0.y, pEnd.y) - 24 };
    const a = Math.atan2(pEnd.y - ctrl.y, pEnd.x - ctrl.x);
    const h1 = `${(pEnd.x - 15 * Math.cos(a - 0.48)).toFixed(1)} ${(pEnd.y - 15 * Math.sin(a - 0.48)).toFixed(1)}`;
    const h2 = `${(pEnd.x - 15 * Math.cos(a + 0.48)).toFixed(1)} ${(pEnd.y - 15 * Math.sin(a + 0.48)).toFixed(1)}`;
    const d = `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} Q ${ctrl.x.toFixed(1)} ${ctrl.y.toFixed(1)} ${pEnd.x.toFixed(1)} ${pEnd.y.toFixed(1)} L ${h1} M ${pEnd.x.toFixed(1)} ${pEnd.y.toFixed(1)} L ${h2}`;
    obj = new Path(d, { ...options, strokeWidth: 3.5, strokeLineCap: 'round', strokeLineJoin: 'round', perPixelTargetFind: true });
    obj.set({ left: c.x + Math.min(p0.x, ctrl.x, pEnd.x) - 4, top: c.y + Math.min(p0.y, ctrl.y, pEnd.y) - 4 });
  }
  else if (['add_text', 'add_equation'].includes(c.op)) {
    const isCode = c.note === 'Code snippet';
    obj = new Textbox(c.text, {
      ...options,
      stroke: null,
      strokeWidth: 0,
      width: c.w,
      padding: 8,
      objectCaching: false,
      fontSize: isCode ? 28 : 42,
      fontFamily: isCode ? 'ui-monospace, Consolas, Menlo, monospace' : 'Kalam, sans-serif',
      lineHeight: isCode ? 1.38 : 1.08,
      fill: stroke,
      splitByGrapheme:
        !isCode && (!/\s/u.test(c.text) || c.text.split(/\s+/u).some((word) => word.length * 22 > c.w)),
    });
    while (obj.height > c.h + 4 && obj.fontSize > (isCode ? 16 : 18)) {
      obj.set('fontSize', obj.fontSize - 2);
      obj.initDimensions();
    }
  } else {
    const points = (
      c.points.length >= 2
        ? c.points
        : [
            [0, 0],
            [1, 1],
          ]
    ).map(([x, y]) => ({ x: x * c.w, y: y * c.h }));
    if (c.op === 'add_arrow' || c.op === 'add_double_arrow') {
      const end = points.at(-1),
        start = points.at(-2);
      const a = Math.atan2(end.y - start.y, end.x - start.x);
      for (const d of [-0.48, 0.48])
        points.push({ x: end.x - 16 * Math.cos(a + d), y: end.y - 16 * Math.sin(a + d) }, end);
      if (c.op === 'add_double_arrow') {
        const s0 = points[0],
          s1 = points[1];
        const a0 = Math.atan2(s0.y - s1.y, s0.x - s1.x);
        const lead = [s0];
        for (const d of [-0.48, 0.48])
          lead.push({ x: s0.x - 16 * Math.cos(a0 + d), y: s0.y - 16 * Math.sin(a0 + d) }, s0);
        points.unshift(...lead);
      }
    }
    obj = new Polyline(points, {
      ...options,
      strokeLineCap: 'round',
      strokeLineJoin: 'round',
      strokeWidth: c.color === 'marker' ? 22 : 4,
      opacity: c.color === 'marker' ? 0.32 : 1,
      perPixelTargetFind: true,
    });
    obj.set({
      left: c.x + Math.min(...points.map((p) => p.x)),
      top: c.y + Math.min(...points.map((p) => p.y)),
    });
  }
  obj.setControlsVisibility({ mtr: false });
  if (c.marked)
    obj.set({
      shadow: new Shadow({ color: colors.glow, blur: 10 }),
      backgroundColor: colors.glow,
      ...(obj instanceof Textbox ? { fill: colors.ink } : {}),
    });
  obj.sceneItem = raw;
  obj.displayItem = c;
  return obj;
}
export function mountBoard(host, initial, onChange, onStatus, accessToken) {
  const el = document.createElement('canvas');
  host.append(el);
  const css = getComputedStyle(host);
  const colors = Object.fromEntries(
    Object.entries({
      ink: '--text-primary',
      grey: '--text-secondary',
      sky: '--accent-cyan',
      marker: '--accent-cyan',
      glow: '--accent-cyan-glow',
    }).map(([k, v]) => [k, css.getPropertyValue(v).trim()]),
  );
  const canvas = new Canvas(el, {
    selection: false,
    preserveObjectStacking: true,
    enableRetinaScaling: true,
  });
  let scene = validateScene(initial),
    tool = 'Select',
    ink = 'ink',
    draft,
    trace,
    pan,
    fit = 1,
    zoom = 1;
  let disposed = false,
    exporting = false;
  let pages = [],
    page = 0,
    activeTop,
    frame,
    drawStart = 0,
    sheet = { left: 0, width: W },
    planned = [],
    layouts = new Map();
  const pageHeight = () => (pages.length ? SECTION_HEIGHT : H);
  const top = () => pages[page]?.top ?? 0;
  const startAt = (y) => {
    const offset = Math.floor(y / SECTION_HEIGHT) * SECTION_HEIGHT;
    return offset + (pages[offset / SECTION_HEIGHT]?.index ? HEADER : 0);
  };
  const refreshLayouts = (extraItems = []) => {
    layouts = buildSectionLayouts([...planned, ...scene, ...extraItems], sheet);
  };
  canvas.on('before:render', ({ ctx }) => {
    ctx.save();
    ctx.transform(...canvas.viewportTransform);
    const mid = canvas.getVpCenter().y;
    const span = canvas.height / (2 * canvas.getZoom());
    for (const p of pages.length ? pages : [{ top: 0 }]) {
      if (p.top > mid + span || p.top + pageHeight() < mid - span || (exporting && p.top !== top()))
        continue;
      const sheetH = pageHeight();
      const pad = 10;
      const sheetX = sheet.left + pad;
      const sheetW = sheet.width - pad * 2;
      const sheetY = p.top + pad;
      const innerH = sheetH - pad * 2;
      // Clean classroom whiteboard / premium educational notebook sheet (no dotted grid).
      ctx.save();
      if (!exporting) {
        ctx.shadowColor = 'rgba(15, 32, 48, 0.08)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 6;
      }
      ctx.fillStyle = '#fffefb';
      ctx.beginPath();
      ctx.roundRect(sheetX, sheetY, sheetW, innerH, 20);
      ctx.fill();
      ctx.restore();

      // Subtle crisp board frame border
      ctx.strokeStyle = '#d3dce6';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(sheetX, sheetY, sheetW, innerH, 20);
      ctx.stroke();

      // Subtle notebook inner horizontal writing guide lines (very faint, clean classroom feel)
      const bodyTop = p.index ? p.top + HEADER : sheetY + 24;
      const bodyBottom = sheetY + innerH - 22;
      ctx.strokeStyle = 'rgba(148, 173, 194, 0.14)';
      ctx.lineWidth = 1;
      for (let ly = bodyTop + 96; ly < bodyBottom; ly += 96) {
        ctx.beginPath();
        ctx.moveTo(sheetX + 34, ly);
        ctx.lineTo(sheetX + sheetW - 34, ly);
        ctx.stroke();
      }

      if (p.index) {
        // Classroom heading band at top of section
        ctx.fillStyle = 'rgba(8, 122, 175, 0.06)';
        ctx.beginPath();
        ctx.roundRect(sheetX + 2, sheetY + 2, sheetW - 4, 102, [18, 18, 0, 0]);
        ctx.fill();
        ctx.fillStyle = colors.sky;
        ctx.fillRect(sheetX + 28, p.top + 106, sheetW - 56, 3.5);
        ctx.font = '700 46px Kalam, sans-serif';
        ctx.fillStyle = colors.ink;
        ctx.fillText(p.index + ' · ' + p.title, sheetX + 36, p.top + 76, sheetW - 72);
      }
    }
    ctx.restore();
  });
  let past = [],
    future = [],
    aiUndo = null;
  // Transient strokes and spotlight halos never enter the editable snapshot or undo stack.
  let preview;
  let spotlightIds = new Set();
  function safeInsert(item, index) {
    try {
      const obj = objectFor(item, colors, layouts, accessToken);
      if (typeof index === 'number') canvas.insertAt(index, obj);
      else canvas.add(obj);
      return obj;
    } catch {
      status('A board element could not render; displaying a placeholder card.');
      const fb = fallbackObjectFor(item, colors, 'Render fallback');
      for (const part of fb._fallbackParts) canvas.add(part);
      return fb;
    }
  }
  function cancelPreview() {
    if (!preview) return;
    if (preview.object._fallbackParts) {
      for (const part of preview.object._fallbackParts) canvas.remove(part);
    } else {
      canvas.remove(preview.object);
    }
    preview = null;
    canvas.requestRenderAll();
  }
  function highlight(ids = []) {
    spotlightIds = new Set(Array.isArray(ids) ? ids : []);
    canvas.requestRenderAll();
  }
  canvas.on('after:render', ({ ctx }) => {
    if (!spotlightIds.size) return;
    ctx.save();
    ctx.transform(...canvas.viewportTransform);
    for (const obj of canvas.getObjects()) {
      const id = obj.sceneItem?.id;
      if (!id || !spotlightIds.has(id)) continue;
      if (obj.sceneItem?.op === 'add_figure' || obj.sceneItem?.op === 'add_image') continue;
      const d = obj.displayItem || obj.sceneItem;
      if (!d) continue;
      const pad = d.op === 'add_circle' ? 9 : 7;
      ctx.save();
      ctx.strokeStyle = colors.sky || '#087aaf';
      ctx.lineWidth = d.op === 'add_arrow' || d.op === 'add_line' ? 5 : 4;
      ctx.shadowColor = colors.sky || '#087aaf';
      ctx.shadowBlur = 14;
      if (d.op === 'add_circle') {
        ctx.beginPath();
        ctx.ellipse(d.x + d.w / 2, d.y + d.h / 2, d.w / 2 + pad, d.h / 2 + pad, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (d.op === 'add_text' || d.op === 'add_equation' || d.op === 'add_rectangle') {
        ctx.fillStyle = 'rgba(8, 122, 175, 0.08)';
        ctx.beginPath();
        ctx.roundRect(d.x - pad, d.y - pad, Math.max(24, obj.getScaledWidth?.() || d.w) + pad * 2, Math.max(24, obj.getScaledHeight?.() || d.h) + pad * 2, 12);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  });
  function animate(next, fraction) {
    if (preview?.next !== next) {
      cancelPreview();
      const ids = new Set(scene.map((item) => item.id));
      const c = next.find((item) => !ids.has(item.id));
      if (!c) return;
      let object;
      try {
        object = objectFor(c, colors, layouts, accessToken);
      } catch {
        status('A board element could not animate; showing fallback card.');
        object = fallbackObjectFor(c, colors, 'Render fallback');
        preview = { object, next, length: 1 };
        for (const part of object._fallbackParts) canvas.add(part);
        canvas.requestRenderAll();
        return;
      }
      const disp = object.displayItem || c;
      object.set({ selectable: false, evented: false, objectCaching: false });
      const length =
        object.points?.reduce(
          (sum, p, i, points) =>
            i ? sum + Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) : 0,
          0,
        ) ??
        (disp.op === 'add_circle'
          ? (Math.PI * Math.hypot(disp.w, disp.h)) / Math.SQRT2
          : 2 * (disp.w + disp.h));
      preview = { object, next, length };
      if (object instanceof Textbox || object instanceof FabricImage) {
        object.clipPath = new Rect({
          left: -object.width / 2,
          top: -object.height / 2 - 4,
          originX: 'left',
          originY: 'top',
          height: object.height + 12,
          width: 0,
        });
      } else object.set('strokeDashArray', [length, length]);
      canvas.add(object);
    }
    const { object, length } = preview;
    if (object._fallbackParts) {
      canvas.requestRenderAll();
      return;
    }
    if (object.clipPath) {
      object.clipPath.set('width', object.width * fraction);
      object.dirty = true;
    } else object.set('strokeDashOffset', length * (1 - fraction));
    canvas.requestRenderAll();
  }
  function paint(force = false) {
    cancelPreview();
    canvas.discardActiveObject();
    refreshLayouts();
    const objects = canvas.getObjects();
    if (force) {
      canvas.remove(...objects);
      scene.forEach((c, i) => safeInsert(c, i));
      canvas.requestRenderAll();
      return;
    }
    const retained = new Set(scene);
    const old = new Set(objects.map((o) => o.sceneItem));
    canvas.remove(...objects.filter((o) => !retained.has(o.sceneItem)));
    scene.forEach((c, i) => {
      if (!old.has(c)) safeInsert(c, i);
    });
    canvas.requestRenderAll();
  }
  function status(msg = '') {
    const selected = canvas.getActiveObject()?.sceneItem;
    onStatus({
      empty: !scene.length,
      total: pages.length,
      section: page + 1,
      heading: pages[page]?.title,
      zoom: Math.round(zoom * 100),
      undo: !!past.length,
      redo: !!future.length,
      ai: !!aiUndo,
      owner: selected?.owner,
      note: selected?.note,
      marked: selected?.marked,
      sourceUrl: selected?.source_url,
      licenseUrl: selected?.license_url,
      attribution: selected?.attribution,
      msg,
    });
  }
  function commit(next, history = true) {
    try {
      validateScene(next);
    } catch (e) {
      paint();
      status(e.message);
      return;
    }
    if (history) {
      past = [...past.slice(-29), scene];
      future = [];
    }
    scene = next;
    paint();
    status();
    onChange(scene);
  }
  function center(x = W / 2, y = top() + pageHeight() / 2, factor = 1, notify = true) {
    zoom = clamp(factor, 0.4, 5);
    const scale = zoom * fit;
    const half = Math.min(pageHeight() / 2, canvas.height / (2 * scale));
    y = clamp(y, half, (pages.at(-1)?.top ?? 0) + pageHeight() - half);
    x = clamp(x, sheet.left, sheet.left + sheet.width);
    const previous = page;
    page = Math.floor(y / pageHeight());
    canvas.setViewportTransform([
      scale,
      0,
      0,
      scale,
      canvas.width / 2 - x * scale,
      canvas.height / 2 - y * scale,
    ]);
    if (notify || previous !== page) status();
  }
  let sized = false;
  let manualZoom = false;
  function jumpTo(index, smooth = true) {
    cancelAnimationFrame(frame);
    const from = canvas.getVpCenter();
    const target = clamp(index, 0, Math.max(0, pages.length - 1));
    const y = target * pageHeight() + pageHeight() / 2;
    const x = manualZoom ? from.x : W / 2;
    if (!sized || !smooth || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      center(x, y, zoom);
      return;
    }
    const start = performance.now();
    function tick(now) {
      if (disposed) return;
      const t = 1 - (1 - clamp((now - start) / 380, 0, 1)) ** 3;
      center(from.x + (x - from.x) * t, from.y + (y - from.y) * t, zoom, t === 1);
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  function sections(messages, index) {
    const map = new Map(
      messages.filter((m) => m.section).map((m) => [m.section.top, validateSection(m.section)]),
    );
    planned = messages.flatMap((m) => {
      if (m.role !== 'teacher' || !m.section || !Array.isArray(m.commands)) return [];
      const offset = m.section.top + HEADER;
      return m.commands
        .filter((cmd) => typeof cmd?.op === 'string' && cmd.op.startsWith('add_'))
        .map((cmd) => ({ ...cmd, y: cmd.y + offset, owner: 'ai' }));
    });
    const last = Math.max(
      -1,
      ...map.keys(),
      ...scene.map((c) => Math.floor((c.y + c.h - 1) / SECTION_HEIGHT) * SECTION_HEIGHT),
    );
    pages =
      map.size || last > 0
        ? Array.from(
            { length: last / SECTION_HEIGHT + 1 },
            (_, i) => map.get(i * SECTION_HEIGHT) ?? { top: i * SECTION_HEIGHT, title: 'Earlier notes' },
          )
        : [];
    const prevSheet = sheet;
    if (sized) {
      sheet = computeSheet(canvas.width, canvas.height, pageHeight());
      fit = Math.min(canvas.width / sheet.width, canvas.height / pageHeight());
    }
    const prevLayouts = layouts;
    refreshLayouts();
    const layoutChanged =
      prevSheet.width !== sheet.width ||
      prevLayouts.size !== layouts.size ||
      [...layouts.entries()].some(([k, v]) => JSON.stringify(prevLayouts.get(k)) !== JSON.stringify(v));
    if (layoutChanged) paint(true);
    const selected = messages[index]?.section?.top ?? pages.at(-1)?.top ?? 0;
    if (activeTop !== selected || !sized) jumpTo(selected / SECTION_HEIGHT, sized);
    else status();
    activeTop = selected;
  }
  function scroll(dx, dy) {
    cancelAnimationFrame(frame);
    manualZoom = true;
    const mid = canvas.getVpCenter();
    center(mid.x + dx / canvas.getZoom(), mid.y + dy / canvas.getZoom(), zoom, false);
  }
  const surface = host.closest('.mentor-board');
  function wheel(e) {
    if (e.ctrlKey || e.target.closest('.mentor-board-header,.mentor-section-nav,.mentor-inspect') || trace || pan) return;
    e.preventDefault();
    scroll(e.deltaX, e.deltaY * (e.deltaMode === 1 ? 20 : e.deltaMode === 2 ? canvas.height : 1));
  }
  let finger;
  function touch(e) {
    finger = null;
    if (e.touches.length !== 1 || e.target.closest('button,.mentor-board-header,.mentor-section-nav,.mentor-inspect')) return;
    if (!host.parentElement.inert && (tool !== 'Select' || canvas.findTarget(e).target)) return;
    finger = e.touches[0];
  }
  function drag(e) {
    if (!finger || e.touches.length !== 1) return;
    e.preventDefault();
    scroll(finger.clientX - e.touches[0].clientX, finger.clientY - e.touches[0].clientY);
    finger = e.touches[0];
  }
  surface.addEventListener('wheel', wheel, { passive: false });
  surface.addEventListener('touchstart', touch, { capture: true, passive: true });
  surface.addEventListener('touchmove', drag, { capture: true, passive: false });
  const resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    const previous = canvas.getVpCenter();
    canvas.setDimensions({ width: w, height: h });
    const prevWidth = sheet.width;
    sheet = computeSheet(w, h, pageHeight());
    fit = Math.min(w / sheet.width, h / pageHeight());
    if (sized) {
      if (prevWidth !== sheet.width) paint(true);
      center(previous.x, previous.y, zoom);
    } else {
      sized = true;
      paint(true);
      center();
    }
  });
  resize.observe(host);
  const cursor = () => {
    canvas.defaultCursor = tool === 'Pan' ? 'grab' : tool === 'Select' ? 'default' : 'crosshair';
  };
  function choose(t) {
    canvas.discardActiveObject();
    tool = t;
    cursor();
    canvas.skipTargetFind = !['Select', 'Eraser'].includes(t);
    canvas.requestRenderAll();
    status();
  }
  canvas.on('selection:created', () => status());
  canvas.on('selection:updated', () => status());
  canvas.on('selection:cleared', () => status());
  canvas.on('object:modified', ({ target: o }) => {
    const c = o.sceneItem;
    if (!c) return;
    if (c.op === 'add_image') {
      const d = o.displayItem || c;
      const dx = o.left - (d.x + (d.w - o.getScaledWidth()) / 2);
      const dy = o.top - (d.y + (d.h - o.getScaledHeight()) / 2);
      const scale = d.w && c.w ? d.w / c.w : 1;
      const updated = {
        ...c,
        x: clamp(Math.round(c.x + dx / scale), 0, W - c.w),
        y: clamp(Math.round(c.y + dy / scale), startAt(c.y), startAt(c.y) + H - c.h),
      };
      queueMicrotask(() => {
        if (!disposed && scene.includes(c)) commit(scene.map((s) => (s === c ? updated : s)));
      });
      return;
    }
    const w = clamp(o instanceof Textbox ? o.getScaledWidth() : c.w * o.scaleX, 1, W);
    const h = clamp(o instanceof Textbox ? o.getScaledHeight() : c.h * o.scaleY, 1, H);
    const updated = {
      ...c,
      w,
      h,
      x: clamp(o.left, 0, W - w),
      y: clamp(o.top, startAt(c.y), startAt(c.y) + H - h),
      text: o instanceof Textbox ? o.text : c.text,
    };
    // Fabric fires modified while finishing the transform. Deselecting in
    // that call stack would finalize the same transform recursively.
    queueMicrotask(() => {
      if (!disposed && scene.includes(c)) commit(scene.map((s) => (s === c ? updated : s)));
    });
  });
  function point(e) {
    const p = canvas.getScenePoint(e);
    return [clamp(Math.round(p.x), 0, W - 1), clamp(Math.round(p.y), drawStart, drawStart + H - 1)];
  }
  function draw() {
    const xs = trace.map((p) => p[0]),
      ys = trace.map((p) => p[1]);
    let x = Math.min(...xs),
      y = Math.min(...ys),
      w = Math.max(1, Math.max(...xs) - x),
      h = Math.max(1, Math.max(...ys) - y);
    if (tool === 'Circle') w = h = Math.min(Math.max(w, h), W - x, drawStart + H - y);
    const op = {
      Pen: 'add_path',
      Highlighter: 'add_path',
      Rectangle: 'add_rectangle',
      Circle: 'add_circle',
      Line: 'add_line',
      Arrow: 'add_arrow',
    }[tool];
    const points = ['add_rectangle', 'add_circle'].includes(op)
      ? []
      : trace.map(([a, b]) => [(a - x) / w, (b - y) / h]);
    const c = {
      ...blank,
      op,
      id: draft?.sceneItem.id ?? 's_' + crypto.randomUUID(),
      owner: 'student',
      color: tool === 'Highlighter' ? 'marker' : ink,
      x,
      y,
      w,
      h,
      points,
    };
    if (draft) canvas.remove(draft);
    draft = objectFor(c, colors);
    canvas.add(draft);
  }
  canvas.on('mouse:down', ({ e, target }) => {
    if (tool === 'Select') return;
    if (tool === 'Eraser') {
      if (['add_figure', 'add_image'].includes(target?.sceneItem?.op)) {
        status('Illustrations are protected. Use Undo to remove a recent addition.');
        return;
      }
      if (target) commit(scene.filter((s) => s !== target.sceneItem));
      return;
    }
    if (tool === 'Pan') {
      manualZoom = true;
      pan = canvas.getViewportPoint(e);
      return;
    }
    const pos = canvas.getScenePoint(e);
    drawStart = startAt(pos.y);
    if (
      pos.x < 0 ||
      pos.y < 0 ||
      pos.y < drawStart ||
      pos.x > W ||
      pos.y > drawStart + H ||
      pos.y >= (pages.at(-1)?.top ?? 0) + pageHeight()
    ) {
      status('Start inside the teaching board.');
      return;
    }
    const [x, y] = point(e);
    if (tool === 'Text' || tool === 'Equation') {
      const text = window
        .prompt(tool === 'Equation' ? 'Enter equation (Unicode or plain text)' : 'Enter text')
        ?.trim();
      if (text)
        commit([
          ...scene,
          {
            ...blank,
            id: 's_' + crypto.randomUUID(),
            owner: 'student',
            color: ink,
            op: tool === 'Text' ? 'add_text' : 'add_equation',
            text,
            x: Math.min(x, W - 320),
            y: Math.min(y, drawStart + H - 50),
            w: 320,
            h: 50,
          },
        ]);
      return;
    }
    trace = [[x, y]];
  });
  canvas.on('mouse:move', ({ e }) => {
    if (pan) {
      const p = canvas.getViewportPoint(e);
      scroll(pan.x - p.x, pan.y - p.y);
      pan = p;
      return;
    }
    if (!trace) return;
    if (['Pen', 'Highlighter'].includes(tool)) {
      if (trace.length >= 512) trace = trace.filter((_, i) => i % 2 === 0);
      trace.push(point(e));
    } else trace[1] = point(e);
    draw();
  });
  canvas.on('mouse:up', () => {
    if (draft) commit([...scene, draft.sceneItem]);
    draft = trace = pan = null;
  });
  paint();
  function restoreImages() {
    if (!scene.some((c) => c.op === 'add_figure' || c.op === 'add_image')) return;
    prepareArtwork(scene, accessToken)
      .then(() => {
        if (disposed) return;
        for (const obj of canvas.getObjects()) {
          if (!(obj instanceof FabricImage)) continue;
          const c = obj.sceneItem;
          const d = obj.displayItem || c;
          const image = picture(c, accessToken).image;
          if (!image.naturalWidth || !image.naturalHeight) continue;
          if (c.op === 'add_image' || c.op === 'add_figure') {
            obj.setElement(image);
            if (c.op === 'add_image') {
              const { s, left, top } = fitImageBox(d, image.naturalWidth, image.naturalHeight);
              obj.set({
                left,
                top,
                width: image.naturalWidth,
                height: image.naturalHeight,
                scaleX: s,
                scaleY: s,
                dirty: true,
              });
            } else {
              obj.set({
                width: image.naturalWidth,
                height: image.naturalHeight,
                scaleX: d.w / image.naturalWidth,
                scaleY: d.h / image.naturalHeight,
                dirty: true,
              });
            }
          }
          obj.setCoords();
        }
        canvas.requestRenderAll();
      })
      .catch(() => {
        if (disposed) return;
        for (const obj of canvas.getObjects()) {
          if (!(obj instanceof FabricImage)) continue;
          const c = obj.sceneItem;
          if (!c || (c.op !== 'add_image' && c.op !== 'add_figure')) continue;
          const image = picture(c, accessToken).image;
          if (image.naturalWidth > 0 && image.naturalHeight > 0) continue;
          const d = obj.displayItem || c;
          const fb = fallbackObjectFor(d, colors, 'Illustration failed to load — reopen or retry');
          canvas.remove(obj);
          for (const part of fb._fallbackParts) canvas.add(part);
        }
        canvas.requestRenderAll();
        status('An illustration could not load. Showing a placeholder; reopen this lesson to retry.');
      });
  }
  restoreImages();
  document.fonts
    .load('400 42px Kalam')
    .then(() => {
      if (!disposed && !preview && !draft && !canvas.getActiveObject()) paint();
    })
    .catch(() => {
      /* The system font remains editable. */
    });
  return {
    animate,
    highlight,
    prepare: (cmds) => prepareArtwork(cmds, accessToken),
    cancelPreview,
    hasObject: (id) => canvas.getObjects().some((o) => o.sceneItem?.id === id),
    sections,
    jump(delta) {
      manualZoom = true;
      jumpTo(page + delta);
    },
    follow(c, section, diagram) {
      // A point on a graph only makes sense with its axes. Keep the complete
      // plot or the full annotation column visible when following math cues.
      if (!manualZoom && canvas.width < 620 && diagram?.startsWith('math_')) {
        const plot = c.x < 900;
        const width = plot ? 906 : W;
        const factor = Math.max(1, Math.min((canvas.width - 8) / width, (canvas.height - 12) / H) / fit);
        const offset = section ? section.top + HEADER : 0;
        const radius = Math.min(W / 2, canvas.width / (2 * factor * fit));
        const cx = plot ? radius : W - radius;
        const mid = canvas.getVpCenter();
        if (Math.abs(zoom - factor) > 0.01 || Math.abs(mid.x - cx) > 1 || Math.abs(mid.y - offset - H / 2) > HEADER) {
          cancelAnimationFrame(frame);
          center(cx, offset + H / 2, factor);
        }
        return;
      }
      if (manualZoom || canvas.width >= 620 || !['add_text', 'add_equation', 'highlight'].includes(c.op))
        return;
      const scale = Math.min(0.44, (canvas.width - 20) / c.w, (canvas.height - 12) / c.h);
      const factor = Math.max(1, scale / fit);
      const mid = canvas.getVpCenter();
      const offset = section ? section.top + HEADER : 0;
      const x = c.x + c.w / 2,
        y = c.y + c.h / 2;
      cancelAnimationFrame(frame);
      if (
        Math.abs(zoom - factor) < 0.05 &&
        Math.abs(x - mid.x) + c.w / 2 < canvas.width / (2 * scale) &&
        Math.abs(offset + y - mid.y) + c.h / 2 < canvas.height / (2 * scale)
      )
        return;
      const radius = canvas.width / (2 * fit * factor);
      const half = canvas.height / (2 * fit * factor);
      center(
        radius >= W / 2 ? W / 2 : clamp(x, radius, W - radius),
        offset + (half >= H / 2 ? H / 2 : clamp(y, half, H - half)),
        factor,
      );
    },
    ink(value) {
      ink = value;
    },
    choose,
    read: () => scene,
    replace(next) {
      aiUndo = null;
      commit(validateScene(next));
      restoreImages();
      center();
    },
    plan(next, focus) {
      cancelPreview();
      const before = new Set(scene);
      const after = new Set(next);
      const touched = new Set(
        [...scene, ...next]
          .filter((c) => c.owner === 'ai' && before.has(c) !== after.has(c))
          .map((c) => c.id),
      );
      if (touched.size) {
        aiUndo = { before: scene, touched };
        commit(next);
        const hasPendingMedia = next.some((item) => {
          if (item.op !== 'add_image' && item.op !== 'add_figure') return false;
          const img = picture(item, accessToken).image;
          return !img.complete || !img.naturalWidth;
        });
        if (hasPendingMedia) restoreImages();
      }
      if (focus && !manualZoom) {
        cancelAnimationFrame(frame);
        center(focus.x + focus.w / 2, focus.y + focus.h / 2, Math.min(W / focus.w, H / focus.h) * 0.9);
      }
    },
    action(name) {
      if(name==='Mark'){
        const selected=canvas.getActiveObject()?.sceneItem;
        if(selected)commit(scene.map(c=>c===selected?{...c,marked:!c.marked}:c));
      }
      if (['Fit', 'Zoom in', 'Zoom out'].includes(name)) {
        manualZoom = true;
        cancelAnimationFrame(frame);
      }
      if (name === 'Undo' && past.length) {
        future.push(scene);
        commit(past.pop(), false);
      }
      if (name === 'Redo' && future.length) {
        past.push(scene);
        commit(future.pop(), false);
      }
      if (name === 'Undo AI' && aiUndo) {
        const { before, touched } = aiUndo;
        aiUndo = null;
        commit([...scene.filter((c) => !touched.has(c.id)), ...before.filter((c) => touched.has(c.id))]);
      }
      if (name === 'Clear' && window.confirm('Clear all objects on this board?')) commit([]);
      if (name === 'Fit') center();
      if (name === 'Zoom in' || name === 'Zoom out') {
        zoom = clamp(zoom * (name === 'Zoom in' ? 1.25 : 0.8), 0.4, 5);
        canvas.zoomToPoint(new Point(canvas.width / 2, canvas.height / 2), fit * zoom);
        status();
      }
      if (name === 'Export PNG') {
        const old = canvas.viewportTransform.slice();
        exporting = true;
        canvas.setViewportTransform([1, 0, 0, 1, -sheet.left, -top()]);
        try {
          const a = document.createElement('a');
          a.download = 'anvix-board.png';
          a.href = canvas.toDataURL({ format: 'png', width: sheet.width, height: pageHeight() });
          a.click();
        } finally {
          exporting = false;
          canvas.setViewportTransform(old);
        }
      }
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      surface.removeEventListener('wheel', wheel);
      surface.removeEventListener('touchstart', touch, true);
      surface.removeEventListener('touchmove', drag, true);
      resize.disconnect();
      canvas.dispose();
      host.replaceChildren();
    },
  };
}
