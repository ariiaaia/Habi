import Phaser from 'phaser';
import { ITEM_ICON_IDS, itemIcon } from '../ui/itemIcons';
import { NPCS } from '../data/npcs';

/** World tiles are this many pixels. VillageScene uses the same constant. */
export const TILE_SIZE = 16;

/** Indexes into the generated tileset. 0 is a real grass tile, not "empty". */
export const TILES = {
  grass: 0,
  grass2: 1,
  flower: 2,
  dirt: 3,
  plaza: 4,
  rice: 5,
  sand: 6,
  water: 7,
  waterAlt: 8,
  /** Walkable planks. Laid where a path crosses the creek. */
  bridge: 105,
} as const;

/** First of 48 dirt-edge tiles: 3 neighbor styles × 16 side masks. */
export const DIRT_FRINGE_BASE = 9;
/** Plaza edges use the same mask layout, after the dirt set. */
export const PLAZA_FRINGE_BASE = 57;
const GROUND_TILE_COUNT = 106;

/**
 * Replace solid dirt and plaza rectangles with edge tiles so paths and the
 * plaza meet grass, rice, and sand on a soft, uneven border.
 */
export function softenPaths(grid: number[][]): void {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  const source = grid.map((row) => row.slice());
  const sample = (x: number, y: number): number | null => {
    if (x < 0 || y < 0 || x >= width || y >= height) return null;
    return source[y][x];
  };
  const hard = (tile: number | null): boolean =>
    tile === TILES.dirt || tile === TILES.plaza || tile === TILES.bridge;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const tile = source[y][x];
      if (tile !== TILES.dirt && tile !== TILES.plaza) continue;
      const neighbors = [sample(x, y - 1), sample(x + 1, y), sample(x, y + 1), sample(x - 1, y)];
      let mask = 0;
      let style = 0;
      for (let side = 0; side < neighbors.length; side += 1) {
        const neighbor = neighbors[side];
        if (hard(neighbor)) continue;
        mask |= 1 << side;
        style = fringeStyle(neighbor);
      }
      if (mask === 0) continue;
      const base = tile === TILES.plaza ? PLAZA_FRINGE_BASE : DIRT_FRINGE_BASE;
      grid[y][x] = base + style * 16 + mask;
    }
  }
}

function fringeStyle(neighbor: number | null): number {
  if (neighbor === TILES.rice) return 1;
  if (neighbor === TILES.sand || neighbor === TILES.water || neighbor === TILES.waterAlt) return 2;
  return 0;
}

type Px = (x: number, y: number, color: string) => void;

/** 0–1 idle breath and wag. 2–3 walking steps. */
export const LAB_FRAMES = [0, 1, 2, 3] as const;

/** Lab frames are nearest-scaled from 32px to this, so the dog is waist-high. */
const DOG_DISPLAY = 20;

/**
 * Draws every sprite and tile with rectangles on an offscreen canvas.
 * Nothing is loaded from an image file.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  create(): void {
    this.makeTileset();
    this.makeActors();
    this.makeProps();
    this.makeIcons();
    this.cameras.main.roundPixels = true;
    const start = () => this.scene.start('title');
    void document.fonts.load("16px 'Pixelify Sans'").then(start).catch(start);
  }

  /** Same 16×16 drawings the crafting grid uses, kept on the nearest filter. */
  private makeIcons(): void {
    for (const id of ITEM_ICON_IDS) {
      const key = `icon-${id}`;
      if (this.textures.exists(key)) this.textures.remove(key);
      this.textures.addCanvas(key, itemIcon(id));
      this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
  }

  private makeTileset(): void {
    const count = GROUND_TILE_COUNT;
    const canvas = document.createElement('canvas');
    canvas.width = TILE_SIZE * count;
    canvas.height = TILE_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not draw the tileset.');
    ctx.imageSmoothingEnabled = false;

    const cell =
      (index: number): Px =>
      (x, y, color) => {
        if (x < 0 || y < 0 || x >= TILE_SIZE || y >= TILE_SIZE) return;
        ctx.fillStyle = color;
        ctx.fillRect(index * TILE_SIZE + x, y, 1, 1);
      };

    drawGrass(cell(TILES.grass), 0);
    drawGrass(cell(TILES.grass2), 1);
    drawFlowerGrass(cell(TILES.flower));
    drawDirt(cell(TILES.dirt));
    drawPlaza(cell(TILES.plaza));
    drawRice(cell(TILES.rice));
    drawSand(cell(TILES.sand));
    drawWater(cell(TILES.water), 0);
    drawWater(cell(TILES.waterAlt), 1);
    drawBridge(cell(TILES.bridge));
    for (let style = 0; style < 3; style += 1) {
      for (let mask = 0; mask < 16; mask += 1) {
        drawGroundEdge(cell(DIRT_FRINGE_BASE + style * 16 + mask), 'dirt', mask, style);
        drawGroundEdge(cell(PLAZA_FRINGE_BASE + style * 16 + mask), 'plaza', mask, style);
      }
    }

    this.addCanvas('tiles', canvas);
  }

  private makeActors(): void {
    for (const frame of LAB_FRAMES) {
      this.paint(`lab-down-${frame}`, 32, 32, (px) => drawLab(px, 'down', frame));
      this.paint(`lab-up-${frame}`, 32, 32, (px) => drawLab(px, 'up', frame));
      this.paint(`lab-side-${frame}`, 32, 32, (px) => drawLab(px, 'side', frame));
    }
    this.paint('lab-sit-0', 32, 32, (px) => drawLabSit(px, -1, 'open'));
    this.paint('lab-sit-1', 32, 32, (px) => drawLabSit(px, 1, 'open'));
    this.paint('lab-sit-blink', 32, 32, (px) => drawLabSit(px, 1, 'blink'));
    this.paint('lab-sit-sleep', 32, 32, (px) => drawLabSit(px, 0, 'sleep'));

    for (const npc of NPCS) {
      this.paint(`npc-${npc.id}`, 16, 24, (px) =>
        drawPerson(
          px,
          {
            id: npc.id,
            skin: npc.skin,
            hair: npc.hair,
            shirt: npc.shirt,
            pants: npc.pants,
            dress: npc.dress,
          },
          'down',
          0,
        ),
      );
    }

    this.paint('shadow-sm', 12, 5, (px) => drawShadow(px, 12, 5), false);
    this.paint('shadow-lg', 22, 7, (px) => drawShadow(px, 22, 7), false);
    this.paint('shadow-xl', 40, 8, (px) => drawShadow(px, 40, 8), false);
    this.paint('pixel', 4, 4, (px) => fill(px, 0, 0, 4, 4, '#ffffff'), false);
    this.paint('spark', 3, 3, (px) => {
      px(1, 0, '#fff4c4');
      px(0, 1, '#ffe08a');
      px(1, 1, '#fffaf0');
      px(2, 1, '#ffe08a');
      px(1, 2, '#fff4c4');
    });
    this.paint(
      'mote',
      3,
      3,
      (px) => {
        px(1, 0, '#ffe9a0');
        px(0, 1, '#f0c56a');
        px(1, 1, '#fff6d0');
        px(2, 1, '#f0c56a');
        px(1, 2, '#ffe9a0');
      },
      false,
    );
    this.paint(
      'glow',
      16,
      16,
      (px) => {
        const center = 7.5;
        for (let y = 0; y < 16; y += 1) {
          for (let x = 0; x < 16; x += 1) {
            const dist = Math.hypot(x - center, y - center);
            if (dist < 2.2) px(x, y, '#fff6d0');
            else if (dist < 4.6) px(x, y, '#ffe08a');
            else if (dist < 7.4) px(x, y, '#e7b15a');
          }
        }
      },
      false,
    );
  }

  private makeProps(): void {
    this.paint('house', 64, 72, drawHouse);
    this.paint('chapel', 48, 64, drawChapel);
    this.paint('store', 72, 64, drawStore);
    this.paint('palm', 36, 52, drawPalm);
    this.paint('mango', 40, 40, drawMango);
    this.paint('acacia', 48, 40, drawAcacia);
    this.paint('banana', 18, 32, drawBanana);
    this.paint('bush', 20, 16, drawBush);
    this.paint('fence', 16, 14, drawFence);
    this.paint('well', 24, 22, drawWell);
    this.paint('banga', 14, 16, drawBanga);
    this.paint('laundry', 36, 24, drawLaundry);
    this.paint('bench', 24, 14, drawBench);
    this.paint('lamp', 12, 28, drawLamp);
    this.paint('reeds', 16, 18, drawReeds);
    this.paint('carabao', 28, 18, drawCarabao);
    this.paint('loom', 16, 16, drawLoom);
    this.paint('chicken-0', 12, 12, (px) => drawChicken(px, false));
    this.paint('chicken-1', 12, 12, (px) => drawChicken(px, true));
    this.paint('node-rattan', 16, 16, drawRattan);
    this.paint('node-fiber', 16, 16, drawFiber);
    this.paint('node-clay', 16, 16, drawClay);
    this.paint('node-papel', 16, 16, drawPaper);
    this.paint('bowl', 14, 10, drawBowl, false);
    this.paint('mat', 18, 10, drawMat, false);
    this.paint('basket', 16, 12, drawBasket, false);
    this.paint('bed', 20, 14, drawBed, false);
  }

  private paint(
    key: string,
    width: number,
    height: number,
    draw: (px: Px) => void,
    withOutline = true,
  ): void {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error(`Could not draw ${key}.`);
    ctx.imageSmoothingEnabled = false;

    const px: Px = (x, y, color) => {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    };

    draw(px);
    if (withOutline) strokeOutline(ctx, width, height);
    this.addCanvas(key, key.startsWith('lab-') ? fitDog(canvas, DOG_DISPLAY) : canvas);
  }

  private addCanvas(key: string, canvas: HTMLCanvasElement): void {
    if (this.textures.exists(key)) this.textures.remove(key);
    this.textures.addCanvas(key, canvas);
    this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
}

/**
 * Nearest-neighbor shrink that keeps each eye shine as one solid pixel.
 * A plain 32→20 scale skips some source columns, including one of the eyes.
 */
function fitDog(source: HTMLCanvasElement, size: number): HTMLCanvasElement {
  const srcCtx = source.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) throw new Error('Could not scale the labrador.');
  const src = srcCtx.getImageData(0, 0, source.width, source.height);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not scale the labrador.');
  const out = ctx.createImageData(size, size);
  const sw = source.width;
  const sh = source.height;

  for (let y = 0; y < size; y += 1) {
    const sy = Math.min(sh - 1, Math.floor(((y + 0.5) * sh) / size));
    for (let x = 0; x < size; x += 1) {
      const sx = Math.min(sw - 1, Math.floor(((x + 0.5) * sw) / size));
      const from = (sy * sw + sx) * 4;
      const to = (y * size + x) * 4;
      out.data[to] = src.data[from];
      out.data[to + 1] = src.data[from + 1];
      out.data[to + 2] = src.data[from + 2];
      out.data[to + 3] = src.data[from + 3];
    }
  }

  const place = (x: number, y: number): [number, number] => [
    Math.max(0, Math.min(size - 1, Math.round(((x + 0.5) * size) / sw - 0.5))),
    Math.max(0, Math.min(size - 1, Math.round(((y + 0.5) * size) / sh - 0.5))),
  ];
  const shines: Array<[number, number]> = [];
  for (let y = 0; y < sh; y += 1) {
    for (let x = 0; x < sw; x += 1) {
      const i = (y * sw + x) * 4;
      if (src.data[i] !== 255 || src.data[i + 1] !== 250 || src.data[i + 2] !== 240) continue;
      shines.push(place(x, y));
    }
  }
  for (let index = 0; index < shines.length; index += 1) {
    let [x, y] = shines[index];
    const taken = shines.slice(0, index).some(([ox, oy]) => ox === x && oy === y);
    if (taken) x = Math.min(size - 1, x + 1);
    const to = (y * size + x) * 4;
    out.data[to] = 255;
    out.data[to + 1] = 250;
    out.data[to + 2] = 240;
    out.data[to + 3] = 255;
  }

  ctx.putImageData(out, 0, 0);
  return canvas;
}

