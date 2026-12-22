// Pillen-Check: App-Logik
{
const C = window.PILLE;
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, "0");
const key = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const fromKey = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const label = d => WT[d.getDay()] + ", " + d.getDate() + "." + (d.getMonth() + 1) + ".";
const short = d => WT[d.getDay()] + " " + d.getDate() + "." + (d.getMonth() + 1) + ".";
const time = iso => { const t = new Date(iso); return isNaN(t) ? "" : pad(t.getHours()) + ":" + pad(t.getMinutes()); };
const ICON_OK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
const ICON_PILL = '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="9" ry="6" fill="currentColor" opacity=".8" transform="rotate(-35 12 12)"/></svg>';
const ICON_MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/></svg>';

const START = fromKey(C.START);
// Tageswechsel erst um 4 Uhr: wer nach Mitternacht eintraegt, traegt fuer den Vortag ein
const TAGESWECHSEL = 4;
const dayOf = ms => { const t = new Date(ms - TAGESWECHSEL * 3600000); t.setHours(0, 0, 0, 0); return t; };
const today = () => dayOf(Date.now());
const nachMitternacht = () => key(today()) !== key(new Date());
const dayIndex = d => Math.round((d - START) / 86400000);
const cycleDay = d => ((dayIndex(d) % C.ZYKLUS) + C.ZYKLUS) % C.ZYKLUS;
const cycleNo = d => Math.floor(dayIndex(d) / C.ZYKLUS);
const isPillDay = d => cycleDay(d) < C.PILLENTAGE;

const S = { rolle: null, name: "", er: "", tage: {}, periode: [], periodeDa: false, pbusy: false, gruesse: [], vonIhm: [], gruesseDa: false, gbusy: false, view: 0, busy: false, signup: false, sheetDay: null, uid: null };
const DEMO = new URLSearchParams(location.search).get("demo");
let db = null;

function toast(t) { const el = $("toast"); el.textContent = t; el.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => el.hidden = true, 2400); }
function msg(t) { $("msg").hidden = !t; $("msg").textContent = t || ""; }
function fail(err) { console.warn(err); toast(deutsch(err)); }
function deutsch(err) {
  const m = String(err?.message || err || "");
  if (/Invalid login/i.test(m)) return "E-Mail oder Passwort stimmt nicht.";
  if (/already registered/i.test(m)) return "Diese E-Mail ist schon registriert. Bitte anmelden.";
  if (/Password should/i.test(m)) return "Das Passwort braucht mindestens 6 Zeichen.";
  if (/signups? not allowed|sign ?ups? (are )?disabled/i.test(m)) return "Neue Konten sind gesperrt. Bitte mit eurem bestehenden Konto anmelden.";
  if (/fetch|network/i.test(m)) return "Keine Verbindung. Bitte gleich noch einmal versuchen.";
  return m.length < 120 && m ? m : "Das hat nicht geklappt. Bitte noch einmal versuchen.";
}
function screen(name) { for (const s of ["login", "role", "app"]) $("screen-" + s).hidden = s !== name; }

/* ---------- Ihre Tage ---------- */
// Ohne eingetragenes Ende zaehlt ein Eintrag hoechstens 10 Tage lang als laufend
const MAX_TAGE = 10;
const diff = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 86400000);
const letzterTag = p => {
  if (p.ende) return p.ende;
  const max = key(addDays(fromKey(p.beginn), MAX_TAGE - 1)), tk = key(today());
  return max < tk ? max : tk;
};
const periodeAm = k => S.periode.find(p => p.beginn <= k && k <= letzterTag(p));
const vorherige = k => S.periode.filter(p => p.beginn <= k).sort((a, b) => a.beginn < b.beginn ? 1 : -1)[0];
// Ein neuer erster Tag dicht an einem Eintrag verschiebt diesen, statt einen zweiten anzulegen
const zuVerschieben = k => periodeAm(k) || S.periode.find(p => p.beginn > k && diff(k, p.beginn) < MAX_TAGE);
const endeMoeglich = k => { const p = vorherige(k); return p && diff(p.beginn, k) < MAX_TAGE && p.ende !== k ? p : null; };

