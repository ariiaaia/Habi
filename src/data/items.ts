/** Materials, the four crafts, and the collar they lead to. */

export type ItemKind = 'material' | 'craft' | 'collar';

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  blurb: string;
}

export const ITEMS: ItemDef[] = [
  {
    id: 'fiber',
    name: 'Coconut midribs',
    kind: 'material',
    blurb: 'Dried ribs from the palms, for a walis tingting.',
  },
  {
    id: 'twine',
    name: 'Rattan twine',
    kind: 'material',
    blurb: 'A twist of vine to bind the broom.',
  },
  {
    id: 'bamboo',
    name: 'Bamboo handle',
    kind: 'material',
    blurb: 'A short stick the broom can lean on.',
  },
  {
    id: 'rattan',
    name: 'River reeds',
    kind: 'material',
    blurb: 'Cool strips from the south bend, for a banig.',
  },
  {
    id: 'dye',
    name: 'Natural dye',
    kind: 'material',
    blurb: 'A little color for the woven mat.',
  },
  {
    id: 'border',
    name: 'Woven border',
    kind: 'material',
    blurb: 'A finished edge so the mat holds its shape.',
  },
  {
    id: 'clay',
    name: 'River clay',
    kind: 'material',
    blurb: 'Warm in the hands, the start of a palayok.',
  },
  {
    id: 'kindling',
    name: 'Dry kindling',
    kind: 'material',
    blurb: 'Small sticks to warm the pot.',
  },
  {
    id: 'pebbles',
    name: 'River pebbles',
    kind: 'material',
    blurb: 'Smooth stones to steady the clay.',
  },
  {
    id: 'papel',
    name: 'Colored paper',
    kind: 'material',
    blurb: 'Red, gold, and green scraps for a parol.',
  },
  {
    id: 'strips',
    name: 'Bamboo strips',
    kind: 'material',
    blurb: 'Thin sticks that hold the star open.',
  },
  {
    id: 'wick',
    name: 'Lantern wick',
    kind: 'material',
    blurb: 'A short wick so the star can glow.',
  },
  {
    id: 'bell',
    name: 'Brass bell',
    kind: 'material',
    blurb: 'Mang Berto kept this in a glass jar.',
  },
  {
    id: 'treat',
    name: 'Special treat',
    kind: 'material',
    blurb: 'A thank-you from a neighbor. Four of these finish the collar.',
  },
  {
    id: 'walis',
    name: 'Walis Tingting',
    kind: 'craft',
    blurb: 'A small broom of coconut midribs.',
  },
  {
    id: 'banig',
    name: 'Banig',
    kind: 'craft',
    blurb: 'A mat of woven reeds.',
  },
  {
    id: 'palayok',
    name: 'Clay Palayok',
    kind: 'craft',
    blurb: 'A round clay pot, still warm from the sun.',
  },
  {
    id: 'parol',
    name: 'Parol',
    kind: 'craft',
    blurb: 'A star lantern that glows along the eaves.',
  },
  {
    id: 'collar',
    name: 'Name collar',
    kind: 'collar',
    blurb: 'A small tag worn smooth with love.',
  },
];

export function itemById(id: string): ItemDef | undefined {
  return ITEMS.find((item) => item.id === id);
}
