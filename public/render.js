// Dessin pixel art du bureau (décor statique) et des personnages.
// Tout est dessiné en code : aucune image externe. 1 case = 16 pixels "art".

export const TS = 16;
const T = { VOID: 0, WALL: 1, WOOD: 2, DARKWOOD: 3, TILE: 4, MARBLE: 5, ZEN: 6, DOOR: 7, MAT: 8 };

const hash = (x, y, s = 0) => {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v + amt)));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

// ---------------------------------------------------------------- sols
function drawFloor(g, t, x, y, roomFloor) {
  const px = x * TS, py = y * TS;
  const r = (c, X, Y, W, H) => { g.fillStyle = c; g.fillRect(px + X, py + Y, W, H); };
  if (t === T.DOOR) t = roomFloor ?? T.MARBLE;
  switch (t) {
    case T.WOOD:
    case T.DARKWOOD: {
      const base = t === T.WOOD ? '#c98f55' : '#6e4a34';
      for (let i = 0; i < 4; i++) {
        const v = (hash(x, y * 4 + i) - 0.5) * 14;
        r(shade(base, v), 0, i * 4, TS, 4);
        r(shade(base, -28), 0, i * 4 + 3, TS, 1);
        const seam = Math.floor(hash(x + i, y, 3) * TS);
        r(shade(base, -22), seam, i * 4, 1, 3);
      }
      break;
    }
    case T.TILE: {
      r('#aab2b6', 0, 0, TS, TS);
      r('#b9c0c3', 1, 1, TS - 2, 1);
      r('#8e969b', 0, TS - 1, TS, 1);
      r('#8e969b', TS - 1, 0, 1, TS);
      break;
    }
    case T.MARBLE: {
      r('#3b3e46', 0, 0, TS, TS);
      for (let i = 0; i < 3; i++) {
        const vx = Math.floor(hash(x, y, i) * TS), vy = Math.floor(hash(y, x, i) * TS);
        r('#4a4e58', vx, vy, 3, 1);
        r('#4a4e58', vx + 2, vy + 1, 2, 1);
      }
      if (x % 2 === 0) r('#33363d', 0, 0, 1, TS);
      if (y % 2 === 0) r('#33363d', 0, 0, TS, 1);
      break;
    }
    case T.ZEN: {
      r('#c8cc92', 0, 0, TS, TS);
      for (let i = 1; i < TS; i += 2) r('#bfc387', 0, i, TS, 1);
      if (x % 2 === 0) r('#8e9560', 0, 0, 1, TS);
      if (y % 3 === 0) r('#8e9560', 0, 0, TS, 1);
      break;
    }
    case T.MAT:
      r('#101218', 0, 0, TS, TS);
      r('#5d7a45', 1, 0, TS - 2, 10);
      r('#4c6638', 2, 2, TS - 4, 1);
      break;
    default:
      r('#101218', 0, 0, TS, TS);
  }
}

const isFloor = (t) => t !== undefined && t !== T.WALL && t !== T.VOID && t !== T.MAT;

function drawWall(g, tiles, x, y) {
  const px = x * TS, py = y * TS;
  const below = tiles[y + 1]?.[x];
  const r = (c, X, Y, W, H) => { g.fillStyle = c; g.fillRect(px + X, py + Y, W, H); };
  if (isFloor(below)) {
    // Face avant du mur (vue 3/4) : lambris clair
    r('#2a2e3b', 0, 0, TS, 4);
    r('#efe6cf', 0, 4, TS, 1);
    r('#ddd0b0', 0, 5, TS, 9);
    r('#cbbb96', 0, 9, TS, 1);
    if (x % 2 === 0) r('#cdbf9c', 0, 5, 1, 9);
    r('#9a7b55', 0, 14, TS, 2);
  } else {
    r('#2a2e3b', 0, 0, TS, TS);
    r('#323748', 2, 2, TS - 4, TS - 4);
  }
  // liseré blanc là où le mur touche un sol
  const trim = '#e9e2cf';
  if (isFloor(tiles[y]?.[x - 1])) r(trim, 0, 0, 2, TS);
  if (isFloor(tiles[y]?.[x + 1])) r(trim, TS - 2, 0, 2, TS);
  if (isFloor(tiles[y - 1]?.[x])) r(trim, 0, 0, TS, 2);
}

