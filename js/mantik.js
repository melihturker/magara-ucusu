// mantik.js — Oyunun kuralları: mağara üretimi, fizik ve çarpışma.
//
// Bu dosya ekranı, klavyeyi, tarayıcıyı BİLMEZ; sadece sayılarla çalışır.
// Bu sayede testler.js aynı kuralları hiçbir şey çizmeden deneyebilir.
//
// Python'dan gelenler için:
//   export  -> bu ad başka dosyadan "import" edilebilir (Python'da her ad zaten edilebilir)
//   const   -> yeniden atanamayan değişken,  let -> atanabilen değişken
//   this    -> self (ama parametre olarak yazılmaz)
//
// Birimler: Dünyanın yüksekliği her ekranda 100 birimdir. y AŞAĞI doğru artar (Canvas gibi).
// Hızlar "birim/saniye", ivmeler "birim/saniye²" cinsindendir.

export const AYAR = {
  DUNYA_YUKSEKLIGI: 100,

  // Gemi
  GEMI_YARICAPI: 2.2,
  YUKSELME_IVMESI: 130,   // tuş basılıyken yukarı
  DUSME_IVMESI: 110,      // tuş bırakılınca aşağı
  EN_YUKSEK_DIKEY_HIZ: 60,
  KALKIS_GUCU: 0.2,       // ivmeler oyunun başında bu oranla başlar, tek dokunuşta çakılma olmasın
  KALKIS_MESAFESI: 100,   // bu uzaklıkta (yaklaşık 2 saniye) tam güce ulaşır

  // Zorluk: oyun başındaki değerden sondaki değere yumuşakça yaklaşır
  ILK_HIZ: 42,
  SON_HIZ: 88,
  ILK_ACIKLIK: 62,        // tavan ile taban arası
  SON_ACIKLIK: 26,
  ZORLUK_MESAFESI: 2800,  // büyüdükçe oyun daha yavaş zorlaşır

  // Mağara
  NOKTA_ARALIGI: 10,      // duvar noktaları arasındaki yatay uzaklık
  KENAR_PAYI: 4,          // tünel, dünyanın kenarına bundan fazla yaklaşmaz
  PURUZ: 4,               // duvarlardaki rastgele girintinin en büyüğü
  DUZ_BASLANGIC: 120,     // ilk kısım düzdür, oyuncu ısınsın
  REHBER_HIZI: 30,        // görünmez rehberin sınırları: geminin yaklaşık YARISI
  REHBER_IVMESI: 55,

  // Engeller: tavandan inen sarkıtlar, yerden yükselen dikitler
  ENGEL_ILK_X: 450,       // yaklaşık 90 metre: oyuncu önce uçmaya alışsın
  ENGEL_ARASI_EN_AZ: 220,
  ENGEL_ARASI_EN_COK: 380,
  ENGEL_YARI_GENISLIK: 5,
  ENGEL_ORANI: 0.55,      // tünelin en çok bu kadarını kapatır; yarıdan az olsa ortada durmak yeterdi
  GECIT_EN_AZ: 18,        // sivri ucun karşısında her zaman kalan boşluk

  // Ateşböcekleri ve fenerin ışığı
  BOCEK_ILK_X: 200,       // ilk ateşböceğinin yeri
  BOCEK_ARASI_EN_AZ: 130, // iki böcek arasındaki uzaklık bu ikisinin arasında rastgeledir
  BOCEK_ARASI_EN_COK: 260,
  TOPLAMA_UZAKLIGI: 5.5,  // gemi bu kadar yaklaşınca toplanır (biraz cömert: oyuncu sevinsin)
  BOCEK_PUANI: 5,
  BOCEK_ENGEL_PAYI: 55,   // engele bundan yakın düşen böcek, engelin geçidine taşınır
  ISIK_SURESI: 20,        // hiç toplamazsan ışığın en aza inmesi kaç saniye sürer
  BOCEK_ISIGI: 0.35,      // her böcek yakıtın bu kadarını geri doldurur
  EN_AZ_ISIK: 0.5,        // ışık bunun altına inmez: oyun zorlaşır ama oynanmaz olmaz

  URETIM_UZAKLIGI: 400,   // geminin ne kadar ilerisi hazır tutulur
  ADIM: 1 / 120,          // fizik her zaman bu kadarlık adımlarla ilerler (saniye)
  BIRIM_BASINA_PUAN: 0.2, // 5 birim = 1 metre
};

