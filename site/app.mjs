import {
  SOURCE,
  STATUS,
  answerAlternativeTask,
  answerNormalTask,
  buildCurrentRoute,
  createSession,
  currentTask,
  exportSnapshot,
  normalizeRoute,
  sessionSummary,
  validateRouteRacks,
} from "./route-core.mjs";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const elements = {
  excelInput: $("#excelInput"),
  sheetSelect: $("#sheetSelect"),
  rackSearch: $("#rackSearch"),
  rackCount: $("#rackCount"),
  excelStatus: $("#excelStatus"),
  routeFileInput: $("#routeFileInput"),
  routeJson: $("#routeJson"),
  sampleRouteButton: $("#sampleRouteButton"),
  alternativeRack: $("#alternativeRack"),
  rackSuggestions: $("#rackSuggestions"),
  startButton: $("#startButton"),
  resetButton: $("#resetButton"),
  foundButton: $("#foundButton"),
  notFoundButton: $("#notFoundButton"),
  altFoundButton: $("#altFoundButton"),
  altNotFoundButton: $("#altNotFoundButton"),
  currentPanel: $("#currentPanel"),
  currentPhase: $("#currentPhase"),
  currentRack: $("#currentRack"),
  currentProduct: $("#currentProduct"),
  currentQuantity: $("#currentQuantity"),
  currentExplanation: $("#currentExplanation"),
  normalActions: $("#normalActions"),
  alternativeActions: $("#alternativeActions"),
  completionPanel: $("#completionPanel"),
  routeList: $("#routeList"),
  logBody: $("#logBody"),
  emptyLog: $("#emptyLog"),
  downloadJsonButton: $("#downloadJsonButton"),
  downloadCsvButton: $("#downloadCsvButton"),
  messageArea: $("#messageArea"),
  progressBar: $("#progressBar"),
  progressText: $("#progressText"),
  stats: {
    normalFound: $("#statNormalFound"),
    normalMissing: $("#statNormalMissing"),
    alternativeFound: $("#statAlternativeFound"),
    finalStops: $("#statFinalStops"),
  },
};

const state = {
  workbook: null,
  validRacks: new Set(),
  baseRoute: null,
  session: null,
};

function showMessage(text, type = "info") {
  elements.messageArea.innerHTML = "";
  const node = document.createElement("div");
  node.className = `message message--${type}`;
  node.textContent = text;
  elements.messageArea.appendChild(node);
}

function clearMessage() {
  elements.messageArea.innerHTML = "";
}

function safeFileName(text) {
  return String(text).replace(/[^a-zA-Z0-9ğüşöçıİĞÜŞÖÇ_-]+/g, "_");
}

function downloadBlob(content, mimeType, fileName) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function escapeCsv(value) {
  const text = String(value ?? "");
  return /[",\n;]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function parseRackCodesFromSheet(sheet) {
  const rows = window.XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    raw: false,
    blankrows: false,
    defval: "",
  });

  const racks = new Set();
  const pattern = /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)+$/u;

  for (const row of rows) {
    for (const rawValue of row) {
      const value = String(rawValue ?? "").trim();
      if (value && pattern.test(value)) racks.add(value);
    }
  }
  return racks;
}

function fillRackSuggestions() {
  elements.rackSuggestions.innerHTML = "";
  const search = elements.rackSearch.value.trim().toLocaleUpperCase("tr-TR");
  const all = [...state.validRacks].sort((a, b) => a.localeCompare(b, "tr"));
  const filtered = search
    ? all.filter((rack) => rack.toLocaleUpperCase("tr-TR").includes(search))
    : all;

  for (const rack of filtered.slice(0, 1000)) {
    const option = document.createElement("option");
    option.value = rack;
    elements.rackSuggestions.appendChild(option);
  }
  elements.rackCount.textContent = `${state.validRacks.size.toLocaleString("tr-TR")} raf`;
}

function selectWorkbookSheet(sheetName) {
  if (!state.workbook || !sheetName) return;
  const sheet = state.workbook.Sheets[sheetName];
  state.validRacks = parseRackCodesFromSheet(sheet);
  fillRackSuggestions();

  if (state.validRacks.size === 0) {
    elements.excelStatus.textContent = "Bu sayfada raf kodu bulunamadı.";
    elements.excelStatus.dataset.state = "warning";
  } else {
    elements.excelStatus.textContent = `${sheetName}: ${state.validRacks.size.toLocaleString("tr-TR")} raf kodu okundu.`;
    elements.excelStatus.dataset.state = "success";
  }
}

async function handleExcelFile(file) {
  if (!file) return;
  if (!window.XLSX) {
    throw new Error("Excel okuyucu yüklenemedi. İnternet bağlantısını ve SheetJS dosyasını kontrol edin.");
  }

  const buffer = await file.arrayBuffer();
  state.workbook = window.XLSX.read(buffer, { type: "array", cellDates: false });

  elements.sheetSelect.innerHTML = "";
  for (const name of state.workbook.SheetNames) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    elements.sheetSelect.appendChild(option);
  }
  elements.sheetSelect.disabled = false;

  const preferred = state.workbook.SheetNames.includes("floor_2")
    ? "floor_2"
    : state.workbook.SheetNames[0];
  elements.sheetSelect.value = preferred;
  selectWorkbookSheet(preferred);
}

