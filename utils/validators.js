/**
 * Валідатори для різних типів даних
 */

export class Validators {
  /**
   * Валідація URL
   * @param {string} url - URL для перевірки
   */
  static validateUrl(url) {
    try {
      const urlObj = new URL(url);
      return urlObj.protocol === 'https:';
    } catch {
      return false;
    }
  }

  /**
   * Валідація Creatio URL
   * @param {string} url - URL Creatio інстансу
   */
  static validateCreatioUrl(url) {
    if (!this.validateUrl(url)) {
      return { valid: false, error: 'Invalid URL format. Must use HTTPS.' };
    }
    
    // Перевірка що це Creatio URL (можна змінити паттерн)
    const validPatterns = [
      /creatio\.com/i,
      /\.creatio\./i,
      /bpmonline\.com/i
    ];
    
    const isCreatioUrl = validPatterns.some(pattern => pattern.test(url));
    
    if (!isCreatioUrl) {
      return { 
        valid: false, 
        error: 'URL must be a valid Creatio instance (e.g., https://yourcompany.creatio.com)' 
      };
    }
    
    return { valid: true };
  }

  /**
   * Валідація timeout значення
   * @param {*} value - Значення для перевірки
   */
  static validateTimeout(value) {
    const num = parseInt(value, 10);
    
    if (isNaN(num)) {
      return { valid: false, error: 'Timeout must be a number' };
    }
    
    if (num < 0) {
      return { valid: false, error: 'Timeout must be 0 or greater (0 = manual close)' };
    }
    
    if (num > 300) {
      return { valid: false, error: 'Timeout must be 300 seconds or less' };
    }
    
    return { valid: true, value: num };
  }

  /**
   * Валідація repeat count
   * @param {*} value - Значення для перевірки
   */
  static validateRepeatCount(value) {
    // Дозволити Infinity
    if (value === 'Infinity' || value === Infinity) {
      return { valid: true, value: Infinity };
    }
    
    const num = parseInt(value, 10);
    
    if (isNaN(num)) {
      return { valid: false, error: 'Repeat count must be a number or Infinity' };
    }
    
    if (num < 0) {
      return { valid: false, error: 'Repeat count must be 0 or greater' };
    }
    
    if (num > 20) {
      return { valid: false, error: 'Repeat count must be 20 or less (or Infinity)' };
    }
    
    return { valid: true, value: num };
  }

  /**
   * Валідація інтервалу (bring to front)
   * @param {*} value - Значення для перевірки
   */
  static validateInterval(value) {
    const num = parseInt(value, 10);
    
    if (isNaN(num)) {
      return { valid: false, error: 'Interval must be a number' };
    }
    
    if (num < 5) {
      return { valid: false, error: 'Interval must be at least 5 seconds' };
    }
    
    if (num > 300) {
      return { valid: false, error: 'Interval must be 300 seconds or less' };
    }
    
    return { valid: true, value: num };
  }

  /**
   * Валідація HEX кольору
   * @param {string} color - HEX колір
   */
  static validateColor(color) {
    const hexRegex = /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;
    
    if (!hexRegex.test(color)) {
      return { valid: false, error: 'Invalid color format. Use HEX format (e.g., #FF0000)' };
    }
    
    return { valid: true };
  }

  /**
   * Валідація мови
   * @param {string} lang - Код мови
   */
  static validateLanguage(lang) {
    const supportedLanguages = ['uk', 'en', 'pl'];
    
    if (!supportedLanguages.includes(lang)) {
      return { 
        valid: false, 
        error: `Language must be one of: ${supportedLanguages.join(', ')}` 
      };
    }
    
    return { valid: true };
  }

  /**
   * Валідація sync interval
   * @param {*} value - Значення для перевірки (в хвилинах)
   */
  static validateSyncInterval(value) {
    const num = parseFloat(value);
    
    if (isNaN(num)) {
      return { valid: false, error: 'Sync interval must be a number' };
    }
    
    if (num < 0.5) {
      return { valid: false, error: 'Sync interval must be at least 0.5 minutes (30 seconds)' };
    }
    
    if (num > 60) {
      return { valid: false, error: 'Sync interval must be 60 minutes or less' };
    }
    
    return { valid: true, value: num };
  }

