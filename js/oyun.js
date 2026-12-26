// oyun.js — Parçaları birleştirir: girdi (tuş/dokunma), ekranlar, rekor ve oyun döngüsü.

import { AYAR, Tur, sinirla, yatayHiz } from "./mantik.js";
import { Cizer } from "./cizim.js";
import { Parcaciklar } from "./parcacik.js";
import { Ses } from "./ses.js";

const sec = (secici) => document.querySelector(secici);
const REKOR_ANAHTARI = "magara-ucusu-rekor";
const SES_ANAHTARI = "magara-ucusu-ses";
const BEKLEME = 0.6; // bitişten sonra bu kadar saniye basış sayılmaz: yanlışlıkla yeniden başlamasın

const yeniTohum = () => Math.floor(Math.random() * 2 ** 32);

// localStorage tarayıcıda küçük bir sözlük gibidir ama yalnızca YAZI saklar.
// Gizli sekmede kapalı olabilir; o zaman oyun rekorsuz çalışmaya devam etsin.
function oku(anahtar) {
  try {
    return localStorage.getItem(anahtar);
  } catch {
    return null;
  }
}

function yaz(anahtar, deger) {
  try {
    localStorage.setItem(anahtar, String(deger));
  } catch {
    // Saklanamadı: değer sayfa kapanana kadar bellekte kalır.
  }
}

// Oyunun bütün durumu. "ekran" şunlardan biridir: baslangic, oyun, durakladi, bitis
export const oyun = {
  ekran: "baslangic",
  tur: new Tur(yeniTohum()),
  rekor: Number(oku(REKOR_ANAHTARI)) || 0,
  rekorKutlandi: false, // bu turda rekor patlaması yapıldı mı?
  kutlananBocek: 0,     // efekti gösterilmiş böcek sayısı
  fenerIsigi: 1,        // ekrandaki ışık; gerçek değere yumuşakça yaklaşır
  bitisZamani: 0,
  parcaciklar: new Parcaciklar(),
  ses: new Ses({ acik: oku(SES_ANAHTARI) !== "kapali" }),
};

const cizer = new Cizer(sec("#tuval"));

// ---------- Ekranlar ----------

function ekranaGec(ekran, { baslik = "", aciklama = "", rekor = "", eylem = "" } = {}) {
  oyun.ekran = ekran;
  sec("#baslik").textContent = baslik;
  sec("#aciklama").textContent = aciklama;
  sec("#rekor").textContent = rekor;
  sec("#eylem").textContent = eylem;
  sec("#ekran").hidden = ekran === "oyun";
  sec("#ekran").classList.toggle("gecikmeli", ekran === "bitis"); // önce patlama görünsün
  sec("#gosterge").hidden = ekran === "baslangic" || ekran === "bitis";
}

function baslangicEkrani() {
  ekranaGec("baslangic", {
    baslik: "Mağara Uçuşu",
    aciklama: "Basılı tut: fenerin yükselir. Bırak: düşer. Ateşböceklerini topla, ışığın azalmasın!",
    rekor: oyun.rekor > 0 ? `Rekorun: ${oyun.rekor} puan` : "",
    eylem: "Başlamak için dokun ya da boşluğa bas",
  });
}

function oyunaBasla() {
  oyun.tur = new Tur(yeniTohum());
  oyun.parcaciklar = new Parcaciklar();
  oyun.rekorKutlandi = false;
  oyun.kutlananBocek = 0;
  oyun.ses.basla();
  ekranaGec("oyun");
}

function oyunuBitir(zaman) {
  const { puan, metre, toplanan } = oyun.tur;
  const yeniRekor = puan > oyun.rekor;
  if (yeniRekor) {
    oyun.rekor = puan;
    yaz(REKOR_ANAHTARI, puan);
  }
  oyun.bitisZamani = zaman;
  const { x, y } = oyun.tur.gemi;
  oyun.parcaciklar.patlama(x, y, 70, 60, ["#ffae4a", "#ffe0a0", "#ff7a3c"]); // kıvılcımlar
  oyun.parcaciklar.patlama(x, y, 25, 40, ["#d6c4ff", "#f3ecff"]); // cam kırıkları
  oyun.ses.carpma();
  ekranaGec("bitis", {
    baslik: `${puan} puan`,
    aciklama: `${yeniRekor ? "Yeni rekor!" : "Fenerin söndü."} ${metre} m uçtun, ${toplanan} ateşböceği topladın.`,
    rekor: `Rekorun: ${oyun.rekor} puan`,
    eylem: "Tekrar uçmak için dokun ya da boşluğa bas",
  });
}

function duraklat() {
  basilanlar.clear();
  oyun.ses.uyut();
  if (oyun.ekran !== "oyun") return;
  ekranaGec("durakladi", { baslik: "Duraklatıldı", eylem: "Devam etmek için dokun ya da boşluğa bas" });
}

// ---------- Girdi ----------

// Basılı olan her şey (tuşlar, fare, parmaklar). Python'daki set ile aynı.
// Tek bir true/false yetmezdi: iki parmaktan biri kalkınca gemi düşmemeli.
const basilanlar = new Set();

function basildi(kaynak) {
  basilanlar.add(kaynak);
  oyun.ses.uyandir();
  if (oyun.ekran === "baslangic") oyunaBasla();
  else if (oyun.ekran === "durakladi") ekranaGec("oyun");
  else if (oyun.ekran === "bitis" && performance.now() / 1000 - oyun.bitisZamani > BEKLEME) oyunaBasla();
}

