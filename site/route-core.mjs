/**
 * Alternatif raf toplama simülasyonunun saf iş mantığı.
 *
 * Bu modül herhangi bir UI veya Excel kütüphanesine bağlı değildir. Bu sayede
 * aynı kurallar hem tarayıcıda hem de Node.js testlerinde çalıştırılır.
 */

export const STATUS = Object.freeze({
  WAITING: "BEKLIYOR",
  FOUND: "BULUNDU",
  NOT_FOUND: "BULUNAMADI",
  FOUND_AT_ALTERNATIVE: "ALTERNATIFTEN_BULUNDU",
  NOT_FOUND_AT_ALTERNATIVE: "ALTERNATIFTE_DE_BULUNAMADI",
});

export const SOURCE = Object.freeze({
  ALGORITHM: "ALGORITMA",
  ALTERNATIVE: "ALTERNATIF",
});

function clone(value) {
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function nonEmptyString(value, fieldName) {
  const text = String(value ?? "").trim();
  if (!text) throw new Error(`${fieldName} boş olamaz.`);
  return text;
}

function positiveQuantity(value) {
  const quantity = Number(value ?? 1);
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error("Miktar sıfırdan büyük sayısal bir değer olmalıdır.");
  }
  return quantity;
}

/**
 * Desteklenen rota biçimleri:
 * 1) [{ raf: "AC01-01D01", urunler: [["MAT-001", 1]] }]
 * 2) [{ raf: "AC01-01D01", urunler: [{ urun_kodu: "MAT-001", miktar: 1 }] }]
 * 3) ["AC01-01D01", "AC01-01D05"]
 * 4) { route: [...] } veya { rota: [...] }
 */
export function normalizeRoute(rawInput) {
  let rawRoute = rawInput;
  if (rawInput && !Array.isArray(rawInput) && typeof rawInput === "object") {
    rawRoute = rawInput.route ?? rawInput.rota ?? rawInput.stops ?? rawInput.duraklar;
  }

  if (!Array.isArray(rawRoute) || rawRoute.length === 0) {
    throw new Error("Rota boş olamaz ve JSON dizi biçiminde olmalıdır.");
  }

  const route = rawRoute.map((rawStop, stopIndex) => {
    if (typeof rawStop === "string" || typeof rawStop === "number") {
      const rack = nonEmptyString(rawStop, `Rota ${stopIndex + 1}. raf`);
      return {
        stopId: `base-stop-${stopIndex + 1}`,
        raf: rack,
        kaynak: SOURCE.ALGORITHM,
        urunler: [{
          itemId: `base-stop-${stopIndex + 1}-item-1`,
          urun_kodu: `URUN-${String(stopIndex + 1).padStart(3, "0")}`,
          miktar: 1,
          durum: STATUS.WAITING,
          ilk_raf: rack,
        }],
      };
    }

    if (!rawStop || typeof rawStop !== "object") {
      throw new Error(`Rota ${stopIndex + 1}. durak geçersiz.`);
    }

    const rack = nonEmptyString(
      rawStop.raf ?? rawStop.rack ?? rawStop.location ?? rawStop.stockplace,
      `Rota ${stopIndex + 1}. raf`,
    );

    let rawItems = rawStop.urunler ?? rawStop.items ?? rawStop.products ?? rawStop.satirlar;
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      const productCode = rawStop.urun_kodu ?? rawStop.product_code ?? rawStop.material;
      if (productCode !== undefined) {
        rawItems = [[productCode, rawStop.miktar ?? rawStop.quantity ?? 1]];
      } else {
        rawItems = [[`URUN-${String(stopIndex + 1).padStart(3, "0")}`, 1]];
      }
    }

    const items = rawItems.map((rawItem, itemIndex) => {
      let productCode;
      let quantity;

      if (Array.isArray(rawItem)) {
        [productCode, quantity = 1] = rawItem;
      } else if (rawItem && typeof rawItem === "object") {
        productCode = rawItem.urun_kodu ?? rawItem.product_code ?? rawItem.material ?? rawItem.sku;
        quantity = rawItem.miktar ?? rawItem.quantity ?? rawItem.qty ?? 1;
      } else {
        productCode = rawItem;
        quantity = 1;
      }

      return {
        itemId: `base-stop-${stopIndex + 1}-item-${itemIndex + 1}`,
        urun_kodu: nonEmptyString(productCode, `${rack} ürün kodu`),
        miktar: positiveQuantity(quantity),
        durum: STATUS.WAITING,
        ilk_raf: rack,
      };
    });

    return {
      stopId: `base-stop-${stopIndex + 1}`,
      raf: rack,
      kaynak: SOURCE.ALGORITHM,
      urunler: items,
    };
  });

  return deepFreeze(route);
}

