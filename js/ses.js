// ses.js — Oyunun bütün sesleri. Ses dosyası yok: hepsi Web Audio ile o anda üretilir.
//
// Web Audio, gitar pedallarını kabloyla bağlamaya benzer:
//   kaynak (osilatör ya da gürültü) -> süzgeç -> ses düzeyi (gain) -> ana düzey -> hoparlör
// Osilatör düzenli bir titreşimdir; frekansı büyüdükçe ses incelir.

const ANA_DUZEY = 0.6;

export class Ses {
  // baglamUret: testler gerçek hoparlör yerine belleğe çalan bir bağlam verebilsin diye.
  constructor({ acik = true, baglamUret = () => new AudioContext() } = {}) {
    this.acik = acik;
    this.baglamUret = baglamUret;
    this.ctx = null;
  }

  // Tarayıcılar, kullanıcı sayfaya dokunmadan ses çalınmasına izin vermez.
  // Bu yüzden ses sistemi ilk basışta kurulur ve her basışta uyandırılır.
  uyandir() {
    if (!this.ctx) {
      try {
        this.ctx = this.baglamUret();
      } catch {
        return; // çok eski tarayıcı: oyun sessiz çalışsın
      }
      this.#kur();
    }
    this.ctx.resume().catch(() => {});
  }

  uyut() {
    this.ctx?.suspend().catch(() => {}); // ?. -> ctx yoksa hiçbir şey yapma
  }

  acKapat() {
    this.acik = !this.acik;
    if (this.ctx) this.ana.gain.setTargetAtTime(this.acik ? ANA_DUZEY : 0, this.ctx.currentTime, 0.02);
    return this.acik;
  }

