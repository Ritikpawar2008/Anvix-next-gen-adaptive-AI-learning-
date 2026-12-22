import { useEffect, useRef, useState } from 'react';
import {
  Scene,
  PerspectiveCamera,
  WebGLRenderer,
  BoxGeometry,
  SphereGeometry,
  CylinderGeometry,
  ConeGeometry,
  TorusGeometry,
  MeshBasicMaterial,
  Mesh,
  Group,
  Line,
  BufferGeometry,
  LineBasicMaterial,
  Vector3,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const MODELS = [
  ['cube', 'Cube'],
  ['sphere', 'Sphere'],
  ['cylinder', 'Cylinder'],
  ['cone', 'Cone'],
  ['prism', 'Triangular Prism'],
  ['pyramid', 'Square Pyramid'],
  ['network', 'Network Graph'],
  ['water_molecule', 'H₂O Molecule (Bent)'],
  ['tetrahedral', 'CH₄ Tetrahedral'],
  ['dna_helix', 'DNA Double Helix'],
  ['atom_bohr', 'Bohr Atom Shells'],
  ['solar_3d', 'Solar System Orbits'],
];

const NOTES = {
  solar_3d: 'Illustrative orbital sizes and spacing — not to scale.',
  atom_bohr: 'Illustrative shell model (classical Bohr visualization).',
  water_molecule: 'Approximate H–O–H bond angle: 104.5°.',
  tetrahedral: 'Ideal tetrahedral bond angle: 109.5°.',
  dna_helix: 'Simplified schematic double helix with base-pair rungs.',
};

export default function Model({ initial = 'cube', close }) {
  const [type, setType] = useState(MODELS.some(([k]) => k === initial) ? initial : 'cube');
  const host = useRef(null);
  useEffect(() => {
    const node = host.current;
    let renderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      node.textContent = '3D needs WebGL. The whiteboard is still available.';
      return;
    }
    node.replaceChildren(renderer.domElement);
    const scene = new Scene();
    const group = new Group();
    const camera = new PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(2.4, 2.2, 5.4);
    scene.add(group);
    const sky = getComputedStyle(node).getPropertyValue('--accent-cyan').trim() || '#087aaf';
    const ink = getComputedStyle(node).getPropertyValue('--bg-dark').trim() || '#22384c';
    const materials = [];
    const track = (m) => (materials.push(m), m);
    const lineMat = track(new LineBasicMaterial({ color: sky }));
    const coralLineMat = track(new LineBasicMaterial({ color: '#ba4547' }));
    const meshMat = track(new MeshBasicMaterial({ wireframe: true, color: ink }));
    const solidCyan = track(new MeshBasicMaterial({ color: sky }));
    const solidCoral = track(new MeshBasicMaterial({ color: '#ba4547' }));
    const solidAmber = track(new MeshBasicMaterial({ color: '#e5a93c' }));
    const solidInk = track(new MeshBasicMaterial({ color: ink }));

    if (type === 'network') {
      for (let i = 0; i < 6; i++) {
        const v = new Vector3(Math.cos((i * Math.PI) / 3) * 1.6, Math.sin((i * Math.PI) / 3) * 1.6, (i % 2) - 0.5);
        const mesh = new Mesh(new SphereGeometry(0.22, 10, 8), meshMat);
        mesh.position.copy(v);
        group.add(mesh, new Line(new BufferGeometry().setFromPoints([new Vector3(), v]), lineMat));
      }
      group.add(new Mesh(new SphereGeometry(0.35, 12, 8), meshMat));
    } else if (type === 'water_molecule') {
      const oxygen = new Mesh(new SphereGeometry(0.55, 20, 16), solidCoral);
      const half = ((104.5 / 2) * Math.PI) / 180;
      const h1Pos = new Vector3(Math.sin(half) * 1.45, Math.cos(half) * 1.45 - 0.4, 0);
      const h2Pos = new Vector3(-Math.sin(half) * 1.45, Math.cos(half) * 1.45 - 0.4, 0);
      oxygen.position.set(0, -0.4, 0);
      const h1 = new Mesh(new SphereGeometry(0.32, 16, 12), solidCyan);
      const h2 = new Mesh(new SphereGeometry(0.32, 16, 12), solidCyan);
      h1.position.copy(h1Pos);
      h2.position.copy(h2Pos);
      group.add(
        oxygen, h1, h2,
        new Line(new BufferGeometry().setFromPoints([oxygen.position, h1Pos]), lineMat),
        new Line(new BufferGeometry().setFromPoints([oxygen.position, h2Pos]), lineMat),
      );
    } else if (type === 'tetrahedral') {
      const c = new Mesh(new SphereGeometry(0.45, 18, 14), solidInk);
      const verts = [
        new Vector3(1, 1, 1),
        new Vector3(1, -1, -1),
        new Vector3(-1, 1, -1),
        new Vector3(-1, -1, 1),
      ].map((v) => v.normalize().multiplyScalar(1.65));
      group.add(c);
      for (const v of verts) {
        const h = new Mesh(new SphereGeometry(0.26, 14, 12), solidCyan);
        h.position.copy(v);
        group.add(h, new Line(new BufferGeometry().setFromPoints([new Vector3(), v]), lineMat));
      }
    } else if (type === 'dna_helix') {
      const s1 = [], s2 = [];
      for (let i = 0; i < 18; i++) {
        const t = i * 0.48;
        const y = (i - 8.5) * 0.24;
        const p1 = new Vector3(Math.cos(t) * 0.9, y, Math.sin(t) * 0.9);
        const p2 = new Vector3(-Math.cos(t) * 0.9, y, -Math.sin(t) * 0.9);
        s1.push(p1); s2.push(p2);
        const d1 = new Mesh(new SphereGeometry(0.09, 8, 6), solidCyan);
        const d2 = new Mesh(new SphereGeometry(0.09, 8, 6), solidCoral);
        d1.position.copy(p1); d2.position.copy(p2);
        group.add(d1, d2);
        if (i % 2 === 0) group.add(new Line(new BufferGeometry().setFromPoints([p1, p2]), lineMat));
      }
      group.add(new Line(new BufferGeometry().setFromPoints(s1), lineMat));
      group.add(new Line(new BufferGeometry().setFromPoints(s2), coralLineMat));
    } else if (type === 'atom_bohr') {
      group.add(new Mesh(new SphereGeometry(0.32, 16, 14), solidCoral));
      [
        [1.1, 0, 0],
        [1.55, Math.PI / 3, 0.4],
        [2.0, -Math.PI / 4, Math.PI / 2],
      ].forEach(([r, rx, ry], i) => {
        const ring = new Mesh(new TorusGeometry(r, 0.025, 8, 48), lineMat);
        ring.rotation.set(rx, ry, 0);
        group.add(ring);
        const e = new Mesh(new SphereGeometry(0.11, 10, 8), i === 2 ? solidAmber : solidCyan);
        e.position.set(r, 0, 0);
        ring.add(e);
      });
    } else if (type === 'solar_3d') {
      camera.position.set(0, 4.2, 6.2);
      group.add(new Mesh(new SphereGeometry(0.55, 20, 16), solidAmber));
      [0.95, 1.35, 1.75, 2.15, 2.75, 3.35].forEach((r, idx) => {
        const orbit = new Mesh(new TorusGeometry(r, 0.015, 6, 64), lineMat);
        orbit.rotation.x = Math.PI / 2;
        group.add(orbit);
        const ang = idx * 1.1;
        const p = new Mesh(new SphereGeometry(idx >= 4 ? 0.19 : 0.11, 12, 10), idx === 2 ? solidCyan : idx === 3 ? solidCoral : solidInk);
        p.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
        group.add(p);
      });
    } else if (type === 'cylinder') {
      group.add(new Mesh(new CylinderGeometry(1.1, 1.1, 2.2, 24, 2), meshMat));
    } else if (type === 'cone') {
      group.add(new Mesh(new ConeGeometry(1.25, 2.3, 24, 2), meshMat));
    } else if (type === 'prism') {
      group.add(new Mesh(new CylinderGeometry(1.25, 1.25, 2.2, 3, 1), meshMat));
    } else if (type === 'pyramid') {
      group.add(new Mesh(new ConeGeometry(1.4, 2.2, 4, 1), meshMat));
    } else {
      group.add(
        new Mesh(
          type === 'sphere' ? new SphereGeometry(1.5, 24, 16) : new BoxGeometry(2, 2, 2, 4, 4, 4),
          meshMat,
        ),
      );
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    const render = () => renderer.render(scene, camera);
    controls.addEventListener('change', render);
    const resize = new ResizeObserver(() => {
      if (!node.clientHeight) return;
      camera.aspect = node.clientWidth / node.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(node.clientWidth, node.clientHeight);
      render();
    });
    resize.observe(node);
    return () => {
      resize.disconnect();
      controls.dispose();
      group.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
      });
      materials.forEach((m) => m.dispose());
      renderer.dispose();
      node.replaceChildren();
    };
  }, [type]);
  return (
    <section className="mentor-model">
      <div>
        <select aria-label="3D subject" value={type} onChange={(e) => setType(e.target.value)}>
          {MODELS.map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </select>
        <button onClick={close}>Close 3D</button>
      </div>
      <div style={{ flex: 1, minHeight: 0 }} ref={host} />
      <small>{NOTES[type] ? `${NOTES[type]} · ` : ''}Drag to rotate · Scroll or pinch to zoom</small>
    </section>
  );
}
