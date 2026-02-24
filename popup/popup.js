/**
 * Popup Main Logic
 */

import { i18n } from '../utils/i18n.js';
import { logger } from '../utils/logger.js';
import { settingsStore } from '../storage/settings-store.js';
import { cacheManager } from '../storage/cache-manager.js';
import { dateFormatter } from '../utils/date-formatter.js';

class PopupApp {
  constructor() {
    this.VISA_TYPE_ID = 'ead36165-7815-45d1-9805-1faa47de504a';
    this.VISA_DECISIONS_KEY = 'visaDecisions';
    this.DELETED_KEY = 'deletedNotifications';
    this.READ_KEY = 'readNotifications';
    this.currentTab = 'notifications';
    this.currentFilter = 'all';
    this.notifications = [];
    this.visaDecisions = new Map(); // id -> decision
    this.deletedNotifications = new Set();
    this.readNotifications = new Set();
    this.settings = {};
    this.selectedRating = 0;
    this.eventsBound = false;
  }

  async init() {
    try {
      // Ініціалізувати i18n
      await i18n.init();
      dateFormatter.setLocale(i18n.getLocale());

      // Підключаємо обробники одразу, щоб вкладки працювали навіть якщо ініціалізація ще триває
      this.setupEventListeners();

      // Завантажити налаштування
      await this.loadSettings();
      await this.ensureBackendInitialized();

      // Завантажити локальні рішення по візах
      await this.loadVisaDecisions();
      await this.loadDeletedState();
      await this.loadReadState();

      // Завантажити повідомлення
      await this.loadNotifications();

      // Оновити UI
      this.updateConnectionStatus();
      this.updateLastSyncTime();
      this.renderNotifications();

      logger.info('Popup initialized');
    } catch (error) {
      logger.error('Error initializing popup:', error);
      // Переконаємося, що вкладки залишаються клікабельними навіть при помилці старту
      this.setupEventListeners();
    }
  }

  async loadSettings() {
    try {
      this.settings = await settingsStore.getAll();
      this.populateSettingsForm();
    } catch (error) {
      logger.error('Error loading settings:', error);
    }
  }

  async ensureBackendInitialized() {
    const creatioUrl = (this.settings?.creatioUrl || '').trim();
    
    if (!creatioUrl) {
      logger.warn('Creatio URL is not configured yet');
      return { success: false, error: 'Creatio URL missing' };
    }

    try {
      const result = await chrome.runtime.sendMessage({ action: 'initBackend', creatioUrl });
      if (!result?.success) {
        logger.warn('Backend initialization failed:', result?.error);
      }
      return result;
    } catch (error) {
      logger.error('Error initializing backend:', error);
      return { success: false, error: error.message };
    }
  }

  async loadNotifications() {
    try {
      let sourceNotifications = [];

      try {
        const response = await chrome.runtime.sendMessage({ action: 'getNotifications' });
        if (response?.success) {
          sourceNotifications = response.notifications || [];
          await cacheManager.set(sourceNotifications);
        }
      } catch (err) {
        logger.warn('Backend notifications unavailable, using cached copy:', err);
      }

      if (!sourceNotifications.length) {
        sourceNotifications = await cacheManager.getAll();
      }

      this.notifications = sourceNotifications.map((n) =>
        this.visaDecisions.has(n.Id)
          ? { ...n, _localVisaDecision: this.visaDecisions.get(n.Id) }
          : n
      );
      this.notifications = this.notifications.map((n) =>
        this.deletedNotifications.has(n.Id) ? { ...n, DnDelete: true, _locallyDeleted: true } : n
      );
      this.notifications = this.notifications.map((n) =>
        this.readNotifications.has(n.Id) ? { ...n, DnIsRead: true } : n
      );
      console.log('[Popup] Loaded notifications', this.notifications);
      
      // Оновити badge
      const unreadCount = this.notifications.filter(n => !n.DnIsRead).length;
      this.updateBadge(unreadCount);
    } catch (error) {
      logger.error('Error loading notifications:', error);
    }
  }

