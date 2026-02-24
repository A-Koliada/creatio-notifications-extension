/**
 * ============================================
 * CREATIO NOTIFICATIONS - SERVICE WORKER (Integrated v1.0)
 * Combines FrontEnd UI/UX with BackEnd Creatio logic
 * ============================================
 */

// ============================================
// BACKEND IMPORTS (New integrated modules)
// ============================================
import { creatioAPI } from '../backend/api/creatio-api.js';
import { dbManager } from '../backend/db-manager.js';
import { DnAppUserManager } from '../backend/api/dn-app-user-manager.js';
import { NotificationsManager } from '../backend/api/notifications-manager.js';
import { SyncManager } from '../backend/api/sync-manager.js';
import { OSNotifier } from '../backend/notifiers/os-notifier.js';

// ============================================
// FRONTEND IMPORTS (Existing UI modules)
// ============================================
import { logger } from '../utils/logger.js';
import { errorHandler } from '../utils/error-handler.js';
import { eventBus } from '../utils/event-bus.js';
import { connectionState } from '../utils/connection-state.js';
import { notificationManager } from './notification-manager.js';

// ============================================
// ICON AND BADGE CONFIGURATION
// ============================================
const ICONS = {
  connected: {
    16: 'assets/icons/icon-16.png',
    32: 'assets/icons/icon-32.png',
    48: 'assets/icons/icon-48.png',
    128: 'assets/icons/icon-128.png'
  },
  syncing: {
    16: 'assets/icons/iconon-16.png',
    32: 'assets/icons/iconon-32.png',
    48: 'assets/icons/iconon-48.png',
    128: 'assets/icons/iconon-128.png'
  },
  disconnected: {
    16: 'assets/icons/iconoff-16.png',
    32: 'assets/icons/iconoff-32.png',
    48: 'assets/icons/iconoff-48.png',
    128: 'assets/icons/iconoff-128.png'
  },
  error: {
    16: 'assets/icons/iconoff-16.png',
    32: 'assets/icons/iconoff-32.png',
    48: 'assets/icons/iconoff-48.png',
    128: 'assets/icons/iconoff-128.png'
  }
};

const BADGE_COLORS = {
  info: '#1a73e8',
  success: '#34a853',
  warning: '#f9ab00',
  error: '#d93025'
};

// ============================================
// GLOBAL BACKEND STATE
// ============================================
const backendState = {
  creatioUrl: "",
  isInitialized: false,
  api: null,
  db: null,
  userManager: null,
  notificationsManager: null,
  syncManager: null,
  notifier: null
};

// ============================================
// HELPER FUNCTIONS
// ============================================
function resolveIconPaths(kind) {
  const def = ICONS[kind] || ICONS.error;
  return Object.fromEntries(
    Object.entries(def).map(([size, path]) => [size, chrome.runtime.getURL(path)])
  );
}

async function setIcon(kind) {
  try {
    await chrome.action.setIcon({ path: resolveIconPaths(kind) });
  } catch (error) {
    logger.error('[ServiceWorker] Failed to set icon:', error);
  }
}

// ============================================
// SYSTEM EVENT LISTENERS
// ============================================
eventBus.on('connection:state', async ({ state }) => {
  logger.info('[ServiceWorker] Connection state event:', state);
  await setIcon(state);
});

async function getBpmCsrfToken() {
  return new Promise((resolve) => {
    try {
      if (!backendState.creatioUrl) {
        logger.warn('[ServiceWorker] No Creatio URL set when reading BPMCSRF');
        return resolve(null);
      }
      if (!chrome.cookies) {
        logger.warn('[ServiceWorker] chrome.cookies API not available');
        return resolve(null);
      }

      chrome.cookies.get({ url: backendState.creatioUrl, name: 'BPMCSRF' }, (cookie) => {
        if (chrome.runtime.lastError) {
          logger.warn('[ServiceWorker] Error reading BPMCSRF cookie:', chrome.runtime.lastError.message);
          return resolve(null);
        }
        if (!cookie || !cookie.value) {
          logger.warn('[ServiceWorker] BPMCSRF cookie not found for', backendState.creatioUrl);
          return resolve(null);
        }
        logger.info('[ServiceWorker] BPMCSRF token loaded');
        resolve(cookie.value);
      });
    } catch (e) {
      logger.warn('[ServiceWorker] Exception while reading BPMCSRF cookie:', e);
      resolve(null);
    }
  });
}

