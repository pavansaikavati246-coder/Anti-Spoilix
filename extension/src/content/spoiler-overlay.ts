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
  const isMajor = decision.severity === "major_spoiler";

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

  const titleEl = document.createElement("div");
  titleEl.textContent = isMajor ? "Spoiler Content Hidden!" : "Potential Spoiler Detected!";
  titleEl.style.cssText = `font-weight:800;font-size:15px;letter-spacing:-0.01em;color:${
    isMajor ? "#FFFFFF" : "#0F172A"
  };`;

  const subtitleEl = document.createElement("div");
  const titleHint = decision.matched_title ? `${decision.matched_title} • ` : "";
  const categoryLabel = decision.category.replace(/_/g, " ");
  const modeLabel = decision.mode === "local_fallback" ? "Local Fallback" : "Context AI";
  // Untrusted text values assigned strictly via textContent (XSS-safe)
  subtitleEl.textContent = isMajor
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
  wrapper.appendChild(titleEl);
  wrapper.appendChild(subtitleEl);
  wrapper.appendChild(btnStack);
  wrapper.appendChild(secondaryRow);
  shadow.appendChild(wrapper);

  element.appendChild(host);
  element.appendChild(rehideBtn);
}
