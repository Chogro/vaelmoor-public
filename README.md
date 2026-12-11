# Vaelmoor

An online 3D fantasy RPG in the style of classic MMORPGs, running in the browser with three.js.

## Features

- Six races in three factions: the Dawn Concord, the Ember Covenant, and the neutral Wayfarer Accord. Each race has its own starting zone with quests, camps, an elite and a boss.
- Five classes: Bulwark (tank), Mender (healer), Arcanist, Shade and Ranger.
- Levels 1 to 420. A talent tree per class and one shared passive tree each hold 419 points, so both fill exactly at level 420.
- Gathering and crafting professions (Mining, Herbalism, Skinning, Smithing, Leatherworking, Tailoring, Alchemy, Jewelcrafting, Cooking, Fishing). Alchemy makes one-hour flasks that survive death.
- First and third person cameras, day and night, wind-blown grass and trees, water, and town guards that defend each town.
- Online chat (General, Say, Party, whispers and emotes) and parties with shared kills, quest credit and heals.
- Accounts with a username and password. Only a salted PBKDF2 hash is stored.

The game's administration tools are not part of this repository.

## How it is built

No build step. `index.html` loads ES modules from `src/` and three.js 0.165.0 from a CDN through an import map.

| File | What it does |
| --- | --- |
| `src/main.js` | Boot, renderer, post-processing, entering the world, travel, main loop |
| `src/world.js` | Zones: terrain, sky, clouds, water, grass, trees, towns, camps, gathering nodes |
| `src/model.js` | Characters, creatures and weapons, with procedural animation |
| `src/combat.js` | Enemies, NPCs, guards, abilities, damage, loot, gathering |
| `src/player.js` | Movement, camera, targeting and interaction |
| `src/game.js` | Hero state, stats, items, bags, quests, saves |
| `src/data.js` | Factions, races, classes, zones, creatures, items, professions, recipes |
| `src/trees.js` | Talent trees and the passive tree |
| `src/ui.js` | HUD, chat and every window |
| `src/net.js` | Online play |
| `src/account.js` | Accounts and login |
| `src/create.js` | Hero select and creation |

## Running it locally

Serve the folder with any static file server and open it on `localhost`. There, `netmock.js` stands in for the online room, so two browser tabs can see each other. Heroes are saved in the browser.
