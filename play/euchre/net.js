// Kitchen Table: Euchre — online tables (host/join/invite/reconnect/rematch). Shares the table function and auth with Five Hundred.
"use strict";
(function () {
  const SUPABASE_URL = "https://xfmikemdsnvnhpkfaerr.supabase.co";
  const SUPABASE_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhmbWlrZW1kc252bmhwa2ZhZXJyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE2MTkxNjUsImV4cCI6MjEwNzE5NTE2NX0.8FPZKWcmbSyb1Ii94-oWexpCOMEzHBhH3o5t1CsWpt0";
  const JOIN_URL = "https://clarkestudios.com/five-hundred-site/join/?code=";
  const SEAT_NAMES = ["South", "West", "North", "East"];
  const NUDGE_MS = { live: 45000, async: 12 * 3600 * 1000 };
  const FREE_HOST_KEY = "five_hundred_free_host";
  const CAPS = ["rules", "six", "euchre", "match"];
  const FREE_MM_KEY = "five_hundred_free_mm";
  const FREE_MM_MAX = 3;
  const DEVICE_ID_KEY = "kt_device_id";
  const NET = { sb: null, user: null, name: "", rows: {}, recv: {}, queue: [], playing: false, feed: null, chan: null, present: {}, toast: null, err: "", started: false, poll: null, joinCode: "", match: null, matchTimer: null, matchCount: 0, busy: false, account: null, recent: null, apiHook: null };
  const NET_ERR = {
    need_profile: "Enter your name first.", bad_code: "That code doesn't look right. Codes are six letters and numbers.", no_table: "No table with that code.",
    full: "That table is full.", closed: "That table has closed.", too_many_tables: "You have 20 open tables. Leave one first.",
    not_your_turn: "It isn't your turn.", too_soon: "Not yet.", illegal_bid: "That isn't allowed.", illegal_card: "That card isn't allowed.",
    busy: "The table is busy. Try again.", auth: "Your session ended. Try again.", not_owner: "Only the table's owner can do that.",
    game_running: "A game is already under way at that table. You can sit in when the next game starts.", seat_taken: "That seat is taken.", table_full: "That table is full.",
    already_started: "The game has already started.", not_your_deal: "It isn't your deal.", not_playing: "That game is over.",
    not_finished: "The game isn't over yet.", free_table: "This was a free table, so a rematch needs Full Table. Anyone at the table who has it can start one.", not_seated: "You aren't seated at that table.", nothing_to_nudge: "Nobody is holding up the table right now.",
    refused: "That isn't allowed right now.", update_app: "Someone at this table needs to update the app to play Euchre online.",
    unknown_action: "That didn't work. Update the app and try again.", unknown_op: "That didn't work. Update the app and try again.",
    name: "Enter your name first.", playing: "You can change that between games.", invite_cooldown: "The table was notified a few minutes ago. You can notify it again later.",
    server: "The game server had a problem. Try again in a moment.", name_bad: "Please choose a different name.", table_name_bad: "Please choose a different table name.",
    blocked: "That table isn't available to you.", signin: "Couldn't start online play just now. Try again in a moment.",     wrong_game: "That table is for Five Hundred. Open Five Hundred to join it.",
    queue_rate: "You're finding tables a little too often. Wait a minute and try again.",
    not_matchmade: "That only works at a Find a table game.",
    not_recent: "You haven't played with them yet, so that invite can't be sent.", already_seated: "They're already at this table.",
  };
  const NET_OFFLINE = "You're offline. Connect to the internet to play online. Games against bots work without a connection.";
  const NET_STALE = new Set(["duplicate", "not_your_deal", "not_your_turn", "already_started", "not_playing"]);

  function A() { return window.__euchreApp || {}; }
  function esc(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";"); }
  function flagOn(k) { try { return localStorage.getItem(k) === "1"; } catch (e) { return false; } }
  function flagSet(k) { try { localStorage.setItem(k, "1"); } catch (e) {} }
  function nameOk(n) {
    const t = String(n ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[013457@$!|]/g, (c) => ({ "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i", "|": "i" }[c] || c));
    const sq = t.replace(/[^a-z]/g, "");
    const BAD_LONG = ["fuck", "shit", "bitch", "whore", "slut", "nigg", "faggot", "retard", "bastard", "asshole", "dickhead", "cocksuck", "bullshit", "dipshit", "jackass", "dumbass", "wanker", "twat", "pussy", "penis", "vagina", "blowjob", "handjob", "cumshot", "dildo", "porn", "rapist", "tranny", "hitler", "motherfu", "sonofabitch", "douche", "whiskydick", "cunnilingus", "masturbat", "orgasm", "genital"];
    const BAD_SHORT = ["ass", "asses", "cum", "fag", "fags", "tit", "tits", "jizz", "cunt", "cunts", "cock", "cocks", "dyke", "kike", "spic", "chink", "coon", "gook", "paki", "nazi", "kkk", "anal", "anus", "sex", "sexy", "nude", "nudes", "boob", "boobs", "prick", "piss", "wank", "homo", "rape", "raped", "milf", "skank"];
    if (BAD_LONG.some((w) => sq.includes(w))) return false;
    if (BAD_SHORT.includes(sq)) return false;
    return !t.split(/[^a-z]+/).some((w) => w && BAD_SHORT.includes(w));
  }
  function shownName(n, seat) { return nameOk(n) ? String(n ?? "") : SEAT_NAMES[seat] || "Player"; }
  function shownTable(n) { return nameOk(n) ? String(n ?? "") : "Table"; }
  function netMsg(e) {
    const k = (e && e.message) || "";
    if (NET_ERR[k]) return NET_ERR[k];
    if (k !== "offline" && /^[a-z_]+$/.test(k)) return "That didn't work. Try again.";
    if (k === "offline" || (typeof navigator !== "undefined" && navigator.onLine === false) || /fetch|network|load failed|internet|timed? ?out|connection/i.test(k)) return NET_OFFLINE;
    return "The game server didn't answer. Check your connection and try again.";
  }
  function authStorage() {
    const app = A();
    const P = app.nativePlugin && app.nativePlugin("Preferences");
    if (P) return { getItem: async (k) => { const r = await P.get({ key: k }); return r && r.value != null ? r.value : null; }, setItem: (k, v) => P.set({ key: k, value: v }), removeItem: (k) => P.remove({ key: k }) };
    try { return window.localStorage; } catch (e) { return undefined; }
  }
  function netSb() {
    if (NET.sb) return NET.sb;
    if (!window.supabase || !window.supabase.createClient) return null;
    NET.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON, { auth: { storage: authStorage(), storageKey: "kt500-auth", persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
    return NET.sb;
  }
  // Everything that asks for the account at the same moment waits for the same sign-up, so one player never becomes two guests.
  function netUser() {
    if (NET.user) return Promise.resolve(NET.user);
    return NET.signingUp || (NET.signingUp = netSignUp().finally(() => { NET.signingUp = null; }));
  }
  async function netSignUp() {
    const s = netSb(); if (!s) throw new Error("offline");
    const got = await s.auth.getSession();
    let u = got && got.data && got.data.session && got.data.session.user;
    if (!u) { const r = await s.auth.signInAnonymously(); if (r.error) throw new Error(/fetch|network|load failed|internet|timed? ?out|connection/i.test(String(r.error.message || "")) ? "network" : "signin"); u = r.data.user; }
    NET.user = u; return u;
  }
  async function api(op, body) {
    if (!NET.user) { const u = await netUser(); netFeed(u.id); if (op !== "block") setTimeout(blockSyncOnce, 0); }
    const r = await NET.sb.functions.invoke("table", { body: { op, caps: CAPS, ...(body || {}) } });
    if (r.error && r.error.name === "FunctionsFetchError") throw new Error("network");
    if (r.error) { let k = ""; try { const j = await r.error.context.json(); k = j && j.error; } catch (e) {} throw new Error(k || "server"); }
    return r.data;
  }
  // Game night schedule: asked only when an account already exists (never makes one). Null = try again later.
  async function fetchGameNights() {
    const s = netSb(); if (!s) return null;
    const got = await s.auth.getSession(); if (!(got && got.data && got.data.session)) return null;
    return await Promise.race([s.functions.invoke("table", { body: { op: "game_nights" } }), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 4000))]);
  }
  function netFeed(uid) {
    if (NET.feed) return;
    NET.feed = NET.sb.channel("seats:" + uid).on("postgres_changes", { event: "*", schema: "public", table: "seat_views", filter: "user_id=eq." + uid }, (p) => {
      if (p.eventType === "DELETE") { const id = p.old && p.old.table_id; if (id) { delete NET.rows[id]; if (A().state.server === id) netGone(); else A().render(); } return; }
      if (p.new) netRow(p.new);
    }).subscribe();
  }
  async function netReload(id) {
    if (!id || !NET.user) return;
    try { const { data } = await NET.sb.from("seat_views").select("*").eq("user_id", NET.user.id).eq("table_id", id).maybeSingle(); if (data) netRow(data); else if (NET.rows[id]) { delete NET.rows[id]; if (A().state.server === id) netGone(); } } catch (e) {}
  }
  function netRow(row) {
    if (!row || !row.table_id) return;
    const info = row.info || {};
    if (info.game === "fivehundred" || (info.settings && info.settings.game !== "euchre" && info.game !== "euchre")) {
      // A Five Hundred table shouldn't be played from Euchre.
      return;
    }
    const old = NET.rows[row.table_id];
    if (old && row.version < old.version) return;
    NET.rows[row.table_id] = row; NET.recv[row.table_id] = Date.now();
    const st = A().state;
    if (st.server === row.table_id) netApplyRow(row);
    else if (st.screen === "home" && st.homeMode === "live") A().render();
  }
  function netGone() {
    const st = A().state;
    netClose(); st.server = null; st.mySeat = null; st.netInfo = null; st.screen = "home"; st.homeMode = "live"; A().render();
    A().appAlert && A().appAlert("You're no longer seated at that table.");
  }
  function netClose() {
    if (NET.chan) { try { NET.sb.removeChannel(NET.chan); } catch (e) {} NET.chan = null; }
    if (NET.poll) { clearInterval(NET.poll); NET.poll = null; }
    NET.queue.length = 0; NET.playing = false; NET.present = {};
  }
  function netOpen(id) {
    const st = A().state;
    st.server = id; st.netVersion = -1;
    netClose();
    const row = NET.rows[id];
    if (row) netApplyRow(row);
    NET.poll = setInterval(() => netReload(id), 20000);
    if (row) netJoinChannel(id, row.seat);
  }
  function netJoinChannel(id, seat) {
    const s = netSb(); if (!s) return;
    const ch = s.channel("table:" + id, { config: { presence: { key: String(seat) }, broadcast: { self: false } } });
    ch.on("presence", { event: "sync" }, () => { const st = ch.presenceState(); NET.present = {}; for (const k of Object.keys(st)) NET.present[k] = true; if (A().state.server === id && !NET.playing) A().render(); });
    ch.subscribe((st) => { if (st === "SUBSCRIBED") { try { ch.track({ seat, at: Date.now() }); } catch (e) {} } });
    NET.chan = ch;
  }
  function netApplyRow(row) {
    const st = A().state;
    if (row.version <= st.netVersion) return;
    if (row.info.status === "lobby" || !row.view) {
      st.netVersion = row.version; st.netInfo = row.info; st.mySeat = row.seat; st.screen = "lobby"; NET.queue.length = 0; return A().render();
    }
    const step = row.version === st.netVersion + 1 && st.screen === "table" && !document.hidden;
    NET.queue.length = 0;
    if (step) for (const f of row.frames || []) NET.queue.push({ v: f, row, frame: true });
    NET.queue.push({ v: row.view, row, frame: false });
    st.netVersion = row.version;
    if (!NET.playing) netPump();
  }
  function netPump() {
    const it = NET.queue.shift();
    if (!it) { NET.playing = false; return; }
    NET.playing = true;
    if (A().state.server !== it.row.table_id) { NET.queue.length = 0; NET.playing = false; return; }
    netApplyView(it.v, it.row);
    A().render();
    if (!NET.queue.length) { NET.playing = false; return; }
    setTimeout(netPump, NET.queue.length > 12 ? 250 : 450);
  }
  function netApplyView(v, row) {
    const st = A().state, info = row.info;
    st.screen = "table"; st.homeMode = null; st.practice = false; st.trial = false;
    st.netInfo = info; st.mySeat = row.seat; st.g = v; st.selected = []; st.alone = false; st.undo = []; st.statsDone = null;
    st.server = row.table_id;
    // Names from the table (rotated view already puts you at 0).
    if (v.names) for (let i = 0; i < 4; i++) if (v.names[i]) { /* keep */ }
    if (v.phase === "over" && info.winner != null) { /* game over sheet from renderTable */ }
  }
  async function netAct(action) {
    const id = A().state.server; if (!id) return;
    const aid = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    try {
      let r; try { r = await api("act", { table_id: id, action: { ...action, aid } }); } catch (e) { if (!e || e.message !== "network") throw e; await new Promise((f) => setTimeout(f, 800)); r = await api("act", { table_id: id, action: { ...action, aid } }); }
      if (r && r.table) { const row = NET.rows[id]; if (row && r.table.version >= row.version) row.info = { ...row.info, ...r.table }; }
    } catch (e) {
      if (!NET_STALE.has(e && e.message)) A().appAlert(netMsg(e));
      A().state.netVersion = -1; netReload(id);
    }
  }
  async function netStart() {
    if (NET.started) return true;
    try {
      const s = netSb(); if (!s) { NET.err = NET_OFFLINE; return false; }
      const got = await s.auth.getSession();
      const had = got && got.data && got.data.session;
      if (!had) { NET.rows = {}; NET.started = true; NET.err = ""; return true; }
      const u = await netUser();
      const [{ data: prof }, { data: rows }] = await Promise.all([
        NET.sb.from("profiles").select("name").eq("user_id", u.id).maybeSingle(),
        NET.sb.from("seat_views").select("*").eq("user_id", u.id),
      ]);
      NET.name = (prof && prof.name) || NET.name || "";
      NET.rows = {};
      for (const r of rows || []) {
        const g = r.info && (r.info.game || (r.info.settings && r.info.settings.game));
        if (g === "euchre") { NET.rows[r.table_id] = r; NET.recv[r.table_id] = Date.now(); }
      }
      netFeed(u.id);
      NET.started = true; NET.err = "";
      return true;
    } catch (e) { NET.err = netMsg(e); return false; }
  }
  async function saveProfile(name) {
    name = String(name || "").trim().slice(0, 16);
    if (!name) { A().appAlert(NET_ERR.need_profile); return false; }
    if (!nameOk(name)) { A().appAlert(NET_ERR.name_bad); return false; }
    try { await api("profile", { name }); NET.name = name; return true; } catch (e) { A().appAlert(netMsg(e)); return false; }
  }
  async function hostedBefore() {
    if (flagOn(FREE_HOST_KEY)) return true;
    try { if (NET.sb && NET.user) { const r = await NET.sb.from("table_members").select("table_id", { count: "exact", head: true }).eq("user_id", NET.user.id).eq("seat", 0); if (r && r.count > 0) { flagSet(FREE_HOST_KEY); return true; } } } catch (e) {}
    return false;
  }
  function euchrePayload() {
    const o = A().houseRules();
    return { target: o.target, stickDealer: o.stickDealer, alone: o.alone, deck: o.deck, canadianLoner: o.canadianLoner, defendAlone: o.defendAlone };
  }
  async function netCreate(mode) {
    const app = A();
    if (app.isClip && app.isClip()) return app.clipFullApp ? app.clipFullApp("host") : app.appAlert("Hosting is part of Full Table in the full app.");
    const go = async (free) => {
      if (!(await saveProfile(NET.name || (document.getElementById("net-name") && document.getElementById("net-name").value) || ""))) return;
      try {
        const r = await api("create", { name: (document.getElementById("net-tname") && document.getElementById("net-tname").value) || "", mode: mode || "live", game: "euchre", euchre: euchrePayload(), settings: { earlyEnd: true }, free: !!free });
        if (free) flagSet(FREE_HOST_KEY);
        if (r && r.table) {
          NET.rows[r.table.id] = { table_id: r.table.id, user_id: NET.user.id, seat: 0, version: r.table.version, info: r.table, view: null, frames: [] };
          netOpen(r.table.id);
        }
      } catch (e) { app.appAlert(netMsg(e)); }
    };
    const used = await hostedBefore();
    if (used && !(app.isUnlocked && app.isUnlocked())) return app.showPaywall && app.showPaywall(() => go(false), "host");
    if (!used && !(app.isUnlocked && app.isUnlocked())) return go(true);
    return go(false);
  }
  async function netJoin(code) {
    code = String(code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!/^[A-Z0-9]{6}$/.test(code)) return A().appAlert(NET_ERR.bad_code);
    if (!(await saveProfile(NET.name || (document.getElementById("net-name") && document.getElementById("net-name").value) || ""))) return;
    try {
      const r = await api("join", { code });
      if (r && r.table) {
        if (r.table.game === "fivehundred" || (r.table.settings && r.table.settings.game !== "euchre")) {
          await api("leave", { table_id: r.table.id }).catch(() => {});
          return A().appAlert(NET_ERR.wrong_game);
        }
        NET.rows[r.table.id] = { table_id: r.table.id, user_id: NET.user.id, seat: (r.table.seats || []).findIndex((s) => s && s.user_id === NET.user.id), version: r.table.version, info: r.table, view: null, frames: [] };
        netOpen(r.table.id);
        netReload(r.table.id);
      }
    } catch (e) { A().appAlert(netMsg(e)); }
  }
  function netLinkCode(url) {
    try {
      const u = String(url || "");
      const m = u.match(/(?:join\/|[?&](?:join|code)=)([A-Za-z0-9]{6})(?![A-Za-z0-9])/);
      if (m) return m[1].toUpperCase();
    } catch (e) {}
    return "";
  }
  async function openJoinLink(url) {
    const code = netLinkCode(url); if (!code) return;
    await netStart();
    A().state.homeMode = "live";
    NET.joinCode = code;
    A().render();
    if (NET.name) netJoin(code); else A().appAlert("Enter your name, then tap Join.");
  }
  function qrSvg(text, label) {
    if (typeof qrcode !== "function") return "";
    try {
      const q = qrcode(0, "M"); q.addData(text); q.make();
      const n = q.getModuleCount(), m = 4, N = n + 2 * m; let d = "";
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
      return `<svg class="qr" viewBox="0 0 ${N} ${N}" role="img" aria-label="${esc(label || "QR code")}" shape-rendering="crispEdges"><rect width="${N}" height="${N}" fill="#fff"/><path fill="#111" d="${d}"/></svg>`;
    } catch (e) { return ""; }
  }
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) {}
    try { const a = document.createElement("textarea"); a.value = t; a.setAttribute("readonly", ""); a.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(a); a.select(); const ok = document.execCommand("copy"); a.remove(); return ok; } catch (e) { return false; }
  }
  function openOut(url) { try { window.location.href = url; } catch (e) {} }
  async function systemShare(title, text, url) {
    const S = A().nativePlugin && A().nativePlugin("Share");
    try {
      if (S) { await S.share({ title, text, url, dialogTitle: title }); return true; }
      if (navigator.share) { await navigator.share({ title, text, url }); return true; }
    } catch (e) { return true; }
    return false;
  }
  function inviteText(info) { return `Join my Euchre table "${shownTable(info.name)}" in Kitchen Table: 500 & Euchre. Table code: ${info.code}`; }
  // Recent players and targeted invites go through inviteApi so tests can stub NET.apiHook (same pattern as NET.rows).
  function inviteApi(op, body) { return NET.apiHook ? NET.apiHook(op, body) : api(op, body); }
  // People who shared a table with me, from the server, cached for this session. Any failure is an empty list: no list is shown at all.
  async function fetchRecentPlayers() {
    if (NET.recent) return NET.recent;
    if (NET.recentFetch) return NET.recentFetch;
    NET.recentFetch = (async () => {
      try {
        const r = await Promise.race([inviteApi("recent_players", {}), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 1500))]);
        NET.recent = (r && Array.isArray(r.players) ? r.players : []).filter((p) => p && typeof p.user_id === "string" && p.user_id);
        return NET.recent;
      } catch (e) { return []; }
      finally { NET.recentFetch = null; }
    })();
    return NET.recentFetch;
  }
  async function netInvite(info) {
    if (!info) return;
    const url = JOIN_URL + encodeURIComponent(info.code), text = inviteText(info);
    const seated = new Set((info.seats || []).map((s) => s && s.user_id).filter(Boolean));
    const mine = NET.user && NET.user.id;
    const recent = A().state.server ? (await fetchRecentPlayers()).filter((p) => p.user_id !== mine && !seated.has(p.user_id) && !isBlocked(p.user_id) && nameOk(p.name)).slice(0, 8) : [];
    const body = `<div class="invite"><div class="sub">Table code</div><div class="invite-code" aria-label="Table code ${esc(info.code.split("").join(" "))}">${esc(info.code)}</div>
      ${qrSvg(url, "QR code that opens table " + info.code)}<p class="sub">Friends can scan this with the iPhone camera, tap the link, or enter the code in Play with Friends under Join a table.</p>${recent.length ? `<p class="sub">Played with you before — tap a name to invite them to this table.</p>` : ""}</div>`;
    A().appSheet("Invite to " + shownTable(info.name), [{ html: body }], [
      ...recent.map((p) => ({ label: "Invite " + shownName(p.name, 0), run: async () => { try { await inviteApi("invite", { table_id: A().state.server, user_id: p.user_id }); NET.recent = (NET.recent || []).filter((x) => x.user_id !== p.user_id); netToast("Invite sent to " + shownName(p.name, 0)); } catch (e) { netToast(e && e.message === "invite_cooldown" ? "You just invited " + shownName(p.name, 0) + ". Try again in a minute." : netMsg(e)); } } })),
      { label: "Send in Messages", primary: true, run: () => openOut("sms:&body=" + encodeURIComponent(text + " " + url)) },
      { label: "Share…", run: async () => { if (!(await systemShare("Join my table", text, url))) netToast((await copyText(text + " " + url)) ? "Invite copied" : "Table code " + info.code); } },
      { label: "Copy link", run: async () => netToast((await copyText(url)) ? "Link copied" : "Couldn't copy. Code " + info.code) },
      { label: "Copy code", run: async () => netToast((await copyText(info.code)) ? "Code " + info.code + " copied" : "Code " + info.code) },
      { label: "Done" },
    ]);
    try { await api("invite", { table_id: A().state.server }); } catch (e) { /* cooldown is fine */ }
  }
  function netToast(text) {
    A().announce && A().announce(text);
    let el = document.getElementById("net-toast");
    if (!el) { el = document.createElement("div"); el.id = "net-toast"; el.setAttribute("aria-hidden", "true"); el.style.cssText = "position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 12px);transform:translateX(-50%);background:rgba(0,0,0,.82);color:#fff;padding:8px 14px;border-radius:18px;z-index:150;font-weight:600;pointer-events:none;max-width:90vw;text-align:center"; document.body.appendChild(el); }
    el.textContent = text; el.style.display = "block";
    clearTimeout(NET.toast); NET.toast = setTimeout(() => { el.style.display = "none"; }, 3200);
  }
  async function netLeave(id) {
    const row = NET.rows[id]; const playing = row && row.info.status === "playing";
    const alone = row && !(row.info.seats || []).some((s) => s && s.user_id && !(NET.user && s.user_id === NET.user.id));
    A().appConfirm(alone ? "Leave and close this table? You're the only player here, so the game ends." : playing ? "Leave this table? A bot will take your seat." : "Leave this table?", async () => {
      try { await api("leave", { table_id: id }); } catch (e) { return A().appAlert(netMsg(e)); }
      delete NET.rows[id]; if (A().state.server === id) { netClose(); A().state.server = null; A().state.g = null; A().state.screen = "home"; A().state.homeMode = "live"; } A().render();
    }, "Leave");
  }
  async function netRematch() {
    const row = NET.rows[A().state.server], free = !!(row && row.info && row.info.settings && row.info.settings.free);
    if (!free) return netAct({ type: "rematch" });
    if (A().isClip && A().isClip()) return A().clipFullApp ? A().clipFullApp("host") : A().appAlert("Rematch after a free table needs Full Table in the full app.");
    if (A().isUnlocked && A().isUnlocked()) return netAct({ type: "rematch", full: true });
    A().showPaywall && A().showPaywall(() => netAct({ type: "rematch", full: true }), "host");
  }
  // FH-19 identity (same keys as Five Hundred). Apple account when signed in; device id after Not now.
  async function getDeviceId() {
    try {
      let id = localStorage.getItem(DEVICE_ID_KEY);
      if (id) return id;
      id = (crypto.randomUUID && crypto.randomUUID()) || ("d" + Math.random().toString(36).slice(2) + Date.now().toString(36));
      localStorage.setItem(DEVICE_ID_KEY, id); return id;
    } catch (e) { return "web-anon"; }
  }
  function localFreeMm() {
    try { const n = parseInt(localStorage.getItem(FREE_MM_KEY) || "0", 10); return Math.min(FREE_MM_MAX, Math.max(0, isFinite(n) ? n : 0)); }
    catch (e) { return 0; }
  }
  function setLocalFreeMm(n) { try { localStorage.setItem(FREE_MM_KEY, String(Math.min(FREE_MM_MAX, Math.max(0, n | 0)))); } catch (e) {} }
  async function playerIdentity() {
    const deviceId = await getDeviceId();
    const u = NET.user;
    if (u && u.id) return { kind: "account", id: u.id, accountId: u.id, deviceId, apple: false, anonymous: !!u.is_anonymous };
    return { kind: "device", id: deviceId, accountId: null, deviceId, apple: false, anonymous: true };
  }
  async function accountGet() {
    const deviceId = await getDeviceId();
    try {
      const r = await api("account_get", { device_id: deviceId });
      if (r && typeof r.free_mm_used === "number") { setLocalFreeMm(r.free_mm_used); NET.matchCount = r.free_mm_used; }
      NET.account = r; return r;
    } catch (e) {
      const used = localFreeMm();
      return { ok: true, free_mm_used: used, free_mm_left: Math.max(0, FREE_MM_MAX - used), free_mm_max: FREE_MM_MAX, banned: false, offline: true };
    }
  }
  function matchFreeLeft() { return Math.max(0, FREE_MM_MAX - Math.max(localFreeMm(), NET.matchCount | 0)); }
  function matchStopPoll() { clearInterval(NET.matchTimer); NET.matchTimer = null; }
  async function matchApplyStatus(r) {
    if (!r) return;
    NET.match = r;
    NET.mmEnd = r.status === "matched" && typeof r.fill_in === "number" ? Date.now() + r.fill_in : null;
    if (typeof r.matchmade_count === "number") {
      NET.matchCount = Math.max(NET.matchCount | 0, r.matchmade_count);
      if (r.matchmade_count > localFreeMm()) setLocalFreeMm(r.matchmade_count);
    }
    if (r.status === "matched" && r.table && r.table.id) {
      await netReload(r.table.id);
      if (A().state.server !== r.table.id) netOpen(r.table.id);
    }
    if (r.status === "idle") NET.match = null;
  }
  async function matchJoinQueue() {
    if (A().isClip && A().isClip()) return A().clipFullApp ? A().clipFullApp("match") : A().appAlert("Find a table is in the full app. Friends' invite codes still work here.");
    // Prefer Apple when signed in; device id after Not now (same contract as Five Hundred).
    if (typeof A().ensureSiwaForOnline === "function") return A().ensureSiwaForOnline(() => matchJoinQueueGo());
    return matchJoinQueueGo();
  }
  async function matchJoinQueueGo() {
    if (NET.busy) return;
    const unlock = A().isUnlocked && A().isUnlocked();
    const acct = await accountGet();
    if (acct && acct.banned) return A().appAlert("Find a table isn't available on this account right now.");
    if (!unlock && matchFreeLeft() <= 0) return A().showPaywall && A().showPaywall(() => matchJoinQueueGo(), "match");
    NET.busy = true;
    try {
      await netStart();
      if (!NET.name) { A().appAlert("Enter your name first."); NET.busy = false; return; }
      await playerIdentity();
      const r = await api("queue_join", { game: "euchre", device_id: await getDeviceId() });
      await matchApplyStatus(r);
      matchStopPoll();
      NET.matchTimer = setInterval(async () => {
        try {
          const st = await api("queue_poll", { game: "euchre" });
          await matchApplyStatus(st);
          if (A().state.homeMode === "live") A().render();
          if (st && st.fill_in === 0 && st.table && st.table.status === "lobby") {
            try { await api("match_tick", { table_id: st.table.id }); await netReload(st.table.id); } catch (e) {}
          }
        } catch (e) {}
      }, 2500);
      A().render();
    } catch (e) { A().appAlert(netMsg(e)); }
    NET.busy = false;
  }
  async function matchLeaveQueue() {
    matchStopPoll();
    try { await api("queue_leave", {}); } catch (e) {}
    NET.match = null; A().render();
  }
  // ---- Players: report and block (same block list, server op and wording as Five Hundred) ----
  const BLOCK_KEY = "five_hundred_blocked", BLOCK_SYNC_KEY = "five_hundred_blocks_synced", REPORTS_EMAIL = "reports@clarkestudios.com";
  function blockedMap() { try { const d = JSON.parse(localStorage.getItem(BLOCK_KEY)); return d && typeof d === "object" && !Array.isArray(d) ? d : {}; } catch (e) { return {}; } }
  function isBlocked(uid) { return !!uid && Object.prototype.hasOwnProperty.call(blockedMap(), uid); }
  function blockedList() { const m = blockedMap(); return Object.keys(m).map((uid) => ({ uid, name: (m[uid] && m[uid].name) || "" })); }
  function blockServer(users, on) { if (!NET.sb || !users.length) return; api("block", { users, on }).catch(() => {}); }
  function blockUser(uid, name) { if (!uid) return; try { const m = blockedMap(); m[uid] = { name: String(name ?? "").slice(0, 16), at: new Date().toISOString() }; localStorage.setItem(BLOCK_KEY, JSON.stringify(m)); } catch (e) {} blockServer([uid], true); }
  function unblockUser(uid) { try { const m = blockedMap(); delete m[uid]; localStorage.setItem(BLOCK_KEY, JSON.stringify(m)); } catch (e) {} blockServer([uid], false); }
  function blockSyncOnce() { try { if (!NET.user || localStorage.getItem(BLOCK_SYNC_KEY) === NET.user.id) return; const l = blockedList().map((b) => b.uid); localStorage.setItem(BLOCK_SYNC_KEY, NET.user.id); blockServer(l, true); } catch (e) {} }
  function seatShown(s, i) {
    if (!s) return SEAT_NAMES[i];
    if (s.bot || (NET.user && s.user_id === NET.user.id)) return s.name;
    return isBlocked(s.user_id) ? "Blocked player" : shownName(s.name, i);
  }
  function netOthers() {
    const row = NET.rows[A().state.server]; if (!row) return [];
    return (row.info.seats || []).map((s, i) => ({ s, i })).filter((o) => o.s && o.s.user_id && !o.s.bot && !(NET.user && o.s.user_id === NET.user.id));
  }
  function netPlayers() {
    const o = netOthers(); if (!o.length) return A().appAlert("No other players at this table yet.");
    A().appSheet("Players", [], o.map(({ s, i }) => ({ label: seatShown(s, i), run: () => netPlayer(s, i) })).concat([{ label: "Close", primary: true }]));
  }
  function netPlayer(s, i) {
    const name = seatShown(s, i), b = isBlocked(s.user_id);
    A().appSheet(name, [], [{ label: "Report", run: () => netReport(s, i) },
      { label: b ? "Unblock" : "Block", run: () => { if (b) { unblockUser(s.user_id); A().render(); } else netBlock(s, i); } },
      { label: "Close", primary: true }]);
  }
  function netBlock(s, i) {
    const name = seatShown(s, i);
    A().appConfirm(`Block ${name}? Their name and reactions won't show, they can't sit at your tables or send you invites, and you won't be seated together again. You can unblock them in Settings > Online.`, () => {
      blockUser(s.user_id, s.name); A().render();
      A().appSheet("", ["Leave this table too?"], [{ label: "Stay" }, { label: "Leave table", primary: true, run: () => netLeave(A().state.server) }]);
    }, "Block");
  }
  function netReport(s, i) {
    const name = seatShown(s, i), row = NET.rows[A().state.server]; if (!row) return;
    const send = (reason) => {
      const info = row.info;
      const body = ["Reason: " + reason, "Reported player name: " + s.name, "Reported player ID: " + s.user_id, "Table code: " + info.code, "Table name: " + info.name, "Seat: " + i + " (" + SEAT_NAMES[i] + ")", "My ID: " + (NET.user && NET.user.id), "App version: " + A().APP_VERSION, "Time: " + new Date().toISOString()].join("\n");
      openOut("mailto:" + REPORTS_EMAIL + "?subject=" + encodeURIComponent("Player report \u2014 Kitchen Table: 500 & Euchre") + "&body=" + encodeURIComponent(body));
      blockUser(s.user_id, s.name); A().render();
      A().appAlert(`${name} is now blocked, so you won't be seated with them again. Your email app should open with the report filled in: send it and the developer reviews it within 24 hours. If no email opened, write to ${REPORTS_EMAIL}. Your email address is used only to reply about the report.`);
    };
    A().appSheet("Report " + name, [], ["Offensive name", "Harassment or abuse", "Something else"].map((r) => ({ label: r, run: () => send(r) })).concat([{ label: "Cancel", primary: true }]));
  }
  function netBlockedSheet() {
    const l = blockedList(); if (!l.length) return;
    A().appSheet("Blocked players", [], l.map((b) => ({ label: "Unblock " + (b.name && nameOk(b.name) ? b.name : "Player"), run: () => { unblockUser(b.uid); A().render(); } })).concat([{ label: "Close", primary: true }]));
  }
  const PLAYERS_BTN = `<button id="net-players" aria-label="Players at this table">Players</button>`;
  // Find a table waiting card. Seated players are only known once a table is found; the 45 s bot timer is the server's (fill_in, ms left), ticked here each second.
  const MM_TOTAL = 45000;
  function mmClock(ms) { const t = Math.ceil(ms / 1000); return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); }
  function mmLeft() { return NET.mmEnd == null ? null : Math.max(0, NET.mmEnd - Date.now()); }
  function mmCountText() { const l = mmLeft(); if (NET.match && NET.match.status === "matched" && (l === 0 || NET.match.fill_in === 0)) return "Seating bots…"; return l == null ? "Empty chairs get bots after 45 seconds" : "Bots sit in the empty chairs in " + mmClock(l); }
  function mmSeats(mq) {
    const seats = (mq && mq.table && mq.table.seats) || [null, null, null, null], my = Math.max(0, seats.findIndex((x) => x && NET.user && x.user_id === NET.user.id));
    return [0, 1, 2, 3].map((rel) => { const i = (my + rel) % 4; return { rel, i, s: seats[i], dir: SEAT_NAMES[rel], pos: ["s", "w", "n", "e"][rel] }; });
  }
  function mmCardHtml(mq, rulesLine) {
    const seatHtml = (o) => {
      const mine = o.rel === 0, name = mine ? (NET.name || "You") : o.s ? seatShown(o.s, o.i) : "";
      const face = o.s && o.s.bot ? `<span class="avatar bot">${(A().BOT_FACE || {})[o.i] || ""}</span>` : o.s || mine ? `<span class="avatar${mine ? " mm-me" : ""}">${esc((name || "?").trim().charAt(0).toUpperCase())}</span>` : `<span class="avatar mm-empty"></span>`;
      return `<li class="mm-seat mm-${o.pos}"><span class="sr-only">${o.dir}: ${mine ? "you, " + esc(name) : o.s ? esc(name) : "looking for a player"}</span><span aria-hidden="true">${face}</span><span class="lbl" aria-hidden="true">${mine ? esc(name) + " (you)" : o.s ? esc(name) : "Looking…"}</span></li>`;
    };
    const left = mmLeft(), pct = left == null ? 100 : Math.round(100 * left / MM_TOTAL);
    return `<section class="mm-card" id="mm-card" role="region" aria-label="Finding a table">
      <h3>Finding a table</h3>
      <p class="sub mm-line">${rulesLine}</p>
      <ul class="mm-table" role="list" style="list-style:none;padding:0">${mmSeats(mq).map(seatHtml).join("")}<li class="mm-felt" aria-hidden="true"></li></ul>
      <p class="sub mm-line">${mq.status === "matched" ? "Table found." : "Looking for players…"}</p>
      ${A().gnWaitingHtml(mq)}
      <p class="mm-line" id="mm-count" aria-live="off">${mmCountText()}</p>
      ${left == null ? "" : `<div class="mm-bar" aria-hidden="true"><i id="mm-fill" style="width:${pct}%"></i></div>`}
      ${A().gnPanelHtml()}
      <button class="mode-btn" id="net-match-cancel">Cancel</button></section>`;
  }
  function mmTick() {
    const t = document.getElementById("mm-count"); if (!t) { clearInterval(NET.mmTick); NET.mmTick = null; return; }
    t.textContent = mmCountText(); const f = document.getElementById("mm-fill"), l = mmLeft(); if (f && l != null) f.style.width = Math.round(100 * l / MM_TOTAL) + "%";
  }
  // One polite announcement when a player sits down or bots are seated; never the ticking text.
  function mmWire() {
    if (!document.getElementById("mm-card")) { NET.mmKey = null; return; }
    if (!NET.mmTick) NET.mmTick = setInterval(mmTick, 1000);
    const seats = mmSeats(NET.match), others = seats.filter((o) => o.rel && o.s && !o.s.bot).length, bots = seats.filter((o) => o.s && o.s.bot).length, key = others + "/" + bots;
    if (NET.mmKey != null && key !== NET.mmKey && A().announce) A().announce(bots ? "Bots are taking the empty chairs." : "A player sat down."); NET.mmKey = key;
  }
  function livePanelHtml() {
    const tables = Object.values(NET.rows);
    const unlock = A().isUnlocked && A().isUnlocked();
    const clip = A().isClip && A().isClip();
    const freeLeft = !unlock && !clip && !flagOn(FREE_HOST_KEY);
    const mq = NET.match, searching = !clip && !!(mq && (mq.status === "waiting" || mq.status === "matched") && !(mq.table && mq.table.status === "playing"));
    const matchBlock = clip || searching ? "" : `<h3 style="margin-top:12px">Find a table</h3>
      <p class="sub" style="margin:0 2px 8px">Play Euchre with strangers (stick the dealer, going alone, 24 cards, game to 10). Empty seats get bots after 45 seconds.${unlock ? "" : " Your first " + FREE_MM_MAX + " matchmade games are free."}</p>
      ${A().gnPanelHtml()}<button class="mode-btn primary" id="net-match">${!unlock && matchFreeLeft() <= 0 ? '<span aria-hidden="true">🔒</span> ' : ""}Find players</button>`;
    const card = searching ? mmCardHtml(mq, "Euchre with strangers (stick the dealer, going alone, 24 cards, game to 10). Bots fill empty chairs." + (unlock ? "" : " Your first " + FREE_MM_MAX + " matchmade games are free.")) : "";
    if (!NET.started) return `<div class="sub-panel"><h3>Play with Friends</h3>${NET.err ? `<p class="sub">${esc(NET.err)}</p><button class="mode-btn" id="net-retry">Try again</button>` : `<p class="sub">Connecting…</p>`}</div>`;
    return `<div class="sub-panel" id="net-panel">${card}<div${searching ? " hidden" : ""}><h3>Play with Friends</h3>
      <p class="sub">Host a live Euchre table or join a friend's code. Same invite links and App Clip join as Five Hundred.</p>
      ${tables.length ? `<div style="margin:8px 0">${tables.map((r) => `<button class="mode-btn" data-open="${r.table_id}">${esc(shownTable(r.info.name))} · ${esc(r.info.code)} · ${r.info.status === "lobby" ? "Lobby" : r.info.status === "done" ? "Finished" : "Playing"}</button>`).join("")}</div>` : ""}
      <label for="net-name">Your name</label><input id="net-name" maxlength="16" value="${esc(NET.name)}" style="display:block;width:100%;margin:6px 0 10px;padding:10px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.35);background:rgba(0,0,0,.2);color:inherit;font:inherit" />
      ${matchBlock}
      <label for="net-tname" style="display:block;margin-top:12px">Table name</label><input id="net-tname" maxlength="24" placeholder="Kitchen table" style="display:block;width:100%;margin:6px 0 10px;padding:10px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.35);background:rgba(0,0,0,.2);color:inherit;font:inherit" />
      <label for="net-mode" style="display:block;margin-top:10px">Pace</label><select id="net-mode" aria-label="Pace" style="display:block;width:100%;margin:6px 0 10px;padding:10px 12px;border-radius:12px"><option value="live">Live — everyone plays now</option><option value="async">At your own pace — play over days</option></select>
      ${freeLeft ? `<p class="sub" style="margin:0 2px 8px">Your first table is free.</p>` : ""}
      <button class="mode-btn primary" id="net-create">${unlock || freeLeft ? "" : '<span aria-hidden="true">🔒</span> '}Create table</button>
      <label for="net-code" style="display:block;margin-top:12px">Join a table</label>
      <input id="net-code" maxlength="8" placeholder="Table code" value="${esc(NET.joinCode)}" style="display:block;width:100%;margin:6px 0 10px;padding:10px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.35);background:rgba(0,0,0,.2);color:inherit;font:inherit;letter-spacing:.12em;text-transform:uppercase" />
      <button class="mode-btn" id="net-join">Join</button>
      ${blockedList().length ? `<button class="mode-btn" id="net-blocked" style="margin-top:8px">Blocked players</button>` : ""}
      <p class="sub" style="margin-top:10px">Friends always join free. Private tables use your house rules from Settings (defaults: stick the dealer, going alone, 24 cards, game to 10).</p></div></div>`;
  }
  function wireLivePanel() {
    const g = (id) => document.getElementById(id);
    if (g("net-retry")) g("net-retry").onclick = () => { NET.started = false; netStart().then(() => A().render()); };
    if (g("net-create")) g("net-create").onclick = () => netCreate((g("net-mode") && g("net-mode").value) || "live");
    if (g("net-join")) g("net-join").onclick = () => netJoin(g("net-code") && g("net-code").value);
    if (g("net-name")) g("net-name").onchange = (e) => { NET.name = e.target.value; };
    if (g("net-blocked")) g("net-blocked").onclick = netBlockedSheet;
    if (g("net-match")) g("net-match").onclick = () => matchJoinQueue();
    if (g("net-match-cancel")) g("net-match-cancel").onclick = () => matchLeaveQueue();
    document.querySelectorAll("[data-open]").forEach((b) => b.onclick = () => netOpen(b.dataset.open));
    mmWire();
  }
  function lobbyHtml() {
    const row = NET.rows[A().state.server]; if (!row) return "";
    const info = row.info, me = NET.user && NET.user.id, owner = info.owner === me;
    const seats = info.seats || [null, null, null, null];
    const o = (info.settings && info.settings.euchre) || {};
    const house = [o.stickDealer !== false ? "stick the dealer" : "dealer may pass", o.alone !== false ? "going alone" : "no going alone", Number(o.deck) === 32 ? "32 cards" : "24 cards", "game to " + (o.target || 10)].join(", ");
    const seatLine = (i) => { const s = seats[i]; const t = i % 2 === row.seat % 2 ? "your team" : "opponents"; return `<li>${SEAT_NAMES[i]} (${t}): ${s ? esc(s.user_id === me ? s.name + " (you)" : seatShown(s, i)) : "Open, a bot plays if nobody joins"}</li>`; };
    return `<div class="home-wrap"><div class="row" style="justify-content:space-between;align-items:center"><button id="net-back" aria-label="Back to your tables">‹ Tables</button></div>
      <h2 style="margin:8px 0 2px">${esc(shownTable(info.name))}</h2>
      <div class="sub">${info.mode === "async" ? "At your own pace." : "Live: everyone plays now."} · Euchre</div>
      <div style="margin:14px 0;padding:12px;background:rgba(0,0,0,.15);border-radius:12px;text-align:center"><div class="sub">Table code</div><div style="font-size:32px;letter-spacing:.18em;font-weight:700" aria-label="Table code ${esc(info.code.split("").join(" "))}">${esc(info.code)}</div>
        <button class="mode-btn primary" id="net-invite">Invite friends</button></div>
      <h3>Seats</h3><ul style="margin:4px 0 10px;padding-left:20px">${[0, 1, 2, 3].map(seatLine).join("")}</ul>
      <p class="sub">House rules: ${esc(house)}.</p>
      ${owner ? `<div class="settings-panel" style="margin-top:8px">
        <label><input type="checkbox" role="switch" id="lobby-stick" ${o.stickDealer !== false ? "checked" : ""}> Stick the dealer</label>
        <label><input type="checkbox" role="switch" id="lobby-alone" ${o.alone !== false ? "checked" : ""}> Going alone</label>
        <label><input type="checkbox" role="switch" id="lobby-canuck" ${o.canadianLoner ? "checked" : ""} ${o.alone === false ? "disabled" : ""}> Canadian loner</label>
        <label><input type="checkbox" role="switch" id="lobby-defend" ${o.defendAlone ? "checked" : ""} ${o.alone === false ? "disabled" : ""}> Defending alone</label>
        <label for="lobby-deck">Deck</label><select id="lobby-deck"><option value="24" ${Number(o.deck) !== 32 ? "selected" : ""}>24 cards</option><option value="32" ${Number(o.deck) === 32 ? "selected" : ""}>32 cards</option></select>
        <label for="lobby-target">Play to</label><select id="lobby-target">${[5, 7, 10, 11].map((n) => `<option value="${n}" ${Number(o.target || 10) === n ? "selected" : ""}>${n}</option>`).join("")}</select>
        <label for="lobby-mode">Pace</label><select id="lobby-mode"><option value="live" ${info.mode === "live" ? "selected" : ""}>Live</option><option value="async" ${info.mode === "async" ? "selected" : ""}>At your own pace</option></select>
        <button class="mode-btn primary" id="lobby-start" style="margin-top:12px">Start game${seats.filter(Boolean).length < 4 ? " (bots fill open seats)" : ""}</button>
      </div>` : `<p class="sub">Waiting for the host to start.</p>`}
      <button class="mode-btn" id="net-players" aria-label="Players at this table" style="margin-top:12px">Players</button>
      <button class="mode-btn" id="net-leave" style="margin-top:12px">Leave table</button></div>`;
  }
  function wireLobby() {
    const g = (id) => document.getElementById(id);
    const set = async (patch) => { try { const r = await api("settings", { table_id: A().state.server, ...patch }); if (r && r.table) { const row = NET.rows[A().state.server]; if (row) row.info = { ...row.info, ...r.table }; } A().render(); } catch (e) { A().appAlert(netMsg(e)); } };
    if (g("net-back")) g("net-back").onclick = () => { netClose(); A().state.server = null; A().state.screen = "home"; A().state.homeMode = "live"; A().render(); };
    if (g("net-invite")) g("net-invite").onclick = () => netInvite((NET.rows[A().state.server] && NET.rows[A().state.server].info) || A().state.netInfo);
    if (g("net-leave")) g("net-leave").onclick = () => netLeave(A().state.server);
    if (g("net-players")) g("net-players").onclick = netPlayers;
    if (g("lobby-start")) g("lobby-start").onclick = async () => {
      g("lobby-start").disabled = true;
      try { await api("start", { table_id: A().state.server }); } catch (e) { if (e && e.message !== "already_started") A().appAlert(netMsg(e)); }
      finally { const b = g("lobby-start"); if (b) b.disabled = false; }
    };
    if (g("lobby-mode")) g("lobby-mode").onchange = (e) => set({ mode: e.target.value });
    const pushRules = () => set({
      euchre: {
        stickDealer: !!(g("lobby-stick") && g("lobby-stick").checked),
        alone: !!(g("lobby-alone") && g("lobby-alone").checked),
        canadianLoner: !!(g("lobby-canuck") && g("lobby-canuck").checked),
        defendAlone: !!(g("lobby-defend") && g("lobby-defend").checked),
        deck: g("lobby-deck") && g("lobby-deck").value === "32" ? 32 : 24,
        target: Number((g("lobby-target") && g("lobby-target").value) || 10),
      },
    });
    ["lobby-stick", "lobby-alone", "lobby-canuck", "lobby-defend", "lobby-deck", "lobby-target"].forEach((id) => { if (g(id)) g(id).onchange = pushRules; });
  }
  function netBarHtml() {
    const info = A().state.netInfo || {};
    return `<div class="netbar"><div class="row" style="justify-content:space-between;align-items:center;margin-bottom:6px;gap:6px;flex-wrap:wrap">
      <button id="net-back" aria-label="Back to your tables">‹ Tables</button>
      <div style="text-align:center;flex:1;min-width:120px"><strong>${esc(info.name ? shownTable(info.name) : "Table")}</strong><div class="sub"><span>${info.mode === "async" ? "At your own pace" : "Live"} · ${esc(info.code || "")}</span></div></div>
      ${PLAYERS_BTN}</div></div>`;
  }
  function netFooterHtml() {
    const done = A().state.g && A().state.g.phase === "over";
    return `${done ? `<button id="net-rematch" class="primary">Rematch</button>` : ""}<button id="net-invite">Invite</button><button id="net-leave">Leave table</button>`;
  }
  function wireTable() {
    const g = (id) => document.getElementById(id);
    if (g("net-back")) g("net-back").onclick = () => { netClose(); A().state.server = null; A().state.g = null; A().state.screen = "home"; A().state.homeMode = "live"; A().render(); };
    if (g("net-invite")) g("net-invite").onclick = () => netInvite((NET.rows[A().state.server] && NET.rows[A().state.server].info) || A().state.netInfo);
    if (g("net-leave")) g("net-leave").onclick = () => netLeave(A().state.server);
    if (g("net-players")) g("net-players").onclick = netPlayers;
    if (g("net-rematch")) g("net-rematch").onclick = () => netRematch();
  }

  // Settings > Online: shown only while signed in online. Same wording and steps as Five Hundred.
  function accountHtml() {
    return (NET.started && NET.user) ? `<h3 style="margin-top:14px">Online</h3><button class="mode-btn" id="net-delete" style="margin-top:8px">Delete my online data</button>` : "";
  }
  async function deleteAccount() {
    A().appConfirm("Delete your online data? You'll leave every online table (bots take your seats), and your account, name and notification tokens are deleted, and past results show \"Former player\". This can't be undone. Games against bots and stats on this phone stay.", async () => {
      try {
        if (!NET.sb) netSb();
        const s = NET.sb && (await NET.sb.auth.getSession()).data.session;
        if (s) await api("delete_account", {});
        try { await NET.sb.auth.signOut({ scope: "local" }); } catch (e) {}
        netClose(); if (NET.feed) { try { NET.sb.removeChannel(NET.feed); } catch (e) {} }
        const st = A().state; if (st.server) { st.server = null; st.g = null; st.screen = "home"; }
        Object.assign(NET, { user: null, name: "", rows: {}, account: null, started: false, feed: null });
        A().appAlert("Your online data was deleted.");
        A().render();
      } catch (e) { A().appAlert(netMsg(e)); }
    }, "Delete");
  }
  function wireAccount() {
    const b = document.getElementById("net-delete"); if (b) b.onclick = deleteAccount;
    if (!NET.started) netStart().then(() => { if (NET.user && A().state.homeMode === "settings") A().render(); }).catch(() => {});
  }

  window.EuchreNet = {
    accountHtml, wireAccount, NET, CAPS, fetchGameNights, netStart, netCreate, netJoin, netAct, netOpen, netClose, livePanelHtml, wireLivePanel, lobbyHtml, wireLobby,
    netBarHtml, netFooterHtml, wireTable, openJoinLink, netLinkCode, netRematch, matchJoinQueue, isOnline: () => !!A().state.server, api, netMsg, SAVE_PROFILE: saveProfile,
  };
})();
