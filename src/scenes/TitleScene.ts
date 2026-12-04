import Phaser from 'phaser';
import { sound } from '../audio/soundManager';
import { devAutoEnter } from '../dev/devJump';
import { gameState } from '../state/gameState';
import { softenPaths, TILE_SIZE, TILES } from './BootScene';
import { ui } from '../ui/uiManager';

const VIEW_W = 320;
const VIEW_H = 180;

/** habi_rootsnriot.png is this pixel grid enlarged 25×. */
const TITLE_GRID_W = 180;
const TITLE_GRID_H = 125;
/** A little smaller than the native lockup, with sky above and room over the name panel. */
const TITLE_MAX_W = 200;
const TITLE_MAX_H = 82;
const TITLE_TOP = 16;
const PANEL_GAP = 12;

/**
 * First screen: the logo, a preview of the labrador, and the name used later
 * on the collar and in the ending.
 */
export class TitleScene extends Phaser.Scene {
  private leaving = false;
  private nameInput: HTMLInputElement | null = null;
  private nameForm: HTMLFormElement | null = null;

  constructor() {
    super('title');
  }

  preload(): void {
    this.load.binary('title-bin', 'assets/habi_rootsnriot.png');
  }

  create(): void {
    this.leaving = false;
    this.cameras.main.resetFX();
    this.cameras.main.setAlpha(1);
    this.cameras.main.roundPixels = true;
    ui.returnToTitle();
    sound.playCalm();
    this.drawBackdrop();
    this.addDog();
    this.addPanel();
    void this.addTitleArt();
    if (import.meta.env.DEV) {
      this.events.off('dev-play', this.play, this);
      this.events.on('dev-play', this.play, this);
      if (devAutoEnter()) this.play();
    }
  }

  update(): void {
    this.cameras.main.roundPixels = true;
    this.children.each((child) => {
      const positioned = child as unknown as Phaser.GameObjects.Components.Transform;
      if (typeof positioned.x !== 'number' || typeof positioned.setPosition !== 'function') return;
      positioned.setPosition(Math.round(positioned.x), Math.round(positioned.y));
    });
  }

  private drawBackdrop(): void {
    const cols = Math.ceil(VIEW_W / TILE_SIZE);
    const rows = Math.ceil(VIEW_H / TILE_SIZE);
    const grid: number[][] = [];
    for (let y = 0; y < rows; y += 1) {
      const row: number[] = [];
      for (let x = 0; x < cols; x += 1) {
        const n = (x * 13 + y * 7) % 17;
        if (y === 9) row.push(TILES.dirt);
        else row.push(n === 0 ? TILES.flower : n % 5 === 0 ? TILES.grass2 : TILES.grass);
      }
      grid.push(row);
    }
    softenPaths(grid);

    const map = this.make.tilemap({ data: grid, tileWidth: TILE_SIZE, tileHeight: TILE_SIZE });
    const tiles = map.addTilesetImage('tiles', 'tiles', TILE_SIZE, TILE_SIZE, 0, 0, 0);
    if (!tiles) throw new Error('Tileset was not generated in BootScene.');
    const ground = map.createLayer(0, tiles, 0, 0);
    ground?.setDepth(0);

    const decor: Array<[string, number, number, string]> = [
      ['palm', 18, 108, 'shadow-sm'],
      ['mango', 42, 168, 'shadow-lg'],
      ['house', 288, 152, 'shadow-xl'],
      ['bush', 196, 172, 'shadow-sm'],
      ['well', 228, 168, 'shadow-sm'],
    ];
    for (const [key, x, y, shadow] of decor) {
      this.add.image(x, y - 2, shadow).setOrigin(0.5, 0.5).setDepth(y - 1);
      this.add.sprite(x, y, key).setOrigin(0.5, 1).setDepth(y);
    }

    const light = this.add.graphics().setDepth(4);
    light.fillStyle(0xffe3a1, 0.2);
    light.fillRect(0, 0, VIEW_W, 78);
    light.fillStyle(0xfff6d0, 0.28);
    light.fillCircle(286, 18, 22);
  }

  private addDog(): void {
    const dog = this.add.sprite(68, 168, 'lab-down-0').setOrigin(0.5, 1).setScale(1).setDepth(170);
    this.add.image(68, 167, 'shadow-sm').setOrigin(0.5, 0.5).setDepth(169);
    let frame = 0;
    this.time.addEvent({
      delay: 480,
      loop: true,
      callback: () => {
        frame = (frame + 1) % 2;
        dog.setTexture(`lab-down-${frame}`);
      },
    });
  }

