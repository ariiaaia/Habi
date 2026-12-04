import Phaser from 'phaser';
import { sound } from '../audio/soundManager';
import { devAfterVillage } from '../dev/devJump';
import { GATHER_NODES, type GatherNode } from '../data/gathering';
import { itemById } from '../data/items';
import { linesFor, NPCS } from '../data/npcs';
import { softenPaths, TILE_SIZE, TILES } from './BootScene';
import { gameState, REQUESTS } from '../state/gameState';
import { BODY_FONT } from '../ui/fonts';
import { ui, type MapDot } from '../ui/uiManager';

const MAP_W = 48;
const MAP_H = 36;
/** A comfortable trot. Fast enough to cross the barangay, slow enough to stop at a prompt. */
const SPEED = 96;

type Dir = 'down' | 'up' | 'left' | 'right';
type Shadow = 'sm' | 'lg' | 'xl' | 'none';

interface Keys {
  W: Phaser.Input.Keyboard.Key;
  A: Phaser.Input.Keyboard.Key;
  S: Phaser.Input.Keyboard.Key;
  D: Phaser.Input.Keyboard.Key;
  E: Phaser.Input.Keyboard.Key;
  I: Phaser.Input.Keyboard.Key;
  C: Phaser.Input.Keyboard.Key;
  ESC: Phaser.Input.Keyboard.Key;
  SPACE: Phaser.Input.Keyboard.Key;
}

interface Interactable {
  x: number;
  y: number;
  range: number;
  label: string;
  prompt?: () => string;
  alive: () => boolean;
  use: () => void;
}

interface Spark {
  sprite: Phaser.GameObjects.Image;
  baseY: number;
  phase: number;
}

interface Critter {
  sprite: Phaser.GameObjects.Sprite;
  phase: number;
}

interface Dot extends MapDot {
  alive: () => boolean;
}

interface Mote {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  phase: number;
  speed: number;
}

interface Ripple {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  phase: number;
  fall: boolean;
}

/**
 * Top-down Barangay Malaya.
 * Tile numbers below are map coordinates, not pixels.
 */
