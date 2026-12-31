import type { Loader } from '../types';

const SVG = 'http://www.w3.org/2000/svg';
const SIZE = 6;

type Paint = (x: number, y: number, random: () => number) => string;
interface Block { top: Paint; side: Paint }

const pick = (colors: string[], random: () => number): string => colors[Math.floor(random() * colors.length)];

/** One block per loader, so an instance can be recognised without reading its version line. */
const blocks: Record<Loader, Block> = {
  // Grass block
  vanilla: {
    top: (_x, _y, r) => pick(['#7cc24f', '#6fb545', '#88cc5b', '#64a83d'], r),
    side: (_x, y, r) => y === 0 || (y === 1 && r() > .5) ? pick(['#6fb545', '#64a83d'], r) : pick(['#8a6242', '#7a5538', '#96704f', '#6d4a30'], r),
  },
  // Woven cloth
  fabric: {
    top: (x, y) => (x + y) % 2 ? '#efe3c6' : '#d9c8a0',
    side: (x, y) => (x + y) % 2 ? '#e4d5b1' : '#cbb88d',
  },
  // Iron with embers showing through
  forge: {
    top: (x, y, r) => x > 0 && x < SIZE - 1 && y > 0 && y < SIZE - 1 ? pick(['#ff9a3d', '#f27a24', '#ffc05a'], r) : '#5d6673',
    side: (_x, y, r) => y > 3 && r() > .55 ? '#e2702a' : pick(['#5d6673', '#525a66', '#69727f'], r),
  },
  // Copper plates
  neoforge: {
    top: (x, y, r) => x % 3 === 2 || y % 3 === 2 ? '#b35c2c' : pick(['#e88a4a', '#ee9858'], r),
    side: (x, y, r) => x % 3 === 2 || y % 3 === 2 ? '#a85426' : pick(['#dd7f40', '#e48a4c'], r),
  },
  // Patchwork
  quilt: {
    top: (x, y) => ['#b57be0', '#5fc2c9', '#e58ac0', '#8d6be6'][Math.floor(x / 2) % 2 + (Math.floor(y / 2) % 2) * 2],
    side: (x, y) => ['#8d6be6', '#e58ac0', '#5fc2c9', '#b57be0'][Math.floor(x / 2) % 2 + (Math.floor(y / 2) % 2) * 2],
  },
};

/** Small deterministic generator: the same instance or player always gets the same texture. */
function seeded(seed: string): () => number {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.codePointAt(0)!, 16777619);
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822519) + 0x6d2b79f5 | 0;
    return ((state ^ (state >>> 13)) >>> 0) / 4294967296;
  };
}

function node(name: string, attributes: Record<string, string | number>): SVGElement {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

export function blockIcon(loader: Loader, seed: string): SVGElement {
  const random = seeded(seed);
  const block = blocks[loader] ?? blocks.vanilla;
  const svg = node('svg', { viewBox: '0 0 64 70', class: 'block-icon', 'aria-hidden': 'true' });
  const u = 32 / SIZE; const v = 16 / SIZE; const h = 38 / SIZE;
  const faces: [string, Paint, number][] = [
    [`matrix(${u} ${v} ${-u} ${v} 32 0)`, block.top, 0],
    [`matrix(${u} ${v} 0 ${h} 0 16)`, block.side, .16],
    [`matrix(${u} ${-v} 0 ${h} 32 32)`, block.side, .38],
  ];
  for (const [transform, paint, shade] of faces) {
    const face = node('g', { transform });
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      // Pixels overlap slightly to hide antialiasing seams between them.
      face.append(node('rect', { x, y, width: x < SIZE - 1 ? 1.06 : 1, height: y < SIZE - 1 ? 1.06 : 1, fill: paint(x, y, random) }));
    }
    if (shade) face.append(node('rect', { width: SIZE, height: SIZE, fill: '#0b0f16', opacity: shade }));
    svg.append(face);
  }
  return svg;
}

/** Placeholder face for a profile; it is not the player's actual skin. */
export function playerHead(username = ''): SVGElement {
  const random = seeded(username);
  const hair = username ? pick(['#4a2f1d', '#2b2320', '#a8672f', '#d3ab5b', '#6e3a24'], random) : '#5b6673';
  const skin = username ? pick(['#e0ac86', '#c98f67', '#f0c7a4', '#9a6645'], random) : '#8d98a6';
  const iris = username ? pick(['#3f6fc4', '#3d8a4a', '#6b4a2f', '#5a4a9c'], random) : '#3a444f';
  const svg = node('svg', { viewBox: '0 0 8 8', class: 'player-head', 'shape-rendering': 'crispEdges', 'aria-hidden': 'true' });
  const cells: [number, number, number, number, string][] = [
    [0, 0, 8, 8, skin], [0, 0, 8, 2, hair], [0, 2, 1, 2, hair], [7, 2, 1, 2, hair],
    [1, 4, 1, 1, '#fff'], [2, 4, 1, 1, iris], [5, 4, 1, 1, iris], [6, 4, 1, 1, '#fff'],
    [3, 5, 2, 1, 'rgb(0 0 0 / .18)'], [2, 6, 4, 1, 'rgb(60 20 10 / .45)'],
  ];
  for (const [x, y, width, height, fill] of cells) svg.append(node('rect', { x, y, width, height, fill }));
  return svg;
}
