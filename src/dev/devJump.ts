import Phaser from 'phaser';
import type { GatherLevel, MinigameKind, MinigameLaunch } from '../data/gathering';
import { GATHER_NODES } from '../data/gathering';
import { sound } from '../audio/soundManager';
import { ui } from '../ui/uiManager';

/**
 * Temporary preview jumps. Remove this file, and the three call sites in
 * main.ts, TitleScene, and VillageScene, before release.
 * Vite production builds skip it (`import.meta.env.DEV`).
 *
 * One-shot URL (skips the title once, then Play Again / Return to Title are normal):
 *   ?cutscene=walis|banig|palayok|parol|collar
 *   ?scene=thorns|sleep|craft|ending
 *   ?jump=  same ids
 * Hold the keys for the rest of the session with ?dev=1:
 *   F1 walis  F2 banig  F3 palayok  F4 parol
 *   F5 ending cutscene  F6 thorns  F7 sleep  F8 craft
 */

const CUTSCENES = ['walis', 'banig', 'palayok', 'parol', 'collar'] as const;

const HOTKEYS: Record<string, string> = {
  F1: 'walis',
  F2: 'banig',
  F3: 'palayok',
  F4: 'parol',
  F5: 'collar',
  F6: 'thorns',
  F7: 'sleep',
  F8: 'craft',
};

let queued: string | null = null;
let hotkeys = false;
let told = false;

/** True when a URL asked to skip the title once. */
export function devAutoEnter(): boolean {
  return import.meta.env.DEV && queued !== null;
}

/** Read the URL and, when `?dev=1`, listen for the function keys. */
export function installDevJumps(): void {
  if (!import.meta.env.DEV) return;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('jump') ?? params.get('cutscene') ?? params.get('scene');
  queued = raw?.trim() ? raw : null;
  const dev = params.get('dev');
  hotkeys = dev === '' || dev === '1' || dev === 'true';
  if (!hotkeys) return;
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const id = HOTKEYS[event.key];
    if (!id) return;
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
    event.preventDefault();
    request(id);
  });
}

/** After the village exists, play a URL jump once. Restarts do not jump again. */
export function devAfterVillage(scene: Phaser.Scene): void {
  if (!import.meta.env.DEV) return;
  const jump = queued;
  queued = null;
  if (jump) scene.time.delayedCall(40, () => run(scene, jump));
  if (hotkeys && !told) {
    told = true;
    scene.time.delayedCall(80, () => {
      ui.toast('Dev jumps: F1–F4 memories, F5 ending, F6 thorns, F7 sleep, F8 craft.');
    });
  }
}

function request(id: string): void {
  const village = window.game?.scene.getScene('village');
  if (village && (village.scene.isActive() || village.scene.isPaused())) {
    run(village, id);
    return;
  }
  queued = id;
  window.game?.scene.getScene('title')?.events.emit('dev-play');
}

function run(scene: Phaser.Scene, raw: string): void {
  const id = raw.trim().toLowerCase();
  stopOverlays(scene);
  ui.dismissAll();

  if ((CUTSCENES as readonly string[]).includes(id) || id === 'ending' || id === 'finale') {
    launchCutscene(scene, id === 'ending' || id === 'finale' ? 'collar' : id);
    return;
  }
  const minigame = minigameFor(id);
  if (minigame) {
    ui.openMinigame(minigame);
    return;
  }
  sound.playCalm();
  if (id === 'sleep' || id === 'snooze' || id === 'nap') {
    (scene as Phaser.Scene & { startSleep?: () => void }).startSleep?.();
    return;
  }
  if (id === 'craft' || id === 'crafting') {
    ui.toggleCrafting();
    return;
  }
  ui.toast(`No dev jump named “${raw}”.`);
}

function stopOverlays(scene: Phaser.Scene): void {
  if (scene.scene.isActive('cutscene') || scene.scene.isPaused('cutscene')) scene.scene.stop('cutscene');
  if (scene.scene.isActive('minigame') || scene.scene.isPaused('minigame')) scene.scene.stop('minigame');
  document.body.classList.remove('cutscene', 'minigame');
  if (scene.scene.isPaused()) scene.scene.resume();
}

function launchCutscene(scene: Phaser.Scene, recipeId: string): void {
  if (!scene.scene.get('cutscene')) return;
  sound.playCalm();
  document.body.classList.add('cutscene');
  scene.scene.pause();
  scene.scene.launch('cutscene', { recipeId });
}

/** A stand-in launch. Winning does not mark the real gathering spot as used. */
function minigameFor(id: string): MinigameLaunch | null {
  const picked = pickMinigame(id);
  if (!picked) return null;
  const found =
    GATHER_NODES.find((node) => node.kind === picked.kind && node.level === picked.level) ?? GATHER_NODES[0];
  if (!found) return null;
  return {
    nodeId: `dev-${found.itemId}`,
    itemId: found.itemId,
    kind: found.kind,
    level: found.level,
    title: picked.title,
    qty: found.qty,
  };
}

function pickMinigame(id: string): { kind: MinigameKind; level: GatherLevel; title: string } | null {
  if (id === 'thorns' || id === 'tinik') return { kind: 'tinik', level: 3, title: 'Thorns' };
  if (id === 'ring') return { kind: 'ring', level: 2, title: 'Ring' };
  if (id === 'wheel') return { kind: 'wheel', level: 1, title: 'Wheel' };
  if (id === 'sipa') return { kind: 'sipa', level: 1, title: 'Sipa' };
  if (id === 'meter') return { kind: 'meter', level: 2, title: 'Meter' };
  return null;
}
