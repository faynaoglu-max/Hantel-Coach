// Zählung und Bewertung. Gleiche Regeln wie in der PC-Version (koerper.py, uebungen.py, analyse.py).
// Grenzwerte anpassen: pr(id, Name, Messung, gut, schlecht, Abzug, Tipp, Einheit)
//   gut = bis hier kein Abzug, schlecht = ab hier voller Abzug. Es sind Richtwerte, keine Normen.

/* ---------- Körperpunkte zu Winkeln ---------- */
const SCHULTER = [11, 12], ELLBOGEN = [13, 14], HAND = [15, 16], HUEFTE = [23, 24];
const KNIE = [25, 26], KNOECHEL = [27, 28], FERSE = [29, 30], FUSS = [31, 32];
const TEILE = { Schultern: SCHULTER, Ellbogen: ELLBOGEN, "Hände": HAND, "Hüfte": HUEFTE, Knie: KNIE, "Füße": KNOECHEL };
export const MIN_SICHTBAR = 0.5;
const GRAD = 180 / Math.PI;

const abstand = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mitte = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
function winkel(a, b, c) {
  const v = [a[0] - b[0], a[1] - b[1]], w = [c[0] - b[0], c[1] - b[1]];
  const n = Math.hypot(...v) * Math.hypot(...w);
  return n < 1e-9 ? 180 : GRAD * Math.acos(Math.max(-1, Math.min(1, (v[0] * w[0] + v[1] * w[1]) / n)));
}
function abstandZumBein(hand, huefte, knie, knoechel) {
  for (const [o, u] of [[huefte, knie], [knie, knoechel]])
    if (o[1] <= hand[1] && hand[1] <= u[1] && u[1] > o[1])
      return Math.abs(hand[0] - (o[0] + (hand[1] - o[1]) / (u[1] - o[1]) * (u[0] - o[0])));
  return Math.abs(hand[0] - (hand[1] < huefte[1] ? huefte : knoechel)[0]);
}

function merkmale(p, sicht, t) {
  const summe = i => [SCHULTER, ELLBOGEN, HAND, HUEFTE, KNIE, KNOECHEL].reduce((s, k) => s + sicht[k[i]], 0);
  const s = summe(1) > summe(0) ? 1 : 0;      // von der Seite zählt die besser sichtbare Hälfte
  const sm = mitte(p[11], p[12]), hm = mitte(p[23], p[24]), rumpf = Math.max(abstand(sm, hm), 1e-6);
  const m = { t, rumpf };
  for (const [name, a, b, c] of [["ellbogen", SCHULTER, ELLBOGEN, HAND], ["knie", HUEFTE, KNIE, KNOECHEL],
    ["huefte", SCHULTER, HUEFTE, KNIE], ["oberarm", HUEFTE, SCHULTER, ELLBOGEN]]) {
    const lr = [0, 1].map(i => winkel(p[a[i]], p[b[i]], p[c[i]]));
    m[name + "_lr"] = lr; m[name] = lr[s]; m[name + "_m"] = (lr[0] + lr[1]) / 2;
  }
  m.neigung = GRAD * Math.atan2(sm[0] - hm[0], hm[1] - sm[1]);
  m.ansicht = abstand(p[11], p[12]) / rumpf;
  const sch = p[SCHULTER[s]], elb = p[ELLBOGEN[s]], hnd = p[HAND[s]];
  m.oberarm_senkrecht = GRAD * Math.atan2(Math.abs(elb[0] - sch[0]), sch[1] - elb[1]);
  m.unterarm_senkrecht = Math.max(...[0, 1].map(i =>
    GRAD * Math.atan2(Math.abs(p[HAND[i]][0] - p[ELLBOGEN[i]][0]), p[ELLBOGEN[i]][1] - p[HAND[i]][1])));
  m.hand_ueber_ellbogen = [0, 1].every(i => p[HAND[i]][1] < p[ELLBOGEN[i]][1]);
  m.hand_hoehe_lr = [0, 1].map(i => (p[SCHULTER[i]][1] - p[HAND[i]][1]) / rumpf);
  m.hand_sicht_lr = [0, 1].map(i => sicht[HAND[i]] >= MIN_SICHTBAR);
  m.ellbogen_oben = elb[1] < sch[1];
  m.hand_differenz = Math.abs(p[15][1] - p[16][1]) / rumpf;
  m.hand_bein = abstandZumBein(hnd, p[HUEFTE[s]], p[KNIE[s]], p[KNOECHEL[s]]) / rumpf;
  m.hand_hoch = hm[1] - hnd[1] + rumpf * (1 - Math.cos(m.neigung / GRAD));
  m.ferse = (p[FUSS[s]][1] - p[FERSE[s]][1]) / Math.max(abstand(p[KNIE[s]], p[KNOECHEL[s]]), 1e-6);
  return m;
}

