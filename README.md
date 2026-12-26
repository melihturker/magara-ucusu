# Mağara Uçuşu

Işık saçan küçük bir feneri karanlık bir mağarada uçurduğun, tek tuşla oynanan tarayıcı oyunu.
Mağara her seferinde yeniden üretilir; ilerledikçe daralır ve hızlanır.

Kütüphane ve derleme adımı yok: yalnızca HTML, CSS, JavaScript ve Canvas.

## Nasıl oynanır?

- **Basılı tut** (boşluk, yukarı ok, fare ya da parmak): fener yükselir.
- **Bırak:** fener düşer.
- **Ateşböceklerini topla:** her biri 5 puan verir ve fenerini tazeler. Işığın uçtukça azalır; toplamazsan uzağı seçmek zorlaşır.
- **M** tuşu ya da sağ üstteki düğme: sesi açar, kapatır.
- **Sarkıt ve dikitlerden kaç:** yaklaşık 90 metreden sonra çıkarlar.
- Duvara ya da engele değersen fenerin söner. Puanın, uçtuğun metre ile topladığın böceklerin toplamıdır; rekorun tarayıcında saklanır.

Telefonda dik de yatay da oynanır; yatay tutunca mağara daha büyük görünür.

## Bilgisayarında çalıştırma

JavaScript modülleri dosyaya çift tıklayınca açılmaz, küçük bir yerel sunucu gerekir.
Python yüklüyse proje klasöründe:

```powershell
py -m http.server 8000
```

Sonra tarayıcıda <http://localhost:8000> adresini aç.

## Testler

Sunucu çalışırken <http://localhost:8000/test.html> adresini aç. Testler tarayıcıda çalışır, Node.js gerekmez.

En önemli test, mağaranın engelleriyle birlikte her zaman geçilebilir olduğunu denetler: bir otomatik pilot, gerçek oyun
kurallarıyla 300 farklı mağarada ikişer dakika uçar. İkinci bir test, saniyede yalnızca 4 karar verebilen
biri için de bir yol olduğunu geri izlemeli aramayla gösterir. Başka bir test, ateşböceklerinin duvara çarpmadan toplanabildiğini denetler. Bu, denenen mağaralar için güçlü bir kanıttır; matematiksel bir ispat değildir.

## Dosyalar

| Dosya | Görevi |
| --- | --- |
| `index.html`, `stil.css` | Sayfa, yazılar ve görünüm |
| `js/mantik.js` | Kurallar: mağara üretimi, fizik, çarpışma, engeller, ateşböcekleri. Ekrandan habersizdir |
| `js/cizim.js` | Oyunun durumunu Canvas'a çizer |
| `js/parcacik.js` | Kıvılcımlar ve cam kırıkları |
| `js/ses.js` | Sesler. Ses dosyası yok, hepsi Web Audio ile kodla üretilir |
| `js/oyun.js` | Tuşlar, ekranlar, rekor ve oyun döngüsü |
| `test.html`, `js/testler.js` | Testler |

Oyunun zorluğunu değiştirmek için `js/mantik.js` dosyasının başındaki `AYAR` değerleriyle oyna, sonra testleri çalıştır.

## GitHub Pages'te yayınlama

Depoyu GitHub'a gönderdikten sonra **Settings → Pages → Deploy from a branch** bölümünde `main` dalını
ve `/ (root)` klasörünü seç.

Ücretsiz GitHub hesabında Pages yalnızca public depolarda çalışır; private depo için GitHub Pro gerekir.