function fill(px: Px, x: number, y: number, w: number, h: number, color: string): void {
  for (let yy = 0; yy < h; yy += 1) {
    for (let xx = 0; xx < w; xx += 1) px(x + xx, y + yy, color);
  }
}

function shade(hex: string, amount: number): string {
  const value = Number.parseInt(hex.slice(1), 16);
  const clamp = (channel: number) => Math.max(0, Math.min(255, channel));
  const channels = [
    clamp((value >> 16) + amount),
    clamp(((value >> 8) & 255) + amount),
    clamp((value & 255) + amount),
  ];
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

function strokeOutline(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const image = ctx.getImageData(0, 0, width, height);
  const source = new Uint8ClampedArray(image.data);
  const alphaAt = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return 0;
    return source[(y * width + x) * 4 + 3];
  };

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      if (source[index + 3] !== 0) continue;
      if (alphaAt(x - 1, y) || alphaAt(x + 1, y) || alphaAt(x, y - 1) || alphaAt(x, y + 1)) {
        image.data[index] = 42;
        image.data[index + 1] = 33;
        image.data[index + 2] = 24;
        image.data[index + 3] = 255;
      }
    }
  }

  ctx.putImageData(image, 0, 0);
}

const FRINGE_COLORS = [
  ['#3f8f32', '#245c20', '#9bde72'],
  ['#3c7a48', '#245c48', '#d7e29a'],
  ['#e4d2a4', '#cbb88a', '#f6ead0'],
] as const;

const EDGE_BITE = [4, 5, 3, 6, 4, 3, 2, 5, 3, 6, 4, 3, 5, 2, 4, 3];

function drawGrass(px: Px, variant: number): void {
  // The outer ring stays one green so neighboring tiles do not draw a grid.
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) px(x, y, '#3f8f32');
  }
  const flecks: Array<[number, number, string]> =
    variant % 2 === 0
      ? [
          [4, 5, '#67b84e'],
          [9, 8, '#2f6e28'],
          [6, 11, '#245c20'],
          [12, 7, '#4ea344'],
          [8, 13, '#8ed36a'],
        ]
      : [
          [5, 4, '#2a6b24'],
          [11, 6, '#67b84e'],
          [7, 9, '#4ea344'],
          [3, 12, '#2f6e28'],
          [12, 11, '#b6e87a'],
        ];
  for (const [x, y, color] of flecks) px(x, y, color);
  const clover: [number, number] = variant % 2 === 0 ? [5, 12] : [10, 8];
  px(clover[0], clover[1], '#f3ffe4');
  px(clover[0] - 1, clover[1], '#8ed36a');
  px(clover[0] + 1, clover[1], '#8ed36a');
  px(clover[0], clover[1] + 1, '#2f6e28');
  if (variant === 1) {
    px(13, 12, '#c4b59a');
    px(14, 12, '#8d8474');
    px(13, 13, '#a89878');
  }
}

function drawFlowerGrass(px: Px): void {
  drawGrass(px, 3);
  drawBlossom(px, 4, 5, '#e07a86');
  drawBlossom(px, 11, 9, '#f0d15c');
  drawBlossom(px, 7, 12, '#f7f3e8');
  drawBlossom(px, 13, 4, '#7eb6e0');
  px(2, 10, '#c4452d');
  px(3, 10, '#f2f0ea');
}

function drawBlossom(px: Px, x: number, y: number, color: string): void {
  px(x, y, color);
  px(x - 1, y, '#f7f3e8');
  px(x + 1, y, '#f7f3e8');
  px(x, y - 1, '#f7f3e8');
  px(x, y + 1, '#f7f3e8');
}

function dirtTone(x: number, y: number): string {
  const n = (x * 13 + y * 7 + x * y) % 11;
  if (n === 0) return '#cf9238';
  if (n === 1 || n === 2) return '#f0bd65';
  return '#e3a84b';
}

function plazaTone(x: number, y: number): string {
  const n = (x * 17 + y * 13 + x * y) % 7;
  if (n === 0) return '#b89a72';
  if (n === 1) return '#ead7b4';
  if (n === 2) return '#c9b08a';
  return '#dcc4a0';
}

