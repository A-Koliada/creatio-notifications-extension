/**
 * Cache Manager - керування кешем повідомлень в chrome.storage.local
 * Використовується для швидкого доступу до активних повідомлень
 */

import { logger } from '../utils/logger.js';
import { errorHandler } from '../utils/error-handler.js';

export class CacheManager {
  constructor() {
    this.cacheKey = 'notificationsCache';
    this.maxCacheSize = 100; // Максимум повідомлень в кеші
    this.cacheExpiry = 24 * 60 * 60 * 1000; // 24 години в мілісекундах
  }

  /**
   * Отримує всі повідомлення з кешу
   */
  async getAll() {
    try {
      const { [this.cacheKey]: cache } = await chrome.storage.local.get(this.cacheKey);
      
      if (!cache) {
        return [];
      }
      
      // Перевірити чи кеш не застарів
      if (this.isCacheExpired(cache.timestamp)) {
        await this.clear();
        return [];
      }
      
      return cache.notifications || [];
      
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.getAll');
    }
  }

  /**
   * Отримує повідомлення з кешу за ID
   */
  async get(id) {
    try {
      const notifications = await this.getAll();
      return notifications.find(n => n.Id === id) || null;
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.get');
    }
  }

  /**
   * Зберігає повідомлення в кеш
   */
  async set(notifications) {
    try {
      // Обмежити розмір кешу
      const limited = notifications.slice(0, this.maxCacheSize);
      
      const cache = {
        notifications: limited,
        timestamp: new Date().toISOString(),
        count: limited.length
      };
      
      await chrome.storage.local.set({ [this.cacheKey]: cache });
      logger.debug(`Cache updated: ${limited.length} notifications`);
      
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.set');
    }
  }

  /**
   * Додає або оновлює повідомлення в кеші
   */
  async upsert(notification) {
    try {
      const notifications = await this.getAll();
      
      // Знайти індекс існуючого повідомлення
      const existingIndex = notifications.findIndex(n => n.Id === notification.Id);
      
      if (existingIndex !== -1) {
        // Оновити існуюче
        notifications[existingIndex] = notification;
      } else {
        // Додати нове на початок
        notifications.unshift(notification);
      }
      
      await this.set(notifications);
      logger.debug(`Notification upserted in cache: ${notification.Id}`);
      
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.upsert');
    }
  }

  /**
   * Додає або оновлює множину повідомлень
   */
  async upsertMany(newNotifications) {
    try {
      const notifications = await this.getAll();
      
      newNotifications.forEach(newNotification => {
        const existingIndex = notifications.findIndex(n => n.Id === newNotification.Id);
        
        if (existingIndex !== -1) {
          notifications[existingIndex] = newNotification;
        } else {
          notifications.unshift(newNotification);
        }
      });
      
      await this.set(notifications);
      logger.debug(`${newNotifications.length} notifications upserted in cache`);
      
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.upsertMany');
    }
  }

  /**
   * Видаляє повідомлення з кешу
   */
  async remove(id) {
    try {
      const notifications = await this.getAll();
      const filtered = notifications.filter(n => n.Id !== id);
      
      await this.set(filtered);
      logger.debug(`Notification removed from cache: ${id}`);
      
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.remove');
    }
  }

  /**
   * Видаляє множину повідомлень з кешу
   */
  async removeMany(ids) {
    try {
      const notifications = await this.getAll();
      const filtered = notifications.filter(n => !ids.includes(n.Id));
      
      await this.set(filtered);
      logger.debug(`${ids.length} notifications removed from cache`);
      
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.removeMany');
    }
  }

  /**
   * Очищує весь кеш
   */
  async clear() {
    try {
      await chrome.storage.local.remove(this.cacheKey);
      logger.info('Cache cleared');
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.clear');
    }
  }

  /**
   * Отримує непрочитані повідомлення з кешу
   */
  async getUnread() {
    try {
      const notifications = await this.getAll();
      return notifications.filter(n => !n.DnIsRead);
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.getUnread');
    }
  }

