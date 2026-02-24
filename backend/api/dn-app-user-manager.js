// ============================================
// DN APP USER MANAGER - SIMPLIFIED v2
// ТІЛЬКИ OData, БЕЗ ДУБЛІКАТІВ
// ============================================

const LOG = (...args) => console.log("[DnAppUser]", ...args);
const WARN = (...args) => console.warn("[DnAppUser]", ...args);
const ZERO_GUID = "00000000-0000-0000-0000-000000000000";


class DnAppUserManager {
    constructor(creatioAPI) {
      this.api = creatioAPI;
      this.lastRegistrationTime = null;
      this.registrationCooldown = 30000; // 30 секунд cooldown
      this.cacheKey = 'dnAppUserCache';
      this.settingsDebounce = null;
    }

  /**
   * Видаляє поля, які не можна змінювати при оновленні існуючого DnAppUser.
   * Це запобігає випадковій заміні зв'язку з контактом чи дат першої появи.
   */
  stripReadOnlyFields(fields = {}) {
    const copy = { ...fields };
    delete copy.DnContact;
    delete copy.DnContactId;
    delete copy.ContactId;
    delete copy.DnFirstSeenOn;
    delete copy.DnFerstSeenOn;
    delete copy.CreatedOn;
    delete copy.createdOn;
    return copy;
  }

  async _loadCache() {
    const stored = await chrome.storage.local.get(this.cacheKey);
    return stored?.[this.cacheKey] || {};
  }

  async _saveCache(cache) {
    await chrome.storage.local.set({ [this.cacheKey]: cache });
  }

  async _getCachedRecord(contactId) {
    const cache = await this._loadCache();
    return cache?.[contactId] || null;
  }

  async _setCachedRecord(contactId, data) {
    const cache = await this._loadCache();
    cache[contactId] = { ...(cache[contactId] || {}), ...data, lastSeen: new Date().toISOString() };
    await this._saveCache(cache);
  }

  async _markCreateAttempt(contactId) {
    const cache = await this._loadCache();
    cache[contactId] = { ...(cache[contactId] || {}), lastAttempt: Date.now() };
    await this._saveCache(cache);
  }
  
  // ============================================
  // GET USER IP ADDRESS
  // ============================================
  async getUserIp() {
    try {
      // Спробуємо ipify.org API
      const response = await fetch('https://api.ipify.org?format=json', {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data.ip) {
          LOG("✅ Got user IP:", data.ip);
          return data.ip;
        }
      }
    } catch (e) {
      LOG("⚠️ Could not get IP from ipify:", e.message);
    }
    
    // Fallback - спробуємо ipapi.co
    try {
      const response = await fetch('https://ipapi.co/json/', {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data.ip) {
          LOG("✅ Got user IP from ipapi:", data.ip);
          return data.ip;
        }
      }
    } catch (e) {
      LOG("⚠️ Could not get IP from ipapi:", e.message);
    }
    
    LOG("⚠️ Could not determine user IP");
    return "";
  }

