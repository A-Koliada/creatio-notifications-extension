/**
 * Keeps track of Creatio connection state and notifies listeners/UI.
 */

import { logger } from './logger.js';
import { eventBus } from './event-bus.js';

class ConnectionState {
  constructor() {
    this.state = 'disconnected';
    this.details = null;
  }

  getState() {
    return {
      state: this.state,
      details: this.details
    };
  }

  /**
   * Backward-compatible alias used by background/service-worker.
   */
  getStatus() {
    return this.getState();
  }

  /**
   * Transition to a new state and notify interested parties.
   * @param {'disconnected'|'connecting'|'connected'|'error'} nextState
   * @param {Record<string, any>=} details
   */
  async transition(nextState, details = null) {
    if (this.state === nextState && JSON.stringify(this.details) === JSON.stringify(details)) {
      return;
    }

    this.state = nextState;
    this.details = details;

    logger.info(`Connection state changed: ${nextState}`, details || {});
    eventBus.emit('connection:state', { state: nextState, details });

    try {
      await chrome.runtime.sendMessage({
        action: 'connectionStatusChanged',
        data: { state: nextState, details }
      });
    } catch {
      // Ignore - popup might not be open.
    }
  }
}

export const connectionState = new ConnectionState();
