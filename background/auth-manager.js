import { logger } from '../utils/logger.js';
import { connectionState } from '../utils/connection-state.js';
import { settingsStore } from '../storage/settings-store.js';
import {
  setBaseUrl,
  getBaseUrl,
  getKnownContactId,
  resolveContactId,
  isAuthRequiredError
} from './session-manager.js';

class AuthManager {
  constructor() {
    this.contactId = null;
    this.creatioUrl = null;
    this.isAuthenticated = false;
    this.initialized = false;
    this.lastError = null;
  }

  async initialize(options = {}) {
    try {
      const source = options.creatioUrl
        ? { creatioUrl: options.creatioUrl }
        : await settingsStore.getMultiple(['creatioUrl']);
      const { creatioUrl } = source;
      if (!creatioUrl) {
        await connectionState.transition('disconnected', { error: 'Creatio URL not set' });
        this.isAuthenticated = false;
        return false;
      }

      const normalized = normalizeBase(creatioUrl);
      this.creatioUrl = normalized;
      setBaseUrl(normalized);

      await connectionState.transition('connecting');

      const contactId = await resolveContactId();
      if (!contactId) {
        throw new Error('Unable to resolve Creatio contact');
      }

      this.contactId = contactId;
      this.isAuthenticated = true;
      this.initialized = true;
      this.lastError = null;

      await chrome.storage.sync.set({ contactId });
      await connectionState.transition('connected', { contactId });
      logger.info(`Creatio session ready. Contact ID: ${contactId}`);
      return true;
    } catch (error) {
      this.isAuthenticated = false;
      this.lastError = error;

      if (isAuthRequiredError(error)) {
        await connectionState.transition('error', {
          error: 'Please log in to Creatio in a browser tab and try again'
        });
      } else {
        await connectionState.transition('error', { error: error.message });
      }

      logger.error('Authentication initialization failed:', error);
      return false;
    }
  }

  getContactId() {
    return this.contactId || getKnownContactId();
  }

  getCreatioUrl() {
    return this.creatioUrl || getBaseUrl();
  }

  isAuth() {
    return this.isAuthenticated;
  }
}

function normalizeBase(url) {
  return url.replace(/\/$/, '');
}

export const authManager = new AuthManager();
