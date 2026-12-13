// Plan du bureau : un bâtiment vu de dessus, des pièces autour d'un hall central.
// La grille sert au déplacement des agents ; le client dessine le décor en pixel art.

export const MAP_W = 44;
export const MAP_H = 45;

export const T = {
  VOID: 0,
  WALL: 1,
  WOOD: 2, // parquet clair
  DARKWOOD: 3, // parquet sombre (direction)
  TILE: 4, // carrelage gris (open space dev)
  MARBLE: 5, // hall
  ZEN: 6, // tatami (salle de réflexion)
  DOOR: 7,
  MAT: 8, // paillasson d'entrée
};

// Pièces : rectangle intérieur, type de sol, point où se tenir pour "être dans la pièce".
export const ROOMS = {
  direction: { name: 'Bureau de direction', x0: 1, y0: 1, x1: 14, y1: 12, floor: T.DARKWOOD, spot: { x: 7, y: 8 }, desc: 'Vision, stratégie, création de missions' },
  reflexion: { name: 'Salle de réflexion', x0: 17, y0: 1, x1: 27, y1: 9, floor: T.ZEN, spot: { x: 22, y: 6 }, desc: 'Prendre du recul, tirer des leçons et s’améliorer' },
  dev: { name: 'Open space technique', x0: 30, y0: 1, x1: 42, y1: 18, floor: T.TILE, spot: { x: 35, y: 10 }, desc: 'Conception et développement' },
  biblio: { name: 'Bibliothèque', x0: 1, y0: 15, x1: 13, y1: 22, floor: T.WOOD, spot: { x: 7, y: 20 }, desc: 'Recherche et rédaction' },
  cuisine: { name: 'Cuisine', x0: 1, y0: 25, x1: 13, y1: 42, floor: T.WOOD, spot: { x: 7, y: 33 }, desc: 'Pause café, recharger son énergie, discuter' },
  reunion: { name: 'Salle de réunion', x0: 30, y0: 21, x1: 42, y1: 42, floor: T.WOOD, spot: { x: 33, y: 31 }, desc: 'Tableau des missions, revues du travail' },
  hall: { name: 'Hall', x0: 16, y0: 11, x1: 28, y1: 42, floor: T.MARBLE, spot: { x: 22, y: 26 }, desc: "Lieu de passage, tableau d'affichage" },
};

// Portes (tuiles creusées dans les murs)
const DOORS = [
  [15, 11], [15, 12], // direction -> hall
  [22, 10], [23, 10], // réflexion -> hall
  [29, 14], [29, 15], // dev -> hall
  [14, 18], [15, 18], [14, 19], [15, 19], // bibliothèque -> hall
  [14, 31], [15, 31], [14, 32], [15, 32], // cuisine -> hall
  [29, 29], [29, 30], // réunion -> hall
];

