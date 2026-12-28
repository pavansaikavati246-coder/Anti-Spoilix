export class DebouncedDomObserver {
  private observer: MutationObserver | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;

  constructor(
    private readonly onMutationBatch: () => void,
    private readonly debounceMs = 260
  ) {}

  start(target: Node = document.body): void {
    this.stop();
    if (!target) return;
    this.running = true;
    this.observer = new MutationObserver((mutations) => {
      if (!this.running || document.hidden) return;
      const hasRelevantMutation = mutations.some((m) => {
        if (m.type === "attributes") {
          const el = m.target as HTMLElement;
          return (
            !el.closest?.(".anti-spoilix-overlay-host") &&
            !el.classList?.contains("anti-spoilix-rehide-chip")
          );
        }
        return Array.from(m.addedNodes).some((n) => {
          if (n.nodeType !== Node.ELEMENT_NODE) return false;
          const el = n as HTMLElement;
          return (
            !el.classList?.contains("anti-spoilix-overlay-host") &&
            !el.classList?.contains("anti-spoilix-rehide-chip") &&
            el.id !== "anti-spoilix-universal-styles"
          );
        });
      });
      if (!hasRelevantMutation) return;
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        if (this.running && !document.hidden) {
          this.onMutationBatch();
        }
      }, this.debounceMs);
    });

    this.observer.observe(target, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["src", "alt", "aria-label"],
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

export class NavigationMonitor {
  private lastUrl = "";
  private intervalId: ReturnType<typeof setInterval> | null = null;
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
      setTimeout(this.checkUrl, 50);
    };
    history.replaceState = (...args) => {
      this.origReplaceState?.(...args);
      setTimeout(this.checkUrl, 50);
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
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private checkUrl = (): void => {
    if (window.location.href !== this.lastUrl) {
      this.lastUrl = window.location.href;
      this.onNavigate(this.lastUrl);
    }
  };
}