export function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.freeze(value);
  Object.values(value).forEach(deepFreeze);
  return value;
}

export function createSession(baseRoute, alternativeRack) {
  const normalizedAlternativeRack = nonEmptyString(alternativeRack, "Sabit alternatif raf");
  const immutableBaseRoute = deepFreeze(clone(baseRoute));

  return {
    version: 1,
    alternativeRack: normalizedAlternativeRack,
    baseRoute: immutableBaseRoute,
    normalQueue: flattenNormalQueue(immutableBaseRoute),
    normalCursor: 0,
    lateItems: [],
    alternativeCursor: 0,
    logs: [],
    sequence: 0,
    phase: "NORMAL",
    completed: false,
    startedAt: new Date().toISOString(),
    completedAt: null,
  };
}

export function flattenNormalQueue(baseRoute) {
  const queue = [];
  baseRoute.forEach((stop, stopIndex) => {
    stop.urunler.forEach((item, itemIndex) => {
      queue.push({
        phase: "NORMAL",
        stopIndex,
        itemIndex,
        raf: stop.raf,
        kaynak: SOURCE.ALGORITHM,
        item: clone(item),
      });
    });
  });
  return queue;
}

export function currentTask(session) {
  if (session.completed) return null;

  if (session.phase === "NORMAL") {
    return session.normalQueue[session.normalCursor] ?? null;
  }

  if (session.phase === "ALTERNATIVE") {
    const item = session.lateItems[session.alternativeCursor];
    if (!item) return null;
    return {
      phase: "ALTERNATIVE",
      stopIndex: session.baseRoute.length,
      itemIndex: session.alternativeCursor,
      raf: session.alternativeRack,
      kaynak: SOURCE.ALTERNATIVE,
      item: clone(item),
    };
  }

  return null;
}

function addLog(session, task, result, description) {
  session.sequence += 1;
  session.logs.push({
    sira: session.sequence,
    zaman: new Date().toISOString(),
    faz: task.phase,
    raf: task.raf,
    ilk_raf: task.item.ilk_raf,
    urun_kodu: task.item.urun_kodu,
    miktar: task.item.miktar,
    sonuc: result,
    aciklama: description,
  });
}

function moveToNextPhaseIfNeeded(session) {
  if (session.phase === "NORMAL" && session.normalCursor >= session.normalQueue.length) {
    if (session.lateItems.length > 0) {
      session.phase = "ALTERNATIVE";
      session.alternativeCursor = 0;
    } else {
      finishSession(session);
    }
  }

  if (session.phase === "ALTERNATIVE" && session.alternativeCursor >= session.lateItems.length) {
    finishSession(session);
  }
}

function finishSession(session) {
  session.phase = "COMPLETED";
  session.completed = true;
  session.completedAt = new Date().toISOString();
}

/** Normal raftaki ürün için BULUNDU/BULUNAMADI kararı verir. */
export function answerNormalTask(session, found) {
  if (session.completed || session.phase !== "NORMAL") {
    throw new Error("Normal toplama aşamasında aktif görev yok.");
  }

  const task = currentTask(session);
  if (!task) throw new Error("İşlenecek normal rota görevi bulunamadı.");

  if (found) {
    addLog(session, task, STATUS.FOUND, "Ürün algoritmanın belirlediği raftan toplandı.");
  } else {
    const lateItem = {
      ...clone(task.item),
      durum: STATUS.NOT_FOUND,
      failedAt: new Date().toISOString(),
    };
    session.lateItems.push(lateItem);
    addLog(
      session,
      task,
      STATUS.NOT_FOUND,
      `Ürün normal rafta bulunamadı; ${session.alternativeRack} rafındaki sona eklenen durağa aktarıldı.`,
    );
  }

  session.normalCursor += 1;
  moveToNextPhaseIfNeeded(session);
  return session;
}

