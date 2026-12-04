export interface PlatformAdapter {
  notify(title: string, body: string): Promise<void>;
  setWindowTitle(text: string): Promise<void>;
  exportData(filename: string, content: string): Promise<void>;
  isDesktop(): boolean;
}
