import { Satz, UEBUNGEN, MIN_SICHTBAR } from "./kern.js";

// NICHT aktualisieren: Neuere Versionen (geprüft: 1.x) melden Nutzungsdaten an Google.
const MP = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32";
const modellQuellen = m => [
  `https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-${m === "lite" ? "Lite" : "Full"}/resolve/main/pose_landmarker_${m}.task`,
  `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${m}/float16/latest/pose_landmarker_${m}.task`];
const LINIEN = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27],
  [24, 26], [26, 28], [27, 29], [29, 31], [28, 30], [30, 32]];

const $ = id => document.getElementById(id);
const zeige = (id, an) => { $(id).hidden = !an; };
const zahl = x => Number(x).toLocaleString("de-DE", { maximumFractionDigits: 1 });
const stufe = p => p == null ? "" : p >= 85 ? "g" : p >= 65 ? "m" : "s";
function el(tag, attr = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) k.startsWith("on") ? e.addEventListener(k.slice(2), v) : e.setAttribute(k, v);
  e.append(...kinder);
  return e;
}
const uebung = () => UEBUNGEN.find(u => u.id === $("uebung").value);
const istBoxen = id => !!UEBUNGEN.find(u => u.id === id)?.boxen;
function fehler(text) { $("fehler").textContent = text || ""; zeige("fehler", !!text); if (text) { gehe("training"); scrollTo(0, 0); } }

/* ---------- Speicher ---------- */
const lies = (k, sonst) => { try { return JSON.parse(localStorage.getItem(k)) ?? sonst; } catch { return sonst; } };
const schreibe = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const FELDER = ["uebung", "gewicht", "vorlauf", "seite", "modell", "rechner", "ton"];
const merke = () => schreibe("hc-einstellungen", Object.fromEntries(FELDER.map(f => [f, $(f).value])));
const alleSaetze = () => { const v = lies("hc-verlauf", []); return Array.isArray(v) ? v : []; };

/* ---------- Ton: nur Stimmen, die auf dem Gerät laufen ---------- */
let audio;
const tonAn = () => $("ton").value === "1";
function piep(hz, s = .12) {
  if (!tonAn() || !audio) return;
  const o = audio.createOscillator(), g = audio.createGain();
  o.frequency.value = hz; g.gain.value = .25; o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + s);
}
function sprich(text) {
  if (!tonAn() || !window.speechSynthesis) return;
  const v = speechSynthesis.getVoices().find(v => v.localService && /^de/i.test(v.lang));
  if (!v) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = v; u.lang = v.lang; u.rate = 1.1; speechSynthesis.speak(u);
}
function tonFreischalten() {        // Handys erlauben Ton erst nach einem Fingertipp
  audio ??= new (window.AudioContext || window.webkitAudioContext)();
  audio.resume?.();
}
window.speechSynthesis?.getVoices();