  /**
   * Валідація email
   * @param {string} email - Email адреса
   */
  static validateEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    
    if (!emailRegex.test(email)) {
      return { valid: false, error: 'Invalid email format' };
    }
    
    return { valid: true };
  }

  /**
   * Валідація не порожньої строки
   * @param {string} value - Значення для перевірки
   * @param {string} fieldName - Назва поля для повідомлення про помилку
   */
  static validateNotEmpty(value, fieldName = 'Field') {
    if (!value || value.trim().length === 0) {
      return { valid: false, error: `${fieldName} cannot be empty` };
    }
    
    return { valid: true };
  }

  /**
   * Валідація довжини строки
   * @param {string} value - Значення для перевірки
   * @param {number} min - Мінімальна довжина
   * @param {number} max - Максимальна довжина
   */
  static validateLength(value, min = 0, max = Infinity) {
    const length = value ? value.length : 0;
    
    if (length < min) {
      return { valid: false, error: `Minimum length is ${min} characters` };
    }
    
    if (length > max) {
      return { valid: false, error: `Maximum length is ${max} characters` };
    }
    
    return { valid: true };
  }

  /**
   * Валідація числового діапазону
   * @param {*} value - Значення для перевірки
   * @param {number} min - Мінімальне значення
   * @param {number} max - Максимальне значення
   */
  static validateRange(value, min, max) {
    const num = typeof value === 'number' ? value : parseFloat(value);
    
    if (isNaN(num)) {
      return { valid: false, error: 'Value must be a number' };
    }
    
    if (num < min || num > max) {
      return { valid: false, error: `Value must be between ${min} and ${max}` };
    }
    
    return { valid: true, value: num };
  }

  /**
   * Валідація об'єкта налаштувань
   * @param {Object} settings - Об'єкт налаштувань
   */
  static validateSettings(settings) {
    const errors = [];

    // Перевірка creatioUrl
    if (settings.creatioUrl) {
      const urlValidation = this.validateCreatioUrl(settings.creatioUrl);
      if (!urlValidation.valid) {
        errors.push({ field: 'creatioUrl', error: urlValidation.error });
      }
    }

    // Перевірка syncInterval
    if (settings.syncInterval !== undefined) {
      const intervalValidation = this.validateSyncInterval(settings.syncInterval);
      if (!intervalValidation.valid) {
        errors.push({ field: 'syncInterval', error: intervalValidation.error });
      }
    }

    // Перевірка notificationTimeout
    if (settings.notificationTimeout !== undefined) {
      const timeoutValidation = this.validateTimeout(settings.notificationTimeout);
      if (!timeoutValidation.valid) {
        errors.push({ field: 'notificationTimeout', error: timeoutValidation.error });
      }
    }

    // Перевірка repeatCount
    if (settings.repeatCount !== undefined) {
      const repeatValidation = this.validateRepeatCount(settings.repeatCount);
      if (!repeatValidation.valid) {
        errors.push({ field: 'repeatCount', error: repeatValidation.error });
      }
    }

    // Перевірка bringToFrontInterval
    if (settings.bringToFrontInterval !== undefined) {
      const intervalValidation = this.validateInterval(settings.bringToFrontInterval);
      if (!intervalValidation.valid) {
        errors.push({ field: 'bringToFrontInterval', error: intervalValidation.error });
      }
    }

    // Перевірка language
    if (settings.language) {
      const langValidation = this.validateLanguage(settings.language);
      if (!langValidation.valid) {
        errors.push({ field: 'language', error: langValidation.error });
      }
    }

    // Перевірка кольорів повідомлень
    if (settings.notificationColors) {
      for (const [type, color] of Object.entries(settings.notificationColors)) {
        const colorValidation = this.validateColor(color);
        if (!colorValidation.valid) {
          errors.push({ field: `notificationColors.${type}`, error: colorValidation.error });
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors: errors
    };
  }

  /**
   * Валідація GUID (UUID)
   * @param {string} guid - GUID для перевірки
   */
  static validateGuid(guid) {
    const guidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    
    if (!guidRegex.test(guid)) {
      return { valid: false, error: 'Invalid GUID format' };
    }
    
    return { valid: true };
  }
}
