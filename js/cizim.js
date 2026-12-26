// cizim.js — Oyunun o anki durumunu Canvas'a çizer. Hiçbir kuralı değiştirmez, sadece bakar.

import { AYAR, sinirla } from "./mantik.js";

const EN_AZ_GENISLIK = 120; // ekranda yatayda en az bu kadar birim görünsün
const ISIK_UZAKLIGI = 115;  // fenerin aydınlattığı uzaklık: geniş ekranın haksız üstünlüğü olmasın

export class Cizer {
  constructor(tuval) {
    this.tuval = tuval;
    this.ctx = tuval.getContext("2d");
    this.boyutlandir();
  }

  // Dünya 100 birim yüksekliğinde. Dik tutulan telefonda ekran dar kalacağı için ölçeği
  // genişliğe göre seçeriz; üstte ve altta kalan yer kaya olarak görünür.
  boyutlandir() {
    const genislikPx = window.innerWidth;
    const yukseklikPx = window.innerHeight;
    // Yoğun telefon ekranlarında görüntü bulanık olmasın; 2'den fazlası gereksiz iş.
    const yogunluk = Math.min(window.devicePixelRatio || 1, 2);
    this.tuval.width = Math.round(genislikPx * yogunluk);
    this.tuval.height = Math.round(yukseklikPx * yogunluk);

    const olcek = Math.min(yukseklikPx / AYAR.DUNYA_YUKSEKLIGI, genislikPx / EN_AZ_GENISLIK);
    this.olcek = olcek * yogunluk;
    this.genislik = genislikPx / olcek;      // görünen alan, dünya birimiyle
    this.yukseklik = yukseklikPx / olcek;
    this.ustBosluk = (this.yukseklik - AYAR.DUNYA_YUKSEKLIGI) / 2;
    this.gemiEkranX = Math.min(this.genislik * 0.2, 40);
  }

