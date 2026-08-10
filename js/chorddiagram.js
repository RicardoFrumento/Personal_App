// Inline SVG guitar chord diagram. No images. Every chord in data/chords.json
// tops out at fret 5, so the diagram always starts at the nut (fret 1) —
// there's no need for a "starting fret" position marker.

const SVG_NS = 'http://www.w3.org/2000/svg';
const NUM_STRINGS = 6; // low E .. high e, index 0 .. 5

export function renderChordDiagram(chord, { size = 120 } = {}) {
  const { frets, fingers, barre } = chord;
  const frettedValues = frets.filter((f) => f > 0);
  const highestFret = frettedValues.length ? Math.max(...frettedValues) : 4;
  const numFrets = Math.min(5, Math.max(4, highestFret));

  const width = size;
  const height = size * 1.25;
  const marginTop = height * 0.16; // room for the X/O row above the nut
  const marginSide = width * 0.1;
  const gridWidth = width - marginSide * 2;
  const gridHeight = height - marginTop - height * 0.04;
  const stringGap = gridWidth / (NUM_STRINGS - 1);
  const fretGap = gridHeight / numFrets;

  const stringX = (i) => marginSide + i * stringGap;
  const fretY = (n) => marginTop + n * fretGap; // n=0 is the nut

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  svg.classList.add('chord-diagram');

  for (let i = 0; i < NUM_STRINGS; i++) {
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', stringX(i));
    line.setAttribute('y1', fretY(0));
    line.setAttribute('x2', stringX(i));
    line.setAttribute('y2', fretY(numFrets));
    line.setAttribute('class', 'chord-string');
    svg.append(line);
  }

  for (let f = 0; f <= numFrets; f++) {
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', stringX(0));
    line.setAttribute('y1', fretY(f));
    line.setAttribute('x2', stringX(NUM_STRINGS - 1));
    line.setAttribute('y2', fretY(f));
    line.setAttribute('class', f === 0 ? 'chord-nut' : 'chord-fret');
    svg.append(line);
  }

  // Barre bar, drawn before the dots so the finger-numbered dots sit on top.
  if (barre) {
    const y = fretY(barre.fret - 1) + fretGap / 2;
    const x1 = stringX(barre.from);
    const x2 = stringX(barre.to);
    const barHeight = fretGap * 0.5;
    const rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', x1 - barHeight / 2);
    rect.setAttribute('y', y - barHeight / 2);
    rect.setAttribute('width', x2 - x1 + barHeight);
    rect.setAttribute('height', barHeight);
    rect.setAttribute('rx', barHeight / 2);
    rect.setAttribute('class', 'chord-barre');
    svg.append(rect);
  }

  const dotRadius = Math.min(stringGap, fretGap) * 0.32;
  for (let i = 0; i < NUM_STRINGS; i++) {
    const fret = frets[i];

    if (fret <= 0) {
      const text = document.createElementNS(SVG_NS, 'text');
      text.setAttribute('x', stringX(i));
      text.setAttribute('y', marginTop * 0.5);
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('dominant-baseline', 'middle');
      text.setAttribute('class', 'chord-marker-text');
      text.textContent = fret === -1 ? '✕' : '○';
      svg.append(text);
      continue;
    }

    const y = fretY(fret - 1) + fretGap / 2;
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', stringX(i));
    dot.setAttribute('cy', y);
    dot.setAttribute('r', dotRadius);
    dot.setAttribute('class', 'chord-dot');
    svg.append(dot);

    const fingerNum = fingers[i];
    if (fingerNum > 0) {
      const label = document.createElementNS(SVG_NS, 'text');
      label.setAttribute('x', stringX(i));
      label.setAttribute('y', y);
      label.setAttribute('text-anchor', 'middle');
      label.setAttribute('dominant-baseline', 'central');
      label.setAttribute('class', 'chord-dot-text');
      label.textContent = String(fingerNum);
      svg.append(label);
    }
  }

  return svg;
}
