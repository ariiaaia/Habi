/** Where each material waits, and which short game grants it. */

import { RECIPES } from './recipes';

export type MinigameKind = 'tinik' | 'ring' | 'wheel' | 'sipa' | 'meter';
export type GatherLevel = 1 | 2 | 3;

export interface GatherNode {
  nodeId: string;
  itemId: string;
  kind: MinigameKind;
  level: GatherLevel;
  preferX: number;
  preferY: number;
  /** Sand along the river. Otherwise a grass tile. */
  sand: boolean;
  texture: string;
  tint: number;
  /** One win grants the full amount that craft asks for. */
  qty: number;
}

export interface MinigameLaunch {
  nodeId: string;
  itemId: string;
  kind: MinigameKind;
  level: GatherLevel;
  title: string;
  qty: number;
}

function qtyFor(itemId: string): number {
  for (const recipe of RECIPES) {
    const need = recipe.needs.find((entry) => entry.id === itemId);
    if (need) return need.qty;
  }
  return 1;
}

function node(
  itemId: string,
  kind: MinigameKind,
  level: GatherLevel,
  preferX: number,
  preferY: number,
  sand: boolean,
  texture: string,
  tint: number,
): GatherNode {
  return {
    nodeId: `node-${itemId}`,
    itemId,
    kind,
    level,
    preferX,
    preferY,
    sand,
    texture,
    tint,
    qty: qtyFor(itemId),
  };
}

/** Three pieces for each craft, clustered at the old gathering spots. */
export const GATHER_NODES: GatherNode[] = [
  node('fiber', 'tinik', 1, 3, 31, false, 'node-fiber', 0xc4a15a),
  node('twine', 'meter', 2, 6, 32, false, 'node-rattan', 0x8a6230),
  node('bamboo', 'tinik', 3, 2, 28, false, 'node-fiber', 0x7dae45),

  node('rattan', 'meter', 1, 40, 30, true, 'node-rattan', 0x6e8f4e),
  node('dye', 'ring', 2, 37, 31, true, 'node-papel', 0x8a3040),
  node('border', 'ring', 3, 42, 28, true, 'node-rattan', 0x6e3a4c),

  node('clay', 'wheel', 1, 40, 12, true, 'node-clay', 0xc47a4a),
  node('kindling', 'meter', 2, 37, 13, true, 'node-fiber', 0x6b3e22),
  node('pebbles', 'wheel', 3, 42, 14, true, 'node-clay', 0x9aa7b2),

  node('papel', 'sipa', 1, 38, 14, false, 'node-papel', 0xc4553a),
  node('strips', 'sipa', 2, 35, 16, false, 'node-fiber', 0xe7c56a),
  node('wick', 'sipa', 3, 39, 17, false, 'node-papel', 0xf6e27a),
];
