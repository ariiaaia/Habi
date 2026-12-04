/**
 * One quiet memory for each craft.
 * The collar opens the afterlife ending instead of another vignette.
 */

export interface MemoryDef {
  id: string;
  title: string;
  text: string;
}

export const MEMORIES: MemoryDef[] = [
  {
    id: 'walis',
    title: 'Walis Tingting',
    text: 'Dry midribs sweeping the yard. Warm afternoon sun, familiar footsteps, and a tail thumping against the porch.',
  },
  {
    id: 'banig',
    title: 'Banig',
    text: 'Cool woven reeds under tired paws. Someone sitting beside you on the floor, smoothing your ears until your eyes grew heavy.',
  },
  {
    id: 'palayok',
    title: 'Clay Palayok',
    text: 'Warm clay and sweet smells drifting from the kitchen. Waiting patiently by the doorway for a gentle pat and a treat.',
  },
  {
    id: 'parol',
    title: 'Parol',
    text: 'Soft starlight glowing along the eaves. Quiet evenings wrapped in warmth, never left alone in the dark.',
  },
];

export const ENDING = {
  title: '{name}',
  text: 'A small tag worn smooth with love. Now you remember: you lived a long, cherished life, and this peaceful barangay is where you rest—warm, whole, and never forgotten.',
};

export function memoryById(id: string): MemoryDef | undefined {
  return MEMORIES.find((memory) => memory.id === id);
}
