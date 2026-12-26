// Čista logika: datumi, status, novac. Bez ekrana, pa se lako testira (npm test).

export const dva = (n) => String(n).padStart(2, "0");
export const uISO = (d) => `${d.getFullYear()}-${dva(d.getMonth() + 1)}-${dva(d.getDate())}`;
export const izISO = (s) => { const [g, m, d] = s.split("-").map(Number); return new Date(g, m - 1, d); };
export const danas = () => uISO(new Date());
export const datum = (s) => { const d = izISO(s); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}.`; };
export const plusDana = (s, n) => { const d = izISO(s); d.setDate(d.getDate() + n); return uISO(d); };

// Pomak za n mjeseci. "dan" je izvorni dan u mjesecu, da 31.1. -> 28.2. -> 31.3. (a ne 28.3.)
export function plusMjeseci(s, n, dan) {
  const d = izISO(s);
  const zeljeni = dan || d.getDate();
  const prvi = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const zadnji = new Date(prvi.getFullYear(), prvi.getMonth() + 1, 0).getDate();
  return uISO(new Date(prvi.getFullYear(), prvi.getMonth(), Math.min(zeljeni, zadnji)));
}

export const danaDo = (s, od = danas()) => Math.round((izISO(s) - izISO(od)) / 86400000);

// 1 dan, 2 dana, 11 dana, 21 dan
export const rijec = (n, jedan, dva_, pet) => {
  const z = n % 10, s = n % 100;
  if (z === 1 && s !== 11) return jedan;
  if (z >= 2 && z <= 4 && (s < 12 || s > 14)) return dva_;
  return pet;
};
export const dani = (n) => `${n} ${rijec(n, "dan", "dana", "dana")}`;
export const mjeseci = (n) => n === 12 ? "1 godina" : `${n} ${rijec(n, "mjesec", "mjeseca", "mjeseci")}`;

export const zaMjeseci = (n) => (n === 12 ? "1 godinu" : mjeseci(n));

export function km(n) {
  const [c, dec] = Math.abs(n).toFixed(2).split(".");
  return (n < 0 ? "-" : "") + c.replace(/\B(?=(\d{3})+$)/g, ".") + (dec === "00" ? "" : "," + dec) + " KM";
}
// Prima "300", "300,50", "1.200", "1.200,50"
export function uBroj(t) {
  let s = String(t).replace(/\s|KM/gi, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  return /^\d+(\.\d+)?$/.test(s) ? Math.round(Number(s) * 100) / 100 : NaN;
}

export const opis = (z) =>
  [z.location, z.side ? z.side.toLowerCase() : "cijeli"].filter(Boolean).join(", ");

// Koliko je rata već dospjelo do danas
export function dospjeloRata(z, dan = danas()) {
  let n = 0;
  while (n < 240 && plusMjeseci(z.nextDue, n * z.periodMonths, z.anchorDay) <= dan) n++;
  return n;
}

export function status(z, dan = danas()) {
  const d = danaDo(z.nextDue, dan);
  const rata = dospjeloRata(z, dan);
  const kad = z.payMode === "unazad" ? `Uplata je ${datum(z.nextDue)}` : `Plaćeno do ${datum(z.nextDue)}`;
  const duguje = rata * z.price;
  if (d < 0) return { vrsta: "kasni", d, rata, duguje, naslov: `Kasni ${dani(-d)}`,
    pod: z.payMode === "unazad" ? `Trebalo platiti ${datum(z.nextDue)}` : kad };
  if (d === 0) return { vrsta: "danas", d, rata, duguje, naslov: "Uplata je danas", pod: kad };
  if (d <= 7) return { vrsta: "uskoro", d, rata: 0, duguje: 0, naslov: d === 1 ? "Uplata je sutra" : `Uplata za ${dani(d)}`, pod: kad };
  return { vrsta: "uredno", d, rata: 0, duguje: 0, naslov: "Uredno", pod: kad };
}

let br = 0;
export const id = () => `${Date.now()}-${br++}`;
const zapis = (s, z) => ({ ...s, log: [{ id: id(), ts: Date.now(), ...z }, ...s.log] });
const mijenjaj = (s, kid, f) => ({ ...s, clients: s.clients.map((k) => (k.id === kid ? f(k) : k)) });

export function uplata(s, kid, zid, { date, amount, rata }) {
  const k = s.clients.find((x) => x.id === kid);
  const z = k.rentals.find((x) => x.id === zid);
  const novo = plusMjeseci(z.nextDue, rata * z.periodMonths, z.anchorDay);
  const s2 = mijenjaj(s, kid, (x) => ({ ...x, rentals: x.rentals.map((y) => (y.id === zid ? { ...y, nextDue: novo } : y)) }));
  return zapis(s2, { type: "uplata", clientId: kid, clientName: k.name, rentalId: zid, rentalDesc: opis(z),
    date, amount, months: rata * z.periodMonths, prevDue: z.nextDue, newDue: novo });
}
export function staraUplata(s, kid, zid, { date, amount }) {
  const k = s.clients.find((x) => x.id === kid);
  const z = k.rentals.find((x) => x.id === zid);
  return zapis(s, { type: "stara", clientId: kid, clientName: k.name, rentalId: zid, rentalDesc: opis(z), date, amount });
}
// Vraća datum samo ako je ovo zadnja uplata za taj zakup; inače se briše samo zapis.
export function mozeVratitiDatum(s, e) {
  const z = s.clients.find((k) => k.id === e.clientId)?.rentals.find((r) => r.id === e.rentalId);
  return e.type === "uplata" && !!z && z.nextDue === e.newDue;
}
export function ponistiUplatu(s, eid) {
  const e = s.log.find((x) => x.id === eid);
  let s2 = { ...s, log: s.log.filter((x) => x.id !== eid) };
  if (mozeVratitiDatum(s, e))
    s2 = mijenjaj(s2, e.clientId, (k) => ({ ...k, rentals: k.rentals.map((r) => (r.id === e.rentalId ? { ...r, nextDue: e.prevDue } : r)) }));
  return s2;
}
export function spremiKlijenta(s, k) {
  const stari = s.clients.find((x) => x.id === k.id);
  if (stari) {
    const s2 = mijenjaj(s, k.id, () => k);
    return !stari.active && k.active ? zapis(s2, { type: "nastavak", clientId: k.id, clientName: k.name, date: danas() }) : s2;
  }
  return zapis({ ...s, clients: [...s.clients, k] }, { type: "novi", clientId: k.id, clientName: k.name, date: danas() });
}
export function pauziraj(s, kid) {
  const k = s.clients.find((x) => x.id === kid);
  return zapis(mijenjaj(s, kid, (x) => ({ ...x, active: false })), { type: "pauza", clientId: kid, clientName: k.name, date: danas() });
}
export function obrisi(s, kid) {
  const k = s.clients.find((x) => x.id === kid);
  return zapis({ ...s, clients: s.clients.filter((x) => x.id !== kid) }, { type: "obrisan", clientId: kid, clientName: k.name, date: danas() });
}
export const jeUplata = (e) => e.type === "uplata" || e.type === "stara";

// Provjera kopije prije vraćanja
export function ispravnaKopija(p) {
  const dat = (x) => typeof x === "string" && /^\d{4}-\d\d-\d\d$/.test(x);
  return !!p && Array.isArray(p.clients) && Array.isArray(p.log) &&
    p.clients.every((k) => k && k.id && typeof k.name === "string" && Array.isArray(k.rentals) && k.rentals.length > 0 &&
      k.rentals.every((z) => z.id && dat(z.nextDue) && z.price > 0 && Number.isInteger(z.periodMonths) && z.periodMonths > 0)) &&
    p.log.every((e) => e && e.id && dat(e.date) && (!jeUplata(e) || typeof e.amount === "number"));
}