function drawDirt(px: Px): void {
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) px(x, y, dirtTone(x, y));
  }
}

function drawPlaza(px: Px): void {
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const mortar = x % 8 === 0 || y % 8 === 0;
      px(x, y, mortar ? '#a88868' : plazaTone(x, y));
    }
  }
  px(3, 3, '#f3e6d0');
  px(11, 5, '#fff6e4');
  px(5, 12, '#c9b08a');
  px(12, 11, '#ead7b4');
}

function drawGroundEdge(px: Px, kind: 'dirt' | 'plaza', mask: number, style: number): void {
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) px(x, y, kind === 'dirt' ? dirtTone(x, y) : plazaTone(x, y));
  }
  const colors = FRINGE_COLORS[style] ?? FRINGE_COLORS[0];
  if (mask & 1) fringeSide(px, 'n', colors);
  if (mask & 2) fringeSide(px, 'e', colors);
  if (mask & 4) fringeSide(px, 's', colors);
  if (mask & 8) fringeSide(px, 'w', colors);
  if (mask & 1 && mask & 2) roundCorner(px, 15, 0, -1, 1, colors);
  if (mask & 2 && mask & 4) roundCorner(px, 15, 15, -1, -1, colors);
  if (mask & 4 && mask & 8) roundCorner(px, 0, 15, 1, -1, colors);
  if (mask & 8 && mask & 1) roundCorner(px, 0, 0, 1, 1, colors);
}

function roundCorner(
  px: Px,
  originX: number,
  originY: number,
  stepX: number,
  stepY: number,
  colors: readonly [string, string, string],
): void {
  const [mid, dark, light] = colors;
  for (let y = 0; y < 7; y += 1) {
    for (let x = 0; x < 7; x += 1) {
      const falloff = x * x + y * y;
      if (falloff > 36) continue;
      const color = falloff > 25 ? light : falloff < 8 ? dark : mid;
      px(originX + stepX * x, originY + stepY * y, color);
    }
  }
}

function fringeSide(px: Px, side: 'n' | 'e' | 's' | 'w', colors: readonly [string, string, string]): void {
  const [mid, dark, light] = colors;
  for (let i = 0; i < 16; i += 1) {
    const bite = side === 's' || side === 'e' ? EDGE_BITE[15 - i] : EDGE_BITE[i];
    for (let depth = 0; depth < bite; depth += 1) {
      const x = side === 'w' ? depth : side === 'e' ? 15 - depth : i;
      const y = side === 'n' ? depth : side === 's' ? 15 - depth : i;
      const tip = depth === bite - 1;
      const color = tip && i % 3 === 0 ? light : tip && i % 5 === 0 ? dark : mid;
      px(x, y, color);
    }
    if (i % 4 === 1) {
      const x = side === 'w' ? bite : side === 'e' ? 15 - bite : i;
      const y = side === 'n' ? bite : side === 's' ? 15 - bite : i;
      px(x, y, i % 8 === 1 ? light : dark);
    }
  }
}

function drawRice(px: Px): void {
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const n = (x * 3 + y * 5) % 7;
      px(x, y, n === 0 ? '#245c48' : n === 1 ? '#3d7a56' : '#2f6b52');
    }
  }
  for (let y = 1; y < 16; y += 3) {
    for (let x = (y * 2) % 3; x < 16; x += 3) {
      px(x, y, '#d5e38a');
      px(x, Math.min(15, y + 1), '#8fbf45');
      if (x + 1 < 16) px(x + 1, y, '#1f4d38');
    }
  }
}

function drawSand(px: Px): void {
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const n = (x * 5 + y * 9) % 9;
      if (n === 0) px(x, y, '#d7c48a');
      else if (n === 1) px(x, y, '#f3e6c0');
      else px(x, y, '#ead9a8');
    }
  }
  px(4, 12, '#3f8f32');
  px(5, 11, '#67b84e');
  px(11, 4, '#2f6e28');
  px(12, 5, '#8ed36a');
}

function drawWater(px: Px, frame: number): void {
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const n = (x * 3 + y * 5 + frame) % 8;
      if (n === 0) px(x, y, '#4aa3d0');
      else if (n === 1) px(x, y, '#2a6ea8');
      else px(x, y, '#3586bc');
    }
  }
  for (let i = 0; i < 4; i += 1) {
    const x = (1 + i * 4 + frame * 5) % 16;
    const y = 2 + ((i * 3 + frame) % 4) * 3;
    px(x, y, '#e7f7ff');
    px((x + 1) % 16, y, '#b9e4f5');
    px((x + 2) % 16, y, '#7ec4e4');
  }
}

function drawBridge(px: Px): void {
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const plank = Math.floor(y / 3);
      px(x, y, plank % 2 === 0 ? '#d7b56a' : '#c49a52');
      if (y % 3 === 0) px(x, y, '#8a6230');
    }
  }
  for (let y = 2; y < 14; y += 5) {
    px(3, y, '#6b4428');
    px(12, y, '#6b4428');
  }
}

const FUR = '#f0c45a';
const FUR_LIGHT = '#ffe7a8';
const CREAM = '#fff3d6';
const FUR_SHADE = '#d39a38';
const EAR = '#e7b45a';
const EAR_SHADE = '#c4843a';
const EAR_PINK = '#f0b0a4';
const NOSE = '#3a2922';
const EYE = '#241c16';
const SHINE = '#fffaf0';
const COLLAR = '#c4553a';
const COLLAR_DARK = '#8a3028';
const TONGUE = '#e8899a';

/**
 * 32×32 labrador, drawn 1:1 so the eye shine stays a single pixel.
 * Frames 0 and 1 breathe and wag. Frames 2 and 3 step.
 */
function drawLab(px: Px, dir: 'down' | 'up' | 'side', frame: number): void {
  const bob = frame === 1 || frame === 2 ? -1 : 0;
  const wag = frame === 0 || frame === 3 ? -1 : 1;
  const step = frame === 2 ? -1 : frame === 3 ? 1 : 0;

  if (dir === 'down') drawLabDown(px, bob, wag, step);
  else if (dir === 'up') drawLabUp(px, bob, wag, step);
  else drawLabSide(px, bob, wag, step);
}

function drawLabDown(px: Px, bob: number, wag: number, step: number): void {
  const y0 = (y: number) => y + bob;
  drawWagTail(px, 22, y0(18), wag, 1);

  for (let i = 0; i < 7; i += 1) {
    const h = [3, 6, 9, 10, 9, 7, 4][i] ?? 4;
    fill(px, 3 + i, y0(7), 1, h, i === 0 || i === 6 ? EAR_SHADE : EAR);
    fill(px, 22 + i, y0(7), 1, h, i === 0 || i === 6 ? EAR_SHADE : EAR);
  }
  px(5, y0(12), EAR_PINK);
  px(6, y0(13), EAR_PINK);
  px(25, y0(12), EAR_PINK);
  px(26, y0(13), EAR_PINK);

  for (let y = 4; y <= 16; y += 1) {
    for (let x = 8; x <= 23; x += 1) {
      const dx = (x - 15.5) / 8;
      const dy = (y - 10) / 7.2;
      const falloff = dx * dx + dy * dy;
      if (falloff > 1) continue;
      px(x, y0(y), falloff > 0.72 ? FUR_SHADE : dy < -0.15 ? FUR_LIGHT : FUR);
    }
  }

  for (let y = 12; y <= 16; y += 1) {
    for (let x = 12; x <= 19; x += 1) {
      const dx = (x - 15.5) / 4.2;
      const dy = (y - 14) / 3;
      if (dx * dx + dy * dy <= 1) px(x, y0(y), CREAM);
    }
  }
  fill(px, 14, y0(13), 4, 2, NOSE);
  px(15, y0(13), '#5c4038');
  px(16, y0(14), '#2a1c18');
  px(14, y0(16), FUR_SHADE);
  px(17, y0(16), FUR_SHADE);
  px(15, y0(16), '#c47a78');
  px(16, y0(16), '#c47a78');
  px(12, y0(14), '#f0b0a0');
  px(19, y0(14), '#f0b0a0');

  fill(px, 11, y0(17), 10, 2, COLLAR);
  fill(px, 11, y0(18), 10, 1, COLLAR_DARK);

  for (let y = 18; y <= 26; y += 1) {
    for (let x = 8; x <= 23; x += 1) {
      const dx = (x - 15.5) / 8;
      const dy = (y - 22) / 5;
      if (dx * dx + dy * dy > 1) continue;
      px(x, y0(y), dx > 0.35 ? FUR_SHADE : dy < -0.2 ? FUR_LIGHT : FUR);
    }
  }

  const left = 10 + (step < 0 ? -1 : 0);
  const right = 18 + (step > 0 ? 1 : 0);
  fill(px, left, y0(26), 4, 3, FUR);
  fill(px, right, y0(26), 4, 3, FUR);
  fill(px, left, y0(29), 4, 2, FUR_SHADE);
  fill(px, right, y0(29), 4, 2, FUR_SHADE);
  px(left, y0(30), '#fff3d6');
  px(left + 2, y0(30), '#fff3d6');
  px(right, y0(30), '#fff3d6');
  px(right + 2, y0(30), '#fff3d6');
  px(15, y0(19), TONGUE);
  px(16, y0(19), TONGUE);
  px(15, y0(20), TONGUE);
  px(16, y0(20), TONGUE);

  stampFrontEyes(px, bob);
}