function renderTage() {
  $("tage").hidden = !S.periodeDa;
  if (!S.periodeDa) return;
  const sie = S.rolle === "sie", tk = key(today()), p = vorherige(tk), name = S.partner || "Sie";
  const laeuft = !!p && !p.ende && periodeAm(tk) === p;
  $("tage1").textContent = laeuft ? (sie ? "Du hast deine Tage" : name + " hat ihre Tage") : (sie ? "Deine Tage" : "Tage");
  $("tage2").textContent = laeuft ? "Tag " + (diff(p.beginn, tk) + 1) + ", seit " + short(fromKey(p.beginn))
    : p ? "Zuletzt ab " + short(fromKey(p.beginn)) + (p.ende ? " bis " + short(fromKey(p.ende)) : ", Ende nicht eingetragen")
    : "Noch nichts eingetragen.";
  $("tage-btn").hidden = $("tage-info").hidden = !sie;
  $("tage-undo").hidden = true;
  if (!sie) return;
  const b = $("tage-btn"), u = $("tage-undo");
  const geradeVorbei = !!p && p.ende === tk;
  b.disabled = S.pbusy; u.disabled = S.pbusy;
  b.hidden = geradeVorbei;
  b.textContent = laeuft ? "Heute ist der letzte Tag" : "Meine Tage haben heute angefangen";
  b.onclick = () => saveTage(laeuft ? "ende" : "beginn", tk);
  if (geradeVorbei) { u.hidden = false; u.textContent = "Doch noch nicht vorbei"; u.onclick = () => saveTage("offen", tk); }
  else if (laeuft && p.beginn === tk) { u.hidden = false; u.textContent = "Eintrag zurücknehmen"; u.onclick = () => saveTage("weg", tk); }
  $("tage-info").textContent = (S.er || "Dein Zuschauer") + " sieht das und bekommt eine Nachricht, wenn du Anfang oder Ende einträgst.";
}

async function saveTage(art, k) {
  if (S.rolle !== "sie" || S.pbusy) return;
  const alt = S.periode;
  const p = art === "beginn" ? zuVerschieben(k) : art === "ende" ? endeMoeglich(k) : art === "offen" ? vorherige(k) : periodeAm(k);
  if (art !== "beginn" && !p) return;
  if (p && art === "beginn" && p.beginn === k) return toast("Ist schon eingetragen");
  const neu = art === "beginn" ? { beginn: k } : art === "ende" ? { ende: k } : { ende: null };
  S.pbusy = true;
  if (art === "weg") S.periode = alt.filter(x => x !== p);
  else if (p) S.periode = alt.map(x => x === p ? { ...x, ...neu } : x);
  else S.periode = [...alt, { id: null, beginn: k, ende: null }];
  render();
  let ok = false;
  try {
    if (!DEMO) {
      const t = db.from("periode");
      const r = art === "weg" ? await t.delete().eq("beginn", p.beginn) : p ? await t.update(neu).eq("beginn", p.beginn) : await t.insert({ beginn: k, user_id: S.uid });
      if (r.error) throw r.error;
    }
    ok = true;
    toast(art === "weg" ? "Eintrag gelöscht" : "Eingetragen");
  } catch (err) { S.periode = alt; fail(err); }
  S.pbusy = false; render();
  if (ok && !DEMO) loadTage().catch(console.warn);
}
async function loadTage() {
  const { data, error } = await db.from("periode").select("id,beginn,ende").order("beginn");
  if (error) throw error;
  if (S.pbusy) return;
  S.periode = data || []; S.periodeDa = true;
  render();
}

/* ---------- Gruesse auf die Pixeluhr ---------- */
const ARTEN = { herz: "Herz", kuss: "Kuss", denk: "Denk an dich", unterwegs: "Bin unterwegs", nacht: "Gute Nacht" };
// Die Schrift der Uhr kennt keine Emojis, nur Buchstaben wie in Latin-1 und ein paar Satzzeichen
const uhrText = t => t.replace(/[\u201c\u201d\u201e]/g, '"').replace(/[\u2018\u2019\u201a]/g, "'").replace(/[\u2013\u2014]/g, "-").replace(/\u2026/g, "...")
  .replace(/[^\x20-\x7e\u00a1-\u00ff]/gu, "").replace(/\s+/g, " ").trim().slice(0, 40);
