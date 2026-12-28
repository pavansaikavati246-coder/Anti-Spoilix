export class DebouncedDomObserver {
  private observer: MutationObserver | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;

  constructor(
    private readonly onMutationBatch: (roots?: HTMLElement[]) => void,
    private readonly debounceMs = 240
  ) {}

  start(target: Node = document.body): void {
    this.stop();
    if (!target) return;
    this.running = true;
    const mutatedRoots = new Set<HTMLElement>();

    this.observer = new MutationObserver((mutations) => {
      if (typeof chrome !== "undefined" && chrome.runtime && !chrome.runtime.id) {
        this.stop();
        return;
      }
      if (!this.running || document.hidden) return;
      let hasRelevantMutation = false;

      for (const m of mutations) {
        if (m.type === "attributes") {
          const el = m.target as HTMLElement;
          if (
            !el.closest?.(".anti-spoilix-overlay-host") &&
            !el.classList?.contains("anti-spoilix-rehide-chip") &&
            !el.hasAttribute?.("data-spoilix-protected")
          ) {
            hasRelevantMutation = true;
            if (el.parentElement) mutatedRoots.add(el.parentElement);
          }
          continue;
        }
        for (const n of Array.from(m.addedNodes)) {
          if (n.nodeType !== Node.ELEMENT_NODE) continue;
          const el = n as HTMLElement;
          if (
            !el.classList?.contains("anti-spoilix-overlay-host") &&
            !el.classList?.contains("anti-spoilix-rehide-chip") &&
            el.id !== "anti-spoilix-universal-styles"
          ) {
            hasRelevantMutation = true;
            mutatedRoots.add(el);
          }
        }
      }

      if (!hasRelevantMutation) return;
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        if (typeof chrome !== "undefined" && chrome.runtime && !chrome.runtime.id) {
          this.stop();
          return;
        }
        const snapshot = Array.from(mutatedRoots);
        mutatedRoots.clear();
        if (this.running && !document.hidden) {
          this.onMutationBatch(snapshot);
        }
      }, this.debounceMs);
    });

    this.observer.observe(target, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["src", "data-src", "data-lazy-src", "alt", "aria-label"],
    });
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.observer?.disconnect();
    this.observer = null;
  }
}

/**
 * Visibility-aware IntersectionObserver for lazy-loaded images & newly revealed scroll containers.
 */
export class VisibilityMonitor {
  private io: IntersectionObserver | null = null;
  private observed = new WeakSet<Element>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly onVisibleContent: () => void) {}

  start(): void {
    this.stop();
    if (typeof IntersectionObserver === "undefined") return;
    this.io = new IntersectionObserver(
      (entries) => {
        const anyEntered = entries.some((e) => e.isIntersecting);
        if (!anyEntered) return;
        for (const e of entries) {
          if (e.isIntersecting) {
            this.io?.unobserve(e.target);
          }
        }
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => this.onVisibleContent(), 140);
      },
      { rootMargin: "200px 0px" }
    );
  }

  observeLazyImages(root: ParentNode = document): void {
    if (!this.io) return;
    root
      .querySelectorAll("img[data-src], img[data-lazy-src], img[loading='lazy']")
      .forEach((img) => {
        if (!this.observed.has(img)) {
          this.observed.add(img);
          this.io?.observe(img);
        }
      });
  }

  stop(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.io?.disconnect();
    this.io = null;
    this.observed = new WeakSet<Element>();
  }
}

export class NavigationMonitor {
  private lastUrl = "";
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private pushStateTimer: ReturnType<typeof setTimeout> | null = null;
  private replaceStateTimer: ReturnType<typeof setTimeout> | null = null;
  private origPushState: History["pushState"] | null = null;
  private origReplaceState: History["replaceState"] | null = null;

  constructor(private readonly onNavigate: (newUrl: string) => void) {}

  start(): void {
    this.stop();
    this.lastUrl = window.location.href;
    window.addEventListener("popstate", this.checkUrl);
    window.addEventListener("yt-navigate-finish", this.checkUrl);
    window.addEventListener("yt-page-data-updated", this.checkUrl);

    this.origPushState = history.pushState.bind(history);
    this.origReplaceState = history.replaceState.bind(history);
    history.pushState = (...args) => {
      this.origPushState?.(...args);
      if (this.pushStateTimer) clearTimeout(this.pushStateTimer);
      this.pushStateTimer = setTimeout(this.checkUrl, 50);
    };
    history.replaceState = (...args) => {
      this.origReplaceState?.(...args);
      if (this.replaceStateTimer) clearTimeout(this.replaceStateTimer);
      this.replaceStateTimer = setTimeout(this.checkUrl, 50);
    };

    this.intervalId = setInterval(this.checkUrl, 1000);
  }

  stop(): void {
    window.removeEventListener("popstate", this.checkUrl);
    window.removeEventListener("yt-navigate-finish", this.checkUrl);
    window.removeEventListener("yt-page-data-updated", this.checkUrl);
    if (this.origPushState) {
      history.pushState = this.origPushState;
      this.origPushState = null;
    }
    if (this.origReplaceState) {
      history.replaceState = this.origReplaceState;
      this.origReplaceState = null;
    }
    if (this.pushStateTimer) {
      clearTimeout(this.pushStateTimer);
      this.pushStateTimer = null;
    }
    if (this.replaceStateTimer) {
      clearTimeout(this.replaceStateTimer);
      this.replaceStateTimer = null;
    }
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private checkUrl = (): void => {
    if (typeof chrome !== "undefined" && chrome.runtime && !chrome.runtime.id) {
      this.stop();
      return;
    }
    if (window.location.href !== this.lastUrl) {
      this.lastUrl = window.location.href;
      this.onNavigate(this.lastUrl);
    }
  };
}
