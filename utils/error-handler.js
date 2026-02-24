/**
 * Централізована обробка помилок
 * Класифікує помилки та надає користувачу зрозумілі повідомлення
 */

import { logger } from './logger.js';

export class ErrorHandler {
  constructor() {
    this.errorTypes = {
      NETWORK: 'network',
      AUTH: 'auth',
      STORAGE: 'storage',
      VALIDATION: 'validation',
      API: 'api',
      UNKNOWN: 'unknown'
    };
  }

  /**
   * Класифікує помилку за типом
   */
  classifyError(error) {
    // Network errors
    if (error.message?.includes('fetch') || 
        error.message?.includes('network') ||
        error.message?.includes('Failed to fetch')) {
      return this.errorTypes.NETWORK;
    }

    // Auth errors
    if (error.message?.includes('401') || 
        error.message?.includes('unauthorized') ||
        error.message?.includes('authentication')) {
      return this.errorTypes.AUTH;
    }

    // Storage errors
    if (error.message?.includes('storage') || 
        error.message?.includes('IndexedDB') ||
        error.name === 'QuotaExceededError') {
      return this.errorTypes.STORAGE;
    }

    // Validation errors
    if (error.message?.includes('validation') || 
        error.message?.includes('invalid')) {
      return this.errorTypes.VALIDATION;
    }

    // API errors
    if (error.message?.includes('API') || 
        error.response) {
      return this.errorTypes.API;
    }

    return this.errorTypes.UNKNOWN;
  }

  /**
   * Отримує користувацьке повідомлення для помилки
   */
  getUserMessage(error, errorType) {
    const messages = {
      [this.errorTypes.NETWORK]: 'Network connection error. Please check your internet connection.',
      [this.errorTypes.AUTH]: 'Authentication error. Please log in to Creatio.',
      [this.errorTypes.STORAGE]: 'Storage error. Please clear browser cache and try again.',
      [this.errorTypes.VALIDATION]: 'Invalid data provided. Please check your input.',
      [this.errorTypes.API]: 'Creatio API error. Please try again later.',
      [this.errorTypes.UNKNOWN]: 'An unexpected error occurred. Please try again.'
    };

    return messages[errorType] || messages[this.errorTypes.UNKNOWN];
  }

  /**
   * Обробляє помилку: логує та повертає користувацьке повідомлення
   */
  handle(error, context = '') {
    const errorType = this.classifyError(error);
    const userMessage = this.getUserMessage(error, errorType);

    // Логування
    logger.error(`Error in ${context || 'unknown context'}:`, {
      type: errorType,
      message: error.message,
      stack: error.stack,
      error: error
    });

    return {
      type: errorType,
      message: userMessage,
      originalError: error,
      context: context
    };
  }

  /**
   * Обробляє async функцію з автоматичною обробкою помилок
   */
  async wrap(asyncFn, context = '') {
    try {
      return await asyncFn();
    } catch (error) {
      throw this.handle(error, context);
    }
  }

  /**
   * Показує помилку користувачу через UI
   */
  async showToUser(error, duration = 5000) {
    const handled = typeof error === 'object' && error.type 
      ? error 
      : this.handle(error);

    // Відправляємо повідомлення до UI для показу toast/alert
    try {
      await chrome.runtime.sendMessage({
        action: 'showError',
        data: {
          message: handled.message,
          type: handled.type,
          duration: duration
        }
      });
    } catch (e) {
      // Якщо не можемо відправити повідомлення, просто логуємо
      logger.error('Cannot show error to user:', e);
    }
  }

  /**
   * Створює помилку з типом
   */
  createError(type, message, originalError = null) {
    const error = new Error(message);
    error.type = type;
    error.originalError = originalError;
    return error;
  }

  /**
   * Перевіряє чи помилка є певного типу
   */
  isType(error, type) {
    return this.classifyError(error) === type;
  }

  /**
   * Retry логіка для функцій що можуть падати
   */
  async retry(asyncFn, options = {}) {
    const {
      maxAttempts = 3,
      delay = 1000,
      backoff = 2,
      context = ''
    } = options;

    let lastError;
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        logger.debug(`Attempt ${attempt}/${maxAttempts} for ${context}`);
        return await asyncFn();
      } catch (error) {
        lastError = error;
        
        if (attempt < maxAttempts) {
          const waitTime = delay * Math.pow(backoff, attempt - 1);
          logger.warn(`Attempt ${attempt} failed, retrying in ${waitTime}ms...`, error);
          await new Promise(resolve => setTimeout(resolve, waitTime));
        }
      }
    }

    throw this.handle(lastError, `${context} (after ${maxAttempts} attempts)`);
  }
}

// Експорт синглтона
export const errorHandler = new ErrorHandler();