/* ---------- KI laden (einmal aus dem Netz, danach vom Gerät) ---------- */
let ki = null, kiArt = "", letzterStempel = 0;
async function ladeModell(name, fortschritt) {
  const lager = "caches" in window ? await caches.open("hc-modelle") : null, schluessel = `./modell-${name}`;
  const da = await lager?.match(schluessel);
  if (da) return new Uint8Array(await da.arrayBuffer());
  let letzter;
  for (const url of modellQuellen(name)) try {
    const r = await fetch(url);
    if (!r.ok) throw Error(`Status ${r.status}`);
    const gesamt = Number(r.headers.get("content-length")) || (name === "lite" ? 5.8e6 : 9.4e6);
    const teile = [], leser = r.body.getReader();
    let n = 0;
    for (;;) {
      const { done, value } = await leser.read();
      if (done) break;
      teile.push(value); n += value.length; fortschritt(Math.min(1, n / gesamt), n);
    }
    const daten = new Uint8Array(await new Blob(teile).arrayBuffer());
    // Nur die Größe prüfen: Den Inhalt prüft die KI-Bibliothek selbst beim Start.
    if (daten.length < 3e6) throw Error(`unvollständig, nur ${zahl(daten.length / 1e6)} MB von ${new URL(url).host}`);
    await lager?.put(schluessel, new Response(daten)).catch(() => {});
    return daten;
  } catch (e) { letzter = e; }
  throw Error(`Das KI-Modell ließ sich nicht laden (${letzter.message}). Beim ersten Mal brauchst du Internet.`);
}
async function ladeKi() {
  const art = $("modell").value + $("rechner").value;
  if (ki && art === kiArt) return;
  ki?.close(); ki = null;
  zeige("laden", true); $("balken").removeAttribute("value"); $("ladetext").textContent = "KI wird vorbereitet …";
  try {
    await dienstBereit;
    const daten = await ladeModell($("modell").value, (f, n) => {
      $("balken").value = f; $("ladetext").textContent = `KI-Modell wird einmalig geladen: ${zahl(n / 1e6)} MB`;
    });
    $("balken").removeAttribute("value"); $("ladetext").textContent = "KI startet …";
    let v, basis;
    try {
      v = await import(`${MP}/vision_bundle.mjs`);
      basis = await v.FilesetResolver.forVisionTasks(`${MP}/wasm`);
    } catch { throw Error("Die KI-Bibliothek ließ sich nicht laden. Beim ersten Mal brauchst du Internet."); }
    const baue = delegate => v.PoseLandmarker.createFromOptions(basis, {
      baseOptions: { modelAssetBuffer: daten.slice(), delegate }, runningMode: "VIDEO", numPoses: 1,
      minPoseDetectionConfidence: .6, minTrackingConfidence: .6 });
    try { ki = await baue($("rechner").value); }
    catch (e) {
      try { if ($("rechner").value === "CPU") throw e; ki = await baue("CPU"); }
      catch (f) {      // vielleicht defekt gespeichert: beim nächsten Versuch neu laden
        await (await caches.open("hc-modelle")).delete(`./modell-${$("modell").value}`).catch(() => {});
        throw Error(`Die KI startet nicht (${f.message}). Versuche es noch einmal oder wähle unter Einstellungen das schnelle Modell.`);
      }
    }
    kiArt = art;
  } finally { zeige("laden", false); }
}

/* ---------- Kamera und Auswertung ---------- */
const video = $("video"), leinwand = $("skelett"), stift = leinwand.getContext("2d");
let modus = "aus", satz = null, strom = null, ab = 0, lauf = 0, fps = 0, vorher = 0, hinweisSeit = 0, gezeigt = 0, letzteSek = 0, wach = null, videoUrl = "", startGewicht = null;

async function kameraAn() {
  if (!navigator.mediaDevices?.getUserMedia) throw Error("Der Browser gibt die Kamera hier nicht frei. Die Seite muss über https:// geöffnet sein.");
  strom?.getTracks().forEach(t => t.stop());
  const vorne = $("seite").value === "user";
  try {
    strom = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: $("seite").value }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
  } catch (e) {
    throw Error(e.name === "NotAllowedError" ? "Kein Kamerazugriff. Erlaube die Kamera für diese Seite in den Browser-Einstellungen."
      : e.name === "NotFoundError" ? "Es wurde keine Kamera gefunden." : "Die Kamera ließ sich nicht öffnen. Schließe andere Apps, die sie nutzen.");
  }
  strom.getVideoTracks()[0].addEventListener("ended", () => modus !== "aus" && schliesse("Die Kamera wurde unterbrochen."));
  video.srcObject = strom;
  for (const e of [video, leinwand]) e.classList.toggle("spiegel", vorne);
  await video.play();
}
async function wachHalten() { try { wach = await navigator.wakeLock?.request("screen"); } catch { /* nicht unterstützt */ } }