  /**
   * Отримує кількість непрочитаних
   */
  async getUnreadCount() {
    try {
      const unread = await this.getUnread();
      return unread.length;
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.getUnreadCount');
    }
  }

  /**
   * Отримує повідомлення певного типу
   */
  async getByType(typeId) {
    try {
      const notifications = await this.getAll();
      return notifications.filter(n => n.DnNotificationTypeId === typeId);
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.getByType');
    }
  }

  /**
   * Фільтрує повідомлення
   */
  async filter(predicate) {
    try {
      const notifications = await this.getAll();
      return notifications.filter(predicate);
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.filter');
    }
  }

  /**
   * Сортує повідомлення в кеші
   */
  async sort(compareFn) {
    try {
      const notifications = await this.getAll();
      const sorted = [...notifications].sort(compareFn);
      await this.set(sorted);
      return sorted;
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.sort');
    }
  }

  /**
   * Перевіряє чи кеш застарів
   */
  isCacheExpired(timestamp) {
    if (!timestamp) return true;
    
    const cacheDate = new Date(timestamp);
    const now = new Date();
    const diff = now - cacheDate;
    
    return diff > this.cacheExpiry;
  }

  /**
   * Отримує метадані кешу
   */
  async getMetadata() {
    try {
      const { [this.cacheKey]: cache } = await chrome.storage.local.get(this.cacheKey);
      
      if (!cache) {
        return {
          exists: false,
          timestamp: null,
          count: 0,
          expired: true
        };
      }
      
      return {
        exists: true,
        timestamp: cache.timestamp,
        count: cache.count,
        expired: this.isCacheExpired(cache.timestamp)
      };
      
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.getMetadata');
    }
  }

  /**
   * Оновлює timestamp кешу без зміни даних
   */
  async touch() {
    try {
      const { [this.cacheKey]: cache } = await chrome.storage.local.get(this.cacheKey);
      
      if (cache) {
        cache.timestamp = new Date().toISOString();
        await chrome.storage.local.set({ [this.cacheKey]: cache });
        logger.debug('Cache timestamp updated');
      }
      
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.touch');
    }
  }

  /**
   * Перевіряє розмір кешу
   */
  async getSize() {
    try {
      const notifications = await this.getAll();
      return notifications.length;
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.getSize');
    }
  }

  /**
   * Перевіряє чи кеш повний
   */
  async isFull() {
    try {
      const size = await this.getSize();
      return size >= this.maxCacheSize;
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.isFull');
    }
  }

  /**
   * Синхронізує кеш з переданими даними
   * Видаляє застарілі, додає нові
   */
  async sync(freshNotifications) {
    try {
      const cached = await this.getAll();
      const freshIds = new Set(freshNotifications.map(n => n.Id));
      
      // Видалити повідомлення, яких немає в fresh data
      const surviving = cached.filter(n => freshIds.has(n.Id));
      
      // Додати нові повідомлення
      const cachedIds = new Set(surviving.map(n => n.Id));
      const newNotifications = freshNotifications.filter(n => !cachedIds.has(n.Id));
      
      // Об'єднати та оновити
      const merged = [...newNotifications, ...surviving];
      await this.set(merged);
      
      logger.info(`Cache synced: ${newNotifications.length} new, ${surviving.length} existing`);
      
      return {
        new: newNotifications.length,
        existing: surviving.length,
        removed: cached.length - surviving.length
      };
      
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.sync');
    }
  }

  /**
   * Отримує статистику кешу
   */
  async getStats() {
    try {
      const notifications = await this.getAll();
      const metadata = await this.getMetadata();
      
      return {
        total: notifications.length,
        unread: notifications.filter(n => !n.DnIsRead).length,
        read: notifications.filter(n => n.DnIsRead).length,
        timestamp: metadata.timestamp,
        expired: metadata.expired,
        maxSize: this.maxCacheSize,
        usage: ((notifications.length / this.maxCacheSize) * 100).toFixed(2) + '%'
      };
      
    } catch (error) {
      throw errorHandler.handle(error, 'CacheManager.getStats');
    }
  }
}

// Експорт синглтона
export const cacheManager = new CacheManager();
