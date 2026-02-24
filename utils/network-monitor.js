/**
 * Tracks browser network connectivity and emits events.
 */

import { logger } from './logger.js';
import { eventBus } from './event-bus.js';
import { connectionState } from './connection-state.js';

class NetworkMonitor {
  constructor() {
    this.isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    this.listeners = new Set();

    this.handleOnline = this.handleOnline.bind(this);
    this.handleOffline = this.handleOffline.bind(this);

    if (typeof globalThis !== 'undefined' && globalThis.addEventListener) {
      globalThis.addEventListener('online', this.handleOnline);
      globalThis.addEventListener('offline', this.handleOffline);
    }
  }

  handleOnline() {
    this.isOnline = true;
    logger.info('Network status: ONLINE');
    eventBus.emit('network:online');
    this.listeners.forEach(listener => listener('online'));
  }

  handleOffline() {
    this.isOnline = false;
    logger.warn('Network status: OFFLINE');
    eventBus.emit('network:offline');
    this.listeners.forEach(listener => listener('offline'));
    connectionState.transition('error', { error: 'No internet connection' }).catch(() => {});
  }

  addListener(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getStatus() {
    return this.isOnline;
  }
}

export const networkMonitor = new NetworkMonitor();
