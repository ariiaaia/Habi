import { sound } from '../audio/soundManager';
import type { MinigameLaunch } from '../data/gathering';
import { itemById, ITEMS } from '../data/items';
import { ENDING, MEMORIES, memoryById } from '../data/memories';
import { RECIPES, type CraftSlot } from '../data/recipes';
import { gameState, REQUESTS } from '../state/gameState';
import { recipeById } from '../data/recipes';
import { BODY_FONT, DISPLAY_FONT } from './fonts';
import { itemIcon } from './itemIcons';
import { paintPortrait } from './portraits';

export interface MapDot {
  x: number;
  y: number;
  kind: 'ask' | 'villager' | 'node' | 'food' | 'rest';
}

const SWATCH: Record<string, string> = {
  fiber: '#c4a15a',
  twine: '#8a6230',
  bamboo: '#7dae45',
  rattan: '#6e8f4e',
  dye: '#8a3040',
  border: '#6e3a4c',
  clay: '#c47a4a',
  kindling: '#6b3e22',
  pebbles: '#9aa7b2',
  papel: '#c4553a',
  strips: '#e7c56a',
  wick: '#f6e27a',
  bell: '#e7c98a',
  treat: '#e2b143',
};

const EMPTY_GRID = (): CraftSlot[] => [null, null, null, null, null, null, null, null, null];