// Mobilier : le client sait dessiner chaque type. `solid` bloque le passage.
export const FURNITURE = [
  // Direction
  { type: 'window_city', x: 6, y: 1, w: 4, h: 1 },
  { type: 'painting', x: 2, y: 1, w: 1, h: 1 }, { type: 'painting', x: 12, y: 1, w: 1, h: 1 },
  { type: 'cabinet', x: 13, y: 2, w: 1, h: 3, solid: true },
  { type: 'rug', x: 4, y: 4, w: 7, h: 7 },
  { type: 'desk_exec', x: 6, y: 5, w: 3, h: 1, solid: true },
  { type: 'chair_exec', x: 7, y: 4, w: 1, h: 1 },
  { type: 'sofa', x: 1, y: 6, w: 1, h: 3, solid: true },
  { type: 'armchair', x: 5, y: 9, w: 1, h: 1 }, { type: 'armchair', x: 9, y: 9, w: 1, h: 1 },
  { type: 'coffee_table', x: 6, y: 9, w: 2, h: 1, solid: true },
  { type: 'plant', x: 1, y: 2, w: 1, h: 1, solid: true }, { type: 'plant', x: 14, y: 11, w: 1, h: 1, solid: true },
  // Réflexion
  { type: 'zen_pond', x: 18, y: 2, w: 3, h: 2, solid: true },
  { type: 'bonsai', x: 26, y: 2, w: 1, h: 1, solid: true },
  { type: 'cushion', x: 21, y: 4, w: 1, h: 1 }, { type: 'cushion', x: 23, y: 4, w: 1, h: 1 },
  { type: 'cushion', x: 21, y: 7, w: 1, h: 1 }, { type: 'cushion', x: 23, y: 7, w: 1, h: 1 },
  { type: 'lantern', x: 17, y: 8, w: 1, h: 1, solid: true }, { type: 'lantern', x: 27, y: 8, w: 1, h: 1, solid: true },
  { type: 'scroll', x: 22, y: 1, w: 2, h: 1 },
  // Open space dev
  { type: 'screens_wall', x: 31, y: 1, w: 3, h: 1 }, { type: 'screens_wall', x: 37, y: 1, w: 3, h: 1 },
  { type: 'desk_dev', x: 31, y: 3, w: 4, h: 1, solid: true }, { type: 'chair', x: 32, y: 4, w: 1, h: 1 }, { type: 'chair', x: 34, y: 4, w: 1, h: 1 },
  { type: 'desk_dev', x: 37, y: 3, w: 4, h: 1, solid: true }, { type: 'chair', x: 38, y: 4, w: 1, h: 1 }, { type: 'chair', x: 40, y: 4, w: 1, h: 1 },
  { type: 'desk_dev', x: 36, y: 12, w: 5, h: 2, solid: true },
  { type: 'chair', x: 37, y: 11, w: 1, h: 1 }, { type: 'chair', x: 39, y: 11, w: 1, h: 1 }, { type: 'chair', x: 37, y: 14, w: 1, h: 1 }, { type: 'chair', x: 39, y: 14, w: 1, h: 1 },
  { type: 'server_rack', x: 42, y: 6, w: 1, h: 3, solid: true },
  { type: 'cable', x: 41, y: 2, w: 1, h: 9 },
  { type: 'plant', x: 30, y: 17, w: 1, h: 1, solid: true }, { type: 'plant', x: 42, y: 17, w: 1, h: 1, solid: true },
  // Bibliothèque
  { type: 'bookshelf', x: 5, y: 15, w: 4, h: 1, solid: true },
  { type: 'bookshelf', x: 1, y: 16, w: 1, h: 4, solid: true },
  { type: 'lamp_wall', x: 3, y: 15, w: 1, h: 1 }, { type: 'lamp_wall', x: 10, y: 15, w: 1, h: 1 },
  { type: 'rug_blue', x: 4, y: 18, w: 6, h: 3 },
  { type: 'armchair_blue', x: 5, y: 19, w: 1, h: 1 }, { type: 'armchair_blue', x: 8, y: 19, w: 1, h: 1 },
  { type: 'reading_table', x: 11, y: 20, w: 2, h: 2, solid: true },
  // Cuisine
  { type: 'window', x: 3, y: 25, w: 2, h: 1 },
  { type: 'counter', x: 6, y: 25, w: 6, h: 1, solid: true },
  { type: 'coffee_machine', x: 7, y: 25, w: 1, h: 1 },
  { type: 'fridge', x: 12, y: 25, w: 1, h: 2, solid: true },
  { type: 'dining_table', x: 5, y: 35, w: 4, h: 2, solid: true },
  { type: 'chair', x: 5, y: 34, w: 1, h: 1 }, { type: 'chair', x: 8, y: 34, w: 1, h: 1 }, { type: 'chair', x: 5, y: 37, w: 1, h: 1 }, { type: 'chair', x: 8, y: 37, w: 1, h: 1 },
  { type: 'sofa', x: 1, y: 30, w: 1, h: 4, solid: true },
  { type: 'couch', x: 3, y: 41, w: 5, h: 1, solid: true },
  { type: 'water_cooler', x: 12, y: 41, w: 1, h: 1, solid: true },
  { type: 'plant', x: 1, y: 26, w: 1, h: 1, solid: true }, { type: 'plant', x: 1, y: 41, w: 1, h: 1, solid: true }, { type: 'plant', x: 10, y: 41, w: 1, h: 1, solid: true },
  // Réunion
  { type: 'whiteboard', x: 33, y: 21, w: 6, h: 1 },
  { type: 'round_table', x: 34, y: 30, w: 5, h: 5, solid: true },
  { type: 'chair', x: 36, y: 29, w: 1, h: 1 }, { type: 'chair', x: 36, y: 35, w: 1, h: 1 },
  { type: 'chair', x: 33, y: 32, w: 1, h: 1 }, { type: 'chair', x: 39, y: 32, w: 1, h: 1 },
  { type: 'chair', x: 34, y: 29, w: 1, h: 1 }, { type: 'chair', x: 38, y: 29, w: 1, h: 1 },
  { type: 'chair', x: 34, y: 35, w: 1, h: 1 }, { type: 'chair', x: 38, y: 35, w: 1, h: 1 },
  { type: 'water_cooler', x: 31, y: 41, w: 1, h: 1, solid: true },
  { type: 'plant', x: 42, y: 22, w: 1, h: 1, solid: true }, { type: 'plant', x: 42, y: 41, w: 1, h: 1, solid: true }, { type: 'plant', x: 30, y: 22, w: 1, h: 1, solid: true },
  // Hall
  { type: 'notice_board', x: 18, y: 11, w: 2, h: 1 }, { type: 'tv_wall', x: 24, y: 11, w: 3, h: 1 },
  { type: 'cabinet_grey', x: 16, y: 13, w: 1, h: 2, solid: true }, { type: 'cabinet_grey', x: 28, y: 20, w: 1, h: 2, solid: true },
  { type: 'bench', x: 19, y: 37, w: 1, h: 3, solid: true }, { type: 'bench', x: 25, y: 37, w: 1, h: 3, solid: true },
  { type: 'plant', x: 16, y: 11, w: 1, h: 1, solid: true }, { type: 'plant', x: 28, y: 11, w: 1, h: 1, solid: true },
  { type: 'plant', x: 16, y: 42, w: 1, h: 1, solid: true }, { type: 'plant', x: 28, y: 42, w: 1, h: 1, solid: true },
  { type: 'plant', x: 20, y: 42, w: 1, h: 1, solid: true }, { type: 'plant', x: 24, y: 42, w: 1, h: 1, solid: true },
];

