/**
 * Settings Store - обгортка для chrome.storage.sync
 * Зберігає налаштування користувача з синхронізацією між пристроями
 */

import { logger } from '../utils/logger.js';
import { errorHandler } from '../utils/error-handler.js';
import { Validators } from '../utils/validators.js';

export class SettingsStore {
  constructor() {
    this.defaults = this.getDefaultSettings();
    this.listeners = [];
  }

  /**
   * Отримує налаштування за замовчуванням
   */
  getDefaultSettings() {
    return {
      // Creatio Connection
      creatioUrl: '',
      syncInterval: 0.5, // хвилини (30 секунд)
      
      // Notification Display
      deliveryMode: 'miniWindow', // 'miniWindow' або 'systemNotification'
      notificationTimeout: 0, // 0 = manual close, >0 = seconds
      repeatCount: 3, // 0-20 або Infinity
      bringToFrontInterval: 20, // seconds
      
      // Notification Types (enabled/disabled)
      notificationTypes: {
        visa: true,
        reminder: true,
        system: true,
        email: true,
        custom: true,
        esn: true
      },
      
      // Notification Colors
      notificationColors: {
        visa: '#E91E63',
        reminder: '#FFB800',
        system: '#FF4013',
        email: '#00B4D8',
        custom: '#9D4EDD',
        esn: '#29BB74'
      },
      
      // Language
      language: 'en', // 'uk', 'en', 'pl'
      
      // Advanced
      debugMode: false,
      autoMarkAsRead: false,
      showOnStartup: true,
      enableNotificationSound: false
    };
  }

  /**
   * Ініціалізує storage з налаштуваннями за замовчуванням
   */
  async init() {
    try {
      const stored = await chrome.storage.sync.get(null);
      
      // Якщо немає збережених налаштувань, зберегти defaults
      if (Object.keys(stored).length === 0) {
        await this.saveAll(this.defaults);
        logger.info('Initialized settings with defaults');
      } else {
        // Merge з defaults для нових полів
        const merged = { ...this.defaults, ...stored };
        
        // Перевірити чи є нові поля і зберегти їх
        if (JSON.stringify(merged) !== JSON.stringify(stored)) {
          await this.saveAll(merged);
          logger.info('Updated settings with new default fields');
        }
      }
      
      // Підписатися на зміни
      this.setupChangeListener();
      
    } catch (error) {
      throw errorHandler.handle(error, 'SettingsStore.init');
    }
  }

  /**
   * Отримує всі налаштування
   */
  async getAll() {
    try {
      const settings = await chrome.storage.sync.get(null);
      return { ...this.defaults, ...settings };
    } catch (error) {
      throw errorHandler.handle(error, 'SettingsStore.getAll');
    }
  }

  /**
   * Отримує конкретне налаштування
   */
  async get(key) {
    try {
      const result = await chrome.storage.sync.get(key);
      return result[key] !== undefined ? result[key] : this.defaults[key];
    } catch (error) {
      throw errorHandler.handle(error, 'SettingsStore.get');
    }
  }

  /**
   * Отримує множину налаштувань
   */
  async getMultiple(keys) {
    try {
      const result = await chrome.storage.sync.get(keys);
      
      // Додати defaults для відсутніх ключів
      keys.forEach(key => {
        if (result[key] === undefined && this.defaults[key] !== undefined) {
          result[key] = this.defaults[key];
        }
      });
      
      return result;
    } catch (error) {
      throw errorHandler.handle(error, 'SettingsStore.getMultiple');
    }
  }

  /**
   * Зберігає конкретне налаштування
   */
  async set(key, value) {
    try {
      // Валідація перед збереженням
      const validation = this.validateSetting(key, value);
      if (!validation.valid) {
        throw new Error(validation.error);
      }
      
      await chrome.storage.sync.set({ [key]: value });
      logger.debug(`Setting saved: ${key} = ${JSON.stringify(value)}`);
      
    } catch (error) {
      throw errorHandler.handle(error, 'SettingsStore.set');
    }
  }

  /**
   * Зберігає множину налаштувань
   */
  async setMultiple(settings) {
    try {
      // Валідація всіх налаштувань
      for (const [key, value] of Object.entries(settings)) {
        const validation = this.validateSetting(key, value);
        if (!validation.valid) {
          throw new Error(`${key}: ${validation.error}`);
        }
      }
      
      await chrome.storage.sync.set(settings);
      logger.debug(`Multiple settings saved: ${Object.keys(settings).join(', ')}`);
      
    } catch (error) {
      throw errorHandler.handle(error, 'SettingsStore.setMultiple');
    }
  }

