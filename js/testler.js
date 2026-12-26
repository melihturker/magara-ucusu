// testler.js — test.html açılınca çalışan testler. pytest'in çok küçük bir kopyası gibi.

import { AYAR, Magara, Tur, carptiMi, engelGecidi, engelOlustur, gemiyiIlerlet, rastgeleUretici, tunelAcikligi, yatayHiz } from "./mantik.js";
import { Parcaciklar } from "./parcacik.js";
import { Ses } from "./ses.js";

const testler = [];
const test = (ad, fonksiyon) => testler.push({ ad, fonksiyon });

function dogrula(kosul, mesaj) {
  if (!kosul) throw new Error(mesaj);
}

// Otomatik pilot: gemiyi GERÇEK oyun kurallarıyla uçurur, tek yapabildiği tuşa basıp bırakmak.
// kararSuresi: ne sıklıkla karar değiştirebildiği. Büyük değer = daha sakar oyuncu.
// ileriBak: kaç saniye sonrasını düşündüğü. Yavaş karar veren, daha ileriye bakmak zorunda.
// toplar: true ise sıradaki ateşböceğinin hizasını da izler. korKor: true ise engelleri görmez.
function pilotUcur(tur, saniye, kararSuresi, ileriBak = 0.28, { toplar = false, korKor = false } = {}) {
  const kararAdimi = Math.max(1, Math.round(kararSuresi / AYAR.ADIM));
  let basili = false;
  for (let i = 0; i < saniye / AYAR.ADIM && !tur.bitti; i++) {
    if (i % kararAdimi === 0) {
      const g = tur.gemi;
      const { ust, alt } = tur.magara.duvarlar(g.x + yatayHiz(g.x) * ileriBak);
      const hiza = pilotHizasi(tur, toplar, korKor);
      basili = g.y + g.vy * ileriBak > ust + (alt - ust) * hiza;
    }
    tur.adim(basili);
  }
  return tur;
}

// Pilotun tünel içinde durmak istediği yer: 0 = tavan, 0.5 = orta, 1 = taban.
function pilotHizasi(tur, toplar, korKor) {
  const { x } = tur.gemi;
  const gecmePayi = AYAR.ENGEL_YARI_GENISLIK + AYAR.GEMI_YARICAPI;
  const engel = !korKor && tur.engeller.find((e) => e.x + gecmePayi > x);
  const bocek = toplar && tur.bocekler.find((b) => b.x > x);

  let hedef = null;
  if (engel) {
    const gecit = engelGecidi(engel, tur.magara);
    hedef = { x: engel.x, y: (gecit.ust + gecit.alt) / 2 };
  }
  if (bocek && (!hedef || bocek.x <= hedef.x)) hedef = bocek; // önce hangisi gelecekse
  if (!hedef || hedef.x - x > yatayHiz(x) * 1.5) return 0.5; // 1,5 saniyeden uzaksa ortada bekle

  const { ust, alt } = tur.magara.duvarlar(hedef.x);
  return (hedef.y - ust) / (alt - ust);
}

// Bir turun bütün mağarasını ve engellerini, hiç silmeden çıkarır.
function haritaCikar(tohum, sonX = 11000) {
  const magara = new Magara(rastgeleUretici(tohum));
  magara.uret(sonX + AYAR.URETIM_UZAKLIGI);
  const engeller = new Map(); // Python: dict. Anahtar x: aynı engel iki kez eklenmesin
  const tur = new Tur(tohum);
  while (tur.gemi.x < sonX) {
    tur.gemi.x += 50; // uçmadan, ışınlanarak gez; çarpma bizi durdurmasın
    tur.bitti = false;
    tur.adim(false);
    for (const e of tur.engeller) engeller.set(e.x, e);
  }
  return { magara, engeller: [...engeller.values()] };
}