function fehlendeTeile(p, sicht, breite, hoehe, noetig, beide) {
  return noetig.filter(name => {
    const ok = TEILE[name].map(i => sicht[i] >= MIN_SICHTBAR &&
      p[i][0] >= 0 && p[i][0] <= breite && p[i][1] >= 0 && p[i][1] <= hoehe);
    return !(beide ? ok.every(Boolean) : ok.some(Boolean));
  });
}

/* ---------- Übungen ---------- */
const pr = (id, name, messen, gut, schlecht, abzug, tipp, einheit = "°") =>
  ({ id, name, messen, gut, schlecht, abzug, tipp, einheit });
const tempo = (gut = 0.9, schlecht = 0.4) =>
  pr("tempo", "Absenken", w => w.absenkzeit, gut, schlecht, 15, "Langsamer absenken", "s");
const schwung = (gut = 8, schlecht = 22, abzug = 25, tipp = "Oberkörper ruhig halten, kein Schwung") =>
  pr("schwung", "Oberkörperbewegung", w => w.spanne("neigung"), gut, schlecht, abzug, tipp);
const ARM = ["Schultern", "Ellbogen", "Hände", "Hüfte"], BEIN = ["Schultern", "Hüfte", "Knie", "Füße"];
const RUECKEN = "Ein runder Rücken wird NICHT erkannt. Kontrolliere ihn selbst im Video.";
const RDL = [
  pr("tiefe", "Hüftwinkel unten", w => w.min("huefte"), 112, 140, 25, "Hüfte weiter nach hinten schieben"),
  pr("knie", "Kniebeugung", w => w.min("knie"), 135, 105, 25, "Knie weniger beugen, Bewegung aus der Hüfte"),
  pr("koerpernah", "Hantelabstand", w => w.perzentil("hand_bein", 90) * 100, 32, 60, 25, "Hanteln nah am Bein führen", "%"),
  pr("aufrichten", "Aufrichten", w => w.ende("huefte"), 158, 140, 10, "Oben ganz aufrichten"),
  tempo(1.0, 0.5),
];
// Gemessen wird das Handgelenk gegenüber der Schulter. Faust am Kinn heißt ungefähr Schulterhöhe (0 %).
const box = arm => [
  pr("deckung", "Andere Hand in Deckung", w => w.andereHand(arm), -15, -45, 25, "Andere Hand am Kinn lassen", "%"),
  pr("zurueck", "Hand zurück ans Kinn", w => w.handAmEnde(arm), -15, -45, 20, "Schlaghand zurück ans Kinn", "%"),
  pr("rueckzug", "Rückzug", w => w.rueckzeit, 0.5, 1.0, 15, "Hand schneller zurückziehen", "s"),
];
const BOX = "Ohne Hanteln schlagen und den Arm nicht ganz durchstrecken. ";
const QUER = "Boxstellung einnehmen und quer durchs Bild schlagen, nicht zur Kamera. Nach jedem Schlag kurz zurück in die Deckung.";

