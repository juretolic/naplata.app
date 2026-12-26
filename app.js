import { html, render, useState, useEffect, useRef } from "./preact-htm.js";
import * as L from "./logika.js";

// ── Postavke koje se lako mijenjaju ───────────────────────────
const LOKACIJE = ["Kod kuće", "Pavić"];
const STRANE = ["Strana 1", "Strana 2"];
// Smjer koji piše sitno ispod strane
const SMJER = {
  "Kod kuće": { "Strana 1": "Grude - Ljubuški", "Strana 2": "Ljubuški - Grude" },
  "Pavić": { "Strana 1": "Stadion - Džajić", "Strana 2": "Džajić - Stadion" },
};
const PERIODI = [1, 2, 3, 6, 12];
const KOPIJA_SVAKIH = 30; // dana

const KLJUC = "billboard-data-v2";
const PRAZNO = { clients: [], log: [] };
const MJESECI = ["siječanj", "veljača", "ožujak", "travanj", "svibanj", "lipanj", "srpanj", "kolovoz", "rujan", "listopad", "studeni", "prosinac"];

// Pregled unutar Claudea: probni podaci, bez slanja kopije.
const PROBA = /claude/.test(location.hostname) || !!window.claude || location.hash === "#proba";

// ── Spremanje u telefon ───────────────────────────────────────
function ucitaj() {
  let t = null;
  try { t = localStorage.getItem(KLJUC); } catch { return { s: PROBA ? probni() : PRAZNO, proba: PROBA }; }
  if (!t) return { s: PROBA ? probni() : PRAZNO, proba: PROBA };
  try {
    const p = JSON.parse(t);
    if (L.ispravnaKopija(p)) return { s: p, proba: !!p.proba };
  } catch {}
  try { localStorage.setItem(KLJUC + "-osteceno", t); } catch {}
  return { s: PRAZNO, greska: "Spremljeni podaci se ne mogu pročitati. Vrati zadnju sigurnosnu kopiju." };
}
function probni() {
  const d = L.danas(), z = (o) => ({ id: L.id(), location: "Kod kuće", side: "Strana 1", price: 300, periodMonths: 1, payMode: "unaprijed", ...o, anchorDay: L.izISO(o.nextDue).getDate() });
  const k = (name, note, ...rentals) => ({ id: L.id(), name, note, active: true, rentals });
  let s = { ...PRAZNO, proba: true, lastBackup: d, clients: [
    k("Pekara Klas", "Dogovoren popust ako uzmu cijelu godinu.", z({ nextDue: L.plusMjeseci(L.plusDana(d, -12), -1) })),
    k("Stolarija Hrast", "", z({ side: "Strana 2", price: 250, payMode: "unazad", nextDue: d })),
    k("Auto servis Brzi", "", z({ location: "Pavić", price: 350, nextDue: L.plusDana(d, 4) }), z({ side: "", price: 900, periodMonths: 3, nextDue: L.plusDana(d, 47) })),
    k("Cvjećarna Iris", "", z({ location: "Pavić", side: "Strana 2", nextDue: L.plusDana(d, 19) })),
  ] };
  for (const c of s.clients) for (const r of c.rentals) for (let i = 5; i > 0; i--) {
    const p = L.plusMjeseci(r.nextDue, -i * r.periodMonths);
    if (p <= d) s.log.push({ id: L.id(), ts: +L.izISO(p), type: "stara", clientId: c.id, clientName: c.name, rentalId: r.id, rentalDesc: L.opis(r), date: p, amount: r.price });
  }
  return s;
}

