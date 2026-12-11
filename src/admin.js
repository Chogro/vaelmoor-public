// Public build: the game master panel is not part of this repository.
// The game still obeys world events, announcements and moderation from the real game master: gm.js
// accepts them only when claude.ai vouches for the sender or, in the Windows app, when they carry a
// valid signature from the admin key, which is not in this repository.
import { G } from './util.js';
import { initGM, worldMul } from './gm.js';

export const admin = { on: false, db: null, ownerId: null };
export { worldMul };
export async function initAdmin() { G.isAdmin = false; await initGM(); }
export function toggleAdmin() { return false; }
