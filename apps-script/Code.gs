/**
 * Inspection Tracker V4 (Compatible with V3) — Google Apps Script Backend
 * Sheet tabs required: Inspections, Tombstones, Config
 * Security: Set Script Property "TRACKER_TOKEN" (>= 24 characters)
 */

const SHEET_INSPECTIONS = "Inspections";
const SHEET_TOMBSTONES = "Tombstones";
const SHEET_CONFIG = "Config";

const COLUMNS = [
  "id", "seq", "dt", "area", "work", "item", "result",
  "contractor", "wir", "wirStatus", "issueReason",
  "siteComment", "notes", "updatedAt", "version", "history"
];

function doGet() {
  return jsonResponse({
    ok: true,
    service: "Inspection Tracker Backend V4",
    message: "Use POST with valid TRACKER_TOKEN."
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);

    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const expectedToken = PropertiesService.getScriptProperties().getProperty("TRACKER_TOKEN") || "";

    if (!expectedToken || expectedToken.length < 24) {
      return jsonResponse({ ok: false, error: "Server TRACKER_TOKEN is not configured (>= 24 chars)." });
    }
    if (!body.token || !constantTimeEquals_(String(body.token), expectedToken)) {
      return jsonResponse({ ok: false, error: "Unauthorized: Invalid TRACKER_TOKEN." });
    }

    const action = String(body.action || "");
    const data = body.data || {};
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === "list") return handleList_(ss);
    if (action === "upsert") return handleUpsert_(ss, data);
    if (action === "delete") return handleDelete_(ss, data);
    if (action === "get_config") return jsonResponse({ ok: true, config: readConfig_(ss) });
    if (action === "save_config") return handleSaveConfig_(ss, data);

    return jsonResponse({ ok: false, error: "Unknown action: " + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err && err.message ? err.message : String(err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function handleList_(ss) {
  const sheet = getOrCreateSheet_(ss, SHEET_INSPECTIONS, COLUMNS);
  const rows = sheet.getDataRange().getValues();
  const data = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row[0]) continue;
    let history = [];
    try {
      history = row[15] ? JSON.parse(String(row[15])) : [];
    } catch (_) {
      history = [];
    }
    data.push({
      id: String(row[0]),
      seq: String(row[1] || ""),
      dt: formatCellDate_(row[2]),
      area: String(row[3] || ""),
      work: String(row[4] || ""),
      item: String(row[5] || ""),
      result: String(row[6] || ""),
      contractor: String(row[7] || ""),
      wir: String(row[8] || ""),
      issueReason: String(row[10] || ""),
      siteComment: String(row[11] || ""),
      notes: String(row[12] || ""),
      updatedAt: String(row[13] || ""),
      version: Number(row[14] || 1),
      history: Array.isArray(history) ? history : []
    });
  }

  const tombSheet = getOrCreateSheet_(ss, SHEET_TOMBSTONES, ["id", "deletedAt", "item"]);
  const tombRows = tombSheet.getDataRange().getValues();
  const tombstones = [];
  for (let j = 1; j < tombRows.length; j++) {
    if (tombRows[j][0]) {
      tombstones.push({
        id: String(tombRows[j][0]),
        deletedAt: String(tombRows[j][1] || "")
      });
    }
  }

  return jsonResponse({
    ok: true,
    data: data,
    tombstones: tombstones,
    config: readConfig_(ss)
  });
}

function handleUpsert_(ss, rec) {
  if (!rec || !rec.id) {
    return jsonResponse({ ok: false, error: "Missing record id." });
  }

  const sheet = getOrCreateSheet_(ss, SHEET_INSPECTIONS, COLUMNS);
  const rows = sheet.getDataRange().getValues();
  const targetId = String(rec.id);

  let rowIndex = -1;
  let existingVersion = 0;
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === targetId) {
      rowIndex = i + 1;
      existingVersion = Number(rows[i][14] || 1);
      break;
    }
  }

  const incomingVersion = Number(rec.version || 0);
  if (rowIndex !== -1 && incomingVersion > 0 && incomingVersion < existingVersion) {
    return jsonResponse({
      ok: false,
      error: "Version conflict: server has v" + existingVersion + ", client sent v" + incomingVersion
    });
  }

  const newVersion = rowIndex === -1 ? 1 : existingVersion + 1;
  const wirStr = String(rec.wir || "").trim();
  const rowValues = [
    targetId,
    safeCell_(rec.seq || ""),
    String(rec.dt || ""),
    safeCell_(rec.area || ""),
    safeCell_(rec.work || ""),
    safeCell_(rec.item || ""),
    safeCell_(rec.result || ""),
    safeCell_(rec.contractor || ""),
    safeCell_(wirStr),
    wirStr ? "بـ WIR" : "بدون WIR",
    safeCell_(rec.issueReason || ""),
    safeCell_(rec.siteComment || ""),
    safeCell_(rec.notes || ""),
    String(rec.updatedAt || new Date().toISOString()),
    newVersion,
    JSON.stringify(Array.isArray(rec.history) ? rec.history : [])
  ];

  if (rowIndex === -1) {
    sheet.appendRow(rowValues);
  } else {
    sheet.getRange(rowIndex, 1, 1, COLUMNS.length).setValues([rowValues]);
  }

  // Remove from Tombstones if re-upserted
  removeTombstone_(ss, targetId);

  return jsonResponse({ ok: true, id: targetId, version: newVersion });
}

