/**
 * IndexedDB Manager для зберігання повідомлень та метаданих
 * Використовує IndexedDB для великих об'ємів даних
 */

import { logger } from '../utils/logger.js';
import { errorHandler } from '../utils/error-handler.js';

export class DBManager {
  constructor() {
    this.dbName = 'CreatioNotificationsDB';
    this.version = 1;
    this.db = null;
  }

  /**
   * Ініціалізує базу даних
   */
  async init() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version);

      request.onerror = () => {
        const error = errorHandler.handle(
          new Error('Failed to open IndexedDB'),
          'DBManager.init'
        );
        reject(error);
      };

      request.onsuccess = (event) => {
        this.db = event.target.result;
        logger.info('IndexedDB initialized successfully');
        resolve(this.db);
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        this.createStores(db);
      };
    });
  }

  /**
   * Створює object stores при першій ініціалізації або оновленні версії
   */
  createStores(db) {
    // Store для повідомлень
    if (!db.objectStoreNames.contains('notifications')) {
      const notificationsStore = db.createObjectStore('notifications', { 
        keyPath: 'Id' 
      });
      
      // Індекси для швидкого пошуку
      notificationsStore.createIndex('CreatedOn', 'CreatedOn', { unique: false });
      notificationsStore.createIndex('DnIsRead', 'DnIsRead', { unique: false });
      notificationsStore.createIndex('DnNotificationTypeId', 'DnNotificationTypeId', { unique: false });
      notificationsStore.createIndex('ModifiedOn', 'ModifiedOn', { unique: false });
      
      logger.info('Created notifications object store with indexes');
    }

    // Store для метаданих синхронізації
    if (!db.objectStoreNames.contains('syncMetadata')) {
      db.createObjectStore('syncMetadata', { keyPath: 'key' });
      logger.info('Created syncMetadata object store');
    }

    // Store для користувацьких даних
    if (!db.objectStoreNames.contains('appUser')) {
      const appUserStore = db.createObjectStore('appUser', { keyPath: 'Id' });
      appUserStore.createIndex('ModifiedOn', 'ModifiedOn', { unique: false });
      logger.info('Created appUser object store');
    }
  }

  /**
   * Отримує об'єкт транзакції
   */
  getTransaction(storeNames, mode = 'readonly') {
    if (!this.db) {
      throw new Error('Database not initialized. Call init() first.');
    }
    return this.db.transaction(storeNames, mode);
  }

  /**
   * Отримує object store
   */
  getStore(storeName, mode = 'readonly') {
    const transaction = this.getTransaction(storeName, mode);
    return transaction.objectStore(storeName);
  }

  // === NOTIFICATIONS CRUD ===

  /**
   * Додає або оновлює повідомлення
   */
  async saveNotification(notification) {
    return this.wrapOperation(async () => {
      const store = this.getStore('notifications', 'readwrite');
      return await this.promisifyRequest(store.put(notification));
    }, 'saveNotification');
  }

  /**
   * Додає або оновлює множину повідомлень (batch)
   */
  async saveNotifications(notifications) {
    return this.wrapOperation(async () => {
      const transaction = this.getTransaction('notifications', 'readwrite');
      const store = transaction.objectStore('notifications');

      for (const notification of notifications) {
        store.put(notification);
      }

      return await this.promisifyTransaction(transaction);
    }, 'saveNotifications');
  }

  /**
   * Отримує повідомлення за ID
   */
  async getNotification(id) {
    return this.wrapOperation(async () => {
      const store = this.getStore('notifications');
      return await this.promisifyRequest(store.get(id));
    }, 'getNotification');
  }

  /**
   * Оновлює повідомлення, об'єднуючи існуючі дані з новими
   */
  async updateNotification(id, changes) {
    return this.wrapOperation(async () => {
      const store = this.getStore('notifications', 'readwrite');
      const existing = await this.promisifyRequest(store.get(id));
      if (!existing) {
        throw new Error(`Notification not found: ${id}`);
      }
      const updated = { ...existing, ...changes };
      await this.promisifyRequest(store.put(updated));
      return updated;
    }, 'updateNotification');
  }

  /**
   * Отримує всі повідомлення
   */
  async getAllNotifications() {
    return this.wrapOperation(async () => {
      const store = this.getStore('notifications');
      return await this.promisifyRequest(store.getAll());
    }, 'getAllNotifications');
  }

  /**
   * Отримує повідомлення за індексом
   */
  async getNotificationsByIndex(indexName, value) {
    return this.wrapOperation(async () => {
      const store = this.getStore('notifications');
      const index = store.index(indexName);
      return await this.promisifyRequest(index.getAll(value));
    }, 'getNotificationsByIndex');
  }

  /**
   * Отримує непрочитані повідомлення
   */
  async getUnreadNotifications() {
    return this.getNotificationsByIndex('DnIsRead', false);
  }

  /**
   * Отримує повідомлення певного типу
   */
  async getNotificationsByType(typeId) {
    return this.getNotificationsByIndex('DnNotificationTypeId', typeId);
  }

  /**
   * Видаляє повідомлення за ID
   */
  async deleteNotification(id) {
    return this.wrapOperation(async () => {
      const store = this.getStore('notifications', 'readwrite');
      return await this.promisifyRequest(store.delete(id));
    }, 'deleteNotification');
  }

  /**
   * Видаляє всі повідомлення
   */
  async clearNotifications() {
    return this.wrapOperation(async () => {
      const store = this.getStore('notifications', 'readwrite');
      return await this.promisifyRequest(store.clear());
    }, 'clearNotifications');
  }

  /**
   * Отримує кількість повідомлень
   */
  async getNotificationsCount() {
    return this.wrapOperation(async () => {
      const store = this.getStore('notifications');
      return await this.promisifyRequest(store.count());
    }, 'getNotificationsCount');
  }

  /**
   * Отримує кількість непрочитаних повідомлень
   */
  async getUnreadCount() {
    return this.wrapOperation(async () => {
      const store = this.getStore('notifications');
      const index = store.index('DnIsRead');
      const range = IDBKeyRange.only(false);
      return await this.promisifyRequest(index.count(range));
    }, 'getUnreadCount');
  }

  // === SYNC METADATA ===

  /**
   * Зберігає метадані синхронізації
   */
  async saveSyncMetadata(key, value) {
    return this.wrapOperation(async () => {
      const store = this.getStore('syncMetadata', 'readwrite');
      return await this.promisifyRequest(store.put({ key, value, timestamp: new Date().toISOString() }));
    }, 'saveSyncMetadata');
  }

  /**
   * Отримує метадані синхронізації
   */
  async getSyncMetadata(key) {
    return this.wrapOperation(async () => {
      const store = this.getStore('syncMetadata');
      const result = await this.promisifyRequest(store.get(key));
      return result?.value || null;
    }, 'getSyncMetadata');
  }

  /**
   * Видаляє метадані синхронізації
   */
  async deleteSyncMetadata(key) {
    return this.wrapOperation(async () => {
      const store = this.getStore('syncMetadata', 'readwrite');
      return await this.promisifyRequest(store.delete(key));
    }, 'deleteSyncMetadata');
  }

  // === APP USER ===

  /**
   * Зберігає дані користувача
   */
  async saveAppUser(user) {
    return this.wrapOperation(async () => {
      const store = this.getStore('appUser', 'readwrite');
      return await this.promisifyRequest(store.put(user));
    }, 'saveAppUser');
  }

  /**
   * Отримує дані користувача
   */
  async getAppUser(id) {
    return this.wrapOperation(async () => {
      const store = this.getStore('appUser');
      return await this.promisifyRequest(store.get(id));
    }, 'getAppUser');
  }

  /**
   * Отримує всіх користувачів (зазвичай буде один)
   */
  async getAllAppUsers() {
    return this.wrapOperation(async () => {
      const store = this.getStore('appUser');
      return await this.promisifyRequest(store.getAll());
    }, 'getAllAppUsers');
  }

  // === UTILITY METHODS ===

  /**
   * Промісифікує IDBRequest
   */
  promisifyRequest(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Промісифікує IDBTransaction
   */
  promisifyTransaction(transaction) {
    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(new Error('Transaction aborted'));
    });
  }

  /**
   * Обгортає операцію в обробку помилок
   */
  async wrapOperation(operation, context) {
    try {
      return await operation();
    } catch (error) {
      throw errorHandler.handle(error, `DBManager.${context}`);
    }
  }

  /**
   * Закриває з'єднання з базою даних
   */
  close() {
    if (this.db) {
      this.db.close();
      this.db = null;
      logger.info('Database connection closed');
    }
  }

  /**
   * Видаляє базу даних повністю
   */
  async deleteDatabase() {
    this.close();
    
    return new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase(this.dbName);
      
      request.onsuccess = () => {
        logger.info('Database deleted successfully');
        resolve();
      };
      
      request.onerror = () => reject(request.error);
      request.onblocked = () => {
        logger.warn('Database deletion blocked');
      };
    });
  }
}

// Експорт синглтона
export const dbManager = new DBManager();