// GERİ İZLEMELİ ARAMA (backtracking): labirentte yol arar gibi. Her karar anında iki seçenek var,
// bas ya da bırak. Birini dener, çıkmaza girerse son yol ayrımına dönüp ötekini dener.
// Bir pilotun becerisini değil, "çarpmadan geçen bir yol var mı?" sorusunu sınar.
function yolVarMi({ magara, engeller }, saniye, kararSuresi) {
  const kararAdimi = Math.round(kararSuresi / AYAR.ADIM);
  const sonKarar = Math.ceil(saniye / kararSuresi);
  const denenenler = new Set(); // aynı yere aynı hızla ikinci kez gelirsek tekrar uğraşmayız
  const yigin = [{ karar: 0, x: 0, y: 50, vy: 0 }]; // Python: list; pop() son ekleneni verir

  while (yigin.length > 0) {
    const durum = yigin.pop();
    if (durum.karar === sonKarar) return true;
    const anahtar = `${durum.karar}|${Math.round(durum.y * 2)}|${Math.round(durum.vy / 2)}`;
    if (denenenler.has(anahtar)) continue;
    denenenler.add(anahtar);

    const yakindakiler = engeller.filter((e) => e.x > durum.x - 10 && e.x < durum.x + 40);
    // Önce mantıklı görüneni dene (son eklenen önce denenir): sonuç değişmez, arama çok hızlanır.
    const { ust, alt } = magara.duvarlar(durum.x + yatayHiz(durum.x) * 0.3);
    const hiza = pilotHizasi({ gemi: durum, magara, engeller, bocekler: [] }, false, false);
    const tercih = durum.y + durum.vy * 0.3 > ust + (alt - ust) * hiza;

    for (const basili of [!tercih, tercih]) {
      const gemi = { x: durum.x, y: durum.y, vy: durum.vy };
      let carpti = false;
      for (let i = 0; i < kararAdimi && !carpti; i++) {
        gemiyiIlerlet(gemi, basili, AYAR.ADIM);
        carpti = carptiMi(gemi, magara, yakindakiler);
      }
      if (!carpti) yigin.push({ karar: durum.karar + 1, ...gemi }); // ...gemi: Python'daki **gemi
    }
  }
  return false; // bütün yollar denendi, hepsi çıkmaz
}

// ---------- Mağara ----------

test("Aynı tohum aynı mağarayı, farklı tohum farklı mağarayı üretir", () => {
  const uret = (tohum) => {
    const m = new Magara(rastgeleUretici(tohum));
    m.uret(3000);
    return JSON.stringify(m.noktalar);
  };
  dogrula(uret(7) === uret(7), "aynı tohum farklı sonuç verdi");
  dogrula(uret(7) !== uret(8), "farklı tohumlar aynı sonucu verdi");
});

test("Tünel daralır, oyun hızlanır, ikisi de sınırını aşmaz", () => {
  for (let x = 0; x < 30000; x += 100) {
    dogrula(tunelAcikligi(x + 100) < tunelAcikligi(x), `x=${x}: tünel daralmadı`);
    dogrula(yatayHiz(x + 100) > yatayHiz(x), `x=${x}: oyun hızlanmadı`);
  }
  dogrula(tunelAcikligi(1e6) >= AYAR.SON_ACIKLIK, "tünel sınırdan dar");
  dogrula(yatayHiz(1e6) <= AYAR.SON_HIZ, "hız sınırdan yüksek");
});

test("300 mağarada duvarlar dünyanın içinde ve tünel hesaplanandan dar değil", () => {
  for (let tohum = 0; tohum < 300; tohum++) {
    const m = new Magara(rastgeleUretici(tohum));
    m.uret(10000);
    for (const n of m.noktalar) {
      dogrula(n.ust >= 0 && n.alt <= 100, `tohum=${tohum} x=${n.x}: duvar dünyanın dışında`);
      dogrula(n.alt - n.ust >= tunelAcikligi(n.x) - 1e-9, `tohum=${tohum} x=${n.x}: tünel fazla dar`);
    }
  }
});