export class VillageScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private playerShadow!: Phaser.GameObjects.Image;
  private heldIcon!: Phaser.GameObjects.Image;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Keys;
  private facing: Dir = 'down';
  private lastStep = 0;
  private interactables: Interactable[] = [];
  private sparks: Spark[] = [];
  private gatherSprites: { id: string; sprite: Phaser.GameObjects.Sprite; spark: Phaser.GameObjects.Image }[] = [];
  private critters: Critter[] = [];
  private motes: Mote[] = [];
  private ripples: Ripple[] = [];
  private glows: Phaser.GameObjects.Image[] = [];
  private fireflies: Mote[] = [];
  private mapDots: Dot[] = [];
  private terrain!: HTMLCanvasElement;
  private sky!: Phaser.GameObjects.Graphics;
  private comfortSprites: { sprite: Phaser.GameObjects.Sprite; show: () => boolean }[] = [];
  private snoozing = false;
  private sleepMarks: Phaser.GameObjects.Text[] = [];
  private lastStrain = 0;
  private stillSince = 0;
  private sitting = false;
  private inputGate = 0;
  private lastDrift = 0;

  private armInputGate = (): void => {
    this.inputGate = this.time.now + 280;
    this.input.keyboard?.resetKeys();
  };

  constructor() {
    super('village');
  }

  create(): void {
    this.interactables = [];
    this.sparks = [];
    this.critters = [];
    this.motes = [];
    this.ripples = [];
    this.glows = [];
    this.fireflies = [];
    this.mapDots = [];
    this.comfortSprites = [];
    this.snoozing = false;
    this.sleepMarks = [];
    this.lastStrain = 0;
    this.sitting = false;
    this.stillSince = this.time.now;
    this.inputGate = 0;
    this.lastDrift = 0;

    const grid = buildMap();
    this.terrain = terrainOf(grid);
    this.sky = this.add.graphics().setScrollFactor(0).setDepth(20000);
    const map = this.make.tilemap({
      data: grid,
      tileWidth: TILE_SIZE,
      tileHeight: TILE_SIZE,
    });
    const tiles = map.addTilesetImage('tiles', 'tiles', TILE_SIZE, TILE_SIZE, 0, 0, 0);
    if (!tiles) throw new Error('Tileset was not generated in BootScene.');

    const ground = map.createLayer(0, tiles, 0, 0);
    if (!ground) throw new Error('Could not create the village layer.');
    ground.setDepth(0);
    ground.setCollision([TILES.water, TILES.waterAlt]);

    const waterTiles: Phaser.Tilemaps.Tile[] = [];
    ground.forEachTile((tile) => {
      if (tile.index === TILES.water) waterTiles.push(tile);
    });
    this.time.addEvent({
      delay: 520,
      loop: true,
      callback: () => {
        const next = waterTiles[0]?.index === TILES.water ? TILES.waterAlt : TILES.water;
        for (const tile of waterTiles) tile.index = next;
      },
    });

    this.walls = this.physics.add.staticGroup();
    this.placeVillage(grid);
    this.spawnLife(waterTiles);

    const spawnTile = nearestPath(grid, 22, 20);
    const spawn = feet(spawnTile.x, spawnTile.y);
    this.player = this.physics.add.sprite(spawn.x, spawn.y, 'lab-down-0');
    this.player.setOrigin(0.5, 1);
    // BootScene fits the 32px drawing to 20px, about waist-high next to 24px villagers.
    this.player.setScale(1);
    this.player.setCollideWorldBounds(true);
    this.player.setDepth(spawn.y);
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setSize(10, 6);
    body.setOffset(5, 14);
    this.playerShadow = this.add.image(spawn.x, spawn.y - 1, 'shadow-sm').setOrigin(0.5, 0.5);
    this.heldIcon = this.add.image(spawn.x, spawn.y - 28, 'icon-walis').setOrigin(0.5, 0.5).setVisible(false);
    this.heldIcon.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.cameras.main.fadeIn(320, 28, 22, 16);
    ui.start();

    this.physics.add.collider(this.player, ground);
    this.physics.add.collider(this.player, this.walls);

    this.cameras.main.setBounds(0, 0, MAP_W * TILE_SIZE, MAP_H * TILE_SIZE);
    this.cameras.main.startFollow(this.player, true, 0.18, 0.18);
    this.cameras.main.setDeadzone(24, 16);
    this.cameras.main.roundPixels = true;
    this.physics.world.setBounds(0, 0, MAP_W * TILE_SIZE, MAP_H * TILE_SIZE);

    const keyboard = this.input.keyboard;
    if (!keyboard) throw new Error('Keyboard input is unavailable.');
    this.cursors = keyboard.createCursorKeys();
    this.keys = keyboard.addKeys('W,A,S,D,E,I,C,ESC,SPACE') as Keys;
    keyboard.addCapture(['UP', 'DOWN', 'LEFT', 'RIGHT', 'SPACE', 'W', 'A', 'S', 'D']);

    sound.playCalm();
    this.events.off(Phaser.Scenes.Events.RESUME, this.armInputGate, this);
    this.events.on(Phaser.Scenes.Events.RESUME, this.armInputGate, this);
    ui.onRestart = () => {
      this.stopCutscene();
      ui.dismissAll();
      gameState.reset();
      sound.playCalm();
      if (this.scene.isPaused()) this.scene.resume();
      this.scene.restart();
    };
    ui.onReturnToTitle = () => {
      this.stopCutscene();
      if (this.scene.isPaused()) this.scene.resume();
      ui.returnToTitle();
      gameState.reset();
      sound.playCalm();
      this.scene.start('title');
    };
    if (import.meta.env.DEV) devAfterVillage(this);
  }

  private stopCutscene(): void {
    if (this.scene.isActive('cutscene') || this.scene.isPaused('cutscene')) this.scene.stop('cutscene');
    if (this.scene.isActive('minigame') || this.scene.isPaused('minigame')) this.scene.stop('minigame');
    document.body.classList.remove('cutscene', 'minigame');
  }

  update(time: number): void {
    this.reapNodes();
    if (time < this.inputGate) {
      this.input.keyboard?.resetKeys();
      this.stopFeet();
      this.followDog();
      this.drift(time);
      ui.setPrompt(null);
      return;
    }

    const useDown = Phaser.Input.Keyboard.JustDown(this.keys.E);
    const spaceDown = Phaser.Input.Keyboard.JustDown(this.keys.SPACE);

    const escDown = Phaser.Input.Keyboard.JustDown(this.keys.ESC);
    if (escDown && ui.isStarted()) {
      ui.closePanels();
    } else if (ui.isDialogueOpen() && (useDown || spaceDown)) {
      ui.advanceDialogue();
    } else if (ui.isStarted() && !ui.isDialogueOpen()) {
      if (Phaser.Input.Keyboard.JustDown(this.keys.I)) ui.toggleInventory();
      if (Phaser.Input.Keyboard.JustDown(this.keys.C)) ui.toggleCrafting();
    }

    const locked = !ui.isStarted() || ui.isOverlayOpen() || this.snoozing;
    if (locked) this.stopFeet();
    else this.walk(time);

    if (!locked && useDown) this.tryInteract();

    this.followDog();
    if (this.snoozing) {
      this.player.setTexture('lab-sit-sleep');
      this.player.setFlipX(false);
    }

    for (const spark of this.sparks) {
      spark.sprite.y = Math.round(spark.baseY + Math.sin(time / 220 + spark.phase) * 2);
    }
    for (const critter of this.critters) {
      const frame = Math.floor(time / 280 + critter.phase) % 2;
      critter.sprite.setTexture(frame === 0 ? 'chicken-0' : 'chicken-1');
    }

    this.drift(time, !locked);
    ui.setPrompt(locked ? null : this.nearestPrompt());
  }

  private followDog(): void {
    this.player.setDepth(this.player.y);
    this.playerShadow.setPosition(Math.round(this.player.x), Math.round(this.player.y) - 2);
    this.playerShadow.setDepth(this.player.y - 0.5);
    const held = gameState.heldId;
    const key = held ? `icon-${held}` : '';
    if (held && gameState.count(held) > 0 && this.textures.exists(key)) {
      const bob = Math.round(Math.sin(this.time.now / 280) * 2);
      this.heldIcon.setTexture(key);
      this.heldIcon.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      this.heldIcon.setVisible(true);
      this.heldIcon.setPosition(Math.round(this.player.x), Math.round(this.player.y - 28 + bob));
      this.heldIcon.setDepth(this.player.y + 1);
    } else {
      this.heldIcon.setVisible(false);
    }
  }

  private reapNodes(): void {
    for (const node of this.gatherSprites) {
      if (!gameState.gathered.has(node.id) || !node.sprite.active) continue;
      node.sprite.destroy();
      node.spark.destroy();
      this.sparks = this.sparks.filter((entry) => entry.sprite !== node.spark);
    }
    this.gatherSprites = this.gatherSprites.filter((node) => node.sprite.active);
  }

  private drawSky(): void {
    const tint = gameState.skyTint();
    this.sky.clear();
    if (tint.alpha <= 0) return;
    this.sky.fillStyle(tint.color, tint.alpha);
    this.sky.fillRect(0, 0, 320, 180);
  }

  private mark(x: number, y: number, kind: MapDot['kind'], alive: () => boolean): void {
    this.mapDots.push({ x, y, kind, alive });
  }

  /**
   * Spots sit in the open parts of the starting view, off the road
   * and off villager feet, so a walk never gets stuck on them.
   */
  private placeComfort(): void {
    this.foodSpot(14, 22, 'Eat', 'The bowl smells good, and you are already full.', 'A happy mouthful from Ate Luz’s yard.');
    this.foodSpot(29, 16, 'Eat', 'The snack can wait. You are full.', 'A sweet bite from the path by Kuya Jun.');
    this.restSpot('mat', 16, 15, 'Rest', () => true);
    this.restSpot('mat', 22, 25, 'Rest', () => true);
    this.restSpot('mat', 28, 22, 'Rest', () => true);
    this.restSpot('basket', 24, 24, 'Rest', () => gameState.crafted.has('banig'));
    this.restSpot('bed', 33, 24, 'Rest', () => gameState.craftsDone());
  }

  private foodSpot(tx: number, ty: number, label: string, full: string, bite: string): void {
    this.prop('bowl', tx, ty, 'none');
    this.mark(tx, ty, 'food', () => true);
    const spot = feet(tx, ty);
    this.interactables.push({
      x: spot.x,
      y: spot.y,
      range: 40,
      label,
      alive: () => true,
      use: () => {
        if (gameState.hunger > 92) {
          ui.toast(full);
          return;
        }
        gameState.eat();
        sound.crunch();
        this.hearts(spot.x, spot.y - 12);
        ui.toast(bite);
      },
    });
  }

  private restSpot(key: string, tx: number, ty: number, label: string, show: () => boolean): void {
    const sprite = this.prop(key, tx, ty, 'none');
    sprite.setVisible(show());
    this.comfortSprites.push({ sprite, show });
    this.mark(tx, ty, 'rest', show);
    const spot = feet(tx, ty);
    this.interactables.push({
      x: spot.x,
      y: spot.y,
      range: 40,
      label,
      alive: show,
      use: () => this.snooze(),
    });
  }

  /** The five-second nap. Mats use it, and the dev jump can open it directly. */
  startSleep(): void {
    this.snooze();
  }

  private snooze(): void {
    if (this.snoozing) return;
    this.snoozing = true;
    this.stopFeet();
    this.player.setTexture('lab-sit-sleep');
    this.player.setFlipX(false);
    this.spawnZzz();
    const puff = this.time.addEvent({
      delay: 700,
      repeat: 6,
      callback: () => this.spawnZzz(),
    });
    this.time.delayedCall(5000, () => {
      puff.remove(false);
      this.clearZzz();
      gameState.rest();
      ui.toast('You wake to a warm morning.');
      sound.yip();
      this.snoozing = false;
      this.stopFeet();
    });
  }

  private spawnZzz(): void {
    if (!this.snoozing) return;
    const text = this.add
      .text(Math.round(this.player.x + 10), Math.round(this.player.y - 24), 'zzz', {
        fontFamily: BODY_FONT,
        fontSize: '16px',
        color: '#ffffff',
        resolution: 1,
        strokeThickness: 0,
      })
      .setOrigin(0.5, 1)
      .setDepth(this.player.y + 2);
    text.setPadding(0);
    text.setShadow(0, 0, '#000000', 0, false, false);
    if (text.context) text.context.imageSmoothingEnabled = false;
    text.updateText();
    text.texture?.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.sleepMarks.push(text);
    this.tweens.add({
      targets: text,
      y: Math.round(text.y - 22),
      alpha: 0,
      duration: 1400,
      onUpdate: () => text.setPosition(Math.round(text.x), Math.round(text.y)),
      onComplete: () => {
        text.destroy();
        this.sleepMarks = this.sleepMarks.filter((mark) => mark !== text);
      },
    });
  }

  private clearZzz(): void {
    for (const mark of this.sleepMarks) mark.destroy();
    this.sleepMarks = [];
  }

  private hearts(x: number, y: number): void {
    for (let i = 0; i < 4; i += 1) {
      const heart = this.add
        .image(Math.round(x + (i - 1) * 5), Math.round(y), 'spark')
        .setDepth(9000)
        .setTint(0xc4553a);
      this.tweens.add({
        targets: heart,
        y: Math.round(y - 18),
        alpha: 0,
        duration: 480,
        delay: i * 40,
        onUpdate: () => heart.setPosition(Math.round(heart.x), Math.round(heart.y)),
        onComplete: () => heart.destroy(),
      });
    }
  }

  /** Golden motes, creek sparkles, and a short cascade along the river. */
  private spawnLife(waterTiles: Phaser.Tilemaps.Tile[]): void {
    const width = MAP_W * TILE_SIZE;
    const height = MAP_H * TILE_SIZE;
    for (let i = 0; i < 18; i += 1) {
      const x = 16 + Math.random() * (width - 32);
      const y = 16 + Math.random() * (height - 32);
      const sprite = this.add
        .image(x, y, i % 3 === 0 ? 'spark' : 'mote')
        .setDepth(i % 2 === 0 ? y : 9000)
        .setAlpha(0.45);
      this.motes.push({ sprite, x, y, phase: Math.random() * Math.PI * 2, speed: 8 + Math.random() * 10 });
    }

    for (let i = 0; i < 8; i += 1) {
      const x = 48 + Math.random() * (width - 96);
      const y = 48 + Math.random() * (height - 96);
      const sprite = this.add.image(x, y, 'spark').setTint(0xfff6a8).setDepth(9500).setVisible(false);
      this.fireflies.push({ sprite, x, y, phase: Math.random() * 6, speed: 6 });
    }

    const points = waterTiles.map((tile) => ({
      x: tile.pixelX + 8,
      y: tile.pixelY + 6,
      tx: tile.x,
      ty: tile.y,
    }));
    for (let i = 0; i < points.length; i += 5) {
      const point = points[i];
      if (!point) continue;
      const sprite = this.add.image(point.x, point.y, 'spark').setTint(0xd5f4ff).setDepth(2).setAlpha(0.7);
      this.ripples.push({ sprite, x: point.x, y: point.y, phase: i, fall: false });
    }
    for (const point of points) {
      if (point.ty < 6 || point.ty > 14) continue;
      if (Math.abs(point.tx - riverCenter(point.ty)) > 1.2) continue;
      const sprite = this.add.image(point.x, point.y, 'spark').setTint(0xf7fbff).setDepth(3).setAlpha(0.85);
      this.ripples.push({ sprite, x: point.x, y: point.y, phase: point.y * 8, fall: true });
    }
  }

  private drift(time: number, live = false): void {
    const delta = this.lastDrift === 0 ? 16 : Math.min(40, time - this.lastDrift);
    this.lastDrift = time;
    const step = delta / 1000;
    if (live && !this.snoozing) {
      const body = this.player.body as Phaser.Physics.Arcade.Body;
      gameState.tickWorld(delta, body.velocity.lengthSq() > 4);
      const cue = gameState.noteNeeds() ?? gameState.noteHealth();
      if (cue) ui.toast(cue);
      if (gameState.healthDropping && time - this.lastStrain > 2000) {
        this.lastStrain = time;
        sound.strain();
      }
    }
    ui.syncVitals();
    this.drawSky();
    for (const entry of this.comfortSprites) entry.sprite.setVisible(entry.show());
    if (ui.isStarted() && this.terrain) {
      ui.paintMap(
        this.terrain,
        this.player.x / TILE_SIZE,
        this.player.y / TILE_SIZE - 1,
        this.mapDots.filter((dot) => dot.alive()),
      );
    }
    const height = MAP_H * TILE_SIZE;
    const width = MAP_W * TILE_SIZE;

    for (const mote of this.motes) {
      mote.x += Math.sin(time / 1400 + mote.phase) * 8 * step;
      mote.y -= mote.speed * step;
      if (mote.y < -6) {
        mote.y = height + 4;
        mote.x = 16 + Math.random() * (width - 32);
      }
      mote.sprite.setPosition(Math.round(mote.x), Math.round(mote.y));
      mote.sprite.setAlpha(0.25 + (Math.sin(time / 380 + mote.phase) * 0.5 + 0.5) * 0.55);
    }

    const night = gameState.phaseIndex() === 3;
    const parol = gameState.crafted.has('parol');
    for (const glow of this.glows) {
      const pulse = Math.sin(time / 680 + glow.x * 0.02) * 0.5 + 0.5;
      const base = night ? (parol ? 0.72 : 0.5) : 0.22;
      glow.setAlpha(base + pulse * (night ? 0.28 : 0.2));
    }
    for (const fly of this.fireflies) {
      fly.sprite.setVisible(night);
      if (!night) continue;
      fly.x += Math.sin(time / 500 + fly.phase) * 10 * step;
      fly.y += Math.cos(time / 700 + fly.phase) * 6 * step;
      fly.sprite.setPosition(Math.round(fly.x), Math.round(fly.y));
      fly.sprite.setAlpha(0.45 + (Math.sin(time / 180 + fly.phase) * 0.5 + 0.5) * 0.55);
    }

    for (const ripple of this.ripples) {
      if (ripple.fall) {
        const span = 22;
        const t = (time / 18 + ripple.phase) % span;
        ripple.sprite.setPosition(Math.round(ripple.x), Math.round(ripple.y + t));
        ripple.sprite.setAlpha(0.9 * (1 - t / span));
      } else {
        const twinkle = Math.sin(time / 240 + ripple.phase);
        ripple.sprite.setAlpha(twinkle > 0.15 ? 0.85 : 0.12);
        ripple.sprite.y = Math.round(ripple.y + Math.sin(time / 300 + ripple.phase));
      }
    }
  }

  private placeVillage(grid: number[][]): void {
    const taken = new Set<string>();
    const key = (x: number, y: number) => `${x},${y}`;
    const claim = (x: number, y: number) => taken.add(key(x, y));
    const grassAt = (x: number, y: number) => isGrass(grid[y]?.[x]) && !taken.has(key(x, y));
    const sandAt = (x: number, y: number) => grid[y]?.[x] === TILES.sand && !taken.has(key(x, y));

    const drop = (
      texture: string,
      x: number,
      y: number,
      shadow: Shadow,
      wall?: { w: number; h: number },
      needsGrass = true,
      radius = 0,
    ) => {
      if (needsGrass && !grassAt(x, y)) return;
      for (let dy = -radius; dy <= radius; dy += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) claim(x + dx, y + dy);
      }
      this.prop(texture, x, y, shadow, wall);
    };

    this.prop('chapel', 20, 14, 'xl', { w: 28, h: 12 });
    this.prop('well', 23, 16, 'sm', { w: 16, h: 10 });
    for (let dy = -2; dy <= 1; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        claim(20 + dx, 14 + dy);
        claim(23 + dx, 16 + dy);
      }
    }
    this.prop('bench', 17, 17, 'none');
    this.prop('bench', 26, 16, 'none');

    drop('house', 3, 15, 'xl', { w: 36, h: 12 }, true, 2);
    drop('house', 8, 15, 'xl', { w: 36, h: 12 }, true, 2);
    drop('store', 33, 17, 'xl', { w: 44, h: 12 }, true, 2);
    drop('house', 5, 26, 'xl', { w: 36, h: 12 }, true, 2);
    drop('house', 14, 27, 'xl', { w: 36, h: 12 }, true, 2);
    drop('house', 28, 27, 'xl', { w: 36, h: 12 }, true, 2);
    this.prop('carabao', 8, 3, 'lg', { w: 22, h: 8 });

    for (const [x, y] of [
      [4, 16],
      [10, 16],
      [6, 27],
      [30, 28],
    ] as const) {
      const tile = grid[y]?.[x];
      if (tile === TILES.water || tile === TILES.waterAlt) continue;
      this.prop('banga', x, y, 'none');
    }
    drop('laundry', 11, 24, 'none');
    if (grid[18]?.[13] !== TILES.water && grid[18]?.[13] !== TILES.waterAlt) {
      this.prop('loom', 13, 18, 'sm', { w: 12, h: 8 });
    }

    for (const x of [2, 6, 12, 18, 26, 31, 37]) {
      const north = grassBeside(grid, x, -1, taken);
      const south = grassBeside(grid, x, 1, taken);
      if (north !== null) drop('lamp', x, north, 'none');
      else if (south !== null) drop('lamp', x, south, 'none');
    }

    const trees: Array<[string, number, number]> = [
      ['palm', 1, 11],
      ['palm', 1, 21],
      ['palm', 1, 33],
      ['palm', 46, 10],
      ['palm', 46, 20],
      ['palm', 46, 31],
      ['mango', 16, 11],
      ['mango', 26, 11],
      ['mango', 11, 22],
      ['mango', 20, 31],
      ['mango', 35, 24],
      ['acacia', 18, 24],
      ['acacia', 24, 32],
      ['acacia', 37, 12],
      ['acacia', 6, 32],
      ['banana', 2, 17],
      ['banana', 30, 22],
      ['banana', 12, 31],
    ];
    for (const [texture, x, y] of trees) {
      const trunk = texture === 'banana' ? undefined : { w: 8, h: 6 };
      drop(texture, x, y, 'lg', trunk, true, 1);
    }

    for (let y = 2; y < MAP_H - 1; y += 2) {
      const bank = Math.round(riverCenter(y) + 3.4);
      drop('palm', bank, y, 'lg', { w: 8, h: 6 });
      drop('bush', bank - 2, y, 'sm');
    }

    const bushes: Array<[number, number]> = [
      [2, 8],
      [6, 11],
      [11, 12],
      [14, 22],
      [7, 22],
      [22, 22],
      [4, 30],
      [9, 33],
      [16, 33],
      [27, 31],
      [32, 30],
      [36, 20],
      [39, 16],
      [30, 12],
      [21, 9],
      [25, 23],
      [13, 29],
      [19, 28],
    ];
    for (const [x, y] of bushes) drop('bush', x, y, 'sm');

    for (const [x, y] of [
      [9, 24],
      [11, 24],
      [12, 24],
      [9, 29],
      [10, 29],
      [11, 29],
      [12, 29],
    ] as const) {
      if (!grassAt(x, y)) continue;
      claim(x, y);
      this.prop('fence', x, y, 'none', { w: 12, h: 4 });
    }

    for (const npc of NPCS) {
      this.prop(`npc-${npc.id}`, npc.x, npc.y, 'sm', { w: 10, h: 8 });
      const request = REQUESTS.find((entry) => entry.npcId === npc.id);
      this.mark(npc.x, npc.y, 'ask', () => Boolean(request) && !gameState.delivered.has(request?.craftId ?? ''));
      this.mark(npc.x, npc.y, 'villager', () => !request || gameState.delivered.has(request.craftId));
      const spot = feet(npc.x, npc.y);
      this.interactables.push({
        x: spot.x,
        y: spot.y,
        range: 48,
        label: `Talk to ${npc.name}`,
        prompt: () => {
          if (request && gameState.heldId === request.craftId && !gameState.delivered.has(request.craftId)) {
            return `Deliver ${request.item}`;
          }
          return `Talk to ${npc.name}`;
        },
        alive: () => true,
        use: () => {
          if (request && gameState.tryDeliver(request.craftId)) {
            gameState.markTalked(npc.id);
            const count = gameState.treats.size;
            sound.yip();
            ui.toast(`Special treat ${count}/4.`);
            ui.showDialogue(
              npc.name,
              npc.role,
              count >= 4
                ? [`You brought ${request.item}. It is just what I needed.`, 'Four treats. The name collar can be made now.']
                : [`You brought ${request.item}. It is just what I needed.`, `A special treat, for the walk. That is ${count} of 4.`],
              npc.id,
            );
            return;
          }
          if (request && gameState.crafted.has(request.craftId) && !gameState.delivered.has(request.craftId)) {
            gameState.markTalked(npc.id);
            ui.showDialogue(
              npc.name,
              npc.role,
              [`I still need ${request.item}.`, 'Hold it on the hotbar and walk it back to me.'],
              npc.id,
            );
            return;
          }
          if (npc.gift && gameState.giveGift(npc.gift.flag, npc.gift.itemId, npc.gift.qty)) {
            ui.toast(npc.gift.toast);
          }
          if (npc.id === 'mang-tomas') {
            gameState.nibble();
            sound.crunch();
            ui.toast('Mang Tomas slips you a warm bite.');
          }
          gameState.markTalked(npc.id);
          ui.showDialogue(npc.name, npc.role, linesFor(npc), npc.id);
        },
      });
    }

    this.flavor(23, 16, 36, 'Look at the well', 'The well', 'Stone and rain', [
      'The water is cold and tastes faintly of iron and leaves.',
    ]);
    this.flavor(8, 3, 40, 'Look at the carabao', 'Carabao', 'In the palay', [
      'A long blink. A tail swing. You are not interesting enough to stand up for.',
    ]);

    for (const node of GATHER_NODES) {
      const spot = findTile(
        grid,
        node.sand ? (tile) => tile === TILES.sand : isGrass,
        node.preferX,
        node.preferY,
        taken,
      );
      if (!spot) continue;
      claim(spot.x, spot.y);
      this.gatherNode(node, spot.x, spot.y);
    }

    const foliage = ['mango', 'acacia', 'palm', 'bush', 'banana', 'bush'] as const;
    let planted = 0;
    for (let y = 1; y < MAP_H - 1; y += 1) {
      for (let x = 1; x < MAP_W - 1; x += 1) {
        if (!meadow(grid, x, y, taken)) continue;
        if (hash(x, y) % 6 !== 0) continue;
        const texture = foliage[planted % foliage.length] ?? 'bush';
        const trunk = texture === 'bush' || texture === 'banana' ? undefined : { w: 8, h: 6 };
        drop(texture, x, y, texture === 'bush' ? 'sm' : 'lg', trunk, true, texture === 'bush' ? 0 : 1);
        planted += 1;
      }
    }

    for (let y = 2; y < MAP_H - 1; y += 3) {
      for (let x = 1; x < MAP_W - 1; x += 1) {
        if (grid[y]?.[x] !== TILES.sand || taken.has(`${x},${y}`)) continue;
        if ((x + y) % 4 !== 0) continue;
        claim(x, y);
        this.prop('palm', x, y, 'lg', { w: 6, h: 4 });
        break;
      }
    }

    for (let y = 1; y < MAP_H - 1; y += 1) {
      for (let x = 1; x < MAP_W - 1; x += 1) {
        if (!sandAt(x, y)) continue;
        if ((x * 3 + y * 5) % 3 !== 0) continue;
        claim(x, y);
        this.prop('reeds', x, y, 'none');
      }
    }

    this.placeComfort();

    for (const [x, y, phase] of [
      [7, 23, 0.2],
      [12, 24, 1.1],
      [22, 28, 1.8],
      [31, 23, 2.4],
    ] as const) {
      if (!grassAt(x, y)) continue;
      claim(x, y);
      const spot = feet(x, y);
      const sprite = this.add.sprite(spot.x, spot.y, 'chicken-0').setOrigin(0.5, 1).setDepth(spot.y);
      this.add.image(spot.x, spot.y - 1, 'shadow-sm').setOrigin(0.5, 0.5).setDepth(spot.y - 0.5);
      this.critters.push({ sprite, phase });
    }
  }

  private prop(
    key: string,
    tileX: number,
    tileY: number,
    shadow: Shadow,
    wall?: { w: number; h: number },
  ): Phaser.GameObjects.Sprite {
    const spot = feet(tileX, tileY);
    const sprite = this.add.sprite(spot.x, spot.y, key).setOrigin(0.5, 1).setDepth(spot.y);
    if (shadow !== 'none') {
      const shadowKey = shadow === 'xl' ? 'shadow-xl' : shadow === 'lg' ? 'shadow-lg' : 'shadow-sm';
      this.add.image(spot.x, spot.y - 2, shadowKey).setOrigin(0.5, 0.5).setDepth(spot.y - 0.5);
    }
    if (wall) this.addWall(spot.x, spot.y, wall.w, wall.h);
    if (key === 'house' || key === 'store' || key === 'chapel' || key === 'lamp') {
      const lift = key === 'lamp' ? 22 : key === 'chapel' ? 40 : key === 'house' ? 32 : 26;
      const glow = this.add
        .image(spot.x + (key === 'house' ? 8 : 0), spot.y - lift, 'glow')
        .setOrigin(0.5, 0.5)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(spot.y + 0.2)
        .setAlpha(0.34)
        .setScale(key === 'lamp' ? 1 : 2);
      this.glows.push(glow);
    }
    return sprite;
  }

  private addWall(x: number, feetY: number, w: number, h: number): void {
    const wall = this.walls.create(x, feetY - h / 2, 'pixel') as Phaser.Physics.Arcade.Sprite;
    wall.setDisplaySize(w, h);
    wall.setVisible(false);
    wall.refreshBody();
  }

  private gatherNode(node: GatherNode, tileX: number, tileY: number): void {
    if (gameState.gathered.has(node.nodeId)) return;
    const sprite = this.prop(node.texture, tileX, tileY, 'sm');
    sprite.setTint(node.tint);
    const spark = this.add.image(Math.round(sprite.x), Math.round(sprite.y) - 18, 'spark').setDepth(sprite.y + 1);
    this.sparks.push({ sprite: spark, baseY: Math.round(sprite.y) - 18, phase: tileX });
    this.gatherSprites.push({ id: node.nodeId, sprite, spark });
    this.mark(tileX, tileY, 'node', () => !gameState.gathered.has(node.nodeId));
    const name = itemById(node.itemId)?.name ?? node.itemId;
    const spot = feet(tileX, tileY);
    this.interactables.push({
      x: spot.x,
      y: spot.y,
      range: 44,
      label: `Gather ${name} · LV. ${node.level}`,
      alive: () => !gameState.gathered.has(node.nodeId),
      use: () => {
        ui.openMinigame({
          nodeId: node.nodeId,
          itemId: node.itemId,
          kind: node.kind,
          level: node.level,
          title: name,
          qty: node.qty,
        });
      },
    });
  }

  private flavor(tileX: number, tileY: number, range: number, label: string, name: string, role: string, lines: string[]): void {
    const spot = feet(tileX, tileY);
    this.interactables.push({
      x: spot.x,
      y: spot.y,
      range,
      label,
      alive: () => true,
      use: () => ui.showDialogue(name, role, lines),
    });
  }

  private walk(time: number): void {
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    let vx = 0;
    let vy = 0;
    if (this.cursors.left.isDown || this.keys.A.isDown) vx -= 1;
    if (this.cursors.right.isDown || this.keys.D.isDown) vx += 1;
    if (this.cursors.up.isDown || this.keys.W.isDown) vy -= 1;
    if (this.cursors.down.isDown || this.keys.S.isDown) vy += 1;

    if (vx !== 0 && vy !== 0) {
      vx *= Math.SQRT1_2;
      vy *= Math.SQRT1_2;
    }
    const pace = gameState.health <= 0 ? 0.45 : 1;
    body.setVelocity(vx * SPEED * pace, vy * SPEED * pace);

    if (vx !== 0 || vy !== 0) {
      if (Math.abs(vx) > Math.abs(vy)) this.facing = vx > 0 ? 'right' : 'left';
      else this.facing = vy > 0 ? 'down' : 'up';
    }

    const moving = vx !== 0 || vy !== 0;
    if (moving) {
      this.stillSince = time;
      this.sitting = false;
    } else if (time - this.stillSince > 2000) {
      this.sitting = true;
    }
    if (moving && time - this.lastStep > 320) {
      this.lastStep = time;
      sound.step();
    }
    if (this.sitting) {
      this.player.setTexture(`lab-sit-${Math.floor(time / 280) % 2}`);
      this.player.setFlipX(false);
      return;
    }
    const frame = moving ? 2 + (Math.floor(time / 150) % 2) : Math.floor(time / 520) % 2;
    const pose = this.facing === 'left' || this.facing === 'right' ? 'side' : this.facing;
    this.player.setTexture(`lab-${pose}-${frame}`);
    this.player.setFlipX(this.facing === 'left');
  }

  private stopFeet(): void {
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(0, 0);
    this.sitting = false;
    this.stillSince = this.time.now;
    const pose = this.facing === 'left' || this.facing === 'right' ? 'side' : this.facing;
    this.player.setTexture(`lab-${pose}-0`);
    this.player.setFlipX(this.facing === 'left');
  }

  private tryInteract(): void {
    const nearest = this.nearest();
    nearest?.use();
  }

  private nearestPrompt(): string | null {
    const item = this.nearest();
    if (!item) return null;
    return item.prompt ? item.prompt() : item.label;
  }

  private nearest(): Interactable | null {
    let best: Interactable | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const item of this.interactables) {
      if (!item.alive()) continue;
      const dx = item.x - this.player.x;
      const dy = item.y - this.player.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= item.range && distance < bestDistance) {
        best = item;
        bestDistance = distance;
      }
    }
    return best;
  }
}

