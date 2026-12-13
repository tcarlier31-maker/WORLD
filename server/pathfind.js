import { isWalkable } from './map.js';

// A* sur la grille, 4 directions.
export function findPath(solid, from, to) {
  if (!isWalkable(solid, to.x, to.y)) return null;
  const W = solid[0].length;
  const key = (x, y) => y * W + x;
  const h = (x, y) => Math.abs(x - to.x) + Math.abs(y - to.y);
  const open = [{ x: from.x, y: from.y, g: 0, f: h(from.x, from.y) }];
  const came = new Map();
  const best = new Map([[key(from.x, from.y), 0]]);
  const start = key(from.x, from.y);

  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
    const cur = open.splice(bi, 1)[0];
    if (cur.x === to.x && cur.y === to.y) {
      const path = [];
      let k = key(cur.x, cur.y);
      while (k !== start) {
        path.push({ x: k % W, y: Math.floor(k / W) });
        k = came.get(k);
      }
      return path.reverse();
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!isWalkable(solid, nx, ny)) continue;
      const g = cur.g + 1;
      const nk = key(nx, ny);
      if (g < (best.get(nk) ?? Infinity)) {
        best.set(nk, g);
        came.set(nk, key(cur.x, cur.y));
        open.push({ x: nx, y: ny, g, f: g + h(nx, ny) });
      }
    }
  }
  return null;
}

// Trouve la case libre la plus proche (en largeur) d'un point, en évitant `taken`.
export function nearestFree(solid, x, y, taken = new Set()) {
  const W = solid[0].length;
  const seen = new Set([y * W + x]);
  const q = [[x, y]];
  while (q.length) {
    const [cx, cy] = q.shift();
    if (isWalkable(solid, cx, cy) && !taken.has(`${cx},${cy}`)) return { x: cx, y: cy };
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= solid.length) continue;
      const k = ny * W + nx;
      if (!seen.has(k)) { seen.add(k); q.push([nx, ny]); }
    }
    if (seen.size > 400) break;
  }
  return { x, y };
}