// ---------- Geçilebilirlik ----------

test("GEÇİLEBİLİRLİK: pilot 300 mağaranın hepsinde 2 dakika çarpmadan uçar", () => {
  let enKisa = Infinity;
  for (let tohum = 0; tohum < 300; tohum++) {
    const tur = pilotUcur(new Tur(tohum), 120, 0);
    dogrula(!tur.bitti, `tohum=${tohum}: pilot ${tur.metre} m'de çarptı`);
    enKisa = Math.min(enKisa, tur.metre);
  }
  return `her tur en az ${enKisa} m`;
});

test("GEÇİLEBİLİRLİK: saniyede yalnızca 4 karar verebilen biri için 300 mağaranın hepsinde yol var", () => {
  for (let tohum = 0; tohum < 300; tohum++) {
    dogrula(yolVarMi(haritaCikar(tohum), 120, 0.25), `tohum=${tohum}: yol bulunamadı`);
  }
});

test("Testin testi: yolu tamamen kapatan engelde arama yol bulamaz", () => {
  const harita = haritaCikar(1);
  harita.engeller = [engelOlustur(harita.magara, 500, true, 90)];
  dogrula(!yolVarMi(harita, 120, 0.25), "arama kapalı yoldan geçti");
});

test("Testin testi: geçilemeyecek kadar dar mağarada pilot gerçekten çarpar", () => {
  const dar = (x) => (x > 500 ? AYAR.GEMI_YARICAPI : tunelAcikligi(x));
  for (let tohum = 0; tohum < 20; tohum++) {
    dogrula(pilotUcur(new Tur(tohum, dar), 120, 0).bitti, `tohum=${tohum}: pilot imkânsız mağarayı geçti`);
  }
});

// ---------- Fizik ve çarpışma ----------

test("Basılı tutunca gemi yükselir, bırakınca düşer", () => {
  const basan = new Tur(1);
  const birakan = new Tur(1);
  for (let i = 0; i < 30; i++) {
    basan.adim(true);
    birakan.adim(false);
  }
  dogrula(basan.gemi.y < 50, "basılıyken yükselmedi");
  dogrula(birakan.gemi.y > 50, "bırakınca düşmedi");
});

test("Yumuşak kalkış: oyuna tek dokunuşla başlayan en az 1 saniye uçar", () => {
  for (const basili of [true, false]) {
    const tur = new Tur(1);
    for (let i = 0; i < 1 / AYAR.ADIM; i++) tur.adim(basili);
    dogrula(!tur.bitti, `basılı=${basili}: 1 saniye dolmadan çarptı`);
  }
});

test("Hep basan da hiç basmayan da duvara çarpar; sonra gemi ve puan durur", () => {
  for (const basili of [true, false]) {
    const tur = new Tur(3);
    for (let i = 0; i < 600; i++) tur.adim(basili);
    dogrula(tur.bitti, `basılı=${basili}: çarpmadı`);
    const x = tur.gemi.x;
    tur.ilerlet(0.1, basili);
    dogrula(tur.gemi.x === x, "gemi çarptıktan sonra ilerledi");
  }
});

test("Çarpışma tam yarıçap kadar uzaklıkta başlar", () => {
  // Elle kurulmuş düz tünel: tavan 20'de, taban 80'de.
  const m = new Magara(rastgeleUretici(0));
  m.noktalar = [0, 10, 20, 30].map((x) => ({ x, ust: 20, alt: 80 }));
  const r = AYAR.GEMI_YARICAPI;
  dogrula(!carptiMi({ x: 15, y: 50 }, m), "ortada çarptı");
  dogrula(!carptiMi({ x: 15, y: 20 + r + 0.01 }, m), "tavana değmeden çarptı");
  dogrula(carptiMi({ x: 15, y: 20 + r - 0.01 }, m), "tavana değdi ama çarpmadı");
  dogrula(carptiMi({ x: 15, y: 80 - r + 0.01 }, m), "tabana değdi ama çarpmadı");
  dogrula(carptiMi({ x: 15, y: 95 }, m), "duvarın içinde ama çarpmadı");
  // Yandaki sivri kaya: merkezin tam üstünde değil ama geminin burnuna değiyor.
  m.noktalar[2].ust = 50;
  dogrula(carptiMi({ x: 18.5, y: 50 }, m), "sivri kayaya değdi ama çarpmadı");
});

