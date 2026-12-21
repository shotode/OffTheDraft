(function () {
  "use strict";
  var COLORS = ["var(--c0)","var(--c1)","var(--c2)","var(--c3)","var(--c4)","var(--c5)","var(--c6)","var(--c7)"];
  var SAMPLE_CAPS = ["Marved","Prod","Hamy","Guapo","Kyedae","ShahZaM","iiTzTimmy","Tarik"];
  var SAMPLE_POOL = ["Josh Seki","aejay","wasabiicat","kaemi","rawdogmoon","Yugi","Redify","Vinnie Hacker","primate page","NICEWIG","Yvonnie","disguisedtoast","Tyler1","Eggster","Lacy","Grim","Zoii","Yusur","ariasaki","fanfan","eally","shiro","tenzin","temet","Erobb","Stabileronaldo","Laisys","Valkyrae","PGE","yarg","supertf","lia","keeoh"];

  function $(s) { return document.querySelector(s); }
  function el(tag, props) {
    var e = document.createElement(tag), k, v;
    props = props || {};
    for (k in props) {
      v = props[k];
      if (k === "class") e.className = v;
      else if (k === "style") e.style.cssText = v;
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, "");
      else if (v !== false && v != null) e.setAttribute(k, v);
    }
    for (var i = 2; i < arguments.length; i++) append(e, arguments[i]);
    return e;
  }
  function append(e, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(e, x); }); return; }
    e.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  function fill(node) { node.replaceChildren(); for (var i = 1; i < arguments.length; i++) append(node, arguments[i]); }
  function uid() { return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3); }
  var toastTimer = 0;
  function toast(msg) {
    var t = $("#toast"); t.textContent = msg || ""; t.classList.toggle("show", !!msg); clearTimeout(toastTimer);
    if (msg) toastTimer = setTimeout(function () { t.classList.remove("show"); t.textContent = ""; }, /^Still connecting/.test(msg) ? 15000 : 4500);
  }
  function use(name) {
    try { return Promise.resolve(window.claude && window.claude.use ? window.claude.use(name) : null).then(function (x) { return x || null; }, function () { return null; }); }
    catch (e) { return Promise.resolve(null); }
  }

  var DEFAULT = { title: "Draft Night", teamSize: 5, snake: true, status: "setup", captains: [], pool: [], rankImgs: {} };
  var cfg = clone(DEFAULT), picks = [];
  var db = null, isAdmin = false, isEditor = false, mods = {}, modUser = "", loginKey = "", canWrite = true, gotCfg = false, gotPicks = false;
  var view = "audience", sel = null, busy = false, resetArm = false, resetTimer = 0;
  var myUid = null, userNs = null, claims = {}, codes = {}, fullArm = false, fullTimer = 0;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------- people: avatars, photos, taglines ---------- */
  var br = null, assets = null, brArm = "", brTimer = 0;
  function safeImg(id) { return typeof id === "string" && /^[0-9a-f]{32}$/.test(id) ? ((window.__assets && window.__assets[id]) || "") : ""; }
  function initials(n) { var p = String(n || "?").trim().split(/\s+/); return ((p[0] || "?").charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : "")).toUpperCase(); }
  function avatar(p, size) {
    var u = safeImg(p && p.img), c = el("span", { class: "av" + (size ? " " + size : "") });
    if (u) c.append(el("img", { src: u, alt: "", style: "width:100%;height:100%;object-fit:cover" }));
    else c.textContent = initials(p && p.name);
    return c;
  }
  function personNode(p) {
    return el("span", { class: "who" }, avatar(p, "md"), el("span", { class: "txt" }, p.name, p.tag ? el("span", { class: "tl" }, p.tag) : null));
  }
  function setPerson(id, which, patch) {
    var list = (which === "pool" ? cfg.pool : cfg.captains).map(function (x) { return x.id === id ? Object.assign({}, x, patch) : x; });
    var o = {}; o[which === "pool" ? "pool" : "captains"] = list;
    return saveCfg(o);
  }
  function squareJpeg(file, px) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var s = Math.min(im.width, im.height), c = document.createElement("canvas");
        c.width = c.height = px;
        c.getContext("2d").drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, px, px);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? res(b) : rej(new Error("Could not read that image.")); }, "image/jpeg", 0.85);
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error("That file is not an image.")); };
      im.src = url;
    });
  }
  async function uploadPhoto(id, which, file) {
    if (!assets) { toast("Photo upload is not available in this view."); return; }
    toast("Uploading photo...");
    try {
      var blob = await squareJpeg(file, 256);
      var r = await assets.upload(blob, { type: "image/jpeg" });
      await setPerson(id, which, { img: r.id });
      toast("");
    } catch (e) { toast("Photo upload failed" + (e && e.message ? ": " + e.message : ".")); }
  }
  function photoControls(p, which) {
    if (!assets) return null;
    var file = el("input", { type: "file", accept: "image/*", hidden: true, "aria-label": "Photo for " + p.name });
    file.addEventListener("change", function () { if (file.files && file.files[0]) uploadPhoto(p.id, which, file.files[0]); });
    return [file,
      el("button", { class: "btn small", type: "button", onclick: function () { file.click(); } }, p.img ? "Change photo" : "Add photo"),
      p.img ? el("button", { class: "btn small", type: "button", "aria-label": "Clear photo for " + p.name, onclick: function () { setPerson(p.id, which, { img: "" }); } }, "Clear") : null];
  }
  function playerRow(p, canRemove) {
    var tag = el("input", { type: "text", class: "tagin", maxlength: "40", placeholder: "Tagline: rank, role, main", value: p.tag || "", "aria-label": "Tagline for " + p.name });
    tag.addEventListener("change", function () { setPerson(p.id, "pool", { tag: tag.value.trim().slice(0, 40) }); });
    return el("li", { class: "prow" }, el("div", { class: "who" }, avatar(p, "md"), el("span", { class: "nm" }, p.name, canRemove ? null : el("span", { class: "tl picked" }, "Picked"))), el("div", { class: "tools" }, rankSelects(p, "pool"), photoControls(p, "pool")),
      el("div", { class: "acts" }, canRemove ? el("button", { class: "btn small", type: "button", "aria-label": "Remove " + p.name, onclick: function () { saveCfg({ pool: cfg.pool.filter(function (x) { return x.id !== p.id; }) }); } }, "×") : null));
  }

  /* ---------- captain access: admin-issued codes ---------- */
  var ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  function newCode() {
    var a = new Uint32Array(6), s = "", i;
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a); else for (i = 0; i < 6; i++) a[i] = Math.floor(Math.random() * 4294967296);
    for (i = 0; i < 6; i++) s += ALPHA.charAt(a[i] % ALPHA.length);
    return s;
  }
  async function hashCode(code) {
    var t = "draftnight:" + code;
    try {
      var buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    } catch (e) {
      var h1 = 0xdeadbeef, h2 = 0x41c6ce57, i;
      for (i = 0; i < t.length; i++) { var ch = t.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
      h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
      h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
      return "f" + (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
    }
  }
  function claimOf(c) { var cl = claims[c.id]; return cl && c.codeHash && cl.h === c.codeHash ? cl : null; }
  function myCaptain() {
    if (!myUid) return null;
    for (var i = 0; i < cfg.captains.length; i++) { var cl = claimOf(cfg.captains[i]); if (cl && cl.uid === myUid) return cfg.captains[i]; }
    return null;
  }
  async function joinCaptain(raw) {
    var code = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!code) { toast("Enter your captain code."); return; }
    if (!db || !myUid) { toast("Not connected to the draft server yet. Try again in a moment."); return; }
    var h = await hashCode(code), cap = null;
    cfg.captains.forEach(function (c) { if (c.codeHash === h) cap = c; });
    if (!cap) { toast("That code does not match a captain."); return; }
    var cl = claimOf(cap);
    if (cl && cl.uid !== myUid) { toast("That captain spot is already taken. Ask the moderator for a new code."); return; }
    try { await db.doc("claims/" + cap.id).set({ uid: myUid, h: h }); toast(""); }
    catch (e) { toast("Could not join. Check the code and try again."); }
  }
  async function saveCodes(patch) { codes = Object.assign({}, codes, patch); await db.doc("secrets/codes").set(codes); }
  async function makeCaptain(name, ci) { var code = newCode(); return { cap: { id: "c" + uid(), name: name, ci: ci, codeHash: await hashCode(code) }, code: code }; }
  async function resetCode(c) {
    try {
      var code = newCode(), h = await hashCode(code), o = {}; o[c.id] = code;
      await saveCodes(o);
      await setPerson(c.id, "captains", { codeHash: h });
    } catch (e) { toast("Could not make a code."); }
  }
  function captainAccess(c) {
    var cl = claimOf(c), code = codes[c.id];
    var status = el("span", { class: "muted" }, cl ? "Joined" : "Not joined yet");
    if (cl && userNs) userNs.profiles([cl.uid]).then(function (ps) { var pr = ps[cl.uid]; status.textContent = "Joined" + (pr && pr.name ? " as " + pr.name : ""); });
    return el("div", { class: "assign" }, status,
      code ? el("span", { class: "mono code" }, "Code " + code) : null,
      el("button", { class: "btn small", type: "button", onclick: function () { resetCode(c); } }, c.codeHash ? "New code" : "Make code"),
      cl ? el("button", { class: "btn small", type: "button", onclick: function () { db.doc("claims/" + c.id).delete().catch(function () { toast("Could not unassign."); }); } }, "Unassign") : null);
  }

  /* ---------- modes, ranks, moderator accounts ---------- */
  var RANKS = [["UNR","Unranked"],["IRN","Iron"],["BRZ","Bronze"],["SLV","Silver"],["GLD","Gold"],["PLT","Platinum"],["DIA","Diamond"],["ASC","Ascendant"],["IMM","Immortal"],["RAD","Radiant"]];
  var lastN = -1, annTimer = 0, toolsKey = "", autoGuard = -1;
  var AUTOS = [["1", "Auto-pick the best available player"], ["0", "Do nothing"]];
  var TIMERS = [["0", "Off"], ["30", "30 seconds"], ["45", "45 seconds"], ["60", "60 seconds"], ["90", "90 seconds"], ["120", "120 seconds"]];
  var BFORMATS = [["single", "Single elimination"], ["double", "Double elimination"], ["double-reset", "Double elimination + grand final reset"]];
  function deadline() {
    var t = Number(cfg.timer); if (!t || cfg.status !== "live") return 0;
    var n = picks.length, start = n ? picks[n - 1].at : cfg.liveAt;
    if (cfg.treset && cfg.treset.n === n) start = Math.max(start || 0, cfg.treset.at);
    if (!start) return 0;
    var extra = cfg.textra && cfg.textra.n === n ? cfg.textra.add : 0;
    return start + (t + extra) * 1000;
  }
  setInterval(function () {
    var dl = deadline();
    document.querySelectorAll(".ctimer").forEach(function (t) {
      if (!dl) { t.textContent = ""; return; }
      var sec = Math.max(0, Math.ceil((dl - Date.now()) / 1000));
      t.textContent = Math.floor(sec / 60) + ":" + ("0" + (sec % 60)).slice(-2);
      t.classList.toggle("low", sec <= 10); t.classList.toggle("up", sec === 0);
    });
    if (dl && cfg.autopick !== "0" && cfg.status === "live" && db && !busy && Date.now() > dl + 400 && autoGuard !== picks.length) {
      var d = derive(), mine = myCaptain();
      if (d.clock && (isAdmin || (mine && mine.id === d.clock.id))) {
        var av = available().sort(function (a, b) { return (rIdx(b.pk) - rIdx(a.pk)) || (rIdx(b.cr) - rIdx(a.cr)) || a.name.localeCompare(b.name); });
        autoGuard = picks.length;
        if (av.length) { doPick(av[0].id, d.clock.id, true); toast("Time ran out. Auto-picked " + av[0].name + " for Team " + d.clock.name + "."); }
      }
    }
  }, 250);
  var FONTS = [["broadcast", "Broadcast (Barlow + Inter)"], ["esports", "Esports (Rajdhani + Inter)"], ["bold", "Bold (Anton + Inter)"], ["clean", "Clean (Space Grotesk)"], ["classic", "Classic (Playfair + Inter)"], ["tech", "Tech (JetBrains Mono)"]];
  function styleSel(id, list, key, def) {
    var sl = el("select", { id: id }, list.map(function (k) { return el("option", { value: k[0], selected: (cfg[key] || def) === k[0] }, k[1]); }));
    sl.addEventListener("change", function () { var o = {}; o[key] = sl.value; saveCfg(o); });
    return sl;
  }
  var SKINS = [["light", "Light"], ["dark", "Dark"], ["valorant", "Valorant"], ["lol", "League of Legends"]];
  function packTeams() {
    document.querySelectorAll(".arena").forEach(function (a) {
      var rows = parseInt(a.style.getPropertyValue("--rows"), 10) || 4;
      a.style.rowGap = rows <= 2 ? "3px" : "";
      a.querySelectorAll(".team").forEach(function (t) {
        var r = parseInt(t.style.getPropertyValue("--r"), 10) || 1;
        t.style.alignSelf = rows >= 4 ? "center" : (r * 2 <= rows ? "end" : (r * 2 === rows + 1 ? "center" : "start"));
      });
    });
  }
  function rlabel(c) { return (cfg.rankNames && cfg.rankNames[c]) || c; }
  (function () { var h = document.querySelector("header.top"), w = document.querySelector(".wrap"); if (h && w && h.parentNode === w) document.body.insertBefore(h, w); })();
  (function () { var t = document.getElementById("toast"); if (t && t.parentNode !== document.body) document.body.appendChild(t); })();
  var sideEl = document.createElement("nav"); sideEl.id = "side"; sideEl.className = "side"; sideEl.hidden = true; document.body.insertBefore(sideEl, document.body.firstChild);
  var SECS = [["run", "Run Draft"], ["people", "Captains & Players"], ["ranks", "Rank Logos"], ["seed", "Seeding & Settings"], ["share", "Link & Access"]];
  var VIEWS = [["audience", "Drafting"], ["captain", "Captain"], ["bracket", "Bracket"]];
  function renderSide() {
    var AL = allowed(), modOn = mode() === "mod" && isAdmin, vs = VIEWS.filter(function (v) { return AL.indexOf(v[0]) >= 0; });
    var show = modOn || vs.length > 1;
    sideEl.hidden = !show; document.body.classList.toggle("hasnav", show);
    if (!show) return;
    sideEl.replaceChildren();
    function btn(label, on, fn) { var b = el("button", { type: "button" }, label); if (on) b.setAttribute("aria-current", "page"); b.addEventListener("click", fn); return b; }
    if (modOn) {
      SECS.forEach(function (g) { sideEl.append(btn(g[1], view === "admin" && adGroup === g[0], function () { adGroup = g[0]; view = "admin"; renderAll(); })); });
      sideEl.append(el("hr"));
    }
    vs.forEach(function (v) { sideEl.append(btn(v[1], view === v[0], function () { view = v[0]; renderAll(); })); });
  }
  $("#gear").addEventListener("click", function () { view = "admin"; renderAll(); });
  function tick() { var t = $("#hdrTime"); if (t) t.textContent = new Date().toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }); }
  tick(); setInterval(tick, 15000);
  $("#rulesBtn").addEventListener("click", function () {
    var m = el("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "Rules" }, el("div", { class: "modalcard" }, el("h3", {}, "Rules"), el("p", { class: "rulestext" }, cfg.rules || ""), el("button", { class: "btn primary", type: "button", onclick: function () { m.remove(); } }, "Close")));
    m.addEventListener("click", function (e) { if (e.target === m) m.remove(); });
    document.body.append(m);
  });
  async function uploadHost(file) {
    if (!assets) { toast("Photo upload is not available."); return; }
    toast("Uploading photo...");
    try { var b = await squareJpeg(file, 256), r = await assets.upload(b, { type: "image/jpeg" }); await saveCfg({ hostImg: r.id }); toast(""); }
    catch (e) { toast("Photo upload failed" + (e && e.message ? ": " + e.message : ".")); }
  }
  function fitStage() {
    var w = document.querySelector(".wrap"), on = view !== "admin";
    document.body.classList.toggle("fit", on);
    if (!on) { w.style.transform = ""; w.style.left = ""; w.style.top = ""; w.style.width = ""; w.style.height = ""; return; }
    var nw = document.body.classList.contains("hasnav") ? 190 : 0, hd = document.querySelector("header.top"), top0 = hd ? hd.offsetHeight + 14 : 0, availH = innerHeight - top0, s = availH / 900, W = (innerWidth - nw) / s;
    if (W < 1200) { s = (innerWidth - nw) / 1200; W = 1200; }
    w.style.width = W + "px"; w.style.height = availH / s + "px"; w.style.setProperty("--ch", ((availH / s - 12 - 42) / 4) + "px"); packTeams(); w.style.transform = "scale(" + s + ")"; w.style.left = nw + "px"; w.style.top = top0 + "px";
  }
  window.addEventListener("resize", function () { fitStage(); requestAnimationFrame(drawBracketLines); });
  function mode() { var h = (location.hash || "").replace("#", ""); return h === "captain" ? "captain" : h === "moderator" ? "mod" : h === "drafting" ? "draft" : h === "bracket" ? "bracket" : "watch"; }
  function allowed() { var m = mode(); return m === "mod" ? (isAdmin ? ["audience", "captain", "bracket", "admin"] : ["admin"]) : m === "captain" ? ["captain"] : m === "draft" ? ["audience"] : m === "bracket" ? ["bracket"] : ["audience", "bracket"]; }
  function rbadge(label, code) {
    code = code || "UNR"; var u = safeImg(cfg.rankImgs && cfg.rankImgs[code]);
    return el("span", { class: "rk", title: label + " " + code }, el("small", {}, label), u ? el("img", { src: u, alt: "" }) : null, el("b", {}, rlabel(code)));
  }
  function ranks(p) { return el("span", { class: "ranks" }, rbadge("Peak", p && p.pk), rbadge("Curr.", p && p.cr)); }
  function rankSelects(p, which) {
    return ["pk", "cr"].map(function (f) {
      var sl = el("select", { class: "rsel", "aria-label": (f === "pk" ? "Peak" : "Current") + " rank for " + p.name }, RANKS.map(function (r) { return el("option", { value: r[0], selected: (p[f] || "UNR") === r[0] }, (f === "pk" ? "Peak " : "Now ") + rlabel(r[0])); }));
      sl.addEventListener("change", function () { var o = {}; o[f] = sl.value; setPerson(p.id, which, o); });
      return sl;
    });
  }
  function announce(p) {
    if (view === "admin") return;
    var cap = byId(cfg.captains, p.captainId), pl = byId(cfg.pool, p.playerId) || { name: "(removed)" };
    if (!cap) return;
    var dark = [1, 2, 3, 4].indexOf((cap.ci || 0) % 8) >= 0;
    var a = el("div", { class: "ann", style: "--tc:" + colorOf(cap) + ";color:" + (dark ? "#121826" : "#fff") }, avatar(pl, "lg"),
      el("div", { class: "atxt" }, el("div", { class: "akick" }, "Team " + cap.name + " takes"), el("div", { class: "big" }, pl.name), ranks(pl)),
      el("div", { class: "apick" }, el("small", {}, "Pick"), el("b", {}, String(p.n))));
    var h = $("#ann"); h.replaceChildren(a); clearTimeout(annTimer); annTimer = setTimeout(function () { h.replaceChildren(); }, 2100);
  }
  async function uploadRank(code, file) {
    if (!assets) { toast("Logo upload is not available."); return; }
    toast("Uploading logo...");
    try { var r = await assets.upload(file, { type: file.type }); var m = Object.assign({}, cfg.rankImgs || {}); m[code] = r.id; await saveCfg({ rankImgs: m }); toast(""); }
    catch (e) { toast("Logo upload failed" + (e && e.message ? ": " + e.message : ".")); }
  }
  function rankPanelNode() {
    return el("div", { class: "panel" }, el("h3", {}, "Rank logos"), el("p", { class: "muted" }, "Add a logo for each rank. Until then the 3 letter code shows."),
      el("ul", { class: "list" }, RANKS.map(function (r) {
        var u = safeImg((cfg.rankImgs || {})[r[0]]), f = el("input", { type: "file", accept: "image/*", hidden: true, "aria-label": "Logo for " + r[1] });
        f.addEventListener("change", function () { if (f.files && f.files[0]) uploadRank(r[0], f.files[0]); });
        return el("li", {}, el("span", { class: "rk" }, u ? el("img", { src: u, alt: r[0] }) : el("b", {}, r[0])), (function () { var ni = el("input", { type: "text", value: rlabel(r[0]), maxlength: "12", "aria-label": "Display name for " + r[1] }); ni.addEventListener("change", function () { var m = Object.assign({}, cfg.rankNames || {}); m[r[0]] = ni.value.trim() || r[0]; saveCfg({ rankNames: m }); }); return el("div", { class: "field", style: "flex:1" }, ni); })(), f,
          assets ? el("button", { class: "btn small", type: "button", onclick: function () { f.click(); } }, u ? "Change" : "Add logo") : null,
          u ? el("button", { class: "btn small", type: "button", onclick: function () { var m = Object.assign({}, cfg.rankImgs || {}); delete m[r[0]]; saveCfg({ rankImgs: m }); } }, "Clear") : null);
      })));
  }
  var newRec = "", showRec = false;
  function ownerName() { var l = mods.list || []; return l.length ? l[0].u : ""; }
  async function makeRec() { var code = (newCode() + newCode()).toUpperCase(), salt = newCode() + newCode(); return { code: code, rec: { s: salt, h: await hashCode(salt + code) } }; }
  async function addMod(u, pw) {
    u = (u || "").trim().slice(0, 30);
    if (!u || (pw || "").length < 6) { toast("Enter a username and a password of 6 or more characters."); return false; }
    var l = mods.list || [];
    if (l.some(function (x) { return x.u.toLowerCase() === u.toLowerCase(); })) { toast("That username is taken."); return false; }
    var salt = newCode() + newCode(), h = await hashCode(salt + pw);
    var doc = Object.assign({}, mods, { list: l.concat([{ u: u, s: salt, h: h }]) });
    if (!l.length) { var r = await makeRec(); doc.rec = r.rec; newRec = r.code; }
    try { await db.doc("secrets/mods").set(doc); return true; }
    catch (e) { newRec = ""; toast("Could not save the account."); return false; }
  }
  async function verify(u, pw) {
    var m = (mods.list || []).filter(function (x) { return x.u.toLowerCase() === String(u || "").trim().toLowerCase(); })[0];
    if (!m) return null;
    return (await hashCode(m.s + pw)) === m.h ? m : null;
  }
  function renderLogin() {
    var none = !(mods.list && mods.list.length), k = "L" + (none ? 0 : mods.list.length) + isEditor + (db ? 1 : 0) + showRec + (mods.rec ? 1 : 0);
    if (k === loginKey) return; loginKey = k;
    adNotAdmin.className = "panel logincard";
    var can = !none || isEditor;
    var u = el("input", { type: "text", placeholder: "Username", maxlength: "30", autocomplete: "username", "aria-label": "Username" });
    var pw = el("input", { type: "password", placeholder: "Password", autocomplete: "current-password", "aria-label": "Password" });
    async function go() {
      if (!db) { toast("Not connected to the draft server."); return; }
      if (none) { if (await addMod(u.value, pw.value)) { modUser = u.value.trim(); isAdmin = true; saveCfg({ hostName: modUser }); toast(""); renderAll(); } return; }
      var m = await verify(u.value, pw.value);
      if (!m) { toast("Wrong username or password."); return; }
      modUser = m.u; isAdmin = true; saveCfg({ hostName: m.u }); toast(""); renderAll();
    }
    pw.addEventListener("keydown", function (e) { if (e.key === "Enter") go(); });
    var rc = el("input", { type: "text", placeholder: "Recovery code", autocomplete: "off", "aria-label": "Recovery code" });
    var np = el("input", { type: "password", placeholder: "New password (6+ characters)", autocomplete: "new-password", "aria-label": "New password" });
    async function recover() {
      var r = mods.rec;
      if (!r || (await hashCode(r.s + rc.value.trim().toUpperCase())) !== r.h) { toast("That recovery code is not valid."); return; }
      if (np.value.length < 6) { toast("Choose a password of 6 or more characters."); return; }
      var l = (mods.list || []).slice(), salt = newCode() + newCode(), h = await hashCode(salt + np.value);
      l[0] = { u: l[0].u, s: salt, h: h };
      try { await db.doc("secrets/mods").set(Object.assign({}, mods, { list: l })); showRec = false; renderAll(); toast("Password reset. Log in as " + l[0].u + "."); }
      catch (e) { toast("Could not reset the password."); }
    }
    fill(adNotAdmin,
      el("h3", {}, none ? "Create owner account" : showRec ? "Reset owner password" : "Moderator login"),
      el("p", { class: "muted" }, none ? (isEditor ? "Choose a username and password. This first account is the owner and can add other moderators." : "No moderator account exists yet. The page owner has to create the first one.") : showRec ? "Enter the recovery code you saved and a new password." : "Log in to open the dashboard."),
      showRec ? el("div", { class: "field" }, rc) : (can ? el("div", { class: "field" }, u) : null),
      showRec ? el("div", { class: "field" }, np) : (can ? el("div", { class: "field" }, pw) : null),
      can ? el("button", { class: "btn primary", type: "button", onclick: showRec ? recover : go }, showRec ? "Reset password" : none ? "Create account" : "Log in") : null,
      (!none && mods.rec) ? el("button", { class: "btn small", type: "button", onclick: function () { showRec = !showRec; renderAll(); } }, showRec ? "Back to login" : "Forgot password?") : null);
  }
  function copyBox(label, hash, note) {
    var url = location.href.split("#")[0] + "#" + hash, inp = el("input", { type: "text", readonly: true, value: url, "aria-label": label + " link" });
    function fail() { inp.select(); toast("Press Ctrl+C to copy."); }
    return el("div", { class: "field" }, el("span", { class: "label" }, label),
      el("div", { class: "row" }, el("div", { class: "field", style: "flex:1 1 200px" }, inp),
        el("button", { class: "btn small", type: "button", onclick: function () { inp.select(); try { navigator.clipboard.writeText(url).then(function () { toast(label + " link copied."); }, fail); } catch (e) { fail(); } } }, "Copy link")),
      el("span", { class: "muted" }, note));
  }
  function renderTools() {
    var k = JSON.stringify(mods) + "|" + modUser + "|" + location.href + "|" + newRec; if (k === toolsKey) return; toolsKey = k;
    var owner = !!modUser && modUser === ownerName(), list = mods.list || [];
    var links = el("div", { class: "panel" }, el("h3", {}, "Share links"),
      copyBox("Captain", "captain", "Opens only the Captain side. They still enter their captain code."),
      copyBox("Drafting (watch only)", "drafting", "Opens only the Drafting board."),
      copyBox("Bracket (watch only)", "bracket", "Opens only the Bracket."),
      copyBox("Moderator", "moderator", "Opens the moderator login."),
      el("p", { class: "muted" }, "Links choose which tabs show. They are shortcuts, not a security lock."));
    var out = el("button", { class: "btn small", type: "button", onclick: function () { isAdmin = false; modUser = ""; loginKey = ""; newRec = ""; renderAll(); } }, "Log out");
    var panel;
    if (!owner) {
      panel = el("div", { class: "panel" }, el("div", { class: "panel-head" }, el("h3", {}, "Account"), el("span", { class: "row" }, el("span", { class: "muted" }, "You: " + modUser), out)), el("p", { class: "muted" }, "Only the owner account can add or remove moderators."));
    } else {
      var nu = el("input", { type: "text", placeholder: "New username", maxlength: "30", autocomplete: "off", "aria-label": "New moderator username" });
      var np = el("input", { type: "password", placeholder: "Password (6+ characters)", autocomplete: "new-password", "aria-label": "New moderator password" });
      panel = el("div", { class: "panel" }, el("div", { class: "panel-head" }, el("h3", {}, "Moderators"), el("span", { class: "row" }, el("span", { class: "muted" }, "Owner: " + modUser), out)),
        el("ul", { class: "list" }, list.map(function (m, i) {
          return el("li", {}, el("span", { class: "nm" }, m.u), i === 0 ? el("span", { class: "muted" }, "owner") :
            el("button", { class: "btn small", type: "button", onclick: function () { db.doc("secrets/mods").set(Object.assign({}, mods, { list: list.filter(function (x) { return x.u !== m.u; }) })).catch(function () { toast("Could not remove."); }); } }, "Remove"));
        })),
        el("div", { class: "field" }, nu), el("div", { class: "field" }, np),
        el("div", { class: "row" }, el("button", { class: "btn primary", type: "button", onclick: async function () { if (await addMod(nu.value, np.value)) { nu.value = ""; np.value = ""; toast("Moderator added."); } } }, "Add moderator")),
        el("h3", { style: "margin-top:16px" }, "Recovery code"),
        newRec ? el("p", { class: "note" }, "Save this now, it is shown only once: ", el("b", {}, newRec)) : el("p", { class: "muted" }, mods.rec ? "A recovery code is set. Generate a new one if you lost it." : "No recovery code yet. Make one in case you forget your password."),
        el("div", { class: "row" }, el("button", { class: "btn small", type: "button", onclick: async function () { var r = await makeRec(); try { await db.doc("secrets/mods").set(Object.assign({}, mods, { rec: r.rec })); newRec = r.code; renderAll(); } catch (e) { toast("Could not save the recovery code."); } } }, mods.rec ? "Generate new code" : "Generate recovery code")));
    }
    fill(adTools, links, panel);
  }

  /* ---------- bracket (single elimination) ---------- */
  var Bv = $("#v-bracket"), bWrap = el("div", { style: "display:grid;gap:20px" });
  Bv.append(bWrap);
  function nextPow2(n) { var s = 2; while (s < n) s *= 2; return s; }
  function seedOrder(size) { var o = [1, 2]; while (o.length < size) { var m = o.length * 2 + 1, n = []; o.forEach(function (x) { n.push(x, m - x); }); o = n; } return o; }
  function bracketRounds(b) {
    var rounds = [], cur = b.slots.slice(), r = 0, w = b.winners || {};
    while (cur.length > 1) {
      var ms = [], next = [];
      for (var i = 0; i < cur.length; i += 2) {
        var a = cur[i] || null, c = cur[i + 1] || null, id = "r" + r + "m" + (i / 2), win = null, bye = false;
        if (r === 0 && (!a || !c)) { bye = true; win = a || c; }
        else if (a && c && (w[id] === a || w[id] === c)) win = w[id];
        ms.push({ id: id, a: a, b: c, w: win, bye: bye });
        next.push(win);
      }
      rounds.push(ms); cur = next; r++;
    }
    return rounds;
  }
  function roundTitle(i, total) { var left = total - i; return left === 1 ? "Final" : left === 2 ? "Semifinals" : left === 3 ? "Quarterfinals" : "Round " + (i + 1); }
  function genBracket(random) {
    var ids = cfg.captains.map(function (c) { return c.id; });
    if (ids.length < 2) { toast("Add at least 2 captains to make a bracket."); return; }
    if (random) for (var i = ids.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = ids[i]; ids[i] = ids[j]; ids[j] = t; }
    var size = nextPow2(ids.length);
    var slots = seedOrder(size).map(function (s) { return s <= ids.length ? ids[s - 1] : null; });
    chain = chain.then(function () { return db.doc("bracket/main").set({ slots: slots, winners: {}, at: Date.now(), mode: size >= 4 ? (cfg.bformat || "single") : "single" }); }).catch(function () { toast("Could not save the bracket."); });
  }
  function clearBracket() {
    chain = chain.then(function () { return db.doc("bracket/main").delete(); }).catch(function () { toast("Could not delete the bracket."); });
  }
  function setWinner(mid, tid) {
    if (!db || !br) return;
    var w = Object.assign({}, br.winners || {});
    if (w[mid] === tid) delete w[mid]; else w[mid] = tid;
    var next = Object.assign({}, br, { winners: w });
    chain = chain.then(function () { return db.doc("bracket/main").set(next); }).catch(function () { toast("Could not save that result."); });
  }
  function slotNode(m, tid) {
    var t = tid ? byId(cfg.captains, tid) : null;
    var cls = "slot" + (!t ? " tbd" : "") + (t && m.w === tid ? " win" : "") + (t && m.w && m.w !== tid ? " lose" : "");
    if (!t) return el("div", { class: cls }, el("span", { class: "nm" }, m.bye ? "Bye" : "To be decided"));
    var roster = [t.name].concat(teamOf(t.id).map(function (p) { return playerName(p.playerId); })).join(", ");
    var kids = [el("span", { class: "dot", style: "background:" + colorOf(t) }), avatar(t), el("span", { class: "nm" }, "Team " + t.name)];
    if (isAdmin && m.a && m.b) return el("button", { class: cls, type: "button", title: roster, onclick: function () { setWinner(m.id, tid); } }, kids);
    return el("div", { class: cls, title: roster }, kids);
  }
  function drawBracketLines() { document.querySelectorAll(".bracket").forEach(drawLinesFor); }
  function drawLinesFor(wrap) {
    var old = wrap.querySelector("svg.bl"); if (old) old.remove();
    var cols = wrap.querySelectorAll(".round"); if (cols.length < 2 || !wrap.offsetWidth) return;
    var wr = wrap.getBoundingClientRect(), sc = wr.width / wrap.offsetWidth || 1, d = "";
    function pt(n, right) { var q = n.getBoundingClientRect(); return { x: ((right ? q.right : q.left) - wr.left) / sc + wrap.scrollLeft, y: ((q.top + q.bottom) / 2 - wr.top) / sc + wrap.scrollTop }; }
    for (var ri = 0; ri < cols.length - 1; ri++) {
      var ms = cols[ri].querySelectorAll(".match"), nx = cols[ri + 1].querySelectorAll(".match");
      ms.forEach(function (m, mi) { var t = nx[nx.length === ms.length ? mi : Math.floor(mi / 2)]; if (!t) return; var a = pt(m, true), b = pt(t, false), xm = (a.x + b.x) / 2; d += "M" + a.x + " " + a.y + "H" + xm + "V" + b.y + "H" + b.x; });
    }
    var ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
    svg.setAttribute("class", "bl"); svg.setAttribute("width", wrap.scrollWidth); svg.setAttribute("height", wrap.scrollHeight);
    svg.style.cssText = "position:absolute;left:0;top:0;pointer-events:none";
    p.setAttribute("d", d); p.setAttribute("fill", "none"); p.setAttribute("stroke-width", "2"); p.style.stroke = "var(--muted)"; p.style.opacity = ".6";
    svg.appendChild(p); wrap.appendChild(svg);
  }
  function wbOut(m) {
    var loser = null, ls = "tbd";
    if (m.bye) ls = "none";
    else if (m.a && m.b && m.w) { loser = m.w === m.a ? m.b : m.a; ls = "team"; }
    return { w: { t: m.w || null, s: m.w ? "team" : "tbd" }, l: { t: loser, s: ls } };
  }
  function resolveM(id, A, B, wins) {
    var m = { id: id, a: A.t || null, b: B.t || null, w: null, bye: false }, out = { w: { t: null, s: "tbd" }, l: { t: null, s: "tbd" } };
    if (A.s === "team" && B.s === "team") {
      var x = wins[id];
      if (x === A.t) { out.w = { t: A.t, s: "team" }; out.l = { t: B.t, s: "team" }; m.w = A.t; }
      else if (x === B.t) { out.w = { t: B.t, s: "team" }; out.l = { t: A.t, s: "team" }; m.w = B.t; }
    } else if (A.s === "none" || B.s === "none") {
      var o = A.s === "none" ? B : A; m.bye = true;
      out.w = { t: o.t || null, s: o.s }; out.l = { t: null, s: "none" };
      if (o.s === "team") m.w = o.t;
    }
    return { m: m, out: out };
  }
  function buildDouble(b) {
    var wins = b.winners || {}, wb = bracketRounds(b), k = wb.length, lb = [], prev = null;
    var wout = wb.map(function (r) { return r.map(wbOut); });
    for (var r = 1; r <= 2 * (k - 1); r++) {
      var j = Math.ceil(r / 2), cnt = b.slots.length / Math.pow(2, j + 1), ms = [], outs = [];
      for (var i = 0; i < cnt; i++) {
        var A, B;
        if (r === 1) { A = wout[0][2 * i].l; B = wout[0][2 * i + 1].l; }
        else if (r % 2 === 0) { A = prev[i].w; B = wout[j][cnt - 1 - i].l; }
        else { A = prev[2 * i].w; B = prev[2 * i + 1].w; }
        var res = resolveM("l" + r + "m" + i, A, B, wins); ms.push(res.m); outs.push(res.out);
      }
      lb.push(ms); prev = outs;
    }
    var wf = wout[k - 1][0].w, lf = prev ? prev[0].w : { t: null, s: "none" };
    var g = resolveM("gf", wf, lf, wins), gm = [g.m], champ = null;
    if (g.m.w) {
      if (b.mode !== "double-reset" || g.m.w === wf.t) champ = g.m.w;
      else { var g2 = resolveM("gf2", wf, lf, wins); gm.push(g2.m); champ = g2.m.w; }
    }
    return { wb: wb, lb: lb, gf: gm, champ: champ };
  }
  function renderDouble() {
    var D = buildDouble(br), champ = D.champ ? byId(cfg.captains, D.champ) : null;
    function mcol(ms) { return el("div", { class: "rmatches" }, ms.map(function (m) { return el("div", { class: "match" }, slotNode(m, m.a), slotNode(m, m.b)); })); }
    var wcols = D.wb.map(function (ms, ri) { return el("div", { class: "round" }, el("h3", {}, ri === D.wb.length - 1 ? "Winners final" : roundTitle(ri, D.wb.length)), mcol(ms)); });
    wcols.push(el("div", { class: "round" }, el("h3", {}, "Grand final"), mcol(D.gf)));
    var lcols = D.lb.map(function (ms, ri) { return el("div", { class: "round" }, el("h3", {}, ri === D.lb.length - 1 ? "Losers final" : "Losers R" + (ri + 1)), mcol(ms)); });
    fill(bWrap,
      champ ? el("div", { class: "banner" }, el("span", { class: "kicker" }, "Champions"), el("span", { class: "bigrow" }, avatar(champ, "lg"), el("span", { class: "big" }, "Team " + champ.name))) : null,
      el("h3", { class: "bk" }, "Winners bracket"), el("div", { class: "bracket" }, wcols),
      el("h3", { class: "bk" }, "Losers bracket"), el("div", { class: "bracket" }, lcols),
      isAdmin ? el("p", { class: "note" }, "Click a team to advance it. A team that loses in the winners bracket drops into the losers bracket.") : null);
    requestAnimationFrame(drawBracketLines);
  }
  function renderBracket() {
    if (!br || !br.slots) {
      bWrap.replaceChildren(el("div", { class: "banner quiet" }, el("span", { class: "kicker" }, "Bracket"), el("span", { class: "big" }, "Not set up yet"),
        el("span", { class: "sub muted" }, isAdmin ? "Generate it from the Moderator tab once the teams are drafted." : "The moderator creates the bracket after the draft.")));
      return;
    }
    if (br.mode === "double" || br.mode === "double-reset") { renderDouble(); return; }
    var rounds = bracketRounds(br), champId = rounds[rounds.length - 1][0].w, champ = champId ? byId(cfg.captains, champId) : null;
    var cols = rounds.map(function (ms, ri) {
      return el("div", { class: "round" }, el("h3", {}, roundTitle(ri, rounds.length)),
        el("div", { class: "rmatches" }, ms.map(function (m) { return el("div", { class: "match" }, slotNode(m, m.a), slotNode(m, m.b)); })));
    });
    fill(bWrap,
      champ ? el("div", { class: "banner" }, el("span", { class: "kicker" }, "Champions"), el("span", { class: "bigrow" }, avatar(champ, "lg"), el("span", { class: "big" }, "Team " + champ.name))) : null,
      el("div", { class: "bracket" }, cols),
      isAdmin ? el("p", { class: "note" }, "Click a team to advance it to the next round. Click it again to undo.") : null);
    requestAnimationFrame(drawBracketLines);
  }
  function renderAdminBracket() {
    function armed(k, fn) {
      return function () {
        if (!br || brArm === k) { brArm = ""; clearTimeout(brTimer); fn(); renderAll(); }
        else { brArm = k; clearTimeout(brTimer); brTimer = setTimeout(function () { brArm = ""; renderAll(); }, 4000); renderAll(); }
      };
    }
    var n = cfg.captains.length;
    adBracket.replaceChildren(
      el("div", { class: "panel-head" }, el("h2", {}, "Bracket"), el("span", { class: "muted" }, br && br.slots ? (br.mode === "double" ? "Double elimination, " : br.mode === "double-reset" ? "Double elimination + reset, " : "Single elimination, ") + br.slots.filter(Boolean).length + " teams" : n + " teams ready")),
      el("div", { class: "row" },
        el("button", { class: "btn primary", type: "button", disabled: n < 2, onclick: armed("d", function () { genBracket(false); }) }, brArm === "d" ? "Click again to replace" : "Generate in draft order"),
        el("button", { class: "btn", type: "button", disabled: n < 2, onclick: armed("r", function () { genBracket(true); }) }, brArm === "r" ? "Click again to replace" : "Generate random seeding"),
        br ? el("button", { class: "btn danger", type: "button", onclick: armed("c", clearBracket) }, brArm === "c" ? "Click again to delete" : "Delete bracket") : null),
      el("p", { class: "muted" }, "Each captain's team is one entry. Seed 1 is the first captain in the order below. Open the Bracket tab and click a team to advance it."));
  }

  /* ---------- derived state ---------- */
  function derive() {
    var C = cfg.captains.length, per = Math.max(0, cfg.teamSize - 1);
    var total = C ? Math.min(C * per, cfg.pool.length) : 0;
    var n = picks.length, clockCap = null, round = 0;
    if (cfg.status === "live" && C && n < total) {
      round = Math.floor(n / C);
      var i = n % C;
      var idx = cfg.snake && round % 2 ? C - 1 - i : i;
      clockCap = cfg.captains[idx];
    }
    var complete = cfg.status === "done" || (cfg.status === "live" && C > 0 && n >= total);
    return { total: total, n: n, clock: clockCap, round: round + 1, complete: complete, C: C };
  }
  function captainAt(n) { var C = cfg.captains.length, r = Math.floor(n / C), i = n % C; return cfg.captains[cfg.snake && r % 2 ? C - 1 - i : i]; }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function pickedIds() { var s = {}; picks.forEach(function (p) { s[p.playerId] = 1; }); return s; }
  function available() { var s = pickedIds(); return cfg.pool.filter(function (p) { return !s[p.id]; }).sort(function (a, b) { return a.name.localeCompare(b.name); }); }
  function teamOf(capId) { return picks.filter(function (p) { return p.captainId === capId; }); }
  function playerName(id) { var p = byId(cfg.pool, id); return p ? p.name : "(removed)"; }
  function colorOf(cap) { return COLORS[(cap.ci || 0) % COLORS.length]; }

  /* ---------- writes ---------- */
  var chain = Promise.resolve();
  function saveCfg(patch) {
    var next = Object.assign({}, cfg, patch);
    chain = chain.then(function () { return db.doc("config/main").set(next); }).catch(function (e) { toast("Could not save: " + (e && e.message || "try again")); });
    return chain;
  }
  function padId(n) { return "p" + String(n).padStart(3, "0"); }
  async function doPick(playerId, capId, quiet) {
    if (busy || !db) return;
    var d = derive();
    if (!d.clock || d.clock.id !== capId) { if (!quiet) toast("It is not that captain's turn."); return; }
    if (pickedIds()[playerId]) { if (!quiet) toast("That player was just taken."); return; }
    busy = true; toast("");
    try {
      var ref = db.doc("picks/" + padId(picks.length + 1));
      var ex = await ref.get();
      if (ex.exists) throw new Error("Another pick landed first. Look at the board and try again.");
      await ref.set({ n: picks.length + 1, captainId: capId, playerId: playerId, at: Date.now() });
      sel = null;
    } catch (e) { if (!quiet) toast(e && e.message || "Pick failed."); }
    busy = false; renderAll();
  }
  async function undoPick() {
    var last = picks[picks.length - 1];
    if (!last || !db) return;
    try { await db.doc("picks/" + last.id).delete(); } catch (e) { toast("Could not undo."); }
  }
  async function resetEverything() {
    if (!db) return;
    try {
      for (var i = picks.length - 1; i >= 0; i--) await db.doc("picks/" + picks[i].id).delete();
      if (br) await db.doc("bracket/main").delete();
      var ids = Object.keys(claims);
      for (var j = 0; j < ids.length; j++) await db.doc("claims/" + ids[j]).delete();
      sel = null;
      await saveCfg({ status: "setup" });
      toast("Everything is back to the start. Captains join again with their codes.");
    } catch (e) { toast("Reset did not finish. Try again."); }
  }
  async function resetAll() {
    if (!db) return;
    try {
      for (var i = picks.length - 1; i >= 0; i--) await db.doc("picks/" + picks[i].id).delete();
      await saveCfg({ status: "setup" });
    } catch (e) { toast("Reset did not finish. Try again."); }
  }

  /* ---------- picker (search + chips), one instance per view ---------- */
  function makePicker() {
    var search = el("input", { type: "search", id: "q" + uid(), placeholder: "Search players", "aria-label": "Search players" });
    var list = el("div", { class: "tiles" });
    var ord = orderSelect();
    var root = el("div", { class: "panel" }, el("div", { class: "panel-head" }, el("h3", {}, "Player pool"), el("span", { class: "muted", id: "pc" + uid() })), el("div", { class: "row pickbar" }, search, el("label", { class: "muted" }, "Order ", ord)), list);
    var count = root.querySelector(".muted"), last = null;
    function paint() {
      var q = search.value.trim().toLowerCase();
      list.replaceChildren();
      ord.value = poolOrder; var pn = pickNo();
      var items = sortPool(last.all || last.pool).filter(function (p) { return !q || p.name.toLowerCase().indexOf(q) >= 0; });
      count.textContent = last.pool.length + " left";
      if (!items.length) { list.append(el("p", { class: "muted" }, last.pool.length ? "No players match." : "No players left.")); return; }
      items.forEach(function (p) {
        list.append(tileNode(p, { pick: pn[p.id], sel: last.selected === p.id, disabled: !last.canPick || !!pn[p.id], onclick: function () { last.onPick(p.id); } }));
      });
    }
    search.addEventListener("input", function () { if (last) paint(); });
    return { root: root, update: function (o) { last = o; paint(); } };
  }
  function makeConfirm() {
    var msg = el("span", { class: "msg" });
    var yes = el("button", { class: "btn primary", type: "button" }, "Lock in pick");
    var no = el("button", { class: "btn", type: "button", onclick: function () { sel = null; renderAll(); } }, "Cancel");
    var root = el("div", { class: "confirm", hidden: true }, msg, yes, no);
    return { root: root, yes: yes, msg: msg };
  }

  /* ---------- shared bits ---------- */
  function bannerNode(d, forMe) {
    if (!cfg.captains.length || cfg.status === "setup") {
      return el("div", { class: "banner quiet" }, el("span", { class: "kicker" }, "Draft not started"),
        el("span", { class: "big" }, cfg.captains.length ? "Captains are getting ready" : "Waiting for the moderator"),
        el("span", { class: "sub muted" }, cfg.captains.length ? cfg.captains.length + " captains, " + cfg.pool.length + " players in the pool, " + cfg.teamSize + " per team." : "The moderator adds captains and players, then starts the draft."));
    }
    if (d.complete) {
      return el("div", { class: "banner quiet" }, el("span", { class: "kicker" }, "Draft complete"), el("span", { class: "big" }, "Teams are set"), el("span", { class: "sub muted" }, picks.length + " picks made."));
    }
    var sub = "Pick " + (d.n + 1) + " of " + d.total + " · Round " + d.round + (cfg.snake ? (d.round % 2 ? "" : " · reversed order") : "");
    var lp = picks[picks.length - 1], lc = lp ? byId(cfg.captains, lp.captainId) : null, dk = [1, 2, 3, 4].indexOf((d.clock.ci || 0) % 8) >= 0;
    return el("div", { class: "clockwrap" }, el("div", { class: "kick" }, forMe ? "You are on the clock" : "On the clock"),
      el("div", { class: "clockcard" }, el("div", { class: "cpick" }, el("small", {}, "Pick"), el("b", {}, String(d.n + 1)), el("small", {}, "Round " + d.round + " of " + Math.ceil(d.total / cfg.captains.length))),
        el("div", { class: "cport" }, el("span", { class: "cstrip", style: "background:" + colorOf(d.clock) + ";color:" + (dk ? "#121826" : "#fff") }, d.clock.name), avatar(d.clock, "xl")), el("div", { class: "ctxt", style: "background:" + colorOf(d.clock) + ";color:" + (dk ? "#121826" : "#fff") }, el("b", {}, "Team " + d.clock.name), el("small", {}, "Captain " + d.clock.name)), Number(cfg.timer) ? el("div", { class: "cclock" }, el("small", {}, "Time"), el("b", { class: "ctimer" })) : null),
      lp && lc ? el("p", { class: "lastpick" }, "Pick " + lp.n + ". Team " + lc.name + " takes " + playerName(lp.playerId) + ".") : null);
  }
  function teamCard(cap, d, meId) {
    var members = teamOf(cap.id), slots = [], mine = [];
    for (var q = 0; q < d.total; q++) if (captainAt(q).id === cap.id) mine.push(q + 1);
    function cell(p, lab) { return el("li", { class: "pc" }, el("div", { class: "pt" }, avatar(p, "md"), el("span", { class: "nm", style: "font-size:" + (p.name.length <= 8 ? "1" : p.name.length <= 11 ? ".85" : p.name.length <= 15 ? ".7" : ".56") + "rem" }, p.name)), el("span", { class: "lab" }, lab)); }
    slots.push(cell(cap, "Captain"));
    for (var i = 0; i < cfg.teamSize - 1; i++) {
      var m = members[i];
      var pp = m ? (byId(cfg.pool, m.playerId) || { name: "(removed)" }) : null;
      slots.push(m ? cell(pp, "Pick " + m.n)
                   : el("li", { class: "box" }, el("small", {}, "Pick"), el("b", {}, mine[i] ? String(mine[i]) : "-")));
    }
    var onClock = d.clock && d.clock.id === cap.id;
    return el("div", { class: "team" + (onClock ? " clock" : "") + (meId === cap.id ? " me" : ""), style: "--tc:" + colorOf(cap) + ";--tx:" + ([1, 2, 3, 4].indexOf((cap.ci || 0) % 8) >= 0 ? "#121826" : "#fff") },
      el("div", { class: "th", style: "color:" + ([1, 2, 3, 4].indexOf((cap.ci || 0) % 8) >= 0 ? "#121826" : "#fff") }, el("span", {}, "Team " + cap.name), onClock ? el("span", { class: "tag" }, "On clock") : null),
      el("div", { class: "tb" }, el("ul", { class: "slots", style: "--ts:" + cfg.teamSize }, slots)));
  }
  function teamsGrid(d, meId) { return el("div", { class: "teams" }, cfg.captains.map(function (c) { return teamCard(c, d, meId); })); }
  function feedPanel() {
    var recent = picks.slice(-8).reverse();
    return el("div", { class: "panel feedfloat" }, el("h3", {}, "Recent picks"),
      recent.length ? el("ul", { class: "feed" }, recent.map(function (p) {
        var cap = byId(cfg.captains, p.captainId);
        return el("li", {}, el("span", { class: "n" }, "#" + p.n), avatar(byId(cfg.pool, p.playerId) || { name: "?" }), el("span", { class: "t" }, el("strong", {}, cap ? cap.name : "?"), " took ", playerName(p.playerId)));
      })) : el("p", { class: "muted" }, "No picks yet."));
  }
  function resultsText() {
    return cfg.captains.map(function (c) {
      return "Team " + c.name + ": " + [c.name + " (captain)"].concat(teamOf(c.id).map(function (p) { return playerName(p.playerId); })).join(", ");
    }).join("\n");
  }

  /* ---------- audience view ---------- */
  var A = $("#v-audience");
  var aWrap = el("div", { style: "display:grid;gap:20px" });
  A.append(aWrap);
  function tileNode(p, o) {
    o = o || {}; var b = !!o.onclick;
    var t = el(b ? "button" : "div", { class: "tile" + (o.sel ? " sel" : "") + (o.pick ? " done" : ""), type: b ? "button" : null, disabled: b ? o.disabled : null }, el("span", { class: "pl" }, o.pick ? "Pick " + o.pick : " "), el("div", { class: "pt" }, avatar(p, "xl")), el("span", { class: "nm", style: "font-size:" + (p.name.length <= 6 ? ".82" : p.name.length <= 9 ? ".68" : p.name.length <= 12 ? ".58" : ".48") + "rem" }, p.name), ranks(p));
    if (b) t.addEventListener("click", o.onclick);
    return t;
  }
  var poolOrder = "peak";
  function pickNo() { var m = {}; picks.forEach(function (x) { m[x.playerId] = x.n; }); return m; }
  function rIdx(c) { for (var i = 0; i < RANKS.length; i++) if (RANKS[i][0] === (c || "UNR")) return i; return 0; }
  function sortPool(list) { return list.slice().sort(function (a, b) { var k = poolOrder === "cur" ? rIdx(b.cr) - rIdx(a.cr) : poolOrder === "peak" ? rIdx(b.pk) - rIdx(a.pk) : 0; return k || a.name.localeCompare(b.name); }); }
  function orderSelect() {
    var s = el("select", { class: "rsel", "aria-label": "Order players" }, [["peak", "Peak, highest first"], ["cur", "Current, highest first"], ["name", "Name A to Z"]].map(function (o) { return el("option", { value: o[0], selected: poolOrder === o[0] }, o[1]); }));
    s.addEventListener("change", function () { poolOrder = s.value; renderAll(); });
    return s;
  }
  function poolHead(n) { return el("div", { class: "poolhead" }, el("b", {}, "Pool"), el("span", { class: "muted" }, n + " players left"), el("span", { class: "sp" }), el("label", { class: "muted" }, "Order ", orderSelect())); }
  function renderAudience() {
    var d = derive(), left = available(), C = cfg.captains.length, rows = Math.max(1, Math.ceil(Math.max(cfg.numTeams || 0, C) / 2));
    var pn = pickNo();
    var pool = el("div", { class: "pool", style: "--rows:" + rows }, bannerNode(d, false), el("div", { class: "panel" },
      poolHead(left.length),
      cfg.pool.length ? el("div", { class: "tiles" }, sortPool(cfg.pool).map(function (p) { return tileNode(p, { pick: pn[p.id] }); })) : el("p", { class: "muted" }, "No players added yet.")));
    var cards = cfg.captains.map(function (c, i) {
      var card = teamCard(c, d, "");
      card.classList.add(i % 2 ? "r" : "l");
      card.style.setProperty("--r", String(Math.floor(i / 2) + 1));
      return card;
    });
    aWrap.replaceChildren(el("div", { class: "arena", style: "--rows:" + rows }, pool, cards));
  }

  /* ---------- captain view ---------- */
  var Cv = $("#v-captain");
  var cTop = el("div", { style: "display:grid;gap:20px" });
  var cWho = el("div");
  var cBanner = el("div");
  var cTeams = el("div");
  var cConfirm = makeConfirm();
  var cPicker = makePicker();
  var cJoin = el("div", { class: "panel" });
  var joinIn = el("input", { type: "text", id: "join-code", placeholder: "Captain code", maxlength: "12", autocomplete: "off", "aria-label": "Captain code" });
  joinIn.addEventListener("keydown", function (e) { if (e.key === "Enter") joinCaptain(joinIn.value); });
  cJoin.append(el("h3", {}, "Join as captain"),
    el("p", { class: "muted" }, "Enter the code the moderator gave you. Each code belongs to one captain."),
    el("div", { class: "row" }, el("div", { class: "field", style: "flex:1 1 160px" }, joinIn),
      el("button", { class: "btn primary", type: "button", onclick: function () { joinCaptain(joinIn.value); } }, "Join")));
  Cv.append(cTop);
  var cCenter = el("div", { class: "pool" }); cCenter.append(cBanner, cConfirm.root, cPicker.root);
  var cArena = el("div", { class: "arena" }); cArena.append(cCenter);
  cTop.append(cWho, cJoin, cTeams, cArena);
  function renderCaptain() {
    var d = derive(), me = myCaptain();
    var myTurn = !!(me && d.clock && d.clock.id === me.id);
    cJoin.hidden = !!me || !cfg.captains.length;
    var hc = $("#hdrCap"); hc.hidden = !me || mode() !== "captain"; hc.replaceChildren();
    if (me) hc.append(avatar(me, "md"), el("div", {}, el("span", { class: "label" }, "Captain of"), el("b", {}, "Team " + me.name)));
    cWho.replaceChildren(me
      ? document.createDocumentFragment()
      : el("p", { class: "note" }, cfg.captains.length ? "You are watching the draft. Only assigned captains can pick." : "The moderator has not added captains yet."));
    cBanner.replaceChildren(bannerNode(d, myTurn));
    var canPick = myTurn && canWrite && !busy;
    if (sel && (!canPick || pickedIds()[sel])) sel = null;
    cConfirm.root.hidden = !sel || !me;
    if (sel && me) {
      cConfirm.msg.textContent = "Draft " + playerName(sel) + " to Team " + me.name + "?";
      cConfirm.yes.onclick = function () { doPick(sel, me.id); };
    }
    cPicker.root.hidden = !me || cfg.status === "setup";
    if (me) cPicker.update({ pool: available(), all: cfg.pool, canPick: canPick, selected: sel, onPick: function (id) { sel = id; renderAll(); } });
    var notes = [];
    if (me && !canWrite) notes.push(el("p", { class: "note" }, "Your account can view this draft but cannot make picks. Ask the moderator for contributor access."));
    fill(cTeams, notes);
    cArena.querySelectorAll(".team").forEach(function (n) { n.remove(); });
    cArena.style.setProperty("--rows", String(Math.max(1, Math.ceil(Math.max(cfg.numTeams || 0, cfg.captains.length) / 2))));
    cfg.captains.forEach(function (c, i) { var card = teamCard(c, d, me ? me.id : ""); card.classList.add(i % 2 ? "r" : "l"); card.style.setProperty("--r", String(Math.floor(i / 2) + 1)); cArena.append(card); });
  }

  /* ---------- admin view ---------- */
  var Ad = $("#v-admin");
  var adWrap = el("div", { class: "admin-dash" });
  var adNotAdmin = el("div", { class: "panel" }); var adTools = el("div", { class: "admin-grid" });
  var adRun = el("div", { class: "panel" });
  var adConfirm = makeConfirm();
  var adPicker = makePicker();
  var adForms = el("div", { class: "admin-grid" });
  var adBracket = el("div", { class: "panel" });
  var addCapOpen = false, addPlOpen = false, focusId = "";
  var adOut = el("textarea", { class: "out", readonly: true, hidden: true, id: "results-out", "aria-label": "Results" });
  Ad.append(adNotAdmin, adWrap);
  [adRun, adConfirm.root, adPicker.root, adOut].forEach(function (x) { x.dataset.g = "run"; }); adBracket.dataset.g = "seed"; adTools.dataset.g = "share"; adConfirm.root.classList.add("confirmbar"); adRun.classList.add("runp"); adPicker.root.classList.add("pickp");
  var adGroup = "run";
  var adSub = el("nav", { class: "tabs sub" }, [["run", "Run draft"], ["bracket", "Bracket"], ["setup", "Settings"], ["ranks", "Rank logos"], ["captains", "Captains"], ["players", "Players"], ["share", "Links & access"]].map(function (g) { var b = el("button", { type: "button", "data-g": g[0] }, g[1]); b.addEventListener("click", function () { adGroup = g[0]; showGroup(); }); return b; }));
  function showGroup() {
    adSub.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-current", b.dataset.g === adGroup ? "page" : "false"); });
    adWrap.querySelectorAll("[data-g]").forEach(function (x) { if (x.tagName !== "BUTTON") x.classList.toggle("gh", adGroup !== "all" && x.dataset.g !== adGroup); });
  }
  function grp(g, x) { if (x) x.dataset.g = g; return x; }
  adWrap.append(adRun, adConfirm.root, adPicker.root, adBracket, adOut, adForms, adTools);
  var adFormsKey = "";

  function renderAdmin() {
    adNotAdmin.hidden = isAdmin;
    adWrap.hidden = !isAdmin;
    if (!isAdmin) { renderLogin(); return; }
    var d = derive(), live = cfg.status === "live" && !d.complete, setup = cfg.status === "setup";

    /* run controls */
    var ready = cfg.captains.length >= 2 && cfg.pool.length >= 1;
    var need = cfg.captains.length * (cfg.teamSize - 1);
    var runInfo = setup
      ? (ready ? cfg.captains.length + " captains, " + cfg.pool.length + " players." + (cfg.pool.length < need ? " The pool is smaller than " + need + " picks, so the draft ends early." : "") : "Add at least 2 captains and 1 player to start.")
      : "Pick " + Math.min(d.n + 1, d.total) + " of " + d.total + (d.clock ? " · on the clock: " + d.clock.name : "");
    adRun.replaceChildren(
      el("div", { class: "panel-head" }, el("h2", {}, "Run the draft"), el("span", { class: "muted" }, runInfo)),
      el("div", { class: "row" },
        setup ? el("button", { class: "btn primary", type: "button", disabled: !ready, onclick: function () { saveCfg({ status: "live", liveAt: Date.now() }); } }, "Start draft") : null,
        el("button", { class: "btn", type: "button", disabled: !picks.length, onclick: undoPick }, "Undo last pick"),
        live ? el("button", { class: "btn", type: "button", onclick: function () { saveCfg({ status: "done" }); } }, "Finish early") : null,
        live && Number(cfg.timer) ? el("button", { class: "btn", type: "button", onclick: function () { saveCfg({ textra: { n: picks.length, add: ((cfg.textra && cfg.textra.n === picks.length) ? cfg.textra.add : 0) + 30 } }); } }, "+30s") : null,
        live && Number(cfg.timer) ? el("button", { class: "btn", type: "button", onclick: function () { saveCfg({ treset: { n: picks.length, at: Date.now() }, textra: null }); } }, "Restart timer") : null,
        !setup ? el("button", { class: "btn danger", type: "button", onclick: function () {
          if (!resetArm) { resetArm = true; clearTimeout(resetTimer); resetTimer = setTimeout(function () { resetArm = false; renderAll(); }, 4000); renderAll(); }
          else { resetArm = false; clearTimeout(resetTimer); resetAll(); }
        } }, resetArm ? "Click again to erase all picks" : "Reset draft") : null,
        (picks.length || br || Object.keys(claims).length || !setup) ? el("button", { class: "btn danger", type: "button", onclick: function () {
          if (!fullArm) { fullArm = true; clearTimeout(fullTimer); fullTimer = setTimeout(function () { fullArm = false; renderAll(); }, 5000); renderAll(); }
          else { fullArm = false; clearTimeout(fullTimer); resetEverything(); }
        } }, fullArm ? "Click again: erase picks, bracket and captain logins" : "Reset everything") : null,
        cfg.captains.length ? el("button", { class: "btn", type: "button", onclick: function () {
          var t = resultsText(); adOut.value = t; adOut.hidden = false; adOut.select();
          try { navigator.clipboard.writeText(t).then(function () { toast("Results copied."); }, function () { toast("Select the text below to copy."); }); } catch (e) { toast("Select the text below to copy."); }
        } }, "Copy results") : null),
      live ? el("p", { class: "muted" }, "You can pick for the captain on the clock from the pool below if they are away.") : null,
      el("p", { class: "muted" }, "Reset everything clears all picks and the bracket, signs every captain out, and returns to setup. Captains, players and photos stay, and each captain joins again with their same code."));

    /* proxy picking */
    adPicker.root.hidden = !live;
    var clockCap = d.clock;
    if (sel && (!live || pickedIds()[sel])) sel = null;
    adConfirm.root.hidden = !(sel && clockCap);
    if (sel && clockCap) {
      adConfirm.msg.textContent = "Pick " + playerName(sel) + " for Team " + clockCap.name + "?";
      adConfirm.yes.onclick = function () { doPick(sel, clockCap.id); };
    }
    adPicker.update({ pool: available(), all: cfg.pool, canPick: live && !busy, selected: sel, onPick: function (id) { sel = id; renderAll(); } });

    renderAdminBracket(); renderTools(); showGroup();

    /* setup forms: rebuilt only when the stored config changes */
    var key = JSON.stringify(cfg) + "|" + picks.length + "|" + JSON.stringify(claims) + "|" + JSON.stringify(codes) + "|" + addCapOpen + addPlOpen;
    if (key === adFormsKey) return;
    adFormsKey = key;
    var locked = !setup;
    var titleIn = el("input", { type: "text", id: "f-title", value: cfg.title, maxlength: "60" });
    var sizeIn = el("select", { id: "f-size", disabled: locked }, [4, 6, 8].map(function (n) { return el("option", { value: n, selected: (cfg.numTeams || cfg.captains.length || 8) === n }, n + " teams"); }));
    var snakeIn = el("input", { type: "checkbox", id: "f-snake", checked: cfg.snake, disabled: locked });
    var skinIn = el("select", { id: "f-skin" }, SKINS.map(function (k) { return el("option", { value: k[0], selected: ((cfg.skin === "night" ? "dark" : cfg.skin) || "light") === k[0] }, k[1]); }));
    skinIn.addEventListener("change", function () { saveCfg({ skin: skinIn.value }); });
    var fontIn = styleSel("f-font", FONTS, "font", "broadcast");
    var timerIn = styleSel("f-timer", TIMERS, "timer", "0"), autoIn = styleSel("f-auto", AUTOS, "autopick", "1"), bfIn = styleSel("f-bf", BFORMATS, "bformat", "single");
    var gameIn = el("input", { type: "text", id: "f-game", maxlength: "30", value: cfg.game || "", placeholder: "e.g. VALORANT" });
    var hostIn = el("input", { type: "text", id: "f-host", maxlength: "30", value: cfg.hostName || "", placeholder: "Moderator name" });
    var rulesIn = el("textarea", { id: "f-rules", rows: "5", maxlength: "1500", placeholder: "Write the rules for players and captains" }); rulesIn.value = cfg.rules || "";
    var hostFile = el("input", { type: "file", accept: "image/*", hidden: true, "aria-label": "Moderator photo" });
    hostFile.addEventListener("change", function () { if (hostFile.files && hostFile.files[0]) uploadHost(hostFile.files[0]); });
    var settings = el("div", { class: "panel settings" }, el("h3", {}, "Settings"),
      el("div", { class: "field" }, el("label", { class: "label", for: "f-title" }, "Draft title"), titleIn),
      el("div", { class: "field" }, el("label", { class: "label", for: "f-skin" }, "Theme (changes for everyone)"), skinIn),
      el("div", { class: "field" }, el("label", { class: "label", for: "f-font" }, "Font style"), fontIn),
      el("div", { class: "field" }, el("label", { class: "label", for: "f-timer" }, "Pick timer"), timerIn),
      el("div", { class: "field" }, el("label", { class: "label", for: "f-auto" }, "When the timer runs out"), autoIn),
      el("div", { class: "field" }, el("label", { class: "label", for: "f-bf" }, "Bracket format (used when you generate the bracket)"), bfIn),
      el("div", { class: "field" }, el("label", { class: "label", for: "f-game" }, "Game being played (shown in the header)"), gameIn),
      el("div", { class: "row" }, avatar({ name: cfg.hostName || "M", img: cfg.hostImg }, "md"), hostFile, el("button", { class: "btn small", type: "button", onclick: function () { hostFile.click(); } }, cfg.hostImg ? "Change photo" : "Add photo"), cfg.hostImg ? el("button", { class: "btn small", type: "button", onclick: function () { saveCfg({ hostImg: "" }); } }, "Clear") : null),
      el("div", { class: "field" }, el("label", { class: "label", for: "f-rules" }, "Rules (opens when viewers click Rules)"), rulesIn),
      el("div", { class: "field" }, el("label", { class: "label", for: "f-size" }, "Number of teams (board layout: 4 = 2 per side, 6 = 3 per side, 8 = 4 per side)"), sizeIn),
      el("label", { class: "row", for: "f-snake" }, snakeIn, el("span", {}, "Snake order (round 2 runs in reverse)")),
      el("div", { class: "row" }, el("button", { class: "btn primary", type: "button", onclick: function () {
        var nt = parseInt(sizeIn.value, 10) || 8, size = 5;
        saveCfg(Object.assign({ hostName: hostIn.value.trim(), game: gameIn.value.trim(), rules: rulesIn.value.trim() }, setup ? { title: titleIn.value.trim() || "Draft Night", teamSize: size, numTeams: nt, snake: snakeIn.checked } : { title: titleIn.value.trim() || "Draft Night" }));
      } }, "Save settings")),
      locked ? el("p", { class: "muted" }, "Team size and order lock once the draft starts.") : null);

    var capIn = el("input", { type: "text", id: "f-cap", placeholder: "Captain name", maxlength: "40" });
    function addCaptain() {
      var nm = capIn.value.trim(); if (!nm) return;
      if (cfg.captains.some(function (c) { return c.name.toLowerCase() === nm.toLowerCase(); }) || cfg.pool.some(function (p) { return p.name.toLowerCase() === nm.toLowerCase(); })) { toast(nm + " is already listed."); return; }
      if (cfg.captains.length >= 16) { toast("Up to 16 captains."); return; }
      var used = cfg.captains.map(function (c) { return c.ci; }), ci = 0; while (used.indexOf(ci) >= 0) ci++;
      makeCaptain(nm, ci).then(function (r) { var o = {}; o[r.cap.id] = r.code; return saveCodes(o).then(function () { saveCfg({ captains: cfg.captains.concat([r.cap]) }); }); }).catch(function () { toast("Could not add the captain."); });
    }
    capIn.addEventListener("keydown", function (e) { if (e.key === "Enter") addCaptain(); });
    function moveCap(i, dir) { var a = cfg.captains.slice(), j = i + dir; if (j < 0 || j >= a.length) return; var t = a[i]; a[i] = a[j]; a[j] = t; saveCfg({ captains: a }); }
    var capList = el("ul", { class: "list" }, cfg.captains.map(function (c, i) {
      return el("li", { class: "prow" }, el("div", { class: "who" }, el("span", { class: "dot", style: "background:" + colorOf(c) }), el("span", { class: "mono muted" }, i + 1), avatar(c), el("span", { class: "nm" }, c.name)), el("div", { class: "tools" }, rankSelects(c, "captains"), photoControls(c, "captains")),
        el("div", { class: "acts" }, locked ? null : [
          el("button", { class: "btn small", type: "button", "aria-label": "Move " + c.name + " up", disabled: i === 0, onclick: function () { moveCap(i, -1); } }, "↑"),
          el("button", { class: "btn small", type: "button", "aria-label": "Move " + c.name + " down", disabled: i === cfg.captains.length - 1, onclick: function () { moveCap(i, 1); } }, "↓"),
          el("button", { class: "btn small", type: "button", "aria-label": "Remove " + c.name, onclick: function () { saveCfg({ captains: cfg.captains.filter(function (x) { return x.id !== c.id; }) }); } }, "×")]), captainAccess(c));
    }));
    var captains = el("div", { class: "panel" },
      el("div", { class: "panel-head" }, el("h3", {}, "Captains"),
        el("span", { class: "row" }, el("span", { class: "muted" }, cfg.captains.length + " · pick order, top first"),
          locked ? null : el("button", { class: "plus", type: "button", "aria-label": "Add a captain", "aria-expanded": addCapOpen ? "true" : "false", title: "Add a captain", onclick: function () { addCapOpen = !addCapOpen; focusId = addCapOpen ? "f-cap" : ""; renderAll(); } }, addCapOpen ? "−" : "+"))),
      !locked && addCapOpen ? el("div", { class: "addbox" }, el("div", { class: "row" }, el("div", { class: "field", style: "flex:1 1 160px" }, capIn), el("button", { class: "btn primary", type: "button", onclick: addCaptain }, "Add captain"))) : null,
      cfg.captains.length ? capList : el("p", { class: "muted" }, locked ? "No captains." : "No captains yet. Press + to add one."),
      locked ? el("p", { class: "muted" }, "Captains lock once the draft starts. Use Reset everything to change them.") : null,
      !locked && cfg.captains.length > 1 ? el("div", { class: "row" }, el("button", { class: "btn small", type: "button", onclick: function () {
        var a = cfg.captains.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } saveCfg({ captains: a });
      } }, "Shuffle order")) : null);

    var plIn = el("textarea", { id: "f-players", placeholder: "One name per line, or separated by commas" });
    var players = el("div", { class: "panel" },
      el("div", { class: "panel-head" }, el("h3", {}, "Players"),
        el("span", { class: "row" }, el("span", { class: "muted" }, cfg.pool.length + " in pool"),
          el("button", { class: "plus", type: "button", "aria-label": "Add players", "aria-expanded": addPlOpen ? "true" : "false", title: "Add players", onclick: function () { addPlOpen = !addPlOpen; focusId = addPlOpen ? "f-players" : ""; renderAll(); } }, addPlOpen ? "−" : "+"))),
      addPlOpen ? el("div", { class: "addbox" }, plIn, el("div", { class: "row" }, el("button", { class: "btn primary", type: "button", onclick: function () {
        var seen = {}; cfg.captains.concat(cfg.pool).forEach(function (x) { seen[x.name.toLowerCase()] = 1; });
        var add = []; plIn.value.split(/[\n,]+/).forEach(function (s) { s = s.trim(); if (s && !seen[s.toLowerCase()]) { seen[s.toLowerCase()] = 1; add.push({ id: "x" + uid(), name: s.slice(0, 40) }); } });
        if (!add.length) { toast("No new names to add."); return; }
        plIn.value = ""; focusId = "f-players"; saveCfg({ pool: cfg.pool.concat(add) });
      } }, "Add players"))) : null,
      cfg.pool.length ? el("ul", { class: "list prof" }, cfg.pool.map(function (p) { return playerRow(p, !pickedIds()[p.id]); })) : el("p", { class: "muted" }, "No players yet. Press + to add some."),
      locked ? el("p", { class: "muted" }, "You can add players during the draft. Players already picked cannot be removed.") : null);

    var sample = (setup && !cfg.captains.length && !cfg.pool.length) ? el("div", { class: "panel" }, el("h3", {}, "Quick start"),
      el("p", { class: "muted" }, "Fill in 8 captains and 33 players from the tournament lists posted on X. Edit anything afterward."),
      el("div", { class: "row" }, el("button", { class: "btn", type: "button", onclick: function () {
        Promise.all(SAMPLE_CAPS.map(function (n, i) { return makeCaptain(n, i); })).then(function (rs) {
          var o = {}; rs.forEach(function (r) { o[r.cap.id] = r.code; });
          return saveCodes(o).then(function () { saveCfg({ captains: rs.map(function (r) { return r.cap; }), pool: SAMPLE_POOL.map(function (n) { return { id: "x" + uid(), name: n }; }) }); });
        }).catch(function () { toast("Could not load the sample."); });
      } }, "Load sample draft"))) : null;

    fill(adForms, grp("seed", sample), grp("seed", settings), grp("ranks", rankPanelNode()), grp("people", captains), grp("people", players)); showGroup();
    if (focusId) { var fe = document.getElementById(focusId); if (fe) fe.focus(); focusId = ""; }
  }

  /* ---------- routing + render ---------- */
  function renderAll() {
    $("#title").textContent = cfg.title || "Draft Night";
    document.title = cfg.title || "Draft Night";
    var d = derive();
    var st = $("#status");
    var label = d.complete ? "Complete" : cfg.status === "live" ? "Live" : "Setup";
    st.className = "pill" + (d.complete ? " done" : cfg.status === "live" ? " live" : "");
    $("#statusText").textContent = label;
    var AL = allowed(); if (AL.indexOf(view) < 0) view = AL[0];
    document.querySelectorAll("header.top nav.tabs button").forEach(function (b) { b.hidden = AL.indexOf(b.dataset.view) < 0; });
    document.querySelector("nav.tabs").hidden = AL.length < 2;
    if (view !== "captain" || mode() !== "captain") $("#hdrCap").hidden = true;
    document.body.classList.toggle("login", view === "admin" && !isAdmin);
    $("#gear").hidden = !(mode() === "mod" && isAdmin && view !== "admin");
    document.body.classList.toggle("adminview", view === "admin");
    document.documentElement.setAttribute("data-skin", (cfg.skin === "night" ? "dark" : cfg.skin) || "light");
    document.documentElement.setAttribute("data-font", cfg.font || "broadcast");
    var hn = (mode() === "mod" && isAdmin) ? (cfg.hostName || "") : "", hm = $("#hdrMod"), rb = $("#rulesBtn");
    var gm = cfg.game || ""; $("#hdrGame").hidden = !gm; $("#hdrGameSep").hidden = !gm; $("#hdrGame").textContent = gm;
    hm.hidden = !hn; hm.replaceChildren(); if (hn) hm.append(avatar({ name: hn, img: cfg.hostImg }, "md"), el("b", {}, hn));
    rb.hidden = !cfg.rules; rb.previousElementSibling.hidden = !cfg.rules;
    renderSide();
    fitStage();
    document.querySelectorAll("header.top nav.tabs button").forEach(function (b) {
      if (b.dataset.view === view) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    ["audience", "captain", "bracket", "admin"].forEach(function (v) { $("#v-" + v).hidden = v !== view; });
    if (view === "audience") renderAudience();
    else if (view === "captain") renderCaptain();
    else if (view === "bracket") renderBracket();
    else renderAdmin();
  }
  function route() {
    view = allowed()[0];
    renderAll();
  }
  document.querySelectorAll("nav.tabs button").forEach(function (b) {
    b.addEventListener("click", function () { if (!b.dataset.view) return; view = b.dataset.view; renderAll(); });
  });
  window.addEventListener("hashchange", route);

  /* ---------- boot ---------- */
  var loadTimer = 0;
  function onErr(e) {
    clearTimeout(loadTimer);
    toast(e && e.code === "revoked" ? "Access to this draft changed. Reload from the link." : "Lost the live connection to the draft.");
  }
  function settled() { if (gotCfg && gotPicks) { clearTimeout(loadTimer); if (/^Still connecting/.test($("#toast").textContent)) toast(""); } }

  route();
  (async function () {
    var user = await use("user");
    if (user) {
      try { isEditor = !!(await user.canEdit()); } catch (e) {}
      try { myUid = await user.id(); } catch (e) {}
      userNs = user;
      try { var cw = await user.can("data.write"); canWrite = cw !== false; } catch (e) {}
    }
    db = await use("db");
    assets = await use("assets");
    window.addEventListener("assets", function () { renderAll(); });
    if (!db) {
      toast("Could not connect to the draft server. Check firebase-config.js.");
      renderAll();
      return;
    }
    loadTimer = setTimeout(function () { toast("Still connecting to the draft. This view may be out of date."); }, 10000);
    db.doc("config/main").onSnapshot(function (s) {
      cfg = s.exists ? Object.assign(clone(DEFAULT), s.data()) : clone(DEFAULT); cfg.teamSize = 5;
      gotCfg = true; settled(); renderAll();
    }, onErr);
    db.collection("claims").onSnapshot(function (q) { claims = {}; q.docs.forEach(function (x) { claims[x.id] = x.data(); }); renderAll(); }, onErr);
    if (mode() === "mod") { db.doc("secrets/codes").onSnapshot(function (s) { codes = s.exists ? s.data() : {}; renderAll(); }, onErr); db.doc("secrets/mods").onSnapshot(function (s) { mods = s.exists ? s.data() : {}; renderAll(); }, onErr); }
    db.doc("bracket/main").onSnapshot(function (s) { br = s.exists ? s.data() : null; renderAll(); }, onErr);
    db.collection("picks").onSnapshot(function (q) {
      picks = q.docs.map(function (x) { return Object.assign({}, x.data(), { id: x.id }); }).sort(function (a, b) { return a.n - b.n; });
      if (gotPicks && picks.length > lastN) announce(picks[picks.length - 1]); lastN = picks.length; gotPicks = true; settled(); renderAll();
    }, onErr);
  })();
})();
