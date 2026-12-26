// parcacik.js — Kıvılcım ve cam kırığı gibi küçük, kısa ömürlü süsler.
//
// Her parçacık bir sözlüktür (Python: dict): nerede, hangi hızla gidiyor, ne kadar ömrü kaldı.
// Yüzlercesi birlikte ateş ya da patlama gibi görünür. Oyunun kurallarını hiç etkilemezler.

const EN_COK = 300;            // eski telefonlar da rahat çizebilsin
const YERCEKIMI = 45;          // birim/saniye²
const SURTUNME = 1.6;          // büyüdükçe parçacıklar havada daha çabuk yavaşlar
const SANIYEDE_KIVILCIM = 45;

export class Parcaciklar {
  constructor(rastgele = Math.random) {
    this.rastgele = rastgele;
    this.liste = [];
    this.kivilcimBorcu = 0;
  }

  #arasi(enAz, enCok) {
    return enAz + (enCok - enAz) * this.rastgele();
  }

  #ekle(x, y, vx, vy, omur, boy, renk) {
    if (this.liste.length >= EN_COK) this.liste.shift(); // yer yoksa en eskisini at (list.pop(0))
    this.liste.push({ x, y, vx, vy, omur, tamOmur: omur, boy, renk });
  }

  // Tuş basılıyken fenerin altından çıkan kıvılcımlar.
  // "Her karede 1 tane" deseydik 144 Hz ekranda iz iki kat yoğun olurdu. Onun yerine geçen süreye
  // göre borç biriktirir, borç 1'i geçtikçe bir kıvılcım çıkarırız.
  iz(x, y, gemiHizi, dt) {
    this.kivilcimBorcu += SANIYEDE_KIVILCIM * dt;
    while (this.kivilcimBorcu >= 1) {
      this.kivilcimBorcu -= 1;
      const renk = this.rastgele() < 0.3 ? "#fff0c0" : "#ffae4a";
      this.#ekle(
        x + this.#arasi(-0.8, 0.8), y + 2.2,
        gemiHizi * this.#arasi(0.2, 0.5), this.#arasi(12, 34),
        this.#arasi(0.35, 0.9), this.#arasi(0.25, 0.6), renk,
      );
    }
  }

  // Bir noktadan her yöne saçılma. tasima: patlayan şeyin yatay hızı; gemi uçarken patlama da
  // onunla birlikte gitsin diye her parçacığa eklenir.
  patlama(x, y, adet, enCokHiz, renkler, tasima = 0) {
    for (let i = 0; i < adet; i++) {
      const aci = this.#arasi(0, Math.PI * 2);
      const hiz = this.#arasi(0.15, 1) * enCokHiz;
      const renk = renkler[Math.floor(this.rastgele() * renkler.length)];
      this.#ekle(
        x, y, tasima + Math.cos(aci) * hiz, Math.sin(aci) * hiz,
        this.#arasi(0.5, 1.6), this.#arasi(0.3, 0.9), renk,
      );
    }
  }

  // Hepsini dt saniye ilerletir. Duvara değen seker, ömrü biten silinir.
  ilerlet(dt, magara) {
    const yavaslama = Math.exp(-SURTUNME * dt); // kare hızından bağımsız sürtünme
    for (const p of this.liste) {
      p.omur -= dt;
      p.vx *= yavaslama;
      p.vy = p.vy * yavaslama + YERCEKIMI * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const { ust, alt } = magara.duvarlar(p.x);
      if (p.y < ust) {
        p.y = ust;
        p.vy = Math.abs(p.vy) * 0.4;
      } else if (p.y > alt) {
        p.y = alt;
        p.vy = -Math.abs(p.vy) * 0.4;
      }
    }
    // Python: [p for p in liste if p["omur"] > 0]
    this.liste = this.liste.filter((p) => p.omur > 0);
  }
}
