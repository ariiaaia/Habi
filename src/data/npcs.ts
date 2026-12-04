import { TRADITIONAL_CRAFTS } from './recipes';
import { gameState } from '../state/gameState';

/** People in Barangay Malaya. Positions are tile coordinates. */

export interface NpcGift {
  flag: string;
  itemId: string;
  qty: number;
  toast: string;
}

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  x: number;
  y: number;
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  dress?: boolean;
  lines: string[];
  gift?: NpcGift;
}

export const NPCS: NpcDef[] = [
  {
    id: 'lola-remedios',
    name: 'Lola Remedios',
    role: 'By the well',
    x: 20,
    y: 18,
    skin: '#c68642',
    hair: '#e6e0d4',
    shirt: '#f0e2bc',
    pants: '#6e3a4c',
    dress: true,
    lines: [
      'You came back, little pup. The well has not moved.',
      'I want a banig again. Cool reeds, so tired paws have somewhere to rest.',
      'Walk the barangay and talk to the people you meet. They will tell you what they need.',
    ],
  },
  {
    id: 'mang-berto',
    name: 'Mang Berto',
    role: 'Sari-sari store',
    x: 36,
    y: 19,
    skin: '#a86b3c',
    hair: '#6e675e',
    shirt: '#3a6ea5',
    pants: '#3d342c',
    lines: [
      'Ay, good boy. The store is the same, and so is the jar on the shelf.',
      'This bell has been sitting here. Throwing it out felt wrong. Take it.',
    ],
    gift: {
      flag: 'gift-bell',
      itemId: 'bell',
      qty: 1,
      toast: 'Brass bell added to your bayong.',
    },
  },
  {
    id: 'ate-luz',
    name: 'Ate Luz',
    role: 'At her loom',
    x: 14,
    y: 19,
    skin: '#d29a5a',
    hair: '#1c1410',
    shirt: '#2f6b62',
    pants: '#2c3d55',
    dress: true,
    lines: [
      'The porch and the yard need a walis, little friend. Midribs, twine, and a bamboo handle are west of the plaza.',
      'Sit if your paws hurt. The mat is yours until the sweeping is done.',
    ],
  },
  {
    id: 'mang-tomas',
    name: 'Mang Tomas',
    role: 'By the kitchen',
    x: 31,
    y: 26,
    skin: '#a86b3c',
    hair: '#2a2118',
    shirt: '#c4553a',
    pants: '#3d342c',
    lines: [
      'The kitchen is waiting on a palayok, buddy. Clay, kindling, and pebbles sit on the east bank.',
      'A warm pot, a warm meal. That is the whole wish.',
    ],
  },
  {
    id: 'kuya-jun',
    name: 'Kuya Jun',
    role: 'Evening plaza',
    x: 27,
    y: 15,
    skin: '#c68642',
    hair: '#1c1410',
    shirt: '#e2b143',
    pants: '#2c3d55',
    lines: [
      'The plaza goes dark too early, buddy. I want a parol over the lamps.',
      'Paper, bamboo strips, and a wick are east of here. E starts the little game.',
    ],
  },
  {
    id: 'kuya-danilo',
    name: 'Kuya Danilo',
    role: 'In the palay',
    x: 12,
    y: 6,
    skin: '#8d5524',
    hair: '#1c1410',
    shirt: '#b08958',
    pants: '#3d342c',
    lines: [
      'The palay is heavy this year, buddy. These paddies remember every foot that crossed them.',
      'If you see mud on the bund, that is the carabao’s opinion of straight lines.',
    ],
  },
  {
    id: 'nene-maya',
    name: 'Nene Maya',
    role: 'South of the road',
    x: 18,
    y: 23,
    skin: '#e0ac7a',
    hair: '#2a2118',
    shirt: '#e2b143',
    pants: '#3a6ea5',
    lines: [
      'Are you the one Lola talks about? She smiles, then forgets why, buddy.',
      'I can run faster than you. I checked.',
    ],
  },
];