export const UEBUNGEN = [
  { id: "curl", name: "Bizeps- / Hammercurl", ansicht: "seite", start: 160, ziel: 55, winkel: m => m.ellbogen, noetig: ARM,
    pruefungen: [
      pr("hoehe", "Beugung oben", w => w.min("ellbogen"), 68, 100, 25, "Hantel weiter nach oben führen"),
      pr("strecken", "Streckung unten", w => w.ende("ellbogen"), 143, 112, 20, "Arm unten fast ganz strecken"),
      pr("ellbogen", "Ellbogen wandert", w => w.spanne("oberarm"), 20, 45, 25, "Ellbogen am Körper lassen"),
      schwung(), tempo()],
    aufbau: "Seitlich zur Kamera stehen, der trainierende Arm zeigt zur Kamera.",
    grenze: "Bewertet wird der Arm, der zur Kamera zeigt." },
  { id: "druecken", name: "Schulterdrücken", ansicht: "front", start: 80, ziel: 165, winkel: m => m.ellbogen_m, noetig: ARM,
    pruefungen: [
      pr("oben", "Streckung oben", w => w.max("ellbogen_m"), 155, 125, 25, "Oben weiter durchdrücken"),
      pr("unten", "Tiefe unten", w => w.ende("ellbogen_m"), 98, 125, 20, "Hanteln tiefer absenken"),
      pr("unterarm", "Unterarm schräg", w => w.mittelUnten("unterarm_senkrecht"), 20, 45, 20, "Hände senkrecht über den Ellbogen halten"),
      pr("gleich", "Seitenunterschied", w => w.perzentil("hand_differenz", 90) * 100, 14, 40, 20, "Beide Arme gleichmäßig drücken", "%"),
      schwung(5, 15, 15, "Nicht zur Seite ausweichen"), tempo()],
    haltung: m => m.hand_ueber_ellbogen, haltungTipp: "Hanteln auf Schulterhöhe bringen",
    aufbau: "Frontal zur Kamera, über dem Kopf Platz im Bild lassen.",
    grenze: "Ein Hohlkreuz ist von vorne nicht erkennbar." },
  { id: "seitheben", name: "Seitheben", ansicht: "front", start: 18, ziel: 85, winkel: m => m.oberarm_m, noetig: ARM,
    pruefungen: [
      pr("hoehe", "Armhöhe", w => w.max("oberarm_m"), 76, 50, 25, "Arme bis auf Schulterhöhe heben"),
      pr("zu_hoch", "Zu hoch", w => w.max("oberarm_m"), 105, 130, 20, "Nicht über Schulterhöhe heben"),
      pr("arm", "Armstreckung", w => w.mittelOben("ellbogen_m"), 138, 105, 20, "Arme nur leicht beugen"),
      pr("gleich", "Seitenunterschied", w => w.perzentilDiff("oberarm_lr", 90), 12, 32, 15, "Beide Arme gleich hoch heben"),
      schwung(5, 15, 20), tempo()],
    aufbau: "Frontal zur Kamera, beide Arme brauchen seitlich Platz im Bild.",
    grenze: "Hochgezogene Schultern werden nicht zuverlässig erkannt." },
  { id: "kniebeuge", name: "Goblet-Kniebeuge", ansicht: "seite", start: 168, ziel: 85, winkel: m => m.knie, noetig: BEIN, absenkenZuerst: true,
    pruefungen: [
      pr("tiefe", "Kniewinkel unten", w => w.min("knie"), 98, 130, 30, "Tiefer in die Hocke gehen"),
      pr("neigung", "Vorneigung", w => w.maxBetrag("neigung"), 45, 65, 25, "Brust aufrechter halten"),
      pr("ferse", "Ferse hebt ab", w => w.anstieg("ferse") * 100, 12, 30, 20, "Fersen am Boden lassen", "%"),
      pr("aufrichten", "Aufrichten", w => w.ende("knie"), 154, 135, 10, "Oben ganz aufrichten"), tempo()],
    aufbau: "Seitlich zur Kamera, vom Kopf bis zu den Füßen im Bild.",
    grenze: "Nach innen fallende Knie sind von der Seite nicht erkennbar." },
  { id: "rdl", name: "Rumänisches Kreuzheben", ansicht: "seite", start: 170, ziel: 95, winkel: m => m.huefte,
    noetig: [...BEIN, "Hände"], absenkenZuerst: true, pruefungen: RDL,
    aufbau: "Seitlich zur Kamera, vom Kopf bis zu den Füßen im Bild.", grenze: RUECKEN },
  { id: "rdl_shrug", name: "Rumänisches Kreuzheben + Schulterheben", ansicht: "seite", start: 170, ziel: 95, winkel: m => m.huefte,
    noetig: [...BEIN, "Ellbogen", "Hände"], absenkenZuerst: true, nachlauf: 3,
    pruefungen: [...RDL,
      pr("schulterhub", "Schulterheben", w => w.schulterhub(), 5, 2, 25, "Oben die Schultern höher ziehen", "%"),
      pr("arme", "Arme beim Heben", w => w.standMin("ellbogen"), 146, 118, 15, "Arme gestreckt lassen, nur die Schultern heben")],
    aufbau: "Seitlich zur Kamera, vom Kopf bis zu den Füßen im Bild. Erst ganz aufrichten, dann die Schultern heben und wieder senken.",
    grenze: RUECKEN + " Das Schulterheben ist eine kleine Bewegung und wird nur geschätzt." },
  { id: "rudern", name: "Vorgebeugtes Rudern", ansicht: "seite", start: 160, ziel: 80, winkel: m => m.ellbogen, noetig: [...ARM, "Knie"],
    pruefungen: [
      pr("zug", "Ellbogen zum Rumpf", w => w.min("oberarm"), 28, 55, 25, "Ellbogen weiter nach hinten ziehen"),
      pr("strecken", "Streckung unten", w => w.ende("ellbogen"), 143, 112, 15, "Arme unten strecken"),
      pr("neigung", "Vorneigung", w => w.minBetrag("neigung"), 38, 22, 20, "Oberkörper weiter vorbeugen"),
      schwung(10, 25, 25, "Oberkörper ruhig halten, nicht hochreißen"), tempo()],
    haltung: m => Math.abs(m.neigung) > 20, haltungTipp: "Oberkörper vorbeugen",
    aufbau: "Seitlich zur Kamera, der trainierende Arm zeigt zur Kamera.", grenze: RUECKEN },
  { id: "ausfallschritt", name: "Ausfallschritt", ansicht: "seite", start: 165, ziel: 95, winkel: m => m.knie_m, noetig: BEIN, absenkenZuerst: true,
    pruefungen: [
      pr("tiefe", "Kniewinkel unten", w => w.min("knie_m"), 108, 138, 30, "Tiefer absenken"),
      pr("neigung", "Vorneigung", w => w.maxBetrag("neigung"), 22, 45, 25, "Oberkörper aufrecht halten"),
      pr("aufrichten", "Aufrichten", w => w.ende("knie_m"), 150, 130, 10, "Oben ganz aufrichten"), tempo()],
    aufbau: "Seitlich zur Kamera, auch mit weitem Schritt ganz im Bild.",
    grenze: "Der Kniewinkel ist der Mittelwert beider Beine. Seitliches Wackeln ist nicht erkennbar." },
  { id: "trizeps", name: "Trizepsdrücken über Kopf", ansicht: "seite", start: 160, ziel: 70, winkel: m => m.ellbogen, noetig: ARM, absenkenZuerst: true,
    pruefungen: [
      pr("tiefe", "Beugung hinten", w => w.min("ellbogen"), 85, 115, 25, "Hantel tiefer hinter den Kopf senken"),
      pr("strecken", "Streckung oben", w => w.ende("ellbogen"), 143, 120, 25, "Arme oben strecken"),
      pr("oberarm", "Oberarm wandert", w => w.spanne("oberarm_senkrecht"), 18, 40, 25, "Oberarme ruhig neben dem Kopf halten"),
      schwung(8, 22, 25, "Rumpf ruhig halten, kein Hohlkreuz"), tempo()],
    haltung: m => m.ellbogen_oben, haltungTipp: "Hantel über den Kopf bringen",
    aufbau: "Seitlich zur Kamera, über dem Kopf Platz im Bild lassen.", grenze: "" },
  { id: "gerade", name: "Gerade (Jab / Cross)", ansicht: "seite", start: 70, ziel: 160, winkel: m => Math.max(...m.ellbogen_lr), noetig: ARM,
    boxen: true, ansichtGrenze: 0.62,
    pruefungen: [
      pr("streckung", "Armstreckung", w => w.maxArm("ellbogen_lr"), 145, 115, 25, "Schlag weiter ausfahren"),
      pr("hoehe", "Schlaghöhe", w => w.handAmGipfel("ellbogen_lr"), -12, -45, 15, "Auf Schulter- bis Kinnhöhe schlagen", "%"),
      schwung(14, 30, 20, "Nicht nach vorne fallen"), ...box("ellbogen_lr")],
    aufbau: QUER, grenze: BOX + "Hüftdrehung, Faust und ein ausscherender Ellbogen werden nicht bewertet." },
  { id: "haken", name: "Kopfhaken", ansicht: "front", start: 25, ziel: 80, winkel: m => Math.max(...m.oberarm_lr), noetig: ARM,
    boxen: true, ansichtGrenze: 0.35,
    pruefungen: [
      pr("ellbogen", "Ellbogenhöhe", w => w.maxArm("oberarm_lr"), 68, 45, 30, "Ellbogen auf Schulterhöhe heben"),
      schwung(10, 25, 15, "Nicht zur Seite kippen"), ...box("oberarm_lr")],
    aufbau: "In Boxstellung mit Blick zur Kamera stehen. Nach jedem Schlag zurück in die Deckung.",
    grenze: BOX + "Der Winkel im Ellbogen und die Hüftdrehung sind von vorne nicht messbar." },
  { id: "aufwaerts", name: "Aufwärtshaken", ansicht: "seite", start: 20, ziel: 75, winkel: m => Math.max(...m.oberarm_lr), noetig: ARM,
    boxen: true, ansichtGrenze: 0.62,
    pruefungen: [
      pr("hoehe", "Schlaghöhe", w => w.handAmGipfel("oberarm_lr"), 12, -15, 25, "Bis auf Kinnhöhe schlagen", "%"),
      pr("arm", "Arm gebeugt", w => w.armAmGipfel("oberarm_lr", "ellbogen_lr"), 118, 150, 20, "Arm gebeugt lassen"),
      schwung(14, 30, 15, "Nicht nach hinten lehnen"), ...box("oberarm_lr")],
    aufbau: QUER, grenze: BOX + "Hüftdrehung und Beinarbeit werden nicht bewertet." },
];

