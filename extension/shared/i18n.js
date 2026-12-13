(function (global) {
  "use strict";

  const FALLBACK = {
    en: {
      btnAriaLabel: "Close popup (Big Fat X)",
      btnTitle: "Close (Right-click to hide button)",
      menuHideBtn: "Hide this button",
      menuDisableSite: "Disable on this site",
      toastHiddenText: "Button hidden. Mistake?",
      toastClickFailedText: "Popup didn't close?",
      toastHidePopupBtn: "Hide popup",
      toastReportBtn: "Report",
      toastDismissAria: "Dismiss notification",
      reportReasonDefault: "Site issue",
      reportReasonFalsePositive: "False positive",
      reportReasonClickIgnored: "Click ignored by site",
      reportLabelSite: "Site",
      reportLabelReason: "Reason",
      reportLabelDiag: "Diagnostics (no page text or personal data)",
      reportUnavailableNote: "Diagnostics script unavailable on this page",
      shapeKeycap: "Keycap",
      shapeLoupe: "Loupe",
      shapeFrame: "Frame",
      statusScriptsUnavailable: "Scripts unavailable — reload the page and try again"
    },
    ru: {
      btnAriaLabel: "Закрыть окно (Big Fat X)",
      btnTitle: "Закрыть (ПКМ — скрыть кнопку)",
      menuHideBtn: "Скрыть эту кнопку",
      menuDisableSite: "Отключить на этом сайте",
      toastHiddenText: "Кнопка скрыта. Ошибка?",
      toastClickFailedText: "Окно не закрылось?",
      toastHidePopupBtn: "Скрыть окно",
      toastReportBtn: "Сообщить",
      toastDismissAria: "Закрыть уведомление",
      reportReasonDefault: "Проблема на сайте",
      reportReasonFalsePositive: "Ложное срабатывание",
      reportReasonClickIgnored: "Сайт проигнорировал клик",
      reportLabelSite: "Сайт",
      reportLabelReason: "Причина",
      reportLabelDiag: "Диагностика (без текста страницы и личных данных)",
      reportUnavailableNote: "Скрипт диагностики недоступен на этой странице",
      shapeKeycap: "Клавиша",
      shapeLoupe: "Линза",
      shapeFrame: "Рамка",
      statusScriptsUnavailable: "Скрипты недоступны — обновите страницу и повторите"
    }
  };

  function getFallbackLang() {
    const lang =
      (global.navigator && (global.navigator.language || global.navigator.userLanguage)) || "en";
    return lang.toLowerCase().startsWith("ru") ? "ru" : "en";
  }

  function formatSubstitutions(str, subs) {
    if (!subs) return str;
    const list = Array.isArray(subs) ? subs : [subs];
    return str.replace(/\$(\d+)/g, (_m, idx) => {
      const val = list[Number(idx) - 1];
      return val !== undefined ? String(val) : "";
    });
  }

  function t(key, subs) {
    try {
      if (
        typeof chrome !== "undefined" &&
        chrome.i18n &&
        typeof chrome.i18n.getMessage === "function"
      ) {
        const msg = chrome.i18n.getMessage(key, subs);
        if (msg) return msg;
      }
    } catch (_err) {}

    const dict = FALLBACK[getFallbackLang()] || FALLBACK.en;
    const raw = dict[key] || FALLBACK.en[key] || key;
    return formatSubstitutions(raw, subs);
  }

  function applyToDocument(root) {
    const target = root || document;
    target.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    target.querySelectorAll("[data-i18n-title]").forEach((el) => {
      el.setAttribute("title", t(el.getAttribute("data-i18n-title")));
    });
    target.querySelectorAll("[data-i18n-aria]").forEach((el) => {
      el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria")));
    });
  }

  global.BFXI18n = {
    t,
    applyToDocument
  };
})(window);
