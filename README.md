# Toplama Rotası — Alternatif Raf Web Simülasyonu

Bu proje, mevcut **S-Shape, Largest Gap, Midpoint veya Genetic Algorithm** çıktısına müdahale etmeden çalışan statik bir web uygulamasıdır.

Normal rotada bir ürün bulunamadığında:

1. Algoritmanın ürettiği ana rota ve sıra aynen korunur.
2. Bulunamayan ürün ayrı bir geç toplama kuyruğuna alınır.
3. Önceden belirlenen sabit alternatif raf nihai rotanın sonuna eklenir.
4. Birden fazla ürün bulunamazsa aynı alternatif raf yalnızca bir kez ziyaret edilir.
5. Normal rota tamamlandıktan sonra eksik ürünler bu son durakta tek tek işlenir.
6. Nihai rota ve işlem logu JSON/CSV olarak indirilebilir.

> Bu sürüm algoritmayı tarayıcıda yeniden çalıştırmaz. Algoritmanın ürettiği rota JSON olarak web uygulamasına verilir. Böylece algoritma kodunda ve optimizasyon sonucunda hiçbir değişiklik yapılmaz.

---

## Proje yapısı

```text
.
├── .github/
│   └── workflows/
│       └── deploy-pages.yml     # Test + GitHub Pages yayını
├── site/
│   ├── .nojekyll
│   ├── index.html               # Web arayüzü
│   ├── styles.css               # Bordo / gri / beyaz tasarım
│   ├── app.mjs                  # Tarayıcı olayları, Excel ve UI işlemleri
│   ├── route-core.mjs           # Algoritmadan bağımsız iş kuralları
│   ├── ornek-rota.json          # Hazır demo rotası
│   └── favicon.svg
├── tests/
│   └── route-core.test.mjs      # İş kuralı testleri
├── package.json
├── KURULUM_REHBERI.md
├── ENTEGRASYON_NOTLARI.md
└── README.md
```

---

## GitHub Pages üzerinde yayınlama

### Yeni repository kullanımı

1. GitHub üzerinde yeni bir repository oluşturun. Örnek ad:

   ```text
   toplama-rotasi-alternatif-raf
   ```

2. Bu paketteki **bütün dosya ve klasörleri** repository köküne yükleyin.
3. Repository içinde şu bölüme gidin:

   ```text
   Settings → Pages
   ```

4. `Build and deployment → Source` alanında **GitHub Actions** seçin.
5. `Actions` sekmesinde `Test ve GitHub Pages'e Yayınla` workflow'unun tamamlanmasını bekleyin.
6. Site adresi şu biçimde oluşur:

   ```text
   https://KULLANICI_ADI.github.io/REPOSITORY_ADI/
   ```

### Mevcut algoritma repository'sine ekleme

Bu paketteki dosyaları `warehouse_order_picking_genetic_algorithm` repository'sinin köküne kopyalayın. Mevcut Python ve notebook dosyalarını silmeyin.

Önerilen yapı:

```text
warehouse_order_picking_genetic_algorithm/
├── mevcut_notebook_ve_python_dosyalari...
├── site/
├── tests/
├── .github/workflows/deploy-pages.yml
├── package.json
├── README_WEB_APP.md            # İsterseniz README adını değiştirin
└── ENTEGRASYON_NOTLARI.md
```

Repository'de zaten bir `README.md` varsa bu paketin `README.md` dosyasını `README_WEB_APP.md` adıyla ekleyebilirsiniz.

---

## Uygulamayı kullanma

1. İsteğe bağlı olarak `mezanin_cells_by_floors (4).xlsx` dosyasını seçin.
2. İlgili Excel sayfasını (`floor_0`, `floor_1`, `floor_2`, `floor_3`) seçin.
3. Algoritma rota JSON dosyasını seçin veya JSON'u metin alanına yapıştırın.
4. Sabit alternatif rafı yazın.
5. **Simülasyonu Başlat** düğmesine basın.
6. Her ürün için:
   - `Bulundu`
   - `Bulunamadı`
   kararını verin.
