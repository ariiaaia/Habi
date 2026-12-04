# Roots & Riot

A short top-down afternoon in Barangay Malaya. You are a yellow Labrador. The game draws its pixel art when it boots, and the name you type stays a secret until the end.

## Run it

You need [Node.js](https://nodejs.org/) 18 or newer.

From this folder:

```powershell
npm install
npm run dev
```

Open the address Vite prints. It is usually [http://localhost:5173](http://localhost:5173).

To play the packaged build:

```powershell
npm run build
npm run preview
```

## How to play

1. Name your labrador, or leave it as Bantay, and click **Play**.
2. Move with **WASD** or the arrow keys.
3. When a prompt appears, press **E** to talk or to start a gathering game. **E**, **Space**, or a click plays the game. **Esc** leaves a game with nothing, and closes a conversation or a panel.
4. Press **I** for your bayong, and **C** to craft.
5. The line at the top left is the next step. Portraits appear there only after you talk to someone: their name and the craft they asked for. The round map in the middle shows the barangay, and the bars on the right are Hunger and Tiredness.
6. Lola Remedios stands by the well in the plaza. Each craft takes three pieces, and pressing **E** starts a game. LV. 1 is five beats, LV. 2 is seven, and LV. 3 is ten. You have a few tries. If they run out, press **E**, **Space**, or click to start that game again. **Esc** leaves with nothing. A miss ticks, and a finished game plays a short fanfare. The music lifts for the game and settles when you return.
   - West of the plaza, for the walis: coconut midribs and the bamboo handle are leaps across thorns. Rattan twine is a marker on a band. Later leaps come faster and change height.
   - South, for the banig: river reeds are a marker on a band. Natural dye and the woven border are shrinking rings. A close hit raises the combo.
   - The east bank, for the palayok: river clay and river pebbles chase a notch around a wheel. Dry kindling is a marker on a band. The notch and the band move as the sequence goes on.
   - East of the plaza, for the parol: colored paper, bamboo strips, and the lantern wick are sparks you kick on the beat. Later kicks speed up and move across the line.
7. Press **C**. Place the pieces on the 3×3 grid so they match a blueprint, then press **Craft**. Each material has its own icon, and **Blueprints** shows the pattern. Click or right-click a filled square to take a piece back. Each finished craft plays a short memory, then sits on the hotbar at the bottom. Press **1** through **4**, or click a slot, to choose what the dog is holding. The held craft floats above the dog. Press **E**, **Space**, or click to move through a memory.
8. Hunger eases down as you walk and play. Eat at the porch bowl or the plaza snack, or take a bite from Mang Tomas. Tiredness eases down the same way. Rest on a mat, and after the banig and the four crafts, in the basket or on the porch bed. Sleeping restores you and brings the morning.
9. The day moves from morning to afternoon, sunset, and night while you wander. It holds still in conversation, crafting, and memories. Night warms the lamps, and a crafted parol brightens them further.
10. Walk each finished craft to the villager who asked for it and press **E** to deliver it. They give a special treat. The quest panel counts them, from 0/4 to 4/4. Then talk to Mang Berto at the sari-sari store. He has kept the bell.
11. With all four treats, craft the name collar. The tag shows the name from the title screen, then a few quiet memories play, and the afternoon ends.
12. **Play Again** starts the afternoon over and keeps the name. **Return to Title** goes back to the title screen.
13. **Sound**, at the bottom right, mutes the music and the effects.

Houses, trees, fences, and the river block the way. The road, the sand, the plaza, and the rice paddies do not.

Add `?debug=1` to the address to see the collision boxes. In the browser console, `game` is the running Phaser game.