function setze(m) {
  modus = m;
  const zaehlt = m === "laeuft" || m === "video";
  zeige("kamera", m !== "aus"); zeige("werte", zaehlt); zeige("weg", zaehlt); zeige("neben", m === "bereit"); zeige("vfort", m === "video"); zeige("countdown", m === "countdown");
  if (!zaehlt) zeige("hinweis", false);
  $("satz").textContent = { bereit: "Satz starten", countdown: "Abbrechen", video: "Auswertung abbrechen" }[m] ?? "Satz beenden";
  if (zaehlt) { gezeigt = 0; hinweisSeit = 0; $("anzahl").textContent = "0"; $("note").textContent = "–"; $("note").className = ""; $("tipp").textContent = ""; $("einheit").textContent = uebung().boxen ? "Schläge" : "Wdh."; }
}

function zeichne(p, sicht) {
  if (leinwand.width !== video.videoWidth) { leinwand.width = video.videoWidth; }
  if (leinwand.height !== video.videoHeight) { leinwand.height = video.videoHeight; }
  stift.clearRect(0, 0, leinwand.width, leinwand.height);
  if (!p) return;
  const d = Math.max(3, leinwand.height / 160);
  stift.lineCap = "round";
  for (const [farbe, breite] of [["#141414", d + 4], ["#ffd63c", d]]) {
    stift.strokeStyle = farbe; stift.lineWidth = breite; stift.beginPath();
    for (const [a, b] of LINIEN) if (sicht[a] >= MIN_SICHTBAR && sicht[b] >= MIN_SICHTBAR) { stift.moveTo(...p[a]); stift.lineTo(...p[b]); }
    stift.stroke();
  }
  stift.fillStyle = "#fff";
  for (const i of new Set(LINIEN.flat())) if (sicht[i] >= MIN_SICHTBAR) { stift.beginPath(); stift.arc(...p[i], d * 1.3, 0, 7); stift.fill(); }
}

function verarbeite(jetzt, medienzeit) {
  if (modus === "countdown") {
    const rest = Math.ceil((ab - jetzt) / 1000);
    if (rest <= 0) { satz = new Satz(uebung()); setze("laeuft"); piep(1200, .4); }
    else { $("countdown").textContent = rest; if (rest !== letzteSek && rest <= 3) piep(700); letzteSek = rest; }
  }
  const b = video.videoWidth, h = video.videoHeight;
  if (!b) return;
  letzterStempel = Math.max(letzterStempel + 1, Math.round(jetzt));
  const lm = ki.detectForVideo(video, letzterStempel).landmarks?.[0];
  const p = lm?.map(q => [q.x * b, q.y * h]) ?? null, sicht = lm?.map(q => q.visibility ?? 0) ?? null;
  zeichne(p, sicht);
  fps = fps * .9 + 100 / Math.max(1, jetzt - vorher); vorher = jetzt;
  $("fps").textContent = modus === "video" ? "" : `${zahl(fps)} Bilder/s` + (fps < (uebung().boxen ? 20 : 10) && modus !== "bereit" ? ", zu langsam: wähle das schnelle Modell" : "");
  if (modus !== "laeuft" && modus !== "video") return;
  const neu = satz.bild(p, sicht, b, h, modus === "video" ? medienzeit : jetzt / 1000);
  $("weg").firstElementChild.style.height = satz.p * 100 + "%";
  hinweisSeit = satz.hinweis ? hinweisSeit || jetzt : 0;      // kurze Aussetzer nicht anzeigen
  const an = !!hinweisSeit && jetzt - hinweisSeit > 500;
  zeige("hinweis", an); if (an) $("hinweis").textContent = satz.hinweis;
  if (neu && satz.wdh.length > gezeigt) {
    gezeigt = satz.wdh.length;
    $("anzahl").textContent = gezeigt; $("note").textContent = neu.punkte ?? "–"; $("note").className = stufe(neu.punkte); $("tipp").textContent = neu.tipp || "Sauber";
    if (modus === "laeuft") sprich(`${gezeigt}. ${neu.tipp}`);
  }
}