async function loadSampleRoute() {
  const response = await fetch("./ornek-rota.json", { cache: "no-store" });
  if (!response.ok) throw new Error("Örnek rota dosyası yüklenemedi.");
  const route = await response.json();
  elements.routeJson.value = JSON.stringify(route, null, 2);
  showMessage("Örnek algoritma rotası yüklendi.", "success");
}

async function handleRouteFile(file) {
  if (!file) return;
  const text = await file.text();
  JSON.parse(text); // Dosyayı alana koymadan önce doğrula.
  elements.routeJson.value = text;
  showMessage("Rota JSON dosyası okundu.", "success");
}

function parseRouteTextarea() {
  const text = elements.routeJson.value.trim();
  if (!text) throw new Error("Rota JSON alanı boş.");
  return normalizeRoute(JSON.parse(text));
}

function startSession() {
  clearMessage();
  const baseRoute = parseRouteTextarea();
  const alternativeRack = elements.alternativeRack.value.trim();
  if (!alternativeRack) throw new Error("Sabit alternatif rafı yazın veya listeden seçin.");

  const validation = validateRouteRacks(baseRoute, alternativeRack, state.validRacks);
  if (!validation.valid) {
    throw new Error(`Raf haritasında bulunamayan kodlar: ${validation.missing.join(", ")}`);
  }

  state.baseRoute = baseRoute;
  state.session = createSession(baseRoute, alternativeRack);
  lockSetup(true);
  renderAll();

  if (validation.warning) {
    showMessage(validation.warning, "warning");
  } else {
    showMessage("Toplama simülasyonu başlatıldı. Algoritmanın orijinal sırası korunuyor.", "success");
  }
}

function lockSetup(locked) {
  [
    elements.excelInput,
    elements.sheetSelect,
    elements.routeFileInput,
    elements.routeJson,
    elements.alternativeRack,
    elements.sampleRouteButton,
    elements.startButton,
  ].forEach((element) => {
    element.disabled = locked;
  });
  elements.sheetSelect.disabled = locked || !state.workbook;
  elements.resetButton.disabled = !locked;
  elements.downloadJsonButton.disabled = !locked;
  elements.downloadCsvButton.disabled = !locked;
}

function resetSession() {
  state.baseRoute = null;
  state.session = null;
  lockSetup(false);
  renderAll();
  showMessage("Simülasyon sıfırlandı. Yüklenen Excel raf listesi korunuyor.", "info");
}

function normalFound(found) {
  answerNormalTask(state.session, found);
  renderAll();
}

function alternativeFound(found) {
  answerAlternativeTask(state.session, found);
  renderAll();
}

function renderCurrentTask() {
  const session = state.session;
  if (!session) {
    elements.currentPanel.hidden = true;
    elements.completionPanel.hidden = true;
    return;
  }

  const task = currentTask(session);
  if (!task) {
    elements.currentPanel.hidden = true;
    elements.completionPanel.hidden = !session.completed;
    return;
  }

  elements.currentPanel.hidden = false;
  elements.completionPanel.hidden = true;
  elements.currentPhase.textContent = task.phase === "NORMAL" ? "NORMAL ROTA" : "SONA EKLENEN ALTERNATİF DURAK";
  elements.currentPhase.dataset.phase = task.phase;
  elements.currentRack.textContent = task.raf;
  elements.currentProduct.textContent = task.item.urun_kodu;
  elements.currentQuantity.textContent = `${task.item.miktar.toLocaleString("tr-TR")} adet`;
  elements.currentExplanation.textContent = task.phase === "NORMAL"
    ? "Ürün bu rafta bulunamadığında sabit alternatif raf, algoritma rotasının sonuna eklenecektir."
    : `Bu ürün ilk olarak ${task.item.ilk_raf} rafında bulunamadı.`;

  elements.normalActions.hidden = task.phase !== "NORMAL";
  elements.alternativeActions.hidden = task.phase !== "ALTERNATIVE";
}

function renderProgress() {
  if (!state.session) {
    elements.progressBar.style.width = "0%";
    elements.progressText.textContent = "Simülasyon başlamadı";
    return;
  }

  const session = state.session;
  const total = session.normalQueue.length + session.lateItems.length;
  const done = session.normalCursor + session.alternativeCursor;
  const percent = total === 0 ? 0 : Math.min(100, Math.round((done / total) * 100));
  elements.progressBar.style.width = `${percent}%`;
  elements.progressText.textContent = session.completed
    ? "Toplama tamamlandı"
    : `${done.toLocaleString("tr-TR")} / ${total.toLocaleString("tr-TR")} ürün işlendi`;
}