/** How many of the four traditional crafts are finished. The collar is separate. */
function madeCount(): number {
  return TRADITIONAL_CRAFTS.filter((id) => gameState.crafted.has(id)).length;
}

function spoken(id: string): string[] {
  return NPCS.find((npc) => npc.id === id)?.lines ?? [];
}

/**
 * What an NPC says right now.
 * Lines step forward at 0 crafts, 1–2, 3, and all 4 (the collar is still waiting).
 * Nobody speaks the labrador's name until the collar tag has been seen.
 * Lola mentions that collar only after the four crafts.
 */
export function linesFor(npc: NpcDef): string[] {
  if (gameState.crafted.has('collar') && gameState.nameRevealed) return afterCollar(npc);
  const made = madeCount();
  if (npc.id === 'lola-remedios') return lolaLines(made);
  if (npc.id === 'mang-berto') return bertoLines(made);
  if (npc.id === 'ate-luz') return luzLines(made);
  if (npc.id === 'mang-tomas') return tomasLines(made);
  if (npc.id === 'kuya-jun') return junLines(made);
  if (npc.id === 'kuya-danilo') return daniloLines(made);
  if (npc.id === 'nene-maya') return neneLines(made);
  return npc.lines;
}

function lolaLines(made: number): string[] {
  const banig = gameState.crafted.has('banig')
    ? ['The banig is woven, little pup. Tired paws have a cool place again.']
    : ['Bring me a banig when you can, little pup. Tired paws need somewhere cool to rest.'];
  if (made >= 4) {
    return [
      'The fog is thinner, little pup. I can see what is still missing.',
      'A small collar, and the bell Mang Berto has kept in a jar.',
      'Fit them. The name stays quiet until the collar is whole.',
      ...banig,
    ];
  }
  if (made === 3) {
    return [
      'The afternoon is clearer, little pup. Something old is still waiting.',
      'When it is made, I will know what the fog was keeping.',
      ...banig,
    ];
  }
  if (made >= 1) {
    return [
      'You made something, little pup. A little of the fog went with it.',
      'Keep walking. Ask the neighbors. They will say what they are missing.',
      ...banig,
    ];
  }
  return spoken('lola-remedios');
}

function bertoLines(made: number): string[] {
  const held = gameState.flags.has('gift-bell');
  if (made >= 4) {
    return held
      ? [
          'The bell is in your bayong, buddy. It was waiting for a collar.',
          'Lola can tell you the rest. The name stays quiet until that collar is whole.',
        ]
      : [
          'Four crafts, buddy. The jar on the shelf still has one thing in it.',
          'This bell has been sitting here. Throwing it out felt wrong. Take it.',
        ];
  }
  if (made === 3) {
    return [
      'Three finished, good boy. You smell like the yard and the kitchen.',
      held
        ? 'The bell is already with you. It can wait until the last craft is done.'
        : 'There is a bell in the jar. It can wait until the last craft is done.',
    ];
  }
  if (made >= 1) {
    return [
      'You have been busy, good boy. The store feels warmer when you visit.',
      held ? 'The jar is lighter. That felt right.' : 'The jar on the shelf is the same. It can wait its turn.',
    ];
  }
  if (held) {
    return [
      'Ay, good boy. The store is the same, and the jar is empty now.',
      'That bell belongs with you. I am glad it left the shelf.',
    ];
  }
  return spoken('mang-berto');
}

function luzLines(made: number): string[] {
  const walis = gameState.crafted.has('walis')
    ? ['The yard is swept, little friend. The porch can breathe.']
    : ['I still need that walis, little friend. The yard keeps collecting the afternoon.'];
  if (made >= 4) {
    return [
      'All four, little friend. The loom feels quieter, like the house before supper.',
      'Lola has been looking toward the store. Something small is still unfinished.',
      ...walis,
    ];
  }
  if (made === 3) {
    return [
      'Three memories beside you, little friend. One strip of the afternoon is left.',
      'Sit if your paws hurt. A mat can spare a breath.',
      ...walis,
    ];
  }
  if (made >= 1) {
    return [
      'Your paws have been working, little friend. I can hear it in the way you stand.',
      'You used to steal the strips. I still let you.',
      ...walis,
    ];
  }
  return spoken('ate-luz');
}

