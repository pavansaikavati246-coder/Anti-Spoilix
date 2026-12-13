export interface SiteAdapter {
  readonly name: string;
  matches(hostname: string): boolean;
  getTargetContainers(root: ParentNode): HTMLElement[];
  extractText(container: HTMLElement): string;
}