const wann = iso => { const d = new Date(iso); return (key(d) === key(new Date()) ? "" : short(d) + " ") + time(iso); };
function renderGruss() {
  $("gruss").hidden = !S.gruesseDa;
  if (!S.gruesseDa) return;
  const sie = S.rolle === "sie";
  const wessen = S.er ? S.er + (/[sxzß]$/.test(S.er) ? "'" : "s") : "seine";   // Toms, aber Max'
  $("gruss1").textContent = sie ? "Gruß auf " + wessen + " Uhr" : "Grüße von " + (S.partner || "ihr");
  $("gruss2").textContent = sie ? "Erscheint auf der Pixeluhr in seinem Zimmer." : S.gruesse.length ? "Erscheinen auf deiner Pixeluhr." : "Noch keine Grüße.";
  $("gruss-form").hidden = !sie;
  for (const b of $("gruss-form").querySelectorAll("button")) b.disabled = S.gbusy;
  const l = $("gruss-liste"); l.innerHTML = ""; l.hidden = !S.gruesse.length;
  for (const g of S.gruesse.slice(0, 3)) {
    const li = document.createElement("li"), a = document.createElement("b"), s = document.createElement("span");
    a.textContent = g.art === "text" ? g.text : ARTEN[g.art] || "Gruß";
    s.textContent = g.beantwortet ? "Herz zurück " + wann(g.beantwortet) : g.angezeigt ? "gezeigt " + wann(g.angezeigt) : "wartet auf die Uhr";
    li.append(a, s); l.append(li);
  }
  // Was er von sich aus geschickt hat
  const v = $("gruss-er-liste"); v.innerHTML = ""; v.hidden = $("gruss-er1").hidden = !S.vonIhm.length;
  $("gruss-er1").textContent = sie ? "Von " + (S.er || "ihm") + " an dich" : "Von dir an " + (S.partner || "sie");
  for (const g of S.vonIhm.slice(0, 3)) {
    const li = document.createElement("li"), a = document.createElement("b"), s = document.createElement("span");
    a.textContent = g.art === "text" ? g.text : ARTEN[g.art] || "Gruß";
    s.textContent = wann(g.erstellt);
    li.append(a, s); v.append(li);
  }
}
async function sendGruss(art, text) {
  if (S.rolle !== "sie" || S.gbusy) return;
  S.gbusy = true; renderGruss();
  try {
    if (DEMO) S.gruesse = [{ id: Date.now(), art, text, angezeigt: null }, ...S.gruesse];
    else { const { error } = await db.from("gruesse").insert({ art, text }); if (error) throw error; }
    if (art === "text") $("gruss-text").value = "";
    toast("Ist unterwegs zur Uhr");
  } catch (err) { fail(err); }
  S.gbusy = false; renderGruss();
  if (!DEMO) loadGruss().catch(console.warn);
}
async function loadGruss() {
  const { data, error } = await db.from("gruesse").select("id,art,text,erstellt,angezeigt,beantwortet").order("id", { ascending: false }).limit(3);
  if (error) throw error;
  S.gruesse = data || []; S.gruesseDa = true;
  const ihm = await db.from("gruesse_er").select("id,art,text,erstellt").order("id", { ascending: false }).limit(3);
  if (ihm.error) console.warn(ihm.error); else S.vonIhm = ihm.data || [];
  renderGruss();
}
$("gruss-arten").onclick = ev => { const b = ev.target.closest("[data-art]"); if (b) sendGruss(b.dataset.art, ""); };
$("gruss-form").addEventListener("submit", ev => {
  ev.preventDefault();
  const roh = $("gruss-text").value.trim(), t = uhrText(roh);
  if (!t) return toast(roh ? "Emojis kann die Uhr leider nicht zeigen." : "Schreib zuerst etwas.");
  sendGruss("text", t);
});