function must<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id} in index.html`);
  return element as T;
}

/**
 * HTML panels over the Phaser canvas.
 * The scene calls this; it never imports the scene.
 */
class UiManager {
  private started = false;
  private promptLabel = '';
  private memoryLocks = false;
  private toastTimer = 0;
  private unsubscribe: (() => void) | null = null;

  onRestart: (() => void) | null = null;
  onReturnToTitle: (() => void) | null = null;

  private placeLabel!: HTMLElement;
  private questLine!: HTMLElement;
  private bayongCount!: HTMLElement;
  private memoryCount!: HTMLElement;
  private toastEl!: HTMLElement;
  private prompt!: HTMLElement;
  private promptText!: HTMLElement;
  private dialogue!: HTMLElement;
  private dialogueName!: HTMLElement;
  private dialogueRole!: HTMLElement;
  private dialoguePortrait!: HTMLCanvasElement;
  private requestRow!: HTMLElement;
  private treatCount!: HTMLElement;
  private hotbar!: HTMLElement;
  private timeLabel!: HTMLElement;
  private hungerFill!: HTMLElement;
  private tiredFill!: HTMLElement;
  private lifeFill!: HTMLElement;
  private mapCanvas!: HTMLCanvasElement;
  private mapCtx: CanvasRenderingContext2D | null = null;
  private dialogueText!: HTMLElement;
  private dialogueProgress!: HTMLElement;
  private inventory!: HTMLElement;
  private inventoryList!: HTMLElement;
  private inventoryEmpty!: HTMLElement;
  private crafting!: HTMLElement;
  private craftingList!: HTMLElement;
  private memory!: HTMLElement;
  private memoryTitle!: HTMLElement;
  private memoryText!: HTMLElement;
  private memoryNext!: HTMLButtonElement;
  private ending!: HTMLElement;
  private endingTitle!: HTMLElement;
  private endingText!: HTMLElement;

  private grid: CraftSlot[] = EMPTY_GRID();
  private picked: string | null = null;
  private showGuide = true;
  private dragged = false;

  private dialogueLines: string[] = [];
  private dialogueIndex = 0;
  private speakerId = 'villager';
  private typeTimer = 0;
  private typedChars = 0;

  mount(): void {
    this.placeLabel = must('place-label');
    this.questLine = must('quest-line');
    this.bayongCount = must('bayong-count');
    this.memoryCount = must('memory-count');
    this.toastEl = must('toast');
    this.prompt = must('prompt');
    this.promptText = must('prompt-label');
    this.dialogue = must('dialogue');
    this.dialogueName = must('dialogue-name');
    this.dialogueRole = must('dialogue-role');
    this.dialoguePortrait = must('dialogue-portrait');
    this.requestRow = must('request-row');
    this.treatCount = must('treat-count');
    this.hotbar = must('hotbar');
    this.timeLabel = must('time-label');
    this.hungerFill = must('hunger-fill');
    this.tiredFill = must('tired-fill');
    this.lifeFill = must('life-fill');
    this.mapCanvas = must('minimap');
    this.mapCtx = this.mapCanvas.getContext('2d');
    if (this.mapCtx) this.mapCtx.imageSmoothingEnabled = false;
    this.dialogueText = must('dialogue-text');
    this.dialogueProgress = must('dialogue-progress');
    this.inventory = must('inventory');
    this.inventoryList = must('inventory-list');
    this.inventoryEmpty = must('inventory-empty');
    this.crafting = must('crafting');
    this.craftingList = must('crafting-list');
    this.memory = must('memory');
    this.memoryTitle = must('memory-title');
    this.memoryText = must('memory-text');
    this.memoryNext = must('memory-next');
    this.ending = must('ending');
    this.endingTitle = must('ending-title');
    this.endingText = must('ending-text');

    must<HTMLButtonElement>('inventory-close').addEventListener('click', () => this.toggleInventory());
    must<HTMLButtonElement>('crafting-close').addEventListener('click', () => this.toggleCrafting());
    must<HTMLButtonElement>('ending-restart').addEventListener('click', () => this.onRestart?.());
    must<HTMLButtonElement>('ending-title-button').addEventListener('click', () => this.onReturnToTitle?.());
    this.dialogue.addEventListener('click', () => this.advanceDialogue());

    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
        const target = event.target;
        if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
        event.preventDefault();
      }
      if (!this.started || this.isOverlayOpen()) return;
      const slot = Number(event.key);
      if (slot >= 1 && slot <= 9) this.chooseHotbar(slot - 1);
    });

    this.applyTypography();
    this.unsubscribe?.();
    this.unsubscribe = gameState.subscribe(() => this.refresh());
    this.returnToTitle();
  }

  /** Headings and buttons use StardewValley. Everything smaller uses Pixelify Sans. */
  private applyTypography(): void {
    const display = [
      this.dialogueName,
      this.timeLabel,
      this.memoryTitle,
      this.endingTitle,
      ...document.querySelectorAll<HTMLElement>('#ui h2, #ui button'),
    ];
    for (const element of display) element.style.fontFamily = DISPLAY_FONT;

    const body = [
      this.placeLabel,
      this.questLine,
      this.bayongCount,
      this.memoryCount,
      this.dialogueRole,
      this.dialogueText,
      this.dialogueProgress,
      this.memoryText,
      this.endingText,
      this.toastEl,
      this.prompt,
    ];
    for (const element of body) element.style.fontFamily = BODY_FONT;
  }

  isStarted(): boolean {
    return this.started;
  }

  isDialogueOpen(): boolean {
    return !this.dialogue.hidden;
  }

  isOverlayOpen(): boolean {
    return (
      this.isDialogueOpen() ||
      !this.inventory.hidden ||
      !this.crafting.hidden ||
      !this.memory.hidden ||
      !this.ending.hidden
    );
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    document.body.classList.add('playing');
    const canvas = document.querySelector('canvas');
    if (canvas instanceof HTMLCanvasElement) {
      canvas.tabIndex = 0;
      canvas.focus();
    }
    this.refresh();
  }

  setPrompt(label: string | null): void {
    const next = label ?? '';
    if (next === this.promptLabel) return;
    this.promptLabel = next;
    this.prompt.hidden = next.length === 0;
    this.promptText.textContent = next;
  }

  toast(message: string): void {
    this.toastEl.hidden = false;
    this.toastEl.textContent = message;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.hidden = true;
    }, 2400);
  }

  showDialogue(name: string, role: string, lines: string[], speakerId = 'villager'): void {
    this.inventory.hidden = true;
    this.crafting.hidden = true;
    this.dialogueLines = lines;
    this.dialogueIndex = 0;
    this.speakerId = speakerId;
    this.dialogueName.textContent = name;
    this.dialogueRole.textContent = role;
    paintPortrait(this.dialoguePortrait, speakerId);
    this.dialogue.hidden = false;
    this.typeLine();
    this.syncChrome();
  }

  advanceDialogue(): void {
    if (this.dialogue.hidden) return;
    sound.tap();
    const full = this.dialogueLines[this.dialogueIndex] ?? '';
    if (this.typedChars < full.length) {
      this.finishLine();
      return;
    }
    this.dialogueIndex += 1;
    if (this.dialogueIndex >= this.dialogueLines.length) {
      this.closeDialogue();
      return;
    }
    this.typeLine();
  }

  toggleInventory(): void {
    if (!this.canOpenPanel()) return;
    this.crafting.hidden = true;
    this.inventory.hidden = !this.inventory.hidden;
    if (!this.inventory.hidden) this.renderInventory();
    this.syncChrome();
  }

  toggleCrafting(): void {
    if (!this.canOpenPanel()) return;
    this.inventory.hidden = true;
    const opening = this.crafting.hidden;
    this.crafting.hidden = !opening;
    if (opening) this.renderCrafting();
    else this.clearGrid();
    this.syncChrome();
  }

  closePanels(): void {
    if (!this.ending.hidden || this.memoryLocks) return;
    this.inventory.hidden = true;
    this.crafting.hidden = true;
    this.clearGrid();
    this.memory.hidden = true;
    this.closeDialogue();
    this.syncChrome();
  }

  dismissAll(): void {
    this.memoryLocks = false;
    this.inventory.hidden = true;
    this.crafting.hidden = true;
    this.clearGrid();
    this.memory.hidden = true;
    this.ending.hidden = true;
    this.closeDialogue();
    window.clearTimeout(this.toastTimer);
    this.toastEl.hidden = true;
    this.setPrompt(null);
    document.body.classList.remove('cutscene', 'minigame');
    this.syncChrome();
  }

  /** Drop every village panel and the HUD before TitleScene is shown again. */
  returnToTitle(): void {
    this.dismissAll();
    this.started = false;
    document.body.classList.remove('playing', 'talking', 'cutscene', 'minigame');
  }

  private canOpenPanel(): boolean {
    return this.started && !this.isDialogueOpen() && this.memory.hidden && this.ending.hidden && !this.memoryLocks;
  }

  private closeDialogue(): void {
    window.clearInterval(this.typeTimer);
    this.dialogue.hidden = true;
    this.dialogueLines = [];
    this.dialogueIndex = 0;
    this.typedChars = 0;
    this.syncChrome();
  }

  private typeLine(): void {
    window.clearInterval(this.typeTimer);
    const full = this.dialogueLines[this.dialogueIndex] ?? '';
    this.typedChars = 0;
    this.dialogueText.textContent = '';
    this.dialogueProgress.textContent = `${this.dialogueIndex + 1} / ${this.dialogueLines.length}`;
    let letters = 0;
    this.typeTimer = window.setInterval(() => {
      this.typedChars += 1;
      this.dialogueText.textContent = full.slice(0, this.typedChars);
      const glyph = full[this.typedChars - 1];
      if (glyph && glyph !== ' ') {
        letters += 1;
        if (letters % 3 === 0) sound.blip(this.speakerId);
      }
      if (this.typedChars >= full.length) window.clearInterval(this.typeTimer);
    }, 28);
  }

  private finishLine(): void {
    window.clearInterval(this.typeTimer);
    const full = this.dialogueLines[this.dialogueIndex] ?? '';
    this.typedChars = full.length;
    this.dialogueText.textContent = full;
  }

  private renderInventory(): void {
    const owned = ITEMS.filter((item) => gameState.count(item.id) > 0);
    this.inventoryEmpty.hidden = owned.length > 0;
    this.inventoryList.replaceChildren();

    for (const item of owned) {
      const row = document.createElement('li');
      row.className = 'bag-row';
      row.append(itemIcon(item.id));
      const copy = document.createElement('span');
      copy.className = 'bag-copy';
      const name = document.createElement('strong');
      name.style.fontFamily = BODY_FONT;
      name.textContent = item.name;
      const blurb = document.createElement('span');
      blurb.style.fontFamily = BODY_FONT;
      blurb.textContent = item.blurb;
      copy.append(name, blurb);
      const badge = document.createElement('span');
      badge.className = 'count-badge';
      badge.textContent = `x${gameState.count(item.id)}`;
      row.title = item.name;
      row.append(copy, badge);
      this.inventoryList.append(row);
    }
  }

  private renderCrafting(): void {
    this.craftingList.replaceChildren();
    const board = document.createElement('div');
    board.className = 'craft-board';

    const bag = document.createElement('div');
    bag.className = 'craft-bag';
    const bagNote = document.createElement('p');
    bagNote.className = 'note';
    bagNote.textContent = 'Click a piece, then a square. Drag works too.';
    bag.append(bagNote);
    const owned = ITEMS.filter((item) => item.kind === 'material' && gameState.count(item.id) > 0);
    if (owned.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'note';
      empty.textContent = 'The bayong has no pieces yet.';
      bag.append(empty);
    }
    for (const item of owned) {
      const free = this.freeCount(item.id);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'craft-chip';
      chip.dataset.item = item.id;
      chip.draggable = free > 0;
      chip.disabled = free <= 0;
      chip.setAttribute('aria-pressed', this.picked === item.id ? 'true' : 'false');
      chip.title = item.name;
      chip.append(itemIcon(item.id));
      const label = document.createElement('span');
      label.className = 'chip-name';
      label.textContent = item.name;
      const badge = document.createElement('span');
      badge.className = 'count-badge';
      badge.textContent = `x${Math.max(0, free)}`;
      chip.append(label, badge);
      chip.addEventListener('click', () => {
        if (this.dragged) return;
        this.picked = this.picked === item.id ? null : item.id;
        this.renderCrafting();
      });
      chip.addEventListener('dragstart', (event) => {
        this.dragged = true;
        event.dataTransfer?.setData('text/plain', item.id);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
      });
      chip.addEventListener('dragend', () => {
        window.setTimeout(() => {
          this.dragged = false;
        }, 0);
      });
      bag.append(chip);
    }
    bag.addEventListener('dragover', (event) => event.preventDefault());
    bag.addEventListener('drop', (event) => {
      event.preventDefault();
      const raw = event.dataTransfer?.getData('text/plain') ?? '';
      if (raw.startsWith('slot:')) this.takeSlot(Number(raw.slice(5)));
    });

    const table = document.createElement('div');
    table.className = 'craft-table';
    const slots = document.createElement('div');
    slots.className = 'craft-grid';
    slots.setAttribute('role', 'grid');
    slots.setAttribute('aria-label', 'Crafting grid');
    for (let index = 0; index < 9; index += 1) {
      const id = this.grid[index];
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = 'craft-slot';
      slot.dataset.slot = String(index);
      slot.draggable = Boolean(id);
      if (id) {
        const name = itemById(id)?.name ?? id;
        slot.title = name;
        slot.setAttribute('aria-label', name);
        slot.style.background = SWATCH[id] ?? '#c4a36a';
        slot.append(itemIcon(id));
      } else {
        slot.setAttribute('aria-label', 'Empty square');
      }
      slot.addEventListener('click', () => {
        if (this.dragged) return;
        if (this.grid[index]) this.takeSlot(index);
        else if (this.picked) this.place(index, this.picked);
      });
      slot.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        this.takeSlot(index);
      });
      slot.addEventListener('dragstart', (event) => {
        this.dragged = true;
        event.dataTransfer?.setData('text/plain', `slot:${index}`);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
      });
      slot.addEventListener('dragend', () => {
        window.setTimeout(() => {
          this.dragged = false;
        }, 0);
      });
      slot.addEventListener('dragover', (event) => event.preventDefault());
      slot.addEventListener('drop', (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.onDrop(index, event.dataTransfer?.getData('text/plain') ?? '');
      });
      slots.append(slot);
    }

    const status = gameState.gridStatus(this.grid);
    const statusLine = document.createElement('p');
    statusLine.id = 'craft-status';
    statusLine.className = status.ok ? 'have' : 'note';
    statusLine.textContent = status.message;

    const craft = document.createElement('button');
    craft.type = 'button';
    craft.id = 'craft-commit';
    craft.textContent = status.ok ? 'Craft' : 'Craft';
    craft.disabled = !status.ok;
    craft.dataset.state = status.ok ? 'ready' : 'wait';
    craft.addEventListener('click', () => this.commitGrid());

    const hint = document.createElement('p');
    hint.className = 'note';
    hint.textContent = 'Right-click a square to put a piece back.';
    table.append(slots, statusLine, craft, hint);

    const guide = document.createElement('div');
    guide.className = 'craft-guide';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.id = 'craft-guide';
    toggle.className = 'guide-toggle';
    toggle.setAttribute('aria-pressed', this.showGuide ? 'true' : 'false');
    toggle.textContent = this.showGuide ? 'Hide blueprints' : 'Blueprints';
    toggle.addEventListener('click', () => {
      this.showGuide = !this.showGuide;
      this.renderCrafting();
    });
    guide.append(toggle);
    if (this.showGuide) guide.append(this.blueprintBook());

    board.append(bag, table, guide);
    this.craftingList.append(board);
  }

  private blueprintBook(): HTMLElement {
    const book = document.createElement('div');
    book.id = 'craft-book';
    for (const recipe of RECIPES) {
      if (recipe.id === 'collar' && !gameState.collarHintUnlocked()) continue;
      const card = document.createElement('article');
      card.className = 'guide-card';
      const heading = document.createElement('h3');
      heading.textContent = gameState.crafted.has(recipe.id) ? `${recipe.name} · Made` : recipe.name;
      const mini = document.createElement('div');
      mini.className = 'mini-grid';
      for (const cell of recipe.pattern) {
        const square = document.createElement('span');
        square.className = 'mini-cell';
        if (cell) {
          const name = itemById(cell)?.name ?? cell;
          square.style.background = SWATCH[cell] ?? '#c4a36a';
          square.title = name;
          square.append(itemIcon(cell));
        }
        mini.append(square);
      }
      const needs = document.createElement('p');
      needs.textContent = recipe.needs
        .map((need) => {
          const name = itemById(need.id)?.name ?? need.id;
          const have = gameState.count(need.id);
          return `${have}/${need.qty} ${name}`;
        })
        .join(' · ');
      card.append(heading, mini, needs);
      book.append(card);
    }
    return book;
  }

  private freeCount(id: string): number {
    return gameState.count(id) - this.grid.filter((slot) => slot === id).length;
  }

  private place(index: number, id: string): void {
    const previous = this.grid[index] ?? null;
    if (previous === id) return;
    this.grid[index] = null;
    if (this.freeCount(id) < 1) {
      this.grid[index] = previous;
      return;
    }
    this.grid[index] = id;
    if (this.picked && this.freeCount(this.picked) <= 0) this.picked = null;
    if (gameState.heldId === id && this.freeCount(id) <= 0) gameState.selectHeld(null);
    this.renderCrafting();
  }

  private takeSlot(index: number): void {
    if (!this.grid[index]) return;
    this.grid[index] = null;
    this.renderCrafting();
  }

  private onDrop(index: number, raw: string): void {
    if (raw.startsWith('slot:')) {
      const from = Number(raw.slice(5));
      const id = this.grid[from];
      if (!id || from === index) return;
      const previous = this.grid[index] ?? null;
      this.grid[from] = previous;
      this.grid[index] = id;
      this.renderCrafting();
      return;
    }
    if (raw) this.place(index, raw);
  }

  private clearGrid(): void {
    this.grid = EMPTY_GRID();
    this.picked = null;
  }

  private commitGrid(): void {
    const slots = this.grid.slice();
    this.grid = EMPTY_GRID();
    const result = gameState.craftFromGrid(slots);
    if (!result.ok || !result.recipeId) {
      this.grid = slots;
      this.toast(result.message);
      this.renderCrafting();
      return;
    }
    this.picked = null;
    this.toast(result.message);
    const recipeId = result.recipeId;
    sound.craft();
    if ((recipeId === 'collar' || result.memoryId) && this.beginCutscene(recipeId)) return;
    if (recipeId === 'collar') {
      sound.yip();
      sound.collar();
      gameState.revealName();
      this.showEnding();
      return;
    }
    if (result.memoryId) this.openMemory(result.memoryId);
  }

  /** Pause the village and play the gathering game for this material. */
  openMinigame(data: MinigameLaunch): void {
    const village = window.game?.scene.getScene('village');
    if (!village?.scene.get('minigame')) return;
    this.inventory.hidden = true;
    this.crafting.hidden = true;
    this.clearGrid();
    this.memory.hidden = true;
    this.closeDialogue();
    document.body.classList.add('minigame');
    sound.playMinigame();
    this.syncChrome();
    if (village.scene.isActive('minigame')) village.scene.stop('minigame');
    village.scene.pause();
    village.scene.launch('minigame', data);
  }

  /** Called when the gathering game closes. A win puts the pieces in the bayong. */
  finishMinigame(success: boolean, data: MinigameLaunch): void {
    document.body.classList.remove('minigame');
    if (!this.started) return;
    sound.playCalm();
    gameState.spendEffort();
    if (success && gameState.gather(data.nodeId, data.itemId, data.qty)) {
      sound.gather();
      const name = itemById(data.itemId)?.name ?? 'Something';
      this.toast(`${name} × ${data.qty} added to your bayong.`);
    }
    this.syncChrome();
  }

  /** Fade the village into the memory. Returns false if the scene is not running. */
  private beginCutscene(recipeId: string): boolean {
    const village = window.game?.scene.getScene('village');
    if (!village?.scene.get('cutscene')) return false;
    this.inventory.hidden = true;
    this.crafting.hidden = true;
    this.memory.hidden = true;
    this.closeDialogue();
    document.body.classList.add('cutscene');
    this.syncChrome();
    if (village.scene.isActive('cutscene')) village.scene.stop('cutscene');
    village.scene.pause();
    village.scene.launch('cutscene', { recipeId });
    return true;
  }

  /** Called when the cutscene has faded out and the village is running again. */
  finishCutscene(ending: boolean): void {
    document.body.classList.remove('cutscene');
    if (!this.started) return;
    if (ending) {
      gameState.revealName();
      this.showEnding();
      return;
    }
    this.syncChrome();
  }

  private openMemory(id: string): void {
    const memory = memoryById(id);
    if (!memory) return;
    sound.yip();
    sound.chime();
    this.inventory.hidden = true;
    this.crafting.hidden = true;
    this.memoryTitle.textContent = memory.title;
    this.memoryText.textContent = memory.text;
    this.memoryLocks = false;
    this.memoryNext.textContent = 'Continue';
    this.memoryNext.onclick = () => {
      this.memory.hidden = true;
      this.syncChrome();
    };
    this.memory.hidden = false;
    this.syncChrome();
  }

  private showEnding(): void {
    const name = gameState.dogName || 'Bantay';
    this.endingTitle.textContent = ENDING.title.replaceAll('{name}', name);
    this.endingText.textContent = ENDING.text.replaceAll('{name}', name);
    this.inventory.hidden = true;
    this.crafting.hidden = true;
    this.memory.hidden = true;
    this.ending.hidden = false;
    sound.swell();
    this.syncChrome();
  }

  private refresh(): void {
    this.placeLabel.textContent = this.placeTitle();
    this.questLine.textContent = gameState.questText();
    this.bayongCount.textContent = `Bayong ${gameState.total()}`;
    this.memoryCount.textContent = `Memories ${gameState.memories.size}/${MEMORIES.length}`;
    this.refreshRequests();
    this.treatCount.textContent = `Treats ${gameState.count('treat')}/4`;
    this.refreshHotbar();
    this.syncVitals();
    if (!this.inventory.hidden) this.renderInventory();
    if (!this.crafting.hidden) this.renderCrafting();
  }

  private syncChrome(): void {
    document.body.classList.toggle('talking', this.isOverlayOpen());
  }

  /** Hunger, tiredness, and the time of day. Safe to call every frame. */
  syncVitals(): void {
    if (!this.hungerFill) return;
    const hunger = Math.round(gameState.hunger);
    const energy = Math.round(gameState.energy);
    const health = Math.round(gameState.health);
    this.hungerFill.style.width = `${hunger}%`;
    this.tiredFill.style.width = `${energy}%`;
    this.lifeFill.style.width = `${health}%`;
    this.hungerFill.parentElement?.parentElement?.classList.toggle('low', hunger <= 28);
    this.tiredFill.parentElement?.parentElement?.classList.toggle('low', energy <= 28);
    this.lifeFill.parentElement?.parentElement?.classList.toggle('low', health <= 28);
    const phase = gameState.phaseName();
    if (this.timeLabel.textContent !== phase) this.timeLabel.textContent = phase;
  }

  /** Full barangay, clipped to the round map, with the pup and the useful dots. */
  paintMap(terrain: HTMLCanvasElement, dogX: number, dogY: number, dots: MapDot[]): void {
    const ctx = this.mapCtx;
    if (!ctx) return;
    const size = this.mapCanvas.width;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(terrain, 0, 0, size, size);
    const px = (tile: number, span: number) => Math.round((tile / span) * size);
    const color: Record<MapDot['kind'], string> = {
      ask: '#ffe08a',
      villager: '#f6edd6',
      node: '#7dce4a',
      food: '#c4553a',
      rest: '#7eb6d6',
    };
    for (const dot of dots) {
      const x = px(dot.x, 48);
      const y = px(dot.y, 36);
      ctx.fillStyle = color[dot.kind];
      ctx.fillRect(x - 1, y - 1, 3, 3);
    }
    const dx = px(dogX, 48);
    const dy = px(dogY, 36);
    ctx.fillStyle = '#2a2118';
    ctx.fillRect(dx - 2, dy - 2, 5, 5);
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(dx - 1, dy - 1, 3, 3);
    ctx.restore();
  }

  private refreshRequests(): void {
    this.requestRow.replaceChildren();
    const met = REQUESTS.filter((request) => gameState.talked.has(request.npcId));
    this.requestRow.hidden = met.length === 0;
    for (const request of met) {
      const row = document.createElement('li');
      const delivered = gameState.delivered.has(request.craftId);
      const made = gameState.crafted.has(request.craftId);
      const word = request.item.replace(/^a /, '');
      const itemName = word.charAt(0).toUpperCase() + word.slice(1);
      const status = delivered ? 'Done' : made ? 'Bring' : itemName;
      row.className = delivered ? 'request-chip done' : 'request-chip';
      row.title = `${request.name}: ${status}`;
      const portrait = document.createElement('canvas');
      portrait.className = 'portrait';
      portrait.width = 16;
      portrait.height = 16;
      paintPortrait(portrait, request.npcId);
      const name = document.createElement('span');
      name.className = 'request-name';
      name.textContent = request.name;
      const label = document.createElement('span');
      label.className = 'request-status';
      label.textContent = status;
      row.append(portrait, name, label);
      this.requestRow.append(row);
    }
  }

  private shownCount(id: string): number {
    return Math.max(0, gameState.count(id) - this.grid.filter((slot) => slot === id).length);
  }

  private carriedIds(): string[] {
    const ids = ['treat', 'walis', 'banig', 'palayok', 'parol', 'collar'];
    return ids.filter((id) => this.shownCount(id) > 0);
  }

  private chooseHotbar(index: number): void {
    const id = this.carriedIds()[index];
    if (!id) return;
    gameState.selectHeld(gameState.heldId === id ? null : id);
  }

  private refreshHotbar(): void {
    const ids = this.carriedIds();
    this.hotbar.replaceChildren();
    this.hotbar.hidden = !this.started || ids.length === 0;
    ids.forEach((id, index) => {
      const slot = document.createElement('button');
      slot.type = 'button';
      slot.className = gameState.heldId === id ? 'hot-slot selected' : 'hot-slot';
      const recipe = recipeById(id);
      const name = recipe?.name ?? itemById(id)?.name ?? id;
      slot.title = name;
      slot.setAttribute('aria-label', `${index + 1}. ${name}`);
      slot.append(itemIcon(id));
      const count = document.createElement('span');
      count.className = 'hot-count';
      count.textContent = `x${this.shownCount(id)}`;
      slot.append(count);
      slot.addEventListener('click', () => this.chooseHotbar(index));
      this.hotbar.append(slot);
    });
  }

  /** The typed name stays a secret until the collar is finished. */
  private placeTitle(): string {
    if (!gameState.crafted.has('collar') || !gameState.nameRevealed) return 'LITTLE PUP · BARANGAY MALAYA';
    const name = (gameState.dogName || 'Bantay').toUpperCase();
    return `${name} · BARANGAY MALAYA`;
  }
}

export const ui = new UiManager();