// Bir sayıyı iki sınır arasında tutar. Python: max(alt, min(ust, deger))
export function sinirla(deger, alt, ust) {
  return Math.max(alt, Math.min(ust, deger));
}

// Tohumlu rastgele sayı üreteci (mulberry32 algoritması). Python: random.Random(tohum).random
// Math.random() tohum kabul etmez; aynı tohum aynı mağarayı versin diye kendimiz yazıyoruz.
// Geriye bir FONKSİYON döndürür; o fonksiyon "durum" değişkenini hatırlar (closure).
export function rastgeleUretici(tohum) {
  let durum = tohum >>> 0;
  return () => {
    durum = (durum + 0x6d2b79f5) >>> 0;
    let t = durum;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 0'dan başlayıp 1'e yaklaşan zorluk. Önce hızlı, sonra yavaş artar.
function zorluk(x) {
  return 1 - Math.exp(-Math.max(0, x) / AYAR.ZORLUK_MESAFESI);
}

export function yatayHiz(x) {
  return AYAR.ILK_HIZ + (AYAR.SON_HIZ - AYAR.ILK_HIZ) * zorluk(x);
}

export function tunelAcikligi(x) {
  return AYAR.ILK_ACIKLIK + (AYAR.SON_ACIKLIK - AYAR.ILK_ACIKLIK) * zorluk(x);
}

export class Magara {
  // aciklik: x'e göre tünel açıklığını veren fonksiyon. Testler bozuk bir mağara
  // deneyebilsin diye değiştirilebilir (Python'daki varsayılan argüman gibi).
  constructor(rastgele, aciklik = tunelAcikligi) {
    this.rastgele = rastgele;
    this.aciklik = aciklik;
    this.noktalar = []; // her biri: {x, ust, alt}
    this.rehber = { y: 50, vy: 0, hedef: 50, kalanSure: 0 };
    this.siradakiX = -300; // geminin arkası da boş görünmesin
  }

  // Mağarayı en az sonX'e kadar uzatır.
  uret(sonX) {
    while (this.siradakiX <= sonX) this.#noktaEkle();
  }

  // Arkada kalan noktaları siler; yoksa uzun oyunda bellek sürekli büyürdü.
  temizle(x) {
    let silinecek = 0;
    while (silinecek < this.noktalar.length - 2 && this.noktalar[silinecek + 1].x < x) silinecek++;
    if (silinecek > 0) this.noktalar.splice(0, silinecek);
  }

  // Verilen x'te tavan (ust) ve taban (alt) yüksekliği: iki nokta arasında doğrusal geçiş.
  duvarlar(x) {
    const i = this.#parca(x);
    const a = this.noktalar[i];
    const b = this.noktalar[i + 1];
    const oran = (x - a.x) / (b.x - a.x);
    return { ust: a.ust + (b.ust - a.ust) * oran, alt: a.alt + (b.alt - a.alt) * oran };
  }

  // [x1, x2] aralığına değen duvar parçalarının ilk ve son sırası.
  parcaAraligi(x1, x2) {
    return [this.#parca(x1), this.#parca(x2)];
  }

  // Baştaki # işareti: sadece sınıfın içinden çağrılabilir (Python'daki _ad geleneğinin zorunlusu)
  #parca(x) {
    const i = Math.floor((x - this.noktalar[0].x) / AYAR.NOKTA_ARALIGI);
    return sinirla(i, 0, this.noktalar.length - 2);
  }

  #noktaEkle() {
    const x = this.siradakiX;
    const r = this.rehber;
    const yariAciklik = this.aciklik(x) / 2;

    if (x > AYAR.DUZ_BASLANGIC) {
      // Geminin iki nokta arasını geçme süresi. Oyun hızlandıkça kısalır; rehber de o sürede
      // daha az yer değiştirir. Yani hız arttıkça tünelin eğimi kendiliğinden yumuşar.
      const dt = AYAR.NOKTA_ARALIGI / yatayHiz(x);

      r.kalanSure -= dt;
      if (r.kalanSure <= 0) {
        const enUst = AYAR.KENAR_PAYI + yariAciklik;
        const enAlt = AYAR.DUNYA_YUKSEKLIGI - enUst;
        r.hedef = enUst + (enAlt - enUst) * this.rastgele();
        r.kalanSure = 0.7 + 1.1 * this.rastgele();
      }

      // Hedefe uzakken hızlı, yaklaşınca yavaş git; ama hız ve ivme sınırını asla aşma.
      const istenen = sinirla((r.hedef - r.y) * 2, -AYAR.REHBER_HIZI, AYAR.REHBER_HIZI);
      const enCok = AYAR.REHBER_IVMESI * dt;
      r.vy += sinirla(istenen - r.vy, -enCok, enCok);
      r.y += r.vy * dt;
    }

    // Pürüz duvarı yalnızca DIŞARI iter; tünel hiçbir zaman hesaplanandan dar olmaz.
    this.noktalar.push({
      x,
      ust: r.y - yariAciklik - AYAR.PURUZ * this.rastgele(),
      alt: r.y + yariAciklik + AYAR.PURUZ * this.rastgele(),
    });
    this.siradakiX += AYAR.NOKTA_ARALIGI;
  }
}

// Gemiyi dt saniye ilerletir: ivme hızı, hız da konumu değiştirir.
export function gemiyiIlerlet(gemi, basili, dt) {
  const guc = sinirla(gemi.x / AYAR.KALKIS_MESAFESI, AYAR.KALKIS_GUCU, 1);
  const ivme = guc * (basili ? -AYAR.YUKSELME_IVMESI : AYAR.DUSME_IVMESI);
  const sinir = AYAR.EN_YUKSEK_DIKEY_HIZ;
  gemi.vy = sinirla(gemi.vy + ivme * dt, -sinir, sinir);
  gemi.y += gemi.vy * dt;
  gemi.x += yatayHiz(gemi.x) * dt;
}

// Bir noktanın, (x1,y1)-(x2,y2) doğru parçasına en kısa uzaklığı.
function parcayaUzaklik(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = sinirla(((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

// x'te bir engel oluşturur. ustte: true = sarkıt, false = dikit.
// x bir duvar noktasına denk gelmeli: engelin kökü o noktada kayaya tam oturur.
export function engelOlustur(magara, x, ustte, uzunluk) {
  const kenar = ustte ? "ust" : "alt";
  const w = AYAR.ENGEL_YARI_GENISLIK;
  const kokY = magara.duvarlar(x)[kenar];
  return {
    x,
    ustte,
    kokY,
    solY: magara.duvarlar(x - w)[kenar],
    sagY: magara.duvarlar(x + w)[kenar],
    ucY: ustte ? kokY + uzunluk : kokY - uzunluk,
  };
}

// Engelin yanından geçilebilecek boşluk.
export function engelGecidi(engel, magara) {
  const { ust, alt } = magara.duvarlar(engel.x);
  return engel.ustte ? { ust: engel.ucY, alt } : { ust, alt: engel.ucY };
}

function engeleDegdiMi(gemi, engel) {
  const w = AYAR.ENGEL_YARI_GENISLIK;
  const r = AYAR.GEMI_YARICAPI;
  if (Math.abs(gemi.x - engel.x) > w + r) return false; // uzakta: hesaba gerek yok
  // Gemi adım başına 1 birimden az ilerler; içeri girmeden önce mutlaka iki kenardan birine değer.
  return (
    parcayaUzaklik(gemi.x, gemi.y, engel.x - w, engel.solY, engel.x, engel.ucY) < r ||
    parcayaUzaklik(gemi.x, gemi.y, engel.x, engel.ucY, engel.x + w, engel.sagY) < r
  );
}

// Gemi bir daire sayılır: merkezi tünelin dışındaysa ya da duvara yarıçapından yakınsa çarpmıştır.
export function carptiMi(gemi, magara, engeller = []) {
  const { ust, alt } = magara.duvarlar(gemi.x);
  if (gemi.y <= ust || gemi.y >= alt) return true;

  const r = AYAR.GEMI_YARICAPI;
  const [ilk, son] = magara.parcaAraligi(gemi.x - r, gemi.x + r);
  for (let i = ilk; i <= son; i++) {
    const a = magara.noktalar[i];
    const b = magara.noktalar[i + 1];
    if (parcayaUzaklik(gemi.x, gemi.y, a.x, a.ust, b.x, b.ust) < r) return true;
    if (parcayaUzaklik(gemi.x, gemi.y, a.x, a.alt, b.x, b.alt) < r) return true;
  }
  return engeller.some((engel) => engeleDegdiMi(gemi, engel)); // Python: any(...)
}

// Bir oyun turu: gemi + mağara + zaman.
export class Tur {
  constructor(tohum, aciklik = tunelAcikligi) {
    this.magara = new Magara(rastgeleUretici(tohum), aciklik);
    this.magara.uret(AYAR.URETIM_UZAKLIGI);
    this.gemi = { x: 0, y: 50, vy: 0 };
    this.onceki = { x: 0, y: 50 };
    this.birikenSure = 0;
    this.bitti = false;

    // Engellerin ve böceklerin ayrı rastgele üreteçleri var: birinin ayarını değiştirmek
    // mağarayı değiştirmez.
    this.engelRastgele = rastgeleUretici(tohum + 2000003);
    this.engeller = [];
    this.siradakiEngelX = AYAR.ENGEL_ILK_X;
    this.#engelUret(); // böceklerden önce: böcekler engellere göre yerleşir

    this.bocekRastgele = rastgeleUretici(tohum + 1000003);
    this.bocekler = []; // her biri: {x, y}
    this.siradakiBocekX = AYAR.BOCEK_ILK_X;
    this.toplanan = 0;
    this.kacan = 0;
    this.yakit = 1; // 1 = dolu, 0 = boş
    this.#bocekUret();
  }

  // "get": parantezsiz okunur (tur.puan). Python'daki @property ile aynı.
  get metre() {
    return Math.floor(this.gemi.x * AYAR.BIRIM_BASINA_PUAN);
  }

  get puan() {
    return this.metre + this.toplanan * AYAR.BOCEK_PUANI;
  }

  // Fenerin parlaklığı: EN_AZ_ISIK ile 1 arası.
  get isik() {
    return AYAR.EN_AZ_ISIK + (1 - AYAR.EN_AZ_ISIK) * this.yakit;
  }

  #engelUret() {
    while (this.siradakiEngelX < this.gemi.x + AYAR.URETIM_UZAKLIGI - 2 * AYAR.NOKTA_ARALIGI) {
      const x = this.siradakiEngelX;
      const { ust, alt } = this.magara.duvarlar(x);
      const aciklik = alt - ust;
      const enUzun = Math.min(aciklik * AYAR.ENGEL_ORANI, aciklik - AYAR.GECIT_EN_AZ);
      const ustte = this.engelRastgele() < 0.5;
      const uzunluk = enUzun * (0.6 + 0.4 * this.engelRastgele());
      if (uzunluk > 0) this.engeller.push(engelOlustur(this.magara, x, ustte, uzunluk));

      const fark = AYAR.ENGEL_ARASI_EN_COK - AYAR.ENGEL_ARASI_EN_AZ;
      const ara = AYAR.ENGEL_ARASI_EN_AZ + fark * this.engelRastgele();
      // Duvar noktalarına denk gelsin diye aralığın katına yuvarla.
      this.siradakiEngelX += Math.round(ara / AYAR.NOKTA_ARALIGI) * AYAR.NOKTA_ARALIGI;
    }
  }

  // Böcekler tünelin orta yarısına konur; duvara yapışık, alınması imkânsız böcek olmaz.
  // Engele yakın düşen böcek geçidin ortasına taşınır ve doğru yolu gösterir.
  #bocekUret() {
    while (this.siradakiBocekX < this.gemi.x + AYAR.URETIM_UZAKLIGI - 2 * AYAR.BOCEK_ENGEL_PAYI) {
      const x = this.siradakiBocekX;
      const sans = this.bocekRastgele();
      const engel = this.engeller.find((e) => Math.abs(e.x - x) < AYAR.BOCEK_ENGEL_PAYI);
      if (engel) {
        const { ust, alt } = engelGecidi(engel, this.magara);
        this.bocekler.push({ x: engel.x, y: ust + (alt - ust) * (0.4 + 0.2 * sans) });
      } else {
        const { ust, alt } = this.magara.duvarlar(x);
        this.bocekler.push({ x, y: ust + (alt - ust) * (0.25 + 0.5 * sans) });
      }
      const fark = AYAR.BOCEK_ARASI_EN_COK - AYAR.BOCEK_ARASI_EN_AZ;
      this.siradakiBocekX += AYAR.BOCEK_ARASI_EN_AZ + fark * this.bocekRastgele();
    }
  }

  #bocekTopla() {
    const { x, y } = this.gemi;
    const kalanlar = this.bocekler.filter((b) => Math.hypot(b.x - x, b.y - y) > AYAR.TOPLAMA_UZAKLIGI);
    const yeni = this.bocekler.length - kalanlar.length;
    this.toplanan += yeni;
    this.yakit = Math.min(1, this.yakit + yeni * AYAR.BOCEK_ISIGI);
    // Kaçırılıp ekranın gerisinde kalanları da unut.
    this.bocekler = kalanlar.filter((b) => b.x > x - AYAR.NOKTA_ARALIGI * 10);
    this.kacan += kalanlar.length - this.bocekler.length;
  }

  // Tek bir sabit fizik adımı.
  adim(basili) {
    if (this.bitti) return;
    this.onceki.x = this.gemi.x;
    this.onceki.y = this.gemi.y;
    gemiyiIlerlet(this.gemi, basili, AYAR.ADIM);
    this.magara.uret(this.gemi.x + AYAR.URETIM_UZAKLIGI);
    this.magara.temizle(this.gemi.x - AYAR.URETIM_UZAKLIGI);
    this.yakit = Math.max(0, this.yakit - AYAR.ADIM / AYAR.ISIK_SURESI);
    this.#engelUret();
    this.#bocekUret();
    this.#bocekTopla();
    this.engeller = this.engeller.filter((e) => e.x > this.gemi.x - AYAR.NOKTA_ARALIGI * 10);
    this.bitti = carptiMi(this.gemi, this.magara, this.engeller);
  }

  // Son kareden beri geçen süreyi (delta time) sabit adımlara böler. 60 Hz ekranda kare başına
  // yaklaşık 2, 144 Hz ekranda çoğunlukla 1 adım atılır; saniyedeki adım sayısı hep 120'dir.
  ilerlet(gecenSure, basili) {
    // Sekme donup geri gelirse gemi bir anda ışınlanmasın diye üst sınır var.
    this.birikenSure += Math.min(gecenSure, 0.1);
    while (this.birikenSure >= AYAR.ADIM && !this.bitti) {
      this.adim(basili);
      this.birikenSure -= AYAR.ADIM;
    }
  }

  // Çizim için konum: artan süre kadar iki adımın arasında bir yer. Hareket akıcı görünür.
  cizimKonumu() {
    const oran = this.bitti ? 1 : sinirla(this.birikenSure / AYAR.ADIM, 0, 1);
    return {
      x: this.onceki.x + (this.gemi.x - this.onceki.x) * oran,
      y: this.onceki.y + (this.gemi.y - this.onceki.y) * oran,
    };
  }
}