export function buildMap() {
  const tiles = Array.from({ length: MAP_H }, () => new Array(MAP_W).fill(T.VOID));
  for (let y = 0; y < MAP_H - 1; y++) for (let x = 0; x < MAP_W; x++) tiles[y][x] = T.WALL;
  for (const r of Object.values(ROOMS)) {
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) tiles[y][x] = r.floor;
  }
  for (const [x, y] of DOORS) tiles[y][x] = T.DOOR;
  tiles[43][21] = T.DOOR; tiles[43][22] = T.DOOR; tiles[44][21] = T.MAT; tiles[44][22] = T.MAT;
  return tiles;
}

export function buildSolid(tiles) {
  const solid = tiles.map((row) => row.map((t) => t === T.VOID || t === T.WALL || t === T.MAT));
  for (const f of FURNITURE) {
    if (!f.solid) continue;
    for (let y = f.y; y < f.y + f.h; y++) for (let x = f.x; x < f.x + f.w; x++) solid[y][x] = true;
  }
  for (const r of Object.values(ROOMS)) solid[r.spot.y][r.spot.x] = false;
  return solid;
}

export function isWalkable(solid, x, y) {
  return x >= 0 && y >= 0 && x < MAP_W && y < MAP_H && !solid[y][x];
}

export function roomAt(x, y) {
  const rx = Math.round(x), ry = Math.round(y);
  for (const [id, r] of Object.entries(ROOMS)) {
    if (rx >= r.x0 && rx <= r.x1 && ry >= r.y0 && ry <= r.y1) return id;
  }
  return null;
}
