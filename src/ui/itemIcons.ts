/** 16×16 pixel icons for the bayong, the crafting grid, and the blueprints. */

type Px = (x: number, y: number, color: string) => void;

export const ITEM_ICON_IDS = [
  'fiber',
  'twine',
  'bamboo',
  'rattan',
  'dye',
  'border',
  'clay',
  'kindling',
  'pebbles',
  'papel',
  'strips',
  'wick',
  'bell',
  'treat',
  'walis',
  'banig',
  'palayok',
  'parol',
  'collar',
] as const;

const DRAW: Record<string, (px: Px) => void> = {
  fiber: (px) => {
    const tones = ['#e7c56a', '#c4a15a', '#a8843c', '#c4a15a', '#e7c56a'];
    for (let i = 0; i < 5; i += 1) {
      const x = 3 + i * 2;
      for (let y = 2; y <= 11; y += 1) px(x, y, tones[i] ?? '#c4a15a');
    }
    for (let x = 2; x <= 13; x += 1) px(x, 12, '#6b3e22');
    for (let x = 3; x <= 12; x += 1) px(x, 13, '#8a6230');
  },
  twine: (px) => {
    for (let x = 4; x <= 11; x += 1) {
      px(x, 3, '#8a6230');
      px(x, 12, '#6b3e22');
    }
    for (let y = 4; y <= 11; y += 1) {
      px(4, y, '#8a6230');
      px(11, y, '#6b3e22');
    }
    for (let x = 6; x <= 9; x += 1) {
      px(x, 6, '#c4a15a');
      px(x, 9, '#a8843c');
    }
    px(6, 7, '#c4a15a');
    px(6, 8, '#c4a15a');
    px(9, 7, '#a8843c');
    px(9, 8, '#a8843c');
    px(12, 8, '#8a6230');
    px(13, 9, '#6b3e22');
    px(14, 10, '#8a6230');
  },
  bamboo: (px) => {
    for (let y = 1; y <= 14; y += 1) {
      px(7, y, '#7dae45');
      px(8, y, '#5c8a34');
    }
    for (let x = 6; x <= 9; x += 1) {
      px(x, 5, '#3d2918');
      px(x, 10, '#3d2918');
    }
    px(6, 2, '#9dce62');
    px(9, 3, '#9dce62');
  },
  rattan: (px) => {
    for (let y = 3; y <= 14; y += 1) {
      px(4, y, '#6e8f4e');
      px(8, y, '#8fb86a');
      px(12, y, '#5c7a3c');
    }
    px(4, 2, '#c4a15a');
    px(8, 2, '#e7c56a');
    px(12, 2, '#c4a15a');
    for (let x = 3; x <= 13; x += 1) px(x, 8, '#8a6230');
  },
  dye: (px) => {
    for (let y = 8; y <= 14; y += 1) {
      for (let x = 4; x <= 11; x += 1) px(x, y, '#6b3e22');
    }
    px(3, 7, '#5c3420');
    px(12, 7, '#5c3420');
    for (let x = 5; x <= 10; x += 1) {
      px(x, 6, '#8a3040');
      px(x, 7, '#c4553a');
    }
    px(6, 5, '#e07058');
    px(9, 5, '#e07058');
  },
  border: (px) => {
    for (let y = 5; y <= 10; y += 1) {
      for (let x = 1; x <= 14; x += 1) px(x, y, (x + y) % 2 === 0 ? '#6e3a4c' : '#e7c56a');
    }
    for (let x = 1; x <= 14; x += 1) {
      px(x, 4, '#3d2918');
      px(x, 11, '#3d2918');
    }
  },
  clay: (px) => {
    for (let y = 5; y <= 12; y += 1) {
      for (let x = 4; x <= 12; x += 1) {
        const dx = x - 8;
        const dy = y - 8;
        if (dx * dx + dy * dy * 1.3 <= 18) px(x, y, y < 8 ? '#e09060' : '#c47a4a');
      }
    }
    px(6, 7, '#f0c090');
    px(7, 7, '#f0c090');
  },
  kindling: (px) => {
    for (let i = 0; i < 11; i += 1) {
      px(2 + i, 3 + i, '#8a6230');
      px(3 + i, 3 + i, '#6b3e22');
      px(13 - i, 3 + i, '#c4a15a');
      px(12 - i, 3 + i, '#8a6230');
    }
  },
  pebbles: (px) => {
    stone(px, 4, 10, '#9aa7b2');
    stone(px, 9, 6, '#c5ced6');
    stone(px, 12, 11, '#7e8b96');
  },
  papel: (px) => {
    for (let y = 3; y <= 13; y += 1) {
      for (let x = 2; x <= 13; x += 1) px(x, y, x < 8 ? '#c4553a' : '#e7c56a');
    }
    for (let y = 3; y <= 8; y += 1) px(8, y, '#fff6d0');
    px(3, 4, '#fff6d0');
    px(12, 12, '#8a3040');
  },
  strips: (px) => {
    for (let y = 2; y <= 14; y += 1) {
      px(3, y, '#e7c56a');
      px(4, y, '#c4a15a');
      px(8, y, '#f0d48a');
      px(12, y, '#e7c56a');
      px(13, y, '#a8843c');
    }
  },
  wick: (px) => {
    for (let y = 7; y <= 14; y += 1) px(8, y, '#f6e27a');
    px(7, 14, '#c4a15a');
    px(9, 14, '#c4a15a');
    px(7, 6, '#e7c56a');
    px(8, 5, '#fffaf0');
    px(9, 6, '#c4553a');
    px(8, 4, '#fff6d0');
    px(8, 3, '#fffaf0');
  },
  bell: (px) => {
    px(8, 1, '#6b3e22');
    px(8, 2, '#6b3e22');
    for (let x = 6; x <= 10; x += 1) px(x, 3, '#e7c98a');
    for (let y = 4; y <= 10; y += 1) {
      for (let x = 4; x <= 11; x += 1) px(x, y, y < 7 ? '#f0d48a' : '#e7c98a');
    }
    for (let x = 3; x <= 12; x += 1) px(x, 11, '#c4a15a');
    px(8, 12, '#fff6d0');
    px(8, 13, '#8a6230');
  },
  walis: (px) => {
    DRAW.fiber?.(px);
  },
  banig: (px) => {
    for (let y = 3; y <= 12; y += 1) {
      for (let x = 2; x <= 13; x += 1) px(x, y, (x + y) % 2 === 0 ? '#c4a36a' : '#8a3040');
    }
  },
  palayok: (px) => {
    for (let y = 6; y <= 13; y += 1) {
      for (let x = 4; x <= 11; x += 1) px(x, y, '#c47a4a');
    }
    for (let x = 5; x <= 10; x += 1) px(x, 5, '#a8643a');
    px(3, 6, '#8a6230');
    px(12, 6, '#8a6230');
    px(7, 8, '#e7a06a');
    px(8, 8, '#e7a06a');
  },
  parol: (px) => {
    const pts: Array<[number, number]> = [
      [8, 1], [7, 2], [8, 2], [9, 2], [6, 3], [7, 3], [8, 3], [9, 3], [10, 3],
      [4, 6], [5, 6], [6, 6], [7, 6], [8, 6], [9, 6], [10, 6], [11, 6], [12, 6],
      [5, 7], [6, 7], [7, 7], [8, 7], [9, 7], [10, 7], [11, 7],
      [6, 8], [7, 8], [8, 8], [9, 8], [10, 8],
      [7, 9], [8, 9], [9, 9],
      [8, 10], [8, 11], [8, 12], [7, 13], [8, 13], [9, 13],
    ];
    for (const [x, y] of pts) px(x, y, '#ffe08a');
    px(8, 6, '#c4553a');
  },
  treat: (px) => {
    for (let y = 4; y <= 11; y += 1) {
      for (let x = 4; x <= 11; x += 1) px(x, y, '#e2b143');
    }
    px(5, 5, '#f6e27a');
    px(6, 5, '#f6e27a');
    px(6, 7, '#c4553a');
    px(9, 8, '#c4553a');
    px(8, 10, '#a8843c');
    px(4, 11, '#a8843c');
    px(11, 11, '#a8843c');
  },
  collar: (px) => {
    DRAW.bell?.(px);
    for (let x = 2; x <= 13; x += 1) px(x, 15, '#c4553a');
  },
};

function stone(px: Px, cx: number, cy: number, color: string): void {
  px(cx, cy, color);
  px(cx - 1, cy, color);
  px(cx + 1, cy, color);
  px(cx, cy - 1, color);
  px(cx, cy + 1, color);
  px(cx - 1, cy + 1, '#fffaf0');
}

function drawCrate(px: Px): void {
  for (let y = 4; y <= 12; y += 1) {
    for (let x = 4; x <= 12; x += 1) px(x, y, '#c4a36a');
  }
  px(4, 4, '#6b3e22');
  px(12, 4, '#6b3e22');
  px(4, 12, '#6b3e22');
  px(12, 12, '#6b3e22');
}

/** A fresh nearest-neighbor canvas. Callers can drop it straight into the page. */
export function itemIcon(id: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  canvas.className = 'item-icon';
  canvas.draggable = false;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = false;
  const px: Px = (x, y, color) => {
    const column = Math.round(x);
    const row = Math.round(y);
    if (column < 0 || row < 0 || column >= 16 || row >= 16) return;
    ctx.fillStyle = color;
    ctx.fillRect(column, row, 1, 1);
  };
  (DRAW[id] ?? drawCrate)(px);
  return canvas;
}
