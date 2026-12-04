import { itemById } from '../data/items';
import { memoryById } from '../data/memories';
import { patternMatches, RECIPES, recipeById, TRADITIONAL_CRAFTS, type CraftSlot } from '../data/recipes';

type Listener = () => void;

export interface CraftResult {
  ok: boolean;
  message: string;
  memoryId?: string;
  recipeId?: string;
}

export interface GridStatus {
  ok: boolean;
  message: string;
  recipeId?: string;
}

/**
 * One shared store for the bayong, who you have spoken to,
 * what you have gathered, and which memories have come back.
 * The HTML overlay and the Phaser scene both read this.
 */
class GameState {
  inventory: Record<string, number> = {};
  talked = new Set<string>();
  gathered = new Set<string>();
  crafted = new Set<string>();
  memories = new Set<string>();
  flags = new Set<string>();
  /** Name typed on the title screen. Kept when the afternoon starts over. */
  dogName = 'Bantay';
  /** Set when the collar cutscene shows the tag. The HUD waits for this. */
  nameRevealed = false;
  /** Craft the dog is carrying, chosen from the hotbar. */
  heldId: string | null = null;
  /** Crafts that have been walked to the villager who asked. */
  delivered = new Set<string>();
  /** One special treat from each finished delivery. */
  treats = new Set<string>();
  /** 100 is a full belly. It eases down while the pup is out walking. */
  hunger = 100;
  /** 100 is wide awake. It eases down into tiredness. */
  energy = 100;
  /** Slips while the pup is hungry or tired. Food and sleep bring it back. */
  health = 100;
  healthDropping = false;
  /** Milliseconds through the day. Morning, afternoon, sunset, then night. */
  dayMs = 0;
  private hungerWarned = false;
  private tiredWarned = false;
  private healthWarned = false;

  private listeners = new Set<Listener>();

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  count(id: string): number {
    return this.inventory[id] ?? 0;
  }

  total(): number {
    let sum = 0;
    for (const qty of Object.values(this.inventory)) sum += qty;
    return sum;
  }

  private put(id: string, qty: number): void {
    this.inventory[id] = this.count(id) + qty;
  }

  private take(id: string, qty: number): void {
    this.inventory[id] = this.count(id) - qty;
  }

  hasFound(itemId: string): boolean {
    return this.flags.has(`found:${itemId}`);
  }