function drawLabUp(px: Px, bob: number, wag: number, step: number): void {
  const y0 = (y: number) => y + bob;
  drawWagTail(px, 16, y0(16), wag, wag);

  for (let i = 0; i < 7; i += 1) {
    const h = [3, 6, 9, 10, 9, 7, 4][i] ?? 4;
    fill(px, 2 + i, y0(6), 1, h, i < 2 ? EAR_SHADE : EAR);
    fill(px, 23 + i, y0(6), 1, h, i > 4 ? EAR_SHADE : EAR);
  }
  px(4, y0(11), EAR_PINK);
  px(27, y0(11), EAR_PINK);

  for (let y = 3; y <= 13; y += 1) {
    for (let x = 8; x <= 23; x += 1) {
      const dx = (x - 15.5) / 8;
      const dy = (y - 8) / 6;
      if (dx * dx + dy * dy <= 1) px(x, y0(y), dy < -0.25 ? FUR_LIGHT : FUR);
    }
  }
  px(14, y0(6), FUR_LIGHT);
  px(16, y0(6), FUR_LIGHT);
  fill(px, 12, y0(13), 8, 2, COLLAR);
  fill(px, 12, y0(15), 8, 1, COLLAR_DARK);

  for (let y = 16; y <= 26; y += 1) {
    for (let x = 8; x <= 23; x += 1) {
      const dx = (x - 15.5) / 8;
      const dy = (y - 21) / 5.5;
      if (dx * dx + dy * dy <= 1) px(x, y0(y), dx > 0.25 ? FUR_SHADE : dy < -0.3 ? FUR_LIGHT : FUR);
    }
  }
  const left = 9 + (step < 0 ? -1 : 0);
  const right = 18 + (step > 0 ? 1 : 0);
  fill(px, left, y0(25), 4, 4, FUR_SHADE);
  fill(px, right, y0(25), 4, 4, FUR);
  px(left, y0(29), CREAM);
  px(left + 2, y0(29), CREAM);
  px(right + 1, y0(29), CREAM);
}

function drawLabSide(px: Px, bob: number, wag: number, step: number): void {
  const y0 = (y: number) => y + bob;
  drawWagTail(px, 2, y0(16), wag, 1);

  for (let i = 0; i < 6; i += 1) {
    const h = [4, 7, 9, 8, 6, 4][i] ?? 4;
    fill(px, 14 + i, y0(6), 1, h, i < 2 ? EAR_SHADE : EAR);
  }
  px(16, y0(11), EAR_PINK);
  px(17, y0(12), EAR_PINK);

  for (let y = 8; y <= 16; y += 1) {
    for (let x = 16; x <= 28; x += 1) {
      const dx = (x - 22) / 7;
      const dy = (y - 12) / 5;
      if (dx * dx + dy * dy <= 1) px(x, y0(y), dy < -0.15 ? FUR_LIGHT : FUR);
    }
  }
  for (let y = 12; y <= 16; y += 1) {
    for (let x = 24; x <= 30; x += 1) {
      const dx = (x - 27) / 3.4;
      const dy = (y - 14) / 2.6;
      if (dx * dx + dy * dy <= 1) px(x, y0(y), CREAM);
    }
  }
  fill(px, 28, y0(13), 3, 2, NOSE);
  px(27, y0(15), FUR_SHADE);
  px(29, y0(15), TONGUE);
  px(29, y0(16), TONGUE);
  px(30, y0(16), TONGUE);

  fill(px, 18, y0(15), 3, 6, COLLAR);
  px(18, y0(17), COLLAR_DARK);
  px(19, y0(18), COLLAR_DARK);

  for (let y = 16; y <= 24; y += 1) {
    for (let x = 8; x <= 22; x += 1) {
      const dx = (x - 15) / 8;
      const dy = (y - 20) / 5;
      if (dx * dx + dy * dy <= 1) px(x, y0(y), y > 21 ? FUR_SHADE : FUR);
    }
  }

  const front = 20 + step;
  const back = 12 - step;
  fill(px, back, y0(23), 3, 5, FUR_SHADE);
  fill(px, front, y0(23), 3, 5, FUR);
  fill(px, back, y0(28), 4, 2, FUR_SHADE);
  fill(px, front, y0(28), 4, 2, FUR);
  px(front, y0(29), CREAM);
  px(front + 2, y0(29), CREAM);

  const eyeTop = 11 + bob;
  fill(px, 23, eyeTop, 3, 3, EYE);
  // One shine pixel on a texel the 20/32 scale actually keeps.
  px(23, bob === 0 ? eyeTop + 1 : eyeTop, SHINE);
}

/** Seated front view. Two frames wag the tail. Blink and sleep close the eyes. */
function drawLabSit(px: Px, wag: number, eyes: 'open' | 'blink' | 'sleep'): void {
  for (let i = 0; i < 7; i += 1) {
    const h = [3, 6, 9, 10, 9, 7, 4][i] ?? 4;
    fill(px, 3 + i, 6, 1, h, i === 0 || i === 6 ? EAR_SHADE : EAR);
    fill(px, 22 + i, 6, 1, h, i === 0 || i === 6 ? EAR_SHADE : EAR);
  }
  px(5, 11, EAR_PINK);
  px(6, 12, EAR_PINK);
  px(25, 11, EAR_PINK);
  px(26, 12, EAR_PINK);

  for (let y = 3; y <= 15; y += 1) {
    for (let x = 8; x <= 23; x += 1) {
      const dx = (x - 15.5) / 8;
      const dy = (y - 9) / 7.2;
      const falloff = dx * dx + dy * dy;
      if (falloff > 1) continue;
      px(x, y, falloff > 0.72 ? FUR_SHADE : dy < -0.15 ? FUR_LIGHT : FUR);
    }
  }
  for (let y = 11; y <= 15; y += 1) {
    for (let x = 12; x <= 19; x += 1) {
      const dx = (x - 15.5) / 4.2;
      const dy = (y - 13) / 3;
      if (dx * dx + dy * dy <= 1) px(x, y, CREAM);
    }
  }
  fill(px, 14, 12, 4, 2, NOSE);
  px(15, 12, '#5c4038');
  px(16, 13, '#2a1c18');
  px(15, 15, '#c47a78');
  px(16, 15, '#c47a78');
  px(15, 16, TONGUE);
  px(16, 16, TONGUE);

  if (eyes === 'sleep') {
    // Rows 8 and 10 survive the 32→20 scale. A shallow arch reads as a closed lid.
    px(12, 8, EYE);
    px(10, 10, EYE);
    px(12, 10, EYE);
    px(13, 10, EYE);
    px(20, 8, EYE);
    px(18, 10, EYE);
    px(20, 10, EYE);
    px(21, 10, EYE);
  } else if (eyes === 'blink') {
    fill(px, 11, 9, 3, 1, EYE);
    fill(px, 18, 9, 3, 1, EYE);
  } else {
    fill(px, 11, 8, 3, 3, EYE);
    fill(px, 18, 8, 3, 3, EYE);
    px(12, 9, SHINE);
    px(18, 9, SHINE);
  }

  fill(px, 11, 16, 10, 2, COLLAR);
  fill(px, 11, 17, 10, 1, COLLAR_DARK);

  for (let y = 17; y <= 28; y += 1) {
    for (let x = 6; x <= 25; x += 1) {
      const dx = (x - 15.5) / 10;
      const dy = (y - 23) / 6.5;
      if (dx * dx + dy * dy > 1) continue;
      px(x, y, dy > 0.35 ? FUR_SHADE : dy < -0.25 ? FUR_LIGHT : FUR);
    }
  }

  fill(px, 10, 27, 4, 4, FUR);
  fill(px, 18, 27, 4, 4, FUR);
  px(10, 30, CREAM);
  px(12, 30, CREAM);
  px(18, 30, CREAM);
  px(20, 30, CREAM);

  drawWagTail(px, 8, 21, wag, -1);
}

