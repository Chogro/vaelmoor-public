// Public build: the game master panel is not part of this repository.
// The real game's owner-only tools live in a private repository.
import { G } from './util.js';

export const admin = { on: false, db: null, ownerId: null };
G.world = { xp: 1, loot: 1, until: 0, mutes: {}, label: '' };
G.isAdmin = false;
G.isMuted = () => false;
G.mutedFor = () => 0;
export const worldMul = () => 1;
export async function initAdmin() { G.isAdmin = false; }
export function toggleAdmin() { return false; }
