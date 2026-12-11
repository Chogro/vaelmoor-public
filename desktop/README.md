# Vaelmoor for Windows

A desktop app around the game in this repository. It serves the game's files inside its own window, ships its own copy of three.js, and updates itself from this repository's GitHub releases.

## Online play

Everyone running the app shares one world. PeerJS's free public server only introduces the computers; the game then flows directly between them over WebRTC (`netpeer.js`). The first app to open becomes the hub that passes each player's updates on to the others, and if it closes, another app takes over. Updates carry only what changed. Accounts and heroes are saved on each player's computer.

Game master commands (announcements, world events, mutes, kicks and the GM tag) are only obeyed when they carry a valid signature from the game master's key. The public half of that key is in `src/gm.js` and can only check signatures; the key that signs them is not in this repository.

## Building

- `npm install` once.
- `npm start` copies the game into `web/` and opens it.
- `npm run icon` redraws `build/icon.png`.
- `npm run release -- patch "What changed"` raises the version, builds the installer, pushes, and publishes a GitHub release. Installed copies download it in the background and install it on their next restart.
- Smoke test: `VM_SHOT=shot.png VM_PLAY=1 npx electron .` makes a throwaway account and hero in a temporary data folder and saves a picture. `VM_MULTI=1` lets two copies run at once; `VM_NAME` names the hero, `VM_SAY` sends a chat line.
