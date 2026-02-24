/**
 * Notification Popup Logic - для міні-вікон браузера
 */

import { dateFormatter } from '../utils/date-formatter.js';
import { logger } from '../utils/logger.js';

class NotificationPopup {
  constructor() {
    this.VISA_DECISIONS_KEY = 'visaDecisions';
    this.READ_KEY = 'readNotifications';
    this.config = {};
  }

  async init() {
    try {
      // Parse URL parameters
      this.parseUrlParams();

      // Render notification
      this.render();

      // Setup event listeners
      this.setupEventListeners();

      logger.info('Notification popup initialized');
    } catch (error) {
      logger.error('Error initializing notification popup:', error);
    }
  }

  parseUrlParams() {
    const params = new URLSearchParams(window.location.search);

    this.config = {
      id: params.get('id'),
      title: params.get('title'),
      message: params.get('message'),
      type: params.get('type'),
      typeEmoji: params.get('typeEmoji'),
      typeColor: params.get('typeColor'),
      createdOn: params.get('createdOn'),
      sourceUrl: params.get('sourceUrl'),
      isVisa: params.get('isVisa') === 'true',
      visaOptions: params.get('visaOptions') ? JSON.parse(params.get('visaOptions')) : [],
      autoCloseTimeout: parseInt(params.get('autoCloseTimeout')) || 0,
      currentShowCount: parseInt(params.get('currentShowCount')) || 0,
      repeatCount: params.get('repeatCount') === 'Infinity' ? Infinity : parseInt(params.get('repeatCount')) || 0
    };
  }

  render() {
    // Header - Type
    const typeEl = document.getElementById('notificationType');
    typeEl.textContent = `${this.config.typeEmoji} ${this.capitalize(this.config.type)}`;
    typeEl.style.backgroundColor = this.config.typeColor;

    // Content
    document.getElementById('notificationTitle').textContent = this.config.title;
    document.getElementById('notificationMessage').textContent = this.config.message;

    const date = dateFormatter.formatDate(this.config.createdOn);
    document.getElementById('notificationDate').textContent = date;

    // Visa actions
    if (this.config.isVisa || (this.config.type === 'ead36165-104e-463a-86e0-252f444c13a2') || (this.config.title || '').toLowerCase().includes('visa')) {
      const visaActions = document.getElementById('visaActions') || this.createVisaActions();
      visaActions.classList.remove('hidden');
    }

    // Auto-close timer
    if (this.config.autoCloseTimeout > 0) {
      setTimeout(() => this.close(), this.config.autoCloseTimeout * 1000);
    }
  }

  setupEventListeners() {
    document.getElementById('closeBtn').addEventListener('click', () => this.close());
    document.getElementById('doneBtn').addEventListener('click', () => this.markAsDone());
    document.getElementById('openBtn').addEventListener('click', () => this.openInCreatio());

    if (this.config.isVisa || (this.config.type === 'ead36165-104e-463a-86e0-252f444c13a2') || (this.config.title || '').toLowerCase().includes('visa')) {
      document.getElementById('approveBtn')?.addEventListener('click', () => this.voteOnVisa('positive'));
      document.getElementById('rejectBtn')?.addEventListener('click', () => this.voteOnVisa('negative'));
    }
  }

  async markAsDone() {
    try {
      await chrome.runtime.sendMessage({
        action: 'markAsRead',
        data: { id: this.config.id }
      });
      await this.updateReadState(this.config.id, true);

      this.close();
    } catch (error) {
      logger.error('Error marking as done:', error);
    }
  }

  async openInCreatio() {
    try {
      // Get Creatio URL from settings
      const { creatioUrl } = await chrome.storage.sync.get('creatioUrl');
      if (!creatioUrl) {
        alert('Creatio URL not configured in settings');
        return;
      }

      const fullUrl = `${creatioUrl.replace(/\/$/, '')}/${(this.config.sourceUrl || '').replace(/^\//, '')}`;

      // Open in new tab
      await chrome.tabs.create({ url: fullUrl });

      // Mark as read
      await this.markAsDone();
    } catch (error) {
      logger.error('Error opening in Creatio:', error);
    }
  }

  async voteOnVisa(decision) {
    logger.info(`Voting on visa: ${decision}`);
    try {
      await chrome.runtime.sendMessage({
        action: 'voteOnVisa',
        data: {
          id: this.config.id,
          decision: decision
        }
      });
      await this.updateVisaDecision(this.config.id, decision);
      await this.updateReadState(this.config.id, true);
      this.close();
    } catch (error) {
      logger.error('Error voting on visa:', error);
    }
  }

  createVisaActions() {
    const container = document.querySelector('.notification-actions');
    const visaDiv = document.createElement('div');
    visaDiv.id = 'visaActions';
    visaDiv.className = 'visa-actions';
    visaDiv.innerHTML = `
      <button id="approveBtn" class="btn btn-visa-approve" data-i18n="popup.approve">Approve</button>
      <button id="rejectBtn" class="btn btn-visa-reject" data-i18n="popup.reject">Reject</button>
    `;
    container.insertBefore(visaDiv, container.firstChild);
    return visaDiv;
  }

  close() {
    window.close();
  }

  capitalize(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  formatVisaOption(option) {
    const icons = {
      'Positive': '✓',
      'Negative': '✗',
      'Canceled': '⊘'
    };
    return `${icons[option] || ''} ${option}`;
  }

  async updateReadState(id, isRead = true) {
    try {
      const stored = await chrome.storage.local.get(this.READ_KEY);
      const list = stored?.[this.READ_KEY] || [];
      const set = new Set(list);
      if (isRead) {
        set.add(id);
      } else {
        set.delete(id);
      }
      await chrome.storage.local.set({ [this.READ_KEY]: Array.from(set) });
    } catch (error) {
      logger.warn('Failed to update read state cache', error);
    }
  }

  async updateVisaDecision(id, decision) {
    try {
      const stored = await chrome.storage.local.get(this.VISA_DECISIONS_KEY);
      const map = stored?.[this.VISA_DECISIONS_KEY] || {};
      map[id] = decision;
      await chrome.storage.local.set({ [this.VISA_DECISIONS_KEY]: map });
    } catch (error) {
      logger.warn('Failed to update visa decision cache', error);
    }
  }
}

// Initialize popup
const popup = new NotificationPopup();
popup.init();
