# Vaelmoor for Windows

A desktop app around the game in this repository. It serves the game's files inside its own window, ships its own copy of three.js so it plays offline, and updates itself from this repository's GitHub releases.

The Windows app is single-player for now: accounts and heroes are saved on the player's computer. Online play, chat and parties need the claude.ai version.

- `npm install` once.
- `npm start` copies the game into `web/` and opens it.
- `npm run icon` redraws `build/icon.png`.
- `npm run release -- patch "What changed"` raises the version, builds the installer, pushes, and publishes a GitHub release. Installed copies download it in the background and install it on their next restart.
