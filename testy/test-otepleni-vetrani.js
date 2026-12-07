// Větrání skříně v oteplení (2026-12-07):
// 0) rozvaděč bez klíče otepleni.vetrani — výpočet, stránka PDF i data jako v předchozí verzi (STARA_PORT);
// 1) mřížky bez zatržení „Penc udává výrobce…" = výpočet nelze, pole „Oteplení ověřeno" + dokument,
//    propsání do prohlášení; se zatržením běžný výpočet a pole ověření se neukládají;
// 2) ventilátor: hlavní výsledek = tepelná bilance V = 3,1 × Q / ΔT, Penc přepočtené na dovolené ΔT
//    (jen zmenšuje), bez ΔT k Penc / bez Penc se neodečítá; výsledek podle Penc jen šedá informace;
//    bez průtoku neúplné; PDF; prohlášení bez odkazu na výpočet dle 10.10.4.2;
// 3) návrat na „bez větrání" klíče smaže.
const { chromium } = require('./pw');
const path = require('path');
const PORT = process.env.PORT || 8901, STARA = process.env.STARA_PORT || 8902;
const res = []; const check = (n, ok, d) => res.push((ok ? '✅' : '❌') + ' ' + n + (d ? ' — ' + d : ''));
const w = ms => new Promise(r => setTimeout(r, ms));
const blizko = (a, b) => Math.abs(a - b) < 1e-6;

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.route(/cdnjs\.cloudflare\.com\/.*\/(jspdf\.umd\.min\.js|html2canvas\.min\.js)$/, r => r.fulfill({
    path: path.join(__dirname, 'knihovny', r.request().url().split('/').pop()),
    contentType: 'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' } }));
  await ctx.addInitScript(() => { try { navigator.serviceWorker.register = () => new Promise(() => {}); } catch (e) {} });
  const err = [];
  const p = await ctx.newPage(); p.on('pageerror', e => err.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://127.0.0.1:' + PORT + '/index.html'); await w(1200);

  await p.evaluate(async () => {
    window.dk = (s, v) => { const e = dokForm().querySelector(s); if (e.type === 'checkbox') e.checked = v; else if (e.tagName === 'SELECT') e.value = v; else e.value = v;
      e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
    window.cist = () => DOK_TYPY.rozv.cist(dokForm());
    await dokNovy('rozv'); dk('[data-dk="oznaceni"]', 'RO1'); dk('[data-dk="soustava"]', '1NPE ~230 V TN-S');
    rozvSkrinNastavit(rozvKnihPolozka('v-sk-1x12-n'));
    const V = (kid, o, pv) => { const x = Object.assign(rozvVlozit(kid, 0, __rz.rady[0].prvky.length), o); x.p.pv = pv; return x; };
    V('v-qm-1-40', {}, 1.5); V('v-fa-1-B16', { faze: 'L1', ib: '12', vyvod: 'Zásuvky' }, 2.2); V('v-fa-1-B16', { faze: 'L1', ib: '14', vyvod: 'Kuchyň' }, 2.2);
    __rz.vyber = null; rozvPohledVykreslit(); rozvVlastnostiVykreslit(); dokZmena(); await dokUlozitOtevreny();
    rozvZalozkaNastavit('dok'); document.querySelector('[data-oddil="otepleni"]').open = true;
    dk('[data-dk="otepleni.pevne"]', '25'); dk('[data-dk="otepleni.penc"]', '18'); dk('[data-dk="otepleni.dt"]', '35');
    dk('[data-dk="otepleni.tmax"]', '55'); dk('[data-dk="otepleni.vodice125"]', true);
    dokZmena(); await dokUlozitOtevreny(); window.__uid = __dokOtevreny.uid;
  });
  await w(300);

  // ── 0. bez větrání = jako předchozí verze ─────────────────────────────
  const d0 = await p.evaluate(() => cist());
  const nove = await p.evaluate(d => { const v = rozvOteplVypocet(d); return { v: JSON.stringify(v, (k, x) => k === 'x' || k === 'vetrani' ? undefined : x),
    pdf: rozvPdfOtepleni(d, rozvDokEff(d)).map(q => q.html || '').join(''), stav: v.stav, vet: v.vetrani, bil: !!v.bilance }; }, d0);
  check('bez klíče vetrani: „bez větrání", žádná bilance, výsledek podle Penc', nove.vet === 'bez' && !nove.bil && (nove.stav === 'nevyhovuje'), nove.stav);
  check('uložená data nemají žádný klíč větrání', !/vetrani|ventilator|prutok|termostat|pencVetrani|overeno/.test(JSON.stringify(d0.otepleni)), JSON.stringify(d0.otepleni));
  const ps = await ctx.newPage(); ps.on('dialog', d => d.accept());
  try {
    await ps.goto('http://127.0.0.1:' + STARA + '/index.html'); await w(1200);
    const stara = await ps.evaluate(d => { const v = rozvOteplVypocet(d); return { v: JSON.stringify(v, (k, x) => k === 'x' ? undefined : x),
      pdf: rozvPdfOtepleni(d, rozvDokEff(d)).map(q => q.html || '').join('') }; }, d0);
    check('výpočet beze změny proti předchozí verzi', stara.v === nove.v, stara.v.length + ' / ' + nove.v.length);
    check('stránka PDF oteplení znak po znaku jako předchozí verze', stara.pdf === nove.pdf, stara.pdf.length + ' / ' + nove.pdf.length);
  } catch (e) { check('předchozí verze na ' + STARA, false, e.message); }
  await ps.close();
  const ulozeno = await p.evaluate(async () => { await dokNacist(); return JSON.stringify(DOK.dokumenty.find(x => x.uid === __uid)); });
  await p.evaluate(async () => { dokOtevrit(__uid); });
  await w(400);
  const znovu = await p.evaluate(async () => { rozvZalozkaNastavit('dok'); document.querySelector('[data-oddil="otepleni"]').open = true; await dokNacist(); return JSON.stringify(DOK.dokumenty.find(x => x.uid === __uid)); });
  check('otevření a návštěva Dokumentů data nemění ani o bajt', ulozeno === znovu);

  // popisek pevných ztrát
  const pev = await p.evaluate(() => dokForm().querySelector('[data-dk="otepleni.pevne"]').closest('.f').textContent);
  check('pevné ztráty: UPS, IT zařízení… a „údaj výrobce nebo změřený příkon"', /UPS, IT zařízení/.test(pev) && /údaj výrobce nebo změřený příkon/.test(pev), pev);

  // ── 1. mřížky ─────────────────────────────────────────────────────────
  await p.selectOption('[data-dk="otepleni.vetrani"]', 'mrizky'); await w(200);
  const m1 = await p.evaluate(() => { const v = rozvOteplVypocet(cist()), f = dokForm();
    return { stav: v.stav, nel: v.nelzeVetrani, vys: f.querySelector('#rot-vysledek').textContent, ov: !f.querySelector('.rot-vet-ov').hidden,
      pol: !!f.querySelector('.rot-vet-ov [data-dk="otepleni.overeno"]') && !!f.querySelector('.rot-vet-ov [data-dk="otepleni.dokument"]'), pril: rozvOteplPriloha(cist(), v) }; });
  check('mřížky bez zatržení: výpočet nelze, text „neplatí – IEC TR 60890"', m1.stav === 'nelze' && m1.nel && /Penc uzavřené skříně pro skříň s otvory neplatí/.test(m1.vys), m1.vys);
  check('mřížky bez zatržení: pole „Oteplení ověřeno" a „Dokument…" vidět, příloha do PDF nejde', m1.ov && m1.pol && m1.pril === false, JSON.stringify(m1));
  await p.evaluate(() => { dk('.rot-vet-ov [data-dk="otepleni.overeno"]', 'zkouska'); dk('.rot-vet-ov [data-dk="otepleni.dokument"]', 'Protokol PZ-7/2026'); });
  await w(200);
  const m2 = await p.evaluate(() => { const d = cist(); const B = rozvPdfProhlaseni(d, rozvDokEff(d)).map(q => q.html || '').join('');
    return { o: d.otepleni, pro: /oteplení ověřeno zkouškou \(Protokol PZ-7\/2026\)/.test(B), odkaz: /ověření oteplení výpočtem dle čl\. 10\.10\.4\.2/.test(B) }; });
  check('mřížky: uloží vetrani, overeno, dokument (pencVetrani ne)', m2.o.vetrani === 'mrizky' && m2.o.overeno === 'zkouska' && m2.o.dokument === 'Protokol PZ-7/2026' && !('pencVetrani' in m2.o), JSON.stringify(m2.o));
  check('prohlášení bod 7: „oteplení ověřeno zkouškou (Protokol PZ-7/2026)", bez odkazu na výpočet', m2.pro && !m2.odkaz);
  await p.check('[data-dk="otepleni.pencVetrani"]'); await w(200);
  const m3 = await p.evaluate(() => { const d = cist(), v = rozvOteplVypocet(d); return { o: d.otepleni, stav: v.stav, ov: dokForm().querySelector('.rot-vet-ov').hidden, pdf: rozvPdfOtepleni(d, rozvDokEff(d)).map(q => q.html || '').join('') }; });
  check('mřížky se zatržením: běžný výpočet dle 10.10.4.2, pole ověření schovaná a neuložená', m3.stav === 'nevyhovuje' && m3.ov && m3.o.pencVetrani === true && !('overeno' in m3.o) && !('dokument' in m3.o), JSON.stringify(m3.o));
  check('PDF: oddíl „Větrání skříně – přirozené – větrací mřížky; Penc udává výrobce…"', /Větrání skříně/.test(m3.pdf) && /větrací mřížky; Penc udává výrobce pro skříň s těmito větracími otvory/.test(m3.pdf));

  // ── 2. ventilátor ────────────────────────────────────────────────────
  await p.selectOption('[data-dk="otepleni.vetrani"]', 'ventilator'); await w(200);
  await p.evaluate(() => { dk('[data-dk="otepleni.ventilator"]', 'VF-120 s filtrem (vymyšlený)'); dk('[data-dk="otepleni.prutok"]', '20'); dk('[data-dk="otepleni.termostat"]', 'TS-1, sepnutí 35 °C'); });
  await w(200);
  const v1 = await p.evaluate(() => { const d = cist(), v = rozvOteplVypocet(d), f = dokForm();
    return { d: d.otepleni, celkem: v.celkem, b: v.bilance, stav: v.stav, stavPenc: v.stavPenc, vys: f.querySelector('#rot-vysledek').innerHTML, vzorec: rotBilanceVzorec(v, v.bilance),
      info: (f.querySelector('.rot-penc-info') || {}).textContent || '', infoBarva: f.querySelector('.rot-penc-info') ? getComputedStyle(f.querySelector('.rot-penc-info')).color : '',
      hlavni: f.querySelector('#rot-vysledek .rot-vys').textContent }; });
  const pencBil = 18 * 20 / 35, Q = v1.celkem - pencBil, potreba = 3.1 * Q / 20;
  check('Penc přepočtené na dovolené ΔT: 18 × 20 / 35', blizko(v1.b.pencBil, pencBil) && v1.b.pencPrepocet === true, v1.b.pencBil);
  check('Q = celkem − Penc_ΔT, V = 3,1 × Q / 20 K', blizko(v1.b.Q, Q) && blizko(v1.b.potreba, potreba), v1.b.Q + ' / ' + v1.b.potreba);
  check('vzorec ukazuje „Penc 18 W při 35 K → 10,3 W při 20 K"', v1.vzorec.indexOf('Penc 18 W při 35 K → 10,3 W při 20 K') !== -1, v1.vzorec);
  check('hlavní výsledek = bilance „průtok vyhovuje (potřeba … m³/h, ventilátor 20 m³/h)"', v1.stav === 'vyhovuje' && /✓ Nucené větrání: průtok vyhovuje \(potřeba .* m³\/h, ventilátor 20 m³\/h\)/.test(v1.hlavni), v1.hlavni);
  check('výsledek podle Penc jen šedá informace „Uzavřená skříň bez větrání: nevyhovuje (překročeno o …) – větrání je nutné"',
    v1.stavPenc === 'nevyhovuje' && /^Uzavřená skříň bez větrání: nevyhovuje \(překročeno o .* W\) – větrání je nutné$/.test(v1.info) && !/rot-chyba|rot-ok/.test(v1.vys.split('rot-penc-info')[1] || '') && v1.infoBarva !== 'rgb(154, 29, 16)', v1.info + ' / ' + v1.infoBarva);
  check('poznámka „Inženýrská tepelná bilance … není metodou ověření dle ČSN EN 61439-1 čl. 10.10"', v1.vys.indexOf('Inženýrská tepelná bilance podle katalogů výrobců (nadmořská výška do 100 m), není metodou ověření dle ČSN EN 61439-1 čl. 10.10.') !== -1);
  check('uloží vetrani, ventilator, prutok, termostat', v1.d.vetrani === 'ventilator' && v1.d.ventilator && v1.d.prutok === '20' && v1.d.termostat && !('pencVetrani' in v1.d), JSON.stringify(v1.d));
  // malý průtok
  await p.evaluate(() => dk('[data-dk="otepleni.prutok"]', '2')); await w(150);
  const v2 = await p.evaluate(() => { const v = rozvOteplVypocet(cist()); return { stav: v.stav, t: dokForm().querySelector('#rot-vysledek .rot-vys').textContent }; });
  check('průtok 2 m³/h: hlavní výsledek nevyhovuje', v2.stav === 'nevyhovuje' && /✗ Nucené větrání: průtok nevyhovuje/.test(v2.t), v2.t);
  // ΔT k Penc ≥ dovolené → bez přepočtu
  await p.evaluate(() => { dk('[data-dk="otepleni.prutok"]', '20'); dk('[data-dk="otepleni.dt"]', '15'); }); await w(150);
  const v3 = await p.evaluate(() => { const v = rozvOteplVypocet(cist()); return { b: v.bilance, vz: rotBilanceVzorec(v, v.bilance) }; });
  check('ΔT k Penc 15 K, dovolené 20 K → Penc beze změny (jen zmenšuje)', v3.b.pencBil === 18 && !v3.b.pencPrepocet && v3.vz.indexOf('− Penc 18 W =') !== -1, v3.vz);
  // bez ΔT k Penc → Penc se neodečítá
  await p.evaluate(() => dk('[data-dk="otepleni.dt"]', '')); await w(150);
  const v4 = await p.evaluate(() => { const v = rozvOteplVypocet(cist()); return { dt: v.dt, b: v.bilance, celkem: v.celkem, stav: v.stav, vz: rotBilanceVzorec(v, v.bilance) }; });
  check('bez ΔT k Penc: Penc do bilance nejde, Q = celé ztráty', v4.dt === '' && !v4.b.pencOdecten && blizko(v4.b.Q, v4.celkem) && v4.stav !== 'neuplne' && /ΔT, pro které výrobce udává Penc, nezadáno – Penc se neodečítá, na stranu bezpečnosti/.test(v4.vz), v4.vz);
  // bez Penc
  await p.evaluate(() => { dk('[data-dk="otepleni.dt"]', '35'); dk('[data-dk="otepleni.penc"]', ''); }); await w(150);
  const v5 = await p.evaluate(() => { const v = rozvOteplVypocet(cist()); return { penc: v.penc, b: v.bilance, celkem: v.celkem, stav: v.stav, info: !!dokForm().querySelector('.rot-penc-info') }; });
  check('bez Penc: bilance s celými ztrátami, výsledek vydán, žádná informace podle Penc', v5.penc === '' && blizko(v5.b.Q, v5.celkem) && v5.stav === 'vyhovuje' && !v5.info, JSON.stringify({ s: v5.stav, i: v5.info }));
  // bez průtoku
  await p.evaluate(() => { dk('[data-dk="otepleni.penc"]', '18'); dk('[data-dk="otepleni.prutok"]', ''); }); await w(150);
  const v6 = await p.evaluate(() => { const v = rozvOteplVypocet(cist()); return { stav: v.stav, ch: v.chybi, t: dokForm().querySelector('#rot-vysledek .rot-vys').textContent }; });
  check('bez průtoku: neúplné, chybí průtok ventilátoru s filtrem', v6.stav === 'neuplne' && v6.ch.some(t => /průtok ventilátoru/.test(t)) && /Neúplné/.test(v6.t), v6.t);
  // PDF a prohlášení
  await p.evaluate(() => dk('[data-dk="otepleni.prutok"]', '20')); await w(150);
  const pdf = await p.evaluate(() => { const d = cist(); return { o: rozvPdfOtepleni(d, rozvDokEff(d)).map(q => q.html || '').join(''), pr: rozvPdfProhlaseni(d, rozvDokEff(d)).map(q => q.html || '').join(''),
    pril: rozvOteplPriloha(d) }; });
  check('PDF: Větrání skříně, ventilátor, termostat, bilance s přepočtem Penc, poznámka',
    /Větrání skříně/.test(pdf.o) && /VF-120 s filtrem/.test(pdf.o) && /TS-1, sepnutí 35 °C/.test(pdf.o) && pdf.o.indexOf('Penc 18 W při 35 K → 10,3 W při 20 K') !== -1 && /není metodou ověření dle ČSN EN 61439-1 čl\. 10\.10/.test(pdf.o));
  check('PDF: hlavní výsledek „Nucené větrání: průtok vyhovuje", Penc jen jako informace (žádné „VYHOVUJE/NEVYHOVUJE — ΣPv")',
    /Nucené větrání: průtok vyhovuje/.test(pdf.o) && /Uzavřená skříň bez větrání \(informace\)/.test(pdf.o) && !/(NE)?VYHOVUJE — ΣPv/.test(pdf.o));
  check('příloha jde do PDF (vyhovuje), prohlášení neodkazuje na výpočet dle 10.10.4.2', pdf.pril === true && !/ověření oteplení výpočtem dle čl\. 10\.10\.4\.2/.test(pdf.pr));

  // ── 3. zpět na bez větrání ───────────────────────────────────────────
  await p.selectOption('[data-dk="otepleni.vetrani"]', 'bez'); await w(150);
  const z = await p.evaluate(() => cist().otepleni);
  check('„bez větrání": klíče větrání, ventilátoru i ověření zmizí', !/vetrani|ventilator|prutok|termostat|pencVetrani|overeno|dokument/.test(JSON.stringify(z)), JSON.stringify(z));
  // ZS: bilance funguje i u zásuvkové skříně
  const zs = await p.evaluate(() => { const d = cist(); d.rezim = 'ZS'; d.otepleni.vetrani = 'ventilator'; d.otepleni.prutok = '20'; const v = rozvOteplVypocet(d); return !!v.bilance && v.stav === 'vyhovuje'; });
  check('zásuvková skříň (ZS): bilance s ventilátorem', zs);

  check('bez chyb na stránce', !err.length, err.join(' | '));
  await b.close();
  res.forEach(r => console.log(r));
  process.exit(res.some(r => r.startsWith('❌')) ? 1 : 0);
})();
