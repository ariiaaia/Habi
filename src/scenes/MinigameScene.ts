import Phaser from 'phaser';
import { sound } from '../audio/soundManager';
import type { MinigameKind, MinigameLaunch } from '../data/gathering';
import { BODY_FONT, DISPLAY_FONT } from '../ui/fonts';
import { ui } from '../ui/uiManager';

/**
 * A gathering game with several beats, a combo, and a few tries.
 * E, Space, or a click all count. Out of tries, the same buttons start over.
 * Esc leaves with nothing.
 */
export class MinigameScene extends Phaser.Scene {
  private launch!: MinigameLaunch;
  private beat = 0;
  private beats = 5;
  private lives = 4;
  private maxLives = 4;
  private combo = 0;
  private startedAt = 0;
  private lockedUntil = 0;
  private finished = false;
  private failed = false;
  private cancelled = false;
  private closed = false;
  private judge = '';
  private gfx!: Phaser.GameObjects.Graphics;
  private actor!: Phaser.GameObjects.Sprite;
  private help!: Phaser.GameObjects.Text;
  private judgeText!: Phaser.GameObjects.Text;

  constructor() {
    super('minigame');
  }

  init(data: MinigameLaunch): void {
    this.launch = {
      nodeId: data?.nodeId ?? '',
      itemId: data?.itemId ?? '',
      kind: data?.kind ?? 'tinik',
      level: data?.level ?? 1,
      title: data?.title ?? 'Gather',
      qty: data?.qty ?? 1,
    };
    this.beat = 0;
    this.beats = this.launch.level === 1 ? 5 : this.launch.level === 2 ? 7 : 10;
    this.maxLives = this.launch.level === 1 ? 4 : 3;
    this.lives = this.maxLives;
    this.combo = 0;
    this.finished = false;
    this.failed = false;
    this.cancelled = false;
    this.closed = false;
    this.judge = '';
  }

