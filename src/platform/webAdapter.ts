import type { PlatformAdapter } from './adapter';

export class WebAdapter implements PlatformAdapter {
  async notify(title: string, body: string): Promise<void> {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission === 'granted') {
      new Notification(title, { body });
    } else if (Notification.permission === 'default') {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        new Notification(title, { body });
      }
    }
  }

  async setWindowTitle(text: string): Promise<void> {
    if (typeof document !== 'undefined') {
      document.title = text;
    }
  }

  async exportData(filename: string, content: string): Promise<void> {
    if (typeof document === 'undefined') return;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  isDesktop(): boolean {
    return false;
  }
}

export const webAdapter = new WebAdapter();