  // Sürekli çalan sesler: başta sessizdirler, guncelle() düzeylerini değiştirir.
  #kur() {
    const { ctx } = this;
    this.ana = ctx.createGain();
    this.ana.gain.value = this.acik ? ANA_DUZEY : 0;
    // Sesler üst üste binince cızırdamasın diye tepeleri bastırır.
    this.ana.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);

    // 2 saniyelik beyaz gürültü: rüzgârın ve cam kırılmasının hammaddesi
    this.gurultu = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const ornekler = this.gurultu.getChannelData(0);
    for (let i = 0; i < ornekler.length; i++) ornekler[i] = Math.random() * 2 - 1;

    // Kanat vızıltısı: kalın bir ton + düzeyini saniyede 26 kez titreten ikinci osilatör
    this.kanat = ctx.createOscillator();
    this.kanat.type = "triangle";
    this.kanat.frequency.value = 130;
    const cirpma = ctx.createGain();
    cirpma.gain.value = 0.6;
    const titreten = ctx.createOscillator();
    titreten.frequency.value = 26;
    const titremeMiktari = ctx.createGain();
    titremeMiktari.gain.value = 0.4;
    titreten.connect(titremeMiktari).connect(cirpma.gain);
    this.kanatDuzeyi = ctx.createGain();
    this.kanatDuzeyi.gain.value = 0;
    this.kanat.connect(cirpma).connect(this.kanatDuzeyi).connect(this.ana);
    this.kanat.start();
    titreten.start();

    // Mağara rüzgârı: gürültünün yalnızca kalın kısmı
    const ruzgar = ctx.createBufferSource();
    ruzgar.buffer = this.gurultu;
    ruzgar.loop = true;
    this.ruzgarSuzgeci = ctx.createBiquadFilter();
    this.ruzgarSuzgeci.type = "lowpass";
    this.ruzgarSuzgeci.frequency.value = 200;
    this.ruzgarDuzeyi = ctx.createGain();
    this.ruzgarDuzeyi.gain.value = 0;
    ruzgar.connect(this.ruzgarSuzgeci).connect(this.ruzgarDuzeyi).connect(this.ana);
    ruzgar.start();
  }

  // Her karede çağrılır. hizOrani: 0 (oyunun başı) ile 1 (en yüksek hız) arası.
  guncelle({ ucuyor, basili, vy, hizOrani }) {
    if (!this.ctx) return;
    // setTargetAtTime: değere yumuşakça yaklaş. Aniden değiştirmek "çıt" sesi çıkarır.
    const ayarla = (parametre, hedef, sure) => parametre.setTargetAtTime(hedef, this.ctx.currentTime, sure);
    ayarla(this.kanatDuzeyi.gain, ucuyor && basili ? 0.22 : 0, 0.04);
    ayarla(this.kanat.frequency, 140 - vy * 0.8, 0.05); // yükselirken incelir (yukarı = eksi vy)
    ayarla(this.ruzgarDuzeyi.gain, ucuyor ? 0.12 + 0.2 * hizOrani : 0.05, 0.3);
    ayarla(this.ruzgarSuzgeci.frequency, 200 + 500 * hizOrani, 0.3);
  }

  // Tek bir çan sesi: hızla başlar, yavaşça söner.
  #can(frekans, gecikme, sure, duzey) {
    const { ctx } = this;
    const t = ctx.currentTime + gecikme;
    const osilator = ctx.createOscillator();
    osilator.frequency.value = frekans;
    const zarf = ctx.createGain();
    zarf.gain.setValueAtTime(0, t);
    zarf.gain.linearRampToValueAtTime(duzey, t + 0.01);
    zarf.gain.exponentialRampToValueAtTime(0.001, t + sure);
    osilator.connect(zarf).connect(this.ana);
    osilator.start(t);
    osilator.stop(t + sure);
  }

  // Fener yanıyor: yükselen iki nota
  basla() {
    if (!this.ctx) return;
    this.#can(440, 0, 0.3, 0.2);
    this.#can(660, 0.09, 0.5, 0.2);
  }

  // Ateşböceği: iki kısa, ince nota. Her böcekte bir basamak yükselir, beşincide başa döner.
  topla(kacinci) {
    if (!this.ctx) return;
    const basamaklar = [784, 880, 1047, 1175, 1319];
    const frekans = basamaklar[(kacinci - 1) % basamaklar.length];
    this.#can(frekans, 0, 0.15, 0.13);
    this.#can(frekans * 1.5, 0.06, 0.35, 0.13);
  }

  // Yeni rekor: yükselen dört nota
  rekor() {
    if (!this.ctx) return;
    [523, 659, 784, 1047].forEach((frekans, i) => this.#can(frekans, i * 0.09, 0.6, 0.18));
  }

  // Fener kırılıyor: tok bir vuruş + kısa bir gürültü + saçılan cam şıngırtıları
  carpma() {
    if (!this.ctx) return;
    const { ctx } = this;
    const t = ctx.currentTime;

    const vurus = ctx.createOscillator();
    vurus.frequency.setValueAtTime(150, t);
    vurus.frequency.exponentialRampToValueAtTime(40, t + 0.25);
    const vurusZarfi = ctx.createGain();
    vurusZarfi.gain.setValueAtTime(0.6, t);
    vurusZarfi.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    vurus.connect(vurusZarfi).connect(this.ana);
    vurus.start(t);
    vurus.stop(t + 0.3);

    const kirilma = ctx.createBufferSource();
    kirilma.buffer = this.gurultu;
    const suzgec = ctx.createBiquadFilter();
    suzgec.type = "highpass"; // yalnızca ince sesler geçsin: cam gibi
    suzgec.frequency.value = 2500;
    const kirilmaZarfi = ctx.createGain();
    kirilmaZarfi.gain.setValueAtTime(0.35, t);
    kirilmaZarfi.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    kirilma.connect(suzgec).connect(kirilmaZarfi).connect(this.ana);
    kirilma.start(t);
    kirilma.stop(t + 0.25);

    for (let i = 0; i < 6; i++) {
      this.#can(1800 + Math.random() * 2600, 0.03 + Math.random() * 0.35, 0.25, 0.07);
    }
  }
}
