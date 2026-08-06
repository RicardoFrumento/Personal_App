// Inline SVG chessboard renderer. Takes a chess.js Chess instance (never a
// raw FEN — piece placement always comes from chess.js's own .board(), we
// don't parse FEN ourselves) and draws squares + Unicode piece glyphs.
//
// Unicode's "white" piece glyphs are hollow outlines and the "black" glyphs
// are solid shapes. On a dark board a naive single fill color makes both
// sides look identical (a solid black glyph filled white looks exactly like
// a white glyph filled white). White pieces get a light fill with a dark
// stroke; black pieces get a dark fill with a light stroke, so both stay
// legible and distinguishable against either square color.

const SVG_NS = 'http://www.w3.org/2000/svg';
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
export const BOARD_SIZE = 400;

const PIECE_GLYPHS = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

function isLightSquare(file, rank) {
  return (FILES.indexOf(file) + rank) % 2 === 0;
}

// chess.js Chess instance -> board (Board), orientation: 'w' | 'b',
// selected: square string or null, legalTargets: array of square strings,
// lastMove: {from, to} or null, onSquareClick: (square) => void or null.
export function renderBoard(chess, {
  size = BOARD_SIZE,
  orientation = 'w',
  selected = null,
  legalTargets = [],
  lastMove = null,
  onSquareClick = null,
} = {}) {
  const rows = chess.board(); // rank8 .. rank1, each [a..h]
  const pieceAt = {};
  for (const row of rows) {
    for (const cell of row) {
      if (cell) pieceAt[cell.square] = cell;
    }
  }

  const cell = size / 8;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  svg.classList.add('board-svg');

  const displayFiles = orientation === 'w' ? FILES : [...FILES].slice().reverse();
  const displayRanks = orientation === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  const legalSet = new Set(legalTargets);

  displayRanks.forEach((rank, rowIdx) => {
    displayFiles.forEach((file, colIdx) => {
      const sq = file + rank;
      const x = colIdx * cell;
      const y = rowIdx * cell;

      const rect = document.createElementNS(SVG_NS, 'rect');
      rect.setAttribute('x', x);
      rect.setAttribute('y', y);
      rect.setAttribute('width', cell);
      rect.setAttribute('height', cell);
      const classes = ['board-square', isLightSquare(file, rank) ? 'board-square-light' : 'board-square-dark'];
      if (lastMove && (sq === lastMove.from || sq === lastMove.to)) classes.push('board-square-last');
      if (sq === selected) classes.push('board-square-selected');
      rect.setAttribute('class', classes.join(' '));
      rect.setAttribute('data-square', sq);
      if (onSquareClick) {
        rect.addEventListener('click', () => onSquareClick(sq));
      }
      svg.append(rect);

      if (legalSet.has(sq)) {
        const dot = document.createElementNS(SVG_NS, 'circle');
        dot.setAttribute('cx', String(x + cell / 2));
        dot.setAttribute('cy', String(y + cell / 2));
        dot.setAttribute('r', String(cell * 0.15));
        dot.setAttribute('class', 'board-legal-dot');
        dot.style.pointerEvents = 'none';
        svg.append(dot);
      }

      const piece = pieceAt[sq];
      if (piece) {
        const text = document.createElementNS(SVG_NS, 'text');
        text.setAttribute('x', String(x + cell / 2));
        text.setAttribute('y', String(y + cell / 2 + cell * 0.05));
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('dominant-baseline', 'central');
        text.setAttribute('font-size', String(cell * 0.72));
        text.setAttribute('class', piece.color === 'w' ? 'board-piece-white' : 'board-piece-black');
        text.setAttribute('data-square', sq);
        text.style.pointerEvents = 'none';
        text.textContent = PIECE_GLYPHS[piece.color][piece.type];
        svg.append(text);
      }
    });
  });

  return svg;
}

// square string ('e4') from displayed column/row given orientation, used if
// a caller needs to hit-test manually. Not needed when using onSquareClick.
export function squareAt(colIdx, rowIdx, orientation = 'w') {
  const displayFiles = orientation === 'w' ? FILES : [...FILES].slice().reverse();
  const displayRanks = orientation === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  return displayFiles[colIdx] + displayRanks[rowIdx];
}

// Pixel center of a square in the SVG's own viewBox units, for move
// animation math. Mirrors the layout renderBoard uses internally.
export function squareXY(square, orientation = 'w', size = BOARD_SIZE) {
  const file = square[0];
  const rank = Number(square[1]);
  const cell = size / 8;
  const displayFiles = orientation === 'w' ? FILES : [...FILES].slice().reverse();
  const displayRanks = orientation === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  const colIdx = displayFiles.indexOf(file);
  const rowIdx = displayRanks.indexOf(rank);
  return { x: colIdx * cell + cell / 2, y: rowIdx * cell + cell / 2 };
}