test("Oyun hızı ekrandan bağımsız: 30, 60, 144 ve 240 Hz aynı yere varır", () => {
  const oyna = (hz) => {
    const tur = new Tur(5);
    for (let kare = 0; kare < hz * 2; kare++) {
      // Saniyenin altıda biri uzunluğunda dilimler: bas, bırak, bırak, bas (gemi ortada kalsın)
      const dilim = Math.floor((kare * 6) / hz) % 4;
      tur.ilerlet(1 / hz, dilim === 0 || dilim === 3);
    }
    dogrula(!tur.bitti, `${hz} Hz: deneme turu erken bitti`);
    return tur.gemi;
  };
  const beklenen = oyna(60);
  for (const hz of [30, 144, 240]) {
    const g = oyna(hz);
    // Yatayda en çok bir fizik adımı kadar yuvarlama farkı olabilir. Dikeyde tuş değişimi bir
    // adım kayabilir: (130 + 110) / 120 = 2 birim/sn hız farkı, kalan sürede en çok 3 birim eder.
    dogrula(Math.abs(g.x - beklenen.x) < 1, `${hz} Hz: x farkı ${g.x - beklenen.x}`);
    dogrula(Math.abs(g.y - beklenen.y) < 3, `${hz} Hz: y farkı ${g.y - beklenen.y}`);
  }
});

test("Donup geri gelen sekme gemiyi ışınlamaz", () => {
  const tur = new Tur(2);
  tur.ilerlet(60, true);
  dogrula(tur.gemi.x < 10, `gemi ${tur.gemi.x} birim sıçradı`);
});

test("Uzun oyunda eski duvarlar bellekten silinir", () => {
  const tur = pilotUcur(new Tur(4), 120, 0);
  dogrula(tur.magara.noktalar.length < 100, `${tur.magara.noktalar.length} nokta birikti`);
});

// ---------- Engeller ----------

test("300 mağarada her engel yeterli geçit bırakır ve ilk bölümde engel yoktur", () => {
  let sayi = 0;
  for (let tohum = 0; tohum < 300; tohum++) {
    const { magara, engeller } = haritaCikar(tohum, 9000);
    for (const e of engeller) {
      const { ust, alt } = engelGecidi(e, magara);
      dogrula(alt - ust >= AYAR.GECIT_EN_AZ - 1e-9, `tohum=${tohum} x=${e.x}: geçit ${alt - ust}`);
      dogrula(e.x >= AYAR.ENGEL_ILK_X, `tohum=${tohum}: engel çok erken, x=${e.x}`);
    }
    sayi += engeller.length;
  }
  dogrula(sayi > 300 * 20, `yalnızca ${sayi} engel üretildi`);
  return `${sayi} engel incelendi`;
});

test("Engeller gerçekten tehlikeli: onları görmeyen pilot 50 mağaranın hepsinde çarpar", () => {
  for (let tohum = 0; tohum < 50; tohum++) {
    dogrula(pilotUcur(new Tur(tohum), 120, 0, 0.28, { korKor: true }).bitti, `tohum=${tohum}: hiç çarpmadı`);
  }
});

