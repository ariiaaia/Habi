import Phaser from 'phaser';
import { sound } from '../audio/soundManager';
import { memoryById } from '../data/memories';
import { gameState } from '../state/gameState';
import { BODY_FONT } from '../ui/fonts';
import { ui } from '../ui/uiManager';

const MEMORY_IDS = ['walis', 'banig', 'palayok', 'parol'] as const;
type MemoryId = (typeof MEMORY_IDS)[number];

/** Dark outline, then hair, skin, shirt, jeans, and boots. */
const FARMER_INK: Record<string, number | undefined> = {
  '.': undefined,
  o: 0x1a140e,
  H: 0x3d2914,
  h: 0x7a4e28,
  S: 0xc68642,
  s: 0xe8b068,
  a: 0x8d5a30,
  w: 0xfff6e4,
  E: 0x000000,
  m: 0xa05048,
  R: 0xc23b32,
  r: 0xee6a52,
  q: 0x8a241c,
  J: 0x3d6aaf,
  j: 0x7aa4dc,
  n: 0x2a4878,
  B: 0x3d2a18,
  b: 0x6a4a30,
};

/** 16×25 farmer. Big head, short legs, arms clear of the shirt. */
const FARMER_REST = [
  '.....HHHH.......',
  '...HHHHHHHH.....',
  '..HHHhhhhHHH....',
  '..oSSSSSSSSSo...',
  '.oSSSSSSSSSSSo..',
  '.oSSwEEESSwEEESo',
  '.oSSEEEESSEEEESo',
  '.oSSaaaaaaSSSo..',
  '..oSSSmSSSo.....',
  '...oRRRRRRRo....',
  '..orRRRRRRRro...',
  '.orrRRRRRRRrro..',
  'orRrRRRRRRRrRro.',
  'oSsRRRRRRRRRsSo.',
  'oSaRRRRRRRRRaSo.',
  '.oqRRRRRRRRRqRo.',
  '..oRRRRRRRRRo...',
  '..oJJJJJJJJJo...',
  '..ojJJnJJnJJjo..',
  '..oJJJ.o.JJJo...',
  '..oJJJ.o.JJJo...',
  '..onnJ.o.nJno...',
  '..oBBB.o.BBBo...',
  '..obBB.o.bBBo...',
  '...oo.....oo....',
] as const;

/** Reach grows out of the right sleeve instead of a separate floating arm. */
const FARMER_REACH = FARMER_REST.map((row, index) => {
  const arm = ['', '', '', '', '', '', '', '', '', '', '', 'rrro', 'rrrrro', 'ssssao', 'osssso', '.oooo.'][index];
  return arm ? row.slice(0, 13) + arm : row;
});

/**
 * Warm pixel-art memories. The village stays paused underneath.
 * E, Space, or a click advances. The last step returns to the village.
 */
export class MemoryCutsceneScene extends Phaser.Scene {
  private recipeId = 'walis';
  private beat = 0;
  private beats = 1;
  private lockedUntil = 0;
  private finished = false;
  private cancelled = false;
  private live: Phaser.GameObjects.GameObject[] = [];
  private beatTimers: Phaser.Time.TimerEvent[] = [];
  private auto: Phaser.Time.TimerEvent | null = null;
  /** Scrolling world for the walking memories. Characters stay in their lanes. */
  private march: {
    world: Phaser.GameObjects.Container;
    owner: Phaser.GameObjects.Container;
    dog: Phaser.GameObjects.Sprite;
    ownerY: number;
    dogY: number;
    tag: Phaser.GameObjects.Graphics | null;
    clock: number;
    px: number;
    step: number;
  } | null = null;

  constructor() {
    super('cutscene');
  }