async function updateBadge() {
  try {
    if (!backendState.isInitialized || !backendState.notificationsManager) {
      await chrome.action.setBadgeText({ text: '' });
      return;
    }

    const unreadCount = backendState.notificationsManager.getUnreadCount();

    if (unreadCount > 0) {
      await chrome.action.setBadgeText({ text: String(unreadCount) });
      await chrome.action.setBadgeBackgroundColor({ color: BADGE_COLORS.info });
    } else {
      await chrome.action.setBadgeText({ text: '' });
    }
  } catch (error) {
    logger.error('[ServiceWorker] Failed to update badge:', error);
  }
}

function resolveSyncIntervalSeconds(options = {}) {
  const candidates = [];

  if (typeof options === 'number' && Number.isFinite(options)) {
    candidates.push(options);
  }
  if (typeof options.syncIntervalSeconds === 'number') {
    candidates.push(options.syncIntervalSeconds);
  }
  if (typeof options.syncIntervalMinutes === 'number') {
    candidates.push(options.syncIntervalMinutes * 60);
  }
  if (typeof options.syncInterval === 'number') {
    candidates.push(options.syncInterval * 60);
  }
  if (typeof options.settings?.syncInterval === 'number') {
    candidates.push(options.settings.syncInterval * 60);
  }

  const seconds = candidates.find(v => Number.isFinite(v) && v > 0);
  return seconds ? Math.max(15, Math.round(seconds)) : 60;
}

// ============================================
// BACKEND INITIALIZATION
// ============================================
async function initializeBackend(creatioUrl, options = {}) {
  logger.info('[ServiceWorker] Initializing backend with:', creatioUrl);

  try {
    // Clean up previous instance if any
    if (backendState.syncManager) {
      backendState.syncManager.shutdown();
    }

    backendState.creatioUrl = creatioUrl;
    const syncIntervalSeconds = resolveSyncIntervalSeconds(options);

    // Initialize database
    logger.info('[ServiceWorker] Initializing database...');
    backendState.db = dbManager;
    await backendState.db.init();
    logger.info('[ServiceWorker] Database initialized');

    // Initialize API
    logger.info('[ServiceWorker] Initializing CreatioAPI...');
    backendState.api = creatioAPI;

    // Set transport function with CSRF support
    backendState.api.setTransport(async (endpoint, options) => {
      const fullUrl = backendState.creatioUrl + endpoint;
      logger.debug('[ServiceWorker] API Request:', fullUrl);

      try {
        const method = (options.method || 'GET').toUpperCase();
        const headers = {
          'Content-Type': 'application/json',
          ...(options.headers || {})
        };

        // For non-GET requests, Creatio expects BPMCSRF header
        if (method !== 'GET' && method !== 'HEAD') {
          const csrf = await getBpmCsrfToken();
          if (csrf) {
            headers['BPMCSRF'] = csrf;
            logger.debug('[ServiceWorker] BPMCSRF token added to', method, 'request');
          } else {
            logger.warn('[ServiceWorker] No BPMCSRF token, request may fail with 403');
          }
        }

        const response = await fetch(fullUrl, {
          method,
          headers,
          body: options.body ? JSON.stringify(options.body) : undefined,
          credentials: 'include'
        });

        const contentType = response.headers.get('content-type');
        let data;

        if (contentType && contentType.includes('application/json')) {
          data = await response.json();
        } else {
          data = await response.text();
        }

        // Check for auth errors
        if (response.status === 401) {
          connectionState.transition('error', { reason: 'unauthorized' });
          throw new Error('AUTH_REQUIRED');
        }

        return {
          ok: response.ok,
          status: response.status,
          data: data,
          contentType: contentType
        };
      } catch (error) {
        logger.error('[ServiceWorker] Transport error:', error);
        throw error;
      }
    });

    await backendState.api.init(creatioUrl);
    logger.info('[ServiceWorker] CreatioAPI initialized');

    // Initialize managers
    logger.info('[ServiceWorker] Initializing managers...');
    backendState.userManager = new DnAppUserManager(backendState.api, backendState.db);
    backendState.notificationsManager = new NotificationsManager(backendState.api, backendState.db);
    await backendState.notificationsManager.init();

    logger.info('[ServiceWorker] Initializing SyncManager...');
    backendState.syncManager = new SyncManager(
      backendState.api,
      backendState.db,
      backendState.notificationsManager,
      backendState.userManager
    );
    backendState.syncManager.popupNotifier = notificationManager;

    // Initialize notifier
    backendState.notifier = new OSNotifier((id, action) => {
      logger.info('[ServiceWorker] Notification action:', action, id);
    });
    backendState.syncManager.notifier = backendState.notifier;
    backendState.syncManager.settings = options.settings || null;

    // Start sync with configured interval
    await backendState.syncManager.init({ syncInterval: syncIntervalSeconds });
    logger.info(`[ServiceWorker] SyncManager initialized with ${syncIntervalSeconds}s interval`);

    // Update UI
    connectionState.transition('connected');
    backendState.isInitialized = true;

    logger.info('[ServiceWorker] Backend fully initialized');

    // Initial badge update
    await updateBadge();

    // Emit event for UI
    eventBus.emit('backend:initialized', { creatioUrl });

    return { success: true };

  } catch (error) {
    logger.error('[ServiceWorker] Initialization error:', error);
    backendState.isInitialized = false;
    connectionState.transition('error', { error: error.message });
    return { success: false, error: error.message };
  }
}

