# Mevcut Rotalama Projesiyle Entegrasyon Notları

## Temel entegrasyon noktası

Web uygulamasının ihtiyacı olan tek girdi, algoritmanın hesapladığı **nihai sıralı raf/ürün listesidir**. Algoritmanın içindeki seçim, mutasyon, çaprazlama, mesafe veya sezgisel kurallar değiştirilmez.

Algoritma çalıştıktan sonra rota JSON'a dönüştürülmelidir.

Örnek Python dönüştürme:

```python
import json

# Örnek: algoritma sonucunda raf sırası ve sipariş satırları
algorithm_route = [
    {"raf": "AC01-01D01", "urunler": [("MAT-001", 1)]},
    {"raf": "AC01-01D05", "urunler": [("MAT-002", 2)]},
]

with open("route-output.json", "w", encoding="utf-8") as file:
    json.dump(algorithm_route, file, ensure_ascii=False, indent=2)
```

Üretilen `route-output.json` web ekranından seçilir.

---

## Algoritma yalnızca mapping index döndürüyorsa

Örnek algoritma sonucu:

```python
best_route = [0, 125, 312, 408, 0]
```

Bu değerler web uygulamasına doğrudan verilmemelidir. Önce `mapping_dic` ters çevrilmelidir:

```python
index_to_location = {index: location for location, index in mapping_dic.items()}

rack_route = [
    index_to_location[node]
    for node in best_route
    if node in index_to_location
]
```

Sonra her raf sipariş satırlarıyla eşleştirilerek web JSON biçimine çevrilir.

---

## Aynı rafta birden fazla ürün

Tek durak altında toplanmalıdır:

```json
{
  "raf": "AC01-01D01",
  "urunler": [
    ["MAT-001", 1],
    ["MAT-017", 3]
  ]
}
```

Bu sayede toplayıcı aynı rafı bir kez görür ancak her ürün için ayrı bulundu/bulunamadı kararı verir.

---

## Neden alternatif raf algoritmaya girdi yapılmıyor?

İstenen iş kuralı alternatif rafın **rotanın en sonuna sabit biçimde eklenmesi** olduğundan, alternatif rafın optimizasyona dahil edilmesi şu sonuçları doğurabilirdi:

- Genetic Algorithm bütün sırayı yeniden değiştirebilirdi.
- S-Shape koridor ziyaret kararını değiştirebilirdi.
- Largest Gap veya Midpoint dönüş noktalarını yeniden hesaplayabilirdi.

Bu uygulamada bunların hiçbiri yapılmaz. Alternatif raf bir `post-processing` katmanıdır.

---

## İleride canlı uygulama entegrasyonu yapılırsa

Şimdiki manuel düğmelerin yerine aşağıdaki tipte bir olay alınabilir:

```json
{
  "event_id": "R123-MAT003-1",
  "product_code": "MAT-003",
  "failed_location": "AC01-02D03",
  "alternative_location": "AC01-03D07",
  "quantity": 1
}
```

Bu durumda UI katmanındaki `answerNormalTask(session, false)` çağrısı API/WebSocket olayına bağlanır. `route-core.mjs` içindeki algoritmadan bağımsız iş kuralları korunabilir.