function tomasLines(made: number): string[] {
  const pot = gameState.crafted.has('palayok')
    ? ['The palayok is on the fire, buddy. Supper smells like itself again.']
    : ['The stove is still waiting on that palayok, buddy. The east bank has the clay.'];
  if (made >= 4) {
    return ['Four crafts, and the kitchen is warm, buddy.', 'Stay if you want a bite. The pot can spare it.', ...pot];
  }
  if (made >= 1) {
    return ['You have been working those paws, buddy. The kitchen noticed.', ...pot];
  }
  return spoken('mang-tomas');
}

function junLines(made: number): string[] {
  const star = gameState.crafted.has('parol')
    ? ['The parol is up, buddy. The plaza has a light that waits for evening.']
    : ['I am still hoping for that parol, buddy. Paper and a wick, east of the plaza.'];
  if (made >= 4) {
    return ['The evening has something to glow for, buddy.', 'Walk under it when the lamps wake up.', ...star];
  }
  if (made >= 1) {
    return ['You keep coming back brighter, buddy.', ...star];
  }
  return spoken('kuya-jun');
}

function daniloLines(made: number): string[] {
  if (made >= 4) {
    return [
      'The palay bows when the wind comes through, buddy. You look lighter than you did.',
      'Four things made, and still you walk like someone saving a secret.',
    ];
  }
  if (made === 3) {
    return [
      'Three down, buddy. The bund is a good place to think about the last one.',
      'The carabao has not moved. Some work takes the time it takes.',
    ];
  }
  if (made >= 1) {
    return [
      'You made something with those paws, buddy. The paddies like a careful worker.',
      'If you see mud on the bund, that is the carabao’s opinion of straight lines.',
    ];
  }
  return spoken('kuya-danilo');
}

function neneLines(made: number): string[] {
  if (made >= 4) {
    return [
      'Lola smiled longer that time, buddy. She almost said something and then did not.',
      'I can still run faster than you. The afternoon is not a race, though.',
    ];
  }
  if (made === 3) {
    return [
      'You keep coming back with something new, buddy. One more and even I will be impressed.',
      'Are you the one Lola talks about? She smiles more now.',
    ];
  }
  if (made >= 1) {
    return [
      'You look like you remembered a little, buddy. Not the big thing. A warm thing.',
      'I can run faster than you. I checked again.',
    ];
  }
  return spoken('nene-maya');
}

/** After the tag is seen, only Lola says the name. Everyone else keeps a nickname. */
function afterCollar(npc: NpcDef): string[] {
  const name = gameState.dogName || 'Bantay';
  if (npc.id === 'lola-remedios') {
    return [`${name}. There. That is the name, little pup.`, 'You are home. Warm, whole, and not forgotten.'];
  }
  if (npc.id === 'mang-berto') {
    return [
      'The bell found its collar, good boy. The jar can hold candy now.',
      'You look like yourself again. The store will keep a shade for you.',
    ];
  }
  if (npc.id === 'ate-luz') {
    return [
      'There you are, little friend. The floor is warm if you want the banig.',
      'I will leave a strip loose. Some habits should stay.',
    ];
  }
  if (npc.id === 'kuya-danilo') {
    return ['The palay knows you, buddy. It always did.', 'Rest if you want. The bund is not going anywhere.'];
  }
  if (npc.id === 'mang-tomas') {
    return [
      'The pot stays warm for you, buddy. Come by when you are hungry.',
      'A full kitchen is a quiet kind of thanks.',
    ];
  }
  if (npc.id === 'kuya-jun') {
    return [
      'The parol knows the way home, buddy. So do you.',
      'I will light it again tomorrow. That is the easy part now.',
    ];
  }
  if (npc.id === 'nene-maya') {
    return [
      'Lola said your name and then laughed, buddy. I heard her.',
      'I can still run faster. That part did not change.',
    ];
  }
  return npc.lines;
}
