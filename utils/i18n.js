/**
 * Система інтернаціоналізації (i18n)
 * Підтримує мови: українська (uk), англійська (en), польська (pl)
 */

import { logger } from './logger.js';

export class I18n {
  constructor() {
    this.currentLocale = 'en';
    this.translations = {};
    this.fallbackLocale = 'en';
  }

  /**
   * Ініціалізує i18n систему
   */
  async init() {
    try {
      // Отримати збережену мову з налаштувань
      const { language } = await chrome.storage.sync.get('language');

      if (language) {
        this.currentLocale = language;
      } else {
        // Визначити мову браузера
        this.currentLocale = this.detectBrowserLanguage();
      }

      // Завантажити переклади
      await this.loadTranslations(this.currentLocale);

      logger.info(`i18n initialized with locale: ${this.currentLocale}`);

    } catch (error) {
      logger.error('Error initializing i18n:', error);
      this.currentLocale = this.fallbackLocale;
    }
  }

  /**
   * Визначає мову браузера
   */
  detectBrowserLanguage() {
    const browserLang = navigator.language || navigator.userLanguage;
    const langCode = browserLang.split('-')[0].toLowerCase();

    // Перевірити чи підтримується мова
    const supportedLanguages = ['uk', 'en', 'pl'];
    return supportedLanguages.includes(langCode) ? langCode : 'en';
  }

