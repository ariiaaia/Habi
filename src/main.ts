import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { MemoryCutsceneScene } from './scenes/MemoryCutsceneScene';
import { MinigameScene } from './scenes/MinigameScene';
import { TitleScene } from './scenes/TitleScene';
import { VillageScene } from './scenes/VillageScene';
import { sound } from './audio/soundManager';
import { installDevJumps } from './dev/devJump';
import { installPhaserFonts } from './ui/fonts';
import { ui } from './ui/uiManager';
import './styles.css';

installPhaserFonts();

const debug = new URLSearchParams(window.location.search).has('debug');

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: 320,
  height: 180,
  backgroundColor: '#3f8f32',
  pixelArt: true,
  banner: false,
  dom: { createContainer: true },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 },
      debug,
    },
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  render: {
    pixelArt: true,
    antialias: false,
    antialiasGL: false,
    mipmapFilter: 'NEAREST',
    roundPixels: true,
  },
  scene: [BootScene, TitleScene, VillageScene, MemoryCutsceneScene, MinigameScene],
};

ui.mount();
sound.mount();
const game = new Phaser.Game(config);

// Left on purpose so a first-time Phaser reader can inspect the running game.
window.game = game;
if (import.meta.env.DEV) installDevJumps();

declare global {
  interface Window {
    game?: Phaser.Game;
  }
}