/* ---------- Anzeige ---------- */
function render() {
  const t = today(), tk = key(t);
  const cur = cycleNo(t) + S.view, packStart = addDays(START, cur * C.ZYKLUS);
  const packEnd = addDays(packStart, C.PILLENTAGE - 1);
  $("pack").textContent = S.view === 0 ? "Aktueller Streifen" : short(packStart) + " bis " + short(packEnd);
  $("next").disabled = S.view >= 0;
  $("prev").disabled = cur <= 0;

  const g = $("grid"); g.innerHTML = "";
  for (let i = 0; i < C.ZYKLUS; i++) {
    if (i === C.PILLENTAGE) { const s = document.createElement("div"); s.className = "sep"; g.append(s); }
    const d = addDays(packStart, i), k = key(d), e = S.tage[k], pill = i < C.PILLENTAGE;
    let cls = "c", txt;
    if (!pill) { cls += " pause"; txt = "Pause"; }
    else if (e && e.status === "ok") { cls += " ok"; txt = "genommen" + (!e.zeit ? "" : key(dayOf(new Date(e.zeit).getTime())) !== k ? " (nachgetragen)" : " um " + time(e.zeit)); }
    else if (d > t) { cls += " fut"; txt = "kommt noch"; }
    else if (k === tk) { txt = "noch offen"; }
    else if (d < START) { cls += " pre"; txt = "vor dem Start"; }
    else { cls += " miss"; txt = "nicht eingetragen"; }
    if (k === tk) cls += " today";
    if (d <= t && periodeAm(k)) { cls += " per"; txt += ", Tage"; }
    const b = document.createElement("button");
    b.type = "button"; b.className = cls;
    b.setAttribute("aria-label", label(d) + ": " + txt); b.title = label(d) + ": " + txt;
    const p = document.createElement("span"); p.className = "p";
    const n = document.createElement("span"); n.className = "n"; n.textContent = d.getDate();
    b.append(p, n);
    if (S.rolle === "sie" && (pill || S.periodeDa) && d <= t) { b.dataset.tap = k; b.onclick = () => openSheet(k); } else b.tabIndex = -1;
    g.append(b);
  }

  // Status heute
  const e = S.tage[tk], cd = cycleDay(t), pillToday = isPillDay(t);
  const sie = S.rolle === "sie", herName = S.partner || "Sie";
  $("status").className = "status " + (!pillToday ? "" : e ? "ok" : "no");
  $("dot").innerHTML = !pillToday ? ICON_MOON : e ? ICON_OK : ICON_PILL;
  if (!pillToday) {
    const neu = addDays(t, C.ZYKLUS - cd);
    $("st1").textContent = "Pausenwoche";
    $("st2").textContent = "Pausentag " + (cd - C.PILLENTAGE + 1) + " von " + (C.ZYKLUS - C.PILLENTAGE) + ", neuer Streifen am " + short(neu);
  } else if (e) {
    $("st1").textContent = "Heute genommen";
    $("st2").textContent = "um " + time(e.zeit) + " Uhr, Pille " + (cd + 1) + " von " + C.PILLENTAGE;
  } else {
    $("st1").textContent = "Heute noch nicht genommen";
    $("st2").textContent = "Pille " + (cd + 1) + " von " + C.PILLENTAGE + (sie ? ", Erinnerung ab 20:29" : ", " + herName + " hat noch nichts eingetragen");
  }
  if (sie) {
    $("actions").hidden = false;
    $("take").disabled = !pillToday || !!e || S.busy;
    $("take").textContent = !pillToday ? "Heute Pause" : e ? "Für heute erledigt" : nachMitternacht() ? "Genommen (zählt für " + short(t) + ")" : "Heute genommen";
    $("undo").hidden = !e;
  } else $("actions").hidden = true;

  renderTage();
  renderGruss();

  // Serie: genommene Pillentage in Folge, Pausentage zaehlen nicht und unterbrechen nicht
  let s = 0, d = new Date(t);
  if (!S.tage[tk]) d = addDays(d, -1);
  for (let i = 0; i < 400 && d >= START; i++, d = addDays(d, -1)) {
    if (!isPillDay(d)) continue;
    if (S.tage[key(d)]?.status === "ok") s++; else break;
  }
  $("streak").textContent = s;
  if (pillToday) { $("nextlabel").textContent = "Pause ab"; $("nextpause").textContent = short(addDays(t, C.PILLENTAGE - cd)); }
  else { $("nextlabel").textContent = "Neuer Streifen"; $("nextpause").textContent = short(addDays(t, C.ZYKLUS - cd)); }
}