// ============================================
// MESSAGE HANDLERS
// ============================================
async function handleRuntimeMessage(message) {
  if (!message || !message.action) {
    return { success: false, error: 'Invalid message format' };
  }

  logger.debug('[ServiceWorker] Message received:', message.action);

  try {
    switch (message.action) {
      // Configuration
      case 'initBackend':
        return await handleInitBackend(message.creatioUrl);

      case 'getConfig':
        return await handleGetConfig();

      case 'saveSettings':
        return await handleSaveSettings(message);

      // Synchronization
      case 'syncNow':
        return await handleSyncNow();

      case 'getStats':
        return await handleGetStats();

      // Notifications
      case 'getNotifications':
        return await handleGetNotifications();

      case 'markRead':
        return await handleMarkRead(message.id);

      case 'markUnread':
        return await handleMarkUnread(message.id);

      case 'markAllRead':
        return await handleMarkAllRead();

      case 'deleteNotification':
        return await handleDeleteNotification(message.id);

      case 'voteOnVisa':
        return await handleVoteOnVisa(message.id, message.decision);

      case 'visaVote': // alias
        return await handleVoteOnVisa(message.id || message.data?.id, message.decision || message.data?.decision);

      case 'markAsRead': // alias
        return await handleMarkRead(message.id || message.data?.id);

      case 'markAsUnread': // alias
        return await handleMarkUnread(message.id || message.data?.id);

      case 'settingsChanged': // alias from UI
        return await handleSaveSettings(message);

      case 'showSystemNotification':
        return await handleShowSystemNotification(message);

      // Status
      case 'getStatus':
        return await handleGetStatus();

      case 'getConnectionStatus':
        return await handleGetConnectionStatus();

      case 'getLastSyncTime':
        return await handleGetLastSyncTime();

      case 'testConnection':
        return await handleTestConnection(message);

      // Visa actions (compatibility)
      case 'submitVisa':
        return await handleVoteOnVisa(message.id, message.decision);

      // Old compatibility actions
      case 'fetchNotifications':
        return await handleGetNotifications();

      default:
        logger.warn('[ServiceWorker] Unknown action:', message.action);
        return { success: false, error: 'Unknown action: ' + message.action };
    }
  } catch (error) {
    logger.error('[ServiceWorker] Message handler error:', error);
    return { success: false, error: error.message };
  }
}

// Handler implementations
async function handleInitBackend(creatioUrl) {
  if (!creatioUrl) {
    const stored = await chrome.storage.sync.get({ creatioUrl: '', syncInterval: null });
    creatioUrl = stored.creatioUrl;
    if (!creatioUrl) {
      return { success: false, error: 'Creatio URL not provided' };
    }

    const syncIntervalMinutes = typeof stored.syncInterval === 'number' ? stored.syncInterval : undefined;
    await chrome.storage.sync.set({ creatioUrl });
    return await initializeBackend(creatioUrl, { syncIntervalMinutes });
  }

  // Save to storage
  await chrome.storage.sync.set({ creatioUrl });

  const stored = await chrome.storage.sync.get({ syncInterval: null });
  const syncIntervalMinutes = typeof stored.syncInterval === 'number' ? stored.syncInterval : undefined;

  return await initializeBackend(creatioUrl, { syncIntervalMinutes });
}

async function handleGetConfig() {
  const stored = await chrome.storage.sync.get({ creatioUrl: '' });
  return {
    success: true,
    config: {
      creatioUrl: stored.creatioUrl,
      isInitialized: backendState.isInitialized
    }
  };
}