function feet(tileX: number, tileY: number): { x: number; y: number } {
  return { x: tileX * TILE_SIZE + TILE_SIZE / 2, y: (tileY + 1) * TILE_SIZE };
}

function roadY(x: number): number {
  return 19.5 + Math.sin(x / 3.4) * 2.15 + Math.sin(x / 1.7) * 0.35;
}

function riverCenter(y: number): number {
  return 42 + Math.sin(y / 4.6) * 2.2;
}

function terrainOf(grid: number[][]): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = MAP_W;
  canvas.height = MAP_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) {
      ctx.fillStyle = tileColor(grid[y]?.[x] ?? TILES.grass);
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

function tileColor(index: number): string {
  if (index === TILES.water || index === TILES.waterAlt) return '#3a7ca5';
  if (index === TILES.sand) return '#e6d3a3';
  if (index === TILES.rice) return '#c7b15a';
  if (index === TILES.plaza || (index >= 57 && index < 105)) return '#d7c4a3';
  if (index === TILES.bridge) return '#8a6230';
  if (index === TILES.dirt || (index >= 9 && index < 57)) return '#c4a574';
  if (index === TILES.flower) return '#7dae45';
  return '#4e8c38';
}

function buildMap(): number[][] {
  const grid: number[][] = [];
  for (let y = 0; y < MAP_H; y += 1) {
    const row: number[] = [];
    for (let x = 0; x < MAP_W; x += 1) {
      const n = hash(x, y);
      if (n % 11 === 0) row.push(TILES.flower);
      else row.push(n % 4 === 0 ? TILES.grass2 : TILES.grass);
    }
    grid.push(row);
  }

  for (let y = 0; y < MAP_H; y += 1) {
    const center = riverCenter(y);
    for (let x = 0; x < MAP_W; x += 1) {
      const distance = Math.abs(x - center);
      if (distance < 1.25) grid[y][x] = TILES.water;
      else if (distance < 2.15) grid[y][x] = TILES.sand;
    }
  }

  for (let y = 1; y <= 8; y += 1) {
    for (let x = 2; x <= 36; x += 1) {
      const tile = grid[y][x];
      if (tile === TILES.water || tile === TILES.sand) continue;
      grid[y][x] = TILES.rice;
    }
  }

  for (let y = 0; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) {
      const dx = (x - 21) / 6.2;
      const dy = (y - 15.5) / 3.4;
      if (dx * dx + dy * dy > 1) continue;
      if (grid[y][x] === TILES.water) continue;
      grid[y][x] = TILES.plaza;
    }
  }

  strokePath(grid, (t) => [t, roadY(t)], 0, MAP_W - 1, 1.45, 2.6);
  strokePath(grid, (t) => [21.5 + Math.sin(t / 3.1) * 2.1, t], 17, 34, 1.05);
  strokePath(grid, (t) => [t, 30.2 + Math.sin(t / 2.6) * 0.85], 1, 22, 0.95);
  strokePath(grid, (t) => [13.2 + Math.sin(t / 2.4) * 0.85, t], 1, 16, 0.9);
  strokePath(grid, (t) => [riverCenter(t) + 3.4, t], 5, 33, 0.7);
  softenPaths(grid);

  return grid;
}

