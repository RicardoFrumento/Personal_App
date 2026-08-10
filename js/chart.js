// Dependency-free SVG chart component. One function, two chart types, two
// density modes. No zoom, no pan, no hover tooltips (this is a touch app) —
// tapping a point/bar shows its value in a small label instead.
//
// series: [{ label, points: [{x: Date, y: Number}], color }]
// Points within a series need not be sorted or evenly spaced — x position is
// always derived from real elapsed time, so gaps in the data just render as
// longer stretches of line rather than breaking anything.

const SVG_NS = 'http://www.w3.org/2000/svg';
const DAY_MS = 86400000;
const DEFAULT_COLORS = ['var(--accent)', 'var(--danger)', 'var(--warn)'];

// Paul Heckbert's "nice numbers for graph labels" — picks round axis bounds
// and a round step size instead of raw min/max, so ticks read as 0/25/50/75
// instead of 3/28.4/53.8/79.2.
function niceNum(range, round) {
  if (range === 0) return 1;
  const exponent = Math.floor(Math.log10(range));
  const fraction = range / 10 ** exponent;
  let niceFraction;
  if (round) {
    if (fraction < 1.5) niceFraction = 1;
    else if (fraction < 3) niceFraction = 2;
    else if (fraction < 7) niceFraction = 5;
    else niceFraction = 10;
  } else if (fraction <= 1) niceFraction = 1;
  else if (fraction <= 2) niceFraction = 2;
  else if (fraction <= 5) niceFraction = 5;
  else niceFraction = 10;
  return niceFraction * 10 ** exponent;
}

function niceAxis(min, max, maxTicks = 5) {
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const step = niceNum(niceNum(max - min, false) / (maxTicks - 1), true);
  const niceMin = Math.floor(min / step) * step;
  const niceMax = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = niceMin; v <= niceMax + step * 0.5; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { min: niceMin, max: niceMax, ticks };
}

function formatXTick(date, spanMs) {
  if (spanMs <= 3 * DAY_MS) return date.toLocaleDateString(undefined, { weekday: 'short' });
  if (spanMs <= 90 * DAY_MS) return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  if (spanMs <= 400 * DAY_MS) return date.toLocaleDateString(undefined, { month: 'short' });
  return date.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
}

