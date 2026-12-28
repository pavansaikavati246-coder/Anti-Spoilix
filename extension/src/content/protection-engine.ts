import type { DetectionDecision, ProtectionLevel } from "@anti-spoilix/shared";

export interface OverlayCallbacks {
  onReportIncorrect?: (decision: DetectionDecision) => void;
  onMarkSafe?: (decision: DetectionDecision) => void;
  onAllowlistSite?: (decision: DetectionDecision) => void;
}

const STYLE_ELEMENT_ID = "anti-spoilix-universal-styles";

const LEVEL_STYLES: Record<
  ProtectionLevel,
  {
    label: string;
    ring: string;
    pillBg: string;
    pillText: string;
    pillBorder: string;
    blurFloor: number;
  }
> = {
  MILD: {
    label: "MILD SPOILER",
    ring: "rgba(234, 179, 8, 0.78)",
    pillBg: "rgba(234, 179, 8, 0.22)",
    pillText: "#FDE047",
    pillBorder: "rgba(234, 179, 8, 0.6)",
    blurFloor: 8,
  },
  MODERATE: {
    label: "MODERATE SPOILER",
    ring: "rgba(249, 115, 22, 0.85)",
    pillBg: "rgba(249, 115, 22, 0.22)",
    pillText: "#FDBA74",
    pillBorder: "rgba(249, 115, 22, 0.65)",
    blurFloor: 14,
  },
  HEAVY: {
    label: "HEAVY SPOILER",
    ring: "rgba(239, 68, 68, 0.9)",
    pillBg: "rgba(239, 68, 68, 0.24)",
    pillText: "#FCA5A5",
    pillBorder: "rgba(239, 68, 68, 0.7)",
    blurFloor: 22,
  },
};

const SHIELD_PLAY_SVG = `
  <svg viewBox="0 0 64 64" width="32" height="32" fill="none" style="filter:drop-shadow(0 0 10px rgba(168,85,247,0.8))">
    <path d="M32 5L54 13V31C54 44.5 44.2 54.4 32 59C19.8 54.4 10 44.5 10 31V13L32 5Z" fill="#7C3AED" stroke="#C084FC" stroke-width="2.5"/>
    <path d="M26 22L43 32L26 42V22Z" fill="#FFFFFF"/>
  </svg>
`;

export function resolveProtectionLevel(decision: DetectionDecision): ProtectionLevel {
  if (decision.protection_level) return decision.protection_level;
  const ft = decision.four_tier_severity;
  if (ft === "critical_spoiler" || decision.protection_mode === "complete_movie_protection") {
    return "HEAVY";
  }
  if (ft === "heavy_spoiler" || decision.severity === "major_spoiler") {
    return decision.confidence >= 0.85 ? "HEAVY" : "MODERATE";
  }
  if (ft === "mild_spoiler" || decision.severity === "potential_spoiler") {
    return decision.confidence >= 0.7 ? "MODERATE" : "MILD";
  }
  return "MILD";
}

