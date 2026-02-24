/**
 * Lightweight event bus for cross-module communication inside the extension.
 */

import { logger } from './logger.js';

class EventBus {
  constructor() {
    this.listeners = new Map();
  }

  /**
   * Subscribe to an event name.
   * @param {string} event
   * @param {(payload:any) => void} handler
   * @returns {() => void} unsubscribe function
   */
  on(event, handler) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }

    const handlers = this.listeners.get(event);
    handlers.add(handler);

    return () => {
      handlers.delete(handler);
      if (handlers.size === 0) {
        this.listeners.delete(event);
      }
    };
  }

  /**
   * Emit an event with optional payload.
   * @param {string} event
   * @param {any} payload
   */
  emit(event, payload) {
    const handlers = this.listeners.get(event);
    if (!handlers || handlers.size === 0) {
      return;
    }

    handlers.forEach(handler => {
      try {
        handler(payload);
      } catch (error) {
        logger.error(`Event handler failed for ${event}:`, error);
      }
    });
  }
}

export const eventBus = new EventBus();