function schleife() {
  const nr = ++lauf;
  let alt = -1;
  const einmal = (jetzt, medienzeit) => {
    if (nr !== lauf || modus === "aus") return;
    try { verarbeite(performance.now(), medienzeit); }
    catch (e) { return schliesse(`Die KI ist ausgestiegen (${e.message}). Stelle unter Einstellungen „KI rechnet auf“ auf Prozessor.`); }
    if (modus === "video" && video.duration) $("vfort").value = Math.min(1, video.currentTime / video.duration);
    weiter();
  };
  const weiter = () => {
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback((_, i) => einmal(_, i.mediaTime));
    else requestAnimationFrame(t => { if (video.currentTime !== alt) { alt = video.currentTime; einmal(t, alt); } else if (nr === lauf && modus !== "aus") weiter(); });
  };
  weiter();
}

function aufraeumen() {
  lauf++; strom?.getTracks().forEach(t => t.stop()); strom = null;
  video.pause(); video.srcObject = null; video.onended = null; video.onerror = null;
  if (videoUrl) { URL.revokeObjectURL(videoUrl); videoUrl = ""; video.removeAttribute("src"); video.load(); }
  wach?.release().catch(() => {}); wach = null; satz = null; setze("aus");
}
function schliesse(text) { if (modus === "laeuft") return beende("Kamera", text); aufraeumen(); if (text) fehler(text); }

function beende(quelle, text = "") {
  satz.ende();
  const e = { ...satz.zusammenfassung(), id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    zeit: new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 19), gewicht: startGewicht, quelle };
  aufraeumen();
  let gespeichert = true;
  if (e.anzahl) { gespeichert = schreibe("hc-verlauf", [...alleSaetze(), e]); navigator.storage?.persist?.(); }
  $("s-ergebnis").replaceChildren(...ergebnis(e, gespeichert, text)); gehe("ergebnis");
}

/* ---------- Seiten ---------- */
const tabelle = ps => el("table", {}, el("tbody", {}, ...ps.map(p => el("tr", {}, el("td", {}, p.name),
  el("td", { class: "z " + (p.abzug >= 10 ? "s" : p.abzug >= 3 ? "m" : "g") }, `${zahl(p.wert)} ${p.einheit}`),
  el("td", { class: "z leise" }, `${p.richtung === "max" ? "max." : "min."} ${zahl(p.gut)} ${p.einheit}`)))));
