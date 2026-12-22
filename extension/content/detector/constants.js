(function (global) {
  "use strict";

  const NS = (global.__BFX_DETECTOR_INTERNAL__ = global.__BFX_DETECTOR_INTERNAL__ || {});

  const CONFIG = {
    SCORE_THRESHOLD: 7,
    SCAN_BUDGET_MS: 8,
    CONTAINER_CACHE_TTL_MS: 1500,
    CONTAINER_MIN_WIDTH: 120,
    CONTAINER_MIN_HEIGHT: 36,
    CANDIDATE_MAX_SIZE: 56,
    TEXT_CLOSE_MAX_WIDTH: 100,
    TEXT_CLOSE_MAX_HEIGHT: 44,
    SMALL_BUTTON_MAX_SIZE: 32,
    WRAPPER_MAX_SIZE: 60,
    STANDALONE_MIN_SIZE: 10,
    STANDALONE_MAX_SIZE: 60,
    WIDE_CONTROL_MAX_WIDTH: 72,
    WIDE_CONTROL_MAX_HEIGHT: 56,
    LARGE_CONTAINER_HEIGHT: 120,
    SLIM_BANNER_MAX_HEIGHT: 80,
    TOP_BAND_RATIO: 0.24,
    TOP_BAND_MAX_PX: 84,
    RIGHT_CORNER_RATIO: 0.25,
    RIGHT_CORNER_MAX_PX: 110,
    FULLSCREEN_RIGHT_CORNER_MAX_PX: 280,
    LEFT_CORNER_RATIO: 0.16,
    LEFT_CORNER_MAX_PX: 64,
    SCORES: {
      KEYWORD: 4,
      TEXT: 4,
      PSEUDO: 4,
      SVG: 3,
      IMG: 3,
      TOP_RIGHT: 4,
      TOP_LEFT: 3,
      LOWER_HALF_PENALTY: -5,
      SMALL: 2,
      INTERACTIVE: 2,
      STRONG_MODAL: 3
    }
  };

  const CANDIDATE_SELECTOR =
    "button, [role='button'], a, input[type='button'], span, div, svg, i, img, b, label";

  const OVERLAY_SELECTOR = [
    '[role="dialog"]',
    '[aria-modal="true"]',
    "dialog[open]",
    '[class*="modal" i]',
    '[id*="modal" i]',
    '[class*="popup" i]',
    '[id*="popup" i]',
    '[class*="cookie" i]',
    '[id*="cookie" i]',
    '[class*="consent" i]',
    '[id*="consent" i]',
    '[class*="banner" i]',
    '[id*="banner" i]',
    '[class*="overlay" i]',
    '[class*="newsletter" i]',
    '[class*="popover" i]',
    '[class*="notification" i]',
    '[class*="toast" i]',
    '[class*="paywall" i]',
    '[id*="paywall" i]',
    '[class*="tp-container" i]',
    '[style*="position: fixed" i]',
    '[style*="position:fixed" i]'
  ].join(",");

  const CLOSE_KEYWORD_RE =
    /(?<![\p{L}\p{N}])(?:close(?!\s+to(?![\p{L}\p{N}]))|dismiss|закрыть|schließen|schliessen|fechar|cerrar|fermer|chiudi|sluiten|zamknij|kapat|btn x|icon x|fa times|icon times|times circle)(?![\p{L}\p{N}])/iu;
  const MODAL_KEYWORD_RE =
    /(?<![\p{L}\p{N}])(?:modal|popup|pop up|dialog|cookie|consent|gdpr|banner|overlay|newsletter|subscribe|drawer|promo|popover|notification|toast|paywall)(?![\p{L}\p{N}])/iu;
  const NON_CLOSE_WIDGET_RE =
    /(?<![\p{L}\p{N}])(?:chat|intercom|crisp|zendesk|messenger|support|help|widget|launcher|feedback|scroll|back to top|account|profile|avatar|menu)(?![\p{L}\p{N}])/iu;
  const NON_CLOSE_ICON_RE =
    /(?<![\p{L}\p{N}])(?:arrow|chevron|caret|triangle|switch|swap|search|magnify|trash|plus|minus|edit|pencil|copy|share|download|upload|refresh|reload|sync|settings|gear|cog|menu|hamburger|kebab|ellipsis|user|account|profile|avatar|bell|star|heart|bookmark|pin|lock|unlock|eye|filter|sort|question|checkmark|home|external|expand|fullscreen|minimize|maximize|play|pause|volume|mute|chat|comment|mail|inbox|calendar|clock|sun|moon|globe|translate|logout|login|send|submit|reply|attach|mic|microphone|emoji)(?![\p{L}\p{N}])/iu;

  const CLOSE_SYMBOL_SET = new Set(["×", "✕", "✖", "╳", "✗", "✘", "⨉", "❌", "✖️", "⨯"]);
  const AMBIGUOUS_X_SET = new Set(["x", "X"]);
  const CLOSE_WORD_SET = new Set([
    "close",
    "закрыть",
    "schließen",
    "schliessen",
    "fechar",
    "cerrar",
    "fermer",
    "chiudi"
  ]);

  const SHADOW_SKIP_TAGS = new Set(["SCRIPT", "STYLE", "SVG", "LINK", "META", "NOSCRIPT"]);

  NS.constants = {
    CONFIG,
    CANDIDATE_SELECTOR,
    OVERLAY_SELECTOR,
    CLOSE_KEYWORD_RE,
    MODAL_KEYWORD_RE,
    NON_CLOSE_WIDGET_RE,
    NON_CLOSE_ICON_RE,
    CLOSE_SYMBOL_SET,
    AMBIGUOUS_X_SET,
    CLOSE_WORD_SET,
    SHADOW_SKIP_TAGS
  };
})(window);
