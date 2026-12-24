// Kitchen Table on the website. scripts/pack-web-site.mjs adds this file to both games; the iPhone app never loads it.
// It works on the page the games already draw: a key presses the same button or card a click does, so no rules live here.
// html.desk (set in the page head) means a computer: a mouse or trackpad.
(function () {
  "use strict";
  const root = document.documentElement, app = document.getElementById("app");
  if (!app) return;
  const $ = (s, el) => (el || document).querySelector(s), $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const desk = () => root.classList.contains("desk"), euchre = !!window.EuchreNet;
  const dialog = () => $$("[role=dialog],[role=alertdialog]").pop() || null;
  const usable = el => { if (!el || el.disabled) return false; const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; };

  // ---- Text size: Settings writes the size onto <html>; pass it to the computer layout as --ts.
  const tsStyle = document.head.appendChild(document.createElement("style"));
  function textScale() {
    let v = null; try { v = localStorage.getItem("kt_text") || localStorage.getItem("five_hundred_text"); } catch (e) {}
    const css = "html.desk{--ts:" + ({ larger: 1.25, largest: 1.5 }[v] || 1) + "}";
    if (tsStyle.textContent !== css) tsStyle.textContent = css;
  }

  // ---- Words. The games talk to a phone; swap those words as they are drawn, before anyone sees them.
  const SITE_WORDS = [
    [/Sign in with Apple so your tables[^.]*\./g, "Your tables stay in this browser."],
    [/Sign in with Apple keeps your tables[^.]*\./g, "You play online as a guest, and your tables stay in this browser."],
    // The Privacy sheet: what is true of the website.
    [/^In the full app, Sign in with Apple is the usual way[^]*$/, "The first time you go online, the game makes a guest account for this browser: a random ID, with no email or phone, so the server can keep your table. The website never asks you to sign in."],
    [/^Full Table is a one-time purchase processed by Apple[^]*$/, "Full Table is sold only in the iPhone app. The website never asks for payment."],
    [/ You can also Sign out of Apple without deleting the account\./, ""], [/ If you allow notifications, we store a device token[^.]*\./, ""],
    [/your account, name and notification tokens are erased/, "your account and name are erased"],
    [/Deleting the app removes what is only on this phone/g, "Clearing this site's data in your browser removes what is only here"],
    [/Deleting the app removes them\./g, "Clearing this site's data in your browser removes them."],
    [/\bon this phone\b/g, "in this browser"],
    [/Friends can scan this with the iPhone camera, tap the link,/, "Friends can scan this with a phone, open the link on any device,"],
    [/ Same invite links and App Clip join as Five Hundred\./, ""],
    [/\bSound, haptics, coach\b/, "Sound, coach"] // a browser has none, and Settings leaves them out here
  ];
  const DESK_WORDS = [[/\b([Tt])ap (?=(?:an?|the|it|to|Join|Not now|Unlock|Players|Deal)\b)/g, (m, t) => (t === "T" ? "C" : "c") + "lick "]];
  function words(n) {
    if (n.nodeType === 3) {
      let s = n.data; if (!/tap|phone|Apple|app\b|notification|App Clip|haptic/i.test(s)) return;
      for (const [re, to] of desk() ? SITE_WORDS.concat(DESK_WORDS) : SITE_WORDS) s = s.replace(re, to);
      if (s !== n.data) n.data = s;
    } else if (n.nodeType === 1 && !/^(SCRIPT|STYLE|TEXTAREA|svg)$/.test(n.tagName)) n.childNodes.forEach(words);
  }

  // ---- Get the iPhone app, on a computer: a code for the phone's camera. Links open in a new tab, so a game is never left.
  function scanCode(url) {
    if (typeof window.qrcode !== "function") return "";
    const q = window.qrcode(0, "M"); q.addData(url); q.make();
    const n = q.getModuleCount(); let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
    return `<div class="kt-scan"><svg viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="Code for the App Store page" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path fill="#111" d="${d}"/></svg></div>`;
  }
  const goOut = window.openOut;
  if (typeof goOut === "function") window.openOut = url => {
    if (!desk() || !/^https?:/i.test(url)) return goOut(url);
    const page = () => window.open(url, "_blank", "noopener"), code = /\/id6827233529\b/.test(url) ? scanCode(url) : "";
    if (!code) return page();
    window.appSheet("Get the iPhone app", [{ html: code }, "Point your iPhone's camera at this code."], [{ label: "Open the App Store page", run: page }, { label: "Close", primary: true }]);
  };

  // ---- An invite link opened by someone new. The games say "Enter your name, then tap Join."; ask for the name right
  // there instead, then fill in the Join a table form and press Join, as the guest would.
  const sheet = window.appSheet;
  function askName() {
    let name = "";
    sheet("You're invited to a table", [{ html: '<label for="kt-name">Your name, for the others at the table</label><input id="kt-name" class="kt-name" maxlength="16" autocomplete="nickname" enterkeyhint="go">' }], [{ label: "Not now" }, { label: "Join the table", primary: true, run: () => {
      if (!name.trim()) return askName();
      const code = $("#net-code", app), link = /[?&](?:code|join)=(\w+)/.exec(location.search);
      $("#net-name", app).value = name; if (!code.value && link) code.value = link[1]; press($("#net-join", app));
    } }]);
    const box = dialog(), input = $("#kt-name", box);
    input.oninput = () => { name = input.value; };
    input.onkeydown = e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); $("button.primary", box).click(); } };
    input.focus();
  }
  const noName = text => /^Enter your name, then tap Join/.test(text) && $("#net-name", app) && $("#net-code", app) && $("#net-join", app);
  if (typeof sheet === "function") window.appSheet = (title, paras, buttons, opt) => {
    if (!title && noName(paras && paras[0])) return askName();
    // Inviting friends: leave out what this browser cannot do. Texts need an Apple device; without a share sheet, Share only copies.
    if (Array.isArray(buttons) && buttons.some(b => b.label === "Copy link")) {
      buttons = buttons.filter(b => !(b.label === "Send in Messages" && !/Mac|iP(hone|ad|od)/.test(navigator.platform)) && !(b.label === "Share…" && !navigator.share));
      if (!buttons.some(b => b.primary)) { const i = Math.max(0, buttons.findIndex(b => /^(Share…|Copy link)$/.test(b.label))); buttons[i] = { ...buttons[i], primary: true }; }
    }
    return sheet(title, paras, buttons, opt);
  };
  if (window.__euchreApp) window.__euchreApp.appSheet = window.appSheet; // Euchre's online play reaches it this way

  // ---- Install: Chrome and Edge offer it when they are ready. The game then has its own window and icon.
  let installer = null;
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installer = e; dress(); });
  window.addEventListener("appinstalled", () => { installer = null; const c = $("#site-install"); if (c) c.remove(); });
  function installCard() {
    const c = document.createElement("div"); c.id = "site-install"; c.className = "home-card"; c.tabIndex = 0; c.setAttribute("role", "button");
    c.innerHTML = '<div class="icon" aria-hidden="true">＋</div><div><h2>Install Kitchen Table</h2><p>Its own window and icon. Bots work without internet.</p></div>';
    c.onclick = () => { const i = installer; if (i) { installer = null; c.remove(); i.prompt(); } };
    return c;
  }
  if ("serviceWorker" in navigator && window.isSecureContext) navigator.serviceWorker.register(euchre ? "../sw.js" : "sw.js").catch(() => {});

  // ---- After every redraw, before it is shown.
  const title = document.title;
  function dress() {
    const wrap = $(".home-wrap", app), tbl = $(".tbl", app);
    if (wrap) {
      const get = $("#site-card", wrap), set = $("#nav-settings", wrap), day = $("#daily-card", wrap);
      if (installer && !$("#site-install", wrap) && $("#pick-500,#bots-card", wrap)) wrap.appendChild(installCard());
      // On a computer the ways to play come first; the iPhone app and Settings follow.
      if (desk() && set && day && set.previousElementSibling && day.compareDocumentPosition(set) & Node.DOCUMENT_POSITION_FOLLOWING) wrap.insertBefore(set, day);
      if (desk() && get && get.nextElementSibling && get.nextElementSibling.id !== "site-install") { const i = $("#site-install", wrap); wrap.insertBefore(get, i); }
    }
    const foot = tbl && $(".footer", tbl);
    if (desk() && foot && !$(".kt-keys", foot)) {
      const b = document.createElement("button"); b.className = "kt-keys"; b.innerHTML = "<kbd>?</kbd> Keyboard"; b.onclick = showKeys; foot.prepend(b);
    }
    // A tab in the background says when the table is waiting for you.
    document.title = (document.hidden && $(".seat.me.turn", app) ? "Your turn · " : "") + title;
    refocus();
  }

  // ---- Keyboard
  const SUITS = { s: "S", c: "C", d: "D", h: "H", n: "NT" };
  const NEXT = "#bid-go,#drop,#dump,#discard,#dealdone,#dealnext,#newgame,#handoff-ok"; // what Enter presses when nothing is picked out
  const hand = () => $$(".seat.me .card:not(.back)", app);
  const playable = () => hand().filter(c => c.getAttribute("role") === "button" && c.getAttribute("aria-disabled") !== "true" && !c.classList.contains("bad"));
  const next = () => $$(NEXT, app).find(usable);
  let last = null, back = 0; // the control last picked out with the arrows, and when the focus last moved on to another card by itself
  // A shortcut leaves nothing picked out, so the next Enter means "go on" (bid, put back, next hand), not the same button again.
  const press = el => { if (!usable(el)) return false; if (el !== document.activeElement) last = null; el.click(); return true; };
  app.addEventListener("focusin", e => {
    const el = e.target, k = ["id", "n", "s", "suit", "joker"].find(k => el.dataset[k] != null);
    last = { at: hand().indexOf(el), sel: el.id ? "#" + CSS.escape(el.id) : k ? `[data-${k}="${CSS.escape(el.dataset[k])}"]` : null };
  });
  // The games redraw the whole table after each move, which drops the focus. While someone plays by keyboard, put it back.
  function refocus() {
    if (!root.classList.contains("keys") || !last || dialog() || (document.activeElement && document.activeElement !== document.body)) return;
    // The card just played may still lie on the table under the same name, so only cards in the hand count.
    const was = last.sel, all = hand(), can = playable(); let el = was && $$(was, app).find(e => usable(e) && (!e.classList.contains("card") || can.includes(e)));
    if (!el) el = last.at >= 0 && can.sort((a, b) => Math.abs(all.indexOf(a) - last.at) - Math.abs(all.indexOf(b) - last.at))[0];
    if (el) { el.focus({ preventScroll: true }); if (!was || !el.matches(was)) back = performance.now(); }
  }
  // The nearest control in the direction of the arrow; straying sideways counts three times as far.
  function nearest(cur, dir, list) {
    const mid = el => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, [x, y] = mid(cur);
    let best = null, cost = Infinity;
    for (const el of list) {
      if (el === cur) continue;
      const [a, b] = mid(el), along = { Right: a - x, Left: x - a, Down: b - y, Up: y - b }[dir], off = Math.abs(dir === "Left" || dir === "Right" ? b - y : a - x);
      if (along > 4 && along + 3 * off < cost) { cost = along + 3 * off; best = el; }
    }
    return best;
  }
  function arrow(dir, box) {
    const cur = document.activeElement;
    if (box) { // Up and Down still scroll a long sheet
      if (dir === "Up" || dir === "Down") return false;
      const slide = $(dir === "Left" ? "#learn-back" : "#learn-next", box); if (slide) { if (usable(slide)) slide.focus(); return press(slide); }
      const list = $$("button", box).filter(usable), i = list.indexOf(cur), to = list[i + (dir === "Left" ? -1 : 1)];
      if (to) to.focus(); return !!to;
    }
    const tbl = $(".tbl", app), picked = cur && cur !== document.body && app.contains(cur);
    if (!tbl && !picked) return false; // the page scrolls
    const cards = tbl ? playable() : [], buttons = $$(tbl ? "button" : "button,[role=button],select,input,a[href]", app).filter(usable);
    const to = picked ? nearest(cur, dir, cards.concat(buttons)) : cards.length && !$(".pad", app) ? cards[dir === "Left" ? cards.length - 1 : 0] : $$(".side button", app).find(usable);
    if (to) to.focus({ preventScroll: !!tbl }); return !!to;
  }
  function table(k, e) {
    const cur = document.activeElement, onCard = cur && cur.matches(".seat.me .card"), picking = $("#drop,#dump,#discard", app), pad = $(".pad", app);
    if (k === "Enter" || k === " ") {
      if (cur && cur !== document.body && !onCard) return false; // the browser presses the button that has the focus
      if (e.repeat || (onCard && performance.now() - back < 350)) return true; // a held or doubled key never plays the next card
      return press(onCard && !(picking && k === "Enter" && next()) ? cur : next());
    }
    if (e.repeat) return false;
    if (/^\d$/.test(k)) { const bid = $(`[data-n="${k === "0" || k === "1" ? 10 : k}"]`, app); return pad ? press(bid) : press(playable().includes(hand()[(+k || 10) - 1]) ? hand()[(+k || 10) - 1] : null); }
    if (SUITS[k]) { // a suit in Five Hundred's bid pad waits for Enter; so does a suit that would be called at once
      const b = $(`[data-s="${SUITS[k]}"],[data-suit="${SUITS[k]}"],[data-joker="${SUITS[k]}"]`, app);
      if (!usable(b)) return false; if (b.dataset.s) return press(b); b.focus(); return true;
    }
    const id = { p: "#pass", o: "#order", a: "#alone", u: "#undo" }[k]; return id ? press($(id, app)) : false;
  }
  function showKeys() {
    if (dialog()) return true;
    const rows = [["← ↑ ↓ →", "Move between cards and buttons"], ["Enter", "Play the card, or press the button"], ["1 – 9, 0", euchre ? "Play that card, counting from the left" : "Play that card, counting from the left. When you bid: 6 to 9, and 0 for ten"],
      [euchre ? "S C D H" : "S C D H N", euchre ? "Pick a suit to name as trump, then Enter" : "The suit of your bid, or no trump, then Enter"], ["P", "Pass"],
      ...(euchre ? [["O", "Order it up, or pick it up"], ["A", "Go alone"]] : [["Space", "Pick a card to put back, or keep it"]]), ["U", "Undo, against the bots"], ["F", "Full screen"], ["Esc", "Menu"]];
    window.appSheet("Keyboard", [{ html: '<dl class="kt-keylist">' + rows.map(([k, t]) => `<dt><kbd>${k}</kbd></dt><dd>${t}</dd>`).join("") + "</dl>" }], [{ label: "Close", primary: true }]);
    return true;
  }
  function fullScreen() { try { document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen().catch(() => {}); } catch (e) {} return true; }
  window.addEventListener("keydown", e => {
    if (!desk() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const t = e.target, k = e.key.length === 1 ? e.key.toLowerCase() : e.key, box = dialog();
    if (t && t.matches && t.matches("input:not([type=checkbox]),textarea,select")) { if (k === "Enter" && t.id === "net-code" && press($("#net-join"))) e.preventDefault(); return; }
    let done = false;
    if (k.startsWith("Arrow")) done = arrow(k.slice(5), box);
    else if (box) { // a sheet handles its own keys while it has the focus
      if (!box.contains(document.activeElement)) { const all = $$("button", box).filter(usable), main = all.find(b => b.classList.contains("primary")) || all[all.length - 1];
        if (k === "Enter") done = press(main); else if (k === "Escape") done = press(all.find(b => /^(close|done|cancel|not now|no thanks|got it|ok)$/i.test(b.textContent.trim()))); }
    } else if (k === "?") done = showKeys();
    else if (k === "f") done = !e.repeat && fullScreen();
    else if ($(".tbl", app)) done = k === "Escape" ? press($("#menu", app)) : table(k, e);
    if (done) { e.preventDefault(); e.stopImmediatePropagation(); root.classList.add("keys"); }
  }, true);
  for (const ev of ["pointerdown", "wheel"]) window.addEventListener(ev, () => root.classList.remove("keys"), { passive: true, capture: true });

  // ---- Go
  const redraw = new MutationObserver(ms => { for (const m of ms) if (m.type === "characterData") words(m.target); else m.addedNodes.forEach(words); dress(); });
  redraw.observe(document.body, { childList: true, subtree: true, characterData: true });
  new MutationObserver(textScale).observe(root, { attributes: true, attributeFilter: ["style"] });
  try { matchMedia("(hover:hover) and (pointer:fine)").addEventListener("change", e => { root.classList.toggle("desk", e.matches); dress(); }); } catch (e) {}
  document.addEventListener("visibilitychange", dress);
  // An invited guest skipped "Have you played before?" (see the pack script). Ask it on the next visit.
  if (window.KT_GUEST) window.addEventListener("pagehide", () => { try { localStorage.removeItem("five_hundred_welcomed"); } catch (e) {} });
  const early = typeof sheet === "function" && dialog(), text = early && early.textContent.trim();
  textScale(); words(document.body); dress();
  window.dispatchEvent(new Event("resize")); // lay the hand out again at the computer's sizes
  if (early && noName(text)) { press($("button", early)); askName(); } // the notice was up before this file was
})();