function drawWagTail(px: Px, originX: number, originY: number, wag: number, dir: number): void {
  for (let i = 0; i < 7; i += 1) {
    const x = originX + dir * i + wag * (i > 2 ? 1 : 0);
    const y = originY - Math.floor(i / 2) + (wag < 0 ? 1 : 0);
    fill(px, x, y, 3, 3, i > 4 ? FUR_LIGHT : FUR);
  }
}

/** Big dark eyes. The shine is one pixel, on a texel the 20/32 scale keeps. */
function stampFrontEyes(px: Px, bob: number): void {
  const y = 9 + bob;
  fill(px, 11, y, 3, 3, EYE);
  fill(px, 18, y, 3, 3, EYE);
  const shineY = bob === 0 ? y + 1 : y;
  px(12, shineY, SHINE);
  px(18, shineY, SHINE);
}

interface PersonLook {
  id: string;
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  dress?: boolean;
  hat?: boolean;
}

function drawVillager(px: Px, look: PersonLook, frame: 0 | 1): void {
  const skinDark = shade(look.skin, -30);
  const skinLight = shade(look.skin, 22);
  const shirtDark = shade(look.shirt, -26);
  const shirtLight = shade(look.shirt, 24);
  const hairLight = shade(look.hair, 30);
  const shoe = '#2a2118';
  const eye = '#241c16';
  const step = frame === 0 ? 0 : 1;

  if (look.id === 'nene-maya') {
    drawNene(px, look, skinDark, skinLight, shirtDark, shirtLight, hairLight, shoe, eye, step);
    return;
  }

  if (look.id === 'kuya-danilo') {
    fill(px, 2, 1, 12, 1, '#e2c15a');
    fill(px, 1, 2, 14, 1, '#c4452d');
    fill(px, 2, 3, 12, 1, '#a67c3d');
    fill(px, 4, 4, 8, 2, look.hair);
    px(6, 4, hairLight);
  } else if (look.id === 'lola-remedios') {
    fill(px, 5, 1, 6, 3, look.hair);
    fill(px, 6, 1, 4, 2, hairLight);
    fill(px, 4, 4, 8, 2, look.hair);
    px(3, 5, look.hair);
    px(12, 5, look.hair);
  } else if (look.id === 'ate-luz') {
    fill(px, 4, 1, 8, 3, look.hair);
    px(5, 2, hairLight);
  } else {
    fill(px, 4, 1, 8, 4, look.hair);
    px(5, 2, hairLight);
    px(3, 3, look.hair);
    px(12, 3, look.hair);
    px(4, 4, shade(look.hair, -18));
  }

  fill(px, 5, 5, 6, 5, look.skin);
  fill(px, 9, 6, 2, 4, skinDark);
  px(5, 6, skinLight);
  px(7, 8, skinDark);
  px(8, 8, skinDark);
  px(5, 7, '#fffaf0');
  px(6, 7, eye);
  px(5, 8, eye);
  px(6, 8, eye);
  px(9, 7, eye);
  px(10, 7, '#fffaf0');
  px(9, 8, eye);
  px(10, 8, eye);
  if (look.id === 'lola-remedios' || look.id === 'ate-luz') {
    px(4, 8, '#e7a090');
    px(11, 8, '#e7a090');
  }
  if (look.id === 'mang-berto') {
    fill(px, 6, 9, 4, 1, '#4a3428');
  } else {
    px(7, 9, '#a85a58');
    px(8, 9, '#a85a58');
  }

  fill(px, 4, 11, 8, 5, look.shirt);
  fill(px, 10, 11, 2, 5, shirtDark);
  fill(px, 5, 11, 4, 1, shirtLight);
  fill(px, 2, 12, 2, 1, shirtDark);
  fill(px, 12, 12, 2, 1, shirtDark);
  fill(px, 2, 13, 2, 2, look.skin);
  fill(px, 12, 13, 2, 2, skinDark);
  px(2, 14, skinLight);
  px(13, 14, skinDark);
  px(1, 15, skinDark);
  px(2, 15, look.skin);
  px(3, 15, skinLight);
  px(12, 15, skinDark);
  px(13, 15, look.skin);
  px(14, 15, shade(look.skin, -40));
  if (look.id === 'lola-remedios') {
    fill(px, 3, 11, 10, 2, '#8a3d52');
    fill(px, 3, 13, 2, 3, '#6e3a4c');
    fill(px, 11, 13, 2, 3, '#542838');
    px(4, 11, '#f0d0d6');
  }
  if (look.id === 'mang-berto') px(7, 12, '#f4efe2');
  if (look.id === 'ate-luz') {
    px(6, 13, '#e2b143');
    px(8, 14, '#e2b143');
  }

  if (look.dress) {
    fill(px, 3, 16, 10, 6, look.pants);
    fill(px, 11, 16, 2, 6, shade(look.pants, -22));
    fill(px, 4, 21, 8, 1, shade(look.pants, 18));
    if (look.id === 'ate-luz') {
      px(5, 18, '#f4efe2');
      px(7, 19, '#f4efe2');
      px(9, 18, '#e2b143');
      fill(px, 2, 7, 2, 13, look.hair);
      fill(px, 12, 7, 2, 13, shade(look.hair, -20));
      px(3, 8, hairLight);
    }
    fill(px, 5, 22, 2, 1, shoe);
    fill(px, 9, 22, 2, 1, shoe);
    return;
  }

  fill(px, 5, 16, 6, 3, look.pants);
  fill(px, 9, 16, 2, 3, shade(look.pants, -16));
  fill(px, 5 + step, 19, 2, 3, skinDark);
  fill(px, 9 - step, 19, 2, 3, skinDark);
  fill(px, 4 + step, 22, 3, 1, shoe);
  fill(px, 8 - step, 22, 3, 1, shoe);
}

function drawNene(
  px: Px,
  look: PersonLook,
  skinDark: string,
  skinLight: string,
  shirtDark: string,
  shirtLight: string,
  hairLight: string,
  shoe: string,
  eye: string,
  step: number,
): void {
  fill(px, 5, 6, 6, 3, look.hair);
  px(6, 6, hairLight);
  fill(px, 5, 9, 6, 4, look.skin);
  fill(px, 9, 10, 2, 3, skinDark);
  px(5, 10, skinLight);
  px(7, 12, skinDark);
  px(5, 11, '#fffaf0');
  px(6, 11, eye);
  px(5, 12, eye);
  px(6, 12, eye);
  px(9, 11, eye);
  px(10, 11, '#fffaf0');
  px(9, 12, eye);
  px(10, 12, eye);
  px(7, 13, '#a85a58');
  px(4, 12, '#e7a090');
  px(11, 12, '#e7a090');
  fill(px, 4, 14, 8, 4, look.shirt);
  fill(px, 10, 14, 2, 4, shirtDark);
  fill(px, 5, 14, 3, 1, shirtLight);
  fill(px, 3, 15, 2, 3, look.skin);
  fill(px, 11, 15, 2, 3, skinDark);
  fill(px, 5, 18, 6, 2, look.pants);
  fill(px, 9, 18, 2, 2, shade(look.pants, -18));
  fill(px, 5 + step, 20, 2, 2, skinDark);
  fill(px, 9 - step, 20, 2, 2, skinDark);
  fill(px, 5 + step, 22, 2, 1, shoe);
  fill(px, 9 - step, 22, 2, 1, shoe);
  fill(px, 2, 10, 2, 5, look.hair);
  fill(px, 12, 10, 2, 5, look.hair);
  px(2, 14, '#e24b4b');
  px(13, 14, '#e2b143');
}

