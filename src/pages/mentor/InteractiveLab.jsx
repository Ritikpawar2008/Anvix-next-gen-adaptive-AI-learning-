import { useMemo, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';

function defaultsFor(spec) {
  const out = {};
  for (const p of spec?.params || []) out[p.key] = p.default;
  return out;
}

function renderSvgChart(id, vals) {
  const W = 340, H = 180, pad = 28;
  const xMap = (v, lo, hi) => pad + ((v - lo) / (hi - lo || 1)) * (W - pad * 2);
  const yMap = (v, lo, hi) => H - pad - ((v - lo) / (hi - lo || 1)) * (H - pad * 2);

  if (id === 'dc_circuit') {
    const I = vals.voltage / Math.max(0.5, vals.resistance);
    const P = vals.voltage * I;
    const glow = Math.min(1, I / 2.4);
    return {
      metrics: [
        ['Current (I)', `${I.toFixed(2)} A`],
        ['Power (P)', `${P.toFixed(1)} W`],
      ],
      svg: (
        <svg viewBox={`0 0 ${W} ${H}`} className="mentor-lab-svg" role="img" aria-label="Interactive DC circuit">
          <rect x="40" y="34" width="260" height="112" rx="10" fill="none" stroke="#22384c" strokeWidth="3" />
          <line x1="28" y1="78" x2="52" y2="78" stroke="#22384c" strokeWidth="4" />
          <line x1="33" y1="90" x2="47" y2="90" stroke="#22384c" strokeWidth="3" />
          <text x="60" y="88" fontSize="13" fill="#087aaf" fontWeight="700">{vals.voltage}V</text>
          <path d="M128 34 L138 22 L152 46 L166 22 L180 46 L194 22 L206 34" fill="none" stroke="#ba4547" strokeWidth="3" />
          <text x="167" y="18" textAnchor="middle" fontSize="12" fill="#ba4547" fontWeight="700">{vals.resistance} Ω</text>
          <circle cx="300" cy="90" r={16 + glow * 8} fill={`rgba(255,212,71,${0.18 + glow * 0.55})`} />
          <circle cx="300" cy="90" r="14" fill="#fff7d1" stroke="#b57e22" strokeWidth="2.4" />
          <text x="275" y="94" textAnchor="end" fontSize="12" fill="#7c5310" fontWeight="700">{P.toFixed(1)}W</text>
          <text x="170" y="168" textAnchor="middle" fontSize="13" fill="#087aaf" fontWeight="700">I = V / R = {I.toFixed(2)} A →</text>
        </svg>
      ),
    };
  }

  if (id === 'projectile') {
    const th = (vals.angle * Math.PI) / 180;
    const vx = vals.v0 * Math.cos(th);
    const vy = vals.v0 * Math.sin(th);
    const tFlight = (2 * vy) / vals.g;
    const range = vx * tFlight;
    const hMax = (vy * vy) / (2 * vals.g);
    const hiX = Math.max(20, range * 1.1);
    const hiY = Math.max(10, hMax * 1.25);
    const pts = Array.from({ length: 37 }, (_, i) => {
      const t = (tFlight * i) / 36;
      return `${xMap(vx * t, 0, hiX).toFixed(1)},${yMap(Math.max(0, vy * t - 0.5 * vals.g * t * t), 0, hiY).toFixed(1)}`;
    }).join(' ');
    return {
      metrics: [
        ['Max Height', `${hMax.toFixed(1)} m`],
        ['Range', `${range.toFixed(1)} m`],
        ['Flight Time', `${tFlight.toFixed(2)} s`],
      ],
      svg: (
        <svg viewBox={`0 0 ${W} ${H}`} className="mentor-lab-svg" role="img" aria-label="Projectile trajectory">
          <line x1={pad} y1={H - pad} x2={W - pad} y2={H - pad} stroke="#22384c" strokeWidth="2" />
          <line x1={pad} y1={pad} x2={pad} y2={H - pad} stroke="#22384c" strokeWidth="2" />
          <polyline points={pts} fill="none" stroke="#087aaf" strokeWidth="3" />
          <circle cx={xMap(range / 2, 0, hiX)} cy={yMap(hMax, 0, hiY)} r="4.5" fill="#ba4547" />
          <circle cx={xMap(range, 0, hiX)} cy={H - pad} r="4.5" fill="#087aaf" />
          <text x={xMap(range / 2, 0, hiX)} y={Math.max(16, yMap(hMax, 0, hiY) - 8)} textAnchor="middle" fontSize="11" fill="#ba4547" fontWeight="700">H={hMax.toFixed(1)}m</text>
          <text x={W - pad} y={H - 8} textAnchor="end" fontSize="11" fill="#22384c">R={range.toFixed(1)}m</text>
        </svg>
      ),
    };
  }

  if (id === 'quadratic') {
    const a = vals.a === 0 ? 0.5 : vals.a;
    const { b, c } = vals;
    const vx = -b / (2 * a);
    const vy = a * vx * vx + b * vx + c;
    const disc = b * b - 4 * a * c;
    const loX = -6, hiX = 6;
    const ys = Array.from({ length: 49 }, (_, i) => {
      const x = loX + ((hiX - loX) * i) / 48;
      return a * x * x + b * x + c;
    });
    const loY = Math.min(-4, ...ys), hiY = Math.max(4, ...ys);
    const pts = ys.map((y, i) => `${xMap(loX + ((hiX - loX) * i) / 48, loX, hiX).toFixed(1)},${yMap(y, loY, hiY).toFixed(1)}`).join(' ');
    const roots = disc >= 0 ? [(-b - Math.sqrt(disc)) / (2 * a), (-b + Math.sqrt(disc)) / (2 * a)] : [];
    return {
      metrics: [
        ['Vertex', `(${vx.toFixed(2)}, ${vy.toFixed(2)})`],
        ['Discriminant', `${disc.toFixed(1)}`],
        ['Real Roots', roots.length ? roots.map((r) => r.toFixed(2)).join(', ') : 'None'],
      ],
      svg: (
        <svg viewBox={`0 0 ${W} ${H}`} className="mentor-lab-svg" role="img" aria-label="Quadratic parabola">
          <line x1={pad} y1={yMap(0, loY, hiY)} x2={W - pad} y2={yMap(0, loY, hiY)} stroke="#8fa3b5" strokeWidth="1.5" />
          <line x1={xMap(0, loX, hiX)} y1={pad} x2={xMap(0, loX, hiX)} y2={H - pad} stroke="#8fa3b5" strokeWidth="1.5" />
          <polyline points={pts} fill="none" stroke="#087aaf" strokeWidth="3" />
          {vx >= loX && vx <= hiX && <circle cx={xMap(vx, loX, hiX)} cy={yMap(vy, loY, hiY)} r="4.5" fill="#ba4547" />}
          {roots.filter((r) => r >= loX && r <= hiX).map((r, idx) => (
            <circle key={idx} cx={xMap(r, loX, hiX)} cy={yMap(0, loY, hiY)} r="4" fill="#2f7852" />
          ))}
        </svg>
      ),
    };
  }

  if (id === 'trig_wave' || id === 'wave_propagation') {
    const amp = vals.amp;
    const freq = vals.freq;
    const wl = id === 'wave_propagation' ? vals.wavelength : (2 * Math.PI) / freq;
    const phase = id === 'trig_wave' ? vals.phase : 0;
    const pts = Array.from({ length: 73 }, (_, i) => {
      const x = (i / 72) * 12;
      const y = amp * Math.sin(((2 * Math.PI) / wl) * x + phase);
      return `${xMap(x, 0, 12).toFixed(1)},${yMap(y, -4, 4).toFixed(1)}`;
    }).join(' ');
    return {
      metrics:
        id === 'wave_propagation'
          ? [
              ['Wave Speed (v=fλ)', `${(freq * wl).toFixed(1)} m/s`],
              ['Period (T=1/f)', `${(1 / freq).toFixed(2)} s`],
            ]
          : [
              ['Amplitude', `${amp}`],
              ['Period', `${wl.toFixed(2)} rad`],
            ],
      svg: (
        <svg viewBox={`0 0 ${W} ${H}`} className="mentor-lab-svg" role="img" aria-label="Wave graph">
          <line x1={pad} y1={H / 2} x2={W - pad} y2={H / 2} stroke="#8fa3b5" strokeWidth="1.5" />
          <polyline points={pts} fill="none" stroke="#087aaf" strokeWidth="3" />
          <text x={W - pad} y={pad} textAnchor="end" fontSize="11" fill="#087aaf" fontWeight="700">A={amp}, λ={wl.toFixed(1)}</text>
        </svg>
      ),
    };
  }

  if (id === 'supply_demand') {
    const dInt = 100 + vals.demand_shift;
    const sInt = 10 + vals.supply_shift;
    const qEq = Math.max(0, (dInt - sInt) / 1.8);
    const pEq = Math.max(0, dInt - qEq);
    return {
      metrics: [
        ['Equilibrium Q*', `${qEq.toFixed(1)}`],
        ['Equilibrium P*', `${pEq.toFixed(1)}`],
      ],
      svg: (
        <svg viewBox={`0 0 ${W} ${H}`} className="mentor-lab-svg" role="img" aria-label="Supply and demand curves">
          <line x1={pad} y1={H - pad} x2={W - pad} y2={H - pad} stroke="#22384c" strokeWidth="2" />
          <line x1={pad} y1={pad} x2={pad} y2={H - pad} stroke="#22384c" strokeWidth="2" />
          <line x1={xMap(0, 0, 120)} y1={yMap(dInt, 0, 140)} x2={xMap(110, 0, 120)} y2={yMap(Math.max(0, dInt - 110), 0, 140)} stroke="#087aaf" strokeWidth="3" />
          <line x1={xMap(0, 0, 120)} y1={yMap(Math.max(0, sInt), 0, 140)} x2={xMap(110, 0, 120)} y2={yMap(sInt + 88, 0, 140)} stroke="#ba4547" strokeWidth="3" />
          <circle cx={xMap(qEq, 0, 120)} cy={yMap(pEq, 0, 140)} r="5" fill="#2f7852" />
          <text x={xMap(qEq, 0, 120) + 8} y={yMap(pEq, 0, 140) - 6} fontSize="11" fill="#2f7852" fontWeight="700">E({qEq.toFixed(0)}, {pEq.toFixed(0)})</text>
        </svg>
      ),
    };
  }

  if (id === 'break_even') {
    const margin = Math.max(1, vals.price - vals.variable);
    const qBE = vals.fixed / margin;
    const revBE = qBE * vals.price;
    const maxQ = Math.max(50, qBE * 1.8);
    const maxY = maxQ * vals.price;
    return {
      metrics: [
        ['Break-Even Units', `${Math.ceil(qBE)}`],
        ['Break-Even Sales', `${revBE.toLocaleString(undefined, { maximumFractionDigits: 0 })}`],
      ],
      svg: (
        <svg viewBox={`0 0 ${W} ${H}`} className="mentor-lab-svg" role="img" aria-label="Break-even chart">
          <line x1={pad} y1={H - pad} x2={W - pad} y2={H - pad} stroke="#22384c" strokeWidth="2" />
          <line x1={pad} y1={pad} x2={pad} y2={H - pad} stroke="#22384c" strokeWidth="2" />
          <line x1={xMap(0, 0, maxQ)} y1={yMap(0, 0, maxY)} x2={xMap(maxQ, 0, maxQ)} y2={yMap(maxY, 0, maxY)} stroke="#087aaf" strokeWidth="3" />
          <line x1={xMap(0, 0, maxQ)} y1={yMap(vals.fixed, 0, maxY)} x2={xMap(maxQ, 0, maxQ)} y2={yMap(vals.fixed + vals.variable * maxQ, 0, maxY)} stroke="#ba4547" strokeWidth="3" />
          <circle cx={xMap(qBE, 0, maxQ)} cy={yMap(revBE, 0, maxY)} r="5" fill="#2f7852" />
        </svg>
      ),
    };
  }

  if (id === 'gear_system') {
    const ratio = vals.z2 / vals.z1;
    const outRpm = vals.rpm / ratio;
    const r1 = 22 + vals.z1 * 0.6;
    const r2 = 22 + vals.z2 * 0.6;
    return {
      metrics: [
        ['Gear Ratio (Z₂/Z₁)', `${ratio.toFixed(2)} : 1`],
        ['Output Speed', `${outRpm.toFixed(0)} RPM`],
        ['Torque Multiplier', `${ratio.toFixed(2)}×`],
      ],
      svg: (
        <svg viewBox={`0 0 ${W} ${H}`} className="mentor-lab-svg" role="img" aria-label="Gear pair">
          <circle cx={150 - r1} cy="90" r={r1} fill="#d9f1fc" stroke="#087aaf" strokeWidth="3" strokeDasharray="8 5" />
          <circle cx={150 - r1} cy="90" r="6" fill="#22384c" />
          <circle cx={150 + r2} cy="90" r={r2} fill="#fde4df" stroke="#ba4547" strokeWidth="3" strokeDasharray="8 5" />
          <circle cx={150 + r2} cy="90" r="7" fill="#22384c" />
          <text x={150 - r1} y="166" textAnchor="middle" fontSize="11" fill="#087aaf" fontWeight="700">{vals.z1}T · {vals.rpm} RPM</text>
          <text x={150 + r2} y="166" textAnchor="middle" fontSize="11" fill="#ba4547" fontWeight="700">{vals.z2}T · {outRpm.toFixed(0)} RPM</text>
        </svg>
      ),
    };
  }

  if (id === 'hydraulic') {
    const pressure = (vals.f1 / vals.a1) * 10; // kPa (N/cm² = 10 kPa)
    const f2 = vals.f1 * (vals.a2 / vals.a1);
    const ma = vals.a2 / vals.a1;
    return {
      metrics: [
        ['Pressure (P)', `${pressure.toFixed(0)} kPa`],
        ['Output Force (F₂)', `${f2.toFixed(0)} N`],
        ['Force Gain', `${ma.toFixed(1)}×`],
      ],
      svg: (
        <svg viewBox={`0 0 ${W} ${H}`} className="mentor-lab-svg" role="img" aria-label="Hydraulic lift">
          <path d="M55 60 H105 V118 H185 V60 H285 V150 H55 Z" fill="#79c7ed" stroke="#22384c" strokeWidth="2.5" />
          <rect x="57" y="54" width="46" height="14" fill="#6f8291" stroke="#22384c" />
          <rect x="187" y="54" width="96" height="14" fill="#6f8291" stroke="#22384c" />
          <text x="80" y="42" textAnchor="middle" fontSize="12" fill="#ba4547" fontWeight="700">↓ F₁ = {vals.f1} N</text>
          <text x="235" y="42" textAnchor="middle" fontSize="12" fill="#087aaf" fontWeight="700">↑ F₂ = {f2.toFixed(0)} N</text>
          <text x="170" y="138" textAnchor="middle" fontSize="12" fill="#053852" fontWeight="700">P = {pressure.toFixed(0)} kPa everywhere</text>
        </svg>
      ),
    };
  }

  // compound_interest
  const yrs = Math.round(vals.years);
  const comp = Array.from({ length: yrs + 1 }, (_, t) => vals.principal * (1 + vals.rate / 100) ** t);
  const simp = Array.from({ length: yrs + 1 }, (_, t) => vals.principal * (1 + (vals.rate / 100) * t));
  const maxY = Math.max(vals.principal * 1.2, comp.at(-1));
  const compPts = comp.map((v, t) => `${xMap(t, 0, yrs).toFixed(1)},${yMap(v, 0, maxY).toFixed(1)}`).join(' ');
  const simpPts = simp.map((v, t) => `${xMap(t, 0, yrs).toFixed(1)},${yMap(v, 0, maxY).toFixed(1)}`).join(' ');
  return {
    metrics: [
      ['Compound Final', `${comp.at(-1).toLocaleString(undefined, { maximumFractionDigits: 0 })}`],
      ['Simple Final', `${simp.at(-1).toLocaleString(undefined, { maximumFractionDigits: 0 })}`],
      ['Extra Gain', `${(comp.at(-1) - simp.at(-1)).toLocaleString(undefined, { maximumFractionDigits: 0 })}`],
    ],
    svg: (
      <svg viewBox={`0 0 ${W} ${H}`} className="mentor-lab-svg" role="img" aria-label="Compound vs simple interest">
        <line x1={pad} y1={H - pad} x2={W - pad} y2={H - pad} stroke="#22384c" strokeWidth="2" />
        <line x1={pad} y1={pad} x2={pad} y2={H - pad} stroke="#22384c" strokeWidth="2" />
        <polyline points={simpPts} fill="none" stroke="#8fa3b5" strokeDasharray="6 4" strokeWidth="2.5" />
        <polyline points={compPts} fill="none" stroke="#087aaf" strokeWidth="3" />
      </svg>
    ),
  };
}

export default function InteractiveLab({ spec, close }) {
  const [vals, setVals] = useState(() => defaultsFor(spec));
  const output = useMemo(() => renderSvgChart(spec.id, vals), [spec.id, vals]);
  return (
    <section className="mentor-model mentor-lab" aria-label={spec.title}>
      <div className="mentor-lab-head">
        <strong>{spec.title}</strong>
        <div>
          <button title="Reset parameters" aria-label="Reset parameters" onClick={() => setVals(defaultsFor(spec))}>
            <RotateCcw size={15} />
          </button>
          <button aria-label="Close interactive model" onClick={close}>
            <X size={16} />
          </button>
        </div>
      </div>
      {output.svg}
      <div className="mentor-lab-metrics">
        {output.metrics.map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="mentor-lab-controls">
        {spec.params.map((p) => (
          <label key={p.key}>
            <span>
              {p.label}: <b>{vals[p.key]}{p.unit ? ` ${p.unit}` : ''}</b>
            </span>
            <input
              type="range"
              min={p.min}
              max={p.max}
              step={p.step}
              value={vals[p.key]}
              onChange={(e) => setVals((old) => ({ ...old, [p.key]: Number(e.target.value) }))}
            />
          </label>
        ))}
      </div>
      {spec.disclaimer && <small className="mentor-lab-note">{spec.disclaimer}</small>}
    </section>
  );
}