/* ---------- Wiederholungen ---------- */
const runde = x => { const f = Math.floor(x), r = x - f; return r > .5 || (r === .5 && f % 2) ? f + 1 : f; };
const eine = x => Math.round(x * 10) / 10;
const perzentil = (werte, q) => { const w = [...werte].sort((a, b) => a - b); return w[Math.min(w.length - 1, runde((w.length - 1) * q / 100))]; };
const median = werte => { const w = [...werte].sort((a, b) => a - b), h = w.length >> 1; return w.length % 2 ? w[h] : (w[h - 1] + w[h]) / 2; };
const kleinstes = w => w.reduce((a, b) => Math.min(a, b)), groesstes = w => w.reduce((a, b) => Math.max(a, b));

function hubverlauf(stand) {
  const ref = median(stand.map(b => b.rumpf));
  const roh = stand.map(b => (0.6 * b.hand_hoch + 0.4 * b.rumpf) / ref);
  const glatt = roh.map((_, i) => median(roh.slice(Math.max(0, i - 1), i + 2)));
  const basis = perzentil(glatt, 10);
  return glatt.map(g => g - basis);
}

class Wdh {
  constructor(bilder, absenkenZuerst, nach) {
    const ps = bilder.map(b => b.p), t = bilder.map(b => b.t), gipfel = groesstes(ps);
    const oben = ps.flatMap((p, i) => p >= gipfel - 0.08 ? [i] : []), o0 = oben[0], o1 = oben.at(-1);
    const vor = ps.slice(0, o0 + 1), rest = ps.slice(o1), vorMin = kleinstes(vor), restMin = kleinstes(rest);
    const anfang = vor.findLastIndex(p => p <= vorMin + 0.08), schluss = o1 + rest.findIndex(p => p <= restMin + 0.08);
    this.bilder = bilder; this.gipfel = gipfel; this.gipfelBild = bilder[ps.indexOf(gipfel)];
    this.rueckzeit = t[schluss] - t[o1];
    this.absenkzeit = absenkenZuerst ? t[o0] - t[anfang] : this.rueckzeit;
    this.dauer = t.at(-1) - t[0];
    this.stand = [...bilder.slice(o1).filter(b => b.p <= restMin + 0.1), ...nach];
  }
  werte(k) { return this.bilder.map(b => b[k]); }
  perzentil(k, q) { return perzentil(this.werte(k), q); }
  min(k) { return this.perzentil(k, 3); }
  max(k) { return this.perzentil(k, 97); }
  spanne(k) { return this.max(k) - this.min(k); }
  maxBetrag(k) { return perzentil(this.werte(k).map(Math.abs), 97); }
  minBetrag(k) { return perzentil(this.werte(k).map(Math.abs), 3); }
  ende(k) { return median(this.werte(k).slice(-2)); }
  perzentilDiff(k, q) { return perzentil(this.werte(k).map(([a, b]) => Math.abs(a - b)), q); }
  anstieg(k) { return this.perzentil(k, 95) - median(this.werte(k).slice(0, 3)); }
  standMin(k) { return perzentil(this.stand.map(b => b[k]), 5); }
  schulterhub() { return groesstes(hubverlauf(this.stand)) * 100; }
  mittelOben(k) { return median(this.bilder.filter(b => b.p >= this.gipfel * 0.7).map(b => b[k])); }
  mittelUnten(k) { return median(this.bilder.filter(b => b.p <= this.gipfel * 0.5).map(b => b[k])); }
  arm(k) { const [a, b] = this.gipfelBild[k]; return a >= b ? 0 : 1; }
  maxArm(k) { const i = this.arm(k); return groesstes(this.bilder.map(b => b[k][i])); }
  armAmGipfel(arm, k) { return this.gipfelBild[k][this.arm(arm)]; }
  handAmGipfel(arm) { return this.armAmGipfel(arm, "hand_hoehe_lr") * 100; }
  handAmEnde(arm) { const i = this.arm(arm); return median(this.bilder.slice(-2).map(b => b.hand_hoehe_lr[i])) * 100; }
  andereHand(arm) {                      // null: Hand verdeckt, Prüfung entfällt
    const i = 1 - this.arm(arm), nah = this.bilder.filter(b => b.p >= this.gipfel - 0.3 && b.hand_sicht_lr[i]);
    return nah.length ? median(nah.map(b => b.hand_hoehe_lr[i])) * 100 : null;
  }
}