  setDogName(raw: string): void {
    const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 16);
    this.dogName = cleaned.length > 0 ? cleaned : 'Bantay';
    this.emit();
  }

  /** The collar tag has been shown. Villagers may use the name after this. */
  revealName(): void {
    if (this.nameRevealed) return;
    this.nameRevealed = true;
    this.emit();
  }

  markTalked(id: string): void {
    if (this.talked.has(id)) return;
    this.talked.add(id);
    this.emit();
  }

  /** Returns true the first time this gift is handed over. */
  giveGift(flag: string, itemId: string, qty: number): boolean {
    if (this.flags.has(flag)) return false;
    this.flags.add(flag);
    this.flags.add(`found:${itemId}`);
    this.put(itemId, qty);
    this.emit();
    return true;
  }

  gather(nodeId: string, itemId: string, qty = 1): boolean {
    if (this.gathered.has(nodeId)) return false;
    this.gathered.add(nodeId);
    this.flags.add(`found:${itemId}`);
    this.put(itemId, Math.max(1, qty));
    this.emit();
    return true;
  }

  canCraft(recipeId: string): boolean {
    const recipe = recipeById(recipeId);
    if (!recipe || this.crafted.has(recipe.id)) return false;
    if (recipe.id === 'collar' && !this.collarHintUnlocked()) return false;
    return recipe.needs.every((need) => this.count(need.id) >= need.qty);
  }

  craft(recipeId: string): CraftResult {
    const recipe = recipeById(recipeId);
    if (!recipe) return { ok: false, message: 'That recipe is not in the book.' };
    if (this.crafted.has(recipe.id)) return { ok: false, message: 'You already made that.' };
    if (recipe.id === 'collar' && !this.collarHintUnlocked()) {
      return { ok: false, message: 'The four treats come first.' };
    }

    for (const need of recipe.needs) {
      if (this.count(need.id) < need.qty) {
        const name = itemById(need.id)?.name ?? 'something';
        return { ok: false, message: `You still need ${name}.` };
      }
    }

    for (const need of recipe.needs) this.take(need.id, need.qty);
    this.put(recipe.result, recipe.resultQty);
    this.crafted.add(recipe.id);
    if (recipe.memoryId) this.memories.add(recipe.memoryId);
    if (this.count(recipe.result) > 0) this.heldId = recipe.result;
    this.emit();

    const memory = recipe.memoryId ? memoryById(recipe.memoryId) : undefined;
    return {
      ok: true,
      message: `${recipe.name} is in your bayong.`,
      memoryId: memory?.id,
      recipeId: recipe.id,
    };
  }

  /** What the current 3×3 arrangement would make. Does not spend anything. */
  gridStatus(slots: CraftSlot[]): GridStatus {
    const recipe = RECIPES.find((entry) => patternMatches(entry, slots));
    if (!recipe) return { ok: false, message: 'Match a blueprint on the grid.' };
    if (this.crafted.has(recipe.id)) return { ok: false, message: 'You already made that.' };
    if (recipe.id === 'collar' && !this.collarHintUnlocked()) {
      return { ok: false, message: 'The four treats come first.' };
    }
    for (const need of recipe.needs) {
      if (this.count(need.id) < need.qty) {
        const name = itemById(need.id)?.name ?? 'something';
        return { ok: false, message: `You still need ${name}.` };
      }
    }
    return { ok: true, message: `${recipe.name} is ready.`, recipeId: recipe.id };
  }

  /** Spend the placed pieces when they match a blueprint. */
  craftFromGrid(slots: CraftSlot[]): CraftResult {
    const status = this.gridStatus(slots);
    if (!status.ok || !status.recipeId) return { ok: false, message: status.message };
    return this.craft(status.recipeId);
  }

  /** The porch bed opens once the four crafts exist, before they are delivered. */
  craftsDone(): boolean {
    return TRADITIONAL_CRAFTS.every((id) => this.crafted.has(id));
  }

  /** The name collar opens once each villager has given a treat. */
  collarHintUnlocked(): boolean {
    return this.treats.size >= TRADITIONAL_CRAFTS.length;
  }

  /** Choose a carried craft, or clear the paws when id is null. */
  selectHeld(id: string | null): void {
    if (id && this.count(id) < 1) return;
    this.heldId = id;
    this.emit();
  }

  /** Hand the held craft to the villager who asked for it. */
  tryDeliver(craftId: string): boolean {
    if (this.delivered.has(craftId) || this.heldId !== craftId || this.count(craftId) < 1) return false;
    this.take(craftId, 1);
    this.delivered.add(craftId);
    this.treats.add(craftId);
    this.put('treat', 1);
    if (this.count(craftId) < 1) this.heldId = null;
    this.emit();
    return true;
  }

  phaseIndex(): number {
    return Math.floor(this.dayMs / PHASE_MS) % 4;
  }

  phaseName(): string {
    return PHASES[this.phaseIndex()] ?? 'MORNING';
  }

  /** Flat tint for the village. Alpha stays low so the pixels stay crisp. */
  skyTint(): { color: number; alpha: number } {
    if (this.phaseIndex() === 1) return { color: 0xffe0a8, alpha: 0.1 };
    if (this.phaseIndex() === 2) return { color: 0xff7a28, alpha: 0.28 };
    if (this.phaseIndex() === 3) return { color: 0x101830, alpha: 0.5 };
    return { color: 0xfff1c9, alpha: 0.04 };
  }

  /** Called while the pup is free to wander. Dialogue and panels do not call this. */
  tickWorld(ms: number, moving: boolean): void {
    const step = Math.max(0, Math.min(80, ms));
    this.dayMs = (this.dayMs + step) % (PHASE_MS * 4);
    const seconds = step / 1000;
    const pace = moving ? 1 : 0.35;
    this.hunger = Math.max(0, this.hunger - seconds * 1.15 * pace);
    this.energy = Math.max(0, this.energy - seconds * 0.9 * pace);
    const before = this.health;
    this.health = Math.max(0, this.health - seconds * this.lifeDrain());
    this.healthDropping = this.health < before;
  }

  /** Empty or low hunger and tiredness wear the pup down. */
  private lifeDrain(): number {
    const empty = this.hunger <= 0 || this.energy <= 0;
    const hungry = this.hunger <= 28;
    const tired = this.energy <= 28;
    if (empty) return 6;
    if (hungry && tired) return 2.2;
    if (hungry || tired) return 0.8;
    return 0;
  }

  /** A gathering game costs a little of both. */
  spendEffort(): void {
    this.hunger = Math.max(0, this.hunger - 6);
    this.energy = Math.max(0, this.energy - 8);
  }

  eat(): void {
    this.hunger = Math.min(100, this.hunger + 58);
    this.health = Math.min(100, this.health + 36);
    if (this.hunger > 45) this.hungerWarned = false;
    if (this.health > 20) this.healthWarned = false;
  }

  nibble(): void {
    this.hunger = Math.min(100, this.hunger + 22);
    this.health = Math.min(100, this.health + 12);
    if (this.hunger > 45) this.hungerWarned = false;
    if (this.health > 20) this.healthWarned = false;
  }

  /** A snooze fills tiredness and life, and brings the morning back. */
  rest(): void {
    this.energy = 100;
    this.health = 100;
    this.dayMs = 0;
    this.tiredWarned = false;
    this.healthWarned = false;
  }

  /** One quiet line when a bar first runs low. Empty when nothing new is wrong. */
  noteNeeds(): string | null {
    if (this.hunger > 45) this.hungerWarned = false;
    if (this.energy > 45) this.tiredWarned = false;
    if (this.hunger <= 28 && !this.hungerWarned) {
      this.hungerWarned = true;
      return 'Your stomach is rumbling. A bowl or a treat would help.';
    }
    if (this.energy <= 28 && !this.tiredWarned) {
      this.tiredWarned = true;
      return 'Your paws feel heavy. A mat or a porch would be good.';
    }
    return null;
  }

  /** A line the first time life runs out. Empty otherwise. */
  noteHealth(): string | null {
    if (this.health > 20) this.healthWarned = false;
    if (this.health <= 0 && !this.healthWarned) {
      this.healthWarned = true;
      return 'Your paws give out. Eat, or find a place to sleep.';
    }
    return null;
  }

  questText(): string {
    if (this.crafted.has('collar')) return 'The collar is whole. The name came back with it.';
    const met = (entry: CraftRequest) => this.talked.has(entry.npcId);
    const carrying = REQUESTS.find(
      (entry) => met(entry) && this.crafted.has(entry.craftId) && !this.delivered.has(entry.craftId),
    );
    if (carrying) return `Select ${carrying.item} and walk it to ${carrying.name}.`;

    if (!this.collarHintUnlocked()) {
      const next = REQUESTS.find((entry) => met(entry) && !this.crafted.has(entry.craftId));
      if (next) {
        if (this.craftReady(next.craftId)) return `Press C. ${next.name} is waiting for ${next.item}.`;
        return `${next.name} asked for ${next.item}. ${next.hint}`;
      }
      if (REQUESTS.some((entry) => !met(entry))) return 'Wander the barangay and talk to the neighbors you meet.';
    }

    if (!this.hasFound('bell')) return 'Lola says a collar is still unfinished. Ask Mang Berto at the sari-sari.';
    return 'Press C and finish the name collar.';
  }

  reset(): void {
    this.inventory = {};
    this.talked.clear();
    this.gathered.clear();
    this.crafted.clear();
    this.memories.clear();
    this.flags.clear();
    this.nameRevealed = false;
    this.hunger = 100;
    this.energy = 100;
    this.health = 100;
    this.healthDropping = false;
    this.dayMs = 0;
    this.hungerWarned = false;
    this.tiredWarned = false;
    this.healthWarned = false;
    this.heldId = null;
    this.delivered.clear();
    this.treats.clear();
    this.emit();
  }

  private craftReady(craftId: string): boolean {
    const recipe = recipeById(craftId);
    if (!recipe) return false;
    return recipe.needs.every((need) => this.hasFound(need.id));
  }
}