  init(data: { recipeId?: string }): void {
    this.recipeId = data?.recipeId || 'walis';
    this.beat = 0;
    this.beats = this.recipeId === 'collar' ? 9 : 1;
    this.finished = false;
    this.cancelled = false;
    this.lockedUntil = 0;
    this.march = null;
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#4a3016');
    this.cameras.main.roundPixels = true;
    this.cameras.main.fadeIn(480, 74, 48, 22);
    this.lockedUntil = this.time.now + 420;

    if (this.recipeId === 'collar') sound.yip();
    else {
      sound.yip();
      sound.chime();
    }

    this.showBeat();

    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      this.advance();
    };
    this.input.keyboard?.on('keydown-E', onKey);
    this.input.keyboard?.on('keydown-SPACE', onKey);
    this.input.on('pointerdown', this.advance, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.cancelled = true;
      this.clearBeat();
      this.input.keyboard?.off('keydown-E', onKey);
      this.input.keyboard?.off('keydown-SPACE', onKey);
      this.input.off('pointerdown', this.advance, this);
    });
  }

  /** Tweens run first. Snap them onto whole pixels before the frame is drawn. */
  update(): void {
    const camera = this.cameras.main;
    camera.roundPixels = true;
    camera.scrollX = Math.round(camera.scrollX);
    camera.scrollY = Math.round(camera.scrollY);
    this.stepMarch();
    for (const obj of this.live) this.snap(obj);
  }

  private snap(obj: Phaser.GameObjects.GameObject): void {
    const positioned = obj as unknown as Phaser.GameObjects.Components.Transform;
    if (typeof positioned.x === 'number') {
      positioned.x = Math.round(positioned.x);
      positioned.y = Math.round(positioned.y);
    }
    if (obj instanceof Phaser.GameObjects.Container) {
      for (const child of obj.list) this.snap(child);
    }
  }

  private advance(): void {
    if (this.finished || this.cancelled || this.time.now < this.lockedUntil) return;
    this.lockedUntil = this.time.now + 260;
    if (this.beat + 1 < this.beats) {
      this.beat += 1;
      this.showBeat();
      return;
    }
    this.finish();
  }

  private showBeat(): void {
    this.clearBeat();
    if (this.beat > 0) this.cameras.main.flash(180, 255, 220, 160);

    if (this.recipeId === 'collar' && this.beat === 0) {
      this.drawName();
      this.armAuto(2800);
      return;
    }
    if (this.recipeId === 'collar') {
      this.drawFinale(this.beat - 1);
      this.armAuto(3400);
      return;
    }
    const id = MEMORY_IDS.find((memory) => memory === this.recipeId) ?? 'walis';
    this.drawMemory(id, false);
  }

  private finish(): void {
    if (this.finished || this.cancelled) return;
    this.finished = true;
    this.clearBeat();
    if (this.recipeId === 'collar') gameState.revealName();
    this.cameras.main.fadeOut(360, 74, 48, 22);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (this.cancelled) return;
      const villageWaiting = this.scene.isPaused('village');
      this.input.keyboard?.resetKeys();
      if (villageWaiting) {
        this.scene.get('village').input.keyboard?.resetKeys();
        this.scene.resume('village');
      }
      const ending = this.recipeId === 'collar';
      this.scene.stop();
      if (villageWaiting) ui.finishCutscene(ending);
    });
  }

  private armAuto(delay: number): void {
    this.auto?.remove(false);
    this.auto = this.time.delayedCall(delay, () => this.advance());
  }

  private every(delay: number, callback: () => void): void {
    this.beatTimers.push(this.time.addEvent({ delay, loop: true, callback }));
  }

  private track<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.live.push(obj);
    return obj;
  }

  private clearBeat(): void {
    this.march = null;
    this.auto?.remove(false);
    this.auto = null;
    for (const timer of this.beatTimers) timer.remove(false);
    this.beatTimers = [];
    for (const obj of this.live) {
      this.tweens.killTweensOf(obj);
      obj.destroy();
    }
    this.live = [];
  }

  private drawMemory(id: MemoryId, snapshot: boolean): void {
    if (id === 'walis') this.drawWalis();
    else if (id === 'banig') this.drawBanig();
    else if (id === 'palayok') this.drawPalayok();
    else this.drawParol();

    const wash = id === 'parol' ? 0.06 : 0.14;
    this.track(this.add.rectangle(160, 60, 320, 120, 0xe7b15a, wash).setDepth(8));

    const memory = memoryById(id);
    if (!snapshot && memory) {
      this.flatText(160, 4, memory.title, {
        fontFamily: BODY_FONT,
        fontSize: '16px',
        color: '#ffffff',
      })
        .setOrigin(0, 0)
        .setPosition(8, 4)
        .setDepth(9);
    }
    this.drawCaption(snapshot ? (memory?.title ?? '') : (memory?.text ?? ''));
  }

  private drawWalis(): void {
    const sky = this.track(this.add.graphics().setDepth(0));
    sky.fillStyle(0xf6d48a, 1);
    sky.fillRect(0, 0, 320, 78);
    sky.fillStyle(0xfff3c4, 1);
    sky.fillRect(38, 18, 20, 20);
    sky.fillStyle(0x5fa044, 1);
    sky.fillRect(0, 78, 320, 50);
    sky.fillStyle(0xe3a84b, 1);
    sky.fillRect(16, 102, 200, 26);
    sky.fillStyle(0x6b3e22, 1);
    sky.fillRect(140, 120, 130, 4);

    this.track(this.add.image(276, 128, 'house').setOrigin(0.5, 1).setDepth(2));

    const owner = this.figure(158, 122, 3);
    const broom = this.track(this.midribs());
    owner.add(broom);
    let step = 0;
    this.every(170, () => {
      if (!owner.active) return;
      step = (step + 1) % 4;
      owner.x = 158 + step * 6;
      broom.x = step < 2 ? 0 : 2;
      broom.y = step % 2 === 0 ? 0 : -2;
    });

    const dog = this.dog(96, 124, 'lab-down-0', 4);
    this.wag(dog, 'lab-down');

    for (let i = 0; i < 7; i += 1) {
      const mote = this.track(this.add.image(48 + i * 18, 118, 'spark').setDepth(5).setAlpha(0.2));
      this.tweens.add({
        targets: mote,
        y: 72,
        alpha: { from: 0.95, to: 0 },
        duration: 1500,
        delay: i * 160,
        repeat: -1,
      });
    }
  }

  private drawBanig(): void {
    const floor = this.track(this.add.graphics().setDepth(0));
    for (let y = 0; y < 128; y += 6) {
      floor.fillStyle(y % 12 === 0 ? 0xa67c3d : 0xc4a36a, 1);
      floor.fillRect(0, y, 320, 6);
      floor.fillStyle(0x6b3e22, 0.45);
      floor.fillRect(0, y, 320, 1);
    }
    floor.fillStyle(0x3d2918, 1);
    floor.fillRect(64, 70, 192, 50);
    const bands = [0xf3ddb0, 0x8a3040, 0xe7c56a, 0x2f6b62, 0xf3ddb0, 0x8a3040, 0xe7c56a, 0x2f6b62];
    for (let row = 0; row < bands.length; row += 1) {
      floor.fillStyle(bands[row] ?? 0xf3ddb0, 1);
      floor.fillRect(68, 74 + row * 5, 184, 5);
      floor.fillStyle(0xfff6d0, 0.55);
      for (let x = 68; x < 252; x += 10) floor.fillRect(x + (row % 2) * 5, 74 + row * 5, 2, 5);
    }

    const dog = this.dog(150, 118, 'lab-sit-0', 3);
    this.wag(dog, 'lab-sit');
    let blinking = false;
    this.every(1500, () => {
      if (!dog.active || blinking) return;
      blinking = true;
      dog.setTexture('lab-sit-blink');
      this.time.delayedCall(180, () => {
        blinking = false;
        if (dog.active) dog.setTexture('lab-sit-0');
      });
    });

    const hand = this.track(this.add.graphics().setDepth(5));
    hand.fillStyle(0xc68642, 1);
    hand.fillRect(158, 78, 28, 8);
    hand.fillStyle(0xe0a060, 1);
    hand.fillRect(160, 72, 4, 8);
    hand.fillRect(166, 70, 4, 10);
    hand.fillRect(172, 72, 4, 8);
    hand.fillRect(178, 74, 4, 6);
    hand.fillStyle(0xa66e38, 1);
    hand.fillRect(158, 84, 28, 2);
    this.tweens.add({
      targets: hand,
      y: 8,
      duration: 800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private drawPalayok(): void {
    const room = this.track(this.add.graphics().setDepth(0));
    room.fillStyle(0xf3ddb0, 1);
    room.fillRect(0, 0, 320, 128);
    room.fillStyle(0x3d2918, 1);
    room.fillRect(28, 24, 52, 104);
    room.fillStyle(0x6b3e22, 1);
    room.fillRect(34, 32, 40, 96);
    room.fillStyle(0xc46a3a, 1);
    room.fillEllipse(214, 96, 40, 24);
    room.fillStyle(0x8a3e28, 1);
    room.fillEllipse(214, 88, 30, 12);
    room.fillStyle(0x5c3a1e, 1);
    room.fillRect(198, 82, 32, 4);

    for (let i = 0; i < 4; i += 1) {
      const steam = this.track(this.add.image(204 + i * 6, 78, 'spark').setTint(0xfff6e8).setDepth(4).setAlpha(0.3));
      this.tweens.add({
        targets: steam,
        y: 40,
        alpha: { from: 0.85, to: 0 },
        duration: 1300,
        delay: i * 220,
        repeat: -1,
      });
    }

    const dog = this.dog(108, 124, 'lab-sit-0', 3);
    this.wag(dog, 'lab-sit');
    this.tweens.add({
      targets: dog,
      y: dog.y - 3,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const owner = this.figure(168, 120, 4, 'reach');
    const treat = this.track(this.add.rectangle(132, 104, 5, 4, 0xe2b143).setDepth(5).setAlpha(0));
    this.tweens.add({
      targets: owner,
      y: owner.y + 10,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.tweens.add({
      targets: treat,
      alpha: 1,
      y: 112,
      duration: 900,
      yoyo: true,
      repeat: -1,
    });
  }

  private drawParol(): void {
    const sky = this.track(this.add.graphics().setDepth(0));
    sky.fillStyle(0x243056, 1);
    sky.fillRect(0, 0, 320, 78);
    sky.fillStyle(0xc47a4a, 1);
    sky.fillRect(0, 78, 320, 50);
    sky.fillStyle(0x3d2918, 1);
    sky.fillRect(0, 22, 320, 8);
    sky.fillStyle(0x6b3e22, 1);
    sky.fillRect(0, 30, 320, 3);
    sky.fillStyle(0x2c3d55, 1);
    sky.fillRect(198, 96, 8, 16);
    sky.fillRect(214, 96, 8, 16);
    sky.fillStyle(0x3d342c, 1);
    sky.fillRect(196, 110, 12, 8);
    sky.fillRect(212, 110, 12, 8);

    const star = this.track(this.add.graphics().setDepth(3));
    star.fillStyle(0xffe08a, 1);
    this.fillStar(star, 160, 52, 16, 7);
    const glow = this.track(
      this.add.image(160, 52, 'glow').setBlendMode(Phaser.BlendModes.ADD).setScale(3).setDepth(2).setAlpha(0.55),
    );
    this.tweens.add({ targets: glow, alpha: 0.28, yoyo: true, repeat: -1, duration: 900 });

    this.wag(this.dog(112, 124, 'lab-sit-0', 4), 'lab-sit');

    for (let i = 0; i < 5; i += 1) {
      const mote = this.track(this.add.image(40 + i * 28, 90, 'mote').setDepth(5).setAlpha(0.4));
      this.tweens.add({
        targets: mote,
        y: 50,
        x: mote.x + 10,
        alpha: { from: 0.8, to: 0.1 },
        duration: 1800,
        delay: i * 200,
        yoyo: true,
        repeat: -1,
      });
    }
  }

  private drawName(): void {
    gameState.revealName();
    sound.collar();

    const gold = this.track(this.add.graphics().setDepth(0));
    gold.fillStyle(0xf0c56a, 1);
    gold.fillRect(0, 0, 320, 180);
    gold.fillStyle(0x7dae45, 1);
    gold.fillRect(0, 132, 320, 20);
    this.track(this.add.image(64, 148, 'house').setOrigin(0.5, 1).setAlpha(0.4).setTint(0xffe7a8).setDepth(1));
    this.track(this.add.image(256, 148, 'house').setOrigin(0.5, 1).setAlpha(0.4).setTint(0xffe7a8).setDepth(1));
    this.track(this.add.rectangle(160, 70, 320, 120, 0xffe7a8, 0.28).setDepth(1));

    const name = gameState.dogName || 'Bantay';
    const label = this.flatText(160, 102, name, {
      fontFamily: BODY_FONT,
      fontSize: '16px',
      color: '#3d2918',
    })
      .setOrigin(0.5)
      .setDepth(4)
      .setAlpha(0);
    const plateW = Math.round(Math.ceil(label.width) + 20);
    const plateH = Math.round(Math.ceil(label.height) + 12);
    const plateX = Math.round(160 - plateW / 2);
    const plateY = Math.round(102 - plateH / 2);
    const tag = this.track(this.add.graphics().setDepth(3));
    tag.fillStyle(0xc4553a, 1);
    tag.fillRoundedRect(Math.round(160 - 18), plateY - 12, 36, 14, 3);
    tag.fillStyle(0x6b3e22, 1);
    tag.fillRect(158, plateY - 8, 4, 8);
    tag.fillStyle(0xe8dcc4, 1);
    tag.fillRoundedRect(plateX, plateY, plateW, plateH, 3);
    tag.lineStyle(2, 0xc4a36a, 1);
    tag.strokeRoundedRect(plateX + 3, plateY + 3, plateW - 6, plateH - 6, 2);
    this.tweens.add({ targets: label, alpha: 1, duration: 800, delay: 180 });
    this.drawCaption('');
  }

  /** A cozy farmer, feet at y. Each source pixel is a 2×2 block so he matches the pup. */
  private figure(
    x: number,
    y: number,
    depth: number,
    pose: 'rest' | 'reach' = 'rest',
  ): Phaser.GameObjects.Container {
    const body = this.add.graphics();
    const rows = pose === 'reach' ? FARMER_REACH : FARMER_REST;
    this.stamp(body, rows, -16, -FARMER_REST.length * 2);
    const shadow = this.add.image(0, -1, 'shadow-lg').setOrigin(0.5, 1).setScale(2);
    return this.track(
      this.add.container(Math.round(x), Math.round(y), [shadow, body]).setDepth(depth),
    );
  }

  /** One character cell becomes a 2×2 block on an integer grid. */
  private stamp(g: Phaser.GameObjects.Graphics, rows: readonly string[], ox: number, oy: number): void {
    rows.forEach((row, sy) => {
      for (let sx = 0; sx < row.length; sx += 1) {
        const color = FARMER_INK[row[sx] ?? '.'];
        if (color === undefined) continue;
        g.fillStyle(color, 1);
        g.fillRect(Math.round(ox + sx * 2), Math.round(oy + sy * 2), 2, 2);
      }
    });
  }

  /** Dry coconut midribs, held in the farmer's right hand. */
  private midribs(): Phaser.GameObjects.Graphics {
    const broom = this.add.graphics();
    broom.fillStyle(0xc4a15a, 1);
    for (let i = 0; i < 4; i += 1) broom.fillRect(6 + i * 3, -32, 2, 26);
    broom.fillStyle(0x6b3e22, 1);
    broom.fillRect(4, -18, 16, 3);
    return broom;
  }

  private dog(x: number, y: number, texture: string, depth: number): Phaser.GameObjects.Sprite {
    this.track(this.add.image(x, y - 2, 'shadow-sm').setScale(2).setDepth(depth - 1));
    return this.track(this.add.sprite(x, y, texture).setOrigin(0.5, 1).setScale(2).setDepth(depth));
  }

  /**
   * Two copies of the scenery, tiled every 320px, so the world can loop
   * while the pup and owner stay in separate lanes.
   */
  private scenery(depth: number, draw: (g: Phaser.GameObjects.Graphics, ox: number) => void): Phaser.GameObjects.Container {
    const world = this.track(this.add.container(0, 0).setDepth(depth));
    const g = this.add.graphics();
    world.add(g);
    draw(g, 0);
    draw(g, 320);
    return world;
  }

  /** Walk in place. The background steps left by one pixel at a time. */
  private beginMarch(
    world: Phaser.GameObjects.Container,
    owner: Phaser.GameObjects.Container,
    dog: Phaser.GameObjects.Sprite,
    tag: Phaser.GameObjects.Graphics | null = null,
  ): void {
    this.march = {
      world,
      owner,
      dog,
      ownerY: Math.round(owner.y),
      dogY: Math.round(dog.y),
      tag,
      clock: 0,
      px: 0,
      step: 0,
    };
  }

  private stepMarch(): void {
    const march = this.march;
    if (!march?.world.active || !march.owner.active || !march.dog.active) return;
    march.clock += Math.min(this.game.loop.delta, 40);
    if (march.clock < 32) return;
    march.clock -= 32;
    march.px += 1;
    let x = Math.round(march.world.x - 1);
    if (x <= -320) x += 320;
    march.world.x = x;
    if (march.px % 8 !== 0) return;
    march.step = march.step === 0 ? 1 : 0;
    const bob = march.step === 0 ? 0 : -2;
    march.owner.y = march.ownerY + bob;
    march.dog.y = march.dogY + bob;
    march.dog.setTexture(march.step === 0 ? 'lab-side-0' : 'lab-side-1');
    march.tag?.setPosition(Math.round(march.dog.x - 4), Math.round(march.dog.y - 28));
  }

  private wag(dog: Phaser.GameObjects.Sprite, prefix: string): void {
    let frame = 0;
    this.every(220, () => {
      if (!dog.active || dog.texture.key === 'lab-sit-blink') return;
      frame = frame === 0 ? 1 : 0;
      dog.setTexture(`${prefix}-${frame}`);
    });
  }

  /** One solid fill. Gray fringe from the font rasterizer is snapped away. */
  private flatText(
    x: number,
    y: number,
    value: string,
    style: Phaser.Types.GameObjects.Text.TextStyle,
  ): Phaser.GameObjects.Text {
    const color = typeof style.color === 'string' ? style.color : '#ffffff';
    const text = this.add.text(Math.round(x), Math.round(y), value, {
      ...style,
      color,
      strokeThickness: 0,
      resolution: 1,
      padding: { x: 0, y: 0, left: 0, right: 0, top: 0, bottom: 0 },
    });
    text.style.setStroke('#000000', 0);
    text.setPadding(0, 0, 0, 0);
    text.setShadow(0, 0, '#000000', 0, false, false);
    if (typeof style.lineSpacing === 'number') text.setLineSpacing(style.lineSpacing);
    if (text.context) text.context.imageSmoothingEnabled = false;
    text.updateText();
    this.solidify(text, color);
    text.texture?.setFilter(Phaser.Textures.FilterMode.NEAREST);
    text.setPosition(Math.round(text.x), Math.round(text.y));
    return this.track(text);
  }

  /** Keep only solid glyphs. Partial alphas are the halo. */
  private solidify(text: Phaser.GameObjects.Text, hex: string): void {
    const canvas = text.canvas;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    const parts = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
    if (!canvas || !ctx || !parts) return;
    const rgb = Number.parseInt(parts[1], 16);
    const r = (rgb >> 16) & 255;
    const g = (rgb >> 8) & 255;
    const b = rgb & 255;
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = image.data;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 160) {
        data[i] = 0;
        data[i + 1] = 0;
        data[i + 2] = 0;
        data[i + 3] = 0;
      } else {
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    text.texture?.source[0]?.update();
  }

  private drawCaption(text: string): void {
    this.flatText(312, 4, 'E  Space  click', {
      fontFamily: BODY_FONT,
      fontSize: '16px',
      color: '#ffffff',
    })
      .setOrigin(1, 0)
      .setDepth(21);
    if (!text) return;
    const label = this.flatText(160, 150, text, {
      fontFamily: BODY_FONT,
      fontSize: '16px',
      color: '#ffffff',
      align: 'center',
      lineSpacing: 1,
      wordWrap: { width: 296, useAdvancedWrap: true },
    }).setOrigin(0.5, 0);
    const textW = Math.max(8, Math.min(296, Math.ceil(label.width)));
    const textH = Math.max(8, Math.ceil(label.height));
    const boxW = Math.round(textW + 16);
    const boxH = Math.round(textH + 8);
    const top = Math.round(Math.max(8, 176 - boxH));
    label.setPosition(160, Math.round(top + 4));
    this.track(
      this.add
        .rectangle(160, Math.round(top + boxH / 2), boxW, boxH, 0x2a2118, 1)
        .setDepth(20),
    );
    label.setDepth(21);
  }

  /** Five quiet pictures after the name tag, before the ending card. */
  private drawFinale(index: number): void {
    const scenes = [
      { title: 'A warm meal', text: 'A first meal, and a roof against the rain.' },
      { title: 'Head pats', text: 'A quiet afternoon. A hand resting on your head.' },
      { title: 'The palayan', text: 'Helping by the fields while the reeds were woven.' },
      { title: 'The basket', text: 'You hop into the basket. Someone laughs.' },
      { title: 'Parol light', text: 'Walking together under the parol, collar and all.' },
      { title: 'The well', text: 'Cool water. A long drink. The afternoon slows down.' },
      { title: 'The banig', text: 'You curl up on the woven mat. The room goes quiet.' },
      { title: 'Morning', text: 'Morning light on the porch. You are home.' },
    ];
    const scene = scenes[index] ?? scenes[0];
    if (index === 0) this.drawRain();
    else if (index === 1) this.drawPats();
    else if (index === 2) this.drawFields();
    else if (index === 3) this.drawBasket();
    else if (index === 4) this.drawWalk();
    else if (index === 5) this.drawWell();
    else if (index === 6) this.drawNap();
    else this.drawMorning();

    this.flatText(8, 4, scene?.title ?? '', {
      fontFamily: BODY_FONT,
      fontSize: '16px',
      color: '#ffffff',
    })
      .setOrigin(0, 0)
      .setDepth(9);
    this.drawCaption(scene?.text ?? '');
  }

  private drawRain(): void {
    const sky = this.track(this.add.graphics().setDepth(0));
    sky.fillStyle(0x243044, 1);
    sky.fillRect(0, 0, 320, 90);
    sky.fillStyle(0x3d6b32, 1);
    sky.fillRect(0, 90, 320, 40);
    sky.fillStyle(0x6b3e22, 1);
    sky.fillRect(0, 118, 320, 8);
    this.track(this.add.image(250, 124, 'house').setOrigin(0.5, 1).setDepth(2));
    this.track(this.add.image(70, 122, 'bowl').setOrigin(0.5, 1).setScale(2).setDepth(3));
    for (let i = 0; i < 14; i += 1) {
      sky.fillStyle(0xd5f4ff, 1);
      sky.fillRect(12 + i * 22, 16 + (i % 3) * 14, 1, 8);
    }
    this.figure(176, 122, 4);
    this.dog(84, 124, 'lab-sit-0', 5);
  }

  private drawPats(): void {
    const sky = this.track(this.add.graphics().setDepth(0));
    sky.fillStyle(0xf6d48a, 1);
    sky.fillRect(0, 0, 320, 86);
    sky.fillStyle(0x7dae45, 1);
    sky.fillRect(0, 86, 320, 44);
    sky.fillStyle(0xc4a36a, 1);
    sky.fillRect(70, 108, 160, 10);
    const owner = this.figure(180, 120, 4);
    const arm = this.add.graphics();
    const bit = (x: number, y: number, w: number, h: number, color: number) => {
      arm.fillStyle(color, 1);
      arm.fillRect(Math.round(x), Math.round(y), w, h);
    };
    // Short sleeve, forearm, and hand. Each piece overlaps the last so the limb stays one shape.
    bit(-16, -28, 10, 10, 0x1a140e);
    bit(-14, -26, 8, 8, 0xc23b32);
    bit(-12, -24, 5, 3, 0xee6a52);
    bit(-28, -34, 16, 12, 0x1a140e);
    bit(-26, -32, 14, 8, 0xc68642);
    bit(-24, -30, 8, 3, 0xe8b068);
    bit(-34, -36, 12, 8, 0x1a140e);
    bit(-32, -34, 10, 6, 0xc68642);
    bit(-32, -36, 3, 3, 0xe8b068);
    bit(-28, -36, 3, 3, 0xe8b068);
    owner.add(arm);
    this.dog(136, 122, 'lab-sit-0', 5);
    let pat = 0;
    this.every(280, () => {
      pat = pat === 0 ? 1 : 0;
      arm.y = pat === 0 ? 0 : 1;
    });
  }

  private drawFields(): void {
    const sky = this.track(this.add.graphics().setDepth(0));
    sky.fillStyle(0x8ec5e8, 1);
    sky.fillRect(0, 0, 320, 180);
    const world = this.scenery(1, (g, ox) => {
      g.fillStyle(0xc7b15a, 1);
      g.fillRect(ox, 70, 320, 60);
      for (let row = 0; row < 4; row += 1) {
        g.fillStyle(0x7dae45, 1);
        g.fillRect(ox, 78 + row * 12, 320, 3);
      }
      g.fillStyle(0xa89848, 1);
      for (let i = 0; i < 8; i += 1) g.fillRect(ox + 8 + i * 40, 114, 12, 2);
    });
    for (const ox of [0, 320]) {
      world.add(this.add.image(ox + 36, 118, 'reeds').setOrigin(0.5, 1).setScale(2));
      world.add(this.add.image(ox + 250, 116, 'reeds').setOrigin(0.5, 1).setScale(2));
    }
    this.beginMarch(world, this.figure(208, 122, 4), this.dog(96, 124, 'lab-side-0', 5));
  }

  private drawBasket(): void {
    const sky = this.track(this.add.graphics().setDepth(0));
    sky.fillStyle(0xf3e0b0, 1);
    sky.fillRect(0, 0, 320, 88);
    sky.fillStyle(0x5fa044, 1);
    sky.fillRect(0, 88, 320, 42);
    const basket = this.track(this.add.image(236, 124, 'basket').setOrigin(0.5, 1).setScale(3).setDepth(3));
    const owner = this.figure(52, 122, 4);
    const dog = this.dog(112, 124, 'lab-side-0', 5);
    const hops = [112, 148, 184, 214, 228];
    const lifts = [124, 112, 100, 112, 118];
    let hop = 0;
    this.every(220, () => {
      hop = Math.min(hop + 1, hops.length - 1);
      dog.x = hops[hop] ?? 228;
      dog.y = lifts[hop] ?? 118;
      owner.y = hop % 2 === 0 ? 122 : 120;
      if (hop === hops.length - 1) basket.setDepth(6);
    });
  }

  private drawWalk(): void {
    const sky = this.track(this.add.graphics().setDepth(0));
    sky.fillStyle(0x1a2748, 1);
    sky.fillRect(0, 0, 320, 180);
    const star = this.track(this.add.graphics().setDepth(2));
    star.fillStyle(0xffe08a, 1);
    this.fillStar(star, 160, 36, 14, 6);
    this.track(this.add.image(160, 36, 'glow').setBlendMode(Phaser.BlendModes.ADD).setScale(2).setDepth(2).setAlpha(0.7));
    const world = this.scenery(1, (g, ox) => {
      g.fillStyle(0x243628, 1);
      g.fillRect(ox, 96, 320, 34);
      g.fillStyle(0xc4a574, 1);
      g.fillRect(ox, 112, 320, 10);
      g.fillStyle(0xa88858, 1);
      for (let i = 0; i < 8; i += 1) g.fillRect(ox + 8 + i * 40, 116, 14, 2);
    });
    for (const ox of [0, 320]) {
      world.add(this.add.image(ox + 48, 48, 'lamp').setOrigin(0.5, 1).setScale(2));
      world.add(this.add.image(ox + 220, 48, 'lamp').setOrigin(0.5, 1).setScale(2));
    }
    const dog = this.dog(96, 124, 'lab-side-0', 5);
    const tag = this.track(this.add.graphics().setDepth(6));
    tag.fillStyle(0xc4553a, 1);
    tag.fillRect(0, 0, 8, 4);
    tag.setPosition(Math.round(dog.x - 4), Math.round(dog.y - 28));
    this.beginMarch(world, this.figure(208, 122, 4), dog, tag);
  }

  private drawWell(): void {
    const sky = this.track(this.add.graphics().setDepth(0));
    sky.fillStyle(0x8ec5e8, 1);
    sky.fillRect(0, 0, 320, 78);
    sky.fillStyle(0xc4a574, 1);
    sky.fillRect(0, 78, 320, 52);
    sky.fillStyle(0x8a7350, 1);
    sky.fillRect(132, 70, 56, 28);
    sky.fillStyle(0x3a7ca5, 1);
    sky.fillRect(140, 78, 40, 14);
    sky.fillStyle(0x6b3e22, 1);
    sky.fillRect(148, 62, 4, 16);
    sky.fillRect(168, 62, 4, 16);
    this.figure(96, 122, 4);
    this.dog(210, 124, 'lab-sit-0', 5);
  }

  private drawNap(): void {
    const sky = this.track(this.add.graphics().setDepth(0));
    sky.fillStyle(0xf3e0b0, 1);
    sky.fillRect(0, 0, 320, 86);
    sky.fillStyle(0x6e3a4c, 1);
    sky.fillRect(0, 86, 320, 44);
    sky.fillStyle(0xc4a36a, 1);
    sky.fillRect(96, 108, 120, 10);
    sky.fillStyle(0x8a6230, 1);
    sky.fillRect(96, 116, 120, 3);
    this.figure(78, 122, 4);
    const dog = this.dog(168, 116, 'lab-sit-blink', 5);
    this.tweens.add({ targets: dog, y: 114, yoyo: true, repeat: -1, duration: 900 });
  }

  private drawMorning(): void {
    const sky = this.track(this.add.graphics().setDepth(0));
    sky.fillStyle(0xf6d48a, 1);
    sky.fillRect(0, 0, 320, 180);
    const world = this.scenery(1, (g, ox) => {
      g.fillStyle(0x7dae45, 1);
      g.fillRect(ox, 80, 320, 50);
      g.fillStyle(0xc4a574, 1);
      g.fillRect(ox, 112, 320, 12);
      g.fillStyle(0xa88858, 1);
      for (let i = 0; i < 8; i += 1) g.fillRect(ox + 6 + i * 40, 116, 12, 2);
    });
    for (const ox of [0, 320]) {
      world.add(this.add.image(ox + 48, 124, 'house').setOrigin(0.5, 1));
    }
    this.beginMarch(world, this.figure(208, 122, 4), this.dog(96, 124, 'lab-side-0', 5));
  }

  private fillStar(graphics: Phaser.GameObjects.Graphics, cx: number, cy: number, outer: number, inner: number): void {
    graphics.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const radius = i % 2 === 0 ? outer : inner;
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = Math.round(cx + Math.cos(angle) * radius);
      const y = Math.round(cy + Math.sin(angle) * radius);
      if (i === 0) graphics.moveTo(x, y);
      else graphics.lineTo(x, y);
    }
    graphics.closePath();
    graphics.fillPath();
  }
}