function drawPerson(px: Px, look: PersonLook, dir: 'down' | 'up' | 'side', frame: 0 | 1): void {
  const skinDark = shade(look.skin, -28);
  const shoe = '#3a2a22';
  const eye = '#241c16';

  const legs = (left: number, right: number) => {
    fill(px, left, 19, 2, 3, skinDark);
    fill(px, right, 19, 2, 3, skinDark);
    fill(px, left, 22, 2, 1, shoe);
    fill(px, right, 22, 2, 1, shoe);
  };

  const lower = () => {
    if (look.dress) {
      fill(px, 4, 16, 8, 6, look.pants);
      fill(px, 5, 22, 2, 1, shoe);
      fill(px, 9, 22, 2, 1, shoe);
      return;
    }
    fill(px, 5, 16, 6, 3, look.pants);
    if (frame === 0) legs(5, 9);
    else legs(4, 10);
  };

  if (dir === 'side') {
    drawSidePerson(px, look, frame, skinDark, shoe, eye);
    return;
  }

  if (look.hat) {
    fill(px, 5, 1, 6, 2, '#e2c15a');
    fill(px, 3, 3, 10, 1, '#c9a44a');
    fill(px, 3, 4, 10, 1, '#c4452d');
  }

  if (dir === 'down') {
    drawVillager(px, look, frame);
    return;
  }

  fill(px, 4, look.hat ? 5 : 1, 8, look.hat ? 5 : 8, look.hair);
  fill(px, 4, 11, 8, 5, look.shirt);
  px(3, 12, look.skin);
  px(12, 12, look.skin);
  lower();
}

function drawSidePerson(
  px: Px,
  look: PersonLook,
  frame: 0 | 1,
  skinDark: string,
  shoe: string,
  eye: string,
): void {
  if (look.hat) {
    fill(px, 6, 1, 6, 2, '#e2c15a');
    fill(px, 5, 3, 8, 1, '#c9a44a');
    fill(px, 5, 4, 8, 1, '#c4452d');
  } else {
    fill(px, 6, 1, 6, 4, look.hair);
    px(5, 3, look.hair);
  }

  fill(px, 7, 5, 5, 5, look.skin);
  px(10, 6, '#fffaf0');
  px(10, 7, eye);
  px(11, 7, eye);
  px(11, 8, eye);
  px(11, 9, skinDark);
  fill(px, 6, 11, 6, 5, look.shirt);
  fill(px, 5, 12, 2, 3, look.skin);

  if (look.dress) {
    fill(px, 6, 16, 5, 6, look.pants);
    fill(px, 7, 22, 2, 1, shoe);
    return;
  }

  fill(px, 6, 16, 5, 3, look.pants);
  const left = frame === 0 ? 6 : 5;
  const right = frame === 0 ? 9 : 10;
  fill(px, left, 19, 2, 3, skinDark);
  fill(px, right, 19, 2, 3, skinDark);
  fill(px, left, 22, 2, 1, shoe);
  fill(px, right, 22, 2, 1, shoe);
}

function drawHouse(px: Px): void {
  const thatch = ['#8a6230', '#c4a15a', '#e4c98a', '#a67c3d', '#d7b56a'];
  const wall = '#f3ddb0';
  const plank = '#d7b56a';
  const wood = '#6b3e22';
  const woodDark = '#3d2918';
  const ink = '#2a2118';

  for (const x of [14, 46]) {
    fill(px, x, 56, 4, 14, wood);
    fill(px, x + 3, 56, 1, 14, woodDark);
    px(x + 1, 60, '#e4c98a');
    px(x + 1, 66, '#e4c98a');
  }
  for (let i = 0; i < 28; i += 1) px(16 + i, 62 + (i % 4 === 0 ? 1 : 0), woodDark);
  fill(px, 10, 54, 44, 3, wood);
  fill(px, 10, 57, 44, 1, woodDark);

  fill(px, 12, 34, 40, 22, wall);
  for (let x = 14; x < 50; x += 4) {
    for (let y = 34; y < 56; y += 1) px(x, y, plank);
  }
  for (let y = 34; y < 56; y += 1) {
    px(50, y, '#c4a36a');
    px(51, y, '#a68455');
  }
  for (let x = 12; x < 52; x += 1) px(x, 34, '#8a6230');

  fill(px, 16, 38, 10, 8, ink);
  fill(px, 17, 39, 8, 6, '#f6e7a8');
  fill(px, 20, 39, 1, 6, wood);
  fill(px, 17, 42, 8, 1, wood);
  px(17, 39, '#fff6d0');
  fill(px, 14, 39, 2, 6, '#c4452d');
  fill(px, 26, 39, 2, 6, '#8a2e22');
  fill(px, 16, 47, 10, 2, woodDark);
  px(17, 46, '#3f8f32');
  px(19, 46, '#e07a86');
  px(21, 46, '#f0d15c');
  px(23, 46, '#f7f3e8');

  fill(px, 30, 40, 8, 16, ink);
  fill(px, 31, 41, 6, 15, wood);
  fill(px, 31, 41, 1, 15, '#8a5a32');
  px(35, 48, '#e2c15a');

  fill(px, 42, 39, 7, 6, ink);
  fill(px, 43, 40, 5, 4, '#d5e4ef');
  px(44, 41, '#f7fbff');
  fill(px, 45, 40, 1, 4, wood);

  fill(px, 29, 56, 10, 2, '#c4a36a');
  fill(px, 30, 58, 8, 2, '#a68455');
  fill(px, 31, 60, 6, 2, wood);
  fill(px, 32, 62, 4, 2, woodDark);

  fill(px, 40, 36, 1, 4, woodDark);
  fill(px, 38, 40, 5, 4, '#f6e27a');
  px(40, 41, '#fff6d0');
  px(39, 44, '#c9a44a');

  for (let y = 2; y <= 36; y += 1) {
    const half = 4 + Math.floor(((y - 2) / 34) * 26);
    for (let x = 32 - half; x <= 32 + half; x += 1) {
      const edge = x === 32 - half || x === 32 + half;
      const band = thatch[(y + x) % thatch.length] ?? '#c4a15a';
      px(x, y, edge || y % 3 === 0 ? '#5c3a1e' : band);
    }
  }
  fill(px, 28, 2, 8, 2, '#f4efe2');
}

function drawChapel(px: Px): void {
  const wall = '#f4f0e4';
  const ink = '#2a2118';

  fill(px, 22, 1, 3, 8, '#f4efe2');
  fill(px, 18, 4, 11, 3, '#f4efe2');
  fill(px, 18, 6, 11, 1, '#c4452d');

  for (let y = 10; y < 28; y += 1) {
    const half = 3 + Math.floor(((y - 10) / 17) * 18);
    for (let x = 24 - half; x <= 24 + half; x += 1) {
      const edge = x === 24 - half || x === 24 + half || y % 3 === 0;
      px(x, y, edge ? '#8a3a28' : (x + y) % 2 === 0 ? '#c45a3a' : '#e07a62');
    }
  }

  fill(px, 6, 28, 36, 24, wall);
  for (let y = 28; y < 52; y += 1) {
    px(6, y, '#d9d0bc');
    px(40, y, '#cfc6b4');
    px(41, y, '#b7aa96');
  }
  fill(px, 10, 34, 7, 8, ink);
  fill(px, 11, 35, 5, 6, '#9ec4de');
  px(13, 36, '#f7fbff');
  fill(px, 31, 34, 7, 8, ink);
  fill(px, 32, 35, 5, 6, '#9ec4de');
  px(34, 36, '#f7fbff');
  fill(px, 22, 32, 3, 4, '#c4452d');
  fill(px, 20, 33, 7, 2, '#c4452d');
  fill(px, 18, 40, 12, 16, ink);
  fill(px, 19, 41, 10, 15, '#6b3e22');
  fill(px, 19, 41, 2, 15, '#8a5a32');
  px(26, 49, '#e2c15a');
  fill(px, 16, 56, 16, 2, '#cfc6b4');
  fill(px, 18, 58, 12, 2, '#a89878');
  fill(px, 8, 52, 3, 10, '#5c4030');
  fill(px, 37, 52, 3, 10, '#5c4030');
}

