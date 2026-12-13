export class DebouncedDomObserver {
  private observer: MutationObserver | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly onMutationBatch: () => void,
    private readonly debounceMs = 300
  ) {}

  start(target: Node = document.body): void {
    this.stop();
    if (!target) return;
    this.observer = new MutationObserver((mutations) => {
      const hasRelevantNodes = mutations.some((m) =>
        Array.from(m.addedNodes).some((n) => {
          if (n.nodeType !== Node.ELEMENT_NODE) return false;
          const el = n as HTMLElement;
          return (
            !el.classList?.contains("anti-spoilix-overlay-host") &&
            !el.classList?.contains("anti-spoilix-blur-target") &&
            !el.classList?.contains("anti-spoilix-rehide-chip")
          );
        })
      );
      if (!hasRelevantNodes) return;
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => this.onMutationBatch(), this.debounceMs);
    });
    this.observer.observe(target, { childList: true, subtree: true });
  }

  stop(): void {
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

  constructor(private readonly onNavigate: (newUrl: string) => void) {}

  start(): void {
    this.lastUrl = window.location.href;
    window.addEventListener("popstate", this.checkUrl);
    this.intervalId = setInterval(this.checkUrl, 1200);
  }

  stop(): void {
    window.removeEventListener("popstate", this.checkUrl);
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
