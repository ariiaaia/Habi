# Project: Roots and Riot (Beginner-Friendly Web Prototype)

## Goal & Context
Build a complete, playable 2D top-down cozy life-sim and crafting prototype inspired by *Stardew Valley*, set in a rural Philippine village. The developer has no prior game engine experience, so keep setup completely automated via npm, use zero external image assets (draw crisp pixel-style art programmatically using Phaser Graphics/Textures), and include clear step-by-step instructions on how to run and play the game in a browser.

## Tech Stack
- **Framework:** Phaser 3 + TypeScript + Vite
- **Art Strategy:** 100% procedural pixel-art textures generated at runtime in a `BootScene` (using offscreen canvases / `graphics.generateTexture()`) so there are zero broken image links or asset downloads needed.
- **UI Strategy:** Clean HTML/CSS overlay panels (for Inventory, Crafting Modal, Dialogue Box, and Memory Vignettes) layered neatly over the Phaser canvas for crisp, readable text and easy button clicks.

## Folder Structure
```text
roots-and-riot/
├── index.html
├── package.json
├── tsconfig.json
└── src/
    ├── main.ts              # Phaser game config & startup
    ├── data/
    │   ├── items.ts         # Materials, crafts, and collar definitions
    │   ├── recipes.ts       # Crafting requirements & unlocked memory IDs
    │   ├── memories.ts      # Vague memory vignettes + full ending text
    │   └── npcs.ts          # Philippine village NPCs, positions, and quest dialogue
    ├── state/
    │   └── gameState.ts     # Singleton/reactive store for inventory, quests, memories
    ├── scenes/
    │   ├── BootScene.ts     # Generates procedural pixel sprites & tiles
    │   └── VillageScene.ts  # Top-down tile world, player movement, collisions, interactions
    └── ui/
        └── uiManager.ts     # Controls HTML HUD, Crafting Menu, Dialogue, & Ending Screen