/* ---------- Eintragen (nur sie) ---------- */
function openSheet(k) {
  const pill = isPillDay(fromKey(k));
  $("sh-pille").hidden = !pill;
  $("sh-tage").hidden = !S.periodeDa;
  const knopf = s => $("sh-tage").querySelector('[data-s="' + s + '"]');
  knopf("beginn").hidden = S.periode.some(p => p.beginn === k);
  knopf("ende").hidden = !endeMoeglich(k);
  knopf("weg").hidden = !periodeAm(k);
  S.sheetDay = k; $("shT").textContent = label(fromKey(k)); $("sheet").classList.add("on"); $("sheet").querySelector(pill ? ".pri" : "[data-s=x]").focus();
}
function closeSheet() { $("sheet").classList.remove("on"); S.sheetDay = null; }
$("sheet").addEventListener("click", ev => {
  if (ev.target === $("sheet")) return closeSheet();
  const b = ev.target.closest("[data-s]"); if (!b) return;
  const s = b.dataset.s, k = S.sheetDay; closeSheet();
  if (s === "x") return;
  if (s === "beginn" || s === "ende" || s === "weg") saveTage(s, k); else save(k, s);
});
document.addEventListener("keydown", ev => { if (ev.key === "Escape") closeSheet(); });

async function save(k, status) {
  if (S.rolle !== "sie" || S.busy) return;
  const prev = S.tage[k]; S.busy = true;
  if (status) S.tage[k] = { status, zeit: new Date().toISOString() }; else delete S.tage[k];
  render();
  try {
    if (!DEMO) {
      const r = status
        ? await db.from("einnahmen").upsert({ tag: k, status, zeit: S.tage[k].zeit, user_id: S.uid })
        : await db.from("einnahmen").delete().eq("tag", k);
      if (r.error) throw r.error;
    }
    if (status && k === key(today())) toast("Eingetragen um " + time(S.tage[k].zeit) + " Uhr");
  } catch (err) {
    if (prev) S.tage[k] = prev; else delete S.tage[k];
    fail(err);
  }
  S.busy = false; render();
}
$("take").onclick = () => save(key(today()), "ok");
$("undo").onclick = () => save(key(today()), "");
$("prev").onclick = () => { S.view--; render(); };
$("next").onclick = () => { if (S.view < 0) S.view++; render(); };

/* ---------- Daten laden ---------- */
async function load() {
  const from = key(addDays(today(), -400));
  const { data, error } = await db.from("einnahmen").select("tag,status,zeit").gte("tag", from);
  if (error) throw error;
  const t = {};
  for (const r of data || []) if (r.status === "ok" || r.status === "pause") t[r.tag] = { status: r.status, zeit: r.zeit };
  if (!S.busy) S.tage = t;
  render();
  // Eigene Abfrage: ein Fehler hier darf den Pillen-Teil nicht stoeren
  loadTage().catch(console.warn);
  loadGruss().catch(console.warn);
}
function live() {
  db.channel("einnahmen").on("postgres_changes", { event: "*", schema: "public", table: "einnahmen" }, () => load().catch(fail)).subscribe();
  db.channel("periode").on("postgres_changes", { event: "*", schema: "public", table: "periode" }, () => loadTage().catch(console.warn)).subscribe();
  db.channel("gruesse").on("postgres_changes", { event: "*", schema: "public", table: "gruesse" }, () => loadGruss().catch(console.warn)).subscribe();
  db.channel("gruesse_er").on("postgres_changes", { event: "*", schema: "public", table: "gruesse_er" }, () => loadGruss().catch(console.warn)).subscribe();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") load().catch(() => {}); });
}