  private addPanel(): void {
    const form = document.createElement('form');
    form.className = 'wood-panel';
    form.innerHTML = `
      <label for="dog-name">Your labrador's name</label>
      <input id="dog-name" name="dog-name" maxlength="16" autocomplete="off" spellcheck="false" />
      <button type="submit">Play</button>
      <p class="hint">WASD walk · E talk · I bag · C craft · Esc close</p>
    `;
    const input = form.querySelector('input');
    if (!(input instanceof HTMLInputElement)) throw new Error('Name field missing.');
    input.value = gameState.dogName;
    this.nameInput = input;

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.play();
    });
    input.addEventListener('keydown', (event) => event.stopPropagation());

    form.style.top = '108px';
    this.nameForm = form;
    const parent = this.game.domContainer;
    if (!parent) throw new Error('DOM container was not created.');
    parent.appendChild(form);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => form.remove());
    this.time.delayedCall(0, () => input.focus({ preventScroll: true }));
  }

  private async addTitleArt(): Promise<void> {
    const bytes = this.cache.binary.get('title-bin') as ArrayBuffer | undefined;
    if (!bytes) return;

    const source = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = prepareTitle(source);
    source.close();
    if (!this.scene.isActive()) return;

    this.installCanvas('title-art', canvas);
    const group = this.add.container(0, 0).setDepth(6);
    const art = this.add.image(0, 0, 'title-art').setOrigin(0, 0).setScale(1);
    art.setPosition(Math.round((VIEW_W - canvas.width) / 2), TITLE_TOP);
    group.add(art);
    this.tweens.add({
      targets: group,
      y: -3,
      duration: 1600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    if (this.nameForm) {
      this.nameForm.style.top = `${Math.round(TITLE_TOP + canvas.height + PANEL_GAP)}px`;
    }
  }

  private installCanvas(key: string, canvas: HTMLCanvasElement): void {
    if (this.textures.exists(key)) this.textures.remove(key);
    this.textures.addCanvas(key, canvas);
    this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  }

  private play(): void {
    if (this.leaving) return;
    this.leaving = true;
    gameState.setDogName(this.nameInput?.value ?? '');
    this.cameras.main.fadeOut(280, 28, 22, 16);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start('village');
    });
  }
}

/**
 * Collapses the enlarged export to one hard pixel per cell, keys out the
 * white matte, then nearest-copies it down to a slightly smaller whole-pixel size.
 */
function prepareTitle(source: ImageBitmap): HTMLCanvasElement {
  const grid = samplePixelGrid(source, TITLE_GRID_W, TITLE_GRID_H);
  clearEdgeWhite(grid);
  return fitInteger(cropAlpha(grid));
}

/** A cell counts as ink only when most of its source pixels are solid. */
const SOLID_SHARE = 0.45;

/** Near-white pixels that connect to the border become transparent. Enclosed highlights stay. */
function clearEdgeWhite(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = image.data;
  const width = canvas.width;
  const height = canvas.height;
  const seen = new Uint8Array(width * height);
  const queue: number[] = [];
  const white = (index: number) => {
    const offset = index * 4;
    return pixels[offset] > 245 && pixels[offset + 1] > 245 && pixels[offset + 2] > 245 && pixels[offset + 3] > 16;
  };
  const open = (index: number) => pixels[index * 4 + 3] < 16 || white(index);

  const consider = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const index = y * width + x;
    if (seen[index] || !open(index)) return;
    seen[index] = 1;
    queue.push(index);
  };

  for (let x = 0; x < width; x += 1) {
    consider(x, 0);
    consider(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    consider(0, y);
    consider(width - 1, y);
  }

  while (queue.length > 0) {
    const index = queue.pop() as number;
    const offset = index * 4;
    pixels[offset + 3] = 0;
    const x = index % width;
    const y = Math.floor(index / width);
    consider(x - 1, y);
    consider(x + 1, y);
    consider(x, y - 1);
    consider(x, y + 1);
  }
  ctx.putImageData(image, 0, 0);
}