  // ============================================
  // REGISTER OR UPDATE - SIMPLIFIED
  // ============================================
  async registerOrUpdateUser(additionalFields = {}) {
    // Cooldown для запобігання занадто частих запитів
    if (this.lastRegistrationTime && 
        (Date.now() - this.lastRegistrationTime < this.registrationCooldown)) {
      LOG("⏳ Cooldown active, skipping registration");
      return { skipped: true, reason: "cooldown" };
    }

    LOG("🔄 Starting registration/update process");

    try {
      // 1. Отримати ContactId
      let contactId = null;
      
      try {
        contactId = await this.api.getContactId();
        LOG("👤 Got ContactId via standard method:", contactId);
      } catch (error) {
        LOG("⚠️ Standard ContactId method failed, trying fallback...");
        
        // FALLBACK: Спробувати взяти ContactId з існуючих нотифікацій
        try {
          const notifications = await this.api.getNotifications();
          if (notifications && notifications.length > 0) {
            // Беремо ContactId з першої нотифікації
            const notifContactId = notifications[0].DnContactId || notifications[0].ContactId;
            
            // ✅ Перевірка на NULL GUID
            if (notifContactId && notifContactId !== ZERO_GUID) {
              contactId = notifContactId;
              LOG("✅ Got ContactId from notifications:", contactId);
              // Зберігаємо для майбутнього використання
              this.api.setKnownContactId(contactId);
            } else if (notifContactId === ZERO_GUID) {
              WARN("⚠️ ContactId from notifications is ZERO-GUID, ignoring");
            } else {
              LOG("⚠️ Notification ContactId is null");
            }
          }
        } catch (notifError) {
          LOG("⚠️ Could not get ContactId from notifications:", notifError.message);
        }
      }
      
      // Перевірка на NULL GUID (системний/порожній ContactId)
      if (!contactId || contactId === ZERO_GUID) {
        WARN("❌ Cannot register: ContactId is null/system (empty or ZERO-GUID)");
        WARN("   This is normal for Creatio Studio - DnAppUser requires real ContactId");
        return { success: false, error: "No valid ContactId", isSystemId: contactId === ZERO_GUID };
      }
      
      LOG("👤 Using Contact ID:", contactId);

      let existingUser = null;

      // 1b. Спробувати взяти з локального кешу
      const cached = await this._getCachedRecord(contactId);
      const hadCachedId = !!cached?.id;
      if (cached?.id) {
        LOG("✅ Using cached DnAppUser Id:", cached.id);
        existingUser = { Id: cached.id };
      }

      // 2. Перевірити чи існує запис DnAppUser
      LOG("🔍 Searching for existing DnAppUser record...");
      if (!existingUser) {
        existingUser = await this.api.getDnAppUser(contactId);
        if (existingUser?.Id) {
          await this._setCachedRecord(contactId, { id: existingUser.Id });
        }
      }

      // Додатковий пошук через EntityDataService (уникаємо дублів якщо OData повертає 400)
      if (!existingUser) {
        existingUser = await this.api.getDnAppUserByContactEDS(contactId);
        if (existingUser?.Id) {
          LOG("✅ Found existing DnAppUser via EDS search:", existingUser.Id);
          await this._setCachedRecord(contactId, { id: existingUser.Id });
        }
      }

      if (existingUser?.Id) {
        try {
          const full = await this.api.getDnAppUserById(existingUser.Id);
          if (full?.Id) {
            existingUser = full;
            await this._setCachedRecord(contactId, { id: existingUser.Id });
          } else {
            // if record not found by id, retry by contact without clearing cache (щоб не створити дублікат)
            existingUser = await this.api.getDnAppUser(contactId) || await this.api.getDnAppUserByContactEDS(contactId);
          }
        } catch (e) {
          LOG("⚠️ Failed to load full DnAppUser by Id:", e?.message || e);
          // Retry by contact; if still missing, allow create but keep known Id if any
          const byContact = await this.api.getDnAppUser(contactId);
          existingUser = byContact || existingUser;
          if (!existingUser) {
            existingUser = await this.api.getDnAppUserByContactEDS(contactId);
          }
          // Не очищуємо кеш Id, щоб не спричинити дубль-створення
        }
      }

      if (!existingUser && cached?.id) {
        WARN("⚠️ getDnAppUser failed but cached Id exists, verifying before create");
        const checkCached = await this.api.getDnAppUserById(cached.id);
        if (checkCached?.Id) {
          LOG("ℹ️ Using verified cached DnAppUser Id:", cached.id);
          existingUser = checkCached;
        } else {
          const lastAttempt = cached?.lastAttempt || 0;
          const guardActive = Date.now() - lastAttempt < 60 * 1000; // 60s guard
          if (guardActive) {
            WARN("⚠️ Cached Id not confirmed, guard 60s active – skipping create to avoid duplicate");
            await this._setCachedRecord(contactId, { lastAttempt: Date.now() });
            return { success: false, guardSkip: true, cachedId: cached.id };
          }
          WARN("⚠️ Cached Id not confirmed, guard expired – clearing cache to allow recreate");
          await this._setCachedRecord(contactId, { id: null, lastAttempt: Date.now() });
        }
      }

      // Якщо нічого не знайшли і немає валідного кешу - пробуємо створити одразу
      if (existingUser === null && !cached?.id) {
        LOG("⚠️ No DnAppUser found and no cached Id - creating new record now");
      } else if (existingUser === null) {
        WARN("⚠️ getDnAppUser returned null - checking if safe to create...");
        const cacheGuard = cached?.lastAttempt || 0;
        const recentlyTried = Date.now() - cacheGuard < 10 * 60 * 1000; // 10 хв guard
        if (recentlyTried) {
          WARN("⚠️ Recent create attempt exists, skipping to prevent duplicates");
          return { success: true, guardSkip: true, Id: cached?.id };
        }
        // ще одна спроба пошуку перед створенням
        const lastCheck = await this.api.getDnAppUserByContactEDS(contactId);
        if (lastCheck?.Id) {
          LOG("✅ Found existing DnAppUser right before create:", lastCheck.Id);
          await this._setCachedRecord(contactId, { id: lastCheck.Id });
          existingUser = lastCheck;
        }
      }

      // 3. Підготувати дані для оновлення/створення
      const now = new Date().toISOString();
      const userAgent = navigator.userAgent || "";
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      const locale = navigator.language || "en-US";
      const settings = await chrome.storage.sync.get({
        DnDaysUntilDeactivation: 14,
        DnDaysUntilDelete: 30,
        DnIsActive: true,
        DnNotificationEnabled: true,
        DnReceiveNotifications: true,
        DnReceiveNotificationsApproval: true,
        DnReceiveNotificationsEmail: true,
        DnReceiveNotificationsFeed: true,
        DnReceiveNotificationsProcess: true,
        DnReceiveNotificationsTask: true,
        DnWebPushAllowed: false
      });
      
      // Отримати IP адресу (асинхронно)
      const userIp = await this.getUserIp();
      
      const sessionCount = (existingUser?.DnSessionCount || 0) + 1;

      const userData = {
        // Статичні при створенні
        DnContact: { Id: contactId },
        DnContactId: contactId,
        DnFirstSeenOn: existingUser?.DnFirstSeenOn || existingUser?.DnFerstSeenOn || now,
        DnFerstSeenOn: existingUser?.DnFerstSeenOn || existingUser?.DnFirstSeenOn || now,

        // Авто-оновлення при підключенні
        DnLastActivityOn: now,
        DnLastIp: userIp,
        DnLastUserAgent: userAgent,
        DnSessionCount: sessionCount,
        DnTimeZone: timeZone,
        DnLocale: locale,

        // Settings поля
        DnDaysUntilDeactivation: settings.DnDaysUntilDeactivation ?? 14,
        DnDaysUntiDelete: settings.DnDaysUntilDelete ?? settings.DnDaysUntiDelete ?? 30,
        DnDaysUntilDelete: settings.DnDaysUntilDelete ?? settings.DnDaysUntiDelete ?? 30,
        DnIsActive: settings.DnIsActive ?? true,
        DnNotificationEnabled: settings.DnNotificationEnabled ?? true,
        DnReceiveNotifications: settings.DnReceiveNotifications ?? true,
        DnReceiveNotificationsApproval: settings.DnReceiveNotificationsApproval ?? true,
        DnReceiveNotificationsEmail: settings.DnReceiveNotificationsEmail ?? true,
        DnReceiveNotificationsFeed: settings.DnReceiveNotificationsFeed ?? true,
        DnReceiveNotificationsProcess: settings.DnReceiveNotificationsProcess ?? true,
        DnReceiveNotificationsTask: settings.DnReceiveNotificationsTask ?? true,
        DnWebPushAllowed: settings.DnWebPushAllowed ?? false,

        // Додаткові
        ...additionalFields
      };
      
      LOG("📝 User data to save:", {
        ...userData,
        DnLastIp: userIp ? userIp : "(empty)"
      });

      // 4A. Оновити існуючий запис
      if (existingUser?.Id) {
        LOG("✅ Found existing DnAppUser with ID:", existingUser.Id);
        LOG("📝 Updating existing record");

        // Формуємо diff
        const updateData = this.stripReadOnlyFields(userData);
        // Обов'язкові апдейти
        updateData.DnLastActivityOn = now;
        updateData.DnSessionCount = sessionCount;

        // Оновлюємо тільки якщо змінились
        const fieldsToCheck = [
          'DnLastIp','DnLastUserAgent','DnLocale','DnTimeZone',
          'DnDaysUntilDeactivation','DnDaysUntiDelete','DnDaysUntilDelete','DnIsActive',
          'DnNotificationEnabled','DnReceiveNotifications','DnReceiveNotificationsApproval',
          'DnReceiveNotificationsEmail','DnReceiveNotificationsFeed','DnReceiveNotificationsProcess',
          'DnReceiveNotificationsTask','DnWebPushAllowed','DnExternalUserId','DnNotes'
        ];

        for (const key of fieldsToCheck) {
          const newVal = updateData[key];
          const oldVal = existingUser?.[key];
          const bothUndefined = typeof newVal === 'undefined' && typeof oldVal === 'undefined';
          if (bothUndefined) {
            delete updateData[key];
            continue;
          }
          if (JSON.stringify(newVal) === JSON.stringify(oldVal)) {
            delete updateData[key];
          }
        }

        const success = await this.api.updateDnAppUser(existingUser.Id, updateData);
        
        if (success) {
          LOG("✅ DnAppUser successfully updated");
          this.lastRegistrationTime = Date.now();
          await this._setCachedRecord(contactId, { id: existingUser.Id });
          return {
            success: true,
            updated: true,
            Id: existingUser.Id,
            sessionCount
          };
        } else {
          WARN("⚠️ Update failed, checking existence before create...");
          const checkExisting = await this.api.getDnAppUser(contactId) || await this.api.getDnAppUserByContactEDS(contactId);
          if (checkExisting?.Id) {
            LOG("ℹ️ DnAppUser still exists, skipping create to avoid duplicate");
            await this._setCachedRecord(contactId, { id: checkExisting.Id });
            return { success: false, error: "Update failed but record exists", Id: checkExisting.Id };
          }
          WARN("⚠️ Record not found after update failure, clearing cache and allowing create");
          await this._setCachedRecord(contactId, { id: null, lastAttempt: Date.now() });
          existingUser = null; // fall through to create
        }
      }

      // 4B. Створити новий запис (ТІЛЬКИ якщо точно немає існуючого)
      if (hadCachedId && cached?.id) {
        const lastAttempt = cached?.lastAttempt || 0;
        const guardActive = Date.now() - lastAttempt < 60 * 1000; // 60s guard
        if (guardActive) {
          WARN("⚠️ Cached Id present, guard 60s active – skipping create to prevent duplicate");
          return { success: false, guardSkip: true, cachedId: cached?.id };
        }
        WARN("⚠️ Cached Id present but guard expired – allowing recreate");
        await this._setCachedRecord(contactId, { id: null, lastAttempt: Date.now() });
      }

      LOG("❌ No existing DnAppUser found");
      LOG("➕ Creating NEW DnAppUser record for Contact:", contactId);

      const createData = {
        DnContactId: contactId,
        DnFirstSeenOn: now,
        ...userData
      };

      const result = await this.api.createDnAppUser(createData);
      
      if (result?.Id) {
        LOG("✅ DnAppUser successfully created with ID:", result.Id);
        this.lastRegistrationTime = Date.now();
        await this._setCachedRecord(contactId, { id: result.Id, lastAttempt: Date.now() });
        return {
          success: true,
          created: true,
          Id: result.Id,
          sessionCount: 1
        };
      } else {
        WARN("⚠️ DnAppUser creation skipped (likely Studio POST restriction)");
        WARN("   Sync and notifications will continue to work normally");
        await this._markCreateAttempt(contactId);
        return { success: false, error: "Create skipped", gracefulSkip: true };
      }

    } catch (error) {
      WARN("❌ Registration error:", error);
      return { 
        success: false, 
        error: error.message || String(error) 
      };
    }
  }

  // ============================================
  // GET USER INFO
  // ============================================
  async getUserInfo(contactId) {
    if (!contactId) {
      contactId = await this.api.getContactId();
    }
    
    if (!contactId) {
      return null;
    }

    return await this.api.getDnAppUser(contactId);
  }
}

// ⬇️ ЕКСПОРТ (ES6 модуль)
export { DnAppUserManager };
