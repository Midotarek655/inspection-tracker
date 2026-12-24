(() => {
  "use strict";

  const KEY = "inspection-tracker-v1";
  const PREF_KEY = "inspection-tracker-prefs";
  const CONFIG_KEY = "inspection-tracker-config-v4";
  const QUEUE_KEY = "inspection-tracker-queue-v4";

  const DEFAULT_CONFIG = {
    areas: ["IC-01", "IC-02", "IC-03", "Link-01", "Link-02", "Link-03", "Link-04"],
    works: ["Civil", "Structural", "Mechanical", "Electrical", "Roads", "Bridge", "Diversion", "Other"],
    reasons: [
      "Level discrepancy",
      "Re-compaction and retest",
      "Not matching approved drawings",
      "Awaiting lab report",
      "Site not ready"
    ],
    seqPrefix: "INS-",
    updatedAt: ""
  };

  const RESULTS = ["Approved", "Rejected", "Pending", "Comments"];

  // ---------------------------------------------------------------------------
  // Bilingual UI (Arabic / English)
  // - Default language: Arabic (owner's language) when no saved choice exists.
  // - The choice is saved in localStorage under LANG_KEY and restored on open.
  // - Classified values are stored canonically in English (work / result /
  //   WIR status / photo status); display is translated via the maps below,
  //   and legacy Arabic values coming from the sheet/local cache are mapped
  //   back to the canonical English value (reverse maps) before filtering.
  // ---------------------------------------------------------------------------
  const LANG_KEY = "inspection-tracker-lang";
  let lang = "ar";
  try {
    const savedLang = localStorage.getItem(LANG_KEY);
    if (savedLang === "ar" || savedLang === "en") lang = savedLang;
  } catch { /* storage unavailable: keep Arabic default */ }

  const I18N = {
    ar: {
      docTitle: "تراكر استلامات الموقع V5",
      metaDescription: "تطبيق ميداني لتسجيل ومتابعة استلامات الموقع وأرقام WIR، يعمل بدون إنترنت ويزامن مع Google Sheets",
      appTitle: "تراكر استلامات الموقع",
      subtitle: "الإصدار الميداني V5 • PWA",
      brandAlt: "أيقونة التطبيق",
      syncPillTitle: "حالة المزامنة — اضغط للمزامنة",
      langToggleAria: "تبديل اللغة",
      localMode: "وضع محلي",
      iosTitle: "ثبّت التطبيق على شاشة الآيفون",
      iosBody: "اضغط على زر المشاركة <strong>(↑)</strong> أسفل Safari ثم اختر <strong>«إضافة إلى الصفحة الرئيسية»</strong> ليفتح كتطبيق مستقل ويعمل بدون إنترنت.",
      close: "إغلاق",
      offlineText: "أنت تعمل حاليًا بدون إنترنت — يتم حفظ التغييرات محليًا وستتم مزامنتها تلقائيًا عند عودة الشبكة.",
      newInspection: "استلام جديد",
      editInspection: "تعديل استلام",
      editWord: "تعديل",
      copyLast: "نسخ آخر استلام",
      copyLastTitle: "نسخ المنطقة ونوع الشغل والمقاول من آخر استلام",
      cancelEdit: "إلغاء التعديل",
      dateTime: "التاريخ والوقت *",
      area: "المنطقة",
      areaReq: "المنطقة *",
      selectArea: "اختر المنطقة",
      workType: "نوع الشغل",
      workTypeReq: "نوع الشغل *",
      item: "بند الاستلام",
      itemReq: "بند الاستلام *",
      itemPlaceholder: "مثال: استلام نجارة وحدادة القواعد",
      result: "النتيجة",
      resultReq: "نتيجة الاستلام *",
      technicalReason: "السبب الفني",
      reasonPlaceholder: "اكتب السبب الفني أو اختر من الاختصارات أعلاه...",
      siteComment: "تعليقك على الموقع",
      siteCommentShort: "تعليق الموقع",
      siteCommentPlaceholder: "التوجيه أو الإجراء التصحيحي المطلوب في الموقع...",
      contractor: "المقاول",
      contractorReq: "المقاول *",
      contractorPlaceholder: "اسم المقاول",
      wirNumber: "رقم WIR",
      optional: "(اختياري)",
      refNo: "الرقم المرجعي",
      ref: "المرجع",
      detailsNotes: "التفاصيل والملاحظات",
      notes: "ملاحظات",
      notesPlaceholder: "ملاحظات إضافية، محطة، منسوب...",
      saveInspection: "حفظ الاستلام ✓",
      saveChanges: "حفظ التعديلات ✓",
      logAria: "سجل الاستلامات",
      dateFilterAria: "تصفية حسب التاريخ",
      all: "الكل",
      today: "اليوم",
      last7: "آخر 7 أيام",
      thisMonth: "هذا الشهر",
      lastMonth: "آخر شهر",
      customRange: "نطاق مخصص",
      fromDate: "من تاريخ",
      toDate: "إلى تاريخ",
      wirStatus: "حالة WIR",
      withWir: "بـ WIR",
      withoutWir: "بدون WIR",
      searchPlaceholder: "ابحث بالرقم المرجعي، البند، المقاول، WIR أو الملاحظات...",
      clear: "مسح",
      logTitle: "سجل الاستلامات",
      whatsappReport: "تقرير واتساب",
      printPdf: "طباعة PDF",
      analyticsAria: "التحليلات والتقارير",
      analyticsTitle: "ملخص الأداء والتحليلات",
      analyticsScopeAria: "نطاق التحليلات",
      filteredResults: "نتائج الفلتر",
      allRecords: "كل السجلات",
      analyticsDateAria: "النطاق التاريخي للتحليلات",
      total: "الإجمالي",
      approved: "معتمد",
      rejected: "مرفوض",
      pendingComments: "معلق/ملاحظات",
      overallRate: "معدل الاعتماد الكلي",
      byArea: "التوزيع حسب المنطقة",
      byWork: "التوزيع حسب نوع الشغل",
      contractorSummary: "ملخص أداء المقاولين",
      enteredByTitle: "إدخالات كل مُدخل",
      shareExportTitle: "مشاركة التقرير اليومي والتصدير",
      shareExportNote: "يتم إنشاء التقارير والتصدير بناءً على نطاق التحليلات والنطاق التاريخي المختارين أعلاه، وتشمل صور الاستلام مضمنة في PDF وExcel، ومعرفات ملفاتها في CSV، وبلغة الواجهة الحالية.",
      whatsappReady: "تقرير واتساب جاهز للمشاركة",
      printSavePdf: "طباعة / حفظ تقرير PDF",
      downloadExcel: "تنزيل Excel منسق (.xls)",
      downloadCsv: "تنزيل CSV",
      settingsAria: "المزامنة والإعدادات",
      syncTitle: "مزامنة Google Sheets V3/V4",
      waitingSync: "بانتظار المزامنة: {n}",
      syncIntro: "اربط التطبيق بشيت <strong>Inspection tracker</strong> عبر رابط Web App من Apps Script ومفتاح الحماية <code>TRACKER_TOKEN</code>. عند انقطاع الشبكة في الموقع تُحفظ التغييرات في طابور انتظار وتُرفع تلقائيًا فور عودة الاتصال.",
      enteredByLabel: "اسم المُدخل (إلزامي)",
      enteredByPlaceholder: "اكتب اسمك مرة واحدة — يُحفظ على هذا الجهاز",
      enteredByNote: "كل سجل تدخله أو تعدّله يتسجل باسمك في الشيت وسجل التعديلات، عشان كل واحد يعرف هو دخل إيه.",
      webAppUrl: "رابط Web App URL",
      tokenLabel: "مفتاح الحماية (TRACKER_TOKEN)",
      tokenPlaceholder: "24 حرفًا على الأقل",
      show: "إظهار",
      hide: "إخفاء",
      saveSyncNow: "حفظ ومزامنة الآن",
      fetchRefresh: "↻ جلب وتحديث السجلات",
      uploadAll: "⬆ رفع كل السجلات للشيت",
      disconnect: "فصل الربط",
      customizeTitle: "تخصيص القوائم والترقيم",
      restoreDefaults: "استعادة الافتراضي",
      customizeNote: "أضف أو احذف المناطق وأنواع الشغل وأسباب الرفض حسب مشروعك؛ وتتم مزامنتها مع تبويب <code>Config</code> في الشيت.",
      seqPrefix: "بادئة الترقيم التلقائي",
      savePrefix: "حفظ البادئة",
      areas: "المناطق",
      newAreaPlaceholder: "أضف منطقة جديدة (مثال: Zone-A)",
      add: "إضافة",
      workTypes: "أنواع الشغل",
      newWorkPlaceholder: "أضف نوع شغل (مثال: تشطيبات)",
      presetReasons: "الأسباب الفنية الجاهزة",
      newReasonPlaceholder: "أضف سببًا سريعًا جديدًا",
      localBackup: "النسخ الاحتياطي المحلي",
      downloadJson: "تنزيل نسخة احتياطية JSON",
      importBackup: "استيراد نسخة احتياطية",
      navAria: "التنقل الرئيسي",
      navEntry: "إدخال",
      navLog: "السجل",
      navAnalytics: "التحليلات",
      navSync: "المزامنة",
      wirModalTitle: "إضافة / تحديث رقم WIR",
      wirPlaceholder: "مثال: WIR-CV-104",
      saveWir: "حفظ WIR",
      reportModalTitle: "تقرير استلامات الموقع (واتساب)",
      todayReport: "تقرير اليوم",
      currentFilter: "حسب الفلتر الحالي",
      copyText: "نسخ النص",
      sendWhatsapp: "إرسال عبر واتساب ↗",
      // dynamic messages
      localSaveFailed: "فشل الحفظ المحلي — تحقق من مساحة المتصفح.",
      enterNameFirst: "اكتب اسم المُدخل أولًا في تبويب المزامنة.",
      syncing: "جاري المزامنة...",
      offlineN: "بدون إنترنت ({n})",
      waitingUploadN: "بانتظار الرفع ({n})",
      connectionFailed: "تعذر الاتصال",
      connectedSynced: "متصل • متزامن",
      serverRejected: "رفض السيرفر",
      serverRejectedMsg: "رفض السيرفر الطلب: {error}",
      unknownError: "خطأ غير معروف",
      connectionLost: "انقطع الاتصال",
      connectFailed: "تعذر الاتصال بالسيرفر: {error}",
      uploadingN: "رفع {n} عملية...",
      versionConflict: "تعارض نسخة في سجل: اسحب للتحديث",
      enterUrlToken: "أدخل رابط Web App URL ومفتاح TRACKER_TOKEN (24 حرفًا على الأقل) أولًا.",
      noInternet: "لا يوجد اتصال بالإنترنت حاليًا. ستتم المزامنة تلقائيًا عند عودة الشبكة.",
      fetching: "جاري جلب السجلات والإعدادات من Google Sheets...",
      syncedOk: "تمت المزامنة بنجاح ({n} سجل).",
      rejectionReason: "سبب الرفض *",
      deferralReason: "سبب التأجيل *",
      technicalComment: "الملاحظة الفنية *",
      deleteAria: "حذف {value}",
      keepOneItem: "يجب أن يبقى عنصر واحد على الأقل.",
      listUpdated: "تم تحديث القائمة.",
      noMatch: "لا توجد استلامات مطابقة للفلاتر الحالية.",
      enteredBy: "أدخله",
      lastEditedBy: "آخر تعديل",
      sitePhotos: "صور الموقع",
      photos: "الصور",
      historyEvents: "السجل: {n} حدث",
      editWir: "تعديل WIR",
      addWir: "＋ إضافة WIR",
      approvedBtn: "✓ اعتماد",
      duplicate: "تكرار",
      history: "السجل",
      delete: "حذف",
      noData: "لا توجد بيانات.",
      noDataYet: "لا توجد بيانات بعد.",
      unspecified: "غير محدد",
      approvalRate: "نسبة الاعتماد",
      noContractorData: "لا توجد بيانات مقاولين مطابقة.",
      noNameLegacy: "بدون اسم (سجلات قديمة)",
      entries: "الإدخالات",
      noEntriesYet: "لا توجد إدخالات بعد.",
      savedLocalConflict: "تم الحفظ محليًا، تعارض/رفض في الشيت: {error}",
      selectWorkResult: "اختر نوع الشغل ونتيجة الاستلام أولًا.",
      reasonRequired: "السبب الفني إجباري عند عدم الاعتماد.",
      completeRequired: "أكمل الحقول الإجبارية (التاريخ، المنطقة، البند، المقاول).",
      savedSyncing: "تم حفظ {seq}، جاري المزامنة ✓",
      savedLocally: "تم حفظ {seq} محليًا ✓",
      saved: "تم حفظ {seq}",
      noPrevious: "لا يوجد استلام سابق للنسخ منه.",
      copiedLast: "تم نسخ المنطقة ونوع الشغل والمقاول.",
      copiedNew: "تم نسخ بيانات البند كاستلام جديد.",
      confirmApprove: "تحويل ({name}) إلى معتمد؟",
      approvedToast: "تم الاعتماد ✓",
      historyTitleSeq: "سجل التعديلات — {name}",
      histCreate: "إنشاء الاستلام",
      histApprove: "تحويل إلى معتمد",
      histWir: "تحديث رقم WIR",
      histEdit: "تعديل البيانات",
      by: "بواسطة",
      reason: "السبب",
      comment: "التعليق",
      noHistory: "لا يوجد سجل تغييرات سابق لهذا الاستلام.",
      confirmDelete: "حذف ({name}) نهائيًا؟",
      deleted: "تم حذف الاستلام.",
      wirUpdated: "تم تحديث رقم WIR ✓",
      waDailyTitle: "📋 *تقرير استلامات الموقع اليومي* ({date})",
      waSummaryTitle: "📋 *ملخص استلامات الموقع* ({n} بند)",
      waTotal: "• الإجمالي: *{n}*",
      waApproved: "• ✅ معتمد: *{n}*",
      waRejected: "• ❌ مرفوض: *{n}*",
      waPending: "• ⏳ معلق/ملاحظات: *{n}*",
      waNoWir: "• 📄 بدون رقم WIR: *{n}*",
      waApprovedItems: "✅ *البنود المعتمدة:*",
      waRejectedItems: "❌ *البنود المرفوضة:*",
      waPendingItems: "⏳ *بنود معلقة / بملاحظات:*",
      waReason: "*السبب:*",
      waPhotos: "صور: {n}",
      noInspectionsRange: "لا توجد استلامات مسجلة في هذا النطاق.",
      reportCopied: "تم نسخ التقرير ✓",
      noRecordsRange: "لا توجد سجلات في النطاق التاريخي المختار.",
      printTitle: "تقرير استلامات الموقع",
      printed: "تاريخ الطباعة",
      range: "النطاق",
      items: "عدد البنود",
      date: "التاريخ",
      reasonNotes: "السبب الفني / الملاحظات",
      noPhotos: "بدون صور",
      version: "النسخة",
      photoCount: "عدد الصور",
      photoStatus: "حالة الصور",
      photoLinks: "معرفات ملفات الصور",
      emailDate: "تاريخ إيميل المقاول",
      dateSource: "مصدر التاريخ",
      csvDownloaded: "تم تنزيل ملف CSV ✓",
      excelDownloaded: "تم تنزيل ملف Excel المنسق ✓",
      photoN: "صورة {n}",
      photoAlt: "صورة الاستلام {n}",
      photoLoading: "جارٍ تحميل الصور…",
      photoUnavailable: "الصور غير متاحة حاليًا",
      preparingPhotos: "جارٍ تجهيز الصور {done}/{total}…",
      jsonDownloaded: "تم تنزيل النسخة الاحتياطية JSON ✓",
      invalidFile: "ملف غير صالح",
      confirmMerge: "دمج {n} سجل مع السجلات الحالية؟",
      mergedOk: "تم دمج السجلات بنجاح (الإجمالي: {n}).",
      importFailed: "تعذر استيراد الملف — تأكد أنه ملف JSON صحيح.",
      enterNameBeforeSave: "اكتب اسم المُدخل أولًا — إلزامي قبل الحفظ والمزامنة.",
      urlMustStart: "رابط Web App URL يجب أن يبدأ بـ https://script.google.com/",
      tokenMin: "مفتاح TRACKER_TOKEN يجب أن يكون 24 حرفًا على الأقل.",
      saveUrlTokenFirst: "احفظ رابط Web App URL ومفتاح TRACKER_TOKEN أولًا.",
      confirmUploadAll: "رفع {n} سجل محلي إلى Google Sheets؟",
      uploadComplete: "اكتمل الرفع: {ok} نجح، {fail} تعارض/فشل.",
      confirmDisconnect: "فصل الربط مع Google Sheets؟ ستبقى السجلات المحلية محفوظة.",
      disconnected: "تم فصل الربط.",
      itemExists: "العنصر موجود بالفعل.",
      confirmRestore: "استعادة المناطق وأنواع الشغل وأسباب الرفض الافتراضية؟",
      enteredByNameToast: "اسم المُدخل: {name}",
      rangeWarning: "تنبيه: تاريخ البداية بعد تاريخ النهاية",
      allDates: "كل التواريخ",
      fromTo: "من {from} إلى {to}",
      startWord: "البداية",
      todayWord: "اليوم",
      recordsWord: "{n} سجل"
    },
    en: {
      docTitle: "Site Inspection Tracker V5",
      metaDescription: "Field app to record and track site inspections and WIR numbers, works offline and syncs with Google Sheets",
      appTitle: "Site Inspection Tracker",
      subtitle: "Field edition V5 • PWA",
      brandAlt: "App icon",
      syncPillTitle: "Sync status — tap to sync",
      langToggleAria: "Switch language",
      localMode: "Local mode",
      iosTitle: "Install the app on your iPhone home screen",
      iosBody: "Tap the Share button <strong>(↑)</strong> at the bottom of Safari, then choose <strong>\"Add to Home Screen\"</strong> so it opens as a standalone app and works offline.",
      close: "Close",
      offlineText: "You are currently offline — changes are saved locally and will sync automatically when the network returns.",
      newInspection: "New Inspection",
      editInspection: "Edit Inspection",
      editWord: "Edit",
      copyLast: "Copy last entry",
      copyLastTitle: "Copy area, work type and contractor from the last inspection",
      cancelEdit: "Cancel edit",
      dateTime: "Date & time *",
      area: "Area",
      areaReq: "Area *",
      selectArea: "Select area",
      workType: "Work type",
      workTypeReq: "Work type *",
      item: "Inspection item",
      itemReq: "Inspection item *",
      itemPlaceholder: "e.g. Formwork and rebar inspection for footings",
      result: "Result",
      resultReq: "Inspection result *",
      technicalReason: "Technical reason",
      reasonPlaceholder: "Type the technical reason or pick a shortcut above...",
      siteComment: "Your site comment",
      siteCommentShort: "Site comment",
      siteCommentPlaceholder: "Direction or corrective action required on site...",
      contractor: "Contractor",
      contractorReq: "Contractor *",
      contractorPlaceholder: "Contractor name",
      wirNumber: "WIR number",
      optional: "(optional)",
      refNo: "Reference no.",
      ref: "Ref",
      detailsNotes: "Details & notes",
      notes: "Notes",
      notesPlaceholder: "Additional notes, chainage, level...",
      saveInspection: "Save inspection ✓",
      saveChanges: "Save changes ✓",
      logAria: "Inspection log",
      dateFilterAria: "Filter by date",
      all: "All",
      today: "Today",
      last7: "Last 7 days",
      thisMonth: "This month",
      lastMonth: "Last month",
      customRange: "Custom range",
      fromDate: "From date",
      toDate: "To date",
      wirStatus: "WIR status",
      withWir: "With WIR",
      withoutWir: "Without WIR",
      searchPlaceholder: "Search by reference, item, contractor, WIR or notes...",
      clear: "Clear",
      logTitle: "Inspection Log",
      whatsappReport: "WhatsApp report",
      printPdf: "Print PDF",
      analyticsAria: "Analytics and reports",
      analyticsTitle: "Performance summary & analytics",
      analyticsScopeAria: "Analytics scope",
      filteredResults: "Filtered results",
      allRecords: "All records",
      analyticsDateAria: "Analytics date range",
      total: "Total",
      approved: "Approved",
      rejected: "Rejected",
      pendingComments: "Pending/Comments",
      overallRate: "Overall approval rate",
      byArea: "Breakdown by area",
      byWork: "Breakdown by work type",
      contractorSummary: "Contractor performance summary",
      enteredByTitle: "Entries by entered-by",
      shareExportTitle: "Share daily report & export",
      shareExportNote: "Reports and exports are generated from the analytics scope and date range selected above, embed the inspection photos themselves in the PDF and Excel, with photo file IDs in CSV, and use the current interface language.",
      whatsappReady: "WhatsApp report ready to share",
      printSavePdf: "Print / save PDF report",
      downloadExcel: "Download formatted Excel (.xls)",
      downloadCsv: "Download CSV",
      settingsAria: "Sync and settings",
      syncTitle: "Google Sheets sync V3/V4",
      waitingSync: "Waiting to sync: {n}",
      syncIntro: "Link the app to the <strong>Inspection tracker</strong> sheet via the Apps Script Web App URL and the <code>TRACKER_TOKEN</code> security key. When the network drops on site, changes are kept in a waiting queue and uploaded automatically as soon as the connection returns.",
      enteredByLabel: "Entered-by name (required)",
      enteredByPlaceholder: "Type your name once — saved on this device",
      enteredByNote: "Every record you enter or edit is logged under your name in the sheet and the edit history, so everyone knows who entered what.",
      webAppUrl: "Web App URL",
      tokenLabel: "Security key (TRACKER_TOKEN)",
      tokenPlaceholder: "At least 24 characters",
      show: "Show",
      hide: "Hide",
      saveSyncNow: "Save & sync now",
      fetchRefresh: "↻ Fetch & refresh records",
      uploadAll: "⬆ Upload all records to the sheet",
      disconnect: "Disconnect",
      customizeTitle: "Customize lists & numbering",
      restoreDefaults: "Restore defaults",
      customizeNote: "Add or remove areas, work types and rejection reasons for your project; they sync with the <code>Config</code> tab in the sheet.",
      seqPrefix: "Auto-numbering prefix",
      savePrefix: "Save prefix",
      areas: "Areas",
      newAreaPlaceholder: "Add a new area (e.g. Zone-A)",
      add: "Add",
      workTypes: "Work Types",
      newWorkPlaceholder: "Add a work type (e.g. Finishes)",
      presetReasons: "Preset technical reasons",
      newReasonPlaceholder: "Add a new quick reason",
      localBackup: "Local backup",
      downloadJson: "Download JSON backup",
      importBackup: "Import backup",
      navAria: "Main navigation",
      navEntry: "Entry",
      navLog: "Log",
      navAnalytics: "Analytics",
      navSync: "Sync",
      wirModalTitle: "Add / update WIR number",
      wirPlaceholder: "e.g. WIR-CV-104",
      saveWir: "Save WIR",
      reportModalTitle: "Site inspection report (WhatsApp)",
      todayReport: "Today's report",
      currentFilter: "Current filter",
      copyText: "Copy text",
      sendWhatsapp: "Send via WhatsApp ↗",
      localSaveFailed: "Local save failed — check browser storage.",
      enterNameFirst: "Enter your entered-by name first in the Sync tab.",
      syncing: "Syncing...",
      offlineN: "Offline ({n})",
      waitingUploadN: "Waiting to upload ({n})",
      connectionFailed: "Connection failed",
      connectedSynced: "Connected • Synced",
      serverRejected: "Server rejected",
      serverRejectedMsg: "The server rejected the request: {error}",
      unknownError: "Unknown error",
      connectionLost: "Connection lost",
      connectFailed: "Could not connect to the server: {error}",
      uploadingN: "Uploading {n} operation(s)...",
      versionConflict: "Version conflict on a record: pull to refresh",
      enterUrlToken: "Enter the Web App URL and TRACKER_TOKEN (at least 24 characters) first.",
      noInternet: "No internet connection right now. Sync will run automatically when the network returns.",
      fetching: "Fetching records and settings from Google Sheets...",
      syncedOk: "Synced successfully ({n} records).",
      rejectionReason: "Rejection reason *",
      deferralReason: "Reason for deferral *",
      technicalComment: "Technical comment *",
      deleteAria: "Delete {value}",
      keepOneItem: "At least one item must remain.",
      listUpdated: "List updated.",
      noMatch: "No inspections match the current filters.",
      enteredBy: "Entered by",
      lastEditedBy: "Last edited by",
      sitePhotos: "Site photos",
      photos: "Photos",
      historyEvents: "History: {n} events",
      editWir: "Edit WIR",
      addWir: "＋ Add WIR",
      approvedBtn: "✓ Approved",
      duplicate: "Duplicate",
      history: "History",
      delete: "Delete",
      noData: "No data.",
      noDataYet: "No data yet.",
      unspecified: "Unspecified",
      approvalRate: "Approval rate",
      noContractorData: "No matching contractor data.",
      noNameLegacy: "No name (legacy records)",
      entries: "Entries",
      noEntriesYet: "No entries yet.",
      savedLocalConflict: "Saved locally; conflict/rejection in the sheet: {error}",
      selectWorkResult: "Select the work type and inspection result first.",
      reasonRequired: "A technical reason is required when not approved.",
      completeRequired: "Complete the required fields (date, area, item, contractor).",
      savedSyncing: "Saved {seq}, syncing ✓",
      savedLocally: "Saved {seq} locally ✓",
      saved: "Saved {seq}",
      noPrevious: "No previous inspection to copy from.",
      copiedLast: "Copied area, work type and contractor.",
      copiedNew: "Item details copied as a new inspection.",
      confirmApprove: "Convert ({name}) to Approved?",
      approvedToast: "Approved ✓",
      historyTitleSeq: "Edit history — {name}",
      histCreate: "Inspection created",
      histApprove: "Converted to Approved",
      histWir: "WIR number updated",
      histEdit: "Details edited",
      by: "By",
      reason: "Reason",
      comment: "Comment",
      noHistory: "No previous change history for this inspection.",
      confirmDelete: "Permanently delete ({name})?",
      deleted: "Inspection deleted.",
      wirUpdated: "WIR number updated ✓",
      waDailyTitle: "📋 *Daily Site Inspection Report* ({date})",
      waSummaryTitle: "📋 *Site Inspection Summary* ({n} items)",
      waTotal: "• Total: *{n}*",
      waApproved: "• ✅ Approved: *{n}*",
      waRejected: "• ❌ Rejected: *{n}*",
      waPending: "• ⏳ Pending/Comments: *{n}*",
      waNoWir: "• 📄 Without WIR number: *{n}*",
      waApprovedItems: "✅ *Approved items:*",
      waRejectedItems: "❌ *Rejected items:*",
      waPendingItems: "⏳ *Pending / comments items:*",
      waReason: "*Reason:*",
      waPhotos: "Photos: {n}",
      noInspectionsRange: "No inspections recorded in this range.",
      reportCopied: "Report copied ✓",
      noRecordsRange: "No records in the selected date range.",
      printTitle: "Site Inspection Report",
      printed: "Printed",
      range: "Range",
      items: "Items",
      date: "Date",
      reasonNotes: "Technical reason / notes",
      noPhotos: "No photos",
      version: "Version",
      photoCount: "Photo count",
      photoStatus: "Photo status",
      photoLinks: "Photo file IDs",
      emailDate: "Contractor email date",
      dateSource: "Date source",
      csvDownloaded: "CSV file downloaded ✓",
      excelDownloaded: "Formatted Excel file downloaded ✓",
      photoN: "Photo {n}",
      photoAlt: "Inspection photo {n}",
      photoLoading: "Loading photos…",
      photoUnavailable: "Photos unavailable right now",
      preparingPhotos: "Preparing photos {done}/{total}…",
      jsonDownloaded: "JSON backup downloaded ✓",
      invalidFile: "Invalid file",
      confirmMerge: "Merge {n} records with the current records?",
      mergedOk: "Records merged successfully (total: {n}).",
      importFailed: "Could not import the file — make sure it is a valid JSON file.",
      enterNameBeforeSave: "Enter your entered-by name first — required before saving and syncing.",
      urlMustStart: "The Web App URL must start with https://script.google.com/",
      tokenMin: "The TRACKER_TOKEN key must be at least 24 characters.",
      saveUrlTokenFirst: "Save the Web App URL and TRACKER_TOKEN first.",
      confirmUploadAll: "Upload {n} local records to Google Sheets?",
      uploadComplete: "Upload complete: {ok} succeeded, {fail} conflict/failed.",
      confirmDisconnect: "Disconnect from Google Sheets? Local records will be kept.",
      disconnected: "Disconnected.",
      itemExists: "Item already exists.",
      confirmRestore: "Restore the default areas, work types and rejection reasons?",
      enteredByNameToast: "Entered-by name: {name}",
      rangeWarning: "Warning: start date is after end date",
      allDates: "All dates",
      fromTo: "From {from} to {to}",
      startWord: "start",
      todayWord: "today",
      recordsWord: "{n} records"
    }
  };

  function t(key, vars) {
    let s = (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key;
    if (vars) {
      Object.keys(vars).forEach((k) => { s = s.split(`{${k}}`).join(String(vars[k])); });
    }
    return s;
  }

  // Canonical (English, stored) -> Arabic display, per classified field.
  const VALUE_AR = {
    work: {
      Civil: "سيفيل", Structural: "إنشائي", Mechanical: "ميكانيكا",
      Electrical: "كهرباء", Roads: "طرق", Bridge: "كوبري",
      Diversion: "تحويلة", Other: "أخرى"
    },
    result: {
      Approved: "معتمد", Pending: "معلق", Rejected: "مرفوض", Comments: "ملاحظات"
    },
    wirStatus: { "With WIR": "بـ WIR", "Without WIR": "بدون WIR" },
    photoStatus: {
      "With photos": "بصور", "Photos attached": "صور مرفقة", "No photos": "بدون صور"
    },
    reason: {
      "Level discrepancy": "فرق في المناسيب",
      "Re-compaction and retest": "إعادة دك واختبار",
      "Not matching approved drawings": "عدم مطابقة اللوحات المعتمدة",
      "Awaiting lab report": "بانتظار تقرير المختبر",
      "Site not ready": "عدم جاهزية الموقع"
    },
    dateSource: {
      "Email date": "تاريخ الإيميل",
      "Contractor email date": "تاريخ إيميل المقاول",
      "Inspection report date": "تاريخ تقرير الاستلام",
      "Report date": "تاريخ التقرير",
      "WIR report date": "تاريخ تقرير WIR"
    }
  };
  // Extra legacy Arabic variants -> canonical English (reverse recognition).
  const VALUE_LEGACY_EXTRA = {
    work: { "مدني": "Civil", "انشائي": "Structural", "ميكانيكي": "Mechanical", "كهربائي": "Electrical", "كباري": "Bridge", "تحويلات": "Diversion", "اخرى": "Other" },
    result: { "مقبول": "Approved", "اعتماد": "Approved", "رفض": "Rejected", "قيد الانتظار": "Pending", "قيد المراجعة": "Pending", "تعليقات": "Comments", "بملاحظات": "Comments" },
    wirStatus: { "مع WIR": "With WIR", "يوجد WIR": "With WIR", "لا يوجد WIR": "Without WIR" },
    photoStatus: { "يوجد صور": "With photos", "لا توجد صور": "No photos" },
    reason: {},
    dateSource: { "تاريخ الايميل": "Email date" }
  };
  // English spelling variants -> one canonical stored value.
  const VALUE_ALIAS = {
    photoStatus: { "Has photos": "With photos", "Without photos": "No photos", "No photo": "No photos" }
  };
  const VALUE_REVERSE = {};
  Object.keys(VALUE_AR).forEach((kind) => {
    VALUE_REVERSE[kind] = {};
    Object.entries(VALUE_AR[kind]).forEach(([en, ar]) => { VALUE_REVERSE[kind][ar] = en; });
    Object.assign(VALUE_REVERSE[kind], VALUE_LEGACY_EXTRA[kind] || {});
  });

  // Any stored value (English canonical or legacy Arabic) -> canonical English.
  function canonValue(kind, value) {
    const v = String(value ?? "").trim();
    if (!v) return v;
    if (VALUE_ALIAS[kind] && VALUE_ALIAS[kind][v]) return VALUE_ALIAS[kind][v];
    if (VALUE_AR[kind] && Object.prototype.hasOwnProperty.call(VALUE_AR[kind], v)) return v;
    if (VALUE_REVERSE[kind] && VALUE_REVERSE[kind][v]) return VALUE_REVERSE[kind][v];
    return v; // custom / free value: keep as stored
  }
  // Stored value -> display text in the current language.
  function displayValue(kind, value) {
    const canon = canonValue(kind, value);
    if (lang === "ar" && VALUE_AR[kind] && VALUE_AR[kind][canon]) return VALUE_AR[kind][canon];
    return canon;
  }
  const displayWork = (v) => displayValue("work", v);
  const displayResult = (v) => displayValue("result", v);

  // Normalize classified fields of one record to canonical English storage.
  function normalizeRecord(r) {
    if (!r || typeof r !== "object") return r;
    r.work = canonValue("work", r.work);
    r.result = canonValue("result", r.result);
    if (r.wirStatus) r.wirStatus = canonValue("wirStatus", r.wirStatus);
    else r.wirStatus = String(r.wir || "").trim() ? "With WIR" : "Without WIR";
    if (r.photoStatus) r.photoStatus = canonValue("photoStatus", r.photoStatus);
    if (r.dateSource) r.dateSource = canonValue("dateSource", r.dateSource);
    if (Array.isArray(r.history)) {
      r.history.forEach((h) => { if (h && h.result) h.result = canonValue("result", h.result); });
    }
    return r;
  }
  function normalizeRecords(list) {
    (list || []).forEach(normalizeRecord);
    return list;
  }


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
  // Legacy Arabic classified values cached in local config (work types /
  // preset reasons) are mapped to the canonical English stored values.
  config.works = [...new Set(config.works.map((v) => canonValue("work", v)))];
  config.reasons = [...new Set(config.reasons.map((v) => canonValue("reason", v)))];
  // Same for locally cached records (work / result / WIR & photo status).
  normalizeRecords(records);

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
      showToast(t("localSaveFailed"), true);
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
      return d.toLocaleString(lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB", {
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
      showToast(t("enterNameFirst"), true);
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
      queueBadge.textContent = t("waitingSync", { n: syncQueue.length });
    } else {
      queueBadge.hidden = true;
    }

    if (!isCloudReady()) {
      textEl.textContent = t("localMode");
      return;
    }

    if (state === "syncing") {
      pill.classList.add("syncing");
      textEl.textContent = customText || t("syncing");
    } else if (offline || syncQueue.length > 0) {
      pill.classList.add("queued");
      textEl.textContent = offline
        ? t("offlineN", { n: syncQueue.length })
        : t("waitingUploadN", { n: syncQueue.length });
    } else if (state === "error") {
      pill.classList.add("error");
      textEl.textContent = customText || t("connectionFailed");
    } else {
      pill.classList.add("connected");
      textEl.textContent = customText || t("connectedSynced");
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
        updateNetworkAndSyncUI("error", t("serverRejected"));
        setSyncMsg(t("serverRejectedMsg", { error: json.error || t("unknownError") }), true);
        return json;
      }
      updateNetworkAndSyncUI("connected");
      return json;
    } catch (err) {
      updateNetworkAndSyncUI("error", navigator.onLine ? t("connectionLost") : "");
      setSyncMsg(t("connectFailed", { error: err.message }), true);
      return null;
    }
  }

  async function flushQueue() {
    if (!isCloudReady() || !navigator.onLine || isFlushing || syncQueue.length === 0) {
      return;
    }
    isFlushing = true;
    updateNetworkAndSyncUI("syncing", t("uploadingN", { n: syncQueue.length }));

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
        showToast(t("versionConflict"), true);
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
      setSyncMsg(t("enterNameFirst"), true);
      return;
    }
    if (!isCloudReady()) {
      setSyncMsg(t("enterUrlToken"), true);
      return;
    }
    if (!navigator.onLine) {
      setSyncMsg(t("noInternet"), true);
      return;
    }

    // Push pending local changes first
    await flushQueue();

    setSyncMsg(t("fetching"));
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

    records = normalizeRecords([...map.values()]);
    ensureSequenceNumbers();

    // Sync Config if server returned one and is newer
    if (json.config && typeof json.config === "object") {
      const remoteCfg = json.config;
      if (!config.updatedAt || String(remoteCfg.updatedAt || "") > String(config.updatedAt || "")) {
        if (Array.isArray(remoteCfg.areas) && remoteCfg.areas.length) config.areas = remoteCfg.areas;
        if (Array.isArray(remoteCfg.works) && remoteCfg.works.length) config.works = [...new Set(remoteCfg.works.map((v) => canonValue("work", v)))];
        if (Array.isArray(remoteCfg.reasons)) config.reasons = [...new Set(remoteCfg.reasons.map((v) => canonValue("reason", v)))];
        if (remoteCfg.seqPrefix) config.seqPrefix = remoteCfg.seqPrefix;
        config.updatedAt = remoteCfg.updatedAt || new Date().toISOString();
      }
    }

    saveAll();
    rebuildDynamicControls();
    renderAll();
    setSyncMsg(t("syncedOk", { n: records.length }));
    updateNetworkAndSyncUI("connected");
  }

  // Dynamic UI Controls (built from customizable config)
  function fillSelect(id, values, placeholder, keepValue = true, labelFn = null) {
    const el = $(id);
    const prev = keepValue ? el.value : "";
    el.innerHTML = "";
    el.add(new Option(placeholder, ""));
    values.forEach((v) => el.add(new Option(labelFn ? labelFn(v) : v, v)));
    if (prev && values.includes(prev)) el.value = prev;
  }

  function selectChip(containerId, value) {
    [...$(containerId).children].forEach((b) => {
      const active = b.dataset.val === value;
      b.classList.toggle("selected", active);
      b.setAttribute("aria-pressed", String(active));
    });
  }

  function renderChips(containerId, values, currentVal, onSelect, labelFn = null) {
    const container = $(containerId);
    container.innerHTML = "";
    values.forEach((value) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.dataset.val = value;
      b.textContent = labelFn ? labelFn(value) : value;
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
      const label = displayValue("reason", reason);
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.addEventListener("click", () => {
        const old = $("issueReason").value.trim();
        $("issueReason").value = old ? `${old} - ${label}` : label;
      });
      wrap.appendChild(b);
    });
  }

  function updateIssueFields() {
    const required = !!selectedResult && selectedResult !== "Approved";
    $("issueFields").hidden = !required;
    $("issueReason").required = required;
    $("reasonLabel").textContent =
      selectedResult === "Rejected" ? t("rejectionReason") :
      selectedResult === "Pending" ? t("deferralReason") :
      selectedResult === "Comments" ? t("technicalComment") :
      t("technicalReason") + " *";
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
      const label = listKey === "works" ? displayWork(val)
        : listKey === "reasons" ? displayValue("reason", val) : val;
      const chip = document.createElement("span");
      chip.className = "tag-chip";
      chip.innerHTML = `<span>${escapeHTML(label)}</span><button type="button" aria-label="${escapeHTML(t("deleteAria", { value: label }))}" data-idx="${idx}">×</button>`;
      chip.querySelector("button").addEventListener("click", () => {
        if (listKey !== "reasons" && config[listKey].length <= 1) {
          showToast(t("keepOneItem"), true);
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
    showToast(t("listUpdated"));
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
    fillSelect("area", config.areas, t("selectArea"));
    fillSelect("farea", config.areas, t("all"));
    fillSelect("fwork", config.works, t("all"), true, displayWork);
    fillSelect("fresult", RESULTS, t("all"), true, displayResult);

    renderChips("workChips", config.works, selectedWork, (v) => { selectedWork = v; }, displayWork);
    renderChips("resultChips", RESULTS, selectedResult, (v) => {
      selectedResult = v;
      updateIssueFields();
    }, displayResult);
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
    selectedWork = config.works.includes(canonValue("work", prefs.work)) ? canonValue("work", prefs.work) : "";
    selectedResult = "";

    const next = nextSeqPreview();
    $("formTitle").textContent = t("newInspection");
    $("formSeqBadge").textContent = next;
    $("submitBtn").textContent = t("saveInspection");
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
      if (workVal && canonValue("work", r.work) !== workVal) return false;
      if (resVal && canonValue("result", r.result) !== resVal) return false;
      const hasWir = !!String(r.wir || "").trim();
      if (wirVal === "yes" && !hasWir) return false;
      if (wirVal === "no" && hasWir) return false;
      if (q) {
        const match = [
          r.seq, r.item, r.contractor, r.wir,
          r.notes, r.issueReason, r.siteComment, r.area, r.work, r.result,
          displayWork(r.work), displayResult(r.result),
          r.enteredBy, r.lastEditedBy
        ].some((v) => String(v || "").toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    }).sort((a, b) => String(b.dt || "").localeCompare(String(a.dt || "")));
  }

  function resultBadgeClass(res) {
    const canon = canonValue("result", res);
    if (canon === "Approved") return "approved";
    if (canon === "Rejected") return "rejected";
    if (canon === "Comments") return "comments";
    return "pending";
  }

  function photoLinks(r) {
    return String(r.photoLinks || "").split(/\s+/).filter((u) => /^https:\/\//.test(u));
  }
  // Photos live in a private Drive folder, so Drive thumbnail URLs render as
  // broken images. The backend serves the image bytes itself after token
  // verification; the app embeds them as data URLs. No Drive link is shown.
  function photoIds(r) {
    return photoLinks(r).map((u) => {
      const m = u.match(/\/d\/([\w-]+)/) || u.match(/[?&]id=([\w-]+)/);
      return m ? m[1] : "";
    }).filter(Boolean);
  }
  const photoThumbCache = new Map();
  const photoFullCache = new Map();
  let photoBackendUnavailable = false;
  async function fetchPhotoBatch(ids, full) {
    const cache = full ? photoFullCache : photoThumbCache;
    const missing = [...new Set(ids)].filter((id) => !cache.has(id));
    if (!missing.length || photoBackendUnavailable || !isCloudReady()) return;
    for (let i = 0; i < missing.length; i += 12) {
      const chunk = missing.slice(i, i + 12);
      try {
        const res = await fetch(prefs.sheetUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({ token: prefs.token, action: "photos", data: { ids: chunk, full: !!full } })
        });
        const json = await res.json();
        if (!json.ok || !json.photos) { photoBackendUnavailable = true; return; }
        chunk.forEach((id) => {
          const p = json.photos[id];
          if (p && p.data) cache.set(id, `data:${p.mime || "image/jpeg"};base64,${p.data}`);
        });
      } catch (_) { photoBackendUnavailable = true; return; }
    }
  }
  const PHOTO_PLACEHOLDER = "data:image/svg+xml," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="72"><rect width="96" height="72" fill="#e2e8f0"/><text x="48" y="40" font-size="20" text-anchor="middle" fill="#94a3b8">…</text></svg>');
  function photoStripHTML(r) {
    const ids = photoIds(r);
    if (!ids.length) return "";
    return `<div class="photo-strip">${ids.map((id, i) =>
      `<button type="button" class="photo-thumb-btn" data-photo-id="${escapeHTML(id)}" data-photo-ids="${escapeHTML(ids.join(","))}" data-photo-index="${i}" aria-label="${escapeHTML(t("photoAlt", { n: i + 1 }))}"><img class="photo-thumb" data-photo-id="${escapeHTML(id)}" loading="lazy" src="${photoThumbCache.get(id) || PHOTO_PLACEHOLDER}" alt="${escapeHTML(t("photoAlt", { n: i + 1 }))}"></button>`).join("")}</div>`;
  }
  function photoStripExportHTML(r) {
    const ids = photoIds(r);
    const imgs = ids.map((id, i) => photoThumbCache.get(id)
      ? `<img src="${photoThumbCache.get(id)}" alt="${escapeHTML(t("photoAlt", { n: i + 1 }))}" style="width:90px;height:68px;object-fit:cover;border-radius:6px;margin:2px">`
      : "").join("");
    return imgs || escapeHTML(t("photoUnavailable"));
  }
  async function prepareExportPhotos(data) {
    const ids = [...new Set(data.flatMap((r) => photoIds(r)))];
    if (!ids.length) return;
    let done = 0;
    for (let i = 0; i < ids.length; i += 12) {
      await fetchPhotoBatch(ids.slice(i, i + 12), false);
      done = Math.min(ids.length, i + 12);
      showToast(t("preparingPhotos", { done, total: ids.length }));
      if (photoBackendUnavailable) break;
    }
  }
  let photoQueue = new Set();
  let photoQueueTimer = null;
  function queuePhotoLoad(id) {
    if (photoThumbCache.has(id) || photoBackendUnavailable) return;
    photoQueue.add(id);
    clearTimeout(photoQueueTimer);
    photoQueueTimer = setTimeout(async () => {
      const ids = [...photoQueue];
      photoQueue = new Set();
      await fetchPhotoBatch(ids, false);
      document.querySelectorAll("img.photo-thumb[data-photo-id]").forEach((img) => {
        const url = photoThumbCache.get(img.dataset.photoId);
        if (url && img.src !== url) img.src = url;
        else if (!url && photoBackendUnavailable) img.alt = t("photoUnavailable");
      });
    }, 150);
  }
  const photoObserver = ("IntersectionObserver" in window)
    ? new IntersectionObserver((entries) => {
        entries.forEach((e) => { if (e.isIntersecting) { queuePhotoLoad(e.target.dataset.photoId); photoObserver.unobserve(e.target); } });
      }, { rootMargin: "200px" })
    : null;
  function observePhotos(root) {
    (root || document).querySelectorAll("img.photo-thumb[data-photo-id]").forEach((img) => {
      if (photoThumbCache.has(img.dataset.photoId)) img.src = photoThumbCache.get(img.dataset.photoId);
      else if (photoObserver) photoObserver.observe(img);
      else queuePhotoLoad(img.dataset.photoId);
    });
  }
  async function openPhotoLightbox(ids, index) {
    let box = document.getElementById("photoLightbox");
    if (!box) {
      box = document.createElement("div");
      box.id = "photoLightbox";
      box.className = "photo-lightbox";
      box.innerHTML = `<button type="button" class="pl-close" aria-label="Close">✕</button>
        <button type="button" class="pl-prev" aria-label="Previous">‹</button>
        <img alt="">
        <button type="button" class="pl-next" aria-label="Next">›</button>
        <div class="pl-count"></div>`;
      document.body.appendChild(box);
      box.addEventListener("click", (e) => { if (e.target === box || e.target.classList.contains("pl-close")) box.classList.remove("open"); });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape") box.classList.remove("open"); });
    }
    let current = index;
    const show = async () => {
      const id = ids[current];
      const img = box.querySelector("img");
      img.src = photoFullCache.get(id) || photoThumbCache.get(id) || PHOTO_PLACEHOLDER;
      img.alt = t("photoAlt", { n: current + 1 });
      box.querySelector(".pl-count").textContent = `${current + 1} / ${ids.length}`;
      box.querySelector(".pl-prev").style.display = ids.length > 1 ? "" : "none";
      box.querySelector(".pl-next").style.display = ids.length > 1 ? "" : "none";
      await fetchPhotoBatch([id], true);
      if (photoFullCache.get(id)) img.src = photoFullCache.get(id);
    };
    box.querySelector(".pl-prev").onclick = () => { current = (current - 1 + ids.length) % ids.length; show(); };
    box.querySelector(".pl-next").onclick = () => { current = (current + 1) % ids.length; show(); };
    box.classList.add("open");
    show();
  }
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".photo-thumb-btn");
    if (!btn) return;
    openPhotoLightbox(btn.dataset.photoIds.split(","), Number(btn.dataset.photoIndex || 0));
  });
  function analyticsData() {
    const baseData = analyticsScope === "all" ? records : filteredRecords();
    const from = $("aDateFrom") ? $("aDateFrom").value : "";
    const to = $("aDateTo") ? $("aDateTo").value : "";
    if (from && to && from > to) return [];
    return baseData.filter((r) => {
      const ymd = String(r.dt || "").slice(0, 10);
      return (!from || ymd >= from) && (!to || ymd <= to);
    }).sort((a, b) => String(b.dt || "").localeCompare(String(a.dt || "")));
  }
  function analyticsRangeLabel() {
    const from = $("aDateFrom") ? $("aDateFrom").value : "";
    const to = $("aDateTo") ? $("aDateTo").value : "";
    if (from && to && from > to) return t("rangeWarning");
    if (!from && !to) return t("allDates");
    return t("fromTo", { from: from || t("startWord"), to: to || t("todayWord") });
  }

  function renderLog() {
    const data = filteredRecords();
    $("count").textContent = data.length;

    if (!data.length) {
      $("cards").innerHTML = `<div class="panel muted" style="text-align:center;padding:28px">${escapeHTML(t("noMatch"))}</div>`;
      return;
    }

    $("cards").innerHTML = data.map((r) => {
      const hasWir = !!String(r.wir || "").trim();
      return `
        <article class="card res-${escapeHTML(canonValue("result", r.result))}">
          <div class="card-top">
            <span class="card-seq">${escapeHTML(r.seq || "—")}</span>
            <span>${escapeHTML((r.dt || "").replace("T", " "))} • <strong>${escapeHTML(r.area)}</strong></span>
          </div>
          <h3>${escapeHTML(r.item)}</h3>
          <div class="badges-row">
            <span class="badge">${escapeHTML(displayWork(r.work))}</span>
            <span class="badge ${resultBadgeClass(r.result)}">${escapeHTML(displayResult(r.result))}</span>
            <span class="badge ${hasWir ? "approved" : "pending"}">${hasWir ? `WIR: ${escapeHTML(r.wir)}` : escapeHTML(t("withoutWir"))}</span>
          </div>
          <div class="card-meta">
            <p><strong>${escapeHTML(t("contractor"))}:</strong> ${escapeHTML(r.contractor)}</p>
            ${r.enteredBy ? `<p><strong>${escapeHTML(t("enteredBy"))}:</strong> ${escapeHTML(r.enteredBy)}${r.lastEditedBy && r.lastEditedBy !== r.enteredBy ? ` • <strong>${escapeHTML(t("lastEditedBy"))}:</strong> ${escapeHTML(r.lastEditedBy)}` : ""}</p>` : ""}
            ${r.issueReason ? `<p><strong>${escapeHTML(t("technicalReason"))}:</strong> ${escapeHTML(r.issueReason)}</p>` : ""}
            ${r.siteComment ? `<p><strong>${escapeHTML(t("siteCommentShort"))}:</strong> ${escapeHTML(r.siteComment)}</p>` : ""}
            ${r.notes ? `<p><strong>${escapeHTML(t("notes"))}:</strong> ${escapeHTML(r.notes)}</p>` : ""}
            ${photoLinks(r).length ? `<p><strong>${escapeHTML(t("sitePhotos"))}:</strong> ${photoLinks(r).length}</p>${photoStripHTML(r)}` : (r.photoStatus ? `<p class="muted"><strong>${escapeHTML(t("photos"))}:</strong> ${escapeHTML(displayValue("photoStatus", r.photoStatus))}</p>` : "")}
            <p class="muted">${escapeHTML(t("historyEvents", { n: (r.history || []).length }))}${r.version ? ` • v${escapeHTML(r.version)}` : ""}</p>
          </div>
          <div class="card-actions">
            <button type="button" class="btn btn-sm btn-primary-soft" data-action="quickwir" data-id="${escapeHTML(r.id)}">${escapeHTML(hasWir ? t("editWir") : t("addWir"))}</button>
            <button type="button" class="btn btn-sm" data-action="edit" data-id="${escapeHTML(r.id)}">${escapeHTML(t("editWord"))}</button>
            ${canonValue("result", r.result) !== "Approved" ? `<button type="button" class="btn btn-sm btn-success" data-action="approve" data-id="${escapeHTML(r.id)}">${escapeHTML(t("approvedBtn"))}</button>` : ""}
            <button type="button" class="btn btn-sm btn-ghost" data-action="duplicate" data-id="${escapeHTML(r.id)}">${escapeHTML(t("duplicate"))}</button>
            <button type="button" class="btn btn-sm btn-ghost" data-action="history" data-id="${escapeHTML(r.id)}">${escapeHTML(t("history"))}</button>
            <button type="button" class="btn btn-sm btn-danger" data-action="delete" data-id="${escapeHTML(r.id)}">${escapeHTML(t("delete"))}</button>
          </div>
        </article>
      `;
    }).join("");
    observePhotos($("cards"));
  }

  function renderAnalytics() {
    const data = analyticsData();
    if ($("aDateSummary")) $("aDateSummary").textContent = `${analyticsRangeLabel()} • ${t("recordsWord", { n: data.length })}`;
    const total = data.length;
    const approved = data.filter((r) => canonValue("result", r.result) === "Approved").length;
    const rejected = data.filter((r) => canonValue("result", r.result) === "Rejected").length;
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
      if (canonValue("result", r.result) === "Approved") s.app++;
      else if (canonValue("result", r.result) === "Rejected") s.rej++;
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
    }).join("") || `<p class="muted">${escapeHTML(t("noData"))}</p>`;

    // Work Type Chart
    const workStats = new Map();
    data.forEach((r) => {
      const w = canonValue("work", r.work);
      workStats.set(w, (workStats.get(w) || 0) + 1);
    });
    const workEntries = [...workStats.entries()].sort((a, b) => b[1] - a[1]);
    const maxWork = Math.max(1, ...workEntries.map((x) => x[1]));
    $("workChart").innerHTML = workEntries.length
      ? workEntries.map(([name, count]) => `
          <div class="bar-row">
            <div class="bar-row-head">
              <span>${escapeHTML(displayWork(name))}</span>
              <span class="muted">${count} (${Math.round((count / Math.max(1, total)) * 100)}%)</span>
            </div>
            <div class="bar-track">
              <div class="bar-seg-work" style="width:${(count / maxWork) * 100}%"></div>
            </div>
          </div>
        `).join("")
      : `<p class="muted">${escapeHTML(t("noDataYet"))}</p>`;

    // Contractor Table
    const contractors = new Map();
    data.forEach((r) => {
      const c = r.contractor || t("unspecified");
      const cur = contractors.get(c) || { total: 0, app: 0, rej: 0, noWir: 0 };
      cur.total++;
      if (canonValue("result", r.result) === "Approved") cur.app++;
      if (canonValue("result", r.result) === "Rejected") cur.rej++;
      if (!String(r.wir || "").trim()) cur.noWir++;
      contractors.set(c, cur);
    });
    const cRows = [...contractors.entries()].sort((a, b) => b[1].total - a[1].total);
    $("contractorTableWrap").innerHTML = cRows.length
      ? `<table class="data-table">
          <thead>
            <tr>
              <th>${escapeHTML(t("contractor"))}</th>
              <th>${escapeHTML(t("total"))}</th>
              <th>${escapeHTML(t("approved"))}</th>
              <th>${escapeHTML(t("rejected"))}</th>
              <th>${escapeHTML(t("approvalRate"))}</th>
              <th>${escapeHTML(t("withoutWir"))}</th>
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
      : `<p class="muted">${escapeHTML(t("noContractorData"))}</p>`;

    // Entered-by Table
    const enteredByStats = new Map();
    data.forEach((r) => {
      const name = String(r.enteredBy || "").trim() || t("noNameLegacy");
      const cur = enteredByStats.get(name) || { total: 0, app: 0, rej: 0 };
      cur.total++;
      if (canonValue("result", r.result) === "Approved") cur.app++;
      if (canonValue("result", r.result) === "Rejected") cur.rej++;
      enteredByStats.set(name, cur);
    });
    const eRows = [...enteredByStats.entries()].sort((a, b) => b[1].total - a[1].total);
    const enteredByWrap = $("enteredByTableWrap");
    if (enteredByWrap) {
      enteredByWrap.innerHTML = eRows.length
        ? `<table class="data-table">
            <thead>
              <tr>
                <th>${escapeHTML(t("enteredBy"))}</th>
                <th>${escapeHTML(t("entries"))}</th>
                <th>${escapeHTML(t("approved"))}</th>
                <th>${escapeHTML(t("rejected"))}</th>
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
        : `<p class="muted">${escapeHTML(t("noEntriesYet"))}</p>`;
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
      showToast(t("savedLocalConflict", { error: res.error || "" }), true);
    }
  }

  // Form Submit
  $("inspectionForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const statusEl = $("saveStatus");
    const enteredByName = requireEnteredBy();
    if (!enteredByName) {
      statusEl.classList.add("err");
      statusEl.textContent = t("enterNameFirst");
      return;
    }

    if (!selectedWork || !selectedResult) {
      statusEl.classList.add("err");
      statusEl.textContent = t("selectWorkResult");
      return;
    }

    const old = editingId ? records.find((r) => String(r.id) === String(editingId)) : null;
    const reason = selectedResult === "Approved" ? "" : $("issueReason").value.trim();

    if (selectedResult !== "Approved" && !reason) {
      statusEl.classList.add("err");
      statusEl.textContent = t("reasonRequired");
      return;
    }

    const areaVal = $("area").value;
    const itemVal = $("item").value.trim();
    const contractorVal = $("contractor").value.trim();
    const dtVal = $("dt").value;

    if (!dtVal || !areaVal || !itemVal || !contractorVal) {
      statusEl.classList.add("err");
      statusEl.textContent = t("completeRequired");
      return;
    }

    const ts = new Date().toISOString();
    const seqVal = $("seqInput").value.trim() || old?.seq || nextSeqPreview();
    const siteCommentVal = selectedResult === "Approved" ? "" : $("siteComment").value.trim();

    const rec = {
      ...(old || {}),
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
      wirStatus: $("wir").value.trim() ? "With WIR" : "Without WIR",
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
      ? t("savedSyncing", { seq: rec.seq })
      : t("savedLocally", { seq: rec.seq });
    showToast(t("saved", { seq: rec.seq }));

    await syncRecordChange("upsert", rec);
  });

  $("cancelEdit").addEventListener("click", () => {
    resetForm();
    $("saveStatus").textContent = "";
  });

  $("duplicateLastBtn").addEventListener("click", () => {
    if (!records.length) {
      showToast(t("noPrevious"));
      return;
    }
    const last = [...records].sort((a, b) => String(b.dt || "").localeCompare(String(a.dt || "")))[0];
    $("area").value = config.areas.includes(last.area) ? last.area : "";
    $("contractor").value = last.contractor || "";
    if (config.works.includes(canonValue("work", last.work))) {
      selectedWork = canonValue("work", last.work);
      selectChip("workChips", selectedWork);
    }
    showToast(t("copiedLast"));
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
      $("formTitle").textContent = t("editInspection");
      $("formSeqBadge").textContent = r.seq || t("editWord");
      $("submitBtn").textContent = t("saveChanges");
      $("cancelEdit").hidden = false;

      $("dt").value = r.dt || nowLocalInput();
      $("area").value = r.area || "";
      $("item").value = r.item || "";
      $("contractor").value = r.contractor || "";
      $("wir").value = r.wir || "";
      $("seqInput").value = r.seq || "";
      $("notes").value = r.notes || "";

      selectedWork = canonValue("work", r.work || "");
      selectedResult = canonValue("result", r.result || "");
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
      if (config.works.includes(canonValue("work", r.work))) {
        selectedWork = canonValue("work", r.work);
        selectChip("workChips", selectedWork);
      }
      navigateTo("add");
      showToast(t("copiedNew"));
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
      if (!confirm(t("confirmApprove", { name: r.seq || r.item }))) return;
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
      showToast(t("approvedToast"));
      await syncRecordChange("upsert", updated);
    }

    if (action === "history") {
      const history = r.history || [];
      $("historyModalTitle").textContent = t("historyTitleSeq", { name: r.seq || r.item });
      $("historyModalBody").innerHTML = history.length
        ? `<div class="timeline">${history.slice().reverse().map((h) => {
            const label =
              h.action === "create" ? t("histCreate") :
              h.action === "approve" ? t("histApprove") :
              h.action === "wir" ? t("histWir") : t("histEdit");
            return `
              <div class="timeline-item">
                <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:4px">
                  <strong>${escapeHTML(label)}</strong>
                  <span class="muted">${escapeHTML(formatDisplayDate(h.at))}</span>
                </div>
                ${h.by ? `<span class="badge">${escapeHTML(t("by"))}: ${escapeHTML(h.by)}</span>` : ""}
                ${h.result ? `<span class="badge ${resultBadgeClass(h.result)}">${escapeHTML(displayResult(h.result))}</span>` : ""}
                ${h.wir ? `<span class="badge">WIR: ${escapeHTML(h.wir)}</span>` : ""}
                ${h.reason ? `<p style="margin:6px 0 0;font-size:13px"><strong>${escapeHTML(t("reason"))}:</strong> ${escapeHTML(h.reason)}</p>` : ""}
                ${h.comment ? `<p style="margin:4px 0 0;font-size:13px"><strong>${escapeHTML(t("comment"))}:</strong> ${escapeHTML(h.comment)}</p>` : ""}
              </div>
            `;
          }).join("")}</div>`
        : `<p class="muted">${escapeHTML(t("noHistory"))}</p>`;
      $("historyModal").hidden = false;
    }

    if (action === "delete") {
      if (!requireEnteredBy()) return;
      if (!confirm(t("confirmDelete", { name: r.seq || r.item }))) return;
      const ts = new Date().toISOString();
      records = records.filter((x) => x.id !== r.id);
      saveAll();
      updateDataLists();
      renderAll();
      showToast(t("deleted"));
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
      wirStatus: newWir ? "With WIR" : "Without WIR",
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
    showToast(t("wirUpdated"));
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

  document.querySelectorAll(".a-date-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".a-date-pill").forEach((b) => b.classList.toggle("active", b === btn));
      const today = todayYMD();
      const d = new Date(today + "T12:00:00");
      if (btn.dataset.arange === "all") { $("aDateFrom").value = ""; $("aDateTo").value = ""; }
      if (btn.dataset.arange === "today") { $("aDateFrom").value = today; $("aDateTo").value = today; }
      if (btn.dataset.arange === "week") { const s = new Date(d); s.setDate(s.getDate() - 6); $("aDateFrom").value = s.toISOString().slice(0, 10); $("aDateTo").value = today; }
      if (btn.dataset.arange === "month") { const s = new Date(d); s.setMonth(s.getMonth() - 1); $("aDateFrom").value = s.toISOString().slice(0, 10); $("aDateTo").value = today; }
      renderAnalytics();
    });
  });
  ["aDateFrom", "aDateTo"].forEach((id) => $(id).addEventListener("change", () => {
    document.querySelectorAll(".a-date-pill").forEach((b) => b.classList.remove("active"));
    renderAnalytics();
  }));

  // WhatsApp Daily Report Builder
  function buildWhatsAppReport() {
    const today = todayYMD();
    const list = reportMode === "today"
      ? records.filter((r) => String(r.dt || "").startsWith(today))
      : filteredRecords();

    const app = list.filter((r) => canonValue("result", r.result) === "Approved");
    const rej = list.filter((r) => canonValue("result", r.result) === "Rejected");
    const pen = list.filter((r) => ["Pending", "Comments"].includes(canonValue("result", r.result)));
    const noWir = list.filter((r) => !String(r.wir || "").trim());

    const title = reportMode === "today"
      ? t("waDailyTitle", { date: today })
      : t("waSummaryTitle", { n: list.length });

    const photoSuffix = (r) => photoLinks(r).length ? ` • ${t("waPhotos", { n: photoLinks(r).length })}` : "";
    const lines = [
      title,
      `━━━━━━━━━━━━━━━━━━`,
      t("waTotal", { n: list.length }),
      t("waApproved", { n: app.length }),
      t("waRejected", { n: rej.length }),
      t("waPending", { n: pen.length }),
      t("waNoWir", { n: noWir.length })
    ];

    if (app.length) {
      lines.push("", t("waApprovedItems"));
      app.forEach((r) => {
        lines.push(`- [${r.seq || "-"}] ${r.area} | ${displayWork(r.work)} | ${r.item} (${r.contractor})${r.wir ? ` • WIR: ${r.wir}` : ""}${photoSuffix(r)}`);
      });
    }
    if (rej.length) {
      lines.push("", t("waRejectedItems"));
      rej.forEach((r) => {
        lines.push(`- [${r.seq || "-"}] ${r.area} | ${displayWork(r.work)} | ${r.item} — ${t("waReason")} ${r.issueReason || "-"}${photoSuffix(r)}`);
      });
    }
    if (pen.length) {
      lines.push("", t("waPendingItems"));
      pen.forEach((r) => {
        lines.push(`- [${r.seq || "-"}] ${r.area} | ${displayWork(r.work)} | ${r.item} (${displayResult(r.result)}) — ${r.issueReason || "-"}${photoSuffix(r)}`);
      });
    }
    if (!list.length) {
      lines.push("", t("noInspectionsRange"));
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
      showToast(t("reportCopied"));
    } catch {
      $("reportText").select();
      document.execCommand("copy");
      showToast(t("reportCopied"));
    }
  });

  $("openReportModalBtn").addEventListener("click", () => openReportModal("filtered"));
  $("quickWhatsAppBtn").addEventListener("click", () => openReportModal("today"));

  // Print / PDF Report
  async function printSiteReport() {
    const data = analyticsData();
    if (!data.length) { showToast(t("noRecordsRange"), true); return; }
    const app = data.filter((r) => canonValue("result", r.result) === "Approved").length;
    const rej = data.filter((r) => canonValue("result", r.result) === "Rejected").length;
    const noWir = data.filter((r) => !String(r.wir || "").trim()).length;

    await prepareExportPhotos(data);
    const printEl = $("printReport");
    printEl.setAttribute("dir", lang === "ar" ? "rtl" : "ltr");
    printEl.setAttribute("lang", lang);
    printEl.innerHTML = `
      <div class="print-header">
        <div>
          <h1 style="margin:0;font-size:20px;color:#0f2942">${escapeHTML(t("printTitle"))}</h1>
          <p style="margin:4px 0 0;color:#475569;font-size:12px">${escapeHTML(t("printed"))}: ${escapeHTML(formatDisplayDate(new Date().toISOString()))} • ${escapeHTML(t("range"))}: ${escapeHTML(analyticsRangeLabel())}</p>
        </div>
        <div style="font-size:12px;font-weight:700">${escapeHTML(t("items"))}: ${data.length}</div>
      </div>
      <div class="print-kpis">
        <div class="print-kpi"><strong>${data.length}</strong><br><small>${escapeHTML(t("total"))}</small></div>
        <div class="print-kpi"><strong>${app}</strong><br><small>${escapeHTML(t("approved"))}</small></div>
        <div class="print-kpi"><strong>${rej}</strong><br><small>${escapeHTML(t("rejected"))}</small></div>
        <div class="print-kpi"><strong>${noWir}</strong><br><small>${escapeHTML(t("withoutWir"))}</small></div>
      </div>
      <table class="print-table">
        <thead>
          <tr>
            <th>${escapeHTML(t("ref"))}</th><th>${escapeHTML(t("date"))}</th><th>${escapeHTML(t("area"))}</th><th>${escapeHTML(t("workType"))}</th>
            <th>${escapeHTML(t("item"))}</th><th>${escapeHTML(t("result"))}</th><th>${escapeHTML(t("contractor"))}</th><th>WIR</th><th>${escapeHTML(t("sitePhotos"))}</th><th>${escapeHTML(t("reasonNotes"))}</th>
          </tr>
        </thead>
        <tbody>
          ${data.map((r) => `
            <tr>
              <td>${escapeHTML(r.seq || "-")}</td>
              <td>${escapeHTML((r.dt || "").replace("T", " "))}</td>
              <td>${escapeHTML(r.area)}</td>
              <td>${escapeHTML(displayWork(r.work))}</td>
              <td>${escapeHTML(r.item)}</td>
              <td><strong>${escapeHTML(displayResult(r.result))}</strong></td>
              <td>${escapeHTML(r.contractor)}</td>
              <td>${escapeHTML(r.wir || "—")}</td>
              <td>${photoLinks(r).length ? photoStripExportHTML(r) : escapeHTML(r.photoStatus ? displayValue("photoStatus", r.photoStatus) : t("noPhotos"))}</td>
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
    return analyticsData();
  }
  function exportRangeSuffix() {
    const from = $("aDateFrom").value, to = $("aDateTo").value;
    return (from || to) ? `_${from || "start"}_${to || "today"}` : "";
  }

  $("exportCsvBtn").addEventListener("click", () => {
    const headers = [
      t("refNo"), t("date"), t("area"), t("workType"), t("item"),
      t("result"), t("contractor"), t("wirNumber"), t("wirStatus"),
      t("technicalReason"), t("siteCommentShort"), t("notes"), t("version"), t("photoCount"), t("photoStatus"), t("photoLinks"), t("emailDate"), t("dateSource")
    ];
    const rows = getExportScope().map((r) => [
      r.seq || "", r.dt, r.area, displayWork(r.work), r.item, displayResult(r.result), r.contractor,
      r.wir, displayValue("wirStatus", r.wir ? "With WIR" : "Without WIR"),
      r.issueReason, r.siteComment, r.notes, r.version || 1, photoLinks(r).length,
      r.photoStatus ? displayValue("photoStatus", r.photoStatus) : "", photoIds(r).join(" "),
      r.emailDate || "", r.dateSource ? displayValue("dateSource", r.dateSource) : ""
    ]);
    const content = "\ufeff" + [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    downloadFile(`inspection_tracker${exportRangeSuffix()}_${todayYMD()}.csv`, content, "text/csv;charset=utf-8");
    showToast(t("csvDownloaded"));
  });

  $("exportExcelBtn").addEventListener("click", async () => {
    const data = getExportScope();
    const bgMap = {
      Approved: "#dff5e8",
      Rejected: "#ffe0e0",
      Pending: "#fff0c7",
      Comments: "#e2f1ff"
    };
    const xApp = data.filter((r) => canonValue("result", r.result) === "Approved").length;
    const xRej = data.filter((r) => canonValue("result", r.result) === "Rejected").length;
    const xNoWir = data.filter((r) => !String(r.wir || "").trim()).length;
    await prepareExportPhotos(data);
    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" dir="${lang === "ar" ? "rtl" : "ltr"}" lang="${lang}">
      <head><meta charset="UTF-8"></head>
      <body>
        <table border="1" style="border-collapse:collapse;font-family:Tahoma,Arial;font-size:12px">
          <thead>
            <tr><th colspan="17" style="background:#0f2942;color:#ffffff;font-size:15px">${escapeHTML(t("printTitle"))}</th></tr>
            <tr><th colspan="17">${escapeHTML(t("range"))}: ${escapeHTML(analyticsRangeLabel())} • ${escapeHTML(t("total"))}: ${data.length} • ${escapeHTML(t("approved"))}: ${xApp} • ${escapeHTML(t("rejected"))}: ${xRej} • ${escapeHTML(t("withoutWir"))}: ${xNoWir}</th></tr>
            <tr style="background:#0f2942;color:#ffffff;font-weight:bold">
              <th>${escapeHTML(t("ref"))}</th><th>${escapeHTML(t("date"))}</th><th>${escapeHTML(t("area"))}</th><th>${escapeHTML(t("workType"))}</th>
              <th>${escapeHTML(t("item"))}</th><th>${escapeHTML(t("result"))}</th><th>${escapeHTML(t("contractor"))}</th><th>${escapeHTML(t("wirNumber"))}</th>
              <th>${escapeHTML(t("wirStatus"))}</th><th>${escapeHTML(t("technicalReason"))}</th><th>${escapeHTML(t("siteCommentShort"))}</th><th>${escapeHTML(t("notes"))}</th><th>${escapeHTML(t("photoCount"))}</th><th>${escapeHTML(t("photoStatus"))}</th><th>${escapeHTML(t("photoLinks"))}</th><th>${escapeHTML(t("emailDate"))}</th><th>${escapeHTML(t("dateSource"))}</th>
            </tr>
          </thead>
          <tbody>
            ${data.map((r) => `
              <tr>
                <td>${escapeHTML(r.seq || "")}</td>
                <td>${escapeHTML((r.dt || "").replace("T", " "))}</td>
                <td>${escapeHTML(r.area)}</td>
                <td>${escapeHTML(displayWork(r.work))}</td>
                <td>${escapeHTML(r.item)}</td>
                <td style="background:${bgMap[canonValue("result", r.result)] || "#ffffff"};font-weight:bold">${escapeHTML(displayResult(r.result))}</td>
                <td>${escapeHTML(r.contractor)}</td>
                <td>${escapeHTML(r.wir || "")}</td>
                <td>${escapeHTML(displayValue("wirStatus", r.wir ? "With WIR" : "Without WIR"))}</td>
                <td>${escapeHTML(r.issueReason || "")}</td>
                <td>${escapeHTML(r.siteComment || "")}</td>
                <td>${escapeHTML(r.notes || "")}</td>
                <td>${photoLinks(r).length}</td>
                <td>${escapeHTML(r.photoStatus ? displayValue("photoStatus", r.photoStatus) : "")}</td>
                <td>${photoLinks(r).length ? photoStripExportHTML(r) : ""}</td>
                <td>${escapeHTML(r.emailDate || "")}</td>
                <td>${escapeHTML(r.dateSource ? displayValue("dateSource", r.dateSource) : "")}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </body>
      </html>
    `;
    downloadFile(`inspection_tracker${exportRangeSuffix()}_${todayYMD()}.xls`, "\ufeff" + html, "application/vnd.ms-excel;charset=utf-8");
    showToast(t("excelDownloaded"));
  });

  $("backupBtn").addEventListener("click", () => {
    downloadFile(
      `inspection_tracker_backup_${todayYMD()}.json`,
      JSON.stringify({ version: 4, config, records }, null, 2),
      "application/json"
    );
    showToast(t("jsonDownloaded"));
  });

  $("restoreBtn").addEventListener("click", () => $("restoreFile").click());
  $("restoreFile").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const incoming = Array.isArray(parsed) ? parsed : parsed?.records;
      if (!Array.isArray(incoming) || !incoming.every((r) => r && r.id && r.item && r.result)) {
        throw new Error(t("invalidFile"));
      }
      if (!confirm(t("confirmMerge", { n: incoming.length }))) return;

      const map = new Map(records.map((r) => [String(r.id), r]));
      incoming.forEach((r) => {
        const existing = map.get(String(r.id));
        if (!existing || String(r.updatedAt || "") > String(existing.updatedAt || "")) {
          map.set(String(r.id), r);
        }
      });
      records = normalizeRecords([...map.values()]);
      ensureSequenceNumbers();
      if (parsed?.config?.areas?.length) {
        config = { ...config, ...parsed.config };
        if (Array.isArray(config.works)) config.works = [...new Set(config.works.map((v) => canonValue("work", v)))];
        if (Array.isArray(config.reasons)) config.reasons = [...new Set(config.reasons.map((v) => canonValue("reason", v)))];
      }
      saveAll();
      rebuildDynamicControls();
      renderAll();
      $("restoreStatus").classList.remove("err");
      $("restoreStatus").textContent = t("mergedOk", { n: records.length });
    } catch {
      $("restoreStatus").classList.add("err");
      $("restoreStatus").textContent = t("importFailed");
    } finally {
      e.target.value = "";
    }
  });

  // Settings: Sync & Lists
  $("toggleTokenBtn").addEventListener("click", () => {
    const inp = $("trackerToken");
    const isPwd = inp.type === "password";
    inp.type = isPwd ? "text" : "password";
    $("toggleTokenBtn").textContent = isPwd ? t("hide") : t("show");
  });

  $("saveSyncBtn").addEventListener("click", async () => {
    const enteredByName = $("enteredByName").value.trim();
    if (!enteredByName) {
      setSyncMsg(t("enterNameBeforeSave"), true);
      $("enteredByName").focus();
      return;
    }
    prefs.enteredBy = enteredByName;
    const url = $("sheetUrl").value.trim();
    const token = $("trackerToken").value.trim();
    if (!url.startsWith("https://script.google.com/")) {
      setSyncMsg(t("urlMustStart"), true);
      return;
    }
    if (token.length < 24) {
      setSyncMsg(t("tokenMin"), true);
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
      setSyncMsg(t("saveUrlTokenFirst"), true);
      return;
    }
    if (!confirm(t("confirmUploadAll", { n: records.length }))) return;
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
    setSyncMsg(t("uploadComplete", { ok: okCount, fail: failCount }), failCount > 0);
  });

  $("disconnectBtn").addEventListener("click", () => {
    if (!confirm(t("confirmDisconnect"))) return;
    prefs.sheetUrl = "";
    prefs.token = "";
    syncQueue = [];
    $("sheetUrl").value = "";
    $("trackerToken").value = "";
    saveAll();
    updateNetworkAndSyncUI();
    setSyncMsg(t("disconnected"));
  });

  function setupAddTag(btnId, inputId, listKey) {
    const add = () => {
      let val = $(inputId).value.trim();
      if (!val) return;
      if (listKey === "works") val = canonValue("work", val);
      if (listKey === "reasons") val = canonValue("reason", val);
      if (config[listKey].includes(val)) {
        showToast(t("itemExists"));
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
    if (!confirm(t("confirmRestore"))) return;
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

  // Language switching: static texts via data-i18n*, dynamic UI re-rendered.
  function applyLanguage() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.title = t("docTitle");
    const meta = document.getElementById("metaDescription");
    if (meta) meta.setAttribute("content", t("metaDescription"));
    document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll("[data-i18n-html]").forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
    document.querySelectorAll("[data-i18n-title]").forEach((el) => { el.title = t(el.dataset.i18nTitle); });
    document.querySelectorAll("[data-i18n-aria]").forEach((el) => { el.setAttribute("aria-label", t(el.dataset.i18nAria)); });
    document.querySelectorAll("[data-i18n-alt]").forEach((el) => { el.alt = t(el.dataset.i18nAlt); });
    document.querySelectorAll(".lang-btn").forEach((b) => {
      const active = b.dataset.lang === lang;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    $("toggleTokenBtn").textContent = $("trackerToken").type === "password" ? t("show") : t("hide");
    $("formTitle").textContent = editingId ? t("editInspection") : t("newInspection");
    $("submitBtn").textContent = editingId ? t("saveChanges") : t("saveInspection");
    const reportText = $("reportText");
    if (reportText) reportText.dir = lang === "ar" ? "rtl" : "ltr";
    rebuildDynamicControls();
    updateIssueFields();
    updateNetworkAndSyncUI();
    renderAll();
    if (!$("reportModal").hidden) buildWhatsAppReport();
  }

  function setLanguage(next) {
    if (next !== "ar" && next !== "en") return;
    lang = next;
    try { localStorage.setItem(LANG_KEY, lang); } catch { /* ignore */ }
    applyLanguage();
  }

  document.querySelectorAll(".lang-btn").forEach((b) => {
    b.addEventListener("click", () => setLanguage(b.dataset.lang));
  });

  // Boot
  if (ensureSequenceNumbers()) saveAll();
  $("sheetUrl").value = prefs.sheetUrl || "";
  $("trackerToken").value = prefs.token || "";
  $("enteredByName").value = prefs.enteredBy || "";
  $("enteredByName").addEventListener("change", () => {
    prefs.enteredBy = $("enteredByName").value.trim();
    saveAll();
    if (prefs.enteredBy) showToast(t("enteredByNameToast", { name: prefs.enteredBy }));
  });
  applyLanguage();
  resetForm();
  updateNetworkAndSyncUI();
  checkIosInstallBanner();
  renderAll();

  if (isCloudReady() && navigator.onLine) {
    syncPull();
  }
})();
