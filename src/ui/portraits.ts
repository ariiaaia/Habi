import { NPCS } from '../data/npcs';

/** A 16×16 bust for the dialogue box and the request row. */
export function paintPortrait(canvas: HTMLCanvasElement, npcId: string): void {
  const npc = NPCS.find((entry) => entry.id === npcId);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.width = 16;
  canvas.height = 16;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 16, 16);
  if (!npc) {
    ctx.fillStyle = '#c4a36a';
    ctx.fillRect(4, 4, 8, 8);
    return;
  }
  ctx.fillStyle = npc.pants;
  ctx.fillRect(3, 13, 10, 3);
  ctx.fillStyle = npc.shirt;
  ctx.fillRect(3, 9, 10, 5);
  ctx.fillStyle = npc.skin;
  ctx.fillRect(4, 3, 8, 7);
  ctx.fillStyle = npc.hair;
  ctx.fillRect(3, 1, 10, 4);
  ctx.fillStyle = '#fffaf0';
  ctx.fillRect(5, 5, 1, 1);
  ctx.fillRect(10, 5, 1, 1);
  ctx.fillStyle = '#1c1410';
  ctx.fillRect(5, 6, 2, 2);
  ctx.fillRect(9, 6, 2, 2);
}