  setupEventListeners() {
    if (this.eventsBound) return;

    // Navigation tabs
    document.querySelectorAll('.nav-tab').forEach(tab => {
      tab.addEventListener('click', () => this.switchTab(tab.dataset.tab));
    });

    // Sync button
    document.getElementById('syncButton').addEventListener('click', () => this.syncNow());

    // Temporary TEST button
    document.getElementById('testNotificationBtn')?.addEventListener('click', () => this.createTestNotification());

    // Filter buttons
    document.querySelectorAll('.filter-btn').forEach(btn => {
      btn.addEventListener('click', (e) => this.setFilter(e.target.dataset.filter));
    });

    // Settings
    document.getElementById('testConnectionBtn')?.addEventListener('click', () => this.testConnection());
    document.getElementById('saveSettingsBtn')?.addEventListener('click', () => this.saveSettings());
    document.getElementById('resetSettingsBtn')?.addEventListener('click', () => this.resetSettings());

    // Feedback - Star rating
    this.setupStarRating();
    document.getElementById('sendFeedbackBtn')?.addEventListener('click', () => this.sendFeedback());

    // Listen for messages from background
    chrome.runtime.onMessage.addListener((message) => this.handleMessage(message));

    this.eventsBound = true;
  }

  switchTab(tabName) {
    // Update nav tabs
    document.querySelectorAll('.nav-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.tab === tabName);
    });

    // Update content
    document.querySelectorAll('.tab-content').forEach(content => {
      content.classList.toggle('active', content.id === `${tabName}Tab`);
    });

