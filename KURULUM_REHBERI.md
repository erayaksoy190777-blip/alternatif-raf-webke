# GitHub ve Web Kurulum Rehberi

## 1. Hazır ZIP paketini açma

ZIP'i bilgisayarınızda bir klasöre çıkarın. Klasör yapısını değiştirmeyin; özellikle `.github/workflows/deploy-pages.yml` yolu aynı kalmalıdır.

Windows'ta `.github` klasörü görünmüyorsa Dosya Gezgini'nde **Görünüm → Göster → Gizli öğeler** seçeneğini açın.

---

## 2. GitHub web arayüzünden yükleme

1. GitHub repository'nizi açın.
2. **Add file → Upload files** seçin.
3. ZIP'in içindeki dosya ve klasörleri sürükleyip bırakın.
4. Commit açıklamasına örneğin şunu yazın:

   ```text
   Alternatif raf web simülasyonu eklendi
   ```

5. `Commit changes` seçin.

> GitHub web arayüzü bazen boş `.nojekyll` dosyasını sürükle-bırak sırasında atlayabilir. Bu durumda `site/.nojekyll` dosyasını ayrıca oluşturun. Workflow doğrudan statik artifact kullandığı için bu dosya kritik değildir ancak projede tutulması önerilir.

---

## 3. Git komutlarıyla yükleme

Mevcut repository'yi bilgisayarınıza aldıysanız:

```bash
git clone https://github.com/KULLANICI/warehouse_order_picking_genetic_algorithm.git
cd warehouse_order_picking_genetic_algorithm
```

Paketin `site`, `tests`, `.github` klasörlerini ve `package.json` dosyasını bu dizine kopyalayın. Ardından:

```bash
git add .
git commit -m "Alternatif raf web simülasyonu eklendi"
git push origin main
```

Varsayılan dalınız `master` ise son komut:

```bash
git push origin master
```

Workflow hem `main` hem `master` için tanımlıdır.

---

## 4. GitHub Pages'i açma

1. Repository → **Settings**
2. Sol menü → **Pages**
3. **Build and deployment**
4. **Source: GitHub Actions**
5. Repository → **Actions**
6. `Test ve GitHub Pages'e Yayınla` çalışmasını açın.
7. `test` ve `deploy` işlerinin yeşil olması gerekir.
8. Deployment bölümündeki site adresini açın.

Normal adres:

```text
https://KULLANICI_ADI.github.io/REPOSITORY_ADI/
```

---

## 5. İlk deneme senaryosu

1. Siteyi açın.
2. **Örnek rotayı yükle** düğmesine basın.
3. Excel doğrulaması yapmayacaksanız Excel yüklemeden devam edin.
4. Sabit alternatif rafı `AC01-03D07` bırakın.
5. **Simülasyonu Başlat** seçin.
6. İlk iki üründe **Bulundu** seçin.
7. `MAT-003` ürününde **Bulunamadı** seçin.
8. Son iki normal üründe **Bulundu** seçin.
9. Normal rota bittiğinde `AC01-03D07` son durak olarak açılır.
10. `MAT-003` için **Alternatiften Bulundu** seçin.
11. JSON çıktısını indirin.

Beklenen nihai rota:

```text
AC01-01D01
AC01-01D05
AC01-02D03
AC01-03D04
AC01-03D06
AC01-03D07  ← sonradan eklendi
```

---

## 6. Kurumsal/offline kullanım için SheetJS'i repository içine alma

Varsayılan `site/index.html`, resmi SheetJS CDN adresini kullanır:

```html
<script src="https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js"></script>
```

Dış internete kapalı ortamda:

1. Resmi dosyayı indirin.
2. Şu konuma koyun:

   ```text
   site/vendor/xlsx.full.min.js
   ```

3. `site/index.html` içindeki CDN satırını şu şekilde değiştirin:

   ```html
   <script src="./vendor/xlsx.full.min.js"></script>
   ```

Bu durumda Excel işlevi dış internet olmadan da çalışır.

---

## 7. Sık karşılaşılan sorunlar

### Site 404 veriyor

- Settings → Pages → Source alanının `GitHub Actions` olduğunu kontrol edin.
- Actions sekmesindeki workflow hatasını açın.
- `site/index.html` dosyasının gerçekten bulunduğunu kontrol edin.

### Excel yüklenmiyor

- Tarayıcı geliştirici konsolunda `XLSX is not defined` hatası varsa SheetJS CDN engellenmiştir.
- Offline/vendoring yöntemini uygulayın.
- Dosyanın `.xlsx`, `.xls`, `.xlsb` veya `.csv` olduğundan emin olun.

### Raf bulunamadı hatası

- Doğru Excel sayfasını seçin.
- Rota JSON'daki raf kodlarıyla Excel'deki değerlerin büyük/küçük harf ve boşluk dahil aynı olduğunu kontrol edin.
- Alternatif rafın seçili sayfada bulunduğundan emin olun.

### Workflow test adımında hata

Yerelde çalıştırın:

```bash
npm test
```

Node.js sürümünün 18 veya üzeri olması gerekir.

### Repository'de başka bir Pages workflow'u var

Aynı repository'de iki farklı workflow aynı Pages ortamına yayın yapmamalıdır. Eski Pages workflow'unu devre dışı bırakın veya bu uygulamayı ayrı repository'de yayınlayın.