function drawStore(px: Px): void {
  const ink = '#2a2118';
  fill(px, 14, 2, 40, 6, '#f7f1e2');
  for (let x = 18; x <= 50; x += 4) px(x, 4, ink);
  for (let y = 8; y < 20; y += 1) {
    for (let x = 2; x < 70; x += 1) {
      px(x, y, Math.floor(x / 4) % 2 === 0 ? '#c4452d' : '#f4efe2');
    }
  }
  fill(px, 2, 20, 68, 3, '#8a2e22');
  fill(px, 6, 23, 3, 28, '#6b3e22');
  fill(px, 63, 23, 3, 28, '#4a301c');
  fill(px, 10, 24, 52, 16, '#f3e2c0');
  for (let x = 14; x < 58; x += 6) {
    for (let y = 24; y < 40; y += 1) px(x, y, '#e2c98a');
  }
  const goods: Array<[number, number, string]> = [
    [12, 28, '#d45d4a'],
    [18, 27, '#3d7a4a'],
    [24, 29, '#e2c15a'],
    [30, 28, '#3a6ea5'],
    [36, 27, '#c4452d'],
    [42, 29, '#e07a86'],
    [48, 28, '#2f6b62'],
    [54, 27, '#f0d15c'],
  ];
  for (const [x, y, color] of goods) fill(px, x, y, 4, 5, color);
  fill(px, 8, 42, 56, 8, '#c4a36a');
  fill(px, 8, 50, 56, 3, '#8a6240');
  fill(px, 34, 22, 1, 5, '#6b3e22');
  fill(px, 31, 27, 7, 6, '#f6e27a');
  px(34, 29, '#fff6d0');
  px(33, 33, '#c9a44a');
  fill(px, 28, 54, 16, 3, '#a68455');
  fill(px, 30, 57, 12, 2, '#6b4428');
}

function drawPalm(px: Px): void {
  for (let y = 20; y < 48; y += 1) {
    const x = 16 + (y > 34 ? 1 : 0);
    px(x, y, '#4a301c');
    px(x + 1, y, '#6b4428');
    px(x + 2, y, '#8a6240');
    if (y % 4 === 0) px(x + 1, y, '#c4a15a');
  }
  fill(px, 15, 18, 4, 4, '#6b4428');
  fill(px, 19, 19, 4, 3, '#8a6230');
  px(16, 19, '#c4a15a');
  px(21, 20, '#e2c15a');
  const fronds: Array<[number, number, string]> = [
    [-14, 8, '#245c20'],
    [-10, 1, '#2f6e28'],
    [-4, -6, '#3f8f32'],
    [2, -7, '#7dcc58'],
    [8, -2, '#4ea03a'],
    [14, 6, '#2f6e28'],
    [-12, 14, '#1f4d1c'],
    [10, 16, '#2a5c22'],
  ];
  for (const [dx, dy, color] of fronds) {
    for (let i = 0; i <= 12; i += 1) {
      const x = 17 + Math.round((dx * i) / 12);
      const y = 16 + Math.round((dy * i) / 12);
      px(x, y, color);
      px(x, y + 1, '#1f4d1c');
      if (i % 2 === 0) px(x + 1, y, '#b6e87a');
    }
  }
}

function drawMango(px: Px): void {
  for (let y = 1; y < 28; y += 1) {
    for (let x = 1; x < 39; x += 1) {
      const dx = (x - 20) / 18;
      const dy = (y - 14) / 13;
      const falloff = dx * dx + dy * dy;
      if (falloff > 1) continue;
      if (falloff > 0.78) px(x, y, '#1f4d1c');
      else if (dx > 0.28) px(x, y, '#2f6e28');
      else if ((x * 5 + y * 3) % 11 === 0) px(x, y, '#c6ef8a');
      else px(x, y, (x + y) % 4 === 0 ? '#4ea344' : '#347a2c');
    }
  }
  for (const [x, y] of [
    [12, 10],
    [24, 16],
    [16, 20],
    [28, 12],
  ] as const) {
    px(x, y, '#e2a23a');
    px(x + 1, y, '#c4842a');
    px(x, y + 1, '#f0c14a');
  }
  fill(px, 18, 24, 4, 14, '#5c3a1e');
  fill(px, 19, 24, 2, 14, '#8a6240');
  px(17, 36, '#3d2918');
  px(22, 36, '#3d2918');
}

function drawAcacia(px: Px): void {
  for (let y = 2; y < 26; y += 1) {
    for (let x = 1; x < 47; x += 1) {
      const dx = (x - 24) / 22;
      const dy = (y - 14) / 11;
      const falloff = dx * dx + dy * dy;
      if (falloff > 1) continue;
      if (falloff > 0.8) px(x, y, '#1c4218');
      else if (dy > 0.25) px(x, y, '#245c20');
      else if ((x * 3 + y) % 9 === 0) px(x, y, '#b6e87a');
      else px(x, y, dx > 0.2 ? '#2f6e28' : '#3f8f32');
    }
  }
  fill(px, 22, 22, 5, 16, '#5c3a1e');
  fill(px, 23, 22, 2, 16, '#8a6240');
  px(21, 36, '#3d2918');
  px(27, 36, '#3d2918');
}

function drawBanana(px: Px): void {
  fill(px, 7, 16, 3, 11, '#6b8f32');
  fill(px, 8, 16, 1, 11, '#c6d96a');
  const leaves: Array<[number, number]> = [
    [1, 4],
    [14, 3],
    [0, 10],
    [15, 9],
    [4, 1],
    [12, 0],
  ];
  for (const [x1, y1] of leaves) {
    for (let i = 0; i <= 11; i += 1) {
      const x = Math.round(8 + ((x1 - 8) * i) / 11);
      const y = Math.round(14 + ((y1 - 14) * i) / 11);
      px(x, y, i % 2 === 0 ? '#3f8f32' : '#2a6a24');
      px(x, y + 1, '#1f4d1c');
      if (i > 6) px(x + 1, y, '#8ed36a');
    }
  }
}

function drawBush(px: Px): void {
  for (let y = 3; y < 14; y += 1) {
    for (let x = 1; x < 19; x += 1) {
      const dx = (x - 10) / 9;
      const dy = (y - 8) / 5.5;
      if (dx * dx + dy * dy > 1) continue;
      if (dy > 0.35) px(x, y, '#245c20');
      else if ((x + y) % 5 === 0) px(x, y, '#b6e87a');
      else px(x, y, dx > 0.2 ? '#2f6e28' : '#3f8f32');
    }
  }
  px(5, 7, '#c4452d');
  px(6, 7, '#e07a86');
  px(12, 6, '#c4452d');
  px(13, 6, '#f2f0ea');
  px(8, 9, '#f0d15c');
  px(9, 10, '#7eb6e0');
}

function drawFence(px: Px): void {
  fill(px, 1, 2, 2, 11, '#8a6840');
  fill(px, 13, 2, 2, 11, '#6b4428');
  fill(px, 0, 4, 16, 2, '#d7c08a');
  fill(px, 0, 5, 16, 1, '#a68455');
  fill(px, 0, 8, 16, 2, '#c4a36a');
  fill(px, 0, 9, 16, 1, '#8a6840');
}