// ---------------------------------------------------------------- mobilier
function plant(g, X, Y) {
  g.fillStyle = '#00000033'; g.fillRect(X + 3, Y + 13, 10, 2);
  g.fillStyle = '#b5763f'; g.fillRect(X + 4, Y + 9, 8, 5);
  g.fillStyle = '#8f5a2e'; g.fillRect(X + 4, Y + 9, 8, 1);
  const leaves = [[3, 4, '#2f7a3c'], [8, 2, '#3f8f4a'], [10, 5, '#2f7a3c'], [6, 5, '#5fb15a'], [5, 1, '#5fb15a'], [9, 7, '#3f8f4a'], [2, 7, '#3f8f4a']];
  for (const [lx, ly, c] of leaves) { g.fillStyle = c; g.fillRect(X + lx, Y + ly, 4, 4); }
}

function chair(g, X, Y, color = '#2c3a5e') {
  g.fillStyle = '#00000040'; g.fillRect(X + 3, Y + 12, 10, 3);
  g.fillStyle = shade(color, -20); g.fillRect(X + 4, Y + 2, 8, 4);
  g.fillStyle = color; g.fillRect(X + 3, Y + 6, 10, 6);
  g.fillStyle = shade(color, 25); g.fillRect(X + 4, Y + 7, 8, 1);
}

function monitor(g, X, Y, glow = '#4fa3d9') {
  g.fillStyle = '#1b1e26'; g.fillRect(X, Y, 10, 7);
  g.fillStyle = glow; g.fillRect(X + 1, Y + 1, 8, 5);
  g.fillStyle = '#ffffff55'; g.fillRect(X + 2, Y + 2, 4, 1); g.fillRect(X + 2, Y + 4, 6, 1);
  g.fillStyle = '#1b1e26'; g.fillRect(X + 4, Y + 7, 2, 2);
}

