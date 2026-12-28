import type { DetectionDecision } from "@anti-spoilix/shared";
import {
  applyUniversalProtection,
  restoreAllProtections,
  type OverlayCallbacks,
} from "./protection-engine";

export type { OverlayCallbacks };
export { restoreAllProtections };

const SHIELD_PLAY_SVG = `
  <svg viewBox="0 0 64 64" width="38" height="38" fill="none" style="filter:drop-shadow(0 0 12px rgba(168,85,247,0.85))">
    <path d="M32 5L54 13V31C54 44.5 44.2 54.4 32 59C19.8 54.4 10 44.5 10 31V13L32 5Z" fill="#7C3AED" stroke="#C084FC" stroke-width="2.5"/>
    <path d="M26 22L43 32L26 42V22Z" fill="#FFFFFF"/>
  </svg>
`;

export function applySpoilerProtection(
  element: HTMLElement,
  decision: DetectionDecision,
  blurPx = 12,
  callbacks: OverlayCallbacks = {}
): void {
  applyUniversalProtection(element, decision, blurPx, callbacks);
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
