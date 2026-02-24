/**
 * Централізована система логування для Chrome Extension
 * Підтримує різні рівні логування та форматування
 */

class Logger {
  constructor() {
    this.levels = {
      DEBUG: 0,
      INFO: 1,
      WARN: 2,
      ERROR: 3
    };
    
    this.currentLevel = this.levels.INFO;
    this.prefix = '[Creatio Notifications]';
  }

  /**
   * Встановлює рівень логування
   * @param {string} level - DEBUG, INFO, WARN, ERROR
   */
  setLevel(level) {
    if (this.levels[level] !== undefined) {
      this.currentLevel = this.levels[level];
    }
  }

  /**
   * Перевіряє чи увімкнено debug mode
   */
  async isDebugMode() {
    try {
      const { debugMode } = await chrome.storage.local.get('debugMode');
      return debugMode === true;
    } catch {
      return false;
    }
  }

  /**
   * Форматує повідомлення з timestamp
   */
  formatMessage(level, message, ...args) {
    const timestamp = new Date().toISOString();
    const formattedArgs = args.map(arg => this.formatArg(arg));
    
    return [`${this.prefix} [${level}] ${timestamp}`, message, ...formattedArgs];
  }

  formatArg(arg) {
    if (arg instanceof Error) {
      const stack = arg.stack || '';
      return `${arg.message}${stack ? `\n${stack}` : ''}`;
    }

    if (typeof arg === 'object' && arg !== null) {
      try {
        return JSON.stringify(arg, null, 2);
      } catch {
        return String(arg);
      }
    }

    return arg;
  }

  /**
   * DEBUG рівень
   */
  async debug(message, ...args) {
    if (this.currentLevel <= this.levels.DEBUG || await this.isDebugMode()) {
      console.log(...this.formatMessage('DEBUG', message, ...args));
    }
  }

  /**
   * INFO рівень
   */
  info(message, ...args) {
    if (this.currentLevel <= this.levels.INFO) {
      console.info(...this.formatMessage('INFO', message, ...args));
    }
  }

  /**
   * WARN рівень
   */
  warn(message, ...args) {
    if (this.currentLevel <= this.levels.WARN) {
      console.warn(...this.formatMessage('WARN', message, ...args));
    }
  }

  /**
   * ERROR рівень
   */
  error(message, ...args) {
    if (this.currentLevel <= this.levels.ERROR) {
      console.error(...this.formatMessage('ERROR', message, ...args));
    }
  }

  /**
   * Групування логів
   */
  group(label) {
    console.group(`${this.prefix} ${label}`);
  }

  groupEnd() {
    console.groupEnd();
  }

  /**
   * Логування з таблицею
   */
  table(data) {
    console.table(data);
  }

  /**
   * Вимірювання часу виконання
   */
  time(label) {
    console.time(`${this.prefix} ${label}`);
  }

  timeEnd(label) {
    console.timeEnd(`${this.prefix} ${label}`);
  }
}

// Експорт синглтона
export const logger = new Logger();