const FURN = {
  rug(g, X, Y, W, H) {
    g.fillStyle = '#c9b27a'; g.fillRect(X, Y, W, H);
    g.fillStyle = '#2f3d63'; g.fillRect(X + 2, Y + 2, W - 4, H - 4);
    g.fillStyle = '#3d4f7e';
    for (let i = 8; i < W - 8; i += 12) for (let j = 8; j < H - 8; j += 12) { g.fillRect(X + i + 2, Y + j, 2, 6); g.fillRect(X + i, Y + j + 2, 6, 2); }
    g.fillStyle = '#c9b27a88'; g.fillRect(X + 5, Y + 5, W - 10, 1); g.fillRect(X + 5, Y + H - 6, W - 10, 1);
  },
  rug_blue(g, X, Y, W, H) {
    g.fillStyle = '#e8e2cf'; g.fillRect(X, Y, W, H);
    g.fillStyle = '#7f95ad'; g.fillRect(X + 2, Y + 2, W - 4, H - 4);
    g.fillStyle = '#93a8bf';
    for (let i = 6; i < W - 6; i += 10) for (let j = 6; j < H - 6; j += 10) g.fillRect(X + i, Y + j, 4, 4);
  },
  desk_exec(g, X, Y, W, H) {
    g.fillStyle = '#00000040'; g.fillRect(X + 1, Y + H, W - 2, 3);
    g.fillStyle = '#5c3720'; g.fillRect(X, Y + 4, W, H + 6);
    g.fillStyle = '#7a4a2a'; g.fillRect(X, Y, W, 10);
    g.fillStyle = '#3f6b4a'; g.fillRect(X + 12, Y + 2, 24, 6);
    g.fillStyle = '#e8d48a'; g.fillRect(X + 4, Y + 1, 3, 3); g.fillStyle = '#c9a23a'; g.fillRect(X + 5, Y + 4, 1, 3);
    g.fillStyle = '#f0ede4'; g.fillRect(X + 38, Y + 3, 5, 4);
  },
  chair_exec(g, X, Y) { chair(g, X, Y, '#2b2b30'); },
  window_city(g, X, Y, W) {
    g.fillStyle = '#3a2a22'; g.fillRect(X, Y + 1, W, 12);
    const grd = g.createLinearGradient(0, Y + 2, 0, Y + 12);
    grd.addColorStop(0, '#2d2b55'); grd.addColorStop(0.6, '#c56a54'); grd.addColorStop(1, '#f0b35a');
    g.fillStyle = grd; g.fillRect(X + 2, Y + 2, W - 4, 10);
    g.fillStyle = '#1c1a2e';
    for (let i = 2; i < W - 4; i += 5) { const h = 3 + Math.floor(hash(i, 7) * 6); g.fillRect(X + i, Y + 12 - h, 4, h); }
    g.fillStyle = '#f5d77a'; for (let i = 4; i < W - 4; i += 9) g.fillRect(X + i, Y + 9, 1, 1);
  },
  painting(g, X, Y) {
    g.fillStyle = '#b8913b'; g.fillRect(X + 3, Y + 1, 10, 11);
    g.fillStyle = '#2d4f6b'; g.fillRect(X + 4, Y + 2, 8, 9);
    g.fillStyle = '#e3b23c'; g.fillRect(X + 6, Y + 4, 3, 3);
    g.fillStyle = '#4f8a5a'; g.fillRect(X + 4, Y + 8, 8, 3);
  },
  cabinet(g, X, Y, W, H) {
    g.fillStyle = '#5c3720'; g.fillRect(X + 1, Y, W - 2, H);
    g.fillStyle = '#7a4a2a';
    for (let j = 3; j < H - 2; j += 8) { g.fillRect(X + 2, Y + j, W - 4, 5); g.fillStyle = '#d8c58a'; g.fillRect(X + 4, Y + j + 1, 2, 3); g.fillStyle = '#9fb7c9'; g.fillRect(X + 8, Y + j + 2, 3, 2); g.fillStyle = '#7a4a2a'; }
  },
  sofa(g, X, Y, W, H) {
    g.fillStyle = '#00000040'; g.fillRect(X + 2, Y + 2, W, H);
    g.fillStyle = '#2f3238'; g.fillRect(X + 1, Y, W - 2, H);
    g.fillStyle = '#41454d';
    for (let j = 2; j < H - 2; j += 14) g.fillRect(X + 4, Y + j, W - 7, 12);
  },
  couch(g, X, Y, W, H) {
    g.fillStyle = '#6b4a33'; g.fillRect(X, Y + 2, W, H + 2);
    g.fillStyle = '#8a6244';
    for (let i = 2; i < W - 2; i += 16) g.fillRect(X + i, Y + 5, 14, 8);
  },
  armchair(g, X, Y) { chair(g, X, Y, '#34373e'); },
  armchair_blue(g, X, Y) { chair(g, X, Y, '#2c3f7a'); },
  coffee_table(g, X, Y, W) {
    g.fillStyle = '#00000040'; g.fillRect(X + 2, Y + 12, W - 2, 3);
    g.fillStyle = '#7a4a2a'; g.fillRect(X + 1, Y + 4, W - 2, 9);
    g.fillStyle = '#4f8fbf'; g.fillRect(X + W / 2 - 3, Y + 3, 6, 6);
    g.fillStyle = '#5fb15a'; g.fillRect(X + W / 2 - 1, Y + 4, 2, 2);
  },
  plant(g, X, Y) { plant(g, X, Y); },
  zen_pond(g, X, Y, W, H) {
    g.fillStyle = '#8b8f96'; g.fillRect(X, Y, W, H);
    g.fillStyle = '#4f86a8'; g.fillRect(X + 3, Y + 3, W - 6, H - 6);
    g.fillStyle = '#6aa3c4'; g.fillRect(X + 6, Y + 6, 10, 1); g.fillRect(X + 20, Y + 14, 8, 1);
    g.fillStyle = '#f08a3c'; g.fillRect(X + 12, Y + 10, 4, 2); g.fillRect(X + 26, Y + 20, 4, 2);
    g.fillStyle = '#5fb15a'; g.fillRect(X + 34, Y + 6, 5, 4);
  },
  bonsai(g, X, Y) {
    g.fillStyle = '#3a2a22'; g.fillRect(X + 3, Y + 11, 10, 4);
    g.fillStyle = '#6b4a33'; g.fillRect(X + 7, Y + 6, 2, 6);
    g.fillStyle = '#4f8a3c'; g.fillRect(X + 2, Y + 2, 7, 5); g.fillRect(X + 8, Y + 4, 6, 4);
  },
  cushion(g, X, Y) {
    g.fillStyle = '#00000030'; g.fillRect(X + 3, Y + 11, 11, 3);
    g.fillStyle = '#9c4a52'; g.fillRect(X + 2, Y + 3, 12, 10);
    g.fillStyle = '#b95f67'; g.fillRect(X + 4, Y + 5, 8, 6);
    g.fillStyle = '#e3b23c'; g.fillRect(X + 7, Y + 7, 2, 2);
  },
  lantern(g, X, Y) {
    g.fillStyle = '#7d8088'; g.fillRect(X + 6, Y + 9, 4, 6); g.fillRect(X + 3, Y + 2, 10, 3);
    g.fillStyle = '#ffd66b'; g.fillRect(X + 5, Y + 5, 6, 4);
    g.fillStyle = '#ffd66b33'; g.fillRect(X, Y, 16, 14);
  },
  scroll(g, X, Y, W) {
    g.fillStyle = '#6b4a33'; g.fillRect(X + 6, Y + 1, W - 12, 1);
    g.fillStyle = '#f3ead2'; g.fillRect(X + 8, Y + 2, W - 16, 11);
    g.fillStyle = '#222'; g.fillRect(X + 13, Y + 4, 2, 6); g.fillRect(X + 17, Y + 5, 3, 1); g.fillRect(X + 18, Y + 6, 1, 4);
  },
  screens_wall(g, X, Y, W) {
    g.fillStyle = '#1b1e26'; g.fillRect(X, Y + 2, W, 11);
    for (let i = 2; i < W - 4; i += 16) {
      g.fillStyle = '#0f2a2a'; g.fillRect(X + i, Y + 4, 13, 7);
      g.fillStyle = i % 32 ? '#58d68d' : '#5dade2';
      for (let k = 0; k < 11; k += 2) g.fillRect(X + i + 1 + k, Y + 9 - Math.floor(hash(i, k) * 4), 1, 1);
    }
  },
  desk_dev(g, X, Y, W, H) {
    g.fillStyle = '#00000040'; g.fillRect(X + 1, Y + H * 1 + 1, W - 2, 3);
    g.fillStyle = '#a5794b'; g.fillRect(X, Y + 3, W, H - 1);
    g.fillStyle = '#c99a63'; g.fillRect(X, Y, W, H - 4 > 0 ? H - 4 : 10);
    for (let i = 3; i < W - 8; i += 16) {
      monitor(g, X + i, Y - 4, i % 32 ? '#58b4e0' : '#6fd39a');
      g.fillStyle = '#e6e6e6'; g.fillRect(X + i + 1, Y + 7, 8, 2);
    }
    if (H > 16) for (let i = 3; i < W - 8; i += 16) monitor(g, X + i + 2, Y + 16, '#e3b23c');
  },
  chair(g, X, Y) { chair(g, X, Y); },
  server_rack(g, X, Y, W, H) {
    g.fillStyle = '#16181d'; g.fillRect(X + 2, Y, W - 4, H);
    for (let j = 2; j < H - 2; j += 4) {
      g.fillStyle = '#2a2e3b'; g.fillRect(X + 3, Y + j, W - 6, 3);
      g.fillStyle = hash(X, j) > 0.5 ? '#58d68d' : '#e74c3c'; g.fillRect(X + 4, Y + j + 1, 1, 1);
      g.fillStyle = '#5dade2'; g.fillRect(X + 6, Y + j + 1, 1, 1);
    }
  },
  cable(g, X, Y, W, H) { g.fillStyle = '#7d8590'; g.fillRect(X + 7, Y, 3, H); g.fillStyle = '#9aa3ad'; g.fillRect(X + 7, Y, 1, H); },
  bookshelf(g, X, Y, W, H) {
    g.fillStyle = '#5c3720'; g.fillRect(X, Y, W, H);
    const cols = ['#b03a2e', '#2e86c1', '#d4ac0d', '#239b56', '#7d3c98', '#e67e22', '#ecf0f1'];
    for (let j = 2; j < H - 2; j += 7) {
      g.fillStyle = '#3e2414'; g.fillRect(X + 1, Y + j + 5, W - 2, 1);
      for (let i = 2; i < W - 2; i += 2) {
        if (hash(i, j, X) < 0.15) continue;
        g.fillStyle = cols[Math.floor(hash(i + X, j + Y) * cols.length)];
        g.fillRect(X + i, Y + j + Math.floor(hash(i, j) * 2), 2, 5 - Math.floor(hash(j, i) * 2));
      }
    }
  },
  lamp_wall(g, X, Y) {
    g.fillStyle = '#b08ad944'; g.fillRect(X + 1, Y, 14, 14);
    g.fillStyle = '#d7b8ff'; g.fillRect(X + 6, Y + 3, 4, 5);
    g.fillStyle = '#8a6bb3'; g.fillRect(X + 7, Y + 8, 2, 2);
  },
  reading_table(g, X, Y, W, H) {
    g.fillStyle = '#00000040'; g.fillRect(X + 2, Y + 3, W, H);
    g.fillStyle = '#7a4a2a'; g.fillRect(X + 1, Y + 1, W - 2, H - 3);
    g.fillStyle = '#f0ede4'; g.fillRect(X + 6, Y + 8, 10, 7); g.fillStyle = '#c0392b'; g.fillRect(X + 11, Y + 8, 1, 7);
    g.fillStyle = '#e8d48a'; g.fillRect(X + 22, Y + 5, 4, 4);
  },
  window(g, X, Y, W) {
    g.fillStyle = '#e9e2cf'; g.fillRect(X, Y + 1, W, 12);
    g.fillStyle = '#9ed0e6'; g.fillRect(X + 3, Y + 3, W - 6, 8);
    g.fillStyle = '#e9e2cf'; g.fillRect(X + W / 2 - 1, Y + 3, 2, 8);
    g.fillStyle = '#c0392b88'; g.fillRect(X + 1, Y + 2, 3, 11); g.fillRect(X + W - 4, Y + 2, 3, 11);
  },
  counter(g, X, Y, W, H) {
    g.fillStyle = '#7a4a2a'; g.fillRect(X, Y + 6, W, H + 2);
    g.fillStyle = '#d5d8dc'; g.fillRect(X, Y, W, 8);
    g.fillStyle = '#5c3720'; for (let i = 15; i < W; i += 16) g.fillRect(X + i, Y + 9, 1, H - 2);
    g.fillStyle = '#5fb15a'; g.fillRect(X + W - 26, Y - 2, 4, 4);
  },
  coffee_machine(g, X, Y) {
    g.fillStyle = '#1b1e26'; g.fillRect(X + 3, Y - 3, 10, 10);
    g.fillStyle = '#e74c3c'; g.fillRect(X + 10, Y - 1, 1, 1);
    g.fillStyle = '#f0ede4'; g.fillRect(X + 6, Y + 3, 4, 3);
  },
  fridge(g, X, Y, W, H) {
    g.fillStyle = '#c9ced3'; g.fillRect(X + 1, Y, W - 2, H);
    g.fillStyle = '#e6e9ec'; g.fillRect(X + 2, Y + 1, W - 4, H - 2);
    g.fillStyle = '#9aa3ad'; g.fillRect(X + 2, Y + 11, W - 4, 1); g.fillRect(X + W - 5, Y + 4, 1, 5); g.fillRect(X + W - 5, Y + 14, 1, 8);
  },
  dining_table(g, X, Y, W, H) {
    g.fillStyle = '#00000040'; g.fillRect(X + 2, Y + 3, W, H);
    g.fillStyle = '#5c4636'; g.fillRect(X, Y, W, H);
    g.fillStyle = '#6e5644'; g.fillRect(X + 2, Y + 2, W - 4, H - 4);
    g.fillStyle = '#f0ede4';
    for (let i = 6; i < W - 6; i += 16) { g.fillRect(X + i, Y + 4, 6, 4); g.fillRect(X + i, Y + H - 8, 6, 4); }
  },
  water_cooler(g, X, Y) {
    g.fillStyle = '#e6e9ec'; g.fillRect(X + 4, Y + 7, 8, 8);
    g.fillStyle = '#7fc4e8'; g.fillRect(X + 5, Y, 6, 7);
    g.fillStyle = '#b9e2f5'; g.fillRect(X + 6, Y + 1, 2, 5);
  },
  whiteboard(g, X, Y, W) {
    g.fillStyle = '#9aa3ad'; g.fillRect(X, Y + 1, W, 13);
    g.fillStyle = '#fbfbf8'; g.fillRect(X + 2, Y + 2, W - 4, 10);
    g.fillStyle = '#2e86c1'; for (let i = 6; i < W / 2; i += 4) g.fillRect(X + i, Y + 10 - Math.floor(hash(i, 3) * 6), 2, 1);
    g.fillStyle = '#c0392b'; g.fillRect(X + W / 2 + 4, Y + 4, 14, 1); g.fillRect(X + W / 2 + 4, Y + 7, 22, 1);
    g.fillStyle = '#239b56'; g.fillRect(X + W / 2 + 4, Y + 10, 10, 1);
  },
  round_table(g, X, Y, W, H) {
    const cx = X + W / 2, cy = Y + H / 2, rr = W / 2 - 3;
    g.fillStyle = '#00000040'; g.beginPath(); g.ellipse(cx + 2, cy + 4, rr, rr * 0.95, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1f2b4a'; g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2c3d66'; g.beginPath(); g.arc(cx, cy, rr - 4, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#9fb7c9'; g.fillRect(cx - 6, cy - 6, 12, 12);
    g.fillStyle = '#f0ede4';
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; g.fillRect(cx + Math.cos(a) * (rr - 10) - 3, cy + Math.sin(a) * (rr - 10) - 2, 6, 4); }
  },
  notice_board(g, X, Y, W) {
    g.fillStyle = '#8a6244'; g.fillRect(X + 2, Y + 1, W - 4, 13);
    g.fillStyle = '#c9a26b'; g.fillRect(X + 4, Y + 3, W - 8, 9);
    const c = ['#f7dc6f', '#aed6f1', '#f5b7b1', '#abebc6'];
    for (let i = 0; i < 4; i++) { g.fillStyle = c[i]; g.fillRect(X + 6 + i * 6, Y + 4 + (i % 2) * 3, 5, 4); }
  },
  tv_wall(g, X, Y, W) {
    g.fillStyle = '#1b1e26'; g.fillRect(X + 2, Y + 1, W - 4, 12);
    g.fillStyle = '#1d3b4f'; g.fillRect(X + 4, Y + 3, W - 8, 8);
    g.fillStyle = '#58d68d'; g.fillRect(X + 8, Y + 5, 6, 3); g.fillRect(X + 18, Y + 6, 10, 2);
    g.fillStyle = '#e3b23c'; g.fillRect(X + 32, Y + 4, 4, 4);
  },
  cabinet_grey(g, X, Y, W, H) {
    g.fillStyle = '#5d6470'; g.fillRect(X + 2, Y, W - 4, H);
    g.fillStyle = '#7a828f'; for (let j = 2; j < H - 2; j += 8) { g.fillRect(X + 3, Y + j, W - 6, 6); g.fillStyle = '#c9ced3'; g.fillRect(X + 7, Y + j + 2, 2, 1); g.fillStyle = '#7a828f'; }
  },
  bench(g, X, Y, W, H) {
    g.fillStyle = '#00000040'; g.fillRect(X + 4, Y + 2, W - 4, H);
    g.fillStyle = '#6d737d'; g.fillRect(X + 3, Y, W - 6, H);
    g.fillStyle = '#8a919c'; g.fillRect(X + 4, Y + 1, W - 8, H - 2);
  },
};

// Dessine tout le décor fixe dans un canvas hors écran.
export function buildStaticLayer(map) {
  const c = document.createElement('canvas');
  c.width = map.w * TS; c.height = map.h * TS;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const floorOfRoom = (x, y) => {
    for (const r of Object.values(map.rooms)) if (x >= r.x0 - 1 && x <= r.x1 + 1 && y >= r.y0 - 1 && y <= r.y1 + 1 && map.tiles[y][x] === T.DOOR) return r.floor;
    return T.MARBLE;
  };
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const t = map.tiles[y][x];
      if (t === T.WALL) drawWall(g, map.tiles, x, y);
      else drawFloor(g, t, x, y, t === T.DOOR ? floorOfRoom(x, y) : null);
    }
  }
  for (const f of map.furniture) {
    const fn = FURN[f.type];
    if (fn) fn(g, f.x * TS, f.y * TS, f.w * TS, f.h * TS);
  }
  return c;
}