const oyunTuslari = ["Space", "ArrowUp"];

window.addEventListener("keydown", (olay) => {
  if (olay.code === "KeyM" && !olay.repeat) sesiAcKapat();
  if (!oyunTuslari.includes(olay.code)) return;
  olay.preventDefault(); // boşluk sayfayı kaydırmasın
  if (!olay.repeat) basildi(olay.code); // basılı tutulan tuş sürekli olay gönderir, ilkini al
});
window.addEventListener("keyup", (olay) => basilanlar.delete(olay.code));

// "pointer" olayları fareyi, parmağı ve kalemi tek yerden yönetir.
window.addEventListener("pointerdown", (olay) => {
  if (olay.button === 0) basildi(`isaretci-${olay.pointerId}`);
});
for (const ad of ["pointerup", "pointercancel"]) {
  window.addEventListener(ad, (olay) => {
    basilanlar.delete(`isaretci-${olay.pointerId}`);
    // Telefonda tarayıcı sese ancak parmak KALKINCA izin verir; o yüzden burada da deneriz.
    if (ad === "pointerup") oyun.ses.uyandir();
  });
}
window.addEventListener("contextmenu", (olay) => olay.preventDefault()); // uzun basınca menü çıkmasın

// Ses düğmesi (ya da M tuşu)
const sesDugmesi = sec("#ses");

function sesYazisi() {
  sesDugmesi.textContent = oyun.ses.acik ? "Ses: açık" : "Ses: kapalı";
}

function sesiAcKapat() {
  oyun.ses.uyandir();
  yaz(SES_ANAHTARI, oyun.ses.acKapat() ? "acik" : "kapali");
  sesYazisi();
}

sesDugmesi.addEventListener("click", () => {
  sesiAcKapat();
  sesDugmesi.blur(); // odak düğmede kalırsa boşluk tuşu ona da basardı
});
// Düğmeye dokunmak gemiyi uçurmasın: olay window'daki dinleyiciye ulaşmadan durur.
sesDugmesi.addEventListener("pointerdown", (olay) => olay.stopPropagation());
sesYazisi();

// Başka pencereye geçilince ya da telefona bildirim gelince oyunu durdur.
window.addEventListener("blur", duraklat);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) duraklat();
});
window.addEventListener("resize", () => cizer.boyutlandir());

// ---------- Oyun döngüsü ----------

let oncekiZaman = performance.now() / 1000;
let yazilanPuan = -1;

// Parçacıkları ve sürekli sesleri o anki duruma göre günceller.
function susleriGuncelle(gecenSure, basili) {
  const { tur, parcaciklar, ses } = oyun;
  const ucuyor = oyun.ekran === "oyun";
  const hiz = yatayHiz(tur.gemi.x);
  const dt = Math.min(gecenSure, 0.1);

  if (ucuyor && basili) {
    const { x, y } = tur.cizimKonumu();
    parcaciklar.iz(x, y, hiz, dt);
  }
  if (ucuyor && !oyun.rekorKutlandi && oyun.rekor > 0 && tur.puan > oyun.rekor) {
    oyun.rekorKutlandi = true;
    parcaciklar.patlama(tur.gemi.x, tur.gemi.y, 60, 55, ["#ffe08a", "#fff6d0", "#b48cff"], hiz * 1.3);
    ses.rekor();
  }
  if (tur.toplanan > oyun.kutlananBocek) {
    oyun.kutlananBocek = tur.toplanan;
    parcaciklar.patlama(tur.gemi.x, tur.gemi.y, 22, 32, ["#cdff6e", "#f2ffc4"], hiz * 1.2);
    ses.topla(tur.toplanan);
  }
  // Işık bir anda sıçramasın: her karede farkın bir kısmını kapat.
  oyun.fenerIsigi += (tur.isik - oyun.fenerIsigi) * (1 - Math.exp(-6 * dt));
  if (oyun.ekran !== "durakladi") parcaciklar.ilerlet(dt, tur.magara);

  const hizOrani = (hiz - AYAR.ILK_HIZ) / (AYAR.SON_HIZ - AYAR.ILK_HIZ);
  ses.guncelle({ ucuyor, basili, vy: tur.gemi.vy, hizOrani });
}

// Tarayıcı bu fonksiyonu ekranı her yenilediğinde çağırır (60 Hz ekranda saniyede 60 kez).
// Python'daki "while True" burada olmaz: sayfa kilitlenirdi.
function kare() {
  const zaman = performance.now() / 1000;
  const gecenSure = zaman - oncekiZaman; // delta time
  oncekiZaman = zaman;
  const basili = basilanlar.size > 0;

  if (oyun.ekran === "oyun") {
    oyun.tur.ilerlet(gecenSure, basili);
    if (oyun.tur.bitti) oyunuBitir(zaman);
  }
  susleriGuncelle(gecenSure, basili);

  if (oyun.tur.puan !== yazilanPuan) {
    yazilanPuan = oyun.tur.puan;
    sec("#puan").textContent = yazilanPuan;
  }

  // Oyun bitince fenerin ışığı yarım saniyede kısılır.
  const isik = oyun.ekran === "bitis" ? sinirla(1 - (zaman - oyun.bitisZamani) * 1.6, 0.3, 1) : 1;
  cizer.ciz(oyun.tur, oyun.parcaciklar.liste, { basili: basili && oyun.ekran === "oyun", zaman, isik, fenerIsigi: oyun.fenerIsigi });

  requestAnimationFrame(kare);
}

baslangicEkrani();
requestAnimationFrame(kare);
