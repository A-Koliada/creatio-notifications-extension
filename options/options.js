/**
 * Options Page Logic
 */

import { settingsStore } from '../storage/settings-store.js';
import { logger } from '../utils/logger.js';

class OptionsPage {
  constructor() {
    this.settings = {};
  }

  async init() {
    try {
      await this.loadSettings();
      this.populateForm();
      this.setupEventListeners();
      logger.info('Options page initialized');
    } catch (error) {
      logger.error('Error initializing options page:', error);
    }
  }

  async loadSettings() {
    try {
      this.settings = await settingsStore.getAll();
    } catch (error) {
      logger.error('Error loading settings:', error);
    }
  }

  populateForm() {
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

  setupEventListeners() {
    document.getElementById('testConnectionBtn').addEventListener('click', () => this.testConnection());
    document.getElementById('saveSettingsBtn').addEventListener('click', () => this.saveSettings());
    document.getElementById('resetSettingsBtn').addEventListener('click', () => this.resetSettings());
  }

  async saveSettings() {
    try {
      const settings = {
        creatioUrl: document.getElementById('creatioUrl').value.trim(),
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
      
      // Notify background script and initialize backend with new URL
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
      this.showToast('Failed to save settings: ' + error.message, 'error');
    }
  }

  async resetSettings() {
    if (!confirm('Are you sure you want to reset all settings to defaults?')) {
      return;
    }

    try {
      await settingsStore.reset();
      await this.loadSettings();
      this.populateForm();
      this.showToast('Settings reset to defaults', 'success');
    } catch (error) {
      logger.error('Error resetting settings:', error);
      this.showToast('Failed to reset settings', 'error');
    }
  }

  async testConnection() {
    const button = document.getElementById('testConnectionBtn');
    const originalText = button.textContent;
    
    button.textContent = 'Testing...';
    button.disabled = true;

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
        this.showToast('Connection successful! ✓', 'success');
      } else {
        this.showToast('Connection failed: ' + (response.error || 'Unknown error'), 'error');
      }
    } catch (error) {
      logger.error('Error testing connection:', error);
      this.showToast('Connection test failed', 'error');
    } finally {
      button.textContent = originalText;
      button.disabled = false;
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
    }, 4000);
  }
}

// Initialize options page
const optionsPage = new OptionsPage();
optionsPage.init();