7. Normal rota bittikten sonra eksik ürünler sabit alternatif rafta gösterilir.
8. Alternatif rafta:
   - `Alternatiften Bulundu`
   - `Alternatifte de Yok`
   seçeneklerinden birini seçin.
9. Sonucu JSON veya CSV olarak indirin.

---

## Rota JSON biçimleri

### Önerilen biçim

```json
[
  {
    "raf": "AC01-01D01",
    "urunler": [
      ["MAT-001", 1],
      ["MAT-002", 2]
    ]
  },
  {
    "raf": "AC01-02D03",
    "urunler": [
      ["MAT-003", 1]
    ]
  }
]
```

### Nesne biçimindeki ürünler

```json
[
  {
    "raf": "AC01-01D01",
    "urunler": [
      {"urun_kodu": "MAT-001", "miktar": 1}
    ]
  }
]
```

### Yalnızca raf listesinin olduğu basit biçim

```json
[
  "AC01-01D01",
  "AC01-01D05",
  "AC01-02D03"
]
```

Bu biçimde uygulama geçici olarak `URUN-001`, `URUN-002` benzeri ürün kodları üretir. Operasyonel kullanımda ürün kodu ve miktarı içeren önerilen biçim kullanılmalıdır.

---

## Algoritmaya neden dokunulmuyor?

Web uygulaması iki yapıyı ayrı tutar:

```text
baseRoute  = Algoritmanın değiştirilemez orijinal rotası
lateItems  = Normal rafta bulunamayan ürünlerin kuyruğu
```

Ekrandaki güncel rota şu şekilde üretilir:

```text
baseRoute + [sabitAlternatifRaf]
```

Ancak `sabitAlternatifRaf`, yalnızca `lateItems` boş değilse eklenir. `baseRoute` üzerinde `push`, `splice`, sıralama veya yeniden optimizasyon yapılmaz.

---

## Excel dosyası ve veri güvenliği

- Excel dosyası tarayıcıdaki `FileReader/ArrayBuffer` mekanizmasıyla okunur.
- Dosya GitHub'a, GitHub Pages'e veya başka bir sunucuya yüklenmez.
- Raf kodları yalnızca açık sekmenin belleğinde tutulur.
- Sayfa yenilenirse oturum bilgisi silinir.

Excel okuma için SheetJS Community Edition'ın resmi CDN dağıtımı kullanılmaktadır. Kurumsal ağda dış CDN yasaksa `KURULUM_REHBERI.md` içindeki **offline/vendoring** bölümünü uygulayın.

---

## Yerel çalıştırma

ES module ve `fetch` kullanıldığı için `index.html` dosyasına çift tıklamak yerine küçük bir HTTP sunucusu kullanın.

Python ile:

```bash
cd site
python -m http.server 8000
```

Ardından:

```text
http://localhost:8000
```

Node ile:

```bash
npx serve site
```

---

## Test

Node.js 18 veya üzeri:

```bash
npm test
```

Testler şunları doğrular:

- Algoritmanın orijinal rotası değişmiyor.
- Alternatif raf yalnızca bir kez sona ekleniyor.
- Birden fazla eksik ürün aynı alternatif durakta birleşiyor.
- Normal rota bitince alternatif toplama fazına geçiliyor.
- Alternatif toplama tamamlanınca oturum kapanıyor.
- Raf haritasındaki eksik kodlar tespit ediliyor.
- JSON çıktısı orijinal ve nihai rotayı ayrı saklıyor.

---

## Teknik sınırlar

- Uygulama statiktir; kullanıcı ve oturum yönetimi yoktur.
- Sonuçlar merkezi veritabanına kaydedilmez.
- Farklı kullanıcıların eş zamanlı çalışmalarını birleştirmez.
- Algoritmayı tarayıcıda çalıştırmaz; yalnızca algoritma sonucunu simüle eder.
- Distance matrix kullanarak ek mesafe hesaplamaz. Bu özellik daha sonra ayrıca eklenebilir.
