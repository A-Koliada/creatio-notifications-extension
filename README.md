# Creatio Notifications - Integrated Extension v1.0

## Overview

This is the **integrated version** of Creatio Notifications Chrome Extension, combining:
- **Frontend v1** - Complete UI/UX, popup interfaces, options pages, and notification system
- **Backend v1** - Robust Creatio API integration with proper synchronization logic

## Architecture

### Backend Modules (New - from BackEnd_v1)
Located in `backend/` directory:

- **api/creatio-api.js** - Main Creatio API client with OData and ServiceModel support
- **api/dn-app-user-manager.js** - DnAppUser record management (no duplicates)
- **api/notifications-manager.js** - Notifications CRUD operations with caching
- **api/sync-manager.js** - Periodic synchronization with server (fixed delete logic)
- **db-manager.js** - IndexedDB storage manager
- **notifiers/os-notifier.js** - System notifications via Chrome API
- **utils/logger.js** - Logging utility
- **utils/error-handler.js** - Error handling utility

### Frontend Modules (Existing - from FrontEnd_v1)
Original UI/UX components:

- **popup/** - Main extension popup interface
- **options/** - Settings/configuration page  
- **background/service-worker.js** - Integrated service worker (NEW - combines both)
- **background/notification-manager.js** - UI notification logic
- **assets/** - Icons, images, localization files
- **ui/** - Shared UI components and styles
- **utils/** - Frontend utilities (event-bus, i18n, helpers)
- **storage/** - Frontend storage utilities (migrations, settings-store, cache-manager)

## Key Features

✅ **Unified Backend Logic**: All Creatio API calls go through BackEnd modules  
✅ **Proper CSRF Handling**: Automatic BPMCSRF token management  
✅ **DnAppUser Management**: No duplicate records, proper NULL GUID handling  
✅ **Reliable Sync**: Fixed notification deletion logic (only delete when deleted in Creatio)  
✅ **Environment Support**: Works with both Production Creatio and Studio environments  
✅ **Badge Updates**: Real-time unread count on extension icon  
✅ **System Notifications**: OS-level notifications for new messages  
✅ **Offline Caching**: IndexedDB for fast local access  

## Installation

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in top-right)
3. Click "Load unpacked"
4. Select this directory
5. Extension will appear in toolbar

## Configuration

1. Click the extension icon
2. Go to Options (or right-click → Options)
3. Enter your Creatio URL (e.g., `https://your-tenant.creatio.com`)
4. Save settings
5. Extension will automatically initialize backend

## How It Works

### Initialization Flow

1. **Service Worker Startup**:
   - Loads saved Creatio URL from chrome.storage
   - Initializes IndexedDB (CreatioNotificationsDB)
   - Sets up CreatioAPI with fetch transport
   - Creates DnAppUserManager, NotificationsManager, SyncManager
   - Starts 60-second sync interval

2. **Authentication**:
   - Uses browser session cookies (credentials: 'include')
   - Automatically reads BPMCSRF token from cookies
   - Handles 401 errors by setting disconnected state

3. **Synchronization**:
   - Every 60 seconds, SyncManager fetches notifications
   - Updates local IndexedDB cache
   - Shows system notifications for new items
   - Updates badge count on extension icon

### Message API

The service worker responds to these actions via `chrome.runtime.sendMessage`:

- `initBackend` - Initialize/reinitialize backend with new URL
- `getConfig` - Get current configuration
- `syncNow` - Manual sync trigger
- `getStats` - Get sync statistics
- `getNotifications` - Get all cached notifications
- `markRead` - Mark notification as read (by ID)
- `markAllRead` - Mark all notifications as read
- `deleteNotification` - Delete notification (by ID)
- `voteOnVisa` - Approve/reject visa decision
- `getStatus` - Get backend initialization status

### Example Usage from Popup

\`\`\`javascript
// Request sync
const result = await chrome.runtime.sendMessage({ action: 'syncNow' });
if (result.success) {
  console.log('Sync completed:', result);
}

// Get notifications
const { notifications } = await chrome.runtime.sendMessage({ action: 'getNotifications' });
displayNotifications(notifications);

// Mark as read
await chrome.runtime.sendMessage({ action: 'markRead', id: notificationId });
\`\`\`

## Storage Structure

### IndexedDB: CreatioNotificationsDB

**Object Stores:**

1. **notifications** (key: Id)
   - Stores notification records from Creatio
   - Indexed by: CreatedOn, DnIsRead

2. **settings** (key: key)
   - Stores configuration values
   - Example: dnAppUserId, contactId

3. **syncData** (key: id)
   - Stores sync metadata and statistics

### Chrome Storage

- **chrome.storage.sync**: Stores creatioUrl (synced across devices)

## Development

### File Structure

\`\`\`
CreatioNotifications_merged/
├── manifest.json                 # Extension manifest (Manifest V3)
├── background/
│   └── service-worker.js        # INTEGRATED service worker (NEW)
├── backend/                     # Backend modules (from BackEnd_v1)
│   ├── api/
│   ├── db-manager.js
│   ├── notifiers/
│   └── utils/
├── popup/                       # Popup UI (unchanged)
├── options/                     # Options page (unchanged)
├── assets/                      # Icons, images, locales (unchanged)
├── utils/                       # Frontend utils (unchanged)
└── storage/                     # Frontend storage utils (unchanged)
\`\`\`

### Debugging

1. **Service Worker Console**:
   - Go to `chrome://extensions/`
   - Find "Creatio Notifications"
   - Click "Service Worker" link
   - View logs with [ServiceWorker] prefix

2. **IndexedDB Inspection**:
   - Open DevTools (F12)
   - Application tab → IndexedDB → CreatioNotificationsDB

3. **Network Requests**:
   - Service Worker console shows all API requests
   - Look for [ServiceWorker] API Request: logs

## Known Limitations

- **Studio Environments**: Some ServiceModel endpoints may return 403 (limited permissions)
- **NULL GUID Handling**: Studio sometimes returns 00000000-0000-0000-0000-000000000000
- **Service Worker Sleep**: Chrome may suspend service worker after inactivity (sync will resume on wake)

## Migration from Old Version

If upgrading from FrontEnd_v1 (without integrated backend):

1. IndexedDB schema is compatible (same database name, version 1)
2. Existing notifications cache will be preserved
3. DnAppUser records (if any) will be reused
4. Sync history will be migrated automatically

## Changes from FrontEnd v1

### Removed (replaced by backend modules):
- ❌ `api/creatio-api.js` (old version)
- ❌ `api/sync-manager.js` (old version)
- ❌ `api/conflict-resolver.js`
- ❌ `background/sync-scheduler.js` (deleted — replaced by SyncManager's chrome.alarms scheduling)
- ❌ `background/auth-manager.js` (auth handled by transport function)
- ❌ `background/session-manager.js` (no longer needed for fetch)

### Added:
- ✅ `backend/` directory with all BackEnd_v1 modules
- ✅ New integrated `background/service-worker.js`
- ✅ BPMCSRF token management
- ✅ Proper NULL GUID detection
- ✅ Environment-aware sync logic

### Modified:
- ✅ `manifest.json` - Added `unlimitedStorage` permission
- ✅ `manifest.json` - Expanded host_permissions to http:// and https://

## Credits

- **Backend Logic**: Developed and tested in isolated environment (creatio-backend-test)
- **Frontend UI/UX**: Original FrontEnd_v1 implementation
- **Integration**: Combined both projects while preserving UI/UX

## Version History

**v1.0.0** - Initial integrated release
- Merged BackEnd_v1 with FrontEnd_v1
- Single service worker orchestrating all operations
- Production-ready for Chrome Extensions