// ---------------------------------------------------------------- personnages
// Dessine un personnage en coordonnées "art" (1 unité = 1 pixel art).
export function drawCharacter(g, a, px, py, t, moving) {
  const step = moving ? Math.floor(t * 8) % 2 : 0;
  const bob = moving ? (step ? -1 : 0) : Math.round(Math.sin(t * 2 + px) * 0.5);
  const X = Math.round(px - 5), Y = Math.round(py - 15 + bob);
  const r = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(X + x, Y + y, w, h); };
  // ombre
  g.fillStyle = '#00000055'; g.beginPath(); g.ellipse(px, py + 1, 5, 2, 0, 0, Math.PI * 2); g.fill();
  // jambes
  r('#2b2b35', 2, 12 + (step ? 0 : 0), 2, 3 - (step ? 1 : 0));
  r('#2b2b35', 6, 12, 2, 3 - (step ? 0 : 1) * (moving ? 1 : 0));
  // corps
  r(shade(a.color, -30), 1, 7, 8, 6);
  r(a.color, 1, 7, 8, 5);
  r(shade(a.color, 30), 2, 8, 2, 1);
  // bras
  r('#f1c9a5', 0, 9 + (moving && step ? 1 : 0), 1, 3);
  r('#f1c9a5', 9, 9 + (moving && !step ? 1 : 0), 1, 3);
  // tête
  r('#f1c9a5', 2, 1, 6, 6);
  r(a.hair || '#3b2a1e', 1, 0, 8, 3);
  r(a.hair || '#3b2a1e', 1, 2, 1, 3);
  r(a.hair || '#3b2a1e', 8, 2, 1, 2);
  // yeux selon l'orientation
  const f = a.facing ?? 1;
  r('#1b1b1b', f > 0 ? 4 : 3, 4, 1, 1);
  r('#1b1b1b', f > 0 ? 7 : 6, 4, 1, 1);
}