    this.currentTab = tabName;
    logger.debug(`Switched to tab: ${tabName}`);
  }

  setFilter(filter) {
    // Update filter buttons
    document.querySelectorAll('.filter-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.filter === filter);
    });

    this.currentFilter = filter;
    this.renderNotifications();
  }

  async syncNow() {
    const syncButton = document.getElementById('syncButton');
    syncButton.classList.add('syncing');

    try {
      const initResult = await this.ensureBackendInitialized();
      if (initResult?.success === false) {
        throw new Error(initResult.error || 'Backend not initialized');
      }

      const result = await chrome.runtime.sendMessage({ action: 'syncNow' });
      if (!result?.success) {
        throw new Error(result?.error || 'Sync failed');
      }
      
      // Reload notifications
      await this.loadNotifications();
      this.renderNotifications();
      this.updateLastSyncTime();
      
      this.showToast('Synced successfully', 'success');
    } catch (error) {
      logger.error('Error syncing:', error);
      this.showToast('Sync failed', 'error');
    } finally {
      syncButton.classList.remove('syncing');
    }
  }

  async createTestNotification() {
    const testNotification = this.buildTestNotification();

    try {
      await cacheManager.upsert(testNotification);
      this.notifications = await cacheManager.getAll();
      this.renderNotifications();

      const unreadCount = this.notifications.filter(n => !n.DnIsRead).length;
      this.updateBadge(unreadCount);

      this.showToast('Test notification received', 'success');
      await this.deliverNotification(testNotification);
    } catch (error) {
      logger.error('Error creating test notification:', error);
      this.showToast('Failed to create test notification', 'error');
    }
  }

  buildTestNotification() {
    const now = new Date();
    const iso = now.toISOString();
    const id = (globalThis.crypto?.randomUUID?.() ?? `test-${Date.now()}`);

    return {
      Id: id,
      DnTitle: 'Погодження візи: маркетинговий запуск',
      DnMessage: 'Погодь бюджет на кампанію "Creatio Inspire" до 18:00 сьогодні.',
      DnIsRead: false,
      DnNotificationTypeId: 'ead36165-7815-45d1-9805-1faa47de504a',
      CreatedOn: iso,
      ModifiedOn: iso,
      DnSender: 'Creatio Assistant',
      DnRecordId: `visa-${id}`,
      DnSourceUrl: '/0/Nui/ViewModule.aspx#VisaSectionCard/test',
      VisaOptions: this.getVisaTestOptions(),
      VisaOwner: 'Ви',
      VisaDueDate: new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString()
    };
  }

  getVisaTestOptions() {
    return ['Positive', 'Negative', 'Canceled'];
  }

  async deliverNotification(notification) {
    const deliveryMode = this.settings.deliveryMode || 'miniWindow';

    if (deliveryMode === 'systemNotification') {
      try {
        await chrome.runtime.sendMessage({
          action: 'showSystemNotification',
          data: { notification }
        });
      } catch (error) {
        logger.error('Failed to show system notification:', error);
        this.showToast('System notification failed. Falling back to mini window.', 'warning');
        await this.openTestPopup(notification, notification.VisaOptions);
      }
    } else {
      await this.openTestPopup(notification, notification.VisaOptions);
    }
  }

  async openTestPopup(notification, visaOptions = this.getVisaTestOptions()) {
    const params = new URLSearchParams({
      id: notification.Id,
      title: notification.DnTitle,
      message: notification.DnMessage,
      type: 'visa',
      typeEmoji: this.getTypeEmoji(notification.DnNotificationTypeId),
      typeColor: this.getTypeColor(notification.DnNotificationTypeId),
      createdOn: notification.CreatedOn,
      sourceUrl: notification.DnSourceUrl || '',
      isVisa: 'true',
      visaOptions: JSON.stringify(visaOptions),
      autoCloseTimeout: String(this.settings.notificationTimeout || 0),
      currentShowCount: '0',
      repeatCount: this.settings.repeatCount === Infinity 
        ? 'Infinity' 
        : String(this.settings.repeatCount ?? 3)
    });

    const url = chrome.runtime.getURL(`pages/notification-popup.html?${params.toString()}`);

    try {
      await chrome.windows.create({
        url,
        type: 'popup',
        width: 360,
        height: 240,
        focused: true
      });
      logger.info('Test notification popup opened');
    } catch (error) {
      logger.error('Error opening test popup:', error);
      try {
        window.open(url, 'creatio-test-notification', 'width=360,height=240');
      } catch (fallbackError) {
        logger.error('Fallback test popup failed:', fallbackError);
      }
    }
  }

  renderNotifications() {
    const container = document.getElementById('notificationsList');
    const emptyState = document.getElementById('emptyState');

    // Filter notifications
    let filtered = this.notifications;
    if (this.currentFilter === 'unread') {
      filtered = filtered.filter(n => !n.DnIsRead);
    } else if (this.currentFilter === 'read') {
      filtered = filtered.filter(n => n.DnIsRead);
    }

    // Show empty state if no notifications
    if (filtered.length === 0) {
      container.innerHTML = '';
      emptyState.style.display = 'block';
      return;
    }

    emptyState.style.display = 'none';

    // Render notifications
    container.innerHTML = filtered.map(n => this.createNotificationCard(n)).join('');

    // Add event listeners
    container.querySelectorAll('.notification-card').forEach(card => {
      card.addEventListener('click', () => this.openNotification(card.dataset.id));
    });

    container.querySelectorAll('.notification-action-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const action = btn.dataset.action;
        const id = btn.closest('.notification-card').dataset.id;
        this.handleNotificationAction(id, action);
      });
    });

    container.querySelectorAll('.visa-select').forEach(select => {
      select.addEventListener('click', (e) => e.stopPropagation());
      select.addEventListener('change', (e) => e.stopPropagation());
    });

    container.querySelectorAll('.visa-action-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const card = btn.closest('.notification-card');
        const id = card.dataset.id;
        const select = card.querySelector('.visa-select');
        const decision = select?.value;
        this.handleVisaAction(id, decision);
      });
    });
  }

  createNotificationCard(notification) {
    const typeColor = this.getTypeColor(notification.DnNotificationTypeId);
    const typeEmoji = this.getTypeEmoji(notification.DnNotificationTypeId);
    const date = dateFormatter.formatShort(notification.CreatedOn);
    const isUnread = !notification.DnIsRead;
    const isDeleted = Boolean(notification.DnDelete || notification._locallyDeleted);
    const indicatorColor = !isDeleted && isUnread ? typeColor : '#c4c4c4';
    const isVisa = this.isVisaNotification(notification);
    const visaOptions = isVisa ? this.getVisaOptions(notification) : [];
    const visaDecision = isVisa ? this.getVisaDecision(notification, visaOptions) : null;
    if (isVisa) {
      console.log('[Popup] Rendering visa notification', {
        id: notification.Id,
        typeId: notification.DnNotificationTypeId,
        visaOptions,
        rawVisaOptions: notification.VisaOptions,
        visaDecision
      });
    }

    const visaBlock = isVisa && !isDeleted
      ? visaDecision
        ? `<div class="visa-decision" title="Voted">${this.escapeHtml(visaDecision)}</div>`
        : `
          <div class="visa-controls">
            <select class="visa-select">
              ${visaOptions.map((opt) => `<option value="${opt.toLowerCase()}">${this.escapeHtml(opt)}</option>`).join('')}
            </select>
            <button class="visa-action-btn" data-action="visaVote">Vote</button>
          </div>
        `
      : '';

    const actionsBlock = isDeleted
      ? ''
      : `
        <div class="action-buttons">
          ${isUnread ? `
            <button class="notification-action-btn" data-action="markRead">
              Mark as Read
            </button>
          ` : `
            <button class="notification-action-btn" data-action="markUnread">
              Mark as Unread
            </button>
          `}
          <button class="notification-action-btn danger" data-action="delete">
            Delete
          </button>
        </div>
      `;

    return `
      <div class="notification-card ${isUnread ? 'unread' : 'read'} ${isDeleted ? 'deleted' : ''}" data-id="${notification.Id}">
        <div class="notification-type-indicator" style="background-color: ${indicatorColor}"></div>
        <div class="notification-content">
          <div class="notification-header">
            <div class="notification-title">
              <span class="notification-type-emoji">${typeEmoji}</span>
              <span>${this.escapeHtml(notification.DnTitle)}</span>
            </div>
            <div class="notification-date">${date}</div>
          </div>
          <div class="notification-message truncate-2-lines">
            ${this.escapeHtml(notification.DnMessage)}
          </div>
          <div class="notification-actions">
            ${actionsBlock}
            ${visaBlock}
          </div>
        </div>
      </div>
    `;
  }

  async handleNotificationAction(id, action) {
    try {
      let shouldReload = true;
      switch (action) {
        case 'markRead':
          await this.markAsRead(id);
          this.applyLocalChange(id, { DnIsRead: true });
          this.markReadState(id, true);
          break;
        case 'markUnread':
          await this.markAsUnread(id);
          this.applyLocalChange(id, { DnIsRead: false });
          this.markReadState(id, false);
          break;
        case 'delete':
          await this.deleteNotification(id);
          this.applyLocalChange(id, { DnDelete: true, _locallyDeleted: true, DnIsRead: true });
          this.markDeletedState(id, true);
          this.markReadState(id, true);
          shouldReload = false;
          break;
      }

      this.renderNotifications();
      if (shouldReload) {
        await this.loadNotifications();
        this.renderNotifications();
      }
    } catch (error) {
      logger.error(`Error handling action ${action}:`, error);
      this.showToast('Action failed', 'error');
    }
  }

  async markAsRead(id) {
    await chrome.runtime.sendMessage({ action: 'markRead', id });
    this.showToast('Marked as read', 'success');
  }

  async markAsUnread(id) {
    await chrome.runtime.sendMessage({ action: 'markUnread', id });
    this.showToast('Marked as unread', 'success');
  }

  async deleteNotification(id) {
    if (!confirm('Delete this notification?')) return;

    await chrome.runtime.sendMessage({ action: 'deleteNotification', id });
    this.showToast('Notification deleted', 'success');
  }

  async handleVisaAction(id, decision) {
    if (!decision) {
      this.showToast('Select a decision', 'warning');
      return;
    }
    try {
      await chrome.runtime.sendMessage({ action: 'voteOnVisa', id, decision });
      this.applyLocalChange(id, {
        DnVisaPositive: decision === 'positive',
        DnVisaNegative: decision === 'negative',
        DnVisaCanceled: decision === 'canceled',
        DnIsRead: true,
        _localVisaDecision: decision
      });
      this.markReadState(id, true);
      await this.persistVisaDecisions();
      this.renderNotifications();
      await this.loadNotifications();
      this.renderNotifications();
      this.showToast('Vote sent', 'success');
    } catch (error) {
      logger.error('Visa vote failed:', error);
      this.showToast('Vote failed', 'error');
    }
  }

  getVisaOptions(notification) {
    const raw = notification?.VisaOptions;
    if (Array.isArray(raw) && raw.length) return raw;

    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      } catch {
        /* ignore parse errors */
      }
    }

    // Fallback default visa options so UI keeps the dropdown visible
    return ['positive', 'negative', 'canceled'];
  }

  isVisaNotification(notification) {
    const typeId = (notification?.DnNotificationTypeId || '').toLowerCase();
    return typeId === this.VISA_TYPE_ID;
  }

  getVisaDecision(notification, visaOptions = []) {
    if (this.visaDecisions.has(notification?.Id)) {
      return this.formatVisaDecision(this.visaDecisions.get(notification.Id), visaOptions);
    }

    const local = notification?._localVisaDecision;
    if (local) return this.formatVisaDecision(local, visaOptions);

    if (notification?.DnVisaPositive) return this.formatVisaDecision('positive', visaOptions);
    if (notification?.DnVisaNegative) return this.formatVisaDecision('negative', visaOptions);
    if (notification?.DnVisaCanceled) return this.formatVisaDecision('canceled', visaOptions);
    return null;
  }

  formatVisaDecision(code, visaOptions = []) {
    const normalized = String(code || '').toLowerCase();
    const matched = visaOptions.find(
      (opt) => String(opt || '').toLowerCase() === normalized
    );
    if (matched) return matched;

    const map = {
      positive: 'Positive',
      negative: 'Negative',
      canceled: 'Canceled'
    };
    return map[normalized] || code;
  }

  applyLocalChange(id, changes) {
    this.notifications = this.notifications.map((n) =>
      n.Id === id ? { ...n, ...changes } : n
    );
    if (changes._localVisaDecision) {
      this.visaDecisions.set(id, changes._localVisaDecision);
      this.persistVisaDecisions();
    }
  }

  removeLocalNotification(id) {
    this.notifications = this.notifications.filter((n) => n.Id !== id);
    this.visaDecisions.delete(id);
    this.persistVisaDecisions();
    this.deletedNotifications.delete(id);
    this.persistDeletedState();
    this.readNotifications.delete(id);
    this.persistReadState();
  }

  async loadVisaDecisions() {
    try {
      const stored = await chrome.storage.local.get(this.VISA_DECISIONS_KEY);
      const serialized = stored?.[this.VISA_DECISIONS_KEY] || {};
      this.visaDecisions = new Map(Object.entries(serialized));
    } catch (error) {
      logger.warn('Failed to load visa decisions cache', error);
      this.visaDecisions = new Map();
    }
  }

  async persistVisaDecisions() {
    try {
      const serialized = Object.fromEntries(this.visaDecisions.entries());
      await chrome.storage.local.set({ [this.VISA_DECISIONS_KEY]: serialized });
    } catch (error) {
      logger.warn('Failed to persist visa decisions cache', error);
    }
  }

  async loadDeletedState() {
    try {
      const stored = await chrome.storage.local.get(this.DELETED_KEY);
      const list = stored?.[this.DELETED_KEY] || [];
      this.deletedNotifications = new Set(list);
    } catch (error) {
      logger.warn('Failed to load deleted state', error);
      this.deletedNotifications = new Set();
    }
  }

  async persistDeletedState() {
    try {
      await chrome.storage.local.set({ [this.DELETED_KEY]: Array.from(this.deletedNotifications) });
    } catch (error) {
      logger.warn('Failed to persist deleted state', error);
    }
  }

  markDeletedState(id, isDeleted) {
    if (isDeleted) {
      this.deletedNotifications.add(id);
    } else {
      this.deletedNotifications.delete(id);
    }
    this.persistDeletedState();
  }

  async loadReadState() {
    try {
      const stored = await chrome.storage.local.get(this.READ_KEY);
      const list = stored?.[this.READ_KEY] || [];
      this.readNotifications = new Set(list);
    } catch (error) {
      logger.warn('Failed to load read state', error);
      this.readNotifications = new Set();
    }
  }

  async persistReadState() {
    try {
      await chrome.storage.local.set({ [this.READ_KEY]: Array.from(this.readNotifications) });
    } catch (error) {
      logger.warn('Failed to persist read state', error);
    }
  }

  markReadState(id, isRead) {
    if (isRead) {
      this.readNotifications.add(id);
    } else {
      this.readNotifications.delete(id);
    }
    this.persistReadState();
  }

  async openNotification(id) {
    const notification = this.notifications.find((n) => n.Id === id);
    const base = (this.settings.creatioUrl || '').replace(/\/$/, '');
    const source = notification?.DnSourceUrl || '';
    const combined = source ? `${base}/${source.replace(/^\//, '')}` : '';
    const fallback =
      notification?.DnUrl ||
      notification?.DnLink ||
      notification?.DnRedirectUrl ||
      base;
    const url = combined || fallback;

    if (url) {
      await chrome.tabs.create({ url });
      // Локально позначити як прочитане для миттєвого UI
      this.applyLocalChange(id, { DnIsRead: true });
      this.markReadState(id, true);
      this.renderNotifications();
    }

    try {
      await chrome.runtime.sendMessage({
        action: 'markAsRead',
        data: { id }
      });
    } catch (error) {
      logger.warn('Background markAsRead failed after open', error);
    }
  }

  getTypeColor(typeId) {
    const typeMap = {
      'ead36165-7815-45d1-9805-1faa47de504a': this.settings.notificationColors?.visa || '#E91E63',
      '337065ba-e6e6-4086-b493-0f6de115bc7a': this.settings.notificationColors?.reminder || '#FFB800',
      '7e1bf266-2e6b-49a5-982b-4ae407f3ae26': this.settings.notificationColors?.system || '#FF4013',
      '8ebcc160-7a78-444b-8904-0a78348a5141': this.settings.notificationColors?.email || '#00B4D8',
      'ae6c7636-32fd-4548-91a7-1784a28e7f9e': this.settings.notificationColors?.custom || '#9D4EDD',
      'fa41b6a0-eafd-4bb9-a913-aa74000b46f6': this.settings.notificationColors?.esn || '#29BB74'
    };
    return typeMap[typeId] || '#999999';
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

  populateSettingsForm() {
    document.getElementById('creatioUrl').value = this.settings.creatioUrl || '';
    document.getElementById('syncInterval').value = this.settings.syncInterval ?? 0.5;
    document.getElementById('deliveryMode').value = this.settings.deliveryMode || 'miniWindow';
    document.getElementById('notificationTimeout').value = this.settings.notificationTimeout || 0;
    document.getElementById('repeatCount').value = this.settings.repeatCount === Infinity ? 'Infinity' : (this.settings.repeatCount || 3);
    document.getElementById('bringToFrontInterval').value = this.settings.bringToFrontInterval || 20;
    document.getElementById('language').value = this.settings.language || 'en';
    document.getElementById('debugMode').checked = this.settings.debugMode || false;
    document.getElementById('autoMarkAsRead').checked = this.settings.autoMarkAsRead || false;
    document.getElementById('showOnStartup').checked = this.settings.showOnStartup !== false;

    // Notification types
    ['visa', 'reminder', 'system', 'email', 'custom', 'esn'].forEach(type => {
      const enabled = this.settings.notificationTypes?.[type] !== false;
      const color = this.settings.notificationColors?.[type] || this.getDefaultColor(type);
      
      document.getElementById(`type-${type}`).checked = enabled;
      document.getElementById(`color-${type}`).value = color;
    });
  }

  getDefaultColor(type) {
    const defaults = {
      visa: '#E91E63',
      reminder: '#FFB800',
      system: '#FF4013',
      email: '#00B4D8',
      custom: '#9D4EDD',
      esn: '#29BB74'
    };
    return defaults[type] || '#999999';
  }

  async saveSettings() {
    try {
      const settings = {
        creatioUrl: document.getElementById('creatioUrl').value,
        syncInterval: parseFloat(document.getElementById('syncInterval').value),
        deliveryMode: document.getElementById('deliveryMode').value,
        notificationTimeout: parseInt(document.getElementById('notificationTimeout').value),
        repeatCount: document.getElementById('repeatCount').value === 'Infinity' ? Infinity : parseInt(document.getElementById('repeatCount').value),
        bringToFrontInterval: parseInt(document.getElementById('bringToFrontInterval').value),
        language: document.getElementById('language').value,
        debugMode: document.getElementById('debugMode').checked,
        autoMarkAsRead: document.getElementById('autoMarkAsRead').checked,
        showOnStartup: document.getElementById('showOnStartup').checked,
        notificationTypes: {},
        notificationColors: {}
      };

      ['visa', 'reminder', 'system', 'email', 'custom', 'esn'].forEach(type => {
        settings.notificationTypes[type] = document.getElementById(`type-${type}`).checked;
        settings.notificationColors[type] = document.getElementById(`color-${type}`).value;
      });

      await settingsStore.saveAll(settings);
      this.settings = settings;
      
      const initResult = await chrome.runtime.sendMessage({ 
        action: 'saveSettings', 
        creatioUrl: settings.creatioUrl,
        settings 
      });

      if (initResult?.success) {
        this.showToast('Settings saved and backend initialized', 'success');
        logger.info('Settings saved and backend initialized');
      } else {
        const error = initResult?.error || 'Unknown error';
        this.showToast(`Settings saved, but backend failed: ${error}`, 'warning');
        logger.warn('Settings saved, but backend init failed:', error);
      }
    } catch (error) {
      logger.error('Error saving settings:', error);
      this.showToast('Failed to save settings', 'error');
    }
  }

  async resetSettings() {
    if (!confirm('Reset all settings to defaults?')) return;

    try {
      await settingsStore.reset();
      await this.loadSettings();
      this.showToast('Settings reset', 'success');
    } catch (error) {
      logger.error('Error resetting settings:', error);
      this.showToast('Failed to reset settings', 'error');
    }
  }

  async testConnection() {
    try {
      const creatioUrl = document.getElementById('creatioUrl').value.trim();
      if (!creatioUrl) {
        this.showToast('Please enter a Creatio URL first', 'warning');
        return;
      }

      const response = await chrome.runtime.sendMessage({ 
        action: 'testConnection',
        creatioUrl
      });
      
      if (response.success) {
        this.showToast('Connection successful', 'success');
      } else {
        this.showToast('Connection failed', 'error');
      }
    } catch (error) {
      logger.error('Error testing connection:', error);
      this.showToast('Connection test failed', 'error');
    }
  }

  setupStarRating() {
    const stars = document.querySelectorAll('.star');
    
    stars.forEach(star => {
      star.addEventListener('mouseenter', () => {
        const rating = parseInt(star.dataset.rating);
        this.highlightStars(rating);
      });
      
      star.addEventListener('mouseleave', () => {
        this.highlightStars(this.selectedRating);
      });
      
      star.addEventListener('click', () => {
        this.selectedRating = parseInt(star.dataset.rating);
        stars.forEach((s, index) => {
          s.classList.toggle('selected', index < this.selectedRating);
        });
      });
    });
  }

  highlightStars(rating) {
    document.querySelectorAll('.star').forEach((star, index) => {
      star.classList.toggle('hovered', index < rating);
    });
  }

  async sendFeedback() {
    const message = document.getElementById('feedbackMessage').value;
    
    if (!this.selectedRating) {
      this.showToast('Please select a rating', 'warning');
      return;
    }

    if (!message.trim()) {
      this.showToast('Please enter a message', 'warning');
      return;
    }

    try {
      await chrome.runtime.sendMessage({
        action: 'sendFeedback',
        data: {
          rating: this.selectedRating,
          message: message
        }
      });

      this.showToast('Thank you for your feedback!', 'success');
      document.getElementById('feedbackMessage').value = '';
      this.selectedRating = 0;
      document.querySelectorAll('.star').forEach(s => s.classList.remove('selected'));
    } catch (error) {
      logger.error('Error sending feedback:', error);
      this.showToast('Failed to send feedback', 'error');
    }
  }

  async updateConnectionStatus() {
    try {
      const response = await chrome.runtime.sendMessage({ action: 'getConnectionStatus' });
      const statusEl = document.getElementById('connectionStatus');
      const statusText = statusEl.querySelector('.status-text');
      
      const state = typeof response?.status === 'string'
        ? response.status
        : response?.status?.state;
      
      statusEl.dataset.state = state || 'disconnected';
      statusText.textContent = this.getStatusText(state);
    } catch (error) {
      logger.error('Error updating connection status:', error);
    }
  }

  getStatusText(status) {
    const texts = {
      disconnected: 'Disconnected',
      connecting: 'Connecting...',
      connected: 'Connected',
      error: 'Error'
    };
    return texts[status] || 'Unknown';
  }

  async updateLastSyncTime() {
    try {
      const response = await chrome.runtime.sendMessage({ action: 'getLastSyncTime' });
      const lastSyncEl = document.getElementById('lastSyncText');
      
      const lastSync = response.lastSyncTime || response.lastSync;
      if (lastSync) {
        const formatted = dateFormatter.formatDate(lastSync);
        lastSyncEl.textContent = `Last sync: ${formatted}`;
      } else {
        lastSyncEl.textContent = 'Last sync: Never';
      }
    } catch (error) {
      logger.error('Error updating last sync time:', error);
    }
  }

  updateBadge(count) {
    const badge = document.getElementById('notificationBadge');
    badge.textContent = count > 0 ? count : '';
  }

  handleMessage(message) {
    switch (message.action) {
      case 'notificationReceived':
        this.loadNotifications();
        this.renderNotifications();
        break;
      case 'connectionStatusChanged':
        this.updateConnectionStatus();
        break;
      case 'syncCompleted':
        this.updateLastSyncTime();
        this.loadNotifications();
        this.renderNotifications();
        break;
    }
  }

  showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    
    container.appendChild(toast);
    
    setTimeout(() => {
      toast.classList.add('fade-out');
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
}

// Initialize popup
const app = new PopupApp();
app.init();