test("Sarkıtın ve dikitin ucuna tam yarıçap kadar yaklaşınca çarpılır", () => {
  const m = new Magara(rastgeleUretici(0));
  m.noktalar = [0, 10, 20, 30].map((x) => ({ x, ust: 20, alt: 80 }));
  const r = AYAR.GEMI_YARICAPI;
  const sarkit = [engelOlustur(m, 10, true, 20)]; // ucu y=40'ta
  dogrula(carptiMi({ x: 10, y: 40 + r - 0.01 }, m, sarkit), "sarkıta değdi ama çarpmadı");
  dogrula(!carptiMi({ x: 10, y: 40 + r + 0.01 }, m, sarkit), "sarkıta değmeden çarptı");
  dogrula(!carptiMi({ x: 22, y: 30 }, m, sarkit), "sarkıtı geçtikten sonra çarptı");
  const dikit = [engelOlustur(m, 10, false, 20)]; // ucu y=60'ta
  dogrula(carptiMi({ x: 10, y: 60 - r + 0.01 }, m, dikit), "dikite değdi ama çarpmadı");
  dogrula(!carptiMi({ x: 10, y: 60 - r - 0.01 }, m, dikit), "dikite değmeden çarptı");
});

// ---------- Ateşböcekleri ve ışık ----------

test("TOPLANABİLİRLİK: böcek peşindeki pilot 200 mağarada çarpmadan bütün böcekleri toplar", () => {
  let enAz = Infinity;
  for (let tohum = 0; tohum < 200; tohum++) {
    // Böcekten böceğe geçerken daha hızlı savrulur; zamanında dönmek için biraz daha ileri bakar.
    const tur = pilotUcur(new Tur(tohum), 120, 0, 0.28, { toplar: true });
    dogrula(!tur.bitti, `tohum=${tohum}: pilot ${tur.metre} m'de çarptı`);
    dogrula(tur.kacan === 0, `tohum=${tohum}: ${tur.kacan} böcek kaçtı`);
    enAz = Math.min(enAz, tur.toplanan);
  }
  return `her turda en az ${enAz} böcek`;
});

test("Toplanan böcek bir kez sayılır, puan ve ışık verir", () => {
  const tur = new Tur(1);
  tur.yakit = 0.5;
  tur.bocekler = [{ x: 1, y: 50 }];
  tur.adim(true);
  tur.adim(true);
  dogrula(tur.toplanan === 1, `toplanan ${tur.toplanan}`);
  dogrula(tur.puan === tur.metre + AYAR.BOCEK_PUANI, `puan ${tur.puan}`);
  dogrula(tur.yakit > 0.8 && tur.yakit < 0.86, `yakıt ${tur.yakit}`);
});

test("Uzaktaki böcek toplanmaz, ışık en az ve en çok sınırını aşmaz", () => {
  const tur = new Tur(1);
  tur.bocekler = [{ x: 0, y: 50 + AYAR.TOPLAMA_UZAKLIGI + 1 }];
  tur.adim(true);
  dogrula(tur.toplanan === 0, "uzaktaki böcek toplandı");
  tur.bocekler = [{ x: 0, y: 50 }];
  tur.adim(true);
  dogrula(tur.isik <= 1, `ışık ${tur.isik}`);
  tur.yakit = 0;
  tur.adim(true);
  dogrula(tur.isik === AYAR.EN_AZ_ISIK, `ışık ${tur.isik}`);
});

// ---------- Parçacıklar ----------

function duzMagara() {
  const m = new Magara(rastgeleUretici(0));
  m.noktalar = [-1000, 0, 1000].map((x) => ({ x, ust: 20, alt: 80 }));
  m.duvarlar = () => ({ ust: 20, alt: 80 });
  return m;
}

test("Parçacıklar sayıca sınırlı kalır, duvarı geçmez ve sonunda yok olur", () => {
  const p = new Parcaciklar(rastgeleUretici(1));
  const magara = duzMagara();
  for (let i = 0; i < 20; i++) p.patlama(0, 50, 50, 200, ["#fff"]);
  dogrula(p.liste.length === 300, `${p.liste.length} parçacık birikti`);
  for (let i = 0; i < 120; i++) {
    p.ilerlet(1 / 60, magara);
    dogrula(p.liste.every((a) => a.y >= 20 && a.y <= 80), "parçacık duvarın içine girdi");
  }
  dogrula(p.liste.length === 0, `${p.liste.length} parçacık silinmedi`);
});