function ergebnis(e, gespeichert = true, text = "") {
  const wort = istBoxen(e.uebung) ? "Schläge" : "Wiederholungen", t = [el("h1", {}, e.uebung_name)];
  if (text) t.push(el("p", { class: "fehler" }, text));
  if (!gespeichert) t.push(el("p", { class: "fehler" }, "Der Satz ließ sich nicht speichern. Im privaten Modus oder bei vollem Speicher geht das nicht."));
  if (!e.anzahl) t.push(el("p", {}, "Keine Bewegung erkannt. Prüfe Kamerawinkel, Übung und ob du ganz im Bild bist."));
  else {
    t.push(el("div", {}, el("div", { class: "punkte " + stufe(e.punkte) }, e.punkte == null ? "–" : String(e.punkte)),
      el("p", { class: "leise" }, `${e.punkte == null ? "nicht bewertet" : "von 100 Punkten"}, ${e.anzahl} ${wort}${e.gewicht ? `, ${zahl(e.gewicht)} kg` : ""}`)));
    if (e.fehler.length) t.push(el("div", {}, el("h2", {}, "Daran arbeiten"), el("ol", {}, ...e.fehler.slice(0, 3).map(f => el("li", {}, `${f.tipp} (${f.anzahl} von ${e.bewertet})`)))));
    else if (e.bewertet) t.push(el("p", { class: "g" }, "Keine Abweichung von den Richtwerten gemessen."));
    t.push(el("div", {}, ...e.wdh.map(w => w.punkte == null ? el("p", { class: "leise" }, `Nr. ${w.nr}: nicht bewertet (Kamerawinkel)`)
      : el("details", {}, el("summary", {}, `Nr. ${w.nr}: `, el("strong", { class: stufe(w.punkte) }, String(w.punkte)), w.tipp ? `, ${w.tipp}` : ""), tabelle(w.pruefungen)))));
  }
  t.push(el("button", { class: "haupt", onclick: () => $("an").click() }, "Nächster Satz"));
  return t;
}
function verlauf() {
  const v = alleSaetze().sort((a, b) => a.zeit < b.zeit ? 1 : -1);
  $("s-verlauf").replaceChildren(el("h1", {}, "Verlauf"), ...(v.length ? [el("div", {}, ...v.slice(0, 200).map(e => el("div", { class: "eintrag" },
    el("strong", {}, e.uebung_name), el("b", { class: "zahl z " + stufe(e.punkte) }, e.punkte == null ? "–" : String(e.punkte)),
    el("span", { class: "leise" }, `${new Date(e.zeit).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}, ${e.anzahl} ${istBoxen(e.uebung) ? "Schläge" : "Wdh."}${e.gewicht ? `, ${zahl(e.gewicht)} kg` : ""}`), el("span"),
    el("button", { class: "klein", onclick: () => { $("s-ergebnis").replaceChildren(...ergebnis(e)); gehe("ergebnis"); } }, "Details"),
    el("button", { class: "klein", onclick: ev => { const k = ev.currentTarget; if (k.dataset.ja) { schreibe("hc-verlauf", alleSaetze().filter(x => x.id !== e.id)); verlauf(); } else { k.dataset.ja = 1; k.textContent = "Wirklich löschen?"; k.classList.add("s"); } } }, "Löschen"))))]
    : [el("p", { class: "leise" }, "Noch keine Sätze. Sobald du einen beendest, steht er hier.")]));
}
function gehe(s) {
  for (const x of ["training", "ergebnis", "verlauf", "mehr"]) zeige("s-" + x, x === s);
  document.querySelectorAll("nav button").forEach(b => b.dataset.s === s ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  if (s === "verlauf") verlauf(); if (s === "mehr") offlineStand();
  scrollTo(0, 0);
}
function zeigeUebung() { const u = uebung(); $("aufbau").textContent = u.aufbau; $("grenze").textContent = u.grenze; zeige("gewichtfeld", !u.boxen); }
const leseGewicht = () => { const g = parseFloat($("gewicht").value.replace(",", ".")); return !uebung().boxen && g > 0 && g < 500 ? Math.round(g * 100) / 100 : null; };

/* ---------- Bedienung ---------- */
let beschaeftigt = false;
async function tu(f) {
  if (beschaeftigt) return;
  beschaeftigt = true; $("an").disabled = $("videoknopf").disabled = true; fehler(""); merke(); tonFreischalten();
  try { await f(); } catch (e) { aufraeumen(); fehler(e.message); }
  finally { beschaeftigt = false; $("an").disabled = $("videoknopf").disabled = false; }
}
$("an").onclick = () => tu(async () => { gehe("training"); await ladeKi(); await kameraAn(); fps = 0; vorher = performance.now(); setze("bereit"); schleife(); wachHalten(); });
$("satz").onclick = () => {
  if (modus === "bereit") { tonFreischalten(); startGewicht = leseGewicht(); letzteSek = 0; ab = performance.now() + $("vorlauf").value * 1000; setze("countdown"); }
  else if (modus === "countdown") setze("bereit");
  else if (modus === "laeuft") beende("Kamera");
  else schliesse();
};
$("zurueck").onclick = () => schliesse();
$("wechseln").onclick = () => tu(async () => { $("seite").value = $("seite").value === "user" ? "environment" : "user"; merke(); await kameraAn(); schleife(); });
$("videoknopf").onclick = () => $("datei").click();
$("datei").onchange = () => {
  const f = $("datei").files[0]; $("datei").value = "";
  if (f) tu(async () => {
    await ladeKi();
    for (const e of [video, leinwand]) e.classList.remove("spiegel");
    videoUrl = URL.createObjectURL(f); video.src = videoUrl;
    video.onerror = () => schliesse("Dieses Video lässt sich nicht lesen. Versuche MP4 (H.264).");
    startGewicht = leseGewicht(); satz = new Satz(uebung()); setze("video"); wachHalten();
    video.onended = () => modus === "video" && beende("Video");
    schleife();
    await video.play().catch(() => { throw Error("Dieses Video lässt sich nicht abspielen. Versuche MP4 (H.264)."); });
    video.playbackRate = uebung().boxen ? .5 : 1;      // schnelle Schläge in halbem Tempo auswerten
  });
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden && (modus === "laeuft" || modus === "countdown")) schliesse(modus === "laeuft" ? "Der Satz wurde beendet, weil die App in den Hintergrund ging." : "");
  else if (!document.hidden && modus !== "aus") { wachHalten(); video.play().catch(() => {}); }
});
document.querySelectorAll("nav button").forEach(b => b.onclick = () => gehe(b.dataset.s));
$("sichern").onclick = async () => {
  const datei = new File([JSON.stringify(alleSaetze())], "verlauf.json", { type: "application/json" });
  if (/iPhone|iPad|Android/.test(navigator.userAgent) && navigator.canShare?.({ files: [datei] })) try { return await navigator.share({ files: [datei] }); } catch (e) { if (e.name === "AbortError") return; }
  const a = el("a", { href: URL.createObjectURL(datei), download: datei.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
};
$("holen").onclick = () => $("sicherung").click();
$("sicherung").onchange = async () => {
  const f = $("sicherung").files[0]; $("sicherung").value = ""; if (!f) return;
  try {
    const neu = JSON.parse(await f.text());
    if (!Array.isArray(neu) || !neu.every(e => e?.id && e.zeit && e.uebung_name && Array.isArray(e.wdh) && Array.isArray(e.fehler))) throw 0;
    const alt = alleSaetze(), ids = new Set(alt.map(e => e.id)), dazu = neu.filter(e => !ids.has(e.id));
    $("meldung").textContent = schreibe("hc-verlauf", [...alt, ...dazu]) ? `${dazu.length} Sätze übernommen.` : "Der Speicher ist voll, nichts übernommen.";
  } catch { $("meldung").textContent = "Diese Datei ist kein gesicherter Verlauf."; }
};

/* ---------- Start ---------- */
async function offlineStand() {
  let ok = false;
  try { ok = !!await (await caches.open("hc-modelle")).match(`./modell-${$("modell").value}`) && (await (await caches.open("hc-ki")).keys()).some(r => r.url.endsWith(".wasm")); } catch { /* kein Speicher */ }
  $("offline").textContent = ok ? "Offline bereit: Die KI liegt auf diesem Gerät." : "Noch nicht offline bereit. Öffne einmal die Kamera mit Internetverbindung.";
}
// Der Hintergrunddienst legt App und KI-Bibliothek fürs Offline-Training ab.
const dienstBereit = "serviceWorker" in navigator ? navigator.serviceWorker.register("sw.js").then(() => navigator.serviceWorker.controller || Promise.race([
  new Promise(r => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true })), new Promise(r => setTimeout(r, 4000))])).catch(() => {}) : null;
for (const [name, box] of [["Hanteln", false], ["Boxen", true]])
  $("uebung").append(el("optgroup", { label: name }, ...UEBUNGEN.filter(u => !!u.boxen === box).map(u => el("option", { value: u.id }, u.name))));
const alt = lies("hc-einstellungen", {});
for (const f of FELDER) if (alt[f] != null && ($(f).tagName !== "SELECT" || [...$(f).options].some(o => o.value === alt[f]))) $(f).value = alt[f];
for (const f of FELDER) $(f).addEventListener("change", merke);
$("uebung").addEventListener("change", zeigeUebung);
zeigeUebung(); gehe("training");