function handleDelete_(ss, data) {
  const targetId = String((data && data.id) || "");
  if (!targetId) return jsonResponse({ ok: false, error: "Missing id for delete." });

  const sheet = getOrCreateSheet_(ss, SHEET_INSPECTIONS, COLUMNS);
  const rows = sheet.getDataRange().getValues();
  let deletedItem = String((data && data.item) || "");

  for (let i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][0]) === targetId) {
      if (!deletedItem) deletedItem = String(rows[i][5] || "");
      sheet.deleteRow(i + 1);
    }
  }

  const tombSheet = getOrCreateSheet_(ss, SHEET_TOMBSTONES, ["id", "deletedAt", "item"]);
  const tombRows = tombSheet.getDataRange().getValues();
  let exists = false;
  for (let j = 1; j < tombRows.length; j++) {
    if (String(tombRows[j][0]) === targetId) {
      exists = true;
      break;
    }
  }
  if (!exists) {
    tombSheet.appendRow([targetId, String((data && data.updatedAt) || new Date().toISOString()), safeCell_(deletedItem)]);
  }

  return jsonResponse({ ok: true, id: targetId });
}

function readConfig_(ss) {
  const sheet = getOrCreateSheet_(ss, SHEET_CONFIG, ["key", "valuesJson", "updatedAt"]);
  const rows = sheet.getDataRange().getValues();
  const cfg = {};
  let latestUpdated = "";

  for (let i = 1; i < rows.length; i++) {
    const key = String(rows[i][0] || "").trim();
    if (!key) continue;
    try {
      cfg[key] = JSON.parse(String(rows[i][1]));
    } catch (_) {
      cfg[key] = String(rows[i][1] || "");
    }
    const u = String(rows[i][2] || "");
    if (u > latestUpdated) latestUpdated = u;
  }
  if (latestUpdated) cfg.updatedAt = latestUpdated;
  return cfg;
}

function handleSaveConfig_(ss, cfg) {
  const sheet = getOrCreateSheet_(ss, SHEET_CONFIG, ["key", "valuesJson", "updatedAt"]);
  const ts = String((cfg && cfg.updatedAt) || new Date().toISOString());
  const keys = ["areas", "works", "reasons", "seqPrefix"];

  sheet.getRange(1, 1, 1, 3).setValues([["key", "valuesJson", "updatedAt"]]);
  const existing = sheet.getDataRange().getValues();
  const rowMap = {};
  for (let i = 1; i < existing.length; i++) {
    rowMap[String(existing[i][0])] = i + 1;
  }

  keys.forEach((k) => {
    if (cfg && cfg[k] !== undefined) {
      const vals = [k, JSON.stringify(cfg[k]), ts];
      if (rowMap[k]) {
        sheet.getRange(rowMap[k], 1, 1, 3).setValues([vals]);
      } else {
        sheet.appendRow(vals);
      }
    }
  });

  return jsonResponse({ ok: true, updatedAt: ts });
}

function removeTombstone_(ss, id) {
  const tombSheet = ss.getSheetByName(SHEET_TOMBSTONES);
  if (!tombSheet) return;
  const rows = tombSheet.getDataRange().getValues();
  for (let i = rows.length - 1; i >= 1; i--) {
    if (String(rows[i][0]) === id) tombSheet.deleteRow(i + 1);
  }
}

function getOrCreateSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
  }
  return sheet;
}

function safeCell_(val) {
  const s = String(val ?? "");
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function formatCellDate_(v) {
  if (v instanceof Date) {
    return Utilities.formatDate(v, Session.getScriptTimeZone() || "Asia/Riyadh", "yyyy-MM-dd'T'HH:mm");
  }
  return String(v || "");
}

function constantTimeEquals_(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
