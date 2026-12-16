import type { DetectionDecision } from "@anti-spoilix/shared";

export interface OverlayCallbacks {
  onReportIncorrect?: (decision: DetectionDecision) => void;
  onMarkSafe?: (decision: DetectionDecision) => void;
}

const SHIELD_PLAY_SVG = `
  <svg viewBox="0 0 64 64" width="38" height="38" fill="none" style="filter:drop-shadow(0 0 12px rgba(168,85,247,0.85))">
    <path d="M32 5L54 13V31C54 44.5 44.2 54.4 32 59C19.8 54.4 10 44.5 10 31V13L32 5Z" fill="#7C3AED" stroke="#C084FC" stroke-width="2.5"/>
    <path d="M26 22L43 32L26 42V22Z" fill="#FFFFFF"/>
  </svg>
`;

const EYE_OFF_SVG = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#7C3AED" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/>
    <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/>
    <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/>
    <line x1="2" x2="22" y1="2" y2="22"/>
  </svg>
`;

export function applySpoilerProtection(
  element: HTMLElement,
  decision: DetectionDecision,
  blurPx = 12,
  callbacks: OverlayCallbacks = {}
): void {
  if (element.dataset.spoilixProtected === "1") return;
  element.dataset.spoilixProtected = "1";

  const computedPos = window.getComputedStyle(element).position;
  if (computedPos === "static") {
    element.style.position = "relative";
  }

  const contentWrapper = document.createElement("span");
  contentWrapper.className = "anti-spoilix-blur-target";
  contentWrapper.style.cssText = `display:block;filter:blur(${blurPx}px);transition:filter 0.25s ease;user-select:none;`;

  while (element.firstChild) {
    contentWrapper.appendChild(element.firstChild);
  }
  element.appendChild(contentWrapper);

  const rehideBtn = document.createElement("button");
  rehideBtn.type = "button";
  rehideBtn.className = "anti-spoilix-rehide-chip";
  rehideBtn.textContent = "Keep Hidden";
  rehideBtn.style.cssText =
    "display:none;position:absolute;top:4px;right:4px;z-index:2147483641;cursor:pointer;border:1px solid #A855F7;background:rgba(15,20,40,0.92);color:#fff;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:600;";

  const host = document.createElement("div");
  host.className = "anti-spoilix-overlay-host";
  host.style.cssText =
    "position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:2147483640;pointer-events:auto;padding:8px;";

  const shadow = host.attachShadow({ mode: "open" });
  const fourTier = decision.four_tier_severity;
  const isMajor =
    decision.severity === "major_spoiler" ||
    fourTier === "heavy_spoiler" ||
    fourTier === "critical_spoiler" ||
    decision.protection_mode === "complete_movie_protection";

  const wrapper = document.createElement("div");
  if (isMajor) {
    // Panel 6: Major Spoiler Dark Cosmic Glass Card
    wrapper.style.cssText = [
      "background:radial-gradient(circle at top, rgba(124,58,237,0.28), rgba(11,16,32,0.96) 65%)",
      "backdrop-filter:blur(12px)",
      "border:1px solid rgba(168,85,247,0.5)",
      "border-radius:16px",
      "padding:16px 20px",
      "color:#ffffff",
      "font-family:Inter,system-ui,sans-serif",
      "text-align:center",
      "max-width:380px",
      "width:100%",
      "box-shadow:0 12px 32px rgba(0,0,0,0.55)",
      "display:flex",
      "flex-direction:column",
      "align-items:center",
      "gap:9px",
    ].join(";");
  } else {
    // Panel 2: Potential Spoiler Frosted Dashed-Violet Card
    wrapper.style.cssText = [
      "background:rgba(248,250,252,0.94)",
      "backdrop-filter:blur(10px)",
      "border:1.5px dashed #A855F7",
      "border-radius:14px",
      "padding:14px 18px",
      "color:#0F172A",
      "font-family:Inter,system-ui,sans-serif",
      "text-align:center",
      "max-width:380px",
      "width:100%",
      "box-shadow:0 8px 24px rgba(124,58,237,0.18)",
      "display:flex",
      "flex-direction:column",
      "align-items:center",
      "gap:8px",
    ].join(";");
  }

  const emblem = document.createElement("div");
  emblem.innerHTML = isMajor ? SHIELD_PLAY_SVG : EYE_OFF_SVG;

  const badgeRow = document.createElement("div");
  badgeRow.style.cssText = "display:flex;flex-wrap:wrap;gap:5px;justify-content:center;";

  const makeBadge = (text: string, bg: string, color: string, border: string) => {
    const pill = document.createElement("span");
    pill.textContent = text;
    pill.style.cssText = `font-size:10px;font-weight:800;letter-spacing:0.04em;padding:2px 8px;border-radius:999px;background:${bg};color:${color};border:1px solid ${border};`;
    return pill;
  };

  const src = decision.policy_source;
  if (src === "mandatory_global") {
    badgeRow.appendChild(makeBadge("MANDATORY GLOBAL", "rgba(225,29,72,0.2)", "#FDA4AF", "rgba(225,29,72,0.5)"));
  } else if (src === "global" || src === "global_blocklist") {
    badgeRow.appendChild(makeBadge("GLOBAL BLOCK", "rgba(245,158,11,0.2)", "#FCD34D", "rgba(245,158,11,0.45)"));
  } else if (src === "personal") {
    badgeRow.appendChild(makeBadge("PERSONAL BLOCK", "rgba(139,92,246,0.22)", "#DDD6FE", "rgba(139,92,246,0.5)"));
  } else {
    badgeRow.appendChild(makeBadge("AI / NLP GUARD", "rgba(6,182,212,0.18)", "#67E8F9", "rgba(6,182,212,0.45)"));
  }

  const modeBadgeText =
    decision.protection_mode === "complete_movie_protection" ? "COMPLETE PROTECTION" : "SPOILER-ONLY";
  badgeRow.appendChild(
    makeBadge(
      modeBadgeText,
      isMajor ? "rgba(124,58,237,0.25)" : "rgba(124,58,237,0.1)",
      isMajor ? "#E9D5FF" : "#5B21B6",
      "rgba(168,85,247,0.4)"
    )
  );

  const sevLabel =
    fourTier === "critical_spoiler"
      ? "CRITICAL"
      : fourTier === "heavy_spoiler"
      ? "HEAVY"
      : fourTier === "mild_spoiler"
      ? "MILD"
      : isMajor
      ? "MAJOR"
      : "POTENTIAL";
  badgeRow.appendChild(
    makeBadge(
      `${sevLabel} SPOILER`,
      isMajor ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.06)",
      isMajor ? "#E2E8F0" : "#334155",
      "rgba(148,163,184,0.35)"
    )
  );

  const titleEl = document.createElement("div");
  titleEl.textContent =
    decision.protection_mode === "complete_movie_protection" && decision.matched_title
      ? `${decision.matched_title} Protected!`
      : isMajor
      ? "Spoiler Content Hidden!"
      : "Potential Spoiler Detected!";
  titleEl.style.cssText = `font-weight:800;font-size:15px;letter-spacing:-0.01em;color:${
    isMajor ? "#FFFFFF" : "#0F172A"
  };`;

  const subtitleEl = document.createElement("div");
  const titleHint = decision.matched_title ? `${decision.matched_title} • ` : "";
  const categoryLabel = decision.category.replace(/_/g, " ");
  const modeLabel = decision.mode === "local_fallback" ? "Local Fallback" : "Context AI";
  subtitleEl.textContent =
    decision.protection_mode === "complete_movie_protection"
      ? `Complete Movie Protection blocked related post/media (${titleHint}${Math.round(
          decision.confidence * 100
        )}% • ${modeLabel}).`
      : isMajor
      ? `This content may reveal a major plot detail (${titleHint}${categoryLabel}, ${Math.round(
          decision.confidence * 100
        )}% • ${modeLabel}). Do you want to view it?`
      : `This content may contain a storyline spoiler (${titleHint}${categoryLabel}, ${Math.round(
          decision.confidence * 100
        )}% • ${modeLabel}).`;
  subtitleEl.style.cssText = `font-size:13px;line-height:1.45;color:${
    isMajor ? "#CBD5E1" : "#475569"
  };`;

  const btnStack = document.createElement("div");
  btnStack.style.cssText = "display:flex;flex-direction:column;gap:7px;width:100%;margin-top:4px;";

  const revealBtn = document.createElement("button");
  revealBtn.type = "button";
  revealBtn.textContent = isMajor ? "Reveal Anyway" : "Reveal Spoiler";
  revealBtn.style.cssText =
    "width:100%;cursor:pointer;border:none;background:linear-gradient(90deg,#7C3AED,#9333EA);color:#FFFFFF;padding:9px 14px;border-radius:10px;font-size:13px;font-weight:700;box-shadow:0 4px 12px rgba(124,58,237,0.35);";

  const keepBtn = document.createElement("button");
  keepBtn.type = "button";
  keepBtn.textContent = isMajor ? "Keep It Hidden" : "Keep Protected";
  keepBtn.style.cssText = isMajor
    ? "width:100%;cursor:pointer;border:1px solid #303451;background:rgba(21,26,46,0.9);color:#E2E8F0;padding:8px 14px;border-radius:10px;font-size:13px;font-weight:600;"
    : "width:100%;cursor:pointer;border:1px solid #C4B5FD;background:#FFFFFF;color:#5B21B6;padding:8px 14px;border-radius:10px;font-size:13px;font-weight:600;";

  const secondaryRow = document.createElement("div");
  secondaryRow.style.cssText = "display:flex;gap:14px;justify-content:center;margin-top:4px;";

  const mkLink = (label: string) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.style.cssText = `cursor:pointer;border:none;background:transparent;padding:0;font-size:12px;text-decoration:underline;color:${
      isMajor ? "#94A3B8" : "#64748B"
    };`;
    return b;
  };

  const safeBtn = mkLink("Mark Safe");
  const reportBtn = mkLink("Report Incorrect");

  revealBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    contentWrapper.style.filter = "none";
    contentWrapper.style.userSelect = "auto";
    host.style.display = "none";
    rehideBtn.style.display = "inline-block";
  });

  keepBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    contentWrapper.style.filter = `blur(${blurPx}px)`;
    contentWrapper.style.userSelect = "none";
  });

  rehideBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    contentWrapper.style.filter = `blur(${blurPx}px)`;
    contentWrapper.style.userSelect = "none";
    rehideBtn.style.display = "none";
    host.style.display = "flex";
  });

  safeBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    contentWrapper.style.filter = "none";
    contentWrapper.style.userSelect = "auto";
    host.remove();
    rehideBtn.remove();
    element.dataset.spoilixProtected = "safe";
    callbacks.onMarkSafe?.(decision);
  });

  reportBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    reportBtn.textContent = "Reported";
    reportBtn.disabled = true;
    callbacks.onReportIncorrect?.(decision);
  });

  btnStack.appendChild(revealBtn);
  btnStack.appendChild(keepBtn);
  secondaryRow.appendChild(safeBtn);
  secondaryRow.appendChild(reportBtn);

  wrapper.appendChild(emblem);
  wrapper.appendChild(badgeRow);
  wrapper.appendChild(titleEl);
  wrapper.appendChild(subtitleEl);
  wrapper.appendChild(btnStack);
  wrapper.appendChild(secondaryRow);
  shadow.appendChild(wrapper);

  element.appendChild(host);
  element.appendChild(rehideBtn);
}

export function applyWebsiteBlockOverlay(
  domain: string,
  mandatoryLocked: boolean
): void {
  if (document.getElementById("anti-spoilix-site-block-host")) return;
  const host = document.createElement("div");
  host.id = "anti-spoilix-site-block-host";
  host.className = "anti-spoilix-overlay-host";
  host.style.cssText =
    "position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;background:rgba(7,10,24,0.96);backdrop-filter:blur(18px);padding:24px;";

  const shadow = host.attachShadow({ mode: "open" });
  const card = document.createElement("div");
  card.style.cssText =
    "max-width:440px;width:100%;background:#10152B;border:1px solid rgba(168,85,247,0.45);border-radius:18px;padding:26px;color:#fff;font-family:Inter,system-ui,sans-serif;text-align:center;box-shadow:0 24px 64px rgba(0,0,0,0.65);display:flex;flex-direction:column;align-items:center;gap:12px;";

  const icon = document.createElement("div");
  icon.innerHTML = SHIELD_PLAY_SVG;

  const badge = document.createElement("span");
  badge.textContent = mandatoryLocked ? "MANDATORY GLOBAL WEBSITE BLOCK" : "WEBSITE PROTECTION ACTIVE";
  badge.style.cssText =
    "font-size:11px;font-weight:800;letter-spacing:0.06em;padding:3px 10px;border-radius:999px;background:rgba(225,29,72,0.22);color:#FDA4AF;border:1px solid rgba(225,29,72,0.45);";

  const heading = document.createElement("h2");
  heading.textContent = `Blocked: ${domain}`;
  heading.style.cssText = "margin:0;font-size:20px;font-weight:800;";

  const desc = document.createElement("p");
  desc.textContent = mandatoryLocked
    ? "Anti-Spoilix website-level protection is enforced globally on this domain to prevent spoiler exposure."
    : "Anti-Spoilix website-level blocking is active for this configured domain under your policy settings.";
  desc.style.cssText = "margin:0;font-size:14px;line-height:1.5;color:#CBD5E1;";

  card.appendChild(icon);
  card.appendChild(badge);
  card.appendChild(heading);
  card.appendChild(desc);

  if (!mandatoryLocked) {
    const proceedBtn = document.createElement("button");
    proceedBtn.type = "button";
    proceedBtn.textContent = "Reveal Site For This Tab";
    proceedBtn.style.cssText =
      "width:100%;margin-top:6px;cursor:pointer;border:1px solid #334155;background:#1E293B;color:#E2E8F0;padding:10px 16px;border-radius:10px;font-size:13px;font-weight:700;";
    proceedBtn.addEventListener("click", () => host.remove());
    card.appendChild(proceedBtn);
  }

  shadow.appendChild(card);
  document.documentElement.appendChild(host);
}
