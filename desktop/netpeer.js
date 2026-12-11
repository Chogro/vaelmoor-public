/* Online play for the Vaelmoor Windows app: one shared world for everyone running the app.
   The game talks to a "room" (each player publishes a presence object and reads everyone else's, and
   can send short messages on topics). On claude.ai that room is Claude's own; here the same calls run
   over direct peer-to-peer links (WebRTC through PeerJS). PeerJS's free public server only introduces
   the computers; the game itself flows directly between them.

   The first app to open claims the world's name and becomes the hub. Every other app connects to the
   hub, which passes each player's updates on to everyone else. Updates carry only the fields that
   changed, with a full copy every few seconds. If the hub closes, the others race to claim the name
   and the winner becomes the new hub, so the world carries on.

   Nothing that arrives here is trusted: the hub only lets a link speak for the player id it first
   announced, and game master commands are checked against a signature in gm.js. */
(function () {
  if (!window.vmDesktop || typeof Peer !== 'function') return;
  const WORLD = 'vaelmoor-world-v1';
  const ME = Math.random().toString(36).slice(2, 12);
  const TICK = 120, FULL_MS = 6000, DROP_MS = 10000, MAXC = 80;
  const st = {
    my: {}, sentCopy: {}, others: new Map(), subs: new Set(), ev: new Map(), snap: Object.freeze([]),
    role: 'none', peer: null, hub: null, clients: new Map(), dirty: true, lastFull: 0, tries: 0,
  };
  const freeze = o => Object.freeze({ ...o });
  function rebuild() {
    const arr = [Object.freeze({ peer: ME, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: freeze(st.my), updatedAt: Date.now() })];
    for (const [id, o] of st.others) arr.push(Object.freeze({ peer: id, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: o.p, updatedAt: o.at }));
    st.snap = Object.freeze(arr);
    for (const f of st.subs) { try { f({ peers: st.snap, joined: [], left: [], updated: [] }); } catch (e) { } }
  }
  function deliver(id, topic, data, mine) {
    const s = st.ev.get(topic); if (!s) return;
    for (const f of s) { try { f({ topic, data, peer: id, by: null, isMe: mine, sameTab: mine, kind: 'viewer', guest: false }); } catch (e) { } }
  }
  const isObj = o => o && typeof o === 'object' && !Array.isArray(o);
  function applyDiff(id, d) {
    const o = st.others.get(id); if (!o) return false;
    const n = { ...o.p };
    for (const k in d) { if (d[k] === null) delete n[k]; else n[k] = d[k]; }
    o.p = Object.freeze(n); o.at = Date.now();
    return true;
  }

  // ---------- the hub ----------
  function sendAll(obj, exceptKey) {
    const s = JSON.stringify(obj);
    for (const [k, c] of st.clients) if (k !== exceptKey && c.conn.open) { try { c.conn.send(s); } catch (e) { } }
  }
  function becomeHub(p) {
    st.role = 'hub'; st.peer = p; st.tries = 0; st.others.clear(); st.dirty = true; rebuild();
    p.on('connection', conn => {
      if (st.clients.size >= MAXC) { try { conn.close(); } catch (e) { } return; }
      const key = conn.connectionId, c = { conn, id: null };
      st.clients.set(key, c);
      conn.on('open', () => {
        const list = [[ME, st.my], ...[...st.others].map(([id, o]) => [id, o.p])];
        try { conn.send(JSON.stringify({ t: 'all', list })); } catch (e) { }
      });
      conn.on('data', raw => {
        let o; try { o = JSON.parse(raw); } catch (e) { return; }
        if (!isObj(o)) return;
        if ((o.t === 'p' || o.t === 'd') && typeof o.id === 'string' && o.id.length <= 24 && isObj(o.p || o.d)) {
          if (!c.id) { if (o.id === ME || st.others.has(o.id)) return; c.id = o.id; }
          if (o.id !== c.id) return; // a link may only speak for the player it first announced
          if (o.t === 'p') st.others.set(c.id, { p: Object.freeze(o.p), at: Date.now() });
          else if (!applyDiff(c.id, o.d)) return;
          rebuild(); sendAll(o, key);
        } else if (o.t === 'e' && c.id && typeof o.topic === 'string') {
          const m = { t: 'e', id: c.id, topic: o.topic, data: o.data };
          sendAll(m, key); deliver(c.id, o.topic, o.data, false);
        }
      });
      const gone = () => {
        if (st.clients.get(key) !== c) return;
        st.clients.delete(key);
        if (c.id) { st.others.delete(c.id); rebuild(); sendAll({ t: 'x', id: c.id }); }
      };
      conn.on('close', gone); conn.on('error', gone);
    });
  }

  // ---------- a player joining the hub ----------
  function becomeClient() {
    const p = new Peer(); st.peer = p; st.role = 'joining';
    p.on('open', () => {
      const conn = p.connect(WORLD, { serialization: 'raw', reliable: true }); st.hub = conn;
      conn.on('open', () => { st.role = 'client'; st.tries = 0; st.lastFull = 0; st.dirty = true; flush(); });
      conn.on('data', raw => {
        let o; try { o = JSON.parse(raw); } catch (e) { return; }
        if (!isObj(o)) return;
        if (o.t === 'all' && Array.isArray(o.list)) {
          st.others.clear();
          for (const e of o.list) if (Array.isArray(e) && typeof e[0] === 'string' && e[0] !== ME && isObj(e[1])) st.others.set(e[0], { p: Object.freeze(e[1]), at: Date.now() });
          rebuild();
        } else if (o.t === 'p' && typeof o.id === 'string' && o.id !== ME && isObj(o.p)) { st.others.set(o.id, { p: Object.freeze(o.p), at: Date.now() }); rebuild(); }
        else if (o.t === 'd' && typeof o.id === 'string' && o.id !== ME && isObj(o.d)) { if (applyDiff(o.id, o.d)) rebuild(); }
        else if (o.t === 'x' && typeof o.id === 'string') { st.others.delete(o.id); rebuild(); }
        else if (o.t === 'e' && typeof o.id === 'string' && o.id !== ME && typeof o.topic === 'string') deliver(o.id, o.topic, o.data, false);
      });
      conn.on('close', lost); conn.on('error', lost);
    });
    p.on('error', err => { const t = (err && err.type) || ''; if (t === 'peer-unavailable' || /network|server-error|socket|disconnected|webrtc/.test(t)) lost(); });
    p.on('disconnected', () => { try { p.reconnect(); } catch (e) { } });
  }
  let lostAt = 0;
  function lost() {
    if (Date.now() - lostAt < 800) return;
    lostAt = Date.now();
    st.role = 'none'; st.hub = null; st.others.clear(); rebuild();
    try { if (st.peer) st.peer.destroy(); } catch (e) { }
    // everyone left behind tries to become the new hub; a random wait lets one of them win cleanly
    setTimeout(start, 600 + Math.random() * 2400 + Math.min(12000, 1000 * st.tries++));
  }
  function start() {
    let decided = false;
    const p = new Peer(WORLD);
    p.on('open', () => { if (decided) return; decided = true; becomeHub(p); });
    p.on('error', err => {
      const t = (err && err.type) || '';
      if (decided) return;
      decided = true; try { p.destroy(); } catch (e) { }
      if (t === 'unavailable-id') becomeClient(); // someone else is the hub: join them
      else setTimeout(start, 3000 + Math.min(20000, 2000 * st.tries++)); // no internet or no server yet
    });
    p.on('disconnected', () => { try { p.reconnect(); } catch (e) { } });
  }

  // ---------- sending my presence: changed fields only, a full copy now and then ----------
  function flush() {
    const now = Date.now();
    const full = now - st.lastFull > FULL_MS;
    if (!st.dirty && !full) return;
    let msg;
    if (full) { msg = { t: 'p', id: ME, p: st.my }; st.lastFull = now; }
    else {
      const d = {}; let n = 0;
      for (const k in st.my) { const v = JSON.stringify(st.my[k]); if (v !== st.sentCopy[k]) { d[k] = st.my[k]; n++; } }
      for (const k in st.sentCopy) if (!(k in st.my)) { d[k] = null; n++; }
      if (!n) { st.dirty = false; return; }
      msg = { t: 'd', id: ME, d };
    }
    if (st.role === 'hub') sendAll(msg);
    else if (st.role === 'client' && st.hub && st.hub.open) { try { st.hub.send(JSON.stringify(msg)); } catch (e) { return; } }
    else return;
    st.sentCopy = {}; for (const k in st.my) st.sentCopy[k] = JSON.stringify(st.my[k]);
    st.dirty = false;
  }
  setInterval(() => {
    flush();
    const now = Date.now(); let ch = false;
    for (const [id, o] of st.others) if (now - o.at > DROP_MS) {
      st.others.delete(id); ch = true;
      if (st.role === 'hub') sendAll({ t: 'x', id });
    }
    if (ch) rebuild();
  }, TICK);

  const room = {
    name: 'world',
    presence(patch) { for (const k in patch) { if (patch[k] === null) delete st.my[k]; else st.my[k] = patch[k]; } st.dirty = true; rebuild(); return Promise.resolve(); },
    peers() { return st.snap; },
    onPeers(fn) { st.subs.add(fn); return () => st.subs.delete(fn); },
    emit(topic, data) {
      deliver(ME, topic, data, true); // like claude.ai's room, your own message comes back to you
      const m = { t: 'e', id: ME, topic, data };
      if (st.role === 'hub') sendAll(m);
      else if (st.role === 'client' && st.hub && st.hub.open) { try { st.hub.send(JSON.stringify(m)); } catch (e) { } }
      return Promise.resolve();
    },
    on(topic, fn) { if (!st.ev.has(topic)) st.ev.set(topic, new Set()); st.ev.get(topic).add(fn); return () => st.ev.get(topic).delete(fn); },
    connected() { return st.role === 'hub' || st.role === 'client'; },
    onConnection() { return () => { }; },
    join() { return Promise.resolve(room); },
    leave() { return Promise.resolve(); },
    role() { return st.role; },
  };
  rebuild();
  window.vmRoom = room;
  start();
})();
