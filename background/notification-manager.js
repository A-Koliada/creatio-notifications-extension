import { settingsStore } from '../storage/settings-store.js';
import { logger } from '../utils/logger.js';

class NotificationManager {
  constructor() {
    this.systemNotificationRegistry = new Map(); // chromeNotificationId -> payload
    this.popupWindows = new Map(); // payloadId -> windowId
    this.activeNotificationWindows = new Map(); // notificationId -> windowId

    if (chrome?.windows?.onRemoved) {
      chrome.windows.onRemoved.addListener((windowId) => {
        // Cleanup popupWindows
        for (const [payloadId, trackedId] of this.popupWindows.entries()) {
          if (trackedId === windowId) {
            this.popupWindows.delete(payloadId);
            break;
          }
        }
        // Cleanup activeNotificationWindows
        for (const [notifId, trackedId] of this.activeNotificationWindows.entries()) {
          if (trackedId === windowId) {
            this.activeNotificationWindows.delete(notifId);
            break;
          }
        }
      });
    }
  }

  async showNotification(notification) {
    const settings = await settingsStore.getAll();
    const mode = settings.deliveryMode || 'miniWindow';

    if (mode === 'systemNotification') {
      return this.showSystemNotification(notification, settings);
    }

    return this.openMiniWindow(notification, settings);
  }

  async showSystemNotification(notification, settings = null) {
    if (!notification) throw new Error('Notification payload missing');

    const payloadId = notification.Id || notification.id;
    if (!payloadId) throw new Error('Notification id missing');

    const iconUrl = chrome.runtime.getURL('assets/icons/icon-128.png');
    const title = notification.DnTitle || 'Creatio Notification';
    const message = notification.DnMessage || '';
    const typeLabel = this.getNotificationTypeLabel(notification.DnNotificationTypeId, settings);

    const chromeNotificationId = `creatio-${payloadId}`;
    const requireInteraction = !settings?.notificationTimeout || settings.notificationTimeout === 0;

    this.systemNotificationRegistry.set(chromeNotificationId, {
      payloadId,
      typeId: notification.DnNotificationTypeId
    });

    await chrome.notifications.create(chromeNotificationId, {
      type: 'basic',
      iconUrl,
      title,
      message,
      contextMessage: typeLabel,
      priority: 2,
      requireInteraction,
      buttons: [
        { title: 'Open in Creatio' },
        { title: 'Mark as read' }
      ]
    });

    return chromeNotificationId;
  }

  async openMiniWindow(notification, settings = null) {
    const payloadId = notification.Id || notification.id;
    if (!payloadId) throw new Error('Notification id missing');

    const width = 360;
    const height = 240;
    const gap = 12;
    const idx = this.popupWindows.size;
    const left = 50;
    const top = 50 + idx * (height + gap);

    const params = new URLSearchParams({
      id: payloadId,
      title: notification.DnTitle || notification.title || 'Creatio Notification',
      message: notification.DnMessage || notification.message || '',
      type: notification.DnNotificationTypeId || '',
      typeEmoji: this.getTypeEmoji(notification.DnNotificationTypeId),
      typeColor: this.getTypeColor(notification.DnNotificationTypeId, settings),
      createdOn: notification.CreatedOn || new Date().toISOString(),
      sourceUrl: notification.DnSourceUrl || '',
      isVisa: String(Boolean(notification.VisaOptions)),
      visaOptions: JSON.stringify(notification.VisaOptions || []),
      autoCloseTimeout: String(settings?.notificationTimeout || 0),
      currentShowCount: '0',
      repeatCount: settings?.repeatCount === Infinity ? 'Infinity' : String(settings?.repeatCount ?? 3)
    });

    const url = chrome.runtime.getURL(`pages/notification-popup.html?${params.toString()}`);

    // Anti-spam: check if window for this ID already exists
    if (this.activeNotificationWindows.has(payloadId)) {
      const oldWindowId = this.activeNotificationWindows.get(payloadId);
      try {
        await chrome.windows.remove(oldWindowId);
        logger.debug('[NotificationManager] Closed existing window for notification:', payloadId);
      } catch (err) {
        /* ignore - might be already closed */
      }
    }

    const windowInfo = await chrome.windows.create({
      url,
      type: 'popup',
      width,
      height,
      left,
      top,
      focused: true
    });

    if (windowInfo?.id) {
      this.popupWindows.set(payloadId, windowInfo.id);
      this.activeNotificationWindows.set(payloadId, windowInfo.id);
    }

    return windowInfo?.id;
  }

  async closeNotification(payloadId) {
    // Close popup window if open
    if (this.popupWindows.has(payloadId)) {
      const windowId = this.popupWindows.get(payloadId);
      this.popupWindows.delete(payloadId);
      try {
        await chrome.windows.remove(windowId);
      } catch {
        /* ignore */
      }
    }

    // Close system notification if present
    for (const [chromeNotificationId, info] of this.systemNotificationRegistry.entries()) {
      if (info.payloadId === payloadId) {
        this.systemNotificationRegistry.delete(chromeNotificationId);
        await chrome.notifications.clear(chromeNotificationId);
      }
    }
  }

  consumeSystemNotification(notificationId) {
    const payload = this.systemNotificationRegistry.get(notificationId);
    this.systemNotificationRegistry.delete(notificationId);
    return payload;
  }

  getNotificationTypeLabel(typeId) {
    const map = {
      'ead36165-7815-45d1-9805-1faa47de504a': 'Visa',
      '337065ba-e6e6-4086-b493-0f6de115bc7a': 'Reminder',
      '7e1bf266-2e6b-49a5-982b-4ae407f3ae26': 'System',
      '8ebcc160-7a78-444b-8904-0a78348a5141': 'Email',
      'ae6c7636-32fd-4548-91a7-1784a28e7f9e': 'Custom',
      'fa41b6a0-eafd-4bb9-a913-aa74000b46f6': 'ESN'
    };
    return map[typeId] || 'Notification';
  }

  getTypeColor(typeId, settings) {
    const colors = settings?.notificationColors || {};
    const defaults = {
      'ead36165-7815-45d1-9805-1faa47de504a': colors.visa || '#E91E63',
      '337065ba-e6e6-4086-b493-0f6de115bc7a': colors.reminder || '#FFB800',
      '7e1bf266-2e6b-49a5-982b-4ae407f3ae26': colors.system || '#FF4013',
      '8ebcc160-7a78-444b-8904-0a78348a5141': colors.email || '#00B4D8',
      'ae6c7636-32fd-4548-91a7-1784a28e7f9e': colors.custom || '#9D4EDD',
      'fa41b6a0-eafd-4bb9-a913-aa74000b46f6': colors.esn || '#29BB74'
    };
    return defaults[typeId] || '#999999';
  }

  getTypeEmoji(typeId) {
    const emojiMap = {
      'ead36165-7815-45d1-9805-1faa47de504a': '✍️',
      '337065ba-e6e6-4086-b493-0f6de115bc7a': '🔔',
      '7e1bf266-2e6b-49a5-982b-4ae407f3ae26': '⚙️',
      '8ebcc160-7a78-444b-8904-0a78348a5141': '📧',
      'ae6c7636-32fd-4548-91a7-1784a28e7f9e': '⭐',
      'fa41b6a0-eafd-4bb9-a913-aa74000b46f6': '💬'
    };
    return emojiMap[typeId] || '📌';
  }
}

export const notificationManager = new NotificationManager();