/* ---------- Anmelden und Rolle ---------- */
$("login-switch").onclick = () => {
  S.signup = !S.signup;
  $("login-btn").textContent = S.signup ? "Konto anlegen" : "Anmelden";
  $("login-switch").textContent = S.signup ? "Schon ein Konto? Anmelden" : "Noch kein Konto? Registrieren";
  $("pw").autocomplete = S.signup ? "new-password" : "current-password";
};
$("login-form").addEventListener("submit", async ev => {
  ev.preventDefault();
  const email = $("email").value.trim(), password = $("pw").value;
  $("login-btn").disabled = true;
  try {
    const r = S.signup ? await db.auth.signUp({ email, password }) : await db.auth.signInWithPassword({ email, password });
    if (r.error) throw r.error;
    if (!r.data.session) { toast("Bitte bestätige zuerst die Mail, dann anmelden."); return; }
    await start(r.data.session);
  } catch (err) { fail(err); }
  finally { $("login-btn").disabled = false; }
});
async function chooseRole(rolle) {
  const name = $("name").value.trim();
  if (!name) { toast("Bitte zuerst deinen Vornamen eintragen."); $("name").focus(); return; }
  const code = $("code").value.trim();
  if (rolle === "er" && !/^\d{6}$/.test(code)) { toast("Bitte den 6-stelligen Code von ihr eintragen."); $("code").focus(); return; }
  try {
    const { data, error } = await db.rpc("rolle_waehlen", { p_rolle: rolle, p_name: name, p_code: rolle === "er" ? code : null });
    if (error) throw error;
    S.rolle = data; await enterApp();
  } catch (err) { fail(err); }
}
$("role-sie").onclick = () => chooseRole("sie");
$("role-er").onclick = () => chooseRole("er");
$("logout").onclick = async () => { await db.auth.signOut(); location.reload(); };

async function start(session) {
  S.uid = session.user.id;
  $("me-line").textContent = "Angemeldet als " + session.user.email;
  const { data, error } = await db.from("personen").select("user_id,rolle,name");
  if (error) throw error;
  const me = (data || []).find(p => p.user_id === S.uid);
  if (!me) { screen("role"); return; }
  S.rolle = me.rolle; S.name = me.name;
  await enterApp(data);
}
async function enterApp(list) {
  if (!list) { const r = await db.from("personen").select("user_id,rolle,name"); list = r.data || []; }
  const sie = list.find(p => p.rolle === "sie");
  S.partner = sie && sie.user_id !== S.uid ? sie.name : "";
  S.er = list.filter(p => p.rolle === "er" && p.name).map(p => p.name).join(" und ");
  $("sub").textContent = S.rolle === "sie" ? "Tippe auf einen Tag, um nachzutragen oder zu korrigieren." : "Nur zum Nachsehen. Eintragen kann nur " + (S.partner || "sie") + ".";
  screen("app");
  render();
  await load(); live();
  renderPush();
  if (S.rolle === "sie") renderInvite(list);
}

/* ---------- Einladung und Zuschauer (nur sie) ---------- */
async function renderInvite(list) {
  $("invite").hidden = false;
  const { data } = await db.rpc("einladungscode", { p_neu: false });
  $("code-out").textContent = data || "------";
  const v = $("viewers"); v.innerHTML = "";
  for (const p of list.filter(x => x.rolle === "er")) {
    const row = document.createElement("div"); row.className = "viewer";
    const n = document.createElement("span"); n.textContent = (p.name || "Zuschauer") + " schaut zu";
    const b = document.createElement("button"); b.className = "btn sm ghost"; b.type = "button"; b.textContent = "Entfernen";
    b.onclick = async () => {
      if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "Wirklich?"; return; }
      const { error } = await db.rpc("zuschauer_entfernen", { p_user: p.user_id });
      if (error) return fail(error);
      toast("Entfernt"); renderInvite((await db.from("personen").select("user_id,rolle,name")).data || []);
    };
    row.append(n, b); v.append(row);
  }
}
$("code-new").onclick = async () => {
  const { data, error } = await db.rpc("einladungscode", { p_neu: true });
  if (error) return fail(error);
  $("code-out").textContent = data; toast("Neuer Code erzeugt");
};

/* ---------- Push ---------- */
const pushSupported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let pushOn = false;
async function currentSub() {
  if (!pushSupported) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}