async function handleSaveSettings(message) {
  logger.info('[ServiceWorker] Saving settings:', message);

  const creatioUrl = message.creatioUrl || message.settings?.creatioUrl;
  const settings = message.settings || {};

  if (!creatioUrl) {
    return { success: false, error: 'Creatio URL is required' };
  }

  try {
    // Save to storage
    await chrome.storage.sync.set({ creatioUrl });
    logger.info('[ServiceWorker] Settings saved to storage');

    // Initialize or reinitialize backend
    const syncIntervalMinutes = typeof settings.syncInterval === 'number' ? settings.syncInterval : undefined;
    const initResult = await initializeBackend(creatioUrl, { settings, syncIntervalMinutes });

    if (initResult.success) {
      logger.info('[ServiceWorker] Backend initialized successfully');
      return {
        success: true,
        message: 'Settings saved and backend initialized',
        creatioUrl: creatioUrl
      };
    } else {
      logger.error('[ServiceWorker] Backend initialization failed:', initResult.error);
      return {
        success: false,
        error: 'Settings saved but initialization failed: ' + initResult.error
      };
    }
  } catch (error) {
    logger.error('[ServiceWorker] Error saving settings:', error);
    return {
      success: false,
      error: 'Failed to save settings: ' + error.message
    };
  }
}

async function handleSyncNow() {
  if (!backendState.isInitialized) {
    return { success: false, error: 'Backend not initialized' };
  }

  try {
    await setIcon('syncing');
    const result = await backendState.syncManager.syncNow();
    await setIcon('connected');
    await updateBadge();

    // Emit event for UI
    eventBus.emit('sync:completed', result);

    return {
      success: true,
      ...result
    };
  } catch (error) {
    await setIcon('connected');
    throw error;
  }
}

async function handleGetStats() {
  if (!backendState.isInitialized || !backendState.syncManager) {
    return { success: false, error: 'Backend not initialized' };
  }

  const stats = backendState.syncManager.getStatistics();
  return {
    success: true,
    stats
  };
}

async function handleGetNotifications() {
  if (!backendState.isInitialized || !backendState.notificationsManager) {
    return { success: false, error: 'Backend not initialized' };
  }

  const notifications = await backendState.notificationsManager.getFromCache();
  return {
    success: true,
    notifications: notifications || []
  };
}

async function handleMarkRead(id) {
  if (!backendState.isInitialized) {
    return { success: false, error: 'Backend not initialized' };
  }

  if (!id) {
    return { success: false, error: 'Notification ID required' };
  }

  await backendState.notificationsManager.markAsRead(id);
  backendState.syncManager?.clearRepeat?.(id);
  await updateBadge();

  return { success: true };
}

async function handleMarkUnread(id) {
  if (!backendState.isInitialized) {
    return { success: false, error: 'Backend not initialized' };
  }

  if (!id) {
    return { success: false, error: 'Notification ID required' };
  }

  await backendState.notificationsManager.markAsUnread(id);
  await updateBadge();

  return { success: true };
}

async function handleMarkAllRead() {
  if (!backendState.isInitialized) {
    return { success: false, error: 'Backend not initialized' };
  }

  await backendState.notificationsManager.markAllAsRead();
  await updateBadge();
  return { success: true };
}

async function handleDeleteNotification(id) {
  if (!backendState.isInitialized) {
    return { success: false, error: 'Backend not initialized' };
  }

  if (!id) {
    return { success: false, error: 'Notification ID required' };
  }

  await backendState.notificationsManager.deleteNotification(id);
  await updateBadge();

  return { success: true };
}

async function handleVoteOnVisa(id, decision) {
  if (!backendState.isInitialized) {
    return { success: false, error: 'Backend not initialized' };
  }

  if (!id || !decision) {
    return { success: false, error: 'Notification ID and decision required' };
  }

  await backendState.notificationsManager.setVisaDecision(id, decision);
  await backendState.notificationsManager.markAsRead(id);

  await updateBadge();
  return { success: true };
}

async function handleShowSystemNotification(message) {
  const notification = message?.data?.notification || message?.notification;
  if (!notification) {
    return { success: false, error: 'Notification payload missing' };
  }

  try {
    await notificationManager.showNotification(notification);
    return { success: true };
  } catch (error) {
    logger.error('[ServiceWorker] Failed to show system notification:', error);
    return { success: false, error: error.message };
  }
}

async function handleGetStatus() {
  return {
    success: true,
    status: {
      isInitialized: backendState.isInitialized,
      creatioUrl: backendState.creatioUrl,
      connectionStatus: connectionState.getStatus()
    }
  };
}

async function handleGetConnectionStatus() {
  return {
    success: true,
    connected: backendState.isInitialized,
    status: connectionState.getStatus(),
    creatioUrl: backendState.creatioUrl
  };
}