/** Alternatif raftaki ürün için bulundu/bulunamadı kararı verir. */
export function answerAlternativeTask(session, found) {
  if (session.completed || session.phase !== "ALTERNATIVE") {
    throw new Error("Alternatif toplama aşamasında aktif görev yok.");
  }

  const task = currentTask(session);
  if (!task) throw new Error("İşlenecek alternatif raf görevi bulunamadı.");

  addLog(
    session,
    task,
    found ? STATUS.FOUND_AT_ALTERNATIVE : STATUS.NOT_FOUND_AT_ALTERNATIVE,
    found
      ? "Ürün sabit alternatif raftan toplandı."
      : "Ürün sabit alternatif rafta da bulunamadı.",
  );

  session.alternativeCursor += 1;
  moveToNextPhaseIfNeeded(session);
  return session;
}

/**
 * Kullanıcıya gösterilen güncel rotayı üretir.
 * Ana rota aynen korunur. En az bir eksik ürün varsa alternatif raf tek durak
 * olarak ana rotanın sonuna eklenir.
 */
export function buildCurrentRoute(session) {
  const base = clone(session.baseRoute);
  if (session.lateItems.length === 0) return base;

  base.push({
    stopId: "late-pick-stop",
    raf: session.alternativeRack,
    kaynak: SOURCE.ALTERNATIVE,
    urunler: session.lateItems.map((item, index) => ({
      ...clone(item),
      itemId: `late-item-${index + 1}`,
    })),
  });
  return base;
}

export function sessionSummary(session) {
  const counts = {
    toplamNormalKalem: session.normalQueue.length,
    normalRaftanBulunan: 0,
    normalRaftaBulunamayan: 0,
    alternatiftenBulunan: 0,
    alternatifteDeBulunamayan: 0,
    nihaiDurakSayisi: buildCurrentRoute(session).length,
    alternatifDurakEklendi: session.lateItems.length > 0,
    tamamlandi: session.completed,
  };

  for (const log of session.logs) {
    if (log.sonuc === STATUS.FOUND) counts.normalRaftanBulunan += 1;
    if (log.sonuc === STATUS.NOT_FOUND) counts.normalRaftaBulunamayan += 1;
    if (log.sonuc === STATUS.FOUND_AT_ALTERNATIVE) counts.alternatiftenBulunan += 1;
    if (log.sonuc === STATUS.NOT_FOUND_AT_ALTERNATIVE) counts.alternatifteDeBulunamayan += 1;
  }
  return counts;
}

export function validateRouteRacks(baseRoute, alternativeRack, validRacks) {
  if (!(validRacks instanceof Set) || validRacks.size === 0) {
    return { valid: true, missing: [], warning: "Raf haritası yüklenmedi; raf doğrulaması atlandı." };
  }

  const missing = [];
  for (const stop of baseRoute) {
    if (!validRacks.has(stop.raf)) missing.push(stop.raf);
  }
  if (!validRacks.has(alternativeRack)) missing.push(alternativeRack);

  const uniqueMissing = [...new Set(missing)];
  return {
    valid: uniqueMissing.length === 0,
    missing: uniqueMissing,
    warning: null,
  };
}

export function exportSnapshot(session) {
  return {
    metadata: {
      version: session.version,
      startedAt: session.startedAt,
      completedAt: session.completedAt,
      alternativeRack: session.alternativeRack,
    },
    summary: sessionSummary(session),
    originalRoute: clone(session.baseRoute),
    finalRoute: buildCurrentRoute(session),
    lateItems: clone(session.lateItems),
    logs: clone(session.logs),
  };
}
