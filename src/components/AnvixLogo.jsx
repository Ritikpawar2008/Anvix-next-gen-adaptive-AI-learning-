import './anvix-logo.css';

// Shared ANVIX vector brand geometry (120×120 symbol viewBox)
const UPPER_ARCH =
  'M 15.2 91.5 L 53.6 22.8 C 56.4 17.8 63.4 17.8 66.2 22.8 L 88.0 59.5 C 75.4 50.0 59.2 48.6 46.8 58.0 C 38.4 64.4 27.0 78.2 15.2 91.5 Z';

const LOWER_TWIN =
  'M 51.0 60.2 C 62.6 51.6 78.5 53.2 89.4 65.2 L 111.6 101.5 L 89.4 101.5 C 84.6 101.5 81.2 98.4 78.8 93.8 L 65.2 68.4 C 61.5 61.6 56.4 59.4 51.0 60.2 Z';

const LEFT_SLIVER =
  'M 8.4 101.5 C 10.6 97.0 13.6 93.0 17.8 88.4 L 44.6 60.6 C 45.6 59.6 46.4 60.3 45.4 61.6 L 24.4 92.2 C 21.6 96.4 18.6 99.6 15.6 101.5 Z';

const SPARK =
  'M 53.0 69.2 C 54.1 76.2 55.9 78.0 62.8 79.2 C 55.9 80.4 54.1 82.2 53.0 89.2 C 51.9 82.2 50.1 80.4 43.2 79.2 C 50.1 78.0 51.9 76.2 53.0 69.2 Z';

// Geometric ΛNVIX wordmark paths (matching the crossbar-less futuristic Λ)
const WORDMARK_PATHS = [
  'M 134 80 L 158 29 C 159.8 25.5 165.2 25.5 167 29 L 191 80 L 180.2 80 L 162.5 40.8 L 144.8 80 Z',
  'M 204 80 L 204 28 L 214.2 28 L 245.5 66.2 L 245.5 28 L 255.2 28 L 255.2 80 L 245.5 80 L 213.7 41.5 L 213.7 80 Z',
  'M 268 28 L 278.8 28 L 297.5 68.8 L 316.2 28 L 327 28 L 302.5 80 L 292.5 80 Z',
  'M 339 28 L 349 28 L 349 80 L 339 80 Z',
  'M 362 28 L 374.5 28 L 390.5 48.5 L 406.5 28 L 418.8 28 L 396.8 54 L 419.5 80 L 407 80 L 390.5 59.5 L 374 80 L 361.5 80 L 384.2 54 Z',
];

function SymbolPaths({ sliverOpacity }) {
  return (
    <>
      <path d={UPPER_ARCH} className="anvix-logo-primary" />
      <path d={LOWER_TWIN} className="anvix-logo-primary" />
      <path d={LEFT_SLIVER} className="anvix-logo-sliver" fillOpacity={sliverOpacity} />
      <path d={SPARK} className="anvix-logo-spark" />
    </>
  );
}

/**
 * Reusable vector brand logo for ANVIX.
 * @param {object} props
 * @param {'dark' | 'light' | 'mono' | 'auto'} [props.variant='dark']
 *   - `dark`: dark ink for light backgrounds
 *   - `light`: light ink for dark backgrounds
 *   - `mono`: single-color `currentColor` mark
 *   - `auto`: adapts between light/dark workspace themes via CSS
 * @param {'horizontal' | 'symbol'} [props.layout='horizontal']
 * @param {boolean} [props.showTagline=false]
 * @param {boolean} [props.decorative=false]
 * @param {string} [props.label='ANVIX — Adaptive AI Learning Twin']
 * @param {string} [props.className='']
 */
export default function AnvixLogo({
  variant = 'dark',
  layout = 'horizontal',
  showTagline = false,
  decorative = false,
  label = 'ANVIX — Adaptive AI Learning Twin',
  className = '',
  style,
}) {
  const isSymbol = layout === 'symbol';
  const vbWidth = isSymbol ? 120 : 434;
  const vbHeight = isSymbol ? 120 : showTagline ? 114 : 108;
  const sliverOpacity = variant === 'mono' ? 0.52 : undefined;
  const cls = `anvix-logo anvix-logo--${variant} anvix-logo--${layout} ${className}`.trim();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${vbWidth} ${vbHeight}`}
      preserveAspectRatio="xMidYMid meet"
      fill="none"
      className={cls}
      style={style}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? 'true' : undefined}
    >
      {!decorative && <title>{label}</title>}
      {isSymbol ? (
        <SymbolPaths sliverOpacity={sliverOpacity} />
      ) : (
        <>
          <g transform="translate(0, -4) scale(0.98)">
            <SymbolPaths sliverOpacity={sliverOpacity} />
          </g>
          {WORDMARK_PATHS.map((d, i) => (
            <path key={i} d={d} className="anvix-logo-primary" />
          ))}
          {showTagline && (
            <text
              x="134"
              y="103"
              className="anvix-logo-tagline"
              fontFamily="Inter, -apple-system, BlinkMacSystemFont, sans-serif"
              fontSize="11"
              fontWeight="500"
              textLength="285"
              lengthAdjust="spacing"
            >
              YOUR ADAPTIVE LEARNING TWIN
            </text>
          )}
        </>
      )}
    </svg>
  );
}

export function AnvixSymbol(props) {
  return <AnvixLogo {...props} layout="symbol" />;
}