function bewerte(uebung, wdh) {
  let punkte = 100;
  const pruefungen = [];
  for (const q of uebung.pruefungen) {
    const wert = q.messen(wdh);
    if (wert === null) continue;
    const abzug = Math.max(0, Math.min(1, (wert - q.gut) / (q.schlecht - q.gut))) * q.abzug;
    punkte -= abzug;
    pruefungen.push({ id: q.id, name: q.name, wert: eine(wert), einheit: q.einheit, gut: q.gut,
      richtung: q.schlecht > q.gut ? "max" : "min", abzug: runde(abzug), tipp: q.tipp });
  }
  return [Math.max(0, runde(punkte)), pruefungen];
}

export class Satz {
  constructor(uebung) {
    Object.assign(this, { uebung, wdh: [], hinweis: "", p: 0, glatt: null, letzteT: null });
    this.neu();
  }
  neu() { Object.assign(this, { phase: "ruhe", puffer: [], tief: null, hoch: null, nach: [] }); }

  /** punkte: 33 x [x, y] in Pixeln oder null, sicht: 33 Werte 0..1, t in Sekunden */
  bild(punkte, sicht, breite, hoehe, t) {
    const u = this.uebung;
    if (this.letzteT !== null && t - this.letzteT > 0.7) { this.neu(); this.glatt = null; }
    if (!punkte) { this.hinweis = "Keine Person erkannt"; return null; }
    const fehlt = fehlendeTeile(punkte, sicht, breite, hoehe, u.noetig, u.ansicht === "front");
    if (fehlt.length) { this.hinweis = "Nicht gut im Bild: " + fehlt.join(", "); return null; }
    const dt = this.letzteT === null ? 0 : t - this.letzteT;
    this.letzteT = t;
    const a = dt > 0 ? dt / (dt + (u.boxen ? 0.015 : 0.05)) : 1;
    this.glatt = this.glatt ? this.glatt.map(([x, y], i) => [x + a * (punkte[i][0] - x), y + a * (punkte[i][1] - y)])
      : punkte.map(q => [...q]);
    const m = merkmale(this.glatt, sicht, t);
    m.ansichtOk = u.ansicht === "front" ? m.ansicht >= (u.ansichtGrenze ?? 0.55) : m.ansicht <= (u.ansichtGrenze ?? 0.40);
    this.hinweis = m.ansichtOk ? "" : `Dreh dich ${u.ansicht === "front" ? "frontal" : "seitlich"} zur Kamera`;
    if (u.haltung && !u.haltung(m)) {
      this.hinweis = u.haltungTipp; this.p = 0;
      return this.ende();
    }
    m.p = (u.winkel(m) - u.start) / (u.ziel - u.start);
    this.p = Math.max(0, Math.min(1, m.p));
    return this.phase === "nachlauf" ? this.nachlauf(m) : this.zaehlen(m);
  }