  /**
   * Зберігає всі налаштування
   */
  async saveAll(settings) {
    try {
      // Валідація
      const validation = Validators.validateSettings(settings);
      if (!validation.valid) {
        const errorMessages = validation.errors.map(e => `${e.field}: ${e.error}`).join(', ');
        throw new Error(`Settings validation failed: ${errorMessages}`);
      }
      
      await chrome.storage.sync.set(settings);
      logger.info('All settings saved');
      
    } catch (error) {
      throw errorHandler.handle(error, 'SettingsStore.saveAll');
    }
  }

  /**
   * Видаляє конкретне налаштування (повертає до default)
   */
  async remove(key) {
    try {
      await chrome.storage.sync.remove(key);
      logger.debug(`Setting removed: ${key}`);
    } catch (error) {
      throw errorHandler.handle(error, 'SettingsStore.remove');
    }
  }

  /**
   * Скидає всі налаштування до значень за замовчуванням
   */
  async reset() {
    try {
      await chrome.storage.sync.clear();
      await this.saveAll(this.defaults);
      logger.info('Settings reset to defaults');
    } catch (error) {
      throw errorHandler.handle(error, 'SettingsStore.reset');
    }
  }

  /**
   * Валідує окреме налаштування
   */
  validateSetting(key, value) {
    switch (key) {
      case 'creatioUrl':
        return value ? Validators.validateCreatioUrl(value) : { valid: true };
        
      case 'syncInterval':
        return Validators.validateSyncInterval(value);
        
      case 'notificationTimeout':
        return Validators.validateTimeout(value);
        
      case 'repeatCount':
        return Validators.validateRepeatCount(value);
        
      case 'bringToFrontInterval':
        return Validators.validateInterval(value);
        
      case 'language':
        return Validators.validateLanguage(value);
        
      case 'deliveryMode':
        if (!['miniWindow', 'systemNotification'].includes(value)) {
          return { valid: false, error: 'Delivery mode must be "miniWindow" or "systemNotification"' };
        }
        return { valid: true };
        
      default:
        return { valid: true };
    }
  }

  /**
   * Експортує налаштування в JSON
   */
  async export() {
    const settings = await this.getAll();
    return JSON.stringify(settings, null, 2);
  }

  /**
   * Імпортує налаштування з JSON
   */
  async import(jsonString) {
    try {
      const settings = JSON.parse(jsonString);
      
      // Валідація
      const validation = Validators.validateSettings(settings);
      if (!validation.valid) {
        throw new Error('Invalid settings format');
      }
      
      await this.saveAll(settings);
      logger.info('Settings imported successfully');
      
    } catch (error) {
      throw errorHandler.handle(error, 'SettingsStore.import');
    }
  }

  /**
   * Підписатися на зміни налаштувань
   */
  onChange(callback) {
    this.listeners.push(callback);
    
    // Повернути функцію для відписки
    return () => {
      this.listeners = this.listeners.filter(cb => cb !== callback);
    };
  }

  /**
   * Встановлює слухача змін chrome.storage
   */
  setupChangeListener() {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'sync') {
        const changedKeys = Object.keys(changes);
        const newValues = {};
        
        changedKeys.forEach(key => {
          newValues[key] = changes[key].newValue;
        });
        
        logger.debug(`Settings changed: ${changedKeys.join(', ')}`);
        
        // Викликати всіх слухачів
        this.listeners.forEach(callback => {
          try {
            callback(newValues, changes);
          } catch (error) {
            logger.error('Error in settings change listener:', error);
          }
        });
      }
    });
  }

  /**
   * Отримує використаний простір storage
   */
  async getUsage() {
    try {
      const bytes = await chrome.storage.sync.getBytesInUse();
      const quota = chrome.storage.sync.QUOTA_BYTES || 102400; // 100KB
      
      return {
        used: bytes,
        quota: quota,
        percentage: (bytes / quota * 100).toFixed(2)
      };
    } catch (error) {
      throw errorHandler.handle(error, 'SettingsStore.getUsage');
    }
  }

  /**
   * Перевіряє чи налаштування синхронізовані
   */
  async isSynced() {
    try {
      const local = await chrome.storage.local.get('lastSync');
      return local.lastSync !== undefined;
    } catch (error) {
      return false;
    }
  }
}

// Експорт синглтона
export const settingsStore = new SettingsStore();