function cropAlpha(source: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = source.getContext('2d', { willReadFrequently: true });
  if (!ctx) return source;
  const image = ctx.getImageData(0, 0, source.width, source.height);
  const pixels = image.data;
  let minX = source.width;
  let minY = source.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < source.height; y += 1) {
    for (let x = 0; x < source.width; x += 1) {
      if (pixels[(y * source.width + x) * 4 + 3] < 16) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return source;
  const width = maxX - minX + 1;
  const height = maxY - minY + 1;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const out = canvas.getContext('2d');
  if (!out) return source;
  out.putImageData(ctx.getImageData(minX, minY, width, height), 0, 0);
  return canvas;
}

/**
 * One output pixel per source cell. Soft export pixels are voted into a
 * single opaque color, and faint edge blends become fully transparent.
 */
function samplePixelGrid(source: ImageBitmap, width: number, height: number): HTMLCanvasElement {
  const full = document.createElement('canvas');
  full.width = source.width;
  full.height = source.height;
  const fullCtx = full.getContext('2d', { willReadFrequently: true });
  if (!fullCtx) throw new Error('Could not prepare the logo.');
  fullCtx.imageSmoothingEnabled = false;
  fullCtx.drawImage(source, 0, 0);
  const src = fullCtx.getImageData(0, 0, full.width, full.height).data;
  const blockX = source.width / width;
  const blockY = source.height / height;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not prepare the logo.');
  const out = ctx.createImageData(width, height);
  for (let y = 0; y < height; y += 1) {
    const y0 = Math.floor(y * blockY);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * blockY));
    for (let x = 0; x < width; x += 1) {
      const x0 = Math.floor(x * blockX);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * blockX));
      const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
      let solid = 0;
      const area = (x1 - x0) * (y1 - y0);
      for (let sy = y0; sy < y1; sy += 1) {
        for (let sx = x0; sx < x1; sx += 1) {
          const from = (sy * source.width + sx) * 4;
          if (src[from + 3] < 128) continue;
          solid += 1;
          const key = ((src[from] >> 3) << 16) | ((src[from + 1] >> 3) << 8) | (src[from + 2] >> 3);
          const bucket = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
          bucket.n += 1;
          bucket.r += src[from];
          bucket.g += src[from + 1];
          bucket.b += src[from + 2];
          buckets.set(key, bucket);
        }
      }
      if (solid < area * SOLID_SHARE) continue;
      let best: { n: number; r: number; g: number; b: number } | null = null;
      for (const bucket of buckets.values()) {
        if (!best || bucket.n > best.n) best = bucket;
      }
      if (!best) continue;
      const to = (y * width + x) * 4;
      out.data[to] = Math.round(best.r / best.n);
      out.data[to + 1] = Math.round(best.g / best.n);
      out.data[to + 2] = Math.round(best.b / best.n);
      out.data[to + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

/**
 * Nearest-copy onto a slightly smaller integer canvas. A thin stroke that
 * sits beside the sample point is kept, so the right side of a letter is
 * not skipped. Colors are copied, never blended.
 */
function fitInteger(source: HTMLCanvasElement): HTMLCanvasElement {
  if (source.width <= TITLE_MAX_W && source.height <= TITLE_MAX_H) return source;
  const fit = Math.min(TITLE_MAX_W / source.width, TITLE_MAX_H / source.height);
  const width = Math.max(1, Math.round(source.width * fit));
  const height = Math.max(1, Math.round(source.height * fit));
  const srcCtx = source.getContext('2d');
  if (!srcCtx) throw new Error('Could not prepare the logo.');
  const src = srcCtx.getImageData(0, 0, source.width, source.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not prepare the logo.');
  const out = ctx.createImageData(width, height);
  const pixels = src.data;
  for (let y = 0; y < height; y += 1) {
    const y0 = Math.floor((y * source.height) / height);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * source.height) / height));
    const sy = Math.min(source.height - 1, Math.floor(((y + 0.5) * source.height) / height));
    for (let x = 0; x < width; x += 1) {
      const x0 = Math.floor((x * source.width) / width);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * source.width) / width));
      const sx = Math.min(source.width - 1, Math.floor(((x + 0.5) * source.width) / width));
      let from = (sy * source.width + sx) * 4;
      if (pixels[from + 3] === 0) {
        let best = -1;
        let bestDistance = Number.POSITIVE_INFINITY;
        for (let py = y0; py < y1; py += 1) {
          for (let px = x0; px < x1; px += 1) {
            const index = (py * source.width + px) * 4;
            if (pixels[index + 3] === 0) continue;
            const distance = Math.abs(px - sx) + Math.abs(py - sy);
            if (distance < bestDistance) {
              bestDistance = distance;
              best = index;
            }
          }
        }
        if (best >= 0) from = best;
      }
      const to = (y * width + x) * 4;
      out.data[to] = pixels[from];
      out.data[to + 1] = pixels[from + 1];
      out.data[to + 2] = pixels[from + 2];
      out.data[to + 3] = pixels[from + 3];
    }
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