  weiterMit(rest) {
    const fertig = this.abschluss();
    this.neu();
    this.puffer = rest; this.tief = kleinstes(rest.map(b => b.p));
    return fertig;
  }

  nachlauf(m) {                          // wartet im Stand auf das Schulterheben
    this.umkehr = Math.min(this.umkehr, m.p);
    const weiter = m.p > this.umkehr + 0.15;
    if (!weiter) {
      this.nach.push(m);
      const hub = hubverlauf(this.nach), max = groesstes(hub);
      if (!(max >= 0.05 && hub.at(-1) < 0.3 * max) && m.t - this.umkehrT < this.uebung.nachlauf) return null;
    }
    return this.weiterMit(weiter ? [...this.nach.slice(-4), m] : [m]);
  }

  zaehlen(m) {
    const p = m.p;
    this.puffer.push(m);
    if (this.phase === "ruhe") {
      if (this.tief === null || p <= this.tief) this.tief = p;
      if (p <= this.tief + 0.05) this.puffer = this.puffer.slice(-4);
      if (p > this.tief + 0.25) { this.phase = "hin"; this.hoch = p; }
    } else if (this.phase === "hin") {
      this.hoch = Math.max(this.hoch, p);
      if (p < this.hoch - 0.25) { this.phase = "zurueck"; this.umkehr = p; this.umkehrT = m.t; }
    }
    if (this.phase === "zurueck") {
      if (p < this.umkehr - 0.02) { this.umkehr = p; this.umkehrT = m.t; }
      const wiederHoch = p > this.umkehr + 0.15, steht = m.t - this.umkehrT > (this.uebung.boxen ? 0.2 : 0.5);
      if (p <= 0.02 || steht || wiederHoch) {
        if (this.uebung.nachlauf && !wiederHoch) { this.phase = "nachlauf"; this.umkehrT = m.t; return null; }
        let rest = [m];
        if (wiederHoch) {
          const i = this.puffer.findIndex(b => b.t === this.umkehrT);
          rest = this.puffer.slice(i); this.puffer = this.puffer.slice(0, i + 1);
        }
        return this.weiterMit(rest);
      }
    }
    if (this.puffer.length && m.t - this.puffer[0].t > 15) this.neu();
    return null;
  }