/** Paints a curving path. Water under the brush becomes bridge planks. */
function strokePath(
  grid: number[][],
  at: (t: number) => [number, number],
  from: number,
  to: number,
  radius: number,
  waterRadius = radius,
): void {
  const step = 0.28;
  const reach = Math.ceil(Math.max(radius, waterRadius));
  for (let t = from; t <= to; t += step) {
    const [cx, cy] = at(t);
    for (let y = Math.floor(cy - reach); y <= Math.ceil(cy + reach); y += 1) {
      for (let x = Math.floor(cx - reach); x <= Math.ceil(cx + reach); x += 1) {
        if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
        const tile = grid[y][x];
        const wet = tile === TILES.water || tile === TILES.waterAlt;
        const limit = wet ? waterRadius : radius;
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy > limit * limit) continue;
        if (tile === TILES.plaza || tile === TILES.bridge) continue;
        grid[y][x] = wet ? TILES.bridge : TILES.dirt;
      }
    }
  }
}

function isGrass(tile: number | undefined): boolean {
  return tile === TILES.grass || tile === TILES.grass2 || tile === TILES.flower;
}

function grassBeside(grid: number[][], x: number, side: 1 | -1, taken: Set<string>): number | null {
  const center = Math.round(roadY(x));
  for (let step = 2; step <= 4; step += 1) {
    const y = center + side * step;
    if (!isGrass(grid[y]?.[x]) || taken.has(`${x},${y}`)) continue;
    return y;
  }
  return null;
}

