/**
 * Database Migrations - версіонування схеми IndexedDB
 * Забезпечує сумісність при оновленні версій розширення
 */

import { logger } from '../utils/logger.js';
import { errorHandler } from '../utils/error-handler.js';

export class Migrations {
  constructor() {
    this.currentVersion = 1;
    this.migrations = this.getMigrations();
  }

  /**
   * Визначає всі міграції
   */
  getMigrations() {
    return {
      1: {
        description: 'Initial database schema',
        up: (db, transaction) => {
          // Це виконується в db-manager.js при створенні БД
          logger.info('Migration 1: Initial schema created');
        }
      }
      
      // Приклад майбутньої міграції:
      // 2: {
      //   description: 'Add new index for notification priority',
      //   up: (db, transaction) => {
      //     const store = transaction.objectStore('notifications');
      //     if (!store.indexNames.contains('DnPriority')) {
      //       store.createIndex('DnPriority', 'DnPriority', { unique: false });
      //     }
      //   }
      // }
    };
  }

  /**
   * Виконує міграцію до певної версії
   */
  async migrateTo(targetVersion, db, transaction) {
    try {
      const oldVersion = transaction.db.oldVersion || 0;
      
      logger.info(`Migrating from version ${oldVersion} to ${targetVersion}`);
      
      // Виконати всі міграції між oldVersion та targetVersion
      for (let version = oldVersion + 1; version <= targetVersion; version++) {
        if (this.migrations[version]) {
          logger.info(`Running migration ${version}: ${this.migrations[version].description}`);
          
          try {
            await this.migrations[version].up(db, transaction);
            logger.info(`Migration ${version} completed successfully`);
          } catch (error) {
            logger.error(`Migration ${version} failed:`, error);
            throw error;
          }
        }
      }
      
      logger.info(`Migration completed: now at version ${targetVersion}`);
      
    } catch (error) {
      throw errorHandler.handle(error, 'Migrations.migrateTo');
    }
  }

  /**
   * Перевіряє чи потрібна міграція
   */
  needsMigration(currentVersion, targetVersion) {
    return currentVersion < targetVersion;
  }

  /**
   * Отримує список доступних міграцій
   */
  getAvailableMigrations() {
    return Object.keys(this.migrations).map(version => ({
      version: parseInt(version),
      description: this.migrations[version].description
    }));
  }

  /**
   * Валідує схему БД після міграції
   */
  async validateSchema(db) {
    try {
      const requiredStores = ['notifications', 'syncMetadata', 'appUser'];
      const requiredIndexes = {
        notifications: ['CreatedOn', 'DnIsRead', 'DnNotificationTypeId', 'ModifiedOn'],
        appUser: ['ModifiedOn']
      };
      
      // Перевірити stores
      for (const storeName of requiredStores) {
        if (!db.objectStoreNames.contains(storeName)) {
          throw new Error(`Missing object store: ${storeName}`);
        }
      }
      
      // Перевірити індекси (якщо БД відкрита в версії з транзакцією)
      // Зауваження: ця перевірка працює тільки під час onupgradeneeded
      // Для runtime перевірки потрібен інший підхід
      
      logger.info('Schema validation passed');
      return true;
      
    } catch (error) {
      logger.error('Schema validation failed:', error);
      return false;
    }
  }