  abschluss() {
    const b = this.puffer, schnell = this.uebung.boxen, ps = b.map(x => x.p);
    if (b.length < (schnell ? 4 : 6)) return null;
    if (groesstes(ps) - kleinstes(ps) < 0.4 || b.at(-1).t - b[0].t < (schnell ? 0.15 : 0.4)) return null;
    const w = new Wdh(b, this.uebung.absenkenZuerst, this.nach), [punkte, pruefungen] = bewerte(this.uebung, w);
    const r = { nr: this.wdh.length + 1, dauer: eine(w.dauer), t: Math.round(b.at(-1).t * 100) / 100 };
    if (b.filter(x => x.ansichtOk).length >= 0.6 * b.length) {
      const fehler = pruefungen.filter(x => x.abzug >= 3).sort((x, y) => y.abzug - x.abzug);
      Object.assign(r, { punkte, pruefungen, tipp: fehler[0]?.tipp ?? "" });
    } else Object.assign(r, { punkte: null, pruefungen: [], tipp: "Kamerawinkel passt nicht, nicht bewertet" });
    this.wdh.push(r);
    return r;
  }

  ende() {
    const fertig = this.phase === "zurueck" || this.phase === "nachlauf" ? this.abschluss() : null;
    this.neu();
    return fertig;
  }

  zusammenfassung() {
    const bewertet = this.wdh.filter(w => w.punkte !== null), haeufig = {};
    for (const w of bewertet) for (const x of w.pruefungen) if (x.abzug >= 3) {
      const e = haeufig[x.id] ??= { tipp: x.tipp, name: x.name, anzahl: 0, abzug: 0 };
      e.anzahl++; e.abzug += x.abzug;
    }
    return { uebung: this.uebung.id, uebung_name: this.uebung.name, anzahl: this.wdh.length, bewertet: bewertet.length,
      punkte: bewertet.length ? runde(bewertet.reduce((s, w) => s + w.punkte, 0) / bewertet.length) : null,
      fehler: Object.values(haeufig).sort((a, b) => b.abzug - a.abzug), wdh: this.wdh };
  }
}