const PHASE_MS = 45000;
const PHASES = ['MORNING', 'AFTERNOON', 'SUNSET', 'NIGHT'] as const;

export interface CraftRequest {
  npcId: string;
  name: string;
  craftId: string;
  item: string;
  where: string;
  hint: string;
}

export const REQUESTS: CraftRequest[] = [
  {
    npcId: 'ate-luz',
    name: 'Ate Luz',
    craftId: 'walis',
    item: 'a walis',
    where: 'She is at her porch, west of the plaza.',
    hint: 'West of the plaza: midribs, rattan twine, and a bamboo handle. Press E to play.',
  },
  {
    npcId: 'lola-remedios',
    name: 'Lola Remedios',
    craftId: 'banig',
    item: 'a banig',
    where: 'She is by the well in the plaza.',
    hint: 'South of the plaza: reeds, dye, and a woven border. Press E to play.',
  },
  {
    npcId: 'mang-tomas',
    name: 'Mang Tomas',
    craftId: 'palayok',
    item: 'a palayok',
    where: 'He is by the east houses, near the kitchen.',
    hint: 'The east bank: clay, kindling, and pebbles. Press E to play.',
  },
  {
    npcId: 'kuya-jun',
    name: 'Kuya Jun',
    craftId: 'parol',
    item: 'a parol',
    where: 'He is east of the plaza, where the lamps stand.',
    hint: 'East of the plaza: paper, bamboo strips, and a wick. Press E to play.',
  },
];

export const gameState = new GameState();
