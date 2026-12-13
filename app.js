(() => {
  "use strict";

  const STORAGE_KEY = "gestion_parrillas_v1";

  const DEFAULT_DATA = () => ({
    version: 1,
    updatedAt: new Date().toISOString(),
    models: {
      estandar: {
        id: "estandar",
        name: "Diván Estándar",
        armadas: 0,
        notes: "",
        parts: [
          { id: "cabecera", name: "Cabecera", measure: "87,5 cm", disponibles: 0, porArmado: 1 },
          { id: "soporte_cabecera", name: "Soporte de cabecera", measure: "66 cm", disponibles: 0, porArmado: 1 },
          { id: "larguero", name: "Larguero", measure: "1,87 mts", disponibles: 0, porArmado: 1 },
          { id: "soporte_larguero", name: "Soporte de larguero", measure: "1,63 mts", disponibles: 0, porArmado: 1 },
          { id: "tablillas", name: "Tablillas", measure: "81 cm", disponibles: 0, porArmado: 1 }
        ]
      },
      belsogno: {
        id: "belsogno",
        name: "Diván Belsogno",
        armadas: 0,
        notes: "",
        parts: [
          { id: "cabecera", name: "Cabecera", measure: "75 cm", disponibles: 0, porArmado: 1 },
          { id: "soporte_cabecera", name: "Soporte de cabecera", measure: "54 cm", disponibles: 0, porArmado: 1 },
          { id: "larguero", name: "Larguero", measure: "1,77 mts", disponibles: 0, porArmado: 1 },
          { id: "soporte_larguero", name: "Soporte de larguero", measure: "1,54 mts", disponibles: 0, porArmado: 1 },
          { id: "tablillas", name: "Tablillas", measure: "68,5 cm", disponibles: 0, porArmado: 1 }
        ]
      }
    }
  });

  let state = loadState();
  let activeSheet = "estandar";
  let deferredInstallPrompt = null;

  // DOM refs
  const modelSheetEl = document.getElementById("model-sheet");
  const resumenSheetEl = document.getElementById("resumen-sheet");
  const tabButtons = document.querySelectorAll(".sheet-tab");
  const saveStatusEl = document.getElementById("save-status");
  const offlineBadgeEl = document.getElementById("offline-badge");
  const formulaTextEl = document.getElementById("formula-text");
  const installBtn = document.getElementById("install-btn");
  const installModalBtn = document.getElementById("install-modal-btn");
  const menuBtn = document.getElementById("menu-btn");
  const optionsDialog = document.getElementById("options-dialog");
  const closeOptionsBtn = document.getElementById("close-options-btn");
  const exportCsvBtn = document.getElementById("export-csv-btn");
  const exportJsonBtn = document.getElementById("export-json-btn");
  const importJsonInput = document.getElementById("import-json-input");
  const resetBtn = document.getElementById("reset-btn");

  function sanitizeInt(value, min = 0) {
    const parsed = parseInt(String(value).replace(/[^\d-]/g, ""), 10);
    if (Number.isNaN(parsed)) return min;
    return Math.max(min, parsed);
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return DEFAULT_DATA();
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.models || !parsed.models.estandar || !parsed.models.belsogno) {
        return DEFAULT_DATA();
      }
      return parsed;
    } catch {
      return DEFAULT_DATA();
    }
  }

  function saveState(reason = "Guardado en dispositivo") {
    state.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      const time = new Date(state.updatedAt).toLocaleTimeString("es-AR", {
        hour: "2-digit",
        minute: "2-digit"
      });
      saveStatusEl.textContent = `${reason} · ${time}`;
    } catch {
      saveStatusEl.textContent = "Error al guardar en dispositivo";
    }
  }

  function getPossibleBuilds(model) {
    const counts = model.parts.map((p) => {
      const req = Math.max(1, sanitizeInt(p.porArmado, 1));
      return Math.floor(sanitizeInt(p.disponibles, 0) / req);
    });
    return counts.length ? Math.min(...counts) : 0;
  }

  function getTotalLooseParts(model) {
    return model.parts.reduce((acc, p) => acc + sanitizeInt(p.disponibles, 0), 0);
  }

  function updateFormulaBar(text) {
    formulaTextEl.textContent = text;
  }

  function renderActiveSheet() {
    tabButtons.forEach((btn) => {
      const isActive = btn.dataset.sheet === activeSheet;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
    });

    if (activeSheet === "resumen") {
      modelSheetEl.hidden = true;
      resumenSheetEl.hidden = false;
      renderResumenSheet();
    } else {
      resumenSheetEl.hidden = true;
      modelSheetEl.hidden = false;
      renderModelSheet(state.models[activeSheet]);
    }
  }

  function renderModelSheet(model) {
    const possible = getPossibleBuilds(model);

    modelSheetEl.innerHTML = `
      <div class="assembled-card">
        <div class="assembled-top">
          <div class="assembled-title-wrap">
            <span class="assembled-label">Total Armadas Completas</span>
            <span class="assembled-model">${escapeHtml(model.name)}</span>
          </div>
          <div class="assembled-controls">
            <button class="step-btn" type="button" data-action="armadas-step" data-delta="-1" aria-label="Restar 1 armada">−</button>
            <input
              id="armadas-input"
              class="assembled-input"
              type="number"
              inputmode="numeric"
              min="0"
              value="${model.armadas}"
              aria-label="Total armadas de ${escapeHtml(model.name)}"
            />
            <button class="step-btn" type="button" data-action="armadas-step" data-delta="1" aria-label="Sumar 1 armada">+</button>
          </div>
        </div>
        <div class="assembled-meta">
          <span class="possible-badge" id="possible-badge">
            Con piezas disponibles podés armar: <strong>${possible}</strong>
          </span>
          <button
            id="assemble-one-btn"
            class="btn btn-assemble-one"
            type="button"
            ${possible < 1 ? "disabled" : ""}
            title="Suma 1 armada y descuenta las piezas según la columna x1"
          >
            Armar +1 (descontar piezas)
          </button>
        </div>
      </div>

      <div class="excel-wrap">
        <table class="excel-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Pieza y Medida</th>
              <th class="col-num">Disponibles</th>
              <th class="col-num" title="Cuántas piezas usa 1 parrilla armada">Usa x1</th>
              <th class="col-num">Alcanza</th>
            </tr>
          </thead>
          <tbody>
            ${model.parts.map((part, idx) => {
              const req = Math.max(1, sanitizeInt(part.porArmado, 1));
              const canBuild = Math.floor(part.disponibles / req);
              return `
                <tr data-part-idx="${idx}">
                  <td class="row-idx">${idx + 1}</td>
                  <td>
                    <div class="part-name">${escapeHtml(part.name)}</div>
                    <span class="part-measure">${escapeHtml(part.measure)}</span>
                  </td>
                  <td class="col-num">
                    <div class="cell-stepper">
                      <button class="step-btn" type="button" data-action="part-step" data-idx="${idx}" data-delta="-1" aria-label="Restar ${escapeHtml(part.name)}">−</button>
                      <input
                        class="cell-input ${part.disponibles === 0 ? "is-zero" : ""}"
                        type="number"
                        inputmode="numeric"
                        min="0"
                        data-field="disponibles"
                        data-idx="${idx}"
                        value="${part.disponibles}"
                        aria-label="Disponibles ${escapeHtml(part.name)}"
                      />
                      <button class="step-btn" type="button" data-action="part-step" data-idx="${idx}" data-delta="1" aria-label="Sumar ${escapeHtml(part.name)}">+</button>
                    </div>
                  </td>
                  <td class="col-num">
                    <input
                      class="cell-input cell-input-sm"
                      type="number"
                      inputmode="numeric"
                      min="1"
                      data-field="porArmado"
                      data-idx="${idx}"
                      value="${req}"
                      aria-label="Piezas por armado ${escapeHtml(part.name)}"
                    />
                  </td>
                  <td class="col-num can-build-cell ${canBuild === 0 ? "can-build-zero" : "can-build-ok"}" data-can-build-idx="${idx}">
                    ${canBuild}
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>

      <div class="notes-box">
        <label class="notes-label" for="model-notes">Notas de ${escapeHtml(model.name)}</label>
        <textarea
          id="model-notes"
          class="notes-input"
          placeholder="Ej: Faltan tablillas de 81 cm, pedido para el viernes..."
        >${escapeHtml(model.notes || "")}</textarea>
      </div>
    `;

    bindModelSheetEvents(model);
  }

  function bindModelSheetEvents(model) {
    const armadasInput = document.getElementById("armadas-input");
    const assembleOneBtn = document.getElementById("assemble-one-btn");
    const notesEl = document.getElementById("model-notes");

    armadasInput.addEventListener("input", () => {
      model.armadas = sanitizeInt(armadasInput.value, 0);
      saveState();
      updateFormulaBar(`${model.name} → Total Armadas = ${model.armadas}`);
    });

    armadasInput.addEventListener("blur", () => {
      armadasInput.value = model.armadas;
    });

    modelSheetEl.querySelectorAll('[data-action="armadas-step"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const delta = parseInt(btn.dataset.delta, 10);
        model.armadas = Math.max(0, model.armadas + delta);
        armadasInput.value = model.armadas;
        saveState();
        updateFormulaBar(`${model.name} → Total Armadas = ${model.armadas}`);
      });
    });

    assembleOneBtn.addEventListener("click", () => {
      const possible = getPossibleBuilds(model);
      if (possible < 1) return;
      model.parts.forEach((p) => {
        const req = Math.max(1, sanitizeInt(p.porArmado, 1));
        p.disponibles = Math.max(0, p.disponibles - req);
      });
      model.armadas += 1;
      saveState("Armado registrado");
      renderModelSheet(model);
      updateFormulaBar(`${model.name}: +1 armada (piezas descontadas)`);
    });

    modelSheetEl.querySelectorAll('[data-action="part-step"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.idx, 10);
        const delta = parseInt(btn.dataset.delta, 10);
        const part = model.parts[idx];
        part.disponibles = Math.max(0, part.disponibles + delta);
        const input = modelSheetEl.querySelector(`input[data-field="disponibles"][data-idx="${idx}"]`);
        input.value = part.disponibles;
        input.classList.toggle("is-zero", part.disponibles === 0);
        refreshDerivedCells(model, idx);
        saveState();
        updateFormulaBar(`${part.name} (${part.measure}) → Disponibles = ${part.disponibles}`);
      });
    });

    modelSheetEl.querySelectorAll("input[data-field]").forEach((input) => {
      input.addEventListener("input", () => {
        const idx = parseInt(input.dataset.idx, 10);
        const field = input.dataset.field;
        const part = model.parts[idx];
        if (field === "disponibles") {
          part.disponibles = sanitizeInt(input.value, 0);
          input.classList.toggle("is-zero", part.disponibles === 0);
        } else if (field === "porArmado") {
          part.porArmado = sanitizeInt(input.value, 1);
        }
        refreshDerivedCells(model, idx);
        saveState();
        updateFormulaBar(`${part.name} (${part.measure}) → Disponibles: ${part.disponibles} | Usa x1: ${part.porArmado}`);
      });

      input.addEventListener("blur", () => {
        const idx = parseInt(input.dataset.idx, 10);
        const field = input.dataset.field;
        input.value = model.parts[idx][field];
      });
    });

    notesEl.addEventListener("input", () => {
      model.notes = notesEl.value;
      saveState();
    });
  }

  function refreshDerivedCells(model, idx) {
    const part = model.parts[idx];
    const req = Math.max(1, sanitizeInt(part.porArmado, 1));
    const canBuild = Math.floor(part.disponibles / req);
    const cell = modelSheetEl.querySelector(`[data-can-build-idx="${idx}"]`);
    if (cell) {
      cell.textContent = canBuild;
      cell.classList.toggle("can-build-zero", canBuild === 0);
      cell.classList.toggle("can-build-ok", canBuild > 0);
    }

    const possible = getPossibleBuilds(model);
    const badge = document.getElementById("possible-badge");
    const assembleBtn = document.getElementById("assemble-one-btn");
    if (badge) {
      badge.innerHTML = `Con piezas disponibles podés armar: <strong>${possible}</strong>`;
    }
    if (assembleBtn) {
      assembleBtn.disabled = possible < 1;
    }
  }

  function renderResumenSheet() {
    const est = state.models.estandar;
    const bel = state.models.belsogno;
    const totalArmadas = est.armadas + bel.armadas;
    const totalPiezas = getTotalLooseParts(est) + getTotalLooseParts(bel);

    resumenSheetEl.innerHTML = `
      <div class="assembled-card">
        <div class="assembled-top">
          <div class="assembled-title-wrap">
            <span class="assembled-label">Resumen General</span>
            <span class="assembled-model">Total Armadas: ${totalArmadas} · Piezas Sueltas: ${totalPiezas}</span>
          </div>
          <button id="resumen-export-btn" class="btn btn-primary" type="button">Exportar Excel (.csv)</button>
        </div>
      </div>

      <div class="summary-grid">
        ${[est, bel].map((m) => {
          const possible = getPossibleBuilds(m);
          const loose = getTotalLooseParts(m);
          return `
            <div class="summary-card">
              <div class="summary-card-header">
                <h2 class="summary-card-title">${escapeHtml(m.name)}</h2>
                <button class="btn btn-secondary" type="button" data-goto="${m.id}">Abrir hoja</button>
              </div>
              <div class="summary-kpi-row">
                <div class="kpi-box kpi-green">
                  <div class="kpi-val">${m.armadas}</div>
                  <div class="kpi-lbl">Armadas Completas</div>
                </div>
                <div class="kpi-box">
                  <div class="kpi-val">${possible}</div>
                  <div class="kpi-lbl">Armables con stock</div>
                </div>
              </div>
              <div class="excel-wrap">
                <table class="excel-table">
                  <thead>
                    <tr>
                      <th>Pieza</th>
                      <th>Medida</th>
                      <th class="col-num">Disp.</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${m.parts.map((p) => `
                      <tr>
                        <td>${escapeHtml(p.name)}</td>
                        <td><span class="part-measure">${escapeHtml(p.measure)}</span></td>
                        <td class="col-num"><strong>${p.disponibles}</strong></td>
                      </tr>
                    `).join("")}
                    <tr>
                      <td colspan="2"><strong>Total piezas sueltas</strong></td>
                      <td class="col-num"><strong>${loose}</strong></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;

    resumenSheetEl.querySelectorAll("[data-goto]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeSheet = btn.dataset.goto;
        renderActiveSheet();
      });
    });

    const resumenExportBtn = document.getElementById("resumen-export-btn");
    if (resumenExportBtn) {
      resumenExportBtn.addEventListener("click", exportToCsv);
    }
  }

  function exportToCsv() {
    const rows = [
      ["Modelo", "Total Armadas Completas", "Pieza", "Medida", "Piezas Disponibles", "Usa por 1 Armada", "Armables por Pieza"]
    ];

    Object.values(state.models).forEach((m) => {
      m.parts.forEach((p) => {
        const req = Math.max(1, sanitizeInt(p.porArmado, 1));
        const can = Math.floor(p.disponibles / req);
        rows.push([
          m.name,
          m.armadas,
          p.name,
          p.measure,
          p.disponibles,
          req,
          can
        ]);
      });
    });

    const csvContent = "\uFEFF" + rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";"))
      .join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, `parrillas-stock-${dateStr}.csv`);
    updateFormulaBar("Archivo Excel (.csv) exportado");
  }

  function exportToJson() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, `parrillas-respaldo-${dateStr}.json`);
    updateFormulaBar("Respaldo (.json) exportado");
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Tab navigation
  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeSheet = btn.dataset.sheet;
      renderActiveSheet();
      updateFormulaBar(`Hoja activa: ${btn.textContent.trim()}`);
    });
  });

  // Options modal
  menuBtn.addEventListener("click", () => optionsDialog.showModal());
  closeOptionsBtn.addEventListener("click", () => optionsDialog.close());
  optionsDialog.addEventListener("click", (e) => {
    if (e.target === optionsDialog) optionsDialog.close();
  });

  exportCsvBtn.addEventListener("click", exportToCsv);
  exportJsonBtn.addEventListener("click", exportToJson);

  importJsonInput.addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || !parsed.models || !parsed.models.estandar || !parsed.models.belsogno) {
        alert("El archivo no tiene el formato válido de Gestión de Parrillas.");
        return;
      }
      state = parsed;
      saveState("Respaldo cargado");
      renderActiveSheet();
      optionsDialog.close();
    } catch {
      alert("No se pudo leer el archivo de respaldo.");
    } finally {
      importJsonInput.value = "";
    }
  });

  resetBtn.addEventListener("click", () => {
    if (!confirm("¿Seguro que querés poner en 0 todas las piezas y armadas?")) return;
    state = DEFAULT_DATA();
    saveState("Planilla reiniciada");
    renderActiveSheet();
    optionsDialog.close();
  });

  // PWA install prompt (Android Chrome)
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    installBtn.hidden = false;
    installModalBtn.hidden = false;
  });

  async function handleInstallClick() {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === "accepted") {
      installBtn.hidden = true;
      installModalBtn.hidden = true;
    }
    deferredInstallPrompt = null;
  }

  installBtn.addEventListener("click", handleInstallClick);
  installModalBtn.addEventListener("click", handleInstallClick);

  window.addEventListener("appinstalled", () => {
    installBtn.hidden = true;
    installModalBtn.hidden = true;
    updateFormulaBar("App instalada en el dispositivo");
  });

  // Online / Offline indicator
  function syncOnlineBadge() {
    offlineBadgeEl.hidden = navigator.onLine;
  }
  window.addEventListener("online", syncOnlineBadge);
  window.addEventListener("offline", syncOnlineBadge);
  syncOnlineBadge();

  // Register Service Worker for offline use
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {
        // Ignore registration errors when opened via file://
      });
    });
  }

  // Initial render
  renderActiveSheet();
})();