// ── Sitni dijelovi ────────────────────────────────────────────
const I = {
  plus: "M12 5v14M5 12h14", minus: "M5 12h14", lijevo: "M15 5l-7 7 7 7", desno: "M9 5l7 7-7 7", kvaka: "M5 13l5 5 9-11",
  naplata: "M3 4h18v10H3zM7 14v7M17 14v7", povijest: "M12 7v5l3 2M12 3a9 9 0 1 0 .01 0", prihodi: "M5 20v-7M12 20V5M19 20v-11",
};
const Ikona = ({ i }) => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d=${I[i]} /></svg>`;
const Smjer = ({ z }) => { const t = SMJER[z.location]?.[z.side]; return t ? html`<small class="smjer">${t}</small>` : null; };
const Izbor = ({ opcije, v, na, ime }) => html`<div class="izbor" role="group" aria-label=${ime}>
  ${opcije.map(([k, t, sitno]) => html`<button type="button" key=${k} aria-pressed=${v === k ? "true" : "false"} onClick=${() => na(k)}>${t}${sitno && html`<small>${sitno}</small>`}</button>`)}</div>`;
const Natrag = ({ na }) => html`<button class="natrag" onClick=${na}><${Ikona} i="lijevo" />Natrag</button>`;
const KadPlaceno = ({ v, na }) => {
  const d = L.danas(), j = L.plusDana(d, -1);
  const [drugi, setDrugi] = useState(v !== d && v !== j);
  return html`<div class="oznaka">Kad je platio?</div>
    <${Izbor} ime="Kad je platio" v=${drugi ? "x" : v} opcije=${[[d, "Danas"], [j, "Jučer"], ["x", "Drugi dan"]]}
      na=${(k) => { setDrugi(k === "x"); if (k !== "x") na(k); }} />
    ${drugi && html`<input type="date" aria-label="Datum uplate" value=${v} max=${d} onInput=${(e) => na(e.target.value)} />`}`;
};

// ── Aplikacija ────────────────────────────────────────────────
const pocetak = ucitaj();

function App() {
  const [s, setS] = useState(pocetak.s);
  const [proba, setProba] = useState(!!pocetak.proba);
  const [tab, setTab] = useState("naplata");
  const [ekran, setEkran] = useState(null); // { vrsta, kid, zid }
  const [toast, setToast] = useState(null);
  const [greska, setGreska] = useState(pocetak.greska || "");
  const [, osvjezi] = useState(0);
  const guran = useRef(false);

  // Kad se aplikacija vrati na ekran drugi dan, statusi se preračunaju
  useEffect(() => {
    const f = () => osvjezi((n) => n + 1);
    document.addEventListener("visibilitychange", f);
    const t = setInterval(f, 60000);
    return () => { document.removeEventListener("visibilitychange", f); clearInterval(t); };
  }, []);
  // Tipka "natrag" na telefonu zatvara otvoreni ekran, a ne aplikaciju
  useEffect(() => {
    const f = () => { guran.current = false; setEkran(null); };
    addEventListener("popstate", f);
    return () => removeEventListener("popstate", f);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 9000);
    return () => clearTimeout(t);
  }, [toast]);

  const otvori = (e) => {
    if (!guran.current) { try { history.pushState({ n: 1 }, ""); guran.current = true; } catch {} }
    setEkran(e); scrollTo(0, 0);
  };
  const zatvori = () => {
    setEkran(null); scrollTo(0, 0);
    if (guran.current) { guran.current = false; try { history.back(); } catch {} }
  };
  const spremi = (novo, poruka, bezVracanja) => {
    const prije = s;
    try { localStorage.setItem(KLJUC, JSON.stringify(novo)); setGreska(""); }
    catch { setGreska("Telefon nije spremio promjenu. Oslobodi malo memorije pa pokušaj opet."); if (!PROBA) return false; }
    setS(novo);
    if (poruka) setToast({ poruka, vrati: bezVracanja ? null : () => { spremi(prije, "Vraćeno kako je bilo.", true); } });
    return true;
  };

  const kl = ekran?.kid && s.clients.find((k) => k.id === ekran.kid);
  const vrsta = ekran && (!ekran.kid || kl) ? ekran.vrsta : null;
  const zajednicko = { s, kl, ekran, otvori, zatvori, spremi };

  return html`
    <main class="okvir">
      ${proba && html`<div class="proba"><span>Ovo su izmišljeni klijenti za probu.</span>
        <button onClick=${() => { spremi(PRAZNO, null); setProba(false); zatvori(); }}>Isprazni</button></div>`}
      ${greska && html`<p class="greska" role="alert" style="margin:0 0 16px">${greska}</p>`}
      ${vrsta === "uplata" ? html`<${Uplata} key=${ekran.zid} ...${zajednicko} />`
      : vrsta === "stara" ? html`<${StaraUplata} ...${zajednicko} />`
      : vrsta === "klijent" ? html`<${Klijent} ...${zajednicko} />`
      : vrsta === "uredi" ? html`<${Uredi} key=${ekran.kid || "novi"} ...${zajednicko} />`
      : vrsta === "zapis" ? html`<${Zapis} ...${zajednicko} />`
      : vrsta === "kopija" ? html`<${Kopija} ...${zajednicko} />`
      : tab === "naplata" ? html`<${Naplata} ...${zajednicko} />`
      : tab === "povijest" ? html`<${Povijest} ...${zajednicko} />`
      : html`<${Prihodi} ...${zajednicko} />`}
    </main>
    ${toast && html`<div class="toast" role="status"><span>${toast.poruka}</span>
      ${toast.vrati && html`<button onClick=${toast.vrati}>Vrati</button>`}</div>`}
    ${!vrsta && html`<nav class="traka"><div>
      ${[["naplata", "Naplata"], ["povijest", "Povijest"], ["prihodi", "Prihodi"]].map(([k, t]) => html`
        <button key=${k} aria-current=${tab === k ? "page" : null} onClick=${() => { setTab(k); scrollTo(0, 0); }}><${Ikona} i=${k} />${t}</button>`)}
    </div></nav>`}`;
}

// ── Glavni ekran ──────────────────────────────────────────────
function Naplata({ s, otvori }) {
  const svi = s.clients.filter((k) => k.active)
    .flatMap((k) => k.rentals.map((z) => ({ k, z, st: L.status(z) }))).sort((a, b) => a.st.d - b.st.d);
  const po = (...v) => svi.filter((x) => v.includes(x.st.vrsta));
  const duzni = po("kasni", "danas"), uskoro = po("uskoro"), uredni = po("uredno");
  const pauza = s.clients.filter((k) => !k.active);
  const ukupno = duzni.reduce((a, x) => a + x.st.duguje, 0);
  const ljudi = new Set(duzni.map((x) => x.k.id)).size;
  const bezKopije = s.log.length > 0 && (!s.lastBackup || L.danaDo(s.lastBackup) <= -KOPIJA_SVAKIH);

  const kartica = ({ k, z, st }) => html`<section class="kartica ${st.vrsta}" key=${z.id}>
    <div class="stanje"><span>${st.naslov}</span><span class="broj">${L.km(st.duguje || z.price)}</span></div>
    <button class="tko" onClick=${() => otvori({ vrsta: "klijent", kid: k.id })}><b>${k.name}</b>
      <span class="sitno">${L.opis(z)}<${Smjer} z=${z} />${!SMJER[z.location]?.[z.side] && html`<br />`}${st.pod}${st.rata > 1 ? `, duguje ${st.rata} ${L.rijec(st.rata, "ratu", "rate", "rata")}` : ""}</span></button>
    <button class="g zelen" onClick=${() => otvori({ vrsta: "uplata", kid: k.id, zid: z.id })}><${Ikona} i="kvaka" />Uplatio je</button>
  </section>`;

  return html`
    <div class="ploca">
      ${!s.clients.length ? html`<b class="rijeci">Još nema klijenata</b><span>Dodaj prvog i upiši do kad je platio.</span>`
      : duzni.length ? html`<span>Treba naplatiti</span><b class="broj">${L.km(ukupno)}</b><span>od ${ljudi} ${L.rijec(ljudi, "klijenta", "klijenta", "klijenata")}</span>`
      : html`<b class="rijeci">Sve je naplaćeno</b>${svi[0] && html`<span>Iduća uplata: ${svi[0].k.name}, ${L.datum(svi[0].z.nextDue)}</span>`}`}
    </div>

    ${bezKopije && html`<div class="obavijest"><b>Spremi kopiju podataka</b><p class="sitno">Ako se telefon izgubi ili pokvari, bez kopije se sve gubi.</p>
      <button class="g plav" onClick=${() => otvori({ vrsta: "kopija" })}>Spremi kopiju</button></div>`}

    ${duzni.length > 0 && html`<h2>Treba uplatiti</h2>${duzni.map(kartica)}`}
    ${uskoro.length > 0 && html`<h2>Uskoro</h2>${uskoro.map(kartica)}`}
    ${uredni.length > 0 && html`<h2>Uredno</h2><div class="lista">${uredni.map(({ k, z }) => html`
      <button class="red" key=${z.id} onClick=${() => otvori({ vrsta: "klijent", kid: k.id })}>
        <span><b>${k.name}</b><span class="sitno">${L.opis(z)}<${Smjer} z=${z} /></span></span>
        <span class="desno"><span class="sitno">${z.payMode === "unazad" ? "plaća" : "plaćeno do"}</span><b class="broj">${L.datum(z.nextDue)}</b></span></button>`)}</div>`}
    ${pauza.length > 0 && html`<h2>Pauzirani</h2><div class="lista">${pauza.map((k) => html`
      <button class="red pauza" key=${k.id} onClick=${() => otvori({ vrsta: "klijent", kid: k.id })}><b>${k.name}</b><${Ikona} i="desno" /></button>`)}</div>`}

    <div class="kraj"><button class="g plav" onClick=${() => otvori({ vrsta: "uredi" })}><${Ikona} i="plus" />Dodaj klijenta</button>
      <button class="g" onClick=${() => otvori({ vrsta: "kopija" })}>Sigurnosna kopija</button></div>`;
}

// ── Upis uplate ───────────────────────────────────────────────
function Uplata({ s, kl, ekran, zatvori, spremi }) {
  const z = kl.rentals.find((r) => r.id === ekran.zid);
  const [date, setDate] = useState(L.danas());
  const [rata, setRata] = useState(1);
  const [iznos, setIznos] = useState(String(z.price).replace(".", ","));
  const [greska, setGreska] = useState("");
  const novo = L.plusMjeseci(z.nextDue, rata * z.periodMonths, z.anchorDay);
  const broj = L.uBroj(iznos), treba = rata * z.price;
  const promijeni = (n) => { setRata(n); setIznos(String(n * z.price).replace(".", ",")); };
  const potvrdi = () => {
    if (!date || date > L.danas()) return setGreska("Izaberi dan kad je platio. Ne može biti u budućnosti.");
    if (!(broj > 0)) return setGreska("Upiši iznos, na primjer 300.");
    if (spremi(L.uplata(s, kl.id, z.id, { date, amount: broj, rata }), `Upisano: ${kl.name}, ${L.km(broj)}`)) zatvori();
  };
  return html`<${Natrag} na=${zatvori} /><h1>${kl.name}</h1><p class="sitno">${L.opis(z)}, ${L.km(z.price)} za ${L.zaMjeseci(z.periodMonths)}<${Smjer} z=${z} /></p>
    <${KadPlaceno} v=${date} na=${setDate} />
    <div class="oznaka">Za koliko je platio?</div>
    <div class="koliko"><button aria-label="Manje" disabled=${rata < 2} onClick=${() => promijeni(rata - 1)}><${Ikona} i="minus" /></button>
      <span aria-live="polite">${L.zaMjeseci(rata * z.periodMonths)}</span>
      <button aria-label="Više" disabled=${rata > 23} onClick=${() => promijeni(rata + 1)}><${Ikona} i="plus" /></button></div>
    <label for="iznos">Iznos (KM)</label>
    <input id="iznos" inputmode="decimal" value=${iznos} onInput=${(e) => setIznos(e.target.value)} />
    ${broj > 0 && broj < treba && html`<p class="pomoc crveno">To je ${L.km(treba - broj)} manje od dogovora. Datum se svejedno pomiče.</p>`}
    <div class="rez">Poslije ovoga:<b>${z.payMode === "unazad" ? "iduća uplata" : "plaćeno do"} ${L.datum(novo)}</b></div>
    ${greska && html`<p class="greska" role="alert" style="margin-bottom:14px">${greska}</p>`}
    <button class="g zelen" onClick=${potvrdi}><${Ikona} i="kvaka" />Upiši uplatu${broj > 0 ? ` ${L.km(broj)}` : ""}</button>
    <button class="g" onClick=${zatvori}>Odustani</button>`;
}

function StaraUplata({ s, kl, zatvori, spremi }) {
  const [zid, setZid] = useState(kl.rentals[0].id);
  const z = kl.rentals.find((r) => r.id === zid);
  const [date, setDate] = useState("");
  const [iznos, setIznos] = useState(String(z.price).replace(".", ","));
  const [greska, setGreska] = useState("");
  const upisi = () => {
    const broj = L.uBroj(iznos);
    if (!date || date > L.danas()) return setGreska("Izaberi dan kad je platio. Ne može biti u budućnosti.");
    if (!(broj > 0)) return setGreska("Upiši iznos, na primjer 300.");
    if (spremi(L.staraUplata(s, kl.id, zid, { date, amount: broj }), `Upisano: ${L.datum(date)}, ${L.km(broj)}`)) { setGreska(""); setDate(""); }
  };
  return html`<${Natrag} na=${zatvori} /><h1>Stara uplata</h1>
    <p class="sitno">${kl.name}. Ide samo u povijest i prihode, a datum iduće uplate ostaje isti.</p>
    ${kl.rentals.length > 1 && html`<div class="oznaka">Za koji billboard?</div>
      <${Izbor} ime="Billboard" v=${zid} opcije=${kl.rentals.map((r) => [r.id, L.opis(r)])}
        na=${(k) => { setZid(k); setIznos(String(kl.rentals.find((r) => r.id === k).price).replace(".", ",")); }} />`}
    <label for="sdat">Datum uplate</label><input id="sdat" type="date" max=${L.danas()} value=${date} onInput=${(e) => setDate(e.target.value)} />
    <label for="siz">Iznos (KM)</label><input id="siz" inputmode="decimal" value=${iznos} onInput=${(e) => setIznos(e.target.value)} />
    ${greska && html`<p class="greska" role="alert">${greska}</p>`}
    <div class="kraj"><button class="g zelen" onClick=${upisi}>Upiši staru uplatu</button><button class="g" onClick=${zatvori}>Gotovo</button></div>`;
}

// ── Jedan klijent ─────────────────────────────────────────────
function Klijent({ s, kl, otvori, zatvori, spremi }) {
  const [brisi, setBrisi] = useState(false);
  const uplate = s.log.filter((e) => e.clientId === kl.id && L.jeUplata(e)).sort((a, b) => (a.date < b.date ? 1 : -1));
  return html`<${Natrag} na=${zatvori} /><h1>${kl.name}</h1>
    ${!kl.active && html`<p class="sitno">Suradnja je pauzirana.</p>`}
    ${kl.note && html`<p class="biljeska">${kl.note}</p>`}
    ${kl.rentals.map((z) => { const st = L.status(z); return html`<section class="kartica ${kl.active ? st.vrsta : ""}" key=${z.id}>
      ${kl.active && st.vrsta !== "uredno" && html`<div class="stanje"><span>${st.naslov}</span><span class="broj">${L.km(st.duguje || z.price)}</span></div>`}
      <div class="tko"><b>${L.opis(z)}</b><span class="sitno"><${Smjer} z=${z} />${L.km(z.price)} za ${L.zaMjeseci(z.periodMonths)}, plaća ${z.payMode === "unazad" ? "na kraju" : "unaprijed"}${kl.active ? html`<br />${st.pod}` : ""}</span></div>
      ${kl.active ? html`<button class="g zelen" onClick=${() => otvori({ vrsta: "uplata", kid: kl.id, zid: z.id })}><${Ikona} i="kvaka" />Uplatio je</button>` : html`<div style="height:12px"></div>`}
    </section>`; })}
    <div class="kraj">
      ${!kl.active && html`<button class="g plav" onClick=${() => otvori({ vrsta: "uredi", kid: kl.id, nastavi: true })}>Nastavi suradnju</button>`}
      <button class="g" onClick=${() => otvori({ vrsta: "uredi", kid: kl.id })}>Promijeni podatke</button>
      <button class="g" onClick=${() => otvori({ vrsta: "stara", kid: kl.id })}>Upiši staru uplatu</button>
      ${kl.active && html`<button class="g" onClick=${() => { if (spremi(L.pauziraj(s, kl.id), `${kl.name} je na pauzi.`)) zatvori(); }}>Pauziraj suradnju</button>`}
    </div>
    ${uplate.length > 0 && html`<h2>Uplate</h2><div class="lista">${uplate.map((e) => html`<${RedUplate} key=${e.id} e=${e} otvori=${otvori} bezImena />`)}</div>`}
    <div class="kraj">${!brisi ? html`<button class="ukloni" onClick=${() => setBrisi(true)}>Obriši klijenta</button>`
      : html`<p style="font-weight:700;margin-bottom:10px">Obrisati ${kl.name}? Njegove uplate ostaju u povijesti i prihodima.</p>
        <button class="g crven" onClick=${() => { if (spremi(L.obrisi(s, kl.id), `${kl.name} je obrisan.`)) zatvori(); }}>Da, obriši</button>
        <button class="g" onClick=${() => setBrisi(false)}>Ne, ostavi</button>`}</div>`;
}

const RedUplate = ({ e, otvori, bezImena }) => html`<button class="red" onClick=${() => otvori({ vrsta: "zapis", eid: e.id })}>
  <span><b>${bezImena ? L.datum(e.date) : e.clientName}</b><span class="sitno">${bezImena ? e.rentalDesc : `${L.datum(e.date)} ${e.rentalDesc}`}</span></span>
  <span class="desno"><b class="broj">${L.km(e.amount)}</b></span></button>`;

function Zapis({ s, ekran, zatvori, spremi }) {
  const e = s.log.find((x) => x.id === ekran.eid);
  if (!e) return html`<${Natrag} na=${zatvori} /><h1>Uplata je obrisana</h1>`;
  const vraca = L.mozeVratitiDatum(s, e);
  return html`<${Natrag} na=${zatvori} /><h1>${e.clientName}</h1><p class="sitno">${e.rentalDesc}</p>
    <div class="rez">${L.datum(e.date)}<b>${L.km(e.amount)}${e.months ? ` za ${L.zaMjeseci(e.months)}` : ""}</b></div>
    <p>${vraca ? `Ako je ovo greška, uplata se briše i datum se vraća na ${L.datum(e.prevDue)}`
      : e.type === "stara" ? "Ako je ovo greška, uplata se briše iz povijesti i prihoda."
      : "Ovo nije zadnja uplata, pa se briše samo iz povijesti i prihoda. Datum iduće uplate ostaje isti."}</p>
    <div class="kraj"><button class="g crven" onClick=${() => { if (spremi(L.ponistiUplatu(s, e.id), "Uplata je obrisana.")) zatvori(); }}>Obriši ovu uplatu</button>
    <button class="g" onClick=${zatvori}>Ostavi</button></div>`;
}

// ── Novi klijent / promjena podataka ──────────────────────────
const noviZakup = () => ({ id: L.id(), location: LOKACIJE[0], side: STRANE[0], price: "", periodMonths: 1, payMode: "unaprijed", nextDue: "", anchorDay: 1 });
function Uredi({ s, kl, ekran, zatvori, spremi }) {
  const [ime, setIme] = useState(kl?.name || "");
  const [bilj, setBilj] = useState(kl?.note || "");
  const [imaBilj, setImaBilj] = useState(!!kl?.note);
  const [zak, setZak] = useState(() => (kl ? kl.rentals.map((z) => ({ ...z, price: String(z.price).replace(".", ","), staro: z })) : [noviZakup()])
    .map((z) => ({ ...z, drugo: !!z.location && !LOKACIJE.includes(z.location) })));
  const [greska, setGreska] = useState("");
  const mij = (id, o) => setZak((l) => l.map((z) => (z.id === id ? { ...z, ...o } : z)));

  // Kad postojeći klijent prijeđe s "unaprijed" na "na kraju", iduća uplata je tek za jedan period.
  const nacin = (z, m) => {
    if (m === z.payMode) return;
    const pomak = z.staro && z.nextDue ? { nextDue: L.plusMjeseci(z.nextDue, m === "unazad" ? z.periodMonths : -z.periodMonths, z.anchorDay) } : {};
    mij(z.id, { payMode: m, ...pomak });
  };
  const spremiSve = () => {
    if (!ime.trim()) return setGreska("Upiši ime klijenta.");
    for (const [i, z] of zak.entries()) {
      const koji = zak.length > 1 ? ` (billboard ${i + 1})` : "";
      if (!z.location.trim()) return setGreska(`Upiši lokaciju${koji}.`);
      if (!(L.uBroj(z.price) > 0)) return setGreska(`Upiši cijenu, na primjer 300${koji}.`);
      if (!z.nextDue) return setGreska(`Izaberi datum${koji}.`);
    }
    const k = { id: kl?.id || L.id(), name: ime.trim(), note: bilj.trim(), active: ekran.nastavi ? true : kl?.active ?? true,
      rentals: zak.map(({ staro, drugo, ...z }) => ({ ...z, location: z.location.trim(), price: L.uBroj(z.price) })) };
    if (spremi(L.spremiKlijenta(s, k), kl ? "Promjene su spremljene." : `${k.name} je dodan.`)) zatvori();
  };
  return html`<${Natrag} na=${zatvori} /><h1>${ekran.nastavi ? "Nastavi suradnju" : kl ? "Promijeni podatke" : "Novi klijent"}</h1>
    ${ekran.nastavi && html`<p class="sitno">Provjeri datum prije spremanja, jer je ostao od prije pauze.</p>`}
    <label for="ime">Ime klijenta</label><input id="ime" autocomplete="off" value=${ime} onInput=${(e) => setIme(e.target.value)} />
    ${zak.map((z, i) => html`<section class="blok" key=${z.id}>
      <h2>Billboard ${zak.length > 1 ? i + 1 : ""}${zak.length > 1 && html`<button class="ukloni" onClick=${() => setZak(zak.filter((x) => x.id !== z.id))}>Ukloni</button>`}</h2>
      <div class="oznaka">Gdje je?</div>
      <${Izbor} ime="Lokacija" v=${z.drugo ? "drugo" : z.location} opcije=${[...LOKACIJE.map((l) => [l, l]), ["drugo", "Drugo"]]}
        na=${(k) => mij(z.id, k === "drugo" ? { drugo: true, location: z.drugo ? z.location : "" } : { drugo: false, location: k })} />
      ${z.drugo && html`<input aria-label="Lokacija" placeholder="Upiši lokaciju" value=${z.location} onInput=${(e) => mij(z.id, { location: e.target.value })} />`}
      <div class="oznaka">Koja strana?</div>
      <${Izbor} ime="Strana" v=${z.side} opcije=${[...STRANE.map((x) => [x, x, SMJER[z.location]?.[x]]), ["", "Cijeli"]]} na=${(side) => mij(z.id, { side })} />
      <div class="oznaka">Na koliko plaća?</div>
      <${Izbor} ime="Period" v=${z.periodMonths} opcije=${PERIODI.map((n) => [n, L.mjeseci(n)])} na=${(periodMonths) => mij(z.id, { periodMonths })} />
      <label for=${"c" + z.id}>Cijena za ${L.zaMjeseci(z.periodMonths)} (KM)</label>
      <input id=${"c" + z.id} inputmode="decimal" value=${z.price} onInput=${(e) => mij(z.id, { price: e.target.value })} />
      <div class="oznaka">Kada plaća?</div>
      <${Izbor} ime="Kada plaća" v=${z.payMode} opcije=${[["unaprijed", "Unaprijed"], ["unazad", "Na kraju"]]} na=${(m) => nacin(z, m)} />
      <label for=${"d" + z.id}>${z.payMode === "unazad" ? "Kad je iduća uplata?" : "Do kad je plaćeno?"}</label>
      <input id=${"d" + z.id} type="date" value=${z.nextDue} onInput=${(e) => mij(z.id, { nextDue: e.target.value, ...(e.target.value ? { anchorDay: L.izISO(e.target.value).getDate() } : {}) })} />
      ${z.staro && z.payMode !== z.staro.payMode && z.nextDue && html`<p class="pomoc">Datum je sam pomaknut na ${L.datum(z.nextDue)} zbog promjene načina plaćanja. Ispravi ga ako treba.</p>`}
    </section>`)}
    <div class="kraj"><button class="g" onClick=${() => setZak([...zak, { ...noviZakup(), drugo: false }])}><${Ikona} i="plus" />Još jedan billboard</button>
    ${!imaBilj && html`<button class="g" onClick=${() => setImaBilj(true)}>Dodaj bilješku</button>`}</div>
    ${imaBilj && html`<label for="bilj">Bilješka</label><textarea id="bilj" value=${bilj} onInput=${(e) => setBilj(e.target.value)}></textarea>`}
    ${greska && html`<p class="greska" role="alert">${greska}</p>`}
    <div class="kraj"><button class="g zelen" onClick=${spremiSve}>Spremi</button><button class="g" onClick=${zatvori}>Odustani</button></div>`;
}

// ── Povijest ──────────────────────────────────────────────────
const naslovMjeseca = (m) => { const [g, x] = m.split("-"); const t = MJESECI[x - 1]; return `${t[0].toUpperCase()}${t.slice(1)} ${g}.`; };
const DOGADAJ = { novi: "Novi klijent", pauza: "Suradnja pauzirana", nastavak: "Suradnja nastavljena", obrisan: "Klijent obrisan" };
function Povijest({ s, otvori }) {
  const log = [...s.log].sort((a, b) => (a.date === b.date ? b.ts - a.ts : a.date < b.date ? 1 : -1));
  const grupe = [...new Set(log.map((e) => e.date.slice(0, 7)))];
  return html`<h1>Povijest</h1>${!log.length && html`<p class="sitno" style="margin-top:10px">Ovdje će pisati svaka uplata, s datumom i iznosom.</p>`}
    ${grupe.map((m) => html`<div key=${m}><h2>${naslovMjeseca(m)}</h2><div class="lista">${log.filter((e) => e.date.startsWith(m)).map((e) => L.jeUplata(e)
      ? html`<${RedUplate} key=${e.id} e=${e} otvori=${otvori} />`
      : html`<div class="red pauza" key=${e.id}><span><b>${e.clientName}</b><span class="sitno">${L.datum(e.date)} ${DOGADAJ[e.type]}</span></span></div>`)}</div></div>`)}`;
}

// ── Prihodi ───────────────────────────────────────────────────
function Prihodi({ s }) {
  const u = s.log.filter(L.jeUplata), d = L.danas(), ova = Number(d.slice(0, 4));
  const zb = (l) => l.reduce((a, e) => a + e.amount, 0);
  const [g, setG] = useState(ova);
  const prva = u.reduce((a, e) => Math.min(a, Number(e.date.slice(0, 4))), ova);
  const god = u.filter((e) => e.date.startsWith(`${g}-`));
  const mj = MJESECI.map((ime, i) => [ime, zb(god.filter((e) => Number(e.date.slice(5, 7)) === i + 1))]);
  const max = Math.max(1, ...mj.map((m) => m[1]));
  const klij = new Map();
  for (const e of god) { const x = klij.get(e.clientId) || { n: e.clientName, z: 0 }; x.z += e.amount; klij.set(e.clientId, x); }
  for (const k of s.clients) if (klij.has(k.id)) klij.get(k.id).n = k.name;
  return html`<h1>Prihodi</h1>
    <div class="lista" style="margin-top:14px">${[["Ovaj mjesec", zb(u.filter((e) => e.date.startsWith(d.slice(0, 7))))], ["Ova godina", zb(u.filter((e) => e.date.startsWith(`${ova}-`)))], ["Sve ukupno", zb(u)]]
      .map(([t, n]) => html`<div class="zbroj" key=${t}><span>${t}</span><b class="broj">${L.km(n)}</b></div>`)}</div>
    <div class="godina"><button aria-label="Godina prije" disabled=${g <= prva} onClick=${() => setG(g - 1)}><${Ikona} i="lijevo" /></button><h2>${g}.</h2>
      <button aria-label="Godina poslije" disabled=${g >= ova} onClick=${() => setG(g + 1)}><${Ikona} i="desno" /></button></div>
    <div style="margin-top:10px">${mj.map(([t, n]) => html`<div class="stup" key=${t}><span>${t}</span><span>${n > 0 && html`<i style=${`width:${Math.max(2, (n / max) * 100)}%`}></i>`}</span><span class="broj">${n ? L.km(n) : ""}</span></div>`)}</div>
    ${klij.size > 0 && html`<h2>Po klijentu, ${g}.</h2><div class="lista">${[...klij.entries()].sort((a, b) => b[1].z - a[1].z).map(([k, x]) => html`
      <div class="zbroj" key=${k}><span>${x.n}</span><b class="broj" style="font-size:21px">${L.km(x.z)}</b></div>`)}</div>`}`;
}

// ── Sigurnosna kopija ─────────────────────────────────────────
function Kopija({ s, zatvori, spremi }) {
  const [poruka, setPoruka] = useState("");
  const [nova, setNova] = useState(null);
  const posalji = async () => {
    setPoruka("");
    const f = new File([JSON.stringify(s, null, 1)], `naplata-${L.danas()}.json`, { type: "application/json" });
    // Android ne dopušta dijeljenje .json, pa se isti sadržaj šalje kao .txt
    const t = new File([f], f.name.replace(".json", ".txt"), { type: "text/plain" });
    const za = [f, t].find((x) => navigator.canShare?.({ files: [x] }));
    try {
      if (za && matchMedia("(pointer:coarse)").matches) await navigator.share({ files: [za] });
      else {
        const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }
      spremi({ ...s, lastBackup: L.danas() }); setPoruka("Kopija je napravljena.");
    } catch (e) { if (e.name !== "AbortError") setPoruka("Slanje nije uspjelo. Pokušaj opet."); }
  };
  const citaj = async (e) => {
    setPoruka(""); setNova(null);
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try { const p = JSON.parse(await f.text()); if (L.ispravnaKopija(p)) return setNova(p); } catch {}
    setPoruka("Ova datoteka nije kopija iz Naplate. Izaberi onu koja počinje s „naplata“.");
  };
  return html`<${Natrag} na=${zatvori} /><h1>Sigurnosna kopija</h1>
    <p style="margin-top:10px">Podaci su samo na ovom telefonu. Jednom mjesečno pošalji kopiju nekome u obitelji.</p>
    <p class="sitno" style="margin-top:8px">${s.lastBackup ? `Zadnja kopija: ${L.datum(s.lastBackup)}` : "Još nema nijedne kopije."}</p>
    <div class="kraj">${PROBA ? html`<p class="biljeska">U ovom pregledu slanje kopije ne radi. Radi kad se aplikacija stavi na telefon.</p>`
      : html`<button class="g plav" onClick=${posalji}>Pošalji kopiju</button>`}</div>
    <h2>Vrati iz kopije</h2><p class="sitno">Za novi telefon ili ako su podaci nestali.</p>
    ${!nova ? html`<label class="g" style="margin-top:12px;cursor:pointer">Izaberi datoteku<input type="file" accept=".json,.txt,application/json,text/plain" onChange=${citaj} style="position:absolute;width:1px;height:1px;min-height:0;opacity:0;padding:0;border:0" /></label>`
      : html`<div class="obavijest"><b>U kopiji: ${nova.clients.length} ${L.rijec(nova.clients.length, "klijent", "klijenta", "klijenata")}, ${nova.log.filter(L.jeUplata).length} uplata.</b>
        <p>Zamijenit će sve što je sada u aplikaciji.</p>
        <button class="g crven" onClick=${() => { if (spremi(nova, "Podaci su vraćeni iz kopije.")) zatvori(); }}>Zamijeni podatke</button>
        <button class="g" onClick=${() => setNova(null)}>Odustani</button></div>`}
    ${poruka && html`<p class="rez" role="status">${poruka}</p>`}`;
}

render(html`<${App} />`, document.getElementById("app"));

if (!PROBA) {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  navigator.storage?.persist?.().catch(() => {});
}