async function handleGetLastSyncTime() {
  if (!backendState.isInitialized || !backendState.syncManager) {
    return {
      success: true,
      lastSyncTime: null,
      message: 'Backend not initialized'
    };
  }

  try {
    const stats = backendState.syncManager.getStatistics();
    const lastSyncTime = stats?.lastSyncTime || stats?.storedData?.lastSyncTime || null;
    return {
      success: true,
      lastSyncTime,
      syncCount: stats?.totalSyncs || 0
    };
  } catch (error) {
    logger.error('[ServiceWorker] Error getting last sync time:', error);
    return {
      success: true,
      lastSyncTime: null,
      error: error.message
    };
  }
}

async function handleTestConnection(message = {}) {
  logger.info('[ServiceWorker] Testing connection...');

  let creatioUrl = (message.creatioUrl || backendState.creatioUrl || '').trim();
  const settings = message.settings || {};

  if (!creatioUrl) {
    const stored = await chrome.storage.sync.get({ creatioUrl: '' });
    creatioUrl = stored.creatioUrl?.trim() || '';
  }

  if (!creatioUrl) {
    return {
      success: false,
      error: 'Creatio URL not configured'
    };
  }

  if (!backendState.isInitialized || backendState.creatioUrl !== creatioUrl) {
    logger.info('[ServiceWorker] Initializing backend for connection test...');
    await chrome.storage.sync.set({ creatioUrl });
    const initResult = await initializeBackend(creatioUrl, { settings, syncIntervalMinutes: settings.syncInterval });
    if (!initResult.success) {
      return {
        success: false,
        error: 'Initialization failed: ' + initResult.error
      };
    }
  }

  try {
    // Try a simple API call to test connection
    logger.info('[ServiceWorker] Executing test query...');
    const response = await backendState.api.get('Contact', {
      top: 1,
      select: 'Id,Name'
    });

    if (response && response.ok) {
      logger.info('[ServiceWorker] Connection test successful');
      return {
        success: true,
        message: 'Connection successful',
        creatioUrl: backendState.creatioUrl
      };
    } else {
      logger.error('[ServiceWorker] Connection test failed:', response);
      return {
        success: false,
        error: 'Connection test failed',
        details: response
      };
    }
  } catch (error) {
    logger.error('[ServiceWorker] Connection test error:', error);
    return {
      success: false,
      error: 'Connection test failed: ' + error.message
    };
  }
}

// ============================================
// BOOTSTRAP
// ============================================
async function bootstrap(options = {}) {
  logger.info('[ServiceWorker] Bootstrap started:', options.reason || 'unknown');

  try {
    // Load configuration
    const stored = await chrome.storage.sync.get({ creatioUrl: '', syncInterval: null });

    if (stored.creatioUrl) {
      logger.info('[ServiceWorker] Found stored Creatio URL, initializing...');
      const syncIntervalMinutes = typeof stored.syncInterval === 'number' ? stored.syncInterval : undefined;
      await initializeBackend(stored.creatioUrl, { syncIntervalMinutes });
    } else {
      logger.info('[ServiceWorker] No Creatio URL configured yet');
      await setIcon('disconnected');
    }

  } catch (error) {
    logger.error('[ServiceWorker] Bootstrap error:', error);
    await setIcon('error');
  }
}

// ============================================
// EVENT LISTENERS
// ============================================
chrome.runtime.onInstalled.addListener(async (details) => {
  await bootstrap({ reason: details.reason });
});

chrome.runtime.onStartup.addListener(async () => {
  await bootstrap({ reason: 'startup' });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleRuntimeMessage(message)
    .then((result) => sendResponse(result))
    .catch((error) => {
      logger.error('[ServiceWorker] Message handling error:', error);
      sendResponse({ success: false, error: error.message || 'Unknown error' });
    });
  return true; // Keep channel open for async response
});

// ============================================
// CHROME ALARMS (MV3 sync scheduling)
// ============================================
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'sync-task') return;

  if (!backendState.isInitialized || !backendState.syncManager) {
    logger.warn('[ServiceWorker] Alarm fired but backend not initialized, skipping');
    return;
  }

  try {
    await setIcon('syncing');
    await backendState.syncManager.handleAlarm(alarm.name);
    await setIcon('connected');
    await updateBadge();
  } catch (error) {
    logger.error('[ServiceWorker] Alarm handler error:', error);
    await setIcon('error');
  }
});

// ============================================
// STARTUP
// ============================================
logger.info('[ServiceWorker] Service Worker initialized');