function formatValue(y) {
  if (Number.isInteger(y)) return String(y);
  return String(Math.round(y * 100) / 100);
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

export function renderChart(container, {
  type = 'line',
  series = [],
  yLabel = '',
  targetLine = null,
  mode = 'full',
} = {}) {
  container.innerHTML = '';
  const isSparkline = mode === 'sparkline';

  const normalizedSeries = series
    .map((s, i) => ({
      label: s.label ?? '',
      color: s.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length],
      points: (s.points || [])
        .filter((p) => p.x != null && p.y != null && Number.isFinite(+p.y))
        .map((p) => ({ x: p.x instanceof Date ? p.x : new Date(p.x), y: +p.y }))
        .sort((a, b) => a.x - b.x),
    }))
    .filter((s) => s.points.length > 0);

  const allPoints = normalizedSeries.flatMap((s) => s.points);
  if (allPoints.length === 0) {
    if (!isSparkline) {
      const empty = document.createElement('p');
      empty.className = 'chart-empty';
      empty.textContent = 'No data yet.';
      container.append(empty);
    }
    return;
  }

  const width = isSparkline ? 120 : 320;
  const height = isSparkline ? 32 : 170;
  const margin = isSparkline
    ? { top: 3, right: 3, bottom: 3, left: 3 }
    : { top: 10, right: 12, bottom: 22, left: 34 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const xValues = allPoints.map((p) => +p.x);
  const xMin = Math.min(...xValues);
  const xMax = Math.max(...xValues);
  const xSpan = xMax - xMin;

  const yValuesRaw = allPoints.map((p) => p.y).concat(targetLine != null ? [targetLine] : []);
  const yMinRaw = Math.min(...yValuesRaw, type === 'bar' ? 0 : Math.min(...yValuesRaw));
  const yMaxRaw = Math.max(...yValuesRaw);

  let yMin, yMax, yTicks;
  if (isSparkline) {
    const pad = (yMaxRaw - yMinRaw) * 0.15 || Math.abs(yMaxRaw) * 0.1 || 1;
    yMin = yMinRaw - pad;
    yMax = yMaxRaw + pad;
    yTicks = [];
  } else {
    const axis = niceAxis(yMinRaw, yMaxRaw);
    yMin = axis.min;
    yMax = axis.max;
    yTicks = axis.ticks;
  }

  const ySpan = yMax - yMin || 1;
  const xPos = (x) => (xSpan === 0 ? margin.left + plotW / 2 : margin.left + ((+x - xMin) / xSpan) * plotW);
  const yPos = (y) => margin.top + plotH - ((y - yMin) / ySpan) * plotH;

  const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, width: '100%', height: isSparkline ? '100%' : String(height) });
  svg.classList.add('chart-svg', isSparkline ? 'chart-sparkline' : 'chart-full');
  if (isSparkline) svg.setAttribute('preserveAspectRatio', 'none');

  if (!isSparkline) {
    for (const tick of yTicks) {
      const y = yPos(tick);
      svg.append(svgEl('line', { x1: margin.left, y1: y, x2: width - margin.right, y2: y, class: 'chart-gridline' }));
      const label = svgEl('text', { x: margin.left - 6, y, class: 'chart-axis-label', 'text-anchor': 'end', 'dominant-baseline': 'middle' });
      label.textContent = formatValue(tick);
      svg.append(label);
    }

    const xTickCount = xSpan === 0 ? 1 : Math.min(5, Math.max(2, new Set(xValues).size));
    for (let i = 0; i < xTickCount; i++) {
      const xVal = xSpan === 0 ? xMin : xMin + (xSpan * i) / (xTickCount - 1);
      const x = xPos(xVal);
      const label = svgEl('text', { x, y: height - 6, class: 'chart-axis-label', 'text-anchor': 'middle' });
      label.textContent = formatXTick(new Date(xVal), xSpan);
      svg.append(label);
    }

    if (yLabel) {
      const label = svgEl('text', { x: width - margin.right, y: 9, class: 'chart-axis-title', 'text-anchor': 'end' });
      label.textContent = yLabel;
      svg.append(label);
    }
  }

  if (targetLine != null) {
    const y = yPos(targetLine);
    svg.append(svgEl('line', { x1: margin.left, y1: y, x2: width - margin.right, y2: y, class: 'chart-target-line' }));
  }

  const callout = svgEl('g', { class: 'chart-callout' });
  callout.style.display = 'none';
  const calloutBg = svgEl('rect', { class: 'chart-callout-bg', rx: 4 });
  const calloutText = svgEl('text', { class: 'chart-callout-text', 'text-anchor': 'middle' });
  callout.append(calloutBg, calloutText);

  function showCallout(px, py, text) {
    calloutText.textContent = text;
    callout.style.display = '';
    // Measure after attaching so getBBox has real glyph metrics.
    requestAnimationFrame(() => {
      const bbox = calloutText.getBBox();
      const padX = 5;
      const padY = 3;
      const bx = Math.min(Math.max(px - bbox.width / 2 - padX, 0), width - bbox.width - padX * 2);
      const by = py - bbox.height - padY * 2 - 4;
      calloutBg.setAttribute('x', bx);
      calloutBg.setAttribute('y', Math.max(by, 0));
      calloutBg.setAttribute('width', bbox.width + padX * 2);
      calloutBg.setAttribute('height', bbox.height + padY * 2);
      calloutText.setAttribute('x', bx + bbox.width / 2 + padX);
      calloutText.setAttribute('y', Math.max(by, 0) + bbox.height + padY - 1);
    });
  }

  if (type === 'bar') {
    const groupXValues = [...new Set(xValues)].sort((a, b) => a - b);
    const slot = groupXValues.length > 1 ? plotW / groupXValues.length : plotW * 0.6;
    const barGap = isSparkline ? 1 : 3;
    const barW = Math.max(1, (slot - barGap) / normalizedSeries.length);
    const zeroY = yPos(Math.max(yMin, 0));

    normalizedSeries.forEach((s, si) => {
      for (const p of s.points) {
        const groupIdx = groupXValues.indexOf(+p.x);
        const groupCenter = groupXValues.length > 1 ? margin.left + slot * (groupIdx + 0.5) : width / 2;
        const bx = groupCenter - (slot - barGap) / 2 + si * barW;
        const by = yPos(Math.max(p.y, 0));
        const barHeight = Math.abs(yPos(p.y) - zeroY);
        const rect = svgEl('rect', {
          x: bx,
          y: p.y >= 0 ? by : zeroY,
          width: Math.max(1, barW - 1),
          height: Math.max(0.5, barHeight),
          class: 'chart-bar',
        });
        rect.style.fill = s.color;
        if (!isSparkline) {
          rect.style.cursor = 'pointer';
          rect.addEventListener('click', () => showCallout(bx + barW / 2, p.y >= 0 ? by : zeroY, formatValue(p.y)));
        }
        svg.append(rect);
      }
    });
  } else {
    for (const s of normalizedSeries) {
      if (s.points.length > 1) {
        const d = s.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xPos(p.x).toFixed(1)},${yPos(p.y).toFixed(1)}`).join(' ');
        const path = svgEl('path', { d, class: 'chart-line' });
        path.style.stroke = s.color;
        svg.append(path);
      }
      for (const p of s.points) {
        const cx = xPos(p.x);
        const cy = yPos(p.y);
        const dot = svgEl('circle', { cx, cy, r: isSparkline ? 1.5 : 2.5, class: 'chart-dot' });
        dot.style.fill = s.color;
        if (!isSparkline) {
          dot.style.cursor = 'pointer';
          dot.addEventListener('click', () => showCallout(cx, cy, formatValue(p.y)));
        }
        svg.append(dot);
      }
    }
  }

  svg.append(callout);
  container.append(svg);

  if (!isSparkline && normalizedSeries.length > 1) {
    const legend = document.createElement('div');
    legend.className = 'chart-legend';
    for (const s of normalizedSeries) {
      const swatch = document.createElement('span');
      swatch.className = 'chart-legend-swatch';
      swatch.style.background = s.color;
      const item = document.createElement('span');
      item.className = 'chart-legend-item';
      item.append(swatch, document.createTextNode(s.label));
      legend.append(item);
    }
    container.append(legend);
  }
}