function nearestPath(grid: number[][], preferX: number, preferY: number): { x: number; y: number } {
  let best = { x: preferX, y: preferY };
  let bestScore = Number.POSITIVE_INFINITY;
  for (let y = 1; y < MAP_H - 1; y += 1) {
    for (let x = 1; x < MAP_W - 1; x += 1) {
      const tile = grid[y][x];
      const path = tile === TILES.dirt || tile === TILES.bridge || (tile >= 9 && tile < 57);
      if (!path) continue;
      const score = Math.abs(x - preferX) + Math.abs(y - preferY);
      if (score < bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  return best;
}

/** Grass with a clear step of grass around it, so trees stay off the lane. */
function meadow(grid: number[][], x: number, y: number, taken: Set<string>): boolean {
  if (!isGrass(grid[y]?.[x]) || taken.has(`${x},${y}`)) return false;
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const tile = grid[y + dy]?.[x + dx];
    if (tile === TILES.rice) continue;
    if (!isGrass(tile)) return false;
  }
  return true;
}

function findTile(
  grid: number[][],
  accept: (tile: number) => boolean,
  preferX: number,
  preferY: number,
  taken: Set<string>,
): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let y = 1; y < MAP_H - 1; y += 1) {
    for (let x = 1; x < MAP_W - 1; x += 1) {
      if (taken.has(`${x},${y}`) || !accept(grid[y][x])) continue;
      const score = Math.abs(x - preferX) + Math.abs(y - preferY);
      if (score < bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  return best;
}

function hash(x: number, y: number): number {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) >>> 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}