  /**
   * Завантажує переклади для вказаної мови
   * @param {string} locale - Код мови
   */
  async loadTranslations(locale) {
    try {
      const url = chrome.runtime.getURL(`assets/locales/${locale}.json`);
      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(`Failed to load translations for ${locale}`);
      }

      this.translations[locale] = await response.json();
      logger.debug(`Loaded translations for ${locale}`);

    } catch (error) {
      logger.error(`Error loading translations for ${locale}:`, error);

      // Якщо не вдалося завантажити, спробувати fallback
      if (locale !== this.fallbackLocale) {
        await this.loadTranslations(this.fallbackLocale);
      }
    }
  }

  /**
   * Змінює поточну мову
   * @param {string} locale - Код мови
   */
  async setLocale(locale) {
    if (this.currentLocale === locale && this.translations[locale]) {
      return;
    }

    // Завантажити переклади якщо ще не завантажені
    if (!this.translations[locale]) {
      await this.loadTranslations(locale);
    }

    this.currentLocale = locale;

    // Спеціальний фікс для української: примусове перезавантаження ресурсів
    if (locale === 'uk') {
      try {
        const ukUrl = chrome.runtime.getURL(`assets/locales/uk.json`);
        const res = await fetch(ukUrl);
        if (res.ok) {
          this.translations['uk'] = await res.json();
          logger.debug('Manual UK force-fetch completed');
        }
      } catch (err) {
        logger.error('Failed to force-fetch UK translations', err);
      }
    }

    // Зберегти вибір мови
    await chrome.storage.sync.set({ language: locale });

    logger.info(`Locale changed to: ${locale}`);

    // Оновити сторінку якщо ми в контексті DOM
    if (typeof document !== 'undefined') {
      this.translatePage();
    }
  }

  /**
   * Отримує поточну мову
   */
  getLocale() {
    return this.currentLocale;
  }

  /**
   * Отримує переклад для ключа
   * @param {string} key - Ключ перекладу (підтримує вкладеність через крапку)
   * @param {Object} params - Параметри для підстановки
   * @returns {string} - Перекладений текст
   */
  t(key, params = {}) {
    let translation = this.getNestedTranslation(key, this.currentLocale);

    // Якщо не знайдено, спробувати fallback
    if (!translation && this.currentLocale !== this.fallbackLocale) {
      translation = this.getNestedTranslation(key, this.fallbackLocale);
    }

    // Якщо все одно не знайдено, повернути ключ
    if (!translation) {
      logger.warn(`Translation not found for key: ${key}`);
      return key;
    }

    // Підставити параметри
    return this.interpolate(translation, params);
  }

  /**
   * Отримує вкладений переклад по ключу з крапкою
   * @param {string} key - Ключ з крапками (наприклад: "settings.sync.interval")
   * @param {string} locale - Локаль
   */
  getNestedTranslation(key, locale) {
    const keys = key.split('.');
    let value = this.translations[locale];

    for (const k of keys) {
      if (value && typeof value === 'object') {
        value = value[k];
      } else {
        return null;
      }
    }

    return value;
  }

  /**
   * Підставляє параметри в переклад
   * @param {string} text - Текст з плейсхолдерами {{param}}
   * @param {Object} params - Параметри
   */
  interpolate(text, params) {
    return text.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      return params[key] !== undefined ? params[key] : match;
    });
  }

  /**
   * Отримує переклад для множини
   * @param {string} key - Ключ перекладу
   * @param {number} count - Кількість
   * @param {Object} params - Додаткові параметри
   */
  tPlural(key, count, params = {}) {
    const pluralRules = new Intl.PluralRules(this.getLocaleString());
    const pluralForm = pluralRules.select(count);

    const pluralKey = `${key}.${pluralForm}`;
    return this.t(pluralKey, { count, ...params });
  }

  /**
   * Перевіряє чи існує переклад для ключа
   * @param {string} key - Ключ перекладу
   */
  has(key) {
    return this.getNestedTranslation(key, this.currentLocale) !== null;
  }

  /**
   * Отримує всі доступні мови
   */
  getAvailableLocales() {
    return ['uk', 'en', 'pl'];
  }

  /**
   * Отримує назву мови на її власній мові
   * @param {string} locale - Код мови
   */
  getLanguageName(locale) {
    const names = {
      'uk': 'Українська',
      'en': 'English',
      'pl': 'Polski'
    };
    return names[locale] || locale;
  }

  /**
   * Отримує строкове представлення локалі для Intl API
   */
  getLocaleString() {
    const localeMap = {
      'uk': 'uk-UA',
      'en': 'en-US',
      'pl': 'pl-PL'
    };
    return localeMap[this.currentLocale] || 'en-US';
  }

  /**
   * Форматує число згідно з локаллю
   * @param {number} number - Число для форматування
   * @param {Object} options - Опції для Intl.NumberFormat
   */
  formatNumber(number, options = {}) {
    return new Intl.NumberFormat(this.getLocaleString(), options).format(number);
  }

  /**
   * Форматує валюту згідно з локаллю
   * @param {number} amount - Сума
   * @param {string} currency - Код валюти (USD, EUR, UAH, PLN)
   */
  formatCurrency(amount, currency = 'USD') {
    return new Intl.NumberFormat(this.getLocaleString(), {
      style: 'currency',
      currency: currency
    }).format(amount);
  }

  /**
   * Форматує дату згідно з локаллю
   * @param {Date|string} date - Дата
   * @param {Object} options - Опції для Intl.DateTimeFormat
   */
  formatDate(date, options = {}) {
    const dateObj = date instanceof Date ? date : new Date(date);
    return new Intl.DateTimeFormat(this.getLocaleString(), options).format(dateObj);
  }

  /**
   * Отримує напрямок тексту для мови (ltr/rtl)
   */
  getTextDirection() {
    // Всі наші підтримувані мови - LTR
    return 'ltr';
  }

  /**
   * Перекладає всі елементи на сторінці з атрибутом data-i18n
   * @param {Document|HTMLElement} root - Кореневий елемент для пошуку
   */
  translatePage(root = document) {
    const elements = root.querySelectorAll('[data-i18n]');
    elements.forEach(el => {
      const key = el.getAttribute('data-i18n');
      const translation = this.t(key);

      if (el.tagName === 'INPUT' && (el.type === 'text' || el.type === 'url' || el.type === 'number')) {
        el.placeholder = translation;
      } else {
        el.textContent = translation;
      }
    });

    // Окремо обробити атрибути placeholder для тих, хто не має data-i18n як текст
    const placeholders = root.querySelectorAll('[data-i18n-placeholder]');
    placeholders.forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      el.placeholder = this.t(key);
    });

    // Окремо обробити title
    const titles = root.querySelectorAll('[data-i18n-title]');
    titles.forEach(el => {
      const key = el.getAttribute('data-i18n-title');
      el.title = this.t(key);
    });
  }
}

// Експорт синглтона
export const i18n = new I18n();
