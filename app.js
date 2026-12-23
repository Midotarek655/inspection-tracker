(() => {
  "use strict";

  const KEY = "inspection-tracker-v1";
  const PREF_KEY = "inspection-tracker-prefs";
  const CONFIG_KEY = "inspection-tracker-config-v4";
  const QUEUE_KEY = "inspection-tracker-queue-v4";

  const DEFAULT_CONFIG = {
    areas: ["IC-01", "IC-02", "IC-03", "Link-01", "Link-02", "Link-03", "Link-04"],
    works: ["سيفيل", "إنشائي", "ميكانيكا", "كهرباء", "طرق", "كوبري", "تحويلة", "أخرى"],
    reasons: [
      "فرق في المناسيب",
      "إعادة دك واختبار",
      "عدم مطابقة اللوحات المعتمدة",
      "بانتظار تقرير المختبر",
      "عدم جاهزية الموقع"
    ],
    seqPrefix: "INS-",
    updatedAt: ""
  };

  const RESULTS = ["Approved", "Rejected", "Pending", "Comments"];

  const $ = (id) => document.getElementById(id);

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  let records = loadJSON(KEY, []);
  if (!Array.isArray(records)) records = [];

  let prefs = {
    area: "",
    work: "",
    contractor: "",
    sheetUrl: "",
    token: "",
    enteredBy: "",
    dismissedIosPrompt: false,
    ...loadJSON(PREF_KEY, {})
  };

  let config = {
    ...DEFAULT_CONFIG,
    ...loadJSON(CONFIG_KEY, {})
  };
  if (!Array.isArray(config.areas) || !config.areas.length) config.areas = [...DEFAULT_CONFIG.areas];
  if (!Array.isArray(config.works) || !config.works.length) config.works = [...DEFAULT_CONFIG.works];
  if (!Array.isArray(config.reasons)) config.reasons = [...DEFAULT_CONFIG.reasons];
  if (!config.seqPrefix) config.seqPrefix = "INS-";

  let syncQueue = loadJSON(QUEUE_KEY, []);
  if (!Array.isArray(syncQueue)) syncQueue = [];

  let selectedWork = "";
  let selectedResult = "";
  let editingId = null;
  let quickWirId = null;
  let dateRange = "all";
  let analyticsScope = "filtered";
  let reportMode = "today";
  let isFlushing = false;
  let toastTimer = null;

  // Backfill sequential numbers on legacy V1-V3 records
  function ensureSequenceNumbers() {
    let changed = false;
    let maxNum = 0;
    const prefix = config.seqPrefix || "INS-";

    records.forEach((r) => {
      if (r.seq) {
        const m = String(r.seq).match(/(\d+)$/);
        if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
      }
    });

    const sortedByDt = [...records].sort((a, b) => String(a.dt || "").localeCompare(String(b.dt || "")));
    sortedByDt.forEach((r) => {
      if (!r.seq) {
        maxNum += 1;
        r.seq = `${prefix}${String(maxNum).padStart(4, "0")}`;
        changed = true;
      }
    });
    return changed;
  }

  function nextSeqPreview() {
    const prefix = config.seqPrefix || "INS-";
    let maxNum = 0;
    records.forEach((r) => {
      const m = String(r.seq || "").match(/(\d+)$/);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    });
    return `${prefix}${String(maxNum + 1).padStart(4, "0")}`;
  }

  function saveAll() {
    try {
      localStorage.setItem(KEY, JSON.stringify(records));
      localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
      localStorage.setItem(QUEUE_KEY, JSON.stringify(syncQueue));
      return true;
    } catch {
      showToast("فشل الحفظ المحلي — تحقق من مساحة المتصفح.", true);
      return false;
    }
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));
  }

  function nowLocalInput() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function todayYMD() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function formatDisplayDate(isoOrLocal) {
    if (!isoOrLocal) return "—";
    try {
      const d = new Date(isoOrLocal);
      if (Number.isNaN(d.getTime())) return String(isoOrLocal).replace("T", " ");
      return d.toLocaleString("ar-SA", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch {
      return String(isoOrLocal).replace("T", " ");
    }
  }

  function uid() {
    return globalThis.crypto?.randomUUID?.()
      || `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function showToast(msg, isErr = false) {
    const t = $("toast");
    t.textContent = msg;
    t.style.background = isErr ? "#991b1b" : "#091b2d";
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3000);
  }

  // Cloud / Offline Queue Helpers
  function currentEnteredBy() {
    const input = document.getElementById("enteredByName");
    const name = String((input && input.value) || prefs.enteredBy || "").trim();
    if (name && name !== prefs.enteredBy) {
      prefs.enteredBy = name;
      saveAll();
    }
    return name;
  }

  function requireEnteredBy() {
    const name = currentEnteredBy();
    if (!name) {
      showToast("اكتب اسم المُدخل أولاً في تبويب المزامنة.", true);
      navigateTo("settings");
      const input = document.getElementById("enteredByName");
      if (input) setTimeout(() => input.focus(), 60);
    }
    return name;
  }

  function isCloudReady() {
    return !!(prefs.sheetUrl && prefs.token && prefs.token.length >= 24);
  }

  function updateNetworkAndSyncUI(state = null, customText = "") {
    const offline = !navigator.onLine;
    $("offlineBanner").hidden = !offline;

    const pill = $("syncPill");
    const textEl = $("syncPillText");
    const queueBadge = $("queueBadge");

    pill.className = "sync-pill";

    if (syncQueue.length > 0) {
      queueBadge.hidden = false;
      queueBadge.textContent = `بانتظار المزامنة: ${syncQueue.length}`;
    } else {
      queueBadge.hidden = true;
    }

    if (!isCloudReady()) {
      textEl.textContent = "وضع محلي";
      return;
    }

    if (state === "syncing") {
      pill.classList.add("syncing");
      textEl.textContent = customText || "جاري المزامنة...";
    } else if (offline || syncQueue.length > 0) {
      pill.classList.add("queued");
      textEl.textContent = offline
        ? `غير متصل (${syncQueue.length})`
        : `بانتظار الرفع (${syncQueue.length})`;
    } else if (state === "error") {
      pill.classList.add("error");
      textEl.textContent = customText || "تعذر الاتصال";
    } else {
      pill.classList.add("connected");
      textEl.textContent = customText || "متصل • متزامن";
    }
  }

  function setSyncMsg(msg, isErr = false) {
    const el = $("syncStatus");
    el.classList.toggle("err", isErr);
    el.textContent = msg;
  }

  function enqueueSync(action, data) {
    if (!isCloudReady()) return;
    // Deduplicate same record id in queue by keeping latest operation
    if (data && data.id) {
      syncQueue = syncQueue.filter((q) => !(q.data && String(q.data.id) === String(data.id)));
    } else if (action === "save_config") {
      syncQueue = syncQueue.filter((q) => q.action !== "save_config");
    }
    syncQueue.push({ action, data, queuedAt: new Date().toISOString() });
    saveAll();
    updateNetworkAndSyncUI();
  }

  async function apiPost(action, data) {
    if (!isCloudReady()) return null;
    updateNetworkAndSyncUI("syncing");
    try {
      const res = await fetch(prefs.sheetUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          token: prefs.token,
          action,
          data
        })
      });
      const json = await res.json();
      if (!json.ok) {
        updateNetworkAndSyncUI("error", "رفض السيرفر");
        setSyncMsg("رفض السيرفر الطلب: " + (json.error || "خطأ غير معروف"), true);
        return json;
      }
      updateNetworkAndSyncUI("connected");
      return json;
    } catch (err) {
      updateNetworkAndSyncUI("error", navigator.onLine ? "انقطع الاتصال" : "");
      setSyncMsg("تعذر الاتصال بالسيرفر: " + err.message, true);
      return null;
    }
  }

  async function flushQueue() {
    if (!isCloudReady() || !navigator.onLine || isFlushing || syncQueue.length === 0) {
      return;
    }
    isFlushing = true;
    updateNetworkAndSyncUI("syncing", `رفع ${syncQueue.length} عملية...`);

    const remaining = [];
    for (let i = 0; i < syncQueue.length; i++) {
      const job = syncQueue[i];
      const res = await apiPost(job.action, job.data);
      if (res && res.ok) {
        if (job.action === "upsert" && res.version && job.data?.id) {
          const rec = records.find((r) => String(r.id) === String(job.data.id));
          if (rec) rec.version = res.version;
        }
      } else if (res && !res.ok && String(res.error || "").includes("conflict")) {
        // Conflict: skip retrying stale item and warn user
        showToast("تعارض نسخة في سجل: اسحب للتحديث", true);
      } else {
        // Network error or transient issue: keep rest in queue
        remaining.push(job, ...syncQueue.slice(i + 1));
        break;
      }
    }

    syncQueue = remaining;
    saveAll();
    isFlushing = false;
    updateNetworkAndSyncUI();
    renderAll();
  }

  async function syncPull() {
    if (!currentEnteredBy()) {
      setSyncMsg("اكتب اسم المُدخل أولاً في تبويب المزامنة.", true);
      return;
    }
    if (!isCloudReady()) {
      setSyncMsg("أدخل رابط Web App URL ومفتاح TRACKER_TOKEN (24 حرفاً على الأقل) أولاً.", true);
      return;
    }
    if (!navigator.onLine) {
      setSyncMsg("لا يوجد اتصال بالإنترنت حالياً. ستتم المزامنة تلقائياً عند عودة الشبكة.", true);
      return;
    }

    // Push pending local changes first
    await flushQueue();

    setSyncMsg("جاري جلب السجلات والإعدادات من Google Sheets...");
    const json = await apiPost("list", {});
    if (!json || !json.ok) return;

    const remoteData = Array.isArray(json.data) ? json.data : [];
    const tombstones = new Set((json.tombstones || []).map((t) => String(t.id)));

    const map = new Map();
    records.forEach((r) => {
      if (!tombstones.has(String(r.id))) map.set(String(r.id), r);
    });
    remoteData.forEach((rem) => {
      const id = String(rem.id);
      const loc = map.get(id);
      if (!loc || String(rem.updatedAt || "") >= String(loc.updatedAt || "")) {
        map.set(id, rem);
      }
    });

    records = [...map.values()];
    ensureSequenceNumbers();

    // Sync Config if server returned one and is newer
    if (json.config && typeof json.config === "object") {
      const remoteCfg = json.config;
      if (!config.updatedAt || String(remoteCfg.updatedAt || "") > String(config.updatedAt || "")) {
        if (Array.isArray(remoteCfg.areas) && remoteCfg.areas.length) config.areas = remoteCfg.areas;
        if (Array.isArray(remoteCfg.works) && remoteCfg.works.length) config.works = remoteCfg.works;
        if (Array.isArray(remoteCfg.reasons)) config.reasons = remoteCfg.reasons;
        if (remoteCfg.seqPrefix) config.seqPrefix = remoteCfg.seqPrefix;
        config.updatedAt = remoteCfg.updatedAt || new Date().toISOString();
      }
    }

    saveAll();
    rebuildDynamicControls();
    renderAll();
    setSyncMsg(`تمت المزامنة بنجاح (${records.length} سجل).`);
    updateNetworkAndSyncUI("connected");
  }

  // Dynamic UI Controls (built from customizable config)
  function fillSelect(id, values, placeholder, keepValue = true) {
    const el = $(id);
    const prev = keepValue ? el.value : "";
    el.innerHTML = "";
    el.add(new Option(placeholder, ""));
    values.forEach((v) => el.add(new Option(v, v)));
    if (prev && values.includes(prev)) el.value = prev;
  }

  function selectChip(containerId, value) {
    [...$(containerId).children].forEach((b) => {
      const active = b.dataset.val === value;
      b.classList.toggle("selected", active);
      b.setAttribute("aria-pressed", String(active));
    });
  }

  function renderChips(containerId, values, currentVal, onSelect) {
    const container = $(containerId);
    container.innerHTML = "";
    values.forEach((value) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.dataset.val = value;
      b.textContent = value;
      b.setAttribute("aria-pressed", String(value === currentVal));
      if (value === currentVal) b.classList.add("selected");
      b.addEventListener("click", () => {
        onSelect(value);
        selectChip(containerId, value);
      });
      container.appendChild(b);
    });
  }

  function renderPresets() {
    const wrap = $("presets");
    wrap.innerHTML = "";
    config.reasons.forEach((reason) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = reason;
      b.addEventListener("click", () => {
        const old = $("issueReason").value.trim();
        $("issueReason").value = old ? `${old} - ${reason}` : reason;
      });
      wrap.appendChild(b);
    });
  }

  function updateIssueFields() {
    const required = !!selectedResult && selectedResult !== "Approved";
    $("issueFields").hidden = !required;
    $("issueReason").required = required;
    $("reasonLabel").textContent =
      selectedResult === "Rejected" ? "سبب الرفض *" :
      selectedResult === "Pending" ? "سبب التأجيل *" :
      "الملاحظة الفنية *";
  }

  function updateDataLists() {
    for (const [id, field] of [["itemList", "item"], ["contractorList", "contractor"]]) {
      const list = $(id);
      list.innerHTML = "";
      [...new Set(records.map((r) => r[field]).filter(Boolean))].forEach((val) => {
        const opt = document.createElement("option");
        opt.value = val;
        list.appendChild(opt);
      });
    }
  }

  function renderTagEditor(containerId, listKey) {
    const wrap = $(containerId);
    wrap.innerHTML = "";
    config[listKey].forEach((val, idx) => {
      const chip = document.createElement("span");
      chip.className = "tag-chip";
      chip.innerHTML = `<span>${escapeHTML(val)}</span><button type="button" aria-label="حذف ${escapeHTML(val)}" data-idx="${idx}">×</button>`;
      chip.querySelector("button").addEventListener("click", () => {
        if (listKey !== "reasons" && config[listKey].length <= 1) {
          showToast("يجب أن يبقى عنصر واحد على الأقل.", true);
          return;
        }
        config[listKey].splice(idx, 1);
        persistConfigAndSync();
      });
      wrap.appendChild(chip);
    });
  }

  async function persistConfigAndSync() {
    config.updatedAt = new Date().toISOString();
    saveAll();
    rebuildDynamicControls();
    renderAll();
    showToast("تم تحديث القائمة.");
    if (isCloudReady()) {
      if (navigator.onLine) {
        const res = await apiPost("save_config", config);
        if (!res || !res.ok) enqueueSync("save_config", config);
      } else {
        enqueueSync("save_config", config);
      }
    }
  }

  function rebuildDynamicControls() {
    fillSelect("area", config.areas, "اختر المنطقة");
    fillSelect("farea", config.areas, "الكل");
    fillSelect("fwork", config.works, "الكل");
    fillSelect("fresult", RESULTS, "الكل");

    renderChips("workChips", config.works, selectedWork, (v) => { selectedWork = v; });
    renderChips("resultChips", RESULTS, selectedResult, (v) => {
      selectedResult = v;
      updateIssueFields();
    });
    renderPresets();
    updateDataLists();

    $("seqPrefixInput").value = config.seqPrefix || "INS-";
    renderTagEditor("areasEditor", "areas");
    renderTagEditor("worksEditor", "works");
    renderTagEditor("reasonsEditor", "reasons");

    if (!editingId) {
      const next = nextSeqPreview();
      $("formSeqBadge").textContent = next;
      if (!$("seqInput").value) $("seqInput").value = next;
    }
  }

  function resetForm() {
    $("inspectionForm").reset();
    editingId = null;
    selectedWork = config.works.includes(prefs.work) ? prefs.work : "";
    selectedResult = "";

    const next = nextSeqPreview();
    $("formTitle").textContent = "استلام جديد";
    $("formSeqBadge").textContent = next;
    $("submitBtn").textContent = "حفظ الاستلام ✓";
    $("cancelEdit").hidden = true;
    $("dt").value = nowLocalInput();
    $("area").value = config.areas.includes(prefs.area) ? prefs.area : "";
    $("contractor").value = prefs.contractor || "";
    $("seqInput").value = next;

    selectChip("workChips", selectedWork);
    selectChip("resultChips", "");
    updateIssueFields();
  }

  // Filtering
  function getDateBounds() {
    const today = todayYMD();
    if (dateRange === "today") return { from: today, to: today };
    if (dateRange === "week") {
      const d = new Date();
      d.setDate(d.getDate() - 6);
      const p = (n) => String(n).padStart(2, "0");
      return { from: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, to: today };
    }
    if (dateRange === "month") {
      return { from: `${today.slice(0, 7)}-01`, to: today };
    }
    if (dateRange === "custom") {
      return { from: $("fdateFrom").value, to: $("fdateTo").value };
    }
    return { from: "", to: "" };
  }

  function filteredRecords() {
    const q = $("search").value.trim().toLowerCase();
    const areaVal = $("farea").value;
    const workVal = $("fwork").value;
    const resVal = $("fresult").value;
    const wirVal = $("fwir").value;
    const { from, to } = getDateBounds();

    return records.filter((r) => {
      const ymd = String(r.dt || "").slice(0, 10);
      if (from && ymd < from) return false;
      if (to && ymd > to) return false;
      if (areaVal && r.area !== areaVal) return false;
      if (workVal && r.work !== workVal) return false;
      if (resVal && r.result !== resVal) return false;
      const hasWir = !!String(r.wir || "").trim();
      if (wirVal === "yes" && !hasWir) return false;
      if (wirVal === "no" && hasWir) return false;
      if (q) {
        const match = [
          r.seq, r.item, r.contractor, r.wir,
          r.notes, r.issueReason, r.siteComment, r.area, r.work,
          r.enteredBy, r.lastEditedBy
        ].some((v) => String(v || "").toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    }).sort((a, b) => String(b.dt || "").localeCompare(String(a.dt || "")));
  }

  function resultBadgeClass(res) {
    if (res === "Approved") return "approved";
    if (res === "Rejected") return "rejected";
    if (res === "Comments") return "comments";
    return "pending";
  }

  function renderLog() {
    const data = filteredRecords();
    $("count").textContent = data.length;

    if (!data.length) {
      $("cards").innerHTML = '<div class="panel muted" style="text-align:center;padding:28px">لا توجد استلامات مطابقة للفلاتر الحالية.</div>';
      return;
    }

    $("cards").innerHTML = data.map((r) => {
      const hasWir = !!String(r.wir || "").trim();
      return `
        <article class="card res-${escapeHTML(r.result)}">
          <div class="card-top">
            <span class="card-seq">${escapeHTML(r.seq || "—")}</span>
            <span>${escapeHTML((r.dt || "").replace("T", " "))} • <strong>${escapeHTML(r.area)}</strong></span>
          </div>
          <h3>${escapeHTML(r.item)}</h3>
          <div class="badges-row">
            <span class="badge">${escapeHTML(r.work)}</span>
            <span class="badge ${resultBadgeClass(r.result)}">${escapeHTML(r.result)}</span>
            <span class="badge ${hasWir ? "approved" : "pending"}">${hasWir ? `WIR: ${escapeHTML(r.wir)}` : "بدون WIR"}</span>
          </div>
          <div class="card-meta">
            <p><strong>المقاول:</strong> ${escapeHTML(r.contractor)}</p>
            ${r.enteredBy ? `<p><strong>أدخله:</strong> ${escapeHTML(r.enteredBy)}${r.lastEditedBy && r.lastEditedBy !== r.enteredBy ? ` • <strong>آخر تعديل:</strong> ${escapeHTML(r.lastEditedBy)}` : ""}</p>` : ""}
            ${r.issueReason ? `<p><strong>السبب الفني:</strong> ${escapeHTML(r.issueReason)}</p>` : ""}
            ${r.siteComment ? `<p><strong>تعليق الموقع:</strong> ${escapeHTML(r.siteComment)}</p>` : ""}
            ${r.notes ? `<p><strong>ملاحظات:</strong> ${escapeHTML(r.notes)}</p>` : ""}
            <p class="muted">السجل: ${(r.history || []).length} حدث${r.version ? ` • v${escapeHTML(r.version)}` : ""}</p>
          </div>
          <div class="card-actions">
            <button type="button" class="btn btn-sm btn-primary-soft" data-action="quickwir" data-id="${escapeHTML(r.id)}">${hasWir ? "تعديل WIR" : "＋ إضافة WIR"}</button>
            <button type="button" class="btn btn-sm" data-action="edit" data-id="${escapeHTML(r.id)}">تعديل</button>
            ${r.result !== "Approved" ? `<button type="button" class="btn btn-sm btn-success" data-action="approve" data-id="${escapeHTML(r.id)}">✓ Approved</button>` : ""}
            <button type="button" class="btn btn-sm btn-ghost" data-action="duplicate" data-id="${escapeHTML(r.id)}">تكرار</button>
            <button type="button" class="btn btn-sm btn-ghost" data-action="history" data-id="${escapeHTML(r.id)}">السجل</button>
            <button type="button" class="btn btn-sm btn-danger" data-action="delete" data-id="${escapeHTML(r.id)}">حذف</button>
          </div>
        </article>
      `;
    }).join("");
  }

  function renderAnalytics() {
    const data = analyticsScope === "all" ? records : filteredRecords();
    const total = data.length;
    const approved = data.filter((r) => r.result === "Approved").length;
    const rejected = data.filter((r) => r.result === "Rejected").length;
    const missingWir = data.filter((r) => !String(r.wir || "").trim()).length;
    const rate = total ? Math.round((approved / total) * 100) : 0;

    $("kpiTotal").textContent = total;
    $("kpiApproved").textContent = approved;
    $("kpiRate").textContent = `${rate}%`;
    $("kpiRejected").textContent = rejected;
    $("kpiMissingWir").textContent = missingWir;
    $("approvalBarPct").textContent = `${rate}%`;
    $("approvalBarFill").style.width = `${rate}%`;

    // Area Stacked Bar Chart
    const areaStats = new Map();
    config.areas.forEach((a) => areaStats.set(a, { app: 0, pen: 0, rej: 0, total: 0 }));
    data.forEach((r) => {
      const s = areaStats.get(r.area) || { app: 0, pen: 0, rej: 0, total: 0 };
      s.total++;
      if (r.result === "Approved") s.app++;
      else if (r.result === "Rejected") s.rej++;
      else s.pen++;
      areaStats.set(r.area, s);
    });
    const maxArea = Math.max(1, ...[...areaStats.values()].map((s) => s.total));
    $("areaChart").innerHTML = [...areaStats.entries()].map(([name, s]) => {
      const wApp = (s.app / maxArea) * 100;
      const wPen = (s.pen / maxArea) * 100;
      const wRej = (s.rej / maxArea) * 100;
      return `
        <div class="bar-row">
          <div class="bar-row-head">
            <span>${escapeHTML(name)}</span>
            <span class="muted">${s.total} (✓${s.app} / ✕${s.rej})</span>
          </div>
          <div class="bar-track">
            <div class="bar-seg-app" style="width:${wApp}%"></div>
            <div class="bar-seg-pen" style="width:${wPen}%"></div>
            <div class="bar-seg-rej" style="width:${wRej}%"></div>
          </div>
        </div>
      `;
    }).join("") || '<p class="muted">لا توجد بيانات.</p>';

    // Work Type Chart
    const workStats = new Map();
    data.forEach((r) => {
      workStats.set(r.work, (workStats.get(r.work) || 0) + 1);
    });
    const workEntries = [...workStats.entries()].sort((a, b) => b[1] - a[1]);
    const maxWork = Math.max(1, ...workEntries.map((x) => x[1]));
    $("workChart").innerHTML = workEntries.length
      ? workEntries.map(([name, count]) => `
          <div class="bar-row">
            <div class="bar-row-head">
              <span>${escapeHTML(name)}</span>
              <span class="muted">${count} (${Math.round((count / Math.max(1, total)) * 100)}%)</span>
            </div>
            <div class="bar-track">
              <div class="bar-seg-work" style="width:${(count / maxWork) * 100}%"></div>
            </div>
          </div>
        `).join("")
      : '<p class="muted">لا توجد بيانات بعد.</p>';

    // Contractor Table
    const contractors = new Map();
    data.forEach((r) => {
      const c = r.contractor || "غير محدد";
      const cur = contractors.get(c) || { total: 0, app: 0, rej: 0, noWir: 0 };
      cur.total++;
      if (r.result === "Approved") cur.app++;
      if (r.result === "Rejected") cur.rej++;
      if (!String(r.wir || "").trim()) cur.noWir++;
      contractors.set(c, cur);
    });
    const cRows = [...contractors.entries()].sort((a, b) => b[1].total - a[1].total);
    $("contractorTableWrap").innerHTML = cRows.length
      ? `<table class="data-table">
          <thead>
            <tr>
              <th>المقاول</th>
              <th>الإجمالي</th>
              <th>Approved</th>
              <th>Rejected</th>
              <th>نسبة الاعتماد</th>
              <th>بدون WIR</th>
            </tr>
          </thead>
          <tbody>
            ${cRows.map(([name, s]) => `
              <tr>
                <td><strong>${escapeHTML(name)}</strong></td>
                <td>${s.total}</td>
                <td style="color:var(--green);font-weight:700">${s.app}</td>
                <td style="color:var(--red);font-weight:700">${s.rej}</td>
                <td>${Math.round((s.app / s.total) * 100)}%</td>
                <td>${s.noWir}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>`
      : '<p class="muted">لا توجد بيانات مقاولين مطابقة.</p>';

    // Entered-by Table
    const enteredByStats = new Map();
    data.forEach((r) => {
      const name = String(r.enteredBy || "").trim() || "بدون اسم (سجلات قديمة)";
      const cur = enteredByStats.get(name) || { total: 0, app: 0, rej: 0 };
      cur.total++;
      if (r.result === "Approved") cur.app++;
      if (r.result === "Rejected") cur.rej++;
      enteredByStats.set(name, cur);
    });
    const eRows = [...enteredByStats.entries()].sort((a, b) => b[1].total - a[1].total);
    const enteredByWrap = $("enteredByTableWrap");
    if (enteredByWrap) {
      enteredByWrap.innerHTML = eRows.length
        ? `<table class="data-table">
            <thead>
              <tr>
                <th>المُدخل</th>
                <th>الإدخالات</th>
                <th>Approved</th>
                <th>Rejected</th>
              </tr>
            </thead>
            <tbody>
              ${eRows.map(([name, s]) => `
                <tr>
                  <td><strong>${escapeHTML(name)}</strong></td>
                  <td>${s.total}</td>
                  <td style="color:var(--green);font-weight:700">${s.app}</td>
                  <td style="color:var(--red);font-weight:700">${s.rej}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>`
        : '<p class="muted">لا توجد إدخالات بعد.</p>';
    }
  }

  function renderAll() {
    renderLog();
    renderAnalytics();
  }

  // Navigation
  function navigateTo(pageId) {
    document.querySelectorAll(".page").forEach((p) => {
      p.classList.toggle("active", p.id === `page-${pageId}`);
    });
    document.querySelectorAll(".nav-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.page === pageId);
    });
    renderAll();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => navigateTo(btn.dataset.page));
  });

  // Cloud write helper with offline queue fallback
  async function syncRecordChange(action, payload) {
    if (!isCloudReady()) return;
    if (!navigator.onLine) {
      enqueueSync(action, payload);
      return;
    }
    const res = await apiPost(action, payload);
    if (res && res.ok) {
      if (action === "upsert" && res.version) {
        const rec = records.find((r) => String(r.id) === String(payload.id));
        if (rec) {
          rec.version = res.version;
          saveAll();
          renderAll();
        }
      }
    } else if (!res) {
      // Network error -> queue for retry
      enqueueSync(action, payload);
    } else if (res && !res.ok) {
      showToast("تم الحفظ محلياً، تعارض/رفض في الشيت: " + (res.error || ""), true);
    }
  }

  // Form Submit
  $("inspectionForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const statusEl = $("saveStatus");
    const enteredByName = requireEnteredBy();
    if (!enteredByName) {
      statusEl.classList.add("err");
      statusEl.textContent = "اكتب اسم المُدخل أولاً في تبويب المزامنة.";
      return;
    }

    if (!selectedWork || !selectedResult) {
      statusEl.classList.add("err");
      statusEl.textContent = "اختر نوع الشغل ونتيجة الاستلام أولاً.";
      return;
    }

    const old = editingId ? records.find((r) => String(r.id) === String(editingId)) : null;
    const reason = selectedResult === "Approved" ? "" : $("issueReason").value.trim();

    if (selectedResult !== "Approved" && !reason) {
      statusEl.classList.add("err");
      statusEl.textContent = "السبب الفني إجباري عند عدم الاعتماد.";
      return;
    }

    const areaVal = $("area").value;
    const itemVal = $("item").value.trim();
    const contractorVal = $("contractor").value.trim();
    const dtVal = $("dt").value;

    if (!dtVal || !areaVal || !itemVal || !contractorVal) {
      statusEl.classList.add("err");
      statusEl.textContent = "أكمل الحقول الإجبارية (التاريخ، المنطقة، البند، المقاول).";
      return;
    }

    const ts = new Date().toISOString();
    const seqVal = $("seqInput").value.trim() || old?.seq || nextSeqPreview();
    const siteCommentVal = selectedResult === "Approved" ? "" : $("siteComment").value.trim();

    const rec = {
      id: old?.id || uid(),
      seq: seqVal,
      dt: dtVal,
      area: areaVal,
      work: selectedWork,
      item: itemVal,
      result: selectedResult,
      issueReason: reason,
      siteComment: siteCommentVal,
      contractor: contractorVal,
      wir: $("wir").value.trim(),
      notes: $("notes").value.trim(),
      enteredBy: old?.enteredBy || enteredByName,
      lastEditedBy: enteredByName,
      updatedAt: ts,
      version: Number(old?.version || 0),
      history: [
        ...(old?.history || []),
        {
          at: ts,
          by: enteredByName,
          action: old ? "edit" : "create",
          result: selectedResult,
          wir: $("wir").value.trim(),
          reason,
          comment: siteCommentVal
        }
      ]
    };

    const previous = records;
    records = old
      ? records.map((r) => (String(r.id) === String(old.id) ? rec : r))
      : [...records, rec];

    prefs = { ...prefs, area: rec.area, work: rec.work, contractor: rec.contractor };

    if (!saveAll()) {
      records = previous;
      return;
    }

    resetForm();
    updateDataLists();
    renderAll();

    statusEl.classList.remove("err");
    statusEl.textContent = navigator.onLine && isCloudReady()
      ? `تم حفظ ${rec.seq} وجاري المزامنة ✓`
      : `تم حفظ ${rec.seq} محلياً ✓`;
    showToast(`تم حفظ ${rec.seq}`);

    await syncRecordChange("upsert", rec);
  });

  $("cancelEdit").addEventListener("click", () => {
    resetForm();
    $("saveStatus").textContent = "";
  });

  $("duplicateLastBtn").addEventListener("click", () => {
    if (!records.length) {
      showToast("لا يوجد استلام سابق للنسخ منه.");
      return;
    }
    const last = [...records].sort((a, b) => String(b.dt || "").localeCompare(String(a.dt || "")))[0];
    $("area").value = config.areas.includes(last.area) ? last.area : "";
    $("contractor").value = last.contractor || "";
    if (config.works.includes(last.work)) {
      selectedWork = last.work;
      selectChip("workChips", selectedWork);
    }
    showToast("تم نسخ المنطقة والتخصص والمقاول.");
  });

  // Card Actions
  $("cards").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;

    const r = records.find((x) => String(x.id) === btn.dataset.id);
    if (!r) return;

    const action = btn.dataset.action;

    if (action === "edit") {
      editingId = r.id;
      $("formTitle").textContent = "تعديل استلام";
      $("formSeqBadge").textContent = r.seq || "تعديل";
      $("submitBtn").textContent = "حفظ التعديلات ✓";
      $("cancelEdit").hidden = false;

      $("dt").value = r.dt || nowLocalInput();
      $("area").value = r.area || "";
      $("item").value = r.item || "";
      $("contractor").value = r.contractor || "";
      $("wir").value = r.wir || "";
      $("seqInput").value = r.seq || "";
      $("notes").value = r.notes || "";

      selectedWork = r.work || "";
      selectedResult = r.result || "";
      selectChip("workChips", selectedWork);
      selectChip("resultChips", selectedResult);
      updateIssueFields();

      $("issueReason").value = r.issueReason || "";
      $("siteComment").value = r.siteComment || "";
      $("saveStatus").textContent = "";
      navigateTo("add");
    }

    if (action === "duplicate") {
      resetForm();
      $("area").value = config.areas.includes(r.area) ? r.area : "";
      $("item").value = r.item || "";
      $("contractor").value = r.contractor || "";
      $("notes").value = r.notes || "";
      if (config.works.includes(r.work)) {
        selectedWork = r.work;
        selectChip("workChips", selectedWork);
      }
      navigateTo("add");
      showToast("تم نسخ بيانات البند كاستلام جديد.");
    }

    if (action === "quickwir") {
      quickWirId = r.id;
      $("wirModalItem").textContent = `${r.seq || ""} • ${r.item}`;
      $("quickWirInput").value = r.wir || "";
      $("wirModal").hidden = false;
      setTimeout(() => $("quickWirInput").focus(), 60);
    }

    if (action === "approve") {
      const enteredByName = requireEnteredBy();
      if (!enteredByName) return;
      if (!confirm(`تحويل (${r.seq || r.item}) إلى Approved؟`)) return;
      const ts = new Date().toISOString();
      const updated = {
        ...r,
        result: "Approved",
        issueReason: "",
        siteComment: "",
        lastEditedBy: enteredByName,
        updatedAt: ts,
        history: [
          ...(r.history || []),
          {
            at: ts,
            by: enteredByName,
            action: "approve",
            result: "Approved",
            previousResult: r.result,
            previousReason: r.issueReason,
            previousComment: r.siteComment
          }
        ]
      };
      records = records.map((x) => (x.id === r.id ? updated : x));
      saveAll();
      renderAll();
      showToast("تم الاعتماد Approved ✓");
      await syncRecordChange("upsert", updated);
    }

    if (action === "history") {
      const history = r.history || [];
      $("historyModalTitle").textContent = `سجل التعديلات — ${r.seq || r.item}`;
      $("historyModalBody").innerHTML = history.length
        ? `<div class="timeline">${history.slice().reverse().map((h) => {
            const label =
              h.action === "create" ? "إنشاء الاستلام" :
              h.action === "approve" ? "تحويل إلى Approved" :
              h.action === "wir" ? "تحديث رقم WIR" : "تعديل البيانات";
            return `
              <div class="timeline-item">
                <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:4px">
                  <strong>${escapeHTML(label)}</strong>
                  <span class="muted">${escapeHTML(formatDisplayDate(h.at))}</span>
                </div>
                ${h.by ? `<span class="badge">بواسطة: ${escapeHTML(h.by)}</span>` : ""}
                ${h.result ? `<span class="badge ${resultBadgeClass(h.result)}">${escapeHTML(h.result)}</span>` : ""}
                ${h.wir ? `<span class="badge">WIR: ${escapeHTML(h.wir)}</span>` : ""}
                ${h.reason ? `<p style="margin:6px 0 0;font-size:13px"><strong>السبب:</strong> ${escapeHTML(h.reason)}</p>` : ""}
                ${h.comment ? `<p style="margin:4px 0 0;font-size:13px"><strong>التعليق:</strong> ${escapeHTML(h.comment)}</p>` : ""}
              </div>
            `;
          }).join("")}</div>`
        : '<p class="muted">لا يوجد سجل تغييرات سابق لهذا الاستلام.</p>';
      $("historyModal").hidden = false;
    }

    if (action === "delete") {
      if (!requireEnteredBy()) return;
      if (!confirm(`هل تريد حذف (${r.seq || r.item}) نهائياً؟`)) return;
      const ts = new Date().toISOString();
      records = records.filter((x) => x.id !== r.id);
      saveAll();
      updateDataLists();
      renderAll();
      showToast("تم حذف الاستلام.");
      await syncRecordChange("delete", { id: r.id, item: r.item, updatedAt: ts });
    }
  });

  // Quick WIR Save
  $("saveQuickWirBtn").addEventListener("click", async () => {
    const r = records.find((x) => String(x.id) === String(quickWirId));
    if (!r) return;
    const enteredByName = requireEnteredBy();
    if (!enteredByName) return;
    const newWir = $("quickWirInput").value.trim();
    const ts = new Date().toISOString();
    const updated = {
      ...r,
      wir: newWir,
      lastEditedBy: enteredByName,
      updatedAt: ts,
      history: [
        ...(r.history || []),
        { at: ts, by: enteredByName, action: "wir", result: r.result, wir: newWir }
      ]
    };
    records = records.map((x) => (x.id === r.id ? updated : x));
    saveAll();
    renderAll();
    $("wirModal").hidden = true;
    showToast("تم تحديث رقم WIR ✓");
    await syncRecordChange("upsert", updated);
  });

  // Modals close handlers
  document.querySelectorAll(".close-modal").forEach((b) => {
    b.addEventListener("click", () => {
      $(b.dataset.close).hidden = true;
    });
  });
  document.querySelectorAll(".modal-backdrop").forEach((bg) => {
    bg.addEventListener("click", (e) => {
      if (e.target === bg) bg.hidden = true;
    });
  });

  // Filter events
  document.querySelectorAll(".date-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      dateRange = pill.dataset.range;
      document.querySelectorAll(".date-pill").forEach((p) => p.classList.toggle("active", p === pill));
      $("customDateRow").hidden = dateRange !== "custom";
      renderAll();
    });
  });

  ["farea", "fwork", "fresult", "fwir", "fdateFrom", "fdateTo", "search"].forEach((id) => {
    $(id).addEventListener("input", renderAll);
  });

  $("clearFilters").addEventListener("click", () => {
    ["farea", "fwork", "fresult", "fdateFrom", "fdateTo", "search"].forEach((id) => { $(id).value = ""; });
    $("fwir").value = "all";
    dateRange = "all";
    document.querySelectorAll(".date-pill").forEach((p) => p.classList.toggle("active", p.dataset.range === "all"));
    $("customDateRow").hidden = true;
    renderAll();
  });

  // Analytics Scope Toggle
  document.querySelectorAll(".seg-btn[data-scope]").forEach((btn) => {
    btn.addEventListener("click", () => {
      analyticsScope = btn.dataset.scope;
      document.querySelectorAll(".seg-btn[data-scope]").forEach((b) => b.classList.toggle("active", b === btn));
      renderAnalytics();
    });
  });

  // WhatsApp Daily Report Builder
  function buildWhatsAppReport() {
    const today = todayYMD();
    const list = reportMode === "today"
      ? records.filter((r) => String(r.dt || "").startsWith(today))
      : filteredRecords();

    const app = list.filter((r) => r.result === "Approved");
    const rej = list.filter((r) => r.result === "Rejected");
    const pen = list.filter((r) => r.result === "Pending" || r.result === "Comments");
    const noWir = list.filter((r) => !String(r.wir || "").trim());

    const title = reportMode === "today"
      ? `📋 *تقرير استلامات الموقع اليومي* (${today})`
      : `📋 *ملخص استلامات الموقع* (${list.length} بند)`;

    const lines = [
      title,
      `━━━━━━━━━━━━━━━━━━`,
      `• الإجمالي: *${list.length}*`,
      `• ✅ معتمد (Approved): *${app.length}*`,
      `• ❌ مرفوض (Rejected): *${rej.length}*`,
      `• ⏳ معلق/ملاحظات: *${pen.length}*`,
      `• 📄 بدون رقم WIR:\u200F *${noWir.length}*`
    ];

    if (app.length) {
      lines.push("", "✅ *البنود المعتمدة:*");
      app.forEach((r) => {
        lines.push(`- [${r.seq || "-"}] ${r.area} | ${r.item} (${r.contractor})${r.wir ? ` • WIR: ${r.wir}` : ""}`);
      });
    }
    if (rej.length) {
      lines.push("", "❌ *البنود المرفوضة:*");
      rej.forEach((r) => {
        lines.push(`- [${r.seq || "-"}] ${r.area} | ${r.item} — *السبب:* ${r.issueReason || "-"}`);
      });
    }
    if (pen.length) {
      lines.push("", "⏳ *بنود معلقة / بملاحظات:*");
      pen.forEach((r) => {
        lines.push(`- [${r.seq || "-"}] ${r.area} | ${r.item} (${r.result}) — ${r.issueReason || "-"}`);
      });
    }
    if (!list.length) {
      lines.push("", "لا توجد استلامات مسجلة في هذا النطاق.");
    }

    const txt = lines.join("\n");
    $("reportText").value = txt;
    $("whatsappShareLink").href = `https://wa.me/?text=${encodeURIComponent(txt)}`;
  }

  function openReportModal(mode = "today") {
    reportMode = mode;
    document.querySelectorAll(".seg-btn[data-report-mode]").forEach((b) =>
      b.classList.toggle("active", b.dataset.reportMode === reportMode)
    );
    buildWhatsAppReport();
    $("reportModal").hidden = false;
  }

  document.querySelectorAll(".seg-btn[data-report-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      reportMode = btn.dataset.reportMode;
      document.querySelectorAll(".seg-btn[data-report-mode]").forEach((b) => b.classList.toggle("active", b === btn));
      buildWhatsAppReport();
    });
  });

  $("reportText").addEventListener("input", () => {
    $("whatsappShareLink").href = `https://wa.me/?text=${encodeURIComponent($("reportText").value)}`;
  });

  $("copyReportBtn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("reportText").value);
      showToast("تم نسخ التقرير ✓");
    } catch {
      $("reportText").select();
      document.execCommand("copy");
      showToast("تم نسخ التقرير ✓");
    }
  });

  $("openReportModalBtn").addEventListener("click", () => openReportModal("filtered"));
  $("quickWhatsAppBtn").addEventListener("click", () => openReportModal("today"));

  // Print / PDF Report
  function printSiteReport() {
    const data = filteredRecords();
    const app = data.filter((r) => r.result === "Approved").length;
    const rej = data.filter((r) => r.result === "Rejected").length;
    const noWir = data.filter((r) => !String(r.wir || "").trim()).length;

    $("printReport").innerHTML = `
      <div class="print-header">
        <div>
          <h1 style="margin:0;font-size:20px;color:#0f2942">تقرير استلامات الموقع | Site Inspection Report</h1>
          <p style="margin:4px 0 0;color:#475569;font-size:12px">تاريخ الطباعة: ${escapeHTML(formatDisplayDate(new Date().toISOString()))}</p>
        </div>
        <div style="font-size:12px;font-weight:700">عدد البنود: ${data.length}</div>
      </div>
      <div class="print-kpis">
        <div class="print-kpi"><strong>${data.length}</strong><br><small>الإجمالي</small></div>
        <div class="print-kpi"><strong>${app}</strong><br><small>Approved</small></div>
        <div class="print-kpi"><strong>${rej}</strong><br><small>Rejected</small></div>
        <div class="print-kpi"><strong>${noWir}</strong><br><small>بدون WIR</small></div>
      </div>
      <table class="print-table">
        <thead>
          <tr>
            <th>المرجع</th><th>التاريخ</th><th>المنطقة</th><th>التخصص</th>
            <th>البند</th><th>النتيجة</th><th>المقاول</th><th>WIR</th><th>السبب الفني / الملاحظات</th>
          </tr>
        </thead>
        <tbody>
          ${data.map((r) => `
            <tr>
              <td>${escapeHTML(r.seq || "-")}</td>
              <td>${escapeHTML((r.dt || "").replace("T", " "))}</td>
              <td>${escapeHTML(r.area)}</td>
              <td>${escapeHTML(r.work)}</td>
              <td>${escapeHTML(r.item)}</td>
              <td><strong>${escapeHTML(r.result)}</strong></td>
              <td>${escapeHTML(r.contractor)}</td>
              <td>${escapeHTML(r.wir || "—")}</td>
              <td>${escapeHTML([r.issueReason, r.siteComment, r.notes].filter(Boolean).join(" | ") || "—")}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;
    window.print();
  }

  $("printPdfBtn").addEventListener("click", printSiteReport);
  $("quickPrintBtn").addEventListener("click", printSiteReport);

  // Exports (Formatted Excel .xls, CSV, JSON)
  function downloadFile(name, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  }

  function csvCell(value) {
    let s = String(value ?? "");
    if (/^\s*[=+\-@]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function getExportScope() {
    return analyticsScope === "all" ? records : filteredRecords();
  }

  $("exportCsvBtn").addEventListener("click", () => {
    const headers = [
      "الرقم المرجعي", "التاريخ", "المنطقة", "نوع الشغل", "البند",
      "النتيجة", "المقاول", "رقم WIR", "حالة WIR",
      "السبب الفني", "تعليق الموقع", "الملاحظات", "النسخة"
    ];
    const rows = getExportScope().map((r) => [
      r.seq || "", r.dt, r.area, r.work, r.item, r.result, r.contractor,
      r.wir, r.wir ? "بـ WIR" : "بدون WIR",
      r.issueReason, r.siteComment, r.notes, r.version || 1
    ]);
    const content = "\ufeff" + [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    downloadFile(`inspection_tracker_${todayYMD()}.csv`, content, "text/csv;charset=utf-8");
    showToast("تم تنزيل ملف CSV ✓");
  });

  $("exportExcelBtn").addEventListener("click", () => {
    const data = getExportScope();
    const bgMap = {
      Approved: "#dff5e8",
      Rejected: "#ffe0e0",
      Pending: "#fff0c7",
      Comments: "#e2f1ff"
    };
    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" dir="rtl">
      <head><meta charset="UTF-8"></head>
      <body>
        <table border="1" style="border-collapse:collapse;font-family:Tahoma,Arial;font-size:12px">
          <thead>
            <tr style="background:#0f2942;color:#ffffff;font-weight:bold">
              <th>المرجع</th><th>التاريخ</th><th>المنطقة</th><th>التخصص</th>
              <th>البند</th><th>النتيجة</th><th>المقاول</th><th>رقم WIR</th>
              <th>حالة WIR</th><th>السبب الفني</th><th>تعليق الموقع</th><th>الملاحظات</th>
            </tr>
          </thead>
          <tbody>
            ${data.map((r) => `
              <tr>
                <td>${escapeHTML(r.seq || "")}</td>
                <td>${escapeHTML((r.dt || "").replace("T", " "))}</td>
                <td>${escapeHTML(r.area)}</td>
                <td>${escapeHTML(r.work)}</td>
                <td>${escapeHTML(r.item)}</td>
                <td style="background:${bgMap[r.result] || "#ffffff"};font-weight:bold">${escapeHTML(r.result)}</td>
                <td>${escapeHTML(r.contractor)}</td>
                <td>${escapeHTML(r.wir || "")}</td>
                <td>${r.wir ? "بـ WIR" : "بدون WIR"}</td>
                <td>${escapeHTML(r.issueReason || "")}</td>
                <td>${escapeHTML(r.siteComment || "")}</td>
                <td>${escapeHTML(r.notes || "")}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </body>
      </html>
    `;
    downloadFile(`inspection_tracker_${todayYMD()}.xls`, "\ufeff" + html, "application/vnd.ms-excel;charset=utf-8");
    showToast("تم تنزيل ملف Excel المنسق ✓");
  });

  $("backupBtn").addEventListener("click", () => {
    downloadFile(
      `inspection_tracker_backup_${todayYMD()}.json`,
      JSON.stringify({ version: 4, config, records }, null, 2),
      "application/json"
    );
    showToast("تم تنزيل النسخة الاحتياطية JSON ✓");
  });

  $("restoreBtn").addEventListener("click", () => $("restoreFile").click());
  $("restoreFile").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const incoming = Array.isArray(parsed) ? parsed : parsed?.records;
      if (!Array.isArray(incoming) || !incoming.every((r) => r && r.id && r.item && r.result)) {
        throw new Error("ملف غير صالح");
      }
      if (!confirm(`دمج ${incoming.length} سجل مع السجلات الحالية؟`)) return;

      const map = new Map(records.map((r) => [String(r.id), r]));
      incoming.forEach((r) => {
        const existing = map.get(String(r.id));
        if (!existing || String(r.updatedAt || "") > String(existing.updatedAt || "")) {
          map.set(String(r.id), r);
        }
      });
      records = [...map.values()];
      ensureSequenceNumbers();
      if (parsed?.config?.areas?.length) {
        config = { ...config, ...parsed.config };
      }
      saveAll();
      rebuildDynamicControls();
      renderAll();
      $("restoreStatus").classList.remove("err");
      $("restoreStatus").textContent = `تم دمج السجلات بنجاح (الإجمالي: ${records.length}).`;
    } catch {
      $("restoreStatus").classList.add("err");
      $("restoreStatus").textContent = "تعذر استيراد الملف — تأكد أنه ملف JSON صحيح.";
    } finally {
      e.target.value = "";
    }
  });

  // Settings: Sync & Lists
  $("toggleTokenBtn").addEventListener("click", () => {
    const inp = $("trackerToken");
    const isPwd = inp.type === "password";
    inp.type = isPwd ? "text" : "password";
    $("toggleTokenBtn").textContent = isPwd ? "إخفاء" : "إظهار";
  });

  $("saveSyncBtn").addEventListener("click", async () => {
    const enteredByName = $("enteredByName").value.trim();
    if (!enteredByName) {
      setSyncMsg("اكتب اسم المُدخل أولاً — إلزامي قبل الحفظ والمزامنة.", true);
      $("enteredByName").focus();
      return;
    }
    prefs.enteredBy = enteredByName;
    const url = $("sheetUrl").value.trim();
    const token = $("trackerToken").value.trim();
    if (!url.startsWith("https://script.google.com/")) {
      setSyncMsg("رابط Web App URL يجب أن يبدأ بـ https://script.google.com/", true);
      return;
    }
    if (token.length < 24) {
      setSyncMsg("مفتاح TRACKER_TOKEN يجب أن يكون 24 حرفاً على الأقل.", true);
      return;
    }
    prefs.sheetUrl = url;
    prefs.token = token;
    saveAll();
    updateNetworkAndSyncUI();
    await syncPull();
  });

  $("syncNowBtn").addEventListener("click", syncPull);
  $("syncPill").addEventListener("click", () => {
    if (isCloudReady()) syncPull();
    else navigateTo("settings");
  });

  $("pushAllBtn").addEventListener("click", async () => {
    if (!requireEnteredBy()) return;
    if (!isCloudReady()) {
      setSyncMsg("احفظ رابط Web App URL ومفتاح TRACKER_TOKEN أولاً.", true);
      return;
    }
    if (!confirm(`رفع ${records.length} سجل محلي إلى Google Sheets؟`)) return;
    let okCount = 0;
    let failCount = 0;
    for (const r of records) {
      const res = await apiPost("upsert", r);
      if (res?.ok) {
        if (res.version) r.version = res.version;
        okCount++;
      } else {
        failCount++;
      }
    }
    await apiPost("save_config", config);
    saveAll();
    renderAll();
    setSyncMsg(`اكتمل الرفع: نجح ${okCount}، تعارض/فشل ${failCount}.`, failCount > 0);
  });

  $("disconnectBtn").addEventListener("click", () => {
    if (!confirm("فصل الربط مع Google Sheets؟ ستبقى السجلات المحلية محفوظة.")) return;
    prefs.sheetUrl = "";
    prefs.token = "";
    syncQueue = [];
    $("sheetUrl").value = "";
    $("trackerToken").value = "";
    saveAll();
    updateNetworkAndSyncUI();
    setSyncMsg("تم فصل الربط.");
  });

  function setupAddTag(btnId, inputId, listKey) {
    const add = () => {
      const val = $(inputId).value.trim();
      if (!val) return;
      if (config[listKey].includes(val)) {
        showToast("العنصر موجود بالفعل.");
        return;
      }
      config[listKey].push(val);
      $(inputId).value = "";
      persistConfigAndSync();
    };
    $(btnId).addEventListener("click", add);
    $(inputId).addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); add(); }
    });
  }

  setupAddTag("addAreaBtn", "newAreaInput", "areas");
  setupAddTag("addWorkBtn", "newWorkInput", "works");
  setupAddTag("addReasonBtn", "newReasonInput", "reasons");

  $("savePrefixBtn").addEventListener("click", () => {
    const p = $("seqPrefixInput").value.trim() || "INS-";
    config.seqPrefix = p;
    persistConfigAndSync();
  });

  $("resetListsBtn").addEventListener("click", () => {
    if (!confirm("استعادة المناطق والتخصصات وأسباب الرفض الافتراضية؟")) return;
    config = {
      areas: [...DEFAULT_CONFIG.areas],
      works: [...DEFAULT_CONFIG.works],
      reasons: [...DEFAULT_CONFIG.reasons],
      seqPrefix: DEFAULT_CONFIG.seqPrefix,
      updatedAt: new Date().toISOString()
    };
    persistConfigAndSync();
  });

  // iOS Safari Install Prompt Detection
  function checkIosInstallBanner() {
    const ua = navigator.userAgent || "";
    const isIos = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isStandalone = window.navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches;
    if (isIos && !isStandalone && !prefs.dismissedIosPrompt) {
      $("iosInstallBanner").hidden = false;
    }
  }

  $("dismissInstallBanner").addEventListener("click", () => {
    prefs.dismissedIosPrompt = true;
    saveAll();
    $("iosInstallBanner").hidden = true;
  });

  // Online / Offline & Visibility Listeners
  window.addEventListener("online", () => {
    updateNetworkAndSyncUI();
    flushQueue();
  });
  window.addEventListener("offline", () => updateNetworkAndSyncUI());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && navigator.onLine && syncQueue.length > 0) {
      flushQueue();
    }
  });

  // Register Service Worker
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }

  // Boot
  if (ensureSequenceNumbers()) saveAll();
  $("sheetUrl").value = prefs.sheetUrl || "";
  $("trackerToken").value = prefs.token || "";
  $("enteredByName").value = prefs.enteredBy || "";
  $("enteredByName").addEventListener("change", () => {
    prefs.enteredBy = $("enteredByName").value.trim();
    saveAll();
    if (prefs.enteredBy) showToast(`اسم المُدخل: ${prefs.enteredBy}`);
  });
  rebuildDynamicControls();
  resetForm();
  updateNetworkAndSyncUI();
  checkIosInstallBanner();
  renderAll();

  if (isCloudReady() && navigator.onLine) {
    syncPull();
  }
})();
