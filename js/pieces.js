// Staunton-style chess piece silhouettes, authored as inline SVG path data
// in a shared 45x45 viewBox (the same convention most chess SVG sets use,
// so a piece drawn at that size sits flush in a board cell after a single
// `scale(cell / 45)` transform).
//
// Each piece type has exactly ONE shape, reused for both colors — only
// `fill`/`stroke` differ (via the .board-piece-white / .board-piece-black
// CSS classes on the wrapping <g>). That's the fix for the original bug:
// Unicode's "white" and "black" chess glyphs (e.g. ♙ vs ♟) are different
// characters with independently-drawn (and font-dependent) shapes, so no
// amount of recoloring ever made them match. Same geometry, different
// paint, guarantees they match.
//
// Detail strokes (crenellations, the bishop's slit, the king/queen's
// crown lines) carry `fill="none"` directly on the element. SVG/CSS
// inheritance only fills in a property when the element itself doesn't
// specify one, so that attribute wins over the inherited fill from the
// ancestor .board-piece-* class while still inheriting its stroke color.

export const PIECE_VIEWBOX = 45;

// Shared pedestal every piece stands on.
const BASE = '<path d="M9,39 L36,39 L36,35.5 L33,33.5 L12,33.5 L9,35.5 Z"/>';

const PAWN = `
  <path d="M19,24.5 L26,24.5 L31.5,33.5 L13.5,33.5 Z"/>
  <path d="M17.5,21 L27.5,21 L26,24.5 L19,24.5 Z"/>
  <circle cx="22.5" cy="15" r="6.2"/>
  ${BASE}
`;

const ROOK = `
  <path d="M15,33.5 L30,33.5 L28.5,16.2 L16.5,16.2 Z"/>
  <path d="M14,16 L14,10 L17.4,10 L17.4,13.5 L20.8,13.5 L20.8,10 L24.2,10 L24.2,13.5 L27.6,13.5 L27.6,10 L31,10 L31,16 Z"/>
  ${BASE}
`;

const BISHOP = `
  <path d="M22.5,9 Q29,15 28,21 Q31,24 31,33.5 L14,33.5 Q14,24 17,21 Q16,15 22.5,9 Z"/>
  <path fill="none" d="M18.5,19 L26.5,16.5" />
  <circle cx="22.5" cy="6.5" r="2.2"/>
  ${BASE}
`;

const KNIGHT = `
  <path d="M11,24 Q11,20 13,17 Q14,15 16,13 L17,12 L19,6 L22,11 L26,9
           L24,14 L29,13 L27,18 L32,21 L32,33.5 L13,33.5 L13,26 Z"/>
  <circle cx="16" cy="15" r="1.1"/>
  ${BASE}
`;

// Shared robe body for queen and king (shoulders at y=24).
const ROBE = '<path d="M13,33.5 L32,33.5 L28,24 L17,24 Z"/>';

const QUEEN = `
  ${ROBE}
  <path d="M14,24 L17.5,13 L21,21 L22.5,12 L24,21 L27.5,13 L31,24 Z"/>
  <circle cx="17.5" cy="12" r="1.7"/>
  <circle cx="22.5" cy="11" r="1.9"/>
  <circle cx="27.5" cy="12" r="1.7"/>
  ${BASE}
`;

const KING = `
  ${ROBE}
  <rect x="16" y="20" width="13" height="4"/>
  <rect x="21" y="7" width="3" height="13"/>
  <rect x="17.5" y="10.5" width="10" height="3"/>
  ${BASE}
`;

const PIECE_MARKUP = { p: PAWN, r: ROOK, b: BISHOP, n: KNIGHT, q: QUEEN, k: KING };

// Returns a fresh <g> (SVG namespace) containing the piece's shape, unscaled
// and unpositioned — the caller applies its own transform.
export function buildPieceGraphic(type) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.innerHTML = PIECE_MARKUP[type];
  return g;
}
