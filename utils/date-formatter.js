/**
 * Форматування дат з підтримкою локалізації
 */

export class DateFormatter {
  constructor() {
    this.locale = 'en';
  }

  /**
   * Встановлює локаль для форматування
   * @param {string} locale - Локаль (uk, en, pl)
   */
  setLocale(locale) {
    this.locale = locale;
  }

  /**
   * Форматує дату відносно поточного часу
   * @param {string|Date} dateString - Дата для форматування
   * @returns {string} - Відформатована строка
   */
  formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now - date;
    
    // Менше хвилини
    if (diff < 60000) {
      return this.translate('just_now');
    }
    
    // Менше години
    if (diff < 3600000) {
      const minutes = Math.floor(diff / 60000);
      return `${minutes} ${this.translate('minutes_ago')}`;
    }
    
    // Менше доби
    if (diff < 86400000) {
      const hours = Math.floor(diff / 3600000);
      return `${hours} ${this.translate('hours_ago')}`;
    }
    
    // Сьогодні
    if (date.toDateString() === now.toDateString()) {
      return this.formatTime(date);
    }
    
    // Вчора
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) {
      return `${this.translate('yesterday')}, ${this.formatTime(date)}`;
    }
    
    // Більше доби
    return this.formatFullDate(date);
  }

  /**
   * Форматує тільки час
   * @param {Date} date - Дата
   * @returns {string} - Час у форматі HH:MM
   */
  formatTime(date) {
    return date.toLocaleTimeString(this.getLocaleString(), {
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  /**
   * Форматує повну дату з часом
   * @param {Date} date - Дата
   * @returns {string} - Дата у форматі DD.MM.YYYY HH:MM
   */
  formatFullDate(date) {
    return date.toLocaleString(this.getLocaleString(), {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  /**
   * Форматує дату без часу
   * @param {Date} date - Дата
   * @returns {string} - Дата у форматі DD.MM.YYYY
   */
  formatDateOnly(date) {
    return date.toLocaleDateString(this.getLocaleString(), {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  /**
   * Форматує дату для відображення в списку (короткий формат)
   * @param {string|Date} dateString - Дата для форматування
   * @returns {string} - Коротке представлення дати
   */
  formatShort(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now - date;
    
    // Менше години - показати "X хвилин тому"
    if (diff < 3600000) {
      const minutes = Math.floor(diff / 60000);
      if (minutes < 1) return this.translate('just_now');
      return `${minutes}${this.translate('min_short')}`;
    }
    
    // Сьогодні - показати час
    if (date.toDateString() === now.toDateString()) {
      return this.formatTime(date);
    }
    
    // Вчора
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) {
      return this.translate('yesterday');
    }
    
    // Цього року - показати день і місяць
    if (date.getFullYear() === now.getFullYear()) {
      return date.toLocaleDateString(this.getLocaleString(), {
        day: 'numeric',
        month: 'short'
      });
    }
    
    // Інший рік - показати день, місяць, рік
    return date.toLocaleDateString(this.getLocaleString(), {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  }

  /**
   * Отримує строкове представлення локалі для Date API
   */
  getLocaleString() {
    const localeMap = {
      'uk': 'uk-UA',
      'en': 'en-US',
      'pl': 'pl-PL'
    };
    return localeMap[this.locale] || 'en-US';
  }

  /**
   * Отримує переклад для ключа
   * @param {string} key - Ключ перекладу
   */
  translate(key) {
    const translations = {
      'uk': {
        'just_now': 'щойно',
        'minutes_ago': 'хв тому',
        'hours_ago': 'год тому',
        'yesterday': 'вчора',
        'min_short': 'хв'
      },
      'en': {
        'just_now': 'just now',
        'minutes_ago': 'min ago',
        'hours_ago': 'h ago',
        'yesterday': 'yesterday',
        'min_short': 'm'
      },
      'pl': {
        'just_now': 'właśnie teraz',
        'minutes_ago': 'min temu',
        'hours_ago': 'godz temu',
        'yesterday': 'wczoraj',
        'min_short': 'm'
      }
    };

    return translations[this.locale]?.[key] || translations['en'][key] || key;
  }

  /**
   * Парсить ISO дату від Creatio
   * @param {string} isoString - ISO строка дати
   * @returns {Date} - Об'єкт Date
   */
  parseCreatioDate(isoString) {
    return new Date(isoString);
  }

  /**
   * Конвертує Date в ISO строку для Creatio API
   * @param {Date} date - Об'єкт Date
   * @returns {string} - ISO строка
   */
  toCreatioDate(date) {
    return date.toISOString();
  }

  /**
   * Отримує поточний timestamp у ISO форматі
   * @returns {string} - ISO строка поточного часу
   */
  now() {
    return new Date().toISOString();
  }

  /**
   * Додає дні до дати
   * @param {Date} date - Початкова дата
   * @param {number} days - Кількість днів
   * @returns {Date} - Нова дата
   */
  addDays(date, days) {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  }

  /**
   * Додає години до дати
   * @param {Date} date - Початкова дата
   * @param {number} hours - Кількість годин
   * @returns {Date} - Нова дата
   */
  addHours(date, hours) {
    const result = new Date(date);
    result.setHours(result.getHours() + hours);
    return result;
  }

  /**
   * Перевіряє чи дата в майбутньому
   * @param {string|Date} dateString - Дата для перевірки
   * @returns {boolean}
   */
  isFuture(dateString) {
    const date = new Date(dateString);
    return date > new Date();
  }

  /**
   * Перевіряє чи дата в минулому
   * @param {string|Date} dateString - Дата для перевірки
   * @returns {boolean}
   */
  isPast(dateString) {
    const date = new Date(dateString);
    return date < new Date();
  }

  /**
   * Отримує різницю між двома датами у днях
   * @param {Date} date1 - Перша дата
   * @param {Date} date2 - Друга дата
   * @returns {number} - Кількість днів
   */
  getDaysDifference(date1, date2) {
    const diffTime = Math.abs(date2 - date1);
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }
}

// Експорт синглтона
export const dateFormatter = new DateFormatter();
