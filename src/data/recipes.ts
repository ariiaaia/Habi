/** What each craft consumes, and which memory it gives back. */

export interface RecipeNeed {
  id: string;
  qty: number;
}

/** One cell of the 3×3 table. Null is an empty square. */
export type CraftSlot = string | null;

export interface RecipeDef {
  id: string;
  name: string;
  result: string;
  resultQty: number;
  needs: RecipeNeed[];
  /** Nine cells, row by row. The grid must match this exactly. */
  pattern: CraftSlot[];
  memoryId?: string;
  hint: string;
}

/** These four must be finished before the name collar can be made. */
export const TRADITIONAL_CRAFTS = ['walis', 'banig', 'palayok', 'parol'] as const;

/**
 * Walis, top to bottom: two midribs, then twine and the handle.
 * . M .
 * . M .
 * T . H
 */
const WALIS_PATTERN: CraftSlot[] = [null, 'fiber', null, null, 'fiber', null, 'twine', null, 'bamboo'];

/**
 * Banig: a row of reeds, then dye, then the border.
 * R R .
 * . D .
 * . B .
 */
const BANIG_PATTERN: CraftSlot[] = ['rattan', 'rattan', null, null, 'dye', null, null, 'border', null];

/**
 * Palayok: clay stacked, kindling on the left, pebbles on the right.
 * . C .
 * K C P
 * . . .
 */
const PALAYOK_PATTERN: CraftSlot[] = [null, 'clay', null, 'kindling', 'clay', 'pebbles', null, null, null];

/**
 * Parol: strips above, paper on either side of the wick.
 * . S .
 * P W P
 * . . .
 */
const PAROL_PATTERN: CraftSlot[] = [null, 'strips', null, 'papel', 'wick', 'papel', null, null, null];

/** Four treats around the bell. */
const COLLAR_PATTERN: CraftSlot[] = [null, 'treat', null, 'treat', 'bell', 'treat', null, 'treat', null];

function needsFrom(pattern: CraftSlot[]): RecipeNeed[] {
  const qty = new Map<string, number>();
  for (const cell of pattern) {
    if (!cell) continue;
    qty.set(cell, (qty.get(cell) ?? 0) + 1);
  }
  return [...qty.entries()].map(([id, count]) => ({ id, qty: count }));
}

export const RECIPES: RecipeDef[] = [
  {
    id: 'walis',
    name: 'Walis Tingting',
    result: 'walis',
    resultQty: 1,
    pattern: WALIS_PATTERN,
    needs: needsFrom(WALIS_PATTERN),
    memoryId: 'walis',
    hint: 'Two midribs down the middle. Twine and the bamboo handle on the bottom row.',
  },
  {
    id: 'banig',
    name: 'Banig',
    result: 'banig',
    resultQty: 1,
    pattern: BANIG_PATTERN,
    needs: needsFrom(BANIG_PATTERN),
    memoryId: 'banig',
    hint: 'Two reeds on the top row, dye in the center, and the border below.',
  },
  {
    id: 'palayok',
    name: 'Clay Palayok',
    result: 'palayok',
    resultQty: 1,
    pattern: PALAYOK_PATTERN,
    needs: needsFrom(PALAYOK_PATTERN),
    memoryId: 'palayok',
    hint: 'Two pieces of clay, kindling on the left, pebbles on the right.',
  },
  {
    id: 'parol',
    name: 'Parol',
    result: 'parol',
    resultQty: 1,
    pattern: PAROL_PATTERN,
    needs: needsFrom(PAROL_PATTERN),
    memoryId: 'parol',
    hint: 'Strips on top. Paper on either side of the wick.',
  },
  {
    id: 'collar',
    name: 'Name collar',
    result: 'collar',
    resultQty: 1,
    pattern: COLLAR_PATTERN,
    needs: needsFrom(COLLAR_PATTERN),
    hint: 'Four special treats around the bell.',
  },
];

export function recipeById(id: string): RecipeDef | undefined {
  return RECIPES.find((recipe) => recipe.id === id);
}

export function patternMatches(recipe: RecipeDef, slots: CraftSlot[]): boolean {
  if (slots.length !== recipe.pattern.length) return false;
  return recipe.pattern.every((cell, index) => (cell ?? null) === (slots[index] ?? null));
}