test("Kıvılcım sayısı ekranın hızına bağlı değil", () => {
  const say = (hz) => {
    const p = new Parcaciklar(rastgeleUretici(1));
    for (let i = 0; i < hz * 2; i++) p.iz(0, 50, 40, 1 / hz);
    return p.liste.length;
  };
  dogrula(Math.abs(say(30) - say(144)) <= 1, `30 Hz: ${say(30)}, 144 Hz: ${say(144)}`);
});

// ---------- Ses ----------

// Sesi hoparlöre değil belleğe çalar; en yüksek örneği döndürür (0 = tam sessizlik).
async function sesTepesi(cal, secenekler = {}) {
  const ctx = new OfflineAudioContext(1, 44100, 44100); // 1 saniye
  const ses = new Ses({ ...secenekler, baglamUret: () => ctx });
  ses.uyandir();
  cal(ses);
  const ornekler = (await ctx.startRendering()).getChannelData(0);
  return ornekler.reduce((enBuyuk, o) => Math.max(enBuyuk, Math.abs(o)), 0);
}

test("Her ses duyulur ve cızırdayacak kadar yüksek değildir", async () => {
  const ucus = { ucuyor: true, basili: true, vy: -60, hizOrani: 1 };
  const sesler = {
    baslangic: (s) => s.basla(),
    rekor: (s) => s.rekor(),
    topla: (s) => s.topla(1),
    carpma: (s) => s.carpma(),
    ucus: (s) => s.guncelle(ucus),
    hepsi: (s) => { s.guncelle(ucus); s.rekor(); s.topla(5); s.carpma(); },
  };
  const sonuc = [];
  for (const [ad, cal] of Object.entries(sesler)) {
    const tepe = await sesTepesi(cal);
    dogrula(tepe > 0.02 && tepe < 1, `${ad}: tepe ${tepe}`);
    sonuc.push(`${ad} ${tepe.toFixed(2)}`);
  }
  return sonuc.join(", ");
});

test("Ses kapalıyken tam sessizlik olur", async () => {
  const tepe = await sesTepesi((s) => { s.basla(); s.carpma(); s.rekor(); }, { acik: false });
  dogrula(tepe === 0, `tepe ${tepe}`);
});

test("Ses sistemi olmayan tarayıcıda oyun hata vermez", () => {
  const ses = new Ses({ baglamUret: () => { throw new Error("desteklenmiyor"); } });
  ses.uyandir();
  ses.basla();
  ses.carpma();
  ses.guncelle({ ucuyor: true, basili: true, vy: 0, hizOrani: 0 });
  ses.acKapat();
  ses.uyut();
});

// ---------- Çalıştır ve sayfaya yaz ----------

const liste = document.querySelector("#sonuclar");
const ozet = document.querySelector("#ozet");
let kalan = 0;

for (const { ad, fonksiyon } of testler) {
  ozet.textContent = `Çalışıyor: ${ad}`;
  await new Promise((devam) => setTimeout(devam, 0)); // tarayıcıya yazıyı göstermesi için fırsat ver

  const satir = document.createElement("li");
  const baslangic = performance.now();
  try {
    const not = await fonksiyon();
    const sure = Math.round(performance.now() - baslangic);
    satir.className = "gecti";
    satir.textContent = `GEÇTİ — ${ad}${not ? ` (${not})` : ""} · ${sure} ms`;
  } catch (hata) {
    kalan++;
    satir.className = "kaldi";
    satir.textContent = `KALDI — ${ad}: ${hata.message}`;
  }
  liste.append(satir);
}

ozet.textContent = kalan === 0 ? `${testler.length} testin hepsi geçti` : `${kalan} test kaldı`;
ozet.className = kalan === 0 ? "gecti" : "kaldi";