  create(): void {
    const camera = this.cameras.main;
    camera.roundPixels = true;
    camera.setBackgroundColor(this.backdrop());
    camera.fadeIn(160, 18, 28, 16);

    this.hold(220);
    this.gfx = this.add.graphics().setDepth(1);
    this.actor = this.add.sprite(40, 108, 'lab-side-0').setOrigin(0.5, 1).setScale(2).setDepth(3);
    if (this.launch.kind !== 'tinik') {
      this.actor.setTexture('spark').setOrigin(0.5, 0.5).setScale(1);
    }

    this.crisp(
      this.add.text(4, 1, this.launch.title, {
        fontFamily: DISPLAY_FONT,
        fontSize: '16px',
        color: '#fff6d0',
        resolution: 1,
      }),
    ).setDepth(5);
    this.crisp(
      this.add
        .text(316, 2, `LV. ${this.launch.level}`, {
          fontFamily: DISPLAY_FONT,
          fontSize: '16px',
          color: '#fff6d0',
          resolution: 1,
        })
        .setOrigin(1, 0),
    ).setDepth(5);

    this.judgeText = this.crisp(
      this.add
        .text(160, 20, '', {
          fontFamily: DISPLAY_FONT,
          fontSize: '16px',
          color: '#fff6d0',
          resolution: 1,
        })
        .setOrigin(0.5, 0),
    ).setDepth(6);

    this.help = this.crisp(
      this.add
        .text(160, 142, '', {
          fontFamily: BODY_FONT,
          fontSize: '16px',
          color: '#f6edd6',
          align: 'center',
          resolution: 1,
        })
        .setOrigin(0.5, 0),
    ).setDepth(5);
    this.writeHelp();

    const press = (event?: KeyboardEvent) => {
      if (event?.repeat) return;
      this.press();
    };
    const onEsc = () => this.leave(false);
    const onPointer = () => this.press();
    this.input.keyboard?.on('keydown-E', press);
    this.input.keyboard?.on('keydown-SPACE', press);
    this.input.keyboard?.on('keydown-ESC', onEsc);
    this.input.on('pointerdown', onPointer);
    this.input.mouse?.disableContextMenu();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.cancelled = true;
      this.input.keyboard?.off('keydown-E', press);
      this.input.keyboard?.off('keydown-SPACE', press);
      this.input.keyboard?.off('keydown-ESC', onEsc);
      this.input.off('pointerdown', onPointer);
    });
  }

  update(): void {
    if (this.finished || this.cancelled) return;
    const camera = this.cameras.main;
    camera.roundPixels = true;
    camera.scrollX = Math.round(camera.scrollX);
    camera.scrollY = Math.round(camera.scrollY);
    this.help.setPosition(Math.round(this.help.x), Math.round(this.help.y));
    this.judgeText.setPosition(Math.round(this.judgeText.x), Math.round(this.judgeText.y));
    this.draw();
    if (this.failed || this.time.now < this.lockedUntil) return;
    if (this.passed() && !this.inWindow()) this.miss();
  }

  private press(): void {
    if (this.finished || this.cancelled || this.time.now < this.lockedUntil) return;
    if (this.failed) {
      this.restartRun();
      return;
    }
    if (this.inWindow()) this.hit(this.isPerfect());
    else this.miss();
  }

  private hit(perfect: boolean): void {
    this.beat += 1;
    this.combo += perfect ? 2 : 1;
    this.judge = perfect ? 'Perfect' : 'Good';
    if (this.beat >= this.beats) {
      this.succeed();
      return;
    }
    sound.hitChime(perfect, this.combo);
    this.hold(140);
    this.writeHelp();
  }

  private miss(): void {
    if (this.failed || this.finished) return;
    this.combo = 0;
    this.lives -= 1;
    this.judge = 'Miss';
    if (this.lives <= 0) {
      this.failed = true;
      this.judge = 'Try again';
      sound.tryAgain();
      this.lockedUntil = this.time.now + 260;
      this.writeHelp();
      return;
    }
    sound.missTick();
    this.hold(160);
    this.writeHelp();
  }

  private restartRun(): void {
    this.failed = false;
    this.beat = 0;
    this.combo = 0;
    this.lives = this.maxLives;
    this.judge = '';
    this.hold(200);
    this.writeHelp();
  }

  /** Hold the piece at the start of the beat, then let it move. */
  private hold(ms: number): void {
    this.startedAt = this.time.now + ms;
    this.lockedUntil = this.startedAt;
  }

  private succeed(): void {
    if (this.finished || this.cancelled) return;
    this.finished = true;
    sound.winFanfare();
    this.time.delayedCall(140, () => this.leaveNow(true));
  }

  private leave(success: boolean): void {
    if (this.finished || this.cancelled) return;
    this.finished = true;
    this.leaveNow(success);
  }

  private leaveNow(success: boolean): void {
    if (this.cancelled || this.closed) return;
    this.closed = true;
    const villageWaiting = this.scene.isPaused('village');
    this.input.keyboard?.resetKeys();
    if (villageWaiting) {
      this.scene.get('village').input.keyboard?.resetKeys();
      this.scene.resume('village');
    }
    if (villageWaiting) ui.finishMinigame(success, this.launch);
    this.scene.stop();
  }

  private elapsed(): number {
    if (this.failed) return 0;
    return Math.max(0, this.time.now - this.startedAt);
  }

  /** Later beats in LV. 2 and LV. 3 come in a little quicker. */
  private ramp(): number {
    if (this.launch.level === 1) return 1;
    const step = this.launch.level === 2 ? 0.07 : 0.09;
    return 1 + this.beat * step;
  }

  private backdrop(): string {
    if (this.launch.kind === 'ring') return '#6b4e2e';
    if (this.launch.kind === 'wheel') return '#4a3424';
    if (this.launch.kind === 'sipa') return '#1c2744';
    if (this.launch.kind === 'meter') return '#3a3428';
    return '#2d4a28';
  }

  private writeHelp(): void {
    if (this.failed) {
      this.help.setText('Out of tries.\nE, Space, or click. Esc leaves.');
    } else {
      const how: Record<MinigameKind, string> = {
        tinik: 'Leap when the pup meets the thorns.',
        ring: 'Press when the ring meets the circle.',
        wheel: 'Press when the pebble meets the notch.',
        sipa: 'Kick when the spark meets the line.',
        meter: 'Press when the marker meets the band.',
      };
      this.help.setText(`${how[this.launch.kind]}\nCombo ${this.combo}    Tries ${this.lives}`);
    }
    this.sharpen(this.help);
  }

  private crisp(text: Phaser.GameObjects.Text): Phaser.GameObjects.Text {
    text.setResolution(1);
    this.sharpen(text);
    return text;
  }

  /** Canvas text stays on whole pixels, without gray edges. */
  private sharpen(text: Phaser.GameObjects.Text): void {
    text.context.imageSmoothingEnabled = false;
    text.updateText();
    text.texture?.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }

  private draw(): void {
    this.gfx.clear();
    const badge = [0x2f6b3a, 0xb8860b, 0xc4553a][this.launch.level - 1] ?? 0x2f6b3a;
    this.gfx.fillStyle(badge, 1);
    this.gfx.fillRect(250, 1, 68, 18);

    if (this.launch.kind === 'tinik') this.drawTinik();
    else if (this.launch.kind === 'ring') this.drawRing();
    else if (this.launch.kind === 'wheel') this.drawWheel();
    else if (this.launch.kind === 'meter') this.drawMeter();
    else this.drawSipa();

    this.drawPips();
    this.drawLives();
    if (this.judgeText.text !== this.judge) {
      this.judgeText.setText(this.judge);
      this.sharpen(this.judgeText);
    }
    this.actor.x = Math.round(this.actor.x);
    this.actor.y = Math.round(this.actor.y);

    if (this.failed) {
      this.gfx.fillStyle(0x1a120c, 0.55);
      this.gfx.fillRect(36, 40, 248, 78);
    }
  }

  private drawPips(): void {
    const width = 8;
    const gap = 3;
    const total = this.beats * width + (this.beats - 1) * gap;
    let x = Math.round((320 - total) / 2);
    for (let i = 0; i < this.beats; i += 1) {
      this.gfx.fillStyle(i < this.beat ? 0xffe08a : i === this.beat ? 0xfff6d0 : 0x3d3428, 1);
      this.gfx.fillRect(x, 130, width, 6);
      x += width + gap;
    }
  }

  private drawLives(): void {
    for (let i = 0; i < this.maxLives; i += 1) {
      this.gfx.fillStyle(i < this.lives ? 0xc4553a : 0x3d3428, 1);
      this.gfx.fillRect(4 + i * 10, 22, 8, 8);
    }
  }

  private drawTinik(): void {
    const state = this.tinik();
    this.gfx.fillStyle(0x3f6b32, 1);
    this.gfx.fillRect(0, 112, 320, 20);
    this.gfx.fillStyle(0xe7c56a, 0.45);
    this.gfx.fillRect(state.winX, state.ground - 28, state.winW, 32);
    this.gfx.fillStyle(0x1a120c, 1);
    const thorn = Math.round(state.winX + state.winW / 2);
    this.gfx.fillRect(thorn, state.ground - 22, 2, 22);
    this.gfx.fillRect(thorn - 8, state.ground - 14, 2, 14);
    this.gfx.fillRect(thorn + 8, state.ground - 14, 2, 14);
    this.actor.setTexture('lab-side-0').setOrigin(0.5, 1).setScale(2).setVisible(true);
    this.actor.setPosition(Math.round(state.x), Math.round(state.y));
  }

  private drawRing(): void {
    const state = this.ring();
    this.gfx.fillStyle(0xc4a36a, 1);
    this.gfx.fillRect(16, 36, 288, 92);
    for (const spot of state.spots) {
      const active = spot === state.cx;
      this.pixelCircle(spot, state.cy, state.goal, active ? 0x3d2918 : 0x8a7048);
      if (active) this.pixelCircle(spot, state.cy, state.size, state.perfect ? 0xffe08a : 0xfff6d0);
    }
    this.actor.setVisible(true).setPosition(state.cx, state.cy);
  }

  private drawWheel(): void {
    const state = this.wheel();
    this.gfx.fillStyle(0x6b3e22, 1);
    this.gfx.fillRect(108, 36, 104, 96);
    for (let i = 0; i < 7; i += 1) {
      const angle = (i / 7) * Math.PI * 2;
      const sx = Math.round(160 + Math.sin(angle) * 36);
      const sy = Math.round(86 - Math.cos(angle) * 36);
      this.gfx.fillStyle(0xe8dcc4, 1);
      this.gfx.fillRect(sx - 3, sy - 2, 6, 4);
    }
    this.gfx.fillStyle(0xffe08a, 1);
    this.gfx.fillRect(state.notchX - 4, state.notchY - 2, 8, 4);
    this.actor.setVisible(true).setPosition(state.px, state.py);
  }

  private drawMeter(): void {
    const state = this.meter();
    this.gfx.fillStyle(0x2a2118, 1);
    this.gfx.fillRect(16, 88, 288, 16);
    this.gfx.fillStyle(0xe7c56a, 1);
    this.gfx.fillRect(state.bandX, 84, state.bandW, 24);
    this.gfx.fillStyle(0x1a120c, 1);
    this.gfx.fillRect(state.x - 2, 80, 4, 32);
    this.actor.setVisible(false);
  }

  private drawSipa(): void {
    const state = this.sipa();
    this.gfx.fillStyle(0x243056, 1);
    this.gfx.fillRect(0, 36, 320, 92);
    this.gfx.fillStyle(0xffe08a, 1);
    this.gfx.fillRect(28, state.top, 264, 2);
    for (const spot of state.spots) {
      this.gfx.fillStyle(spot === state.x ? 0xfff6d0 : 0x6e7ea6, 1);
      this.gfx.fillRect(spot - 2, state.top + 6, 4, 4);
    }
    this.actor.setVisible(true).setPosition(state.x, state.y);
  }

  private pixelCircle(cx: number, cy: number, radius: number, color: number): void {
    const r = Math.max(2, Math.round(radius));
    let x = r;
    let y = 0;
    let err = 1 - x;
    this.gfx.fillStyle(color, 1);
    while (x >= y) {
      this.plot8(cx, cy, x, y);
      y += 1;
      if (err < 0) err += 2 * y + 1;
      else {
        x -= 1;
        err += 2 * (y - x) + 1;
      }
    }
  }

  private plot8(cx: number, cy: number, x: number, y: number): void {
    const points = [
      [x, y],
      [-x, y],
      [x, -y],
      [-x, -y],
      [y, x],
      [-y, x],
      [y, -x],
      [-y, -x],
    ];
    for (const [dx, dy] of points) this.gfx.fillRect(cx + (dx ?? 0), cy + (dy ?? 0), 1, 1);
  }

  private tinik(): { x: number; y: number; ground: number; winX: number; winW: number } {
    const level = this.launch.level;
    const base = [62, 88, 108][level - 1] ?? 62;
    const speed = base * this.ramp();
    const cycle = this.beat % 4;
    const high = level === 1 ? false : level === 2 ? this.beat % 2 === 1 : cycle === 1 || cycle === 3;
    const winW = level === 1 ? 64 : level === 2 ? 46 : cycle === 3 ? 30 : 38;
    const winX = high ? 176 : 104;
    const ground = high ? 78 : 108;
    const x = Math.round(20 + (this.elapsed() / 1000) * speed);
    const clearing = x >= winX - 4 && x <= winX + winW + 12;
    const y = ground - (clearing ? 30 : 0);
    return { x, y, ground, winX, winW };
  }

  private ring(): {
    cx: number;
    cy: number;
    size: number;
    goal: number;
    spots: number[];
    slack: number;
    perfect: boolean;
    t: number;
  } {
    const level = this.launch.level;
    const spots = level === 1 ? [160] : level === 2 ? [96, 224] : [64, 160, 256];
    const cx = spots[this.beat % spots.length] ?? 160;
    const base = [1400, 1080, 880][level - 1] ?? 1400;
    const t = this.elapsed() / (base / this.ramp());
    const goal = 14;
    const size = Math.round(46 + (goal - 46) * Math.max(t, 0));
    const slack = [11, 8, 6][level - 1] ?? 11;
    const perfect = Math.abs(size - goal) <= Math.max(2, Math.floor(slack / 2));
    return { cx, cy: 82, size, goal, spots, slack, perfect, t };
  }

  private wheel(): {
    px: number;
    py: number;
    fromTarget: number;
    slack: number;
    notchX: number;
    notchY: number;
  } {
    const level = this.launch.level;
    const targets = level === 1 ? [0] : level === 2 ? [0, 90, 180] : [0, 90, 180, 270];
    const target = targets[this.beat % targets.length] ?? 0;
    const base = [1700, 1300, 1000][level - 1] ?? 1700;
    const span = 220;
    const offset = 180 - (this.elapsed() / (base / this.ramp())) * span;
    const deg = (((target + offset) % 360) + 360) % 360;
    const rad = (deg * Math.PI) / 180;
    const notch = (target * Math.PI) / 180;
    return {
      px: Math.round(160 + Math.sin(rad) * 36),
      py: Math.round(86 - Math.cos(rad) * 36),
      fromTarget: offset,
      slack: [64, 42, 28][level - 1] ?? 64,
      notchX: Math.round(160 + Math.sin(notch) * 46),
      notchY: Math.round(86 - Math.cos(notch) * 46),
    };
  }

  private meter(): { x: number; bandX: number; bandW: number } {
    const level = this.launch.level;
    const bands = level === 1 ? [128] : level === 2 ? [48, 140, 210] : [36, 210, 120, 64];
    const bandX = bands[this.beat % bands.length] ?? 128;
    const bandW = level === 1 ? 72 : level === 2 ? 48 : this.beat % 4 === 3 ? 32 : 40;
    const base = [80, 112, 142][level - 1] ?? 80;
    const x = Math.round(12 + (this.elapsed() / 1000) * base * this.ramp());
    return { x, bandX, bandW };
  }

  private sipa(): { x: number; y: number; top: number; spots: number[]; t: number; slack: number } {
    const level = this.launch.level;
    const spots = level === 1 ? [160] : level === 2 ? [100, 220, 160] : [64, 160, 248, 120];
    const x = spots[this.beat % spots.length] ?? 160;
    const base = [1500, 1120, 900][level - 1] ?? 1500;
    const t = this.elapsed() / (base / this.ramp());
    const y = Math.round(120 - Math.sin(Math.min(Math.max(t, 0), 1) * Math.PI) * 52);
    return { x, y, top: 68, spots, t, slack: [18, 12, 8][level - 1] ?? 18 };
  }

  private inWindow(): boolean {
    if (this.launch.kind === 'tinik') {
      const state = this.tinik();
      return state.x >= state.winX && state.x <= state.winX + state.winW;
    }
    if (this.launch.kind === 'ring') {
      const state = this.ring();
      return Math.abs(state.size - state.goal) <= state.slack;
    }
    if (this.launch.kind === 'wheel') {
      const state = this.wheel();
      return state.fromTarget <= state.slack && state.fromTarget >= -state.slack;
    }
    if (this.launch.kind === 'meter') {
      const state = this.meter();
      return state.x >= state.bandX && state.x <= state.bandX + state.bandW;
    }
    const state = this.sipa();
    return state.t < 1 && Math.abs(state.y - state.top) <= state.slack;
  }

  private isPerfect(): boolean {
    if (this.launch.kind !== 'ring') return false;
    return this.ring().perfect;
  }

  private passed(): boolean {
    if (this.launch.kind === 'tinik') {
      const state = this.tinik();
      return state.x > state.winX + state.winW + 8;
    }
    if (this.launch.kind === 'ring') {
      const state = this.ring();
      return state.size < state.goal - state.slack;
    }
    if (this.launch.kind === 'wheel') {
      const state = this.wheel();
      return state.fromTarget < -state.slack;
    }
    if (this.launch.kind === 'meter') {
      const state = this.meter();
      return state.x > state.bandX + state.bandW + 8;
    }
    return this.sipa().t >= 1;
  }
}