function b64ToBytes(b64) {
  const p = "=".repeat((4 - b64.length % 4) % 4);
  const raw = atob((b64 + p).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
async function renderPush() {
  const text = $("push-text"), btn = $("push-btn");
  btn.hidden = false; $("push-test").hidden = true;
  if (isIOS && !isStandalone()) { text.textContent = "Leg die App zuerst auf den Home-Bildschirm (Teilen, Zum Home-Bildschirm) und öffne sie von dort."; btn.hidden = true; return; }
  if (!pushSupported) { text.textContent = "Dieser Browser kann leider keine Benachrichtigungen empfangen."; btn.hidden = true; return; }
  if (Notification.permission === "denied") { text.textContent = "Benachrichtigungen sind blockiert. Erlaube sie in den Einstellungen deines Handys für diese App."; btn.hidden = true; return; }
  const sub = await currentSub();
  pushOn = !!sub && Notification.permission === "granted";
  if (pushOn && !renderPush.synced && !DEMO) {
    renderPush.synced = true;
    const j = sub.toJSON();
    db.rpc("save_push", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth }).then(({ error }) => { if (error) console.warn(error); });
  }
  text.textContent = pushOn
    ? (S.rolle === "sie" ? "An: an Pillentagen um 20:29 und danach stündlich bis 23:29, solange du noch nichts eingetragen hast." : "An: an Pillentagen um 20:29 mit ihrem Stand, danach stündlich bis 23:29, solange sie noch nichts eingetragen hat.")
    : "Aus auf diesem Gerät.";
  btn.textContent = pushOn ? "Ausschalten" : "Aktivieren";
  btn.classList.toggle("ghost", pushOn);
  $("push-test").hidden = !pushOn;
  if (!pushOn && !renderPush.asked) { renderPush.asked = true; $("settings").open = true; }
}
$("push-btn").onclick = async () => {
  const btn = $("push-btn"); btn.disabled = true;
  try {
    if (pushOn) {
      const sub = await currentSub();
      if (sub) { await db.rpc("remove_push", { p_endpoint: sub.endpoint }); await sub.unsubscribe(); }
      toast("Erinnerung aus");
    } else {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { toast("Ohne Erlaubnis geht es leider nicht."); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(C.VAPID_PUBLIC) });
      const j = sub.toJSON();
      const { error } = await db.rpc("save_push", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
      if (error) throw error;
      toast("Erinnerung an");
    }
  } catch (err) { fail(err); }
  finally { btn.disabled = false; renderPush(); }
};
$("push-test").onclick = async () => {
  const { error } = await db.rpc("push_test");
  if (error) return fail(error);
  toast("Test geschickt, kommt in ein paar Sekunden");
};

/* ---------- Start ---------- */
if ("serviceWorker" in navigator && !DEMO) navigator.serviceWorker.register("sw.js").catch(console.warn);

if (DEMO) {
  // Nur zum Ausprobieren ohne Server: ?demo=sie oder ?demo=er
  S.rolle = DEMO === "er" ? "er" : "sie"; S.partner = S.rolle === "er" ? "Lea" : "";
  for (let d = new Date(START); d < today(); d = addDays(d, 1)) if (isPillDay(d) && d.getDate() !== 1) { const z = new Date(d); z.setHours(20, 31); S.tage[key(d)] = { status: "ok", zeit: z.toISOString() }; }
  S.er = "Tom"; S.vonIhm = [{ id: 2, art: "text", text: "Ich bringe Pizza mit, bis gleich", erstellt: new Date().toISOString() }, { id: 1, art: "kuss", text: "", erstellt: new Date().toISOString() }]; S.periodeDa = S.gruesseDa = true;
  S.gruesse = [{ id: 2, art: "kuss", text: "", angezeigt: new Date().toISOString(), beantwortet: new Date().toISOString() }, { id: 1, art: "herz", text: "", angezeigt: new Date().toISOString() }];
  if (DEMO === "er") S.periode = [{ id: 1, beginn: key(addDays(today(), -1)), ende: null }];
  $("sub").textContent = S.rolle === "sie" ? "Vorschau mit Beispieldaten" : "Vorschau: Ansicht zum Nachsehen";
  screen("app"); render(); $("push-text").textContent = "In der Vorschau nicht verfügbar."; $("push-btn").hidden = true;
} else if (!C.SUPABASE_URL.startsWith("https://")) {
  msg("Die App ist noch nicht mit Supabase verbunden: in config.js fehlen Project URL und Publishable key.");
} else {
  db = supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY);
  db.auth.getSession().then(({ data }) => data.session ? start(data.session) : screen("login")).catch(err => { screen("login"); fail(err); });
}
}
