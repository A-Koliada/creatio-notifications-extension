/**
 * Загальні допоміжні функції для Chrome Extension
 */

/**
 * Затримка виконання (sleep)
 * @param {number} ms - Мілісекунди
 */
export function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Debounce функція
 * @param {Function} func - Функція для виконання
 * @param {number} wait - Затримка в мс
 */
export function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

/**
 * Throttle функція
 * @param {Function} func - Функція для виконання
 * @param {number} limit - Мінімальний інтервал в мс
 */
export function throttle(func, limit) {
  let inThrottle;
  return function(...args) {
    if (!inThrottle) {
      func.apply(this, args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
}

/**
 * Глибоке клонування об'єкта
 * @param {Object} obj - Об'єкт для клонування
 */
export function deepClone(obj) {
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }
  
  if (obj instanceof Date) {
    return new Date(obj.getTime());
  }
  
  if (obj instanceof Array) {
    return obj.map(item => deepClone(item));
  }
  
  if (obj instanceof Object) {
    const clonedObj = {};
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        clonedObj[key] = deepClone(obj[key]);
      }
    }
    return clonedObj;
  }
}

/**
 * Перевірка чи об'єкт порожній
 * @param {Object} obj - Об'єкт для перевірки
 */
export function isEmpty(obj) {
  if (obj == null) return true;
  if (Array.isArray(obj) || typeof obj === 'string') return obj.length === 0;
  if (obj instanceof Map || obj instanceof Set) return obj.size === 0;
  return Object.keys(obj).length === 0;
}

/**
 * Безпечне парсення JSON
 * @param {string} jsonString - JSON строка
 * @param {*} defaultValue - Значення за замовчуванням при помилці
 */
export function safeJsonParse(jsonString, defaultValue = null) {
  try {
    return JSON.parse(jsonString);
  } catch (error) {
    return defaultValue;
  }
}

/**
 * Генерація UUID v4
 */
export function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

/**
 * Форматування числа з розділювачами тисяч
 * @param {number} num - Число для форматування
 */
export function formatNumber(num) {
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * Truncate текст до певної довжини
 * @param {string} text - Текст
 * @param {number} maxLength - Максимальна довжина
 */
export function truncate(text, maxLength = 100) {
  if (!text || text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}

/**
 * Escape HTML спеціальних символів
 * @param {string} text - Текст для escape
 */
export function escapeHtml(text) {
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, m => map[m]);
}

/**
 * Отримання query параметрів з URL
 * @param {string} url - URL або query string
 */
export function getQueryParams(url) {
  const params = {};
  const queryString = url.includes('?') ? url.split('?')[1] : url;
  
  if (!queryString) return params;
  
  queryString.split('&').forEach(param => {
    const [key, value] = param.split('=');
    params[decodeURIComponent(key)] = decodeURIComponent(value || '');
  });
  
  return params;
}

/**
 * Побудова query string з об'єкта
 * @param {Object} params - Об'єкт з параметрами
 */
export function buildQueryString(params) {
  return Object.keys(params)
    .filter(key => params[key] != null)
    .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(params[key])}`)
    .join('&');
}

/**
 * Перевірка чи URL є валідним
 * @param {string} url - URL для перевірки
 */
export function isValidUrl(url) {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

/**
 * Отримання hostname з URL
 * @param {string} url - URL
 */
export function getHostname(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

/**
 * Chunk масив на менші частини
 * @param {Array} array - Масив
 * @param {number} size - Розмір chunk
 */
export function chunkArray(array, size) {
  const chunks = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

/**
 * Видалення дублікатів з масиву
 * @param {Array} array - Масив
 * @param {string|Function} key - Ключ для порівняння або функція
 */
export function uniqueArray(array, key = null) {
  if (!key) {
    return [...new Set(array)];
  }
  
  const seen = new Set();
  return array.filter(item => {
    const keyValue = typeof key === 'function' ? key(item) : item[key];
    if (seen.has(keyValue)) {
      return false;
    }
    seen.add(keyValue);
    return true;
  });
}

/**
 * Сортування масиву об'єктів за полем
 * @param {Array} array - Масив об'єктів
 * @param {string} field - Поле для сортування
 * @param {boolean} ascending - Напрямок сортування
 */
export function sortByField(array, field, ascending = true) {
  return [...array].sort((a, b) => {
    const aVal = a[field];
    const bVal = b[field];
    
    if (aVal < bVal) return ascending ? -1 : 1;
    if (aVal > bVal) return ascending ? 1 : -1;
    return 0;
  });
}

/**
 * Групування масиву об'єктів за полем
 * @param {Array} array - Масив об'єктів
 * @param {string|Function} key - Поле або функція для групування
 */
export function groupBy(array, key) {
  return array.reduce((result, item) => {
    const groupKey = typeof key === 'function' ? key(item) : item[key];
    if (!result[groupKey]) {
      result[groupKey] = [];
    }
    result[groupKey].push(item);
    return result;
  }, {});
}

/**
 * Перевірка чи браузер підтримує певний API
 * @param {string} api - Назва API (наприклад, 'notifications')
 */
export function isApiSupported(api) {
  return typeof chrome !== 'undefined' && chrome[api] !== undefined;
}

/**
 * Отримання версії розширення
 */
export function getExtensionVersion() {
  return chrome.runtime.getManifest().version;
}

/**
 * Відкриття URL в новій вкладці
 * @param {string} url - URL для відкриття
 */
export async function openInNewTab(url) {
  return chrome.tabs.create({ url });
}

/**
 * Копіювання тексту в буфер обміну
 * @param {string} text - Текст для копіювання
 */
export async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * Отримання поточної активної вкладки
 */
export async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

/**
 * Перевірка чи значення є Promise
 * @param {*} value - Значення для перевірки
 */
export function isPromise(value) {
  return value && typeof value.then === 'function';
}