function drawWell(px: Px): void {
  fill(px, 4, 1, 3, 8, '#6b3e22');
  fill(px, 17, 1, 3, 8, '#6b3e22');
  for (let y = 0; y < 5; y += 1) {
    for (let x = 4 + (4 - y); x < 20 - (4 - y); x += 1) px(x, y, y % 2 === 0 ? '#8a6230' : '#c4a15a');
  }
  for (let y = 7; y < 20; y += 1) {
    for (let x = 1; x < 23; x += 1) {
      const dx = (x - 12) / 11;
      const dy = (y - 13) / 6;
      const ring = dx * dx + dy * dy;
      if (ring > 1) continue;
      if (ring > 0.45) px(x, y, (x + y) % 2 === 0 ? '#e4d8c4' : '#b7a88e');
      else px(x, y, (x + y) % 5 === 0 ? '#8fd0ea' : '#2f6f90');
    }
  }
  px(10, 11, '#e7f7ff');
  px(12, 10, '#e7f7ff');
  px(14, 12, '#d7f4ff');
}

function drawBanga(px: Px): void {
  for (let y = 4; y < 14; y += 1) {
    for (let x = 2; x < 12; x += 1) {
      const dx = (x - 7) / 5;
      const dy = (y - 9) / 5;
      if (dx * dx + dy * dy > 1) continue;
      px(x, y, dx > 0.2 ? '#a15a32' : '#c47a48');
    }
  }
  fill(px, 4, 3, 6, 2, '#8a4a28');
  fill(px, 5, 2, 4, 2, '#d7b56a');
  px(5, 8, '#e7c49a');
  px(9, 11, '#6b3e22');
}

function drawLaundry(px: Px): void {
  fill(px, 2, 4, 2, 18, '#6b3e22');
  fill(px, 32, 4, 2, 18, '#6b3e22');
  for (let x = 3; x < 33; x += 1) px(x, 6, '#e7e0d2');
  fill(px, 6, 7, 5, 6, '#f4efe2');
  fill(px, 7, 8, 3, 4, '#d7e4ef');
  fill(px, 14, 7, 6, 7, '#c4452d');
  fill(px, 15, 8, 4, 4, '#e07a86');
  fill(px, 23, 7, 5, 5, '#3a6ea5');
  fill(px, 24, 8, 3, 3, '#d5e4ef');
}

function drawBench(px: Px): void {
  fill(px, 2, 4, 20, 3, '#c4a36a');
  fill(px, 2, 6, 20, 1, '#8a6840');
  fill(px, 3, 7, 2, 5, '#6b4428');
  fill(px, 19, 7, 2, 5, '#6b4428');
  fill(px, 2, 2, 20, 2, '#d7c08a');
}

function drawLamp(px: Px): void {
  fill(px, 5, 8, 2, 18, '#3d342c');
  fill(px, 4, 26, 4, 1, '#2a2118');
  fill(px, 3, 4, 6, 5, '#f6e27a');
  px(4, 5, '#fff6d0');
  px(6, 6, '#fff6d0');
  fill(px, 4, 3, 4, 1, '#6b4428');
  px(2, 6, '#ffe7a0');
  px(9, 6, '#ffe7a0');
}

function drawReeds(px: Px): void {
  for (let i = 0; i < 6; i += 1) {
    const x = 2 + i * 2;
    for (let y = 6; y < 17; y += 1) px(x + (y > 12 ? 1 : 0), y, i % 2 === 0 ? '#c4a15a' : '#8a9a48');
    px(x, 5, '#d7e29a');
    px(x + 1, 4, '#f0e2a8');
  }
}

function drawCarabao(px: Px): void {
  const body = '#7a8078';
  const dark = '#4c534c';
  fill(px, 6, 12, 3, 5, dark);
  fill(px, 11, 12, 3, 5, dark);
  fill(px, 18, 12, 3, 5, dark);
  fill(px, 22, 13, 3, 4, dark);
  fill(px, 5, 6, 18, 8, body);
  fill(px, 8, 4, 6, 3, dark);
  fill(px, 20, 7, 7, 6, body);
  fill(px, 25, 9, 3, 3, '#6a625c');
  px(23, 9, '#2a2118');
  px(22, 5, '#efe2c4');
  px(23, 4, '#efe2c4');
  px(24, 3, '#efe2c4');
  px(21, 6, '#efe2c4');
}

function drawLoom(px: Px): void {
  fill(px, 2, 2, 2, 12, '#6b3e22');
  fill(px, 12, 2, 2, 12, '#6b3e22');
  fill(px, 2, 2, 12, 2, '#6b3e22');
  fill(px, 2, 12, 12, 2, '#6b3e22');
  for (let y = 5; y < 12; y += 1) {
    for (let x = 4; x < 12; x += 1) px(x, y, (x + y) % 2 === 0 ? '#c4452d' : '#f4efe2');
  }
}

function drawChicken(px: Px, peck: boolean): void {
  fill(px, 2, 5, 6, 4, '#f4f0e6');
  px(1, 6, '#f4f0e6');
  px(1, 7, '#e7e0d2');
  const head = peck ? 6 : 3;
  fill(px, 7, head, 3, 3, '#f4f0e6');
  px(9, head, '#c4452d');
  px(8, head + 1, '#2a2118');
  px(10, head + 1, '#e6a23a');
  px(4, 9, '#e6a23a');
  px(6, 9, '#e6a23a');
  px(3, 10, '#e6a23a');
  px(7, 10, '#e6a23a');
}

function drawRattan(px: Px): void {
  for (let i = 0; i < 5; i += 1) {
    const x0 = 3 + i * 2;
    for (let y = 5; y < 15; y += 1) px(x0 + Math.floor((14 - y) / 6), y, i % 2 === 0 ? '#a67c45' : '#6b4a2a');
    px(x0 + 2, 4, '#4ea338');
    px(x0 + 3, 3, '#78c255');
  }
}

function drawFiber(px: Px): void {
  fill(px, 3, 8, 10, 6, '#d9c39a');
  fill(px, 5, 6, 6, 3, '#c4a36a');
  for (let i = 0; i < 8; i += 1) px(4 + i, 7, '#a68455');
  px(4, 10, '#f4efe2');
  px(11, 9, '#f4efe2');
}

function drawPaper(px: Px): void {
  fill(px, 3, 4, 8, 9, '#c4452d');
  fill(px, 5, 6, 8, 8, '#e2b143');
  fill(px, 6, 8, 7, 6, '#2f6b62');
  px(8, 5, '#fffaf0');
  px(10, 9, '#fffaf0');
}

function drawClay(px: Px): void {
  fill(px, 3, 9, 10, 5, '#b26a3a');
  fill(px, 5, 6, 6, 4, '#c9844a');
  px(6, 7, '#e2c15a');
  px(8, 10, '#8a4a28');
  px(10, 8, '#8a4a28');
}

function drawBowl(px: Px): void {
  fill(px, 1, 4, 12, 5, '#c47a4a');
  fill(px, 0, 3, 14, 2, '#e7c56a');
  fill(px, 4, 5, 6, 2, '#8a3040');
}

function drawMat(px: Px): void {
  fill(px, 0, 2, 18, 6, '#c4a36a');
  fill(px, 0, 4, 18, 2, '#6e8f4e');
  fill(px, 4, 2, 2, 6, '#8a6230');
  fill(px, 12, 2, 2, 6, '#8a6230');
}

function drawBasket(px: Px): void {
  fill(px, 2, 4, 12, 7, '#c4a15a');
  fill(px, 1, 3, 14, 2, '#8a6230');
  fill(px, 4, 6, 8, 1, '#e7c56a');
  fill(px, 6, 1, 4, 3, '#6b3e22');
}

function drawBed(px: Px): void {
  fill(px, 1, 6, 18, 6, '#6e3a4c');
  fill(px, 2, 4, 16, 3, '#f0e2bc');
  fill(px, 2, 3, 6, 3, '#fff6d0');
  fill(px, 0, 2, 2, 10, '#6b3e22');
  fill(px, 18, 2, 2, 10, '#6b3e22');
}

function drawShadow(px: Px, width: number, height: number): void {
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = (x - width / 2) / (width / 2);
      const dy = (y - height / 2) / (height / 2);
      if (dx * dx + dy * dy <= 1) px(x, y, 'rgba(20, 24, 16, 0.4)');
    }
  }
}