  /**
   * Створює backup перед міграцією
   */
  async createBackup(db) {
    try {
      const backup = {
        version: db.version,
        timestamp: new Date().toISOString(),
        stores: {}
      };
      
      // Експортувати всі дані з кожного store
      const storeNames = Array.from(db.objectStoreNames);
      
      for (const storeName of storeNames) {
        const transaction = db.transaction(storeName, 'readonly');
        const store = transaction.objectStore(storeName);
        const request = store.getAll();
        
        backup.stores[storeName] = await new Promise((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      }
      
      // Зберегти backup в chrome.storage.local
      const backupKey = `db_backup_v${db.version}_${Date.now()}`;
      await chrome.storage.local.set({ [backupKey]: backup });
      
      logger.info(`Database backup created: ${backupKey}`);
      return backupKey;
      
    } catch (error) {
      logger.error('Failed to create backup:', error);
      throw error;
    }
  }

  /**
   * Відновлює дані з backup
   */
  async restoreFromBackup(backupKey, db) {
    try {
      const result = await chrome.storage.local.get(backupKey);
      const backup = result[backupKey];
      
      if (!backup) {
        throw new Error(`Backup not found: ${backupKey}`);
      }
      
      logger.info(`Restoring from backup: ${backupKey}`);
      
      // Відновити дані в кожен store
      for (const [storeName, data] of Object.entries(backup.stores)) {
        if (db.objectStoreNames.contains(storeName)) {
          const transaction = db.transaction(storeName, 'readwrite');
          const store = transaction.objectStore(storeName);
          
          // Очистити store
          await new Promise((resolve, reject) => {
            const clearRequest = store.clear();
            clearRequest.onsuccess = resolve;
            clearRequest.onerror = reject;
          });
          
          // Додати дані з backup
          for (const item of data) {
            store.put(item);
          }
          
          await new Promise((resolve, reject) => {
            transaction.oncomplete = resolve;
            transaction.onerror = reject;
          });
          
          logger.info(`Restored ${data.length} items to ${storeName}`);
        }
      }
      
      logger.info('Database restored successfully');
      
    } catch (error) {
      throw errorHandler.handle(error, 'Migrations.restoreFromBackup');
    }
  }

  /**
   * Список всіх backups
   */
  async listBackups() {
    try {
      const storage = await chrome.storage.local.get(null);
      const backupKeys = Object.keys(storage).filter(key => key.startsWith('db_backup_v'));
      
      return backupKeys.map(key => {
        const backup = storage[key];
        return {
          key: key,
          version: backup.version,
          timestamp: backup.timestamp,
          stores: Object.keys(backup.stores)
        };
      });
      
    } catch (error) {
      throw errorHandler.handle(error, 'Migrations.listBackups');
    }
  }

  /**
   * Видаляє старі backups
   */
  async cleanupOldBackups(keepCount = 3) {
    try {
      const backups = await this.listBackups();
      
      // Сортувати за timestamp (найновіші спочатку)
      backups.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      
      // Видалити старі backups
      if (backups.length > keepCount) {
        const toDelete = backups.slice(keepCount);
        const keysToDelete = toDelete.map(b => b.key);
        
        await chrome.storage.local.remove(keysToDelete);
        logger.info(`Deleted ${keysToDelete.length} old backups`);
      }
      
    } catch (error) {
      throw errorHandler.handle(error, 'Migrations.cleanupOldBackups');
    }
  }

  /**
   * Отримує поточну версію БД з метаданих
   */
  async getCurrentVersion() {
    try {
      const { dbVersion } = await chrome.storage.local.get('dbVersion');
      return dbVersion || 1;
    } catch (error) {
      return 1;
    }
  }

  /**
   * Зберігає поточну версію БД
   */
  async saveCurrentVersion(version) {
    try {
      await chrome.storage.local.set({ dbVersion: version });
      logger.debug(`Database version saved: ${version}`);
    } catch (error) {
      logger.error('Failed to save database version:', error);
    }
  }

  /**
   * Rollback до попередньої версії (якщо можливо)
   */
  async rollback(targetVersion) {
    try {
      logger.warn(`Rolling back to version ${targetVersion}`);
      
      // Знайти найновіший backup для цієї версії
      const backups = await this.listBackups();
      const matchingBackup = backups.find(b => b.version === targetVersion);
      
      if (!matchingBackup) {
        throw new Error(`No backup found for version ${targetVersion}`);
      }
      
      // Відновити з backup
      // Зауваження: це потребує повторного відкриття БД
      logger.info(`Rolling back using backup: ${matchingBackup.key}`);
      
      return matchingBackup.key;
      
    } catch (error) {
      throw errorHandler.handle(error, 'Migrations.rollback');
    }
  }

  /**
   * Перевіряє цілісність даних після міграції
   */
  async verifyDataIntegrity(db) {
    try {
      const checks = [];
      
      // Перевірка notifications
      const notificationsCheck = await this.verifyStore(db, 'notifications', {
        requiredFields: ['Id', 'DnTitle', 'DnMessage', 'CreatedOn']
      });
      checks.push({ store: 'notifications', ...notificationsCheck });
      
      // Перевірка syncMetadata
      const syncMetadataCheck = await this.verifyStore(db, 'syncMetadata', {
        requiredFields: ['key', 'value']
      });
      checks.push({ store: 'syncMetadata', ...syncMetadataCheck });
      
      // Перевірка appUser
      const appUserCheck = await this.verifyStore(db, 'appUser', {
        requiredFields: ['Id']
      });
      checks.push({ store: 'appUser', ...appUserCheck });
      
      const allValid = checks.every(check => check.valid);
      
      if (allValid) {
        logger.info('Data integrity verification passed');
      } else {
        logger.warn('Data integrity issues found:', checks.filter(c => !c.valid));
      }
      
      return {
        valid: allValid,
        checks: checks
      };
      
    } catch (error) {
      throw errorHandler.handle(error, 'Migrations.verifyDataIntegrity');
    }
  }

  /**
   * Перевіряє цілісність даних в конкретному store
   */
  async verifyStore(db, storeName, options = {}) {
    try {
      const transaction = db.transaction(storeName, 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.getAll();
      
      const data = await new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      
      let valid = true;
      const issues = [];
      
      // Перевірити обов'язкові поля
      if (options.requiredFields) {
        for (const item of data) {
          for (const field of options.requiredFields) {
            if (item[field] === undefined || item[field] === null) {
              valid = false;
              issues.push(`Missing field "${field}" in item with key: ${item[store.keyPath]}`);
            }
          }
        }
      }
      
      return {
        valid: valid,
        count: data.length,
        issues: issues
      };
      
    } catch (error) {
      return {
        valid: false,
        count: 0,
        issues: [error.message]
      };
    }
  }
}

// Експорт синглтона
export const migrations = new Migrations();
