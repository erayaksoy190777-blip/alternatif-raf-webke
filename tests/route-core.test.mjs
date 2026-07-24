import test from "node:test";
import assert from "node:assert/strict";

import {
  answerAlternativeTask,
  answerNormalTask,
  buildCurrentRoute,
  createSession,
  currentTask,
  exportSnapshot,
  normalizeRoute,
  sessionSummary,
  validateRouteRacks,
} from "../site/route-core.mjs";

const rawRoute = [
  { raf: "A-01", urunler: [["P1", 1]] },
  { raf: "A-02", urunler: [["P2", 2], ["P3", 1]] },
  { raf: "A-03", urunler: [["P4", 1]] },
];

test("normalizeRoute supported formatı standartlaştırır", () => {
  const route = normalizeRoute(rawRoute);
  assert.equal(route.length, 3);
  assert.equal(route[1].urunler.length, 2);
  assert.equal(route[1].urunler[0].miktar, 2);
  assert.ok(Object.isFrozen(route));
});

test("bulunamayan ürün alternatif rafı yalnızca bir kez sona ekler", () => {
  const base = normalizeRoute(rawRoute);
  const original = JSON.stringify(base);
  const session = createSession(base, "ALT-01");

  answerNormalTask(session, true);  // P1
  answerNormalTask(session, false); // P2
  answerNormalTask(session, false); // P3

  const currentRoute = buildCurrentRoute(session);
  assert.equal(currentRoute.length, 4);
  assert.equal(currentRoute.at(-1).raf, "ALT-01");
  assert.equal(currentRoute.at(-1).urunler.length, 2);
  assert.equal(JSON.stringify(base), original, "Algoritma rotası değişmemeli");
});

test("normal rota bittiğinde alternatif fazına geçer", () => {
  const session = createSession(normalizeRoute(rawRoute), "ALT-01");
  answerNormalTask(session, true);
  answerNormalTask(session, false);
  answerNormalTask(session, true);
  answerNormalTask(session, true);

  const task = currentTask(session);
  assert.equal(task.phase, "ALTERNATIVE");
  assert.equal(task.raf, "ALT-01");
  assert.equal(task.item.urun_kodu, "P2");
});

test("alternatif toplama tamamlanınca oturum tamamlanır", () => {
  const session = createSession(normalizeRoute(rawRoute), "ALT-01");
  answerNormalTask(session, false);
  answerNormalTask(session, true);
  answerNormalTask(session, true);
  answerNormalTask(session, true);
  answerAlternativeTask(session, true);

  assert.equal(session.completed, true);
  const summary = sessionSummary(session);
  assert.equal(summary.normalRaftaBulunamayan, 1);
  assert.equal(summary.alternatiftenBulunan, 1);
});

test("hiç ürün eksik değilse alternatif durak eklenmez", () => {
  const session = createSession(normalizeRoute(rawRoute), "ALT-01");
  while (!session.completed) answerNormalTask(session, true);
  assert.equal(buildCurrentRoute(session).length, 3);
  assert.equal(sessionSummary(session).alternatifDurakEklendi, false);
});

test("raf haritası doğrulaması eksik kodları döndürür", () => {
  const route = normalizeRoute(rawRoute);
  const result = validateRouteRacks(route, "ALT-01", new Set(["A-01", "A-02", "ALT-01"]));
  assert.equal(result.valid, false);
  assert.deepEqual(result.missing, ["A-03"]);
});

test("dışa aktarma orijinal ve nihai rotayı ayrı taşır", () => {
  const session = createSession(normalizeRoute(rawRoute), "ALT-01");
  answerNormalTask(session, false);
  const snapshot = exportSnapshot(session);
  assert.equal(snapshot.originalRoute.length, 3);
  assert.equal(snapshot.finalRoute.length, 4);
  assert.equal(snapshot.finalRoute.at(-1).kaynak, "ALTERNATIF");
});
