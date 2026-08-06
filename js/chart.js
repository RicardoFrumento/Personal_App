// Minimal dependency-free SVG chart helpers. No chart library — the brief
// allows exactly one dependency (idb-keyval) and these are small enough not
// to need one.

const SVG_NS = 'http://www.w3.org/2000/svg';

// Line chart for a single numeric series over time, e.g. top-set weight per
// session. `points` is `[{ts, value}]` sorted ascending by ts.
export function lineChart(points, { width = 320, height = 100, padding = 10 } = {}) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', String(height));
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.classList.add('chart-svg');

  if (points.length === 0) return svg;

  const values = points.map((p) => p.value);
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  const range = maxV - minV || 1;
  const n = points.length;
  const xStep = n > 1 ? (width - padding * 2) / (n - 1) : 0;

  const coords = points.map((p, i) => {
    const x = padding + i * xStep;
    const y = height - padding - ((p.value - minV) / range) * (height - padding * 2);
    return [x, y];
  });

  if (n === 1) {
    const [x, y] = coords[0];
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', x.toFixed(1));
    dot.setAttribute('cy', y.toFixed(1));
    dot.setAttribute('r', '3');
    dot.setAttribute('class', 'chart-dot');
    svg.append(dot);
    return svg;
  }

  const d = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', d);
  path.setAttribute('class', 'chart-line');
  svg.append(path);

  for (const [x, y] of coords) {
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', x.toFixed(1));
    dot.setAttribute('cy', y.toFixed(1));
    dot.setAttribute('r', '2.5');
    dot.setAttribute('class', 'chart-dot');
    svg.append(dot);
  }

  return svg;
}