function ensureUniversalStylesheet(): void {
  if (document.getElementById(STYLE_ELEMENT_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ELEMENT_ID;
  style.textContent = `
    [data-spoilix-protected="1"] {
      outline: 2px solid var(--spoilix-ring, rgba(249,115,22,0.8)) !important;
      outline-offset: -2px !important;
      border-radius: 12px !important;
    }
    [data-spoilix-protected="1"] > *:not(.anti-spoilix-overlay-host):not(.anti-spoilix-rehide-chip) {
      filter: blur(var(--spoilix-blur, 14px)) !important;
      user-select: none !important;
      pointer-events: none !important;
      transition: filter 0.2s ease !important;
    }
    [data-spoilix-protected="revealed"] > *:not(.anti-spoilix-overlay-host):not(.anti-spoilix-rehide-chip) {
      filter: none !important;
      user-select: auto !important;
      pointer-events: auto !important;
    }
  `;
  (document.head || document.documentElement).appendChild(style);
}

/**
 * Applies non-destructive, 100% reversible spoiler protection over a card/thumbnail/post.
 * Never reparents Polymer/React children so YouTube thumbnails and Instagram Reels stay intact.
 */
export function applyUniversalProtection(
  element: HTMLElement,
  decision: DetectionDecision,
  configuredBlurPx = 14,
  callbacks: OverlayCallbacks = {}
): void {
  if (element.dataset.spoilixProtected === "1" || element.dataset.spoilixProtected === "safe") {
    return;
  }

  ensureUniversalStylesheet();
  const level = resolveProtectionLevel(decision);
  const styleSpec = LEVEL_STYLES[level];
  const effectiveBlur = Math.max(configuredBlurPx, styleSpec.blurFloor);

  // Save pre-existing inline attributes so restoreAllProtections() reverses every mutation cleanly
  element.dataset.spoilixPrevPos = element.style.position || "";
  element.dataset.spoilixPrevMinHeight = element.style.minHeight || "";
  element.dataset.spoilixPrevDisplay = element.style.display || "";

  const computed = window.getComputedStyle(element);
  if (computed.position === "static") {
    element.style.position = "relative";
  }
  if (computed.display === "inline") {
    element.style.display = "block";
  }

  const rect = element.getBoundingClientRect();
  const isCompact = rect.height > 0 && rect.height < 165;
  if (rect.height > 0 && rect.height < 90) {
    element.style.minHeight = "92px";
  }

  element.style.setProperty("--spoilix-blur", `${effectiveBlur}px`);
  element.style.setProperty("--spoilix-ring", styleSpec.ring);
  element.dataset.spoilixProtected = "1";
  element.dataset.spoilixLevel = level;

  const rehideBtn = document.createElement("button");
  rehideBtn.type = "button";
  rehideBtn.className = "anti-spoilix-rehide-chip";
  rehideBtn.textContent = "Keep Protected";
  rehideBtn.style.cssText =
    "display:none;position:absolute;top:6px;right:6px;z-index:2147483641;cursor:pointer;border:1px solid #A855F7;background:rgba(11,16,32,0.94);color:#fff;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;";

  const host = document.createElement("div");
  host.className = "anti-spoilix-overlay-host";
  host.style.cssText =
    "position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:2147483640;pointer-events:auto;padding:8px;background:rgba(9,13,28,0.48);border-radius:12px;";

  const shadow = host.attachShadow({ mode: "open" });
  const card = document.createElement("div");
  card.style.cssText = [
    "background:radial-gradient(circle at top, rgba(124,58,237,0.32), rgba(11,16,32,0.96) 68%)",
    "backdrop-filter:blur(10px)",
    `border:1.5px solid ${styleSpec.ring}`,
    "border-radius:14px",
    isCompact ? "padding:8px 12px" : "padding:14px 16px",
    "color:#ffffff",
    "font-family:Inter,system-ui,sans-serif",
    "text-align:center",
    "max-width:360px",
    "width:100%",
    "box-shadow:0 10px 28px rgba(0,0,0,0.58)",
    "display:flex",
    "flex-direction:column",
    "align-items:center",
    isCompact ? "gap:5px" : "gap:8px",
  ].join(";");

  const badgeRow = document.createElement("div");
  badgeRow.style.cssText = "display:flex;flex-wrap:wrap;gap:4px;justify-content:center;";

  const makeBadge = (text: string, bg: string, color: string, border: string) => {
    const pill = document.createElement("span");
    pill.textContent = text;
    pill.style.cssText = `font-size:10px;font-weight:800;letter-spacing:0.04em;padding:2px 7px;border-radius:999px;background:${bg};color:${color};border:1px solid ${border};`;
    return pill;
  };

  // Protection Level indicator: Yellow (MILD), Orange (MODERATE), Red (HEAVY)
  badgeRow.appendChild(
    makeBadge(styleSpec.label, styleSpec.pillBg, styleSpec.pillText, styleSpec.pillBorder)
  );

  const src = decision.policy_source;
  if (src === "mandatory_global") {
    badgeRow.appendChild(makeBadge("MANDATORY GLOBAL", "rgba(225,29,72,0.22)", "#FDA4AF", "rgba(225,29,72,0.5)"));
  } else if (src === "global" || src === "global_blocklist") {
    badgeRow.appendChild(makeBadge("GLOBAL BLOCK", "rgba(245,158,11,0.22)", "#FCD34D", "rgba(245,158,11,0.45)"));
  } else if (src === "personal") {
    badgeRow.appendChild(makeBadge("PERSONAL BLOCK", "rgba(139,92,246,0.25)", "#DDD6FE", "rgba(139,92,246,0.5)"));
  } else {
    badgeRow.appendChild(makeBadge("AI / NLP GUARD", "rgba(6,182,212,0.2)", "#67E8F9", "rgba(6,182,212,0.45)"));
  }

  if (decision.protection_mode === "complete_movie_protection") {
    badgeRow.appendChild(
      makeBadge("COMPLETE PROTECTION", "rgba(124,58,237,0.25)", "#E9D5FF", "rgba(168,85,247,0.45)")
    );
  }

  if (!isCompact) {
    const emblem = document.createElement("div");
    emblem.innerHTML = SHIELD_PLAY_SVG;
    card.appendChild(emblem);
  }

  const titleEl = document.createElement("div");
  titleEl.textContent = decision.matched_title
    ? `${decision.matched_title} Protected`
    : "Spoiler Content Hidden";
  titleEl.style.cssText = `font-weight:800;font-size:${isCompact ? "13px" : "15px"};color:#FFFFFF;`;

  const subtitleEl = document.createElement("div");
  const modeLabel = decision.mode === "local_fallback" ? "Local AI" : "Context AI";
  subtitleEl.textContent = `${decision.category.replace(/_/g, " ")} • ${Math.round(
    decision.confidence * 100
  )}% • ${modeLabel}`;
  subtitleEl.style.cssText = "font-size:11.5px;line-height:1.35;color:#CBD5E1;";

  const btnRow = document.createElement("div");
  btnRow.style.cssText = isCompact
    ? "display:flex;gap:6px;width:100%;"
    : "display:flex;flex-direction:column;gap:6px;width:100%;margin-top:2px;";

  const revealBtn = document.createElement("button");
  revealBtn.type = "button";
  revealBtn.textContent = isCompact ? "Reveal Once" : "Reveal Once";
  revealBtn.style.cssText =
    "flex:1;cursor:pointer;border:none;background:linear-gradient(90deg,#7C3AED,#9333EA);color:#FFFFFF;padding:7px 12px;border-radius:9px;font-size:12px;font-weight:700;";

  const keepBtn = document.createElement("button");
  keepBtn.type = "button";
  keepBtn.textContent = isCompact ? "Keep" : "Keep Hidden";
  keepBtn.style.cssText =
    "flex:1;cursor:pointer;border:1px solid #303451;background:rgba(21,26,46,0.9);color:#E2E8F0;padding:7px 10px;border-radius:9px;font-size:12px;font-weight:600;";

  const actionsRow = document.createElement("div");
  actionsRow.style.cssText = "display:flex;gap:12px;justify-content:center;flex-wrap:wrap;";

  const mkLink = (label: string) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.style.cssText =
      "cursor:pointer;border:none;background:transparent;padding:0;font-size:11px;text-decoration:underline;color:#94A3B8;";
    return b;
  };

  const safeBtn = mkLink("Always Allow");
  const allowSiteBtn = mkLink("Allowlist Site");
  const reportBtn = mkLink("Report Incorrect");

  revealBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    element.dataset.spoilixProtected = "revealed";
    host.style.display = "none";
    rehideBtn.style.display = "inline-block";
  });

  keepBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    element.dataset.spoilixProtected = "1";
  });

  rehideBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    element.dataset.spoilixProtected = "1";
    rehideBtn.style.display = "none";
    host.style.display = "flex";
  });

  safeBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    clearSingleProtection(element, "safe");
    callbacks.onMarkSafe?.(decision);
  });

  allowSiteBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    restoreAllProtections();
    callbacks.onAllowlistSite?.(decision);
  });

  reportBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    reportBtn.textContent = "Reported";
    reportBtn.disabled = true;
    callbacks.onReportIncorrect?.(decision);
  });

  btnRow.appendChild(revealBtn);
  btnRow.appendChild(keepBtn);
  actionsRow.appendChild(safeBtn);
  actionsRow.appendChild(allowSiteBtn);
  actionsRow.appendChild(reportBtn);

  card.appendChild(badgeRow);
  card.appendChild(titleEl);
  card.appendChild(subtitleEl);
  card.appendChild(btnRow);
  card.appendChild(actionsRow);
  shadow.appendChild(card);

  element.appendChild(host);
  element.appendChild(rehideBtn);
}