function renderStats() {
  if (!state.session) {
    Object.values(elements.stats).forEach((el) => { el.textContent = "0"; });
    return;
  }
  const summary = sessionSummary(state.session);
  elements.stats.normalFound.textContent = summary.normalRaftanBulunan.toLocaleString("tr-TR");
  elements.stats.normalMissing.textContent = summary.normalRaftaBulunamayan.toLocaleString("tr-TR");
  elements.stats.alternativeFound.textContent = summary.alternatiftenBulunan.toLocaleString("tr-TR");
  elements.stats.finalStops.textContent = summary.nihaiDurakSayisi.toLocaleString("tr-TR");
}

function renderRoute() {
  elements.routeList.innerHTML = "";
  if (!state.session) {
    elements.routeList.innerHTML = '<li class="route-empty">Rota başlatıldığında burada görünecek.</li>';
    return;
  }

  const finalRoute = buildCurrentRoute(state.session);
  finalRoute.forEach((stop, index) => {
    const li = document.createElement("li");
    li.className = `route-stop ${stop.kaynak === SOURCE.ALTERNATIVE ? "route-stop--alternative" : ""}`;

    const badge = document.createElement("span");
    badge.className = "route-stop__number";
    badge.textContent = String(index + 1);

    const content = document.createElement("div");
    content.className = "route-stop__content";
    const title = document.createElement("strong");
    title.textContent = stop.raf;
    const detail = document.createElement("span");
    detail.textContent = `${stop.urunler.length} ürün • ${stop.kaynak === SOURCE.ALTERNATIVE ? "Alternatif kuyruk" : "Algoritma rotası"}`;
    content.append(title, detail);

    li.append(badge, content);
    elements.routeList.appendChild(li);
  });
}

function renderLogs() {
  elements.logBody.innerHTML = "";
  const logs = state.session?.logs ?? [];
  elements.emptyLog.hidden = logs.length > 0;

  for (const log of [...logs].reverse()) {
    const row = document.createElement("tr");
    const values = [log.sira, log.raf, log.urun_kodu, log.miktar, log.sonuc, log.aciklama];
    values.forEach((value, index) => {
      const cell = document.createElement("td");
      cell.textContent = String(value);
      if (index === 4) cell.className = `status-cell status-cell--${log.sonuc.toLowerCase()}`;
      row.appendChild(cell);
    });
    elements.logBody.appendChild(row);
  }
}

function renderAll() {
  renderCurrentTask();
  renderProgress();
  renderStats();
  renderRoute();
  renderLogs();
}

function exportJson() {
  if (!state.session) return;
  const snapshot = exportSnapshot(state.session);
  const fileName = `toplama-sonucu-${safeFileName(state.session.alternativeRack)}.json`;
  downloadBlob(JSON.stringify(snapshot, null, 2), "application/json;charset=utf-8", fileName);
}

function exportCsv() {
  if (!state.session) return;
  const headers = ["SIRA", "FAZ", "RAF", "ILK_RAF", "URUN_KODU", "MIKTAR", "SONUC", "ACIKLAMA", "ZAMAN"];
  const rows = state.session.logs.map((log) => [
    log.sira,
    log.faz,
    log.raf,
    log.ilk_raf,
    log.urun_kodu,
    log.miktar,
    log.sonuc,
    log.aciklama,
    log.zaman,
  ]);
  const csv = "\ufeff" + [headers, ...rows].map((row) => row.map(escapeCsv).join(";")).join("\r\n");
  downloadBlob(csv, "text/csv;charset=utf-8", "toplama-islem-logu.csv");
}

function bindEvents() {
  elements.excelInput.addEventListener("change", async (event) => {
    try {
      await handleExcelFile(event.target.files?.[0]);
      showMessage("Excel raf haritası tarayıcı belleğinde okundu; dosya sunucuya gönderilmedi.", "success");
    } catch (error) {
      showMessage(error.message, "error");
    }
  });

  elements.sheetSelect.addEventListener("change", () => selectWorkbookSheet(elements.sheetSelect.value));
  elements.rackSearch.addEventListener("input", fillRackSuggestions);

  elements.routeFileInput.addEventListener("change", async (event) => {
    try {
      await handleRouteFile(event.target.files?.[0]);
    } catch (error) {
      showMessage(`Rota dosyası okunamadı: ${error.message}`, "error");
    }
  });

  elements.sampleRouteButton.addEventListener("click", async () => {
    try { await loadSampleRoute(); } catch (error) { showMessage(error.message, "error"); }
  });

  elements.startButton.addEventListener("click", () => {
    try { startSession(); } catch (error) { showMessage(error.message, "error"); }
  });
  elements.resetButton.addEventListener("click", resetSession);
  elements.foundButton.addEventListener("click", () => normalFound(true));
  elements.notFoundButton.addEventListener("click", () => normalFound(false));
  elements.altFoundButton.addEventListener("click", () => alternativeFound(true));
  elements.altNotFoundButton.addEventListener("click", () => alternativeFound(false));
  elements.downloadJsonButton.addEventListener("click", exportJson);
  elements.downloadCsvButton.addEventListener("click", exportCsv);
}

bindEvents();
renderAll();
loadSampleRoute().catch(() => {});