  // fenerIsigi: yakıta göre aydınlatma gücü. isik: çarpınca kısılan parlaklık,
  // 0 (sönük) ile 1 (tam) arası. zaman: saniye; titreme ve kanat çırpma için.
  ciz(tur, parcaciklar, { basili, zaman, isik, fenerIsigi }) {
    const { ctx } = this;
    const konum = tur.cizimKonumu();
    const solX = konum.x - this.gemiEkranX;
    const titreme = 1 + 0.025 * Math.sin(zaman * 9) + 0.015 * Math.sin(zaman * 23);
    const erim = Math.max(1, ISIK_UZAKLIGI * titreme * isik * fenerIsigi);

    // Bundan sonra piksel değil dünya birimi kullanırız; kamera gemiyi izler.
    const k = this.olcek;
    ctx.setTransform(k, 0, 0, k, -solX * k, this.ustBosluk * k);

    // 1) Her yer kaya
    ctx.fillStyle = "#07040c";
    ctx.fillRect(solX, -this.ustBosluk, this.genislik, this.yukseklik);

    // 2) Tünelin içi: fenerden uzaklaştıkça kararan ışık
    this.#tunelYolu(tur.magara, solX);
    ctx.fillStyle = this.#isikGecisi(konum, erim, [
      [0, "#a8662f"], [0.12, "#6b3d33"], [0.45, "#35203f"], [1, "#170e27"],
    ]);
    ctx.fill();

    // 3) Havadaki tozlar
    this.#tozlar(tur.magara, solX, konum, erim);

    // 4) Duvar kenarları: ışığa yakınken altın, uzakta soluk mor
    ctx.lineWidth = 0.9;
    ctx.lineJoin = "round";
    ctx.strokeStyle = this.#isikGecisi(konum, erim, [
      [0, "#ffe0a0"], [0.35, "#e08a4a"], [0.75, "#7a4a86"], [1, "#3a2756"],
    ]);
    this.#duvarYolu(tur.magara, solX, "ust");
    ctx.stroke();
    this.#duvarYolu(tur.magara, solX, "alt");
    ctx.stroke();

    // 5) Sarkıt ve dikitler: duvardan ayırt edilsin diye pembemsi kenarlı
    ctx.strokeStyle = this.#isikGecisi(konum, erim, [
      [0, "#ffd0c0"], [0.35, "#f0788a"], [0.75, "#a0508c"], [1, "#6a3a74"],
    ]);
    this.#engeller(tur.engeller, solX);

    this.#bocekler(tur.bocekler, solX, zaman);
    this.#parcaciklar(parcaciklar);
    this.#gemi(konum, tur.gemi.vy, basili, zaman, isik);
  }

  #isikGecisi({ x, y }, erim, duraklar) {
    const gecis = this.ctx.createRadialGradient(x, y, 0, x, y, erim);
    for (const [yer, renk] of duraklar) gecis.addColorStop(yer, renk);
    return gecis;
  }

  // Ekranda görünen duvar noktaları (kenarlardan birer fazlasıyla)
  #gorunen(magara, solX) {
    const [ilk, son] = magara.parcaAraligi(solX, solX + this.genislik);
    return magara.noktalar.slice(ilk, son + 2);
  }

  #duvarYolu(magara, solX, kenar) {
    this.ctx.beginPath();
    for (const n of this.#gorunen(magara, solX)) this.ctx.lineTo(n.x, n[kenar]);
  }

  // Tavanı soldan sağa, tabanı sağdan sola gezerek kapalı bir şekil oluşturur.
  #tunelYolu(magara, solX) {
    const noktalar = this.#gorunen(magara, solX);
    this.ctx.beginPath();
    for (const n of noktalar) this.ctx.lineTo(n.x, n.ust);
    for (const n of noktalar.reverse()) this.ctx.lineTo(n.x, n.alt);
    this.ctx.closePath();
  }

  // Tozların listesi tutulmaz: yerleri x'ten hesaplanır, aynı x hep aynı tozu verir.
  #tozlar(magara, solX, konum, erim) {
    const { ctx } = this;
    ctx.fillStyle = "#ffd890";
    const aralik = 7;
    for (let i = Math.floor(solX / aralik); i * aralik < solX + this.genislik; i++) {
      const sahte = Math.abs(Math.sin(i * 127.1) * 43758.5) % 1; // 0-1 arası, i'ye bağlı
      const x = i * aralik + sahte * aralik;
      const { ust, alt } = magara.duvarlar(x);
      const y = ust + (alt - ust) * ((sahte * 7.3) % 1);
      const uzaklik = Math.hypot(x - konum.x, y - konum.y);
      ctx.globalAlpha = 0.55 * sinirla(1 - uzaklik / erim, 0, 1);
      ctx.beginPath();
      ctx.arc(x, y, 0.2 + sahte * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  #engeller(liste, solX) {
    const { ctx } = this;
    const w = AYAR.ENGEL_YARI_GENISLIK;
    ctx.fillStyle = "#07040c"; // kayayla aynı renk
    for (const e of liste) {
      if (e.x < solX - w || e.x > solX + this.genislik + w) continue; // ekranda değil
      const iceri = e.ustte ? -1 : 1; // kayanın içine doğru
      const kenarlar = new Path2D(); // saklanıp yeniden kullanılabilen bir yol
      kenarlar.moveTo(e.x - w, e.solY);
      kenarlar.lineTo(e.x, e.ucY);
      kenarlar.lineTo(e.x + w, e.sagY);
      // Dolgu kayanın biraz içine taşar ki kökteki duvar çizgisi örtülsün.
      const govde = new Path2D(kenarlar);
      govde.lineTo(e.x + w, e.sagY + iceri);
      govde.lineTo(e.x, e.kokY + iceri);
      govde.lineTo(e.x - w, e.solY + iceri);
      ctx.fill(govde);
      ctx.stroke(kenarlar);
    }
  }

  // Ateşböcekleri kendi ışığını saçar: fener sönükken bile uzaktan görünürler.
  #bocekler(liste, solX, zaman) {
    const { ctx } = this;
    for (const b of liste) {
      if (b.x < solX - 8 || b.x > solX + this.genislik + 8) continue; // ekranda değil
      const y = b.y + Math.sin(zaman * 3 + b.x) * 0.6; // havada hafifçe salınır
      const nabiz = 0.75 + 0.25 * Math.sin(zaman * 5 + b.x);

      const hale = ctx.createRadialGradient(b.x, y, 0, b.x, y, 7);
      hale.addColorStop(0, `rgb(205 255 110 / ${0.7 * nabiz})`);
      hale.addColorStop(1, "rgb(150 230 70 / 0%)");
      ctx.fillStyle = hale;
      ctx.beginPath();
      ctx.arc(b.x, y, 7, 0, Math.PI * 2);
      ctx.fill();

      const acilma = 0.6 + 0.3 * Math.sin(zaman * 40 + b.x);
      ctx.fillStyle = "rgb(230 245 255 / 55%)";
      for (const yon of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(b.x + yon * 0.8, y - 1, 0.45, 1.1, yon * acilma, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#f2ffc4";
      ctx.beginPath();
      ctx.ellipse(b.x, y, 0.8, 1.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Ömrü azaldıkça küçülüp soluklaşırlar.
  #parcaciklar(liste) {
    const { ctx } = this;
    ctx.globalCompositeOperation = "lighter"; // üst üste binen renkler toplanır: ışık gibi parlar
    for (const p of liste) {
      const kalan = p.omur / p.tamOmur;
      ctx.globalAlpha = kalan;
      ctx.fillStyle = p.renk;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.boy * (0.4 + 0.6 * kalan), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  // Ateşböceği feneri: tepesinde iki kanat, ortasında ışık taşıyan küçük bir fener.
  #gemi({ x, y }, vy, basili, zaman, isik) {
    const { ctx } = this;
    ctx.save(); // ayarları sakla; aşağıdaki kaydırma ve döndürme sadece gemiyi etkilesin
    ctx.translate(x, y);
    ctx.rotate((vy / AYAR.EN_YUKSEK_DIKEY_HIZ) * 0.4);

    // Kanatlar: tuş basılıyken hızlı çırpar
    const cirpma = Math.sin(zaman * (basili ? 55 : 14)) * (basili ? 0.6 : 0.25);
    ctx.fillStyle = "rgb(214 196 255 / 60%)";
    for (const yon of [-1, 1]) {
      ctx.save();
      ctx.translate(0, -1.7);
      ctx.rotate(yon * (0.75 + cirpma));
      ctx.beginPath();
      ctx.ellipse(0, -1.7, 0.75, 1.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Işığın çevresindeki hale
    const hale = ctx.createRadialGradient(0, 0, 0, 0, 0, 6);
    hale.addColorStop(0, `rgb(255 214 130 / ${0.75 * isik})`);
    hale.addColorStop(1, "rgb(255 170 60 / 0%)");
    ctx.fillStyle = hale;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();

    // Cam, sonra üst ve alt metal kapak
    ctx.fillStyle = isik > 0.5 ? "#fff0c0" : "#6e5a55";
    ctx.beginPath();
    ctx.ellipse(0, 0, 1.6, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#4b2f52";
    ctx.fillRect(-1.3, -2.2, 2.6, 0.8);
    ctx.fillRect(-1.3, 1.4, 2.6, 0.8);
    ctx.restore();
  }
}