function clearSingleProtection(el: HTMLElement, nextState: "none" | "safe"): void {
  el.querySelectorAll(":scope > .anti-spoilix-overlay-host, :scope > .anti-spoilix-rehide-chip").forEach(
    (node) => node.remove()
  );
  if (nextState === "safe") {
    el.dataset.spoilixProtected = "safe";
  } else {
    delete el.dataset.spoilixProtected;
  }
  delete el.dataset.spoilixLevel;
  el.style.removeProperty("--spoilix-blur");
  el.style.removeProperty("--spoilix-ring");

  if (el.dataset.spoilixPrevPos !== undefined) {
    el.style.position = el.dataset.spoilixPrevPos;
    delete el.dataset.spoilixPrevPos;
  }
  if (el.dataset.spoilixPrevMinHeight !== undefined) {
    el.style.minHeight = el.dataset.spoilixPrevMinHeight;
    delete el.dataset.spoilixPrevMinHeight;
  }
  if (el.dataset.spoilixPrevDisplay !== undefined) {
    el.style.display = el.dataset.spoilixPrevDisplay;
    delete el.dataset.spoilixPrevDisplay;
  }
}

/**
 * Restores 100% original DOM state across the entire document when Shield or Platform turns OFF.
 */
export function restoreAllProtections(): void {
  document.getElementById("anti-spoilix-site-block-host")?.remove();
  document
    .querySelectorAll<HTMLElement>("[data-spoilix-protected]")
    .forEach((el) => clearSingleProtection(el, "none"));
  document.querySelectorAll<HTMLElement>("[data-spoilix-tracked]").forEach((el) => {
    delete el.dataset.spoilixTracked;
  });
}
