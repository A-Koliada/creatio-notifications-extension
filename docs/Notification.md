# Promt Notification (Cloud + GPT) v.2

# Об'єднаний SRS для Chrome Extension "Creatio Notifications" (Ultimate Edition)

**Версія:** 1.0 Final

**Дата:** 12.10.2025

**Статус:** Production-Ready Specification

---

## 0. Мета та контекст проєкту

### 0.1. Бізнес-завдання

У CRM системі Creatio реалізовано механізм перехоплення подій та їх збереження в об'єкті `DnNotifications`. Необхідно створити Chrome Extension (Manifest V3) для:

- Авторізації через існуючу сесію Creatio (без повторного логіну)
- Двосторонньої синхронізації з `DnNotifications` та `DnAppUser`
- Відображення та керування повідомленнями в режимі реального часу
- Гнучкого налаштування типів повідомлень та поведінки

### 0.2. Тип документу

**Технічна специфікація (SRS) для розробки та приймання.**

Код НЕ генерується — документ є основою для розробки, code review та QA.

---

## 1. Область робіт (Scope)

### 1.1. В межах MVP

| № | Функціонал | Пріоритет |
| --- | --- | --- |
| 1 | Єдина авторизація на основі активної сесії Creatio; індикатори підключення | 🔴 Critical |
| 2 | Ідентифікація користувача (Contact.Id), створення/оновлення DnAppUser | 🔴 Critical |
| 3 | Двостороння синхронізація DnNotifications (pull/push) | 🔴 Critical |
| 4 | Options UI: групування, валідації, синхронізація з DnAppUser | 🟡 High |
| 5 | Popup UI: список, масові дії, типи/кольори, Visa-workflow | 🟡 High |
| 6 | Chrome popup-нотифікації | 🟡 High |
| 7 | Офлайн-кеш, ретраї, батчі, логування | 🟢 Medium |
| 8 | i18n (uk/en), WCAG 2.1 AA доступність | 🟢 Medium |

### 1.2. За межами MVP

- ❌ WebPush (потребує backend інтеграції)
- ❌ Підтримка мобільних браузерів
- ❌ Real-time WebSocket синхронізація (використовуємо polling)
- ❌ Експорт повідомлень у PDF/Excel

---

## 2. Терміни та джерела істини

### 2.1. Глосарій

| Термін | Визначення |
| --- | --- |
| **Creatio** | CRM система, джерело даних |
| **DnNotifications** | Об'єкт Creatio для зберігання повідомлень |
| **DnAppUser** | Об'єкт Creatio для налаштувань користувача extension |
| **Contact.Id** | Унікальний ідентифікатор авторизованого користувача |
| **Інкрементальний sync** | Завантаження тільки нових/змінених записів |
| **Batch update** | Масове оновлення декількох записів одним запитом |

### 2.2. Джерела істини

**Схема даних:** Розділ 10 цього документу

**UI/UX:** Розділ 8 + Figma mockups (якщо є)

**API ендпоінти:** Creatio OData/REST документація

---

## 3. Архітектура розширення (Manifest V3)

### 3.1. Компоненти системи

```
┌─────────────────────────────────────────────────────┐
│                   CHROME EXTENSION                   │
├─────────────────────────────────────────────────────┤
│                                                       │
│  ┌─────────────────┐      ┌──────────────────┐     │
│  │ Service Worker  │◄────►│   Options Page   │     │
│  │  (background)   │      │   (settings UI)  │     │
│  └────────┬────────┘      └──────────────────┘     │
│           │                                          │
│           │  runtime.sendMessage                     │
│           │                                          │
│  ┌────────▼────────┐      ┌──────────────────┐     │
│  │   Popup UI      │      │   Storage Layer  │     │
│  │ (notifications) │◄────►│  (IndexedDB +    │     │
│  └─────────────────┘      │  chrome.storage) │     │
│                            └──────────────────┘     │
│                                                       │
└───────────────────┬───────────────────────────────┘
                    │
                    │ HTTPS (OData/REST)
                    │
        ┌───────────▼────────────┐
        │    CREATIO CRM         │
        ├────────────────────────┤
        │ • DnNotifications      │
        │ • DnAppUser            │
        │ • Contact              │
        │ • SysAdminUnit         │
        └────────────────────────┘

```

### 3.2. Структура файлів (рекомендована)

```
chrome-extension/
├── manifest.json
│
├── background/
│   ├── service-worker.js          # Головний Service Worker
│   ├── auth-manager.js            # Керування авторизацією
│   ├── sync-scheduler.js          # Alarms API для періодичного sync
│   └── event-bus.js               # Централізована подієва модель
│
├── popup/
│   ├── popup.html
│   ├── popup.js
│   ├── popup.css
│   └── components/
│       ├── notification-card.js
│       ├── filter-bar.js
│       └── visa-dropdown.js
│
├── options/
│   ├── options.html
│   ├── options.js
│   ├── options.css
│   └── validators.js
│
├── api/
│   ├── creatio-api.js             # Обгортка для Creatio endpoints
│   ├── sync-manager.js            # Логіка синхронізації
│   └── conflict-resolver.js       # Timestamp-based конфлікти
│
├── storage/
│   ├── db-manager.js              # IndexedDB wrapper
│   ├── settings-store.js          # chrome.storage.sync обгортка
│   └── migrations.js              # Версіонування схеми
│
├── ui/
│   ├── components/                # Переиспользуємі UI компоненти
│   └── styles/
│       ├── variables.css          # Дизайн-токени
│       └── animations.css
│
├── utils/
│   ├── helpers.js
│   ├── logger.js                  # Централізоване логування
│   ├── i18n.js                    # Мультимовність
│   └── date-formatter.js
│
├── assets/
│   ├── icons/
│   │   ├── icon-16-disconnected.png
│   │   ├── icon-16-connecting.png
│   │   ├── icon-16-connected.png
│   │   ├── icon-16-error.png
│   │   └── ... (32, 48, 128)
│   └── locales/
│       ├── uk.json
│       └── en.json
│
└── tests/                         # Якщо передбачено тестування
    ├── unit/
    └── integration/

```

### 3.3. Комунікація між компонентами

**Service Worker ↔ Popup/Options:**

```jsx
// Приклад структури повідомлень (НЕ код!)
runtime.sendMessage({
  action: 'syncNow' | 'getNotifications' | 'updateSettings',
  payload: { ... }
})

```

**Storage Strategy:**

- `chrome.storage.sync` (100KB ліміт) — налаштування користувача
- `IndexedDB` (необмежено) — кеш повідомлень, індекси, metadata
- `chrome.storage.local` — тимчасовий стан, черга офлайн-змін

---

## 4. Авторизація та стани підключення

### 4.1. Механізм автентифікації

**Джерело сесії:**

- Використання існуючої авторизації Creatio з будь-якої вкладки браузера
- Автоматичне підхоплення cookies/токенів через Chrome APIs
- **НЕ** зберігати секрети/токени в storage
- Підтримка сесії протягом всього терміну дії автентифікації Creatio

**Creatio URL (обов'язкове поле):**

- Валідація формату: `https://[subdomain.]domain.com`
- Whitelist дозволених доменів (опційно для security)
- Якщо порожнє → блокувати всі виклики, показувати статус "URL Required"

### 4.2. Стани підключення (State Machine)

```
     ┌──────────────┐
     │ disconnected │ ◄─── initial state
     └───────┬──────┘
             │ user action / auto-retry
             ▼
     ┌──────────────┐
     │  connecting  │ ◄─── loading, validating
     └───────┬──────┘
             │
        ┌────┴────┐
        │         │
        ▼         ▼
   ┌─────────┐  ┌───────┐
   │connected│  │ error │
   └────┬────┘  └───┬───┘
        │           │
        │           ▼
        │      ┌─────────┐
        │      │retrying │ (exponential backoff)
        │      └────┬────┘
        │           │
        └───────────┘

```

### 4.3. Візуальні індикатори

### 4.3.1. Browser Extension Icon

**4 стани з кольоровою індикацією:**

| Стан | Колір іконки | Бейдж | Примітка |
| --- | --- | --- | --- |
| Disconnected | ⚫ Сірий (#9E9E9E) | - | Немає з'єднання |
| Connecting | 🟡 Жовтий (#FFC107) | "..." | Анімація пульсації |
| Connected | 🟢 Зелений (#4CAF50) | Кількість непрочитаних | Успішно |
| Error | 🔴 Червоний (#F44336) | "!" | Помилка з'єднання |

**Розміри іконок:**

```
/assets/icons/
├── icon-16-disconnected.png
├── icon-16-connecting.png  (з анімацією)
├── icon-16-connected.png
├── icon-16-error.png
└── ... (також 32, 48, 128px версії)

```

**Бейдж для непрочитаних:**

```jsx
// Структура (НЕ код)
chrome.action.setBadgeText({ text: count > 99 ? '99+' : String(count) })
chrome.action.setBadgeBackgroundColor({ color: '#F44336' })

```

### 4.3.2. UI індикатор в додатку

**Статус-бар у верхній частині popup/options:**

```
┌─────────────────────────────────────────┐
│ ● Connected to Creatio  [⚙️ Settings]   │ ← зелений фон
└─────────────────────────────────────────┘

┌─────────────────────────────────────────┐
│ ⏳ Connecting...  [Cancel]              │ ← жовтий фон, пульсація
└─────────────────────────────────────────┘

┌─────────────────────────────────────────┐
│ ⚠️ Connection error  [Retry] [Settings] │ ← червоний фон
└─────────────────────────────────────────┘

```

**Стилі:**

```css
/* Приклад дизайну (НЕ фінальний код) */
.status-bar {
  padding: 12px 16px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 14px;
  font-weight: 500;
}

.status-connected {
  background: linear-gradient(135deg, #4CAF50 0%, #66BB6A 100%);
  color: white;
}

.status-connecting {
  background: linear-gradient(135deg, #FFC107 0%, #FFD54F 100%);
  color: #000000DE;
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.7; }
}

```

### 4.4. Отримання Contact.Id

**Первинний метод:**

```
GET /rest/CreatioApiService/GetCurrentUserInfo
Response: { ContactId: "guid", Name: "...", ... }

```

**Альтернативний метод (якщо первинний недоступний):**

```
GET /0/odata/SysAdminUnit?$filter=Id eq CurrentUserId&$expand=Contact
Response: { Contact: { Id: "guid" } }

```

**Важливо:** Якщо обидва методи недоступні — показати error state з інструкцією для адміністратора Creatio.

---

## 5. Реєстрація та оновлення DnAppUser

### 5.1. Алгоритм при підключенні

```
┌─ START: User authenticated ────────────────┐
│                                             │
│ 1. Отримати Contact.Id авторизованого     │
│    користувача (розділ 4.4)               │
│         │                                  │
│         ▼                                  │
│ 2. Запит до DnAppUser:                    │
│    Filter: DnContact.Id == Contact.Id     │
│         │                                  │
│    ┌────┴────┐                            │
│    │         │                            │
│    ▼         ▼                            │
│ Не існує  Існує                           │
│    │         │                            │
│    │         ▼                            │
│    │    3. Оновити поля (5.3)            │
│    │       ├─ DnLastActivityOn = now     │
│    │       ├─ DnSessionCount += 1        │
│    │       ├─ DnLastIp (якщо змінився)   │
│    │       └─ Settings sync              │
│    │                                      │
│    ▼                                      │
│ 3. Створити новий запис (5.2)            │
│    └─ Всі поля за правилами              │
│                                           │
│ 4. Зберегти локально metadata:           │
│    ├─ Contact.Id                         │
│    ├─ DnAppUser.Id                       │
│    └─ LastSyncTimestamp                  │
│                                           │
└─ END: User registered ────────────────────┘

```

### 5.2. Створення запису DnAppUser

**Правила заповнення полів:**

| Поле Creatio | Тип | Джерело даних | Примітки |
| --- | --- | --- | --- |
| `DnContact` | Lookup | `Contact.Id` з API | ⚠️ **ТІЛЬКИ при створенні!** Ніколи не оновлюється |
| `DnDaysUntilDeactivation` | Integer | Options → Days Until Deactivation | Default: 14 |
| `DnDaysUntiDelete` | Integer | Options → Days Until Delete | Default: 30 |
| `DnFerstSeenOn` | DateTime | `new Date().toISOString()` | UTC формат: `2025-10-12T14:30:00Z` |
| `DnIsActive` | Boolean | `true` | Завжди true при створенні |
| `DnLastActivityOn` | DateTime | `new Date().toISOString()` | Оновлюється при кожному підключенні |
| `DnLastIp` | String | Browser API | Якщо доступно; опційне поле |
| `DnLastUserAgent` | String | `navigator.userAgent` | Для діагностики |
| `DnLocale` | String | `navigator.language` | Формат: `"uk-UA"`, `"en-US"` |
| `DnNotificationEnabled` | Boolean | Options → master toggle | Default: true |
| `DnReceiveNotifications` | Boolean | Options → Reminder | Default: true |
| `DnReceiveNotificationsApproval` | Boolean | Options → Visa | Default: true |
| `DnReceiveNotificationsEmail` | Boolean | Options → Email | Default: true |
| `DnReceiveNotificationsFeed` | Boolean | Options → ESN | Default: true |
| `DnReceiveNotificationsProcess` | Boolean | Options → System | Default: true |
| `DnReceiveNotificationsTask` | Boolean | Options → System | Default: true |
| `DnSessionCount` | Integer | `1` | Інкрементується при кожному підключенні |
| `DnTimeZone` | String | `Intl.DateTimeFormat().resolvedOptions().timeZone` | Формат: `"Europe/Kyiv"` |
| `DnWebPushAllowed` | Boolean | `false` | За замовчуванням вимкнено (поки не реалізовано) |
| `DnExternalUserId` | String | `null` або Chrome extension ID | Опційно для multi-platform |
| `DnNotes` | String | `""` | Порожнє при створенні |

**Приклад структури запиту (JSON):**

```json
{
  "DnContact": { "Id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" },
  "DnDaysUntilDeactivation": 14,
  "DnDaysUntiDelete": 30,
  "DnFerstSeenOn": "2025-10-12T14:30:00Z",
  "DnIsActive": true,
  "DnLastActivityOn": "2025-10-12T14:30:00Z",
  "DnLastIp": "192.168.1.100",
  "DnLastUserAgent": "Mozilla/5.0...",
  "DnLocale": "uk-UA",
  "DnNotificationEnabled": true,
  "DnReceiveNotifications": true,
  "DnReceiveNotificationsApproval": true,
  "DnReceiveNotificationsEmail": true,
  "DnReceiveNotificationsFeed": true,
  "DnReceiveNotificationsProcess": true,
  "DnReceiveNotificationsTask": true,
  "DnSessionCount": 1,
  "DnTimeZone": "Europe/Kyiv",
  "DnWebPushAllowed": false
}

```

### 5.3. Оновлення запису DnAppUser

**Правила оновлення:**

✅ **Оновлюються** (при кожному підключенні):

- `DnLastActivityOn` — завжди `new Date()`
- `DnSessionCount` — інкремент +1
- `DnLastIp` — якщо змінився
- `DnLastUserAgent` — якщо змінився
- `DnLocale` — якщо змінився (користувач змінив мову браузера)
- `DnTimeZone` — якщо змінився

✅ **Оновлюються** (при зміні Settings з debounce 2 секунди):

- `DnDaysUntilDeactivation`
- `DnDaysUntiDelete`
- `DnIsActive`
- `DnNotificationEnabled`
- `DnReceiveNotifications`
- `DnReceiveNotificationsApproval`
- `DnReceiveNotificationsEmail`
- `DnReceiveNotificationsFeed`
- `DnReceiveNotificationsProcess`
- `DnReceiveNotificationsTask`
- `DnWebPushAllowed`

❌ **НІКОЛИ не оновлюються:**

- `DnContact` — встановлюється один раз при створенні
- `DnFerstSeenOn` — timestamp першої реєстрації

ℹ️ **Оновлюються за потреби:**

- `DnExternalUserId`, `DnNotes` — тільки якщо змінюються явно

**Стратегія оновлення:**

```
1. Отримати поточний запис DnAppUser з Creatio
2. Порівняти кожне поле з локальними Settings
3. Сформувати PATCH запит тільки для змінених полів
4. Виконати batch update якщо змін багато (>5 полів)

```

### 5.4. Момент синхронізації DnAppUser

**Тригери для оновлення:**

| Подія | Дія | Debounce |
| --- | --- | --- |
| Підключення до Creatio | Оновити `DnLastActivityOn`, `DnSessionCount`, IP/UserAgent | Немає |
| Зміна будь-якого поля в Settings | Синхронізувати всі Settings поля | 2 секунди |
| Зміна мови браузера | Оновити `DnLocale` | Негайно |
| Зміна часового поясу ОС | Оновити `DnTimeZone` | Негайно |

---

## 6. Синхронізація даних (DnNotifications)

### 6.1. Вхідна синхронізація (Creatio → Extension)

### 6.1.1. Ендпоінт та фільтрація

**OData запит:**

```
GET /0/odata/DnNotifications
  ?$filter=DnContact/Id eq [Contact.Id] and DnDelete eq false
  &$orderby=CreatedOn desc
  &$select=Id,DnTitle,DnMessage,DnNotificationType,DnSourceUrl,
           DnIsRead,DnDataRead,DnVisaCanceled,DnVisaNegative,
           DnVisaPositive,CreatedOn,ModifiedOn

```

**Інкрементальна вибірка (для зменшення трафіку):**

```
1. Зберігати локально lastSyncTimestamp (UTC ISO 8601)
   Приклад: "2025-10-12T14:30:00.000Z"

2. При першому запиті:
   GET /0/odata/DnNotifications?$filter=...
   (без фільтра по часу, отримати всі)

3. При наступних запитах:
   GET /0/odata/DnNotifications
     ?$filter=... and ModifiedOn gt datetime'[lastSyncTimestamp]'

4. Після успішного sync:
   lastSyncTimestamp = max(ModifiedOn серед отриманих записів)

```

**Переваги інкрементального підходу:**

- ✅ Економія трафіку (10-100x зменшення)
- ✅ Швидша обробка (менше записів)
- ✅ Зменшення навантаження на Creatio

### 6.1.2. Локальна обробка даних

```
┌─ Отримано N записів з Creatio ────────┐
│                                        │
│ Для кожного запису:                   │
│                                        │
│ 1. Перевірити наявність в IndexedDB   │
│    по DnNotifications.Id              │
│         │                             │
│    ┌────┴────┐                        │
│    │         │                        │
│    ▼         ▼                        │
│ Новий   Існуючий                      │
│    │         │                        │
│    │         ▼                        │
│    │    2. Порівняти hash/timestamp   │
│    │       суттєвих полів:            │
│    │       - DnIsRead                 │
│    │       - DnDataRead               │
│    │       - DnVisa* (всі 3 поля)     │
│    │       - ModifiedOn               │
│    │            │                     │
│    │       ┌────┴────┐                │
│    │       │         │                │
│    │       ▼         ▼                │
│    │   Змінено  Без змін              │
│    │       │         │                │
│    │       ▼         ▼                │
│    │  Оновити    Пропустити           │
│    │   запис                          │
│    │                                  │
│    ▼                                  │
│ 3. Додати в IndexedDB                │
│    + Показати нотифікацію (якщо on)  │
│                                       │
│ 4. Перевірити видалені:              │
│    Записи є локально, але відсутні   │
│    в Creatio → прибрати з IndexedDB  │
│                                       │
└─ Оновити UI (без перезавантаження) ──┘

```

**Хешування для порівняння:**

```jsx
// Структура хешу (НЕ код)
hash = MD5(
  DnIsRead +
  DnDataRead +
  DnVisaCanceled +
  DnVisaNegative +
  DnVisaPositive +
  ModifiedOn
)

```

### 6.1.3. Обробка видалених повідомлень

**Сценарій:** Запис існує локально, але відсутній у відповіді Creatio (або `DnDelete=true`)

```
IF (localRecord не знайдено в Creatio response) AND
   (запит був БЕЗ інкрементального фільтра abo DnDelete=true):
  → Видалити з IndexedDB
  → Оновити UI
  → Зменшити badge count

```

### 6.2. Вихідна синхронізація (Extension → Creatio)

### 6.2.1. Події користувача для push

| Дія користувача | Поля для оновлення | Тригер sync |
| --- | --- | --- |
| Mark as Read | `DnIsRead=true`, `DnDataRead=now` | Негайно + черга |
| Delete | `DnDelete=true` | Негайно + черга |
| Visa: Canceled | `DnVisaCanceled=true`, інші=false | Негайно |
| Visa: Negative | `DnVisaNegative=true`, інші=false | Негайно |
| Visa: Positive | `DnVisaPositive=true`, інші=false | Негайно |

**Негайний push:**

```
1. Користувач натискає кнопку
2. Оптимістичне оновлення UI (instant feedback)
3. Відправка PATCH запиту до Creatio
4. При успіху — підтвердження
5. При помилці — rollback UI + додати в черігу offline

```

**Черга офлайн-змін:**

```jsx
// Структура черги
offlineQueue = [
  {
    id: 'uuid',
    notificationId: 'xxxxxxxx-xxxx-...',
    action: 'markAsRead' | 'delete' | 'visa',
    payload: { DnIsRead: true, DnDataRead: '...' },
    timestamp: '2025-10-12T14:30:00Z',
    retryCount: 0
  },
  ...
]

```

### 6.2.2. Batch оновлення

**Використовувати для масових дій:**

```
Масова дія "Mark All as Read" (50 повідомлень):
  ├─ Формуємо batch запит (Creatio Batch API)
  ├─ Відправляємо одним запитом
  └─ При успіху — оновлюємо всі записи локально

Замість:
  ├─ 50 окремих PATCH запитів (повільно, навантаження)

```

**Формат Creatio Batch:**

```json
{
  "$batch": [
    {
      "method": "PATCH",
      "url": "/0/odata/DnNotifications(xxxxxxxx-xxxx-...)",
      "body": { "DnIsRead": true, "DnDataRead": "2025-10-12T14:30:00Z" }
    },
    ...
  ]
}

```

### 6.2.3. Політика вирішення конфліктів

**Стратегія: "Останній виграє" (Last-Write-Wins)**

```
Timestamp-based порівняння:
  1. Extension має ModifiedOn локально
  2. Перед PATCH отримати актуальний ModifiedOn з Creatio
  3. ЯКЩО Creatio.ModifiedOn > Local.ModifiedOn:
       → Показати попередження користувачу
       → Запропонувати: "Overwrite" | "Keep Creatio version"
     ІНАКШЕ:
       → Виконати PATCH

```

---

**Спеціальні правила:**

| Поле | Правило конфлікту |
| --- | --- |
| `DnIsRead` | Якщо в Creatio `true` → завжди `true` локально (не можна "розпрочитати") |
| `DnDelete` | Якщо в Creatio `true` → видалити локально |
| `DnVisa*` | Взаємовиключність: тільки один з трьох може бути `true`; останній timestamp виграє |
| `DnDataRead` | Синхронізувати разом з `DnIsRead` |

**Приклад конфлікту (Visa):**

```
Сценарій:
1. User A (Extension): встановив DnVisaPositive=true в 14:30:00
2. User B (Creatio Web): встановив DnVisaNegative=true в 14:30:05
3. User A sync в 14:30:10

Рішення:
  → Creatio.ModifiedOn (14:30:05) > Local.ModifiedOn (14:30:00)
  → Показати User A: "Ваше рішення Positive було перезаписано на Negative користувачем B"
  → Оновити локальний стан на DnVisaNegative=true

```

### 6.3. Надійність та обробка помилок

### 6.3.1. Інтервали синхронізації

**Параметри:**

| Параметр | Мін | Рекомендовано | Макс | Одиниці |
| --- | --- | --- | --- | --- |
| Sync Interval | 10 | 30 | 300 | секунди |
| Request Timeout | 5 | 10 | 30 | секунди |
| Retry Delay (початковий) | 2 | 5 | - | секунди |
| Max Retry Attempts | 3 | 5 | 10 | спроби |

**Алгоритм Chrome Alarms API:**

```jsx
// Структура (НЕ код)
chrome.alarms.create('periodicSync', {
  delayInMinutes: 0,
  periodInMinutes: syncIntervalSeconds / 60
})

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'periodicSync') {
    syncManager.performSync()
  }
})

```

### 6.3.2. Експоненційна затримка ретраїв

**Формула затримки:**

```
delay = initialDelay * (2 ^ retryCount) + randomJitter

Приклад:
Retry 1: 5s  + (0-1s) = 5-6s
Retry 2: 10s + (0-2s) = 10-12s
Retry 3: 20s + (0-4s) = 20-24s
Retry 4: 40s + (0-8s) = 40-48s
Retry 5: 80s + (0-16s) = 80-96s

```

**Jitter (випадкова затримка):** Уникнення "thundering herd" проблеми при масових ретраях

### 6.3.3. Офлайн-режим

**Поведінка при втраті мережі:**

```
┌─ Network Lost ─────────────────────────┐
│                                         │
│ 1. Визначити стан:                     │
│    navigator.onLine === false          │
│         │                              │
│         ▼                              │
│ 2. Зупинити періодичний sync           │
│    chrome.alarms.clear('periodicSync') │
│         │                              │
│         ▼                              │
│ 3. Накопичувати зміни в offlineQueue   │
│    ├─ Mark as Read → queue            │
│    ├─ Delete → queue                  │
│    └─ Visa → queue                    │
│         │                              │
│         ▼                              │
│ 4. Показати UI індикатор "Offline"    │
│    (жовтий banner зверху)              │
│                                         │
└─────────────────────────────────────────┘

┌─ Network Restored ─────────────────────┐
│                                         │
│ 1. Визначити відновлення:              │
│    navigator.onLine === true           │
│         │                              │
│         ▼                              │
│ 2. Відновити періодичний sync          │
│         │                              │
│         ▼                              │
│ 3. Обробити offlineQueue:              │
│    ├─ Відправити всі зміни batch       │
│    ├─ При успіху → очистити черігу    │
│    └─ При помилці → повторити ретраї  │
│         │                              │
│         ▼                              │
│ 4. Показати success notification       │
│    "Синхронізовано 15 змін"            │
│                                         │
└─────────────────────────────────────────┘

```

**Persist offlineQueue:**

- Зберігати в `chrome.storage.local` (переживає перезапуск extension)
- Максимальний розмір черги: 1000 записів
- Після 1000 → показати попередження + очистити найстаріші

### 6.3.4. Обробка HTTP помилок

| HTTP Код | Дія | Retry |
| --- | --- | --- |
| 200, 204 | Успіх | - |
| 400 | Bad Request → показати помилку валідації | ❌ Ні |
| 401 | Unauthorized → перевірити сесію, запропонувати re-login | ✅ Після re-auth |
| 403 | Forbidden → недостатньо прав | ❌ Ні |
| 404 | Not Found → запис видалено в Creatio | ❌ Ні, видалити локально |
| 409 | Conflict → конфлікт версій | ✅ Після вирішення конфлікту |
| 429 | Too Many Requests → rate limit | ✅ Через 60 секунд |
| 500, 502, 503 | Server Error → тимчасова проблема | ✅ З експоненційною затримкою |
| Network Error | Немає інтернету | ✅ Через 5 секунд |

---

## 7. Налаштування (Options Page)

### 7.1. Структура інтерфейсу

**UI Layout з групуванням:**

```
┌─────────────────────────────────────────────────────────┐
│                   CREATIO NOTIFICATIONS                  │
│                      ⚙️ Settings                         │
├─────────────────────────────────────────────────────────┤
│                                                           │
│ ┌─ CONNECTION ─────────────────────────────────────┐   │
│ │                                                    │   │
│ │ Creatio URL *                                     │   │
│ │ [https://mycompany.creatio.com               ]   │   │
│ │ ℹ️ Example: https://yoursite.creatio.com         │   │
│ │                                                    │   │
│ │ Sync Interval (seconds)                           │   │
│ │ [10] ━━━●━━━━━━━━━━━━ [300]  Current: 30s        │   │
│ │ 💡 Recommended: 30s for optimal balance           │   │
│ │                                                    │   │
│ │ Status: ● Connected to Creatio                   │   │
│ │ [Test Connection]                                 │   │
│ │                                                    │   │
│ └────────────────────────────────────────────────────┘   │
│                                                           │
│ ┌─ NOTIFICATION TYPES ──────────────────────────────┐   │
│ │                                                    │   │
│ │ 🔔 Enable Notifications [Toggle: ON]             │   │
│ │                                                    │   │
│ │ ☑ Reminder        [🎨 #4CAF50 ▼]                 │   │
│ │ ☑ Visa            [🎨 #FF9800 ▼]                 │   │
│ │ ☑ Email           [🎨 #2196F3 ▼]                 │   │
│ │ ☑ ESN             [🎨 #9C27B0 ▼]                 │   │
│ │ ☑ System          [🎨 #607D8B ▼]                 │   │
│ │ ☑ Custom          [🎨 #795548 ▼]                 │   │
│ │                                                    │   │
│ └────────────────────────────────────────────────────┘   │
│                                                           │
│ ┌─ DISPLAY SETTINGS ────────────────────────────────┐   │
│ │                                                    │   │
│ │ 🔔 Show Popup Notifications [Toggle: ON]         │   │
│ │                                                    │   │
│ │ Auto-close timeout (seconds)                      │   │
│ │ [5        ] (0 = never close)                    │   │
│ │                                                    │   │
│ │ Window focus interval (seconds)                   │   │
│ │ [2        ]                                       │   │
│ │                                                    │   │
│ │ Language / Мова                                   │   │
│ │ [Українська ▼] (Українська | English)            │   │
│ │                                                    │   │
│ └────────────────────────────────────────────────────┘   │
│                                                           │
│ ┌─ DATA MANAGEMENT ─────────────────────────────────┐   │
│ │                                                    │   │
│ │ Days Until Deactivation (max: 30)                │   │
│ │ [14       ] ℹ️ How long to keep inactive records │   │
│ │                                                    │   │
│ │ Days Until Delete (max: 120)                      │   │
│ │ [30       ] ℹ️ Permanent deletion after this     │   │
│ │                                                    │   │
│ │ ☑ Active                                          │   │
│ │   □ Pause all notifications                       │   │
│ │                                                    │   │
│ └────────────────────────────────────────────────────┘   │
│                                                           │
│ ┌─ ADVANCED ────────────────────────────────────────┐   │
│ │                                                    │   │
│ │ 🐛 Debug Logging [Off ▼] (Off|Info|Debug)        │   │
│ │ 📤 [Export Logs]  [Clear Cache]                  │   │
│ │                                                    │   │
│ └────────────────────────────────────────────────────┘   │
│                                                           │
│               [Cancel]  [Save Changes]                   │
│                                                           │
└─────────────────────────────────────────────────────────┘

```

### 7.2. Детальний опис полів

### 7.2.1. Група CONNECTION

**Creatio URL**

- **Type:** Text input (URL)
- **Required:** ✅ Так
- **Validation:**
    - Регулярний вираз: `^https:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(:[0-9]{1,5})?(\/.*)?$`
    - Приклади валідних: `https://company.creatio.com`, `https://192.168.1.100:8080`
    - Приклади невалідних: `http://...` (не HTTPS), `creatio.com` (без протоколу)
- **Error messages:**
    - Порожнє поле: "Creatio URL is required"
    - Невалідний формат: "Please enter a valid HTTPS URL"
    - Немає HTTPS: "Only HTTPS connections are allowed for security"
- **UI Hints:**
    - Placeholder: `https://yoursite.creatio.com`
    - Tooltip: "The URL of your Creatio instance (must use HTTPS)"

**Sync Interval**

- **Type:** Range slider + number input
- **Min:** 10 секунд
- **Default:** 30 секунд
- **Max:** 300 секунд (5 хвилин)
- **Step:** 5 секунд
- **Display:** Показувати поточне значення в секундах + конвертувати в хвилини якщо ≥60s
    - Приклад: "Current: 30s" або "Current: 2m 30s"
- **UI Hints:**
    - Під слайдером: "💡 Recommended: 30s for optimal balance between data freshness and performance"
    - Tooltip: "How often to check for new notifications from Creatio"

**Test Connection Button**

- **Action:**
    1. Валідувати Creatio URL
    2. Спробувати GET запит до `/rest/CreatioApiService/GetCurrentUserInfo`
    3. Показати результат:
        - ✅ Success: "Connected successfully as [UserName]"
        - ❌ Error: "Connection failed: [error message]"
- **Visual feedback:** Loading spinner під час перевірки

### 7.2.2. Група NOTIFICATION TYPES

**Master Toggle: Enable Notifications**

- **Type:** Material Design Switch
- **Default:** ON (true)
- **Behavior:** Якщо OFF → всі типи disable (grey out), не отримувати жодних нотифікацій
- **Sync to:** `DnAppUser.DnNotificationEnabled`

**Типи повідомлень (6 штук):**

| UI Label | Checkbox Default | Color Default | Creatio Field Mapping |
| --- | --- | --- | --- |
| 🔔 Reminder | ☑ true | `#4CAF50` (зелений) | `DnReceiveNotifications` |
| ✍️ Visa | ☑ true | `#FF9800` (помаранчевий) | `DnReceiveNotificationsApproval` |
| 📧 Email | ☑ true | `#2196F3` (синій) | `DnReceiveNotificationsEmail` |
| 💬 ESN | ☑ true | `#9C27B0` (фіолетовий) | `DnReceiveNotificationsFeed` |
| ⚙️ System | ☑ true | `#607D8B` (сірий) | `DnReceiveNotificationsProcess` + `DnReceiveNotificationsTask` |
| ⭐ Custom | ☑ true | `#795548` (коричневий) | (додаткове поле) |

**Color Picker для кожного типу:**

- **Type:** HTML5 `<input type="color">`
- **Position:** Праворуч від назви типу
- **Preview:** Маленький квадрат 24x24px з обраним кольором
- **Apply to:** Вертикальна ліва смуга (4px ширина) в notification card
- **Storage:** Зберігати в `chrome.storage.sync` як hex-код: `notificationColors: { reminder: '#4CAF50', ... }`

**UI Behavior:**

```
Якщо Master Toggle = OFF:
  ├─ Всі 6 типів стають grey out (disabled)
  ├─ Color pickers також disabled
  └─ Tooltip: "Enable notifications first"

Якщо Master Toggle = ON:
  ├─ Кожен тип можна вмикати/вимикати окремо
  └─ Color picker активний для кожного типу

```

### 7.2.3. Група DISPLAY SETTINGS

**Show Popup Notifications**

- **Type:** Material Switch
- **Default:** ON
- **Behavior:**
    - ON: Показувати Chrome notifications API
    - OFF: Тільки badge на іконці + список в popup
- **Sync to:** `DnAppUser.DnWebPushAllowed`

**Auto-close timeout**

- **Type:** Number input
- **Min:** 0 (ніколи не закривати)
- **Default:** 5 секунд
- **Max:** 60 секунд
- **Validation:** Тільки цілі числа
- **UI Hint:** "0 means notifications never auto-close"
- **Apply to:** Chrome notifications `requireInteraction: timeout === 0`

**Window focus interval**

- **Type:** Number input
- **Default:** 2 секунди
- **Range:** 1-10 секунд
- **Purpose:** Затримка перед фокусуванням вікна Creatio при кліку на notification
- **UI Hint:** "Delay before focusing Creatio window when clicking notification"

**Language / Мова**

- **Type:** Select dropdown
- **Options:**
    - 🇺🇦 Українська (`uk`)
    - 🇬🇧 English (`en`)
- **Default:** Автоматично з `navigator.language` (uk якщо `uk-UA`, en в інших випадках)
- **Storage:** `chrome.storage.sync.locale`
- **Behavior:** Перезавантажити всі текстові рядки з `/assets/locales/{locale}.json`

### 7.2.4. Група DATA MANAGEMENT

**Days Until Deactivation**

- **Type:** Number input
- **Default:** 14
- **Min:** 1
- **Max:** 30
- **Validation:**
    - Якщо > 30: показати error "Maximum is 30 days"
    - Червона обводка при invalid значенні
- **Sync to:** `DnAppUser.DnDaysUntilDeactivation`
- **UI Hint:** Tooltip: "Inactive notifications will be marked for deletion after this period"

**Days Until Delete**

- **Type:** Number input
- **Default:** 30
- **Min:** 1
- **Max:** 120
- **Validation:**
    - Якщо > 120: error "Maximum is 120 days"
    - Має бути ≥ Days Until Deactivation: якщо менше → warning "Should be ≥ Days Until Deactivation"
- **Sync to:** `DnAppUser.DnDaysUntiDelete`
- **UI Hint:** "Notifications will be permanently deleted after this period"

**Active**

- **Type:** Checkbox
- **Default:** ☑ true
- **Label:** "Pause all notifications"
- **Behavior:**
    - Якщо unchecked: `DnIsActive = false`
    - Призупинити отримання нових notifications
    - Існуючі залишаються доступними
- **Sync to:** `DnAppUser.DnIsActive`

### 7.2.5. Група ADVANCED

**Debug Logging**

- **Type:** Select dropdown
- **Options:**
    - Off (default)
    - Info (загальні події)
    - Debug (детальні логи для розробки)
- **Storage:** `chrome.storage.local.logLevel`
- **Behavior:** Контролювати `console.log/info/debug` виводи

**Export Logs**

- **Type:** Button
- **Action:**
    1. Зібрати всі логи з `chrome.storage.local.logs`
    2. Сформувати JSON файл з metadata (версія extension, browser, OS, timestamp)
    3. Скачати як `creatio-notifications-logs-[timestamp].json`

**Clear Cache**

- **Type:** Button (червоний колір)
- **Action:**
    1. Показати confirmation dialog: "⚠️ This will clear all cached notifications. Continue?"
    2. Якщо Yes:
        - Очистити IndexedDB
        - Очистити offlineQueue
        - Скинути lastSyncTimestamp
        - Показати success: "Cache cleared. Extension will re-sync on next interval."

### 7.3. Валідації та помилки

**Real-time валідація (під час введення):**

```css
/* Приклад стилів для валідації */
input.valid {
  border: 2px solid #4CAF50;
}

input.invalid {
  border: 2px solid #F44336;
}

.error-message {
  color: #F44336;
  font-size: 12px;
  margin-top: 4px;
  display: flex;
  align-items: center;
  gap: 4px;
}

.error-message::before {
  content: "⚠️";
}

```

**Приклади помилок:**

| Поле | Умова | Повідомлення |
| --- | --- | --- |
| Creatio URL | Порожнє | "⚠️ Creatio URL is required" |
| Creatio URL | Не HTTPS | "⚠️ Only HTTPS connections are allowed" |
| Days Until Deactivation | > 30 | "⚠️ Maximum is 30 days" |
| Days Until Delete | > 120 | "⚠️ Maximum is 120 days" |
| Days Until Delete | < Days Until Deactivation | "⚠️ Should be ≥ Days Until Deactivation (14 days)" |
| Sync Interval | < 10 | "⚠️ Minimum is 10 seconds to avoid server overload" |

### 7.4. Синхронізація Settings → DnAppUser

**Debounce Strategy:**

```
1. Користувач змінює будь-яке поле
2. Запускається таймер 2 секунди
3. Якщо нові зміни протягом 2с → скинути таймер
4. Через 2с без змін → виконати sync

```

**Повна матриця синхронізації:**

| Options Field | DnAppUser Field | Default | Min | Max | Notes |
| --- | --- | --- | --- | --- | --- |
| Enable Notifications (master) | DnNotificationEnabled | true | - | - | Master toggle |
| Reminder | DnReceiveNotifications | true | - | - | Checkbox |
| Visa | DnReceiveNotificationsApproval | true | - | - | Checkbox |
| Email | DnReceiveNotificationsEmail | true | - | - | Checkbox |
| ESN | DnReceiveNotificationsFeed | true | - | - | Checkbox |
| System | DnReceiveNotificationsProcess <br> DnReceiveNotificationsTask | true | - | - | Один checkbox → 2 поля |
| Custom | (поки немає поля в Creatio) | true | - | - | Зберігати локально |
| Show Popup Notifications | DnWebPushAllowed | false | - | - | Switch |
| Days Until Deactivation | DnDaysUntilDeactivation | 14 | 1 | 30 | Number |
| Days Until Delete | DnDaysUntiDelete | 30 | 1 | 120 | Number |
| Active | DnIsActive | true | - | - | Checkbox |
| Language | DnLocale | auto | - | - | Select (uk/en) |
| - | DnTimeZone | auto | - | - | Автоматично з `Intl` |

**Поля що НЕ синхронізуються (локальні Settings):**

- Sync Interval → тільки в `chrome.storage.sync`
- Auto-close timeout → тільки локально
- Window focus interval → тільки локально
- Debug Logging → тільки локально
- Кольори типів → тільки локально в `chrome.storage.sync.notificationColors`

**Логіка оновлення DnAppUser:**

```jsx
// Pseudo-code
async function syncSettingsToDnAppUser(changedFields) {
  // 1. Отримати поточний запис DnAppUser з Creatio
  const currentRecord = await creatioApi.getDnAppUser(contactId)

  // 2. Сформувати PATCH тільки для змінених полів
  const patchData = {}

  if (changedFields.includes('enableNotifications')) {
    patchData.DnNotificationEnabled = settings.enableNotifications
  }
  if (changedFields.includes('reminder')) {
    patchData.DnReceiveNotifications = settings.reminder
  }
  // ... інші поля

  // 3. Якщо System змінено → оновити 2 поля
  if (changedFields.includes('system')) {
    patchData.DnReceiveNotificationsProcess = settings.system
    patchData.DnReceiveNotificationsTask = settings.system
  }

  // 4. Завжди оновлювати LastActivityOn
  patchData.DnLastActivityOn = new Date().toISOString()

  // 5. Виконати PATCH
  await creatioApi.updateDnAppUser(currentRecord.Id, patchData)

  // 6. Показати success toast
  showToast('Settings saved successfully', 'success')
}

```

---

## 8. UI/UX Специфікація

### 8.1. Popup UI — Список повідомлень

### 8.1.1. Загальний layout

```
┌────────────────────────────────────────────────┐
│  🔔 Notifications               [⚙️] [🔄]     │ ← Header
├────────────────────────────────────────────────┤
│  ● Connected to Creatio                       │ ← Status bar
├────────────────────────────────────────────────┤
│  [🔍 Search] [Filter ▼] [Sort ▼]             │ ← Toolbar
│  [✓ Select All] [📖 Mark All Read] [🗑️ Delete]│
├────────────────────────────────────────────────┤
│                                                │
│  ┌──[#4CAF50]──────────────────────────┐  •  │ ← Notification card
│  │ Reminder  Task assigned              │     │   (непрочитана)
│  ├──────────────────────────────────────┤     │
│  │ You have a new task: Review Q4...   │     │
│  │                                      │     │
│  │ 📅 12.10.2025 14:30                  │     │
│  │ [Mark as Read] [Delete]              │     │
│  └──────────────────────────────────────┘     │
│                                                │
│  ┌──[#FF9800]──────────────────────────┐  •  │ ← Visa notification
│  │ Visa  Approval request               │     │
│  ├──────────────────────────────────────┤     │
│  │ Please approve invoice #12345        │     │
│  │                                      │     │
│  │ 📅 12.10.2025 12:15                  │     │
│  │ Decision: [Canceled ▼]               │     │
│  │ [Mark as Read] [Delete]              │     │
│  └──────────────────────────────────────┘     │
│                                                │
│  ┌──[#2196F3]──────────────────────────┐  •  │ ← Прочитана
│  │ Email  New message from client      │     │   (зелена крапка,
│  ├──────────────────────────────────────┤     │    opacity 0.8)
│  │ Client ABC sent you a message...    │     │
│  │                                      │     │
│  │ 📅 11.10.2025 16:45                  │     │
│  │ [Delete]                             │     │
│  └──────────────────────────────────────┘     │
│                                                │
│  [Load More (15 remaining)]                   │ ← Lazy loading
│                                                │
└────────────────────────────────────────────────┘

```

### 8.1.2. Notification Card — детальна структура

**Анатомія картки:**

```
┌─[Accent Color 4px]───────────────────────────┐
│ [Type Badge] Title                       [•] │ ← Dot indicator
├──────────────────────────────────────────────┤
│ Message text (max 2 lines with ellipsis)    │
│                                              │
│ 📅 CreatedOn   🔗 Open in Creatio           │ ← Metadata
│                                              │
│ [Action buttons based on type]               │ ← Dynamic actions
└──────────────────────────────────────────────┘

```

**CSS структура (приклад стилів):**

```css
/* Основна картка */
.notification-card {
  position: relative;
  background: white;
  border-radius: 12px;
  padding: 16px 16px 16px 20px; /* +4px left для accent bar */
  margin-bottom: 12px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.08);
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  border-left: 4px solid var(--accent-color); /* Кольорова смуга */
}

.notification-card:hover {
  box-shadow: 0 4px 16px rgba(0,0,0,0.12);
  transform: translateY(-2px);
}

/* Акцентна кольорова смуга */
.notification-card::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 4px;
  background: var(--accent-color);
  border-radius: 12px 0 0 12px;
}

/* Стан: непрочитана */
.notification-card.unread {
  background: rgba(var(--accent-color-rgb), 0.05);
  border-left-width: 6px; /* Товстіша смуга */
}

.notification-card.unread .title {
  font-weight: 600;
}

/* Стан: прочитана */
.notification-card.read {
  opacity: 0.8;
}
  
  /* Стан: помічена на видалення */
.notification-card.deleted {
  opacity: 0.5;
  background: rgba(244, 67, 54, 0.05);
}

.notification-card.deleted .message {
  text-decoration: line-through;
}

/* Type Badge */
.type-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  background: rgba(var(--accent-color-rgb), 0.1);
  color: var(--accent-color-dark);
}

/* Dot Indicator */
.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  position: absolute;
  top: 16px;
  right: 16px;
}

.status-dot.unread {
  background: #F44336;
  animation: pulse-dot 2s infinite;
}

.status-dot.read {
  background: #4CAF50;
}

@keyframes pulse-dot {
  0%, 100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.6;
    transform: scale(1.2);
  }
}

/* Title */
.notification-title {
  font-size: 16px;
  font-weight: 400;
  color: #212121;
  margin-bottom: 8px;
  display: flex;
  align-items: center;
  gap: 8px;
}

/* Message */
.notification-message {
  font-size: 14px;
  color: #616161;
  line-height: 1.5;
  margin-bottom: 12px;

  /* Обмеження до 2 рядків */
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Metadata */
.notification-metadata {
  display: flex;
  align-items: center;
  gap: 16px;
  font-size: 12px;
  color: #9E9E9E;
  margin-bottom: 12px;
}

.notification-metadata a {
  color: #2196F3;
  text-decoration: none;
  transition: color 0.2s;
}

.notification-metadata a:hover {
  color: #1976D2;
  text-decoration: underline;
}

/* Action Buttons */
.notification-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.action-btn {
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  border: 1px solid #E0E0E0;
  background: white;
  color: #616161;
  cursor: pointer;
  transition: all 0.2s;
}

.action-btn:hover {
  background: #F5F5F5;
  border-color: #BDBDBD;
  transform: scale(1.02);
}

.action-btn.primary {
  background: #2196F3;
  color: white;
  border-color: #2196F3;
}

.action-btn.primary:hover {
  background: #1976D2;
  border-color: #1976D2;
}

.action-btn.danger {
  color: #F44336;
  border-color: #F44336;
}

.action-btn.danger:hover {
  background: rgba(244, 67, 54, 0.08);
}
```

Продовжую документ з місця зупинки (CSS стилі для notification card):

---

```css

```

### 8.1.3. Візуалізація типів повідомлень

**Type Badge з іконками:**

| Тип | Badge Label | Emoji | Background (приклад) | Text Color |
| --- | --- | --- | --- | --- |
| Reminder | REMINDER | 🔔 | `rgba(76, 175, 80, 0.1)` | `#2E7D32` |
| Visa | APPROVAL | ✍️ | `rgba(255, 152, 0, 0.1)` | `#E65100` |
| Email | EMAIL | 📧 | `rgba(33, 150, 243, 0.1)` | `#1565C0` |
| ESN | FEED | 💬 | `rgba(156, 39, 176, 0.1)` | `#6A1B9A` |
| System | SYSTEM | ⚙️ | `rgba(96, 125, 139, 0.1)` | `#37474F` |
| Custom | CUSTOM | ⭐ | `rgba(121, 85, 72, 0.1)` | `#4E342E` |

**Мапінг DnNotificationType → UI:**

```jsx
// Структура (НЕ фінальний код)
const notificationTypeConfig = {
  'Reminder': {
    label: 'REMINDER',
    emoji: '🔔',
    defaultColor: '#4CAF50',
    creatioField: 'DnReceiveNotifications'
  },
  'Visa': {
    label: 'APPROVAL',
    emoji: '✍️',
    defaultColor: '#FF9800',
    creatioField: 'DnReceiveNotificationsApproval'
  },
  'Email': {
    label: 'EMAIL',
    emoji: '📧',
    defaultColor: '#2196F3',
    creatioField: 'DnReceiveNotificationsEmail'
  },
  'ESN': {
    label: 'FEED',
    emoji: '💬',
    defaultColor: '#9C27B0',
    creatioField: 'DnReceiveNotificationsFeed'
  },
  'System': {
    label: 'SYSTEM',
    emoji: '⚙️',
    defaultColor: '#607D8B',
    creatioField: ['DnReceiveNotificationsProcess', 'DnReceiveNotificationsTask']
  },
  'Custom': {
    label: 'CUSTOM',
    emoji: '⭐',
    defaultColor: '#795548',
    creatioField: null // поки немає в Creatio
  }
}

```

### 8.1.4. Дії з повідомленнями

**Універсальні дії (для всіх типів):**

```html
<!-- Структура кнопок -->
<div class="notification-actions">
  <!-- Якщо непрочитано -->
  <button class="action-btn primary">
    <span>📖</span> Mark as Read
  </button>

  <!-- Кнопка видалення -->
  <button class="action-btn danger">
    <span>🗑️</span> Delete
  </button>
</div>

```

**Специфічні дії для Visa:**

```html
<div class="notification-actions">
  <!-- Dropdown для вибору рішення -->
  <select class="visa-decision-select">
    <option value="">Select decision...</option>
    <option value="canceled">🚫 Canceled</option>
    <option value="negative">❌ Negative</option>
    <option value="positive">✅ Positive</option>
  </select>

  <button class="action-btn primary">Apply</button>
  <button class="action-btn">Mark as Read</button>
  <button class="action-btn danger">Delete</button>
</div>

```

**Стилі Visa dropdown:**

```css
.visa-decision-select {
  padding: 6px 32px 6px 12px;
  border-radius: 6px;
  border: 1px solid #E0E0E0;
  background: white;
  font-size: 13px;
  cursor: pointer;
  appearance: none;
  background-image: url("data:image/svg+xml,..."); /* Кастомна стрілка */
  background-repeat: no-repeat;
  background-position: right 8px center;
  transition: all 0.2s;
}

.visa-decision-select:hover {
  border-color: #BDBDBD;
  background-color: #FAFAFA;
}

.visa-decision-select:focus {
  outline: none;
  border-color: #2196F3;
  box-shadow: 0 0 0 3px rgba(33, 150, 243, 0.1);
}

/* Кольори опцій */
.visa-decision-select option[value="canceled"] {
  background: rgba(158, 158, 158, 0.1);
}

.visa-decision-select option[value="negative"] {
  background: rgba(244, 67, 54, 0.1);
}

.visa-decision-select option[value="positive"] {
  background: rgba(76, 175, 80, 0.1);
}

```

**Логіка Visa рішення:**

```jsx
// Мапінг значень
const visaDecisionMapping = {
  'canceled': {
    DnVisaCanceled: true,
    DnVisaNegative: false,
    DnVisaPositive: false,
    emoji: '🚫',
    color: '#9E9E9E'
  },
  'negative': {
    DnVisaCanceled: false,
    DnVisaNegative: true,
    DnVisaPositive: false,
    emoji: '❌',
    color: '#F44336'
  },
  'positive': {
    DnVisaCanceled: false,
    DnVisaNegative: false,
    DnVisaPositive: true,
    emoji: '✅',
    color: '#4CAF50'
  }
}

```

### 8.1.5. Масові операції (Toolbar)

**UI елементи:**

```html
<div class="toolbar">
  <div class="toolbar-left">
    <!-- Пошук -->
    <input
      type="text"
      class="search-input"
      placeholder="🔍 Search notifications..."
    />

    <!-- Фільтр за типом -->
    <select class="filter-select">
      <option value="all">All Types</option>
      <option value="reminder">🔔 Reminder</option>
      <option value="visa">✍️ Visa</option>
      <option value="email">📧 Email</option>
      <option value="esn">💬 ESN</option>
      <option value="system">⚙️ System</option>
      <option value="custom">⭐ Custom</option>
    </select>

    <!-- Сортування -->
    <select class="sort-select">
      <option value="newest">Newest First</option>
      <option value="oldest">Oldest First</option>
      <option value="unread">Unread First</option>
    </select>
  </div>

  <div class="toolbar-right">
    <!-- Кількість обраних -->
    <span class="selected-count">0 selected</span>
  </div>
</div>

<div class="bulk-actions">
  <label class="checkbox-label">
    <input type="checkbox" id="select-all" />
    <span>Select All</span>
  </label>

  <button class="bulk-btn" disabled>
    <span>📖</span> Mark All as Read
  </button>

  <button class="bulk-btn danger" disabled>
    <span>🗑️</span> Delete Selected
  </button>
</div>

```

**Стан кнопок:**

| Умова | Кнопки стан |
| --- | --- |
| 0 обрано | Всі bulk buttons disabled (сірі) |
| 1+ обрано | Bulk buttons enabled |
| Select All активний | Всі повідомлення обрані, count показує загальну кількість |

**Логіка Select All:**

```
IF Select All checked:
  ├─ Обрати всі ВИДИМІ повідомлення (після фільтрації)
  ├─ Додати клас .selected до всіх карток
  ├─ Оновити selected-count: "15 selected"
  └─ Enable bulk action buttons

IF Select All unchecked:
  ├─ Зняти виділення з усіх
  ├─ Прибрати .selected клас
  ├─ selected-count: "0 selected"
  └─ Disable bulk action buttons

```

### 8.1.6. Lazy Loading (віртуалізація)

**Поведінка при великій кількості повідомлень:**

```
Початкове завантаження: 20 повідомлень

Scroll до кінця списку:
  ├─ Показати "Loading..."
  ├─ Завантажити наступні 20
  └─ Додати до списку з fade-in анімацією

Якщо залишилось < 20:
  └─ Показати: "All notifications loaded"

Якщо > 100 повідомлень локально:
  └─ Використати віртуальний скрол (рендерити тільки видимі)

```

**Кнопка "Load More":**

```html
<button class="load-more-btn">
  <span class="spinner" hidden>⏳</span>
  <span class="text">Load More (25 remaining)</span>
</button>

```

```css
.load-more-btn {
  width: 100%;
  padding: 12px;
  margin-top: 16px;
  border: 2px dashed #E0E0E0;
  background: transparent;
  border-radius: 8px;
  color: #616161;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.load-more-btn:hover {
  background: #FAFAFA;
  border-color: #BDBDBD;
}

.load-more-btn.loading .spinner {
  display: inline-block;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

```

### 8.2. Popup Notifications (Chrome Notifications API)

### 8.2.1. Структура Chrome notification

**Формат:**

```jsx
// Структура (НЕ фінальний код)
chrome.notifications.create(notificationId, {
  type: 'basic',
  iconUrl: 'assets/icons/icon-128.png',
  title: `${typeEmoji} ${notificationType}: ${title}`,
  message: messagePreview, // Макс 100 символів
  contextMessage: `Created: ${formattedDate}`,
  priority: priority, // 0 = default, 1 = high (для Visa)
  requireInteraction: autoCloseTimeout === 0, // Не закривати автоматично
  buttons: [
    { title: '📖 Mark as Read' },
    { title: '🔗 Open' }
  ]
})

```

**Приклад реальної нотифікації:**

```
┌────────────────────────────────────────┐
│ [Icon] Creatio Notifications           │
├────────────────────────────────────────┤
│ ✍️ APPROVAL: Invoice Approval          │
│                                        │
│ Please approve invoice #12345 from     │
│ supplier ABC. Amount: $15,000.         │
│                                        │
│ Created: 12.10.2025 14:30             │
│                                        │
│ [📖 Mark as Read]  [🔗 Open]          │
└────────────────────────────────────────┘

```

### 8.2.2. Пріоритети та поведінка

**Пріоритети:**

| Тип | Priority | Auto-close | Sound | Примітка |
| --- | --- | --- | --- | --- |
| Visa | 1 (high) | За налаштуванням | ✅ Так | Потребує уваги |
| Reminder | 0 (default) | За налаштуванням | ✅ Так | Стандартна |
| Email | 0 (default) | За налаштуванням | ✅ Так | Стандартна |
| ESN | 0 (default) | За налаштуванням | ❌ Ні | Менш важлива |
| System | 0 (default) | За налаштуванням | ❌ Ні | Інформаційна |
| Custom | 0 (default) | За налаштуванням | ✅ Так | Стандартна |

**Auto-close timeout:**

```
IF Settings.autoCloseTimeout === 0:
  requireInteraction = true  // Не закривати автоматично
ELSE:
  requireInteraction = false
  setTimeout(() => {
    chrome.notifications.clear(notificationId)
  }, Settings.autoCloseTimeout * 1000)

```

### 8.2.3. Обробка кліків

**Click на notification body:**

```
1. Відкрити extension popup
2. Автоматично scrollToNotification(notificationId)
3. Застосувати highlight анімацію на картці
4. Закрити Chrome notification

```

**Click на "Mark as Read" button:**

```
1. Оновити DnNotifications.DnIsRead = true
2. Оновити локальний кеш
3. Відправити PATCH до Creatio
4. Закрити notification
5. Оновити badge count

```

**Click на "Open" button:**

```
1. Отримати DnSourceUrl з notification
2. Відкрити нову вкладку з Creatio
3. Навігувати до DnSourceUrl
4. Після затримки (Settings.windowFocusInterval):
   - Фокусувати вікно Creatio
5. Автоматично mark as read

```

**Highlight анімація для scroll:**

```css
@keyframes highlight-pulse {
  0% {
    background: rgba(33, 150, 243, 0);
    box-shadow: 0 0 0 0 rgba(33, 150, 243, 0.4);
  }
  50% {
    background: rgba(33, 150, 243, 0.15);
    box-shadow: 0 0 0 8px rgba(33, 150, 243, 0);
  }
  100% {
    background: rgba(33, 150, 243, 0);
    box-shadow: 0 0 0 0 rgba(33, 150, 243, 0);
  }
}

.notification-card.highlighted {
  animation: highlight-pulse 1.5s ease-out;
}

```

### 8.3. Дизайн-система та доступність

### 8.3.1. Кольорова палітра

**Primary Colors:**

```css
:root {
  /* Primary (Creatio Blue) */
  --primary: #1976D2;
  --primary-light: #42A5F5;
  --primary-dark: #1565C0;
  --primary-rgb: 25, 118, 210;

  /* Secondary */
  --secondary: #424242;
  --secondary-light: #616161;
  --secondary-dark: #212121;

  /* Semantic Colors */
  --success: #4CAF50;
  --success-light: #66BB6A;
  --success-dark: #2E7D32;

  --warning: #FF9800;
  --warning-light: #FFB74D;
  --warning-dark: #E65100;

  --error: #F44336;
  --error-light: #E57373;
  --error-dark: #C62828;

  --info: #2196F3;
  --info-light: #64B5F6;
  --info-dark: #1565C0;

  /* Neutral */
  --background: #FAFAFA;
  --surface: #FFFFFF;
  --divider: #E0E0E0;

  /* Text */
  --text-primary: #212121;
  --text-secondary: #616161;
  --text-disabled: #9E9E9E;
  --text-hint: #BDBDBD;
}

```

**Dark mode support (опційно для майбутнього):**

```css
@media (prefers-color-scheme: dark) {
  :root {
    --background: #121212;
    --surface: #1E1E1E;
    --text-primary: #FFFFFF;
    --text-secondary: #B0B0B0;
    --divider: #2C2C2C;
  }
}

```

### 8.3.2. Typography Scale

```css
:root {
  /* Font Family */
  --font-primary: 'Roboto', 'Inter', -apple-system, BlinkMacSystemFont,
                  'Segoe UI', system-ui, sans-serif;

  /* Font Sizes */
  --font-size-xs: 11px;
  --font-size-sm: 12px;
  --font-size-base: 14px;
  --font-size-lg: 16px;
  --font-size-xl: 18px;
  --font-size-2xl: 20px;
  --font-size-3xl: 24px;

  /* Font Weights */
  --font-weight-regular: 400;
  --font-weight-medium: 500;
  --font-weight-semibold: 600;
  --font-weight-bold: 700;

  /* Line Heights */
  --line-height-tight: 1.25;
  --line-height-normal: 1.5;
  --line-height-relaxed: 1.75;
}

/* Використання */
body {
  font-family: var(--font-primary);
  font-size: var(--font-size-base);
  line-height: var(--line-height-normal);
  color: var(--text-primary);
}

h1 {
  font-size: var(--font-size-3xl);
  font-weight: var(--font-weight-bold);
  line-height: var(--line-height-tight);
}

h2 {
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-semibold);
}

.caption {
  font-size: var(--font-size-sm);
  color: var(--text-secondary);
}

```

### 8.3.3. Spacing System (8px grid)

```css
:root {
  --spacing-xs: 4px;   /* 0.5 units */
  --spacing-sm: 8px;   /* 1 unit */
  --spacing-md: 16px;  /* 2 units */
  --spacing-lg: 24px;  /* 3 units */
  --spacing-xl: 32px;  /* 4 units */
  --spacing-2xl: 48px; /* 6 units */
  --spacing-3xl: 64px; /* 8 units */
}

```

### 8.3.4. Elevation (Shadows)

```css
:root {
  /* Material Design Elevation */
  --elevation-0: none;
  --elevation-1: 0 1px 3px rgba(0,0,0,0.12), 0 1px 2px rgba(0,0,0,0.24);
  --elevation-2: 0 3px 6px rgba(0,0,0,0.16), 0 3px 6px rgba(0,0,0,0.23);
  --elevation-3: 0 10px 20px rgba(0,0,0,0.19), 0 6px 6px rgba(0,0,0,0.23);
  --elevation-4: 0 14px 28px rgba(0,0,0,0.25), 0 10px 10px rgba(0,0,0,0.22);
  --elevation-5: 0 19px 38px rgba(0,0,0,0.30), 0 15px 12px rgba(0,0,0,0.22);
}

/* Використання */
.notification-card {
  box-shadow: var(--elevation-2);
}

.notification-card:hover {
  box-shadow: var(--elevation-3);
}

.modal {
  box-shadow: var(--elevation-5);
}

```

### 8.3.5. Анімації та переходи

**Timing Functions:**

```css
:root {
  /* Material Design Easing */
  --ease-standard: cubic-bezier(0.4, 0.0, 0.2, 1); /* Стандартний */
  --ease-decelerate: cubic-bezier(0.0, 0.0, 0.2, 1); /* Сповільнення */
  --ease-accelerate: cubic-bezier(0.4, 0.0, 1, 1); /* Прискорення */
  --ease-sharp: cubic-bezier(0.4, 0.0, 0.6, 1); /* Різкий */

  /* Durations */
  --duration-instant: 100ms;
  --duration-fast: 200ms;
  --duration-normal: 300ms;
  --duration-slow: 500ms;
}

```

**Основні анімації:**

```css
/* Fade In */
@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.fade-in {
  animation: fadeIn var(--duration-normal) var(--ease-decelerate);
}

/* Slide In (для popup notifications) */
@keyframes slideIn {
  from {
    transform: translateX(100%);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}

.slide-in {
  animation: slideIn var(--duration-normal) var(--ease-decelerate);
}

/* Pulse (для connection indicator) */
@keyframes pulse {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.6;
  }
}

.pulse {
  animation: pulse 2s var(--ease-standard) infinite;
}

/* Ripple effect (Material Design) */
@keyframes ripple {
  0% {
    transform: scale(0);
    opacity: 1;
  }
  100% {
    transform: scale(4);
    opacity: 0;
  }
}

.ripple-effect::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  width: 20px;
  height: 20px;
  background: rgba(255,255,255,0.5);
  border-radius: 50%;
  transform: translate(-50%, -50%) scale(0);
  pointer-events: none;
}

.ripple-effect:active::after {
  animation: ripple 0.6s var(--ease-standard);
}

/* Shimmer loading */
@keyframes shimmer {
  0% {
    background-position: -1000px 0;
  }
  100% {
    background-position: 1000px 0;
  }
}

.skeleton {
  background: linear-gradient(
    90deg,
    #F0F0F0 25%,
    #E0E0E0 50%,
    #F0F0F0 75%
  );
  background-size: 1000px 100%;
  animation: shimmer 2s infinite;
}

```

### 8.3.6. WCAG 2.1 AA Доступність

**Контрастність кольорів:**

| Комбінація | Контраст | WCAG AA | WCAG AAA |
| --- | --- | --- | --- |
| --text-primary на --surface | 16:1 | ✅ Pass | ✅ Pass |
| --text-secondary на --surface | 7:1 | ✅ Pass | ✅ Pass |
| --primary на white | 4.8:1 | ✅ Pass | ❌ Fail |
| --error на white | 4.5:1 | ✅ Pass | ❌ Fail |

**Клавіатурна навігація:**

```css
/* Focus indicators */
:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
  border-radius: 4px;
}

/* Для кнопок */
button:focus-visible {
  outline: 2px solid var(--primary);
  box-shadow: 0 0 0 4px rgba(var(--primary-rgb), 0.2);
}

/* Для інпутів */
input:focus,
select:focus,
textarea:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(var(--primary-rgb), 0.1);
  outline: none;
}

/* Skip link для screen readers */
.skip-link {
  position: absolute;
  top: -40px;
  left: 0;
  background: var(--primary);
  color: white;
  padding: 8px;
  text-decoration: none;
  z-index: 100;
}

.skip-link:focus {
  top: 0;
}

```

**ARIA атрибути:**

```html
<!-- Приклади для accessibility -->

<!-- Notification card -->
<article
  class="notification-card"
  role="article"
  aria-labelledby="notification-title-123"
  aria-describedby="notification-message-123"
>
  <h3 id="notification-title-123">Task assigned</h3>
  <p id="notification-message-123">You have a new task...</p>

  <!-- Кнопки з aria-label -->
  <button
    aria-label="Mark notification as read"
    class="action-btn"
  >
    Mark as Read
  </button>
</article>

<!-- Status indicator -->
<div
  class="status-bar"
  role="status"
  aria-live="polite"
>
  Connected to Creatio
</div>

<!-- Loading state -->
<div
  role="status"
  aria-live="polite"
  aria-busy="true"
>
  <span class="spinner"></span>
  Loading notifications...
</div>

<!-- Select All checkbox -->
<label class="checkbox-label">
  <input
    type="checkbox"
    id="select-all"
    aria-label="Select all notifications"
    aria-controls="notifications-list"
  />
  <span>Select All</span>
</label>

<!-- Visa dropdown -->
<select
  class="visa-decision-select"
  aria-label="Select visa decision"
  aria-required="true"
>
  <option value="">Select decision...</option>
  <option value="canceled">Canceled</option>
  <option value="negative">Negative</option>
  <option value="positive">Positive</option>
</select>

<!-- Notification count badge -->
<div
  class="badge"
  role="status"
  aria-label="15 unread notifications"
>
  15
</div>

```

---

**Screen reader announcements:**

```jsx
// Структура для динамічних оголошень
function announceToScreenReader(message) {
  const announcer = document.getElementById('sr-announcer')
  announcer.textContent = message

  // Очистити після 1 секунди
  setTimeout(() => {
    announcer.textContent = ''
  }, 1000)
}

// Приклади використання:
// announceToScreenReader('5 notifications marked as read')
// announceToScreenReader('Connected to Creatio successfully')
// announceToScreenReader('Syncing notifications...')

```

```html
<!-- Live region для screen readers -->
<div
  id="sr-announcer"
  class="sr-only"
  role="status"
  aria-live="polite"
  aria-atomic="true"
></div>

```

**Reduced motion support:**

```css
/* Respect prefers-reduced-motion */
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }

  .pulse,
  .shimmer,
  .ripple-effect {
    animation: none;
  }
}

```

---

## 9. Інтернаціоналізація (i18n)

### 9.1. Підтримувані мови

**Початкова версія:**

- 🇺🇦 Українська (`uk`)
- 🇬🇧 English (`en`)

**Автоматичне визначення:**

```jsx
// Структура визначення мови
const browserLanguage = navigator.language // Наприклад: "uk-UA"
const defaultLocale = browserLanguage.startsWith('uk') ? 'uk' : 'en'

```

### 9.2. Структура локалізаційних файлів

**Файли:**

```
/assets/locales/
├── uk.json
└── en.json

```

**Формат uk.json:**

```json
{
  "app": {
    "name": "Creatio Сповіщення",
    "title": "Сповіщення"
  },
  "connection": {
    "connected": "Підключено до Creatio",
    "connecting": "Підключення...",
    "disconnected": "Відключено",
    "error": "Помилка підключення",
    "testConnection": "Перевірити з'єднання",
    "testSuccess": "Успішно підключено як {userName}",
    "testError": "Помилка з'єднання: {error}"
  },
  "settings": {
    "title": "Налаштування",
    "save": "Зберегти зміни",
    "cancel": "Скасувати",
    "groups": {
      "connection": "Підключення",
      "notificationTypes": "Типи сповіщень",
      "displaySettings": "Налаштування відображення",
      "dataManagement": "Керування даними",
      "advanced": "Розширені"
    },
    "fields": {
      "creatioUrl": "URL Creatio",
      "creatioUrlPlaceholder": "https://yoursite.creatio.com",
      "creatioUrlHint": "Приклад: https://yoursite.creatio.com",
      "syncInterval": "Інтервал синхронізації (секунди)",
      "syncIntervalHint": "Рекомендовано: 30с для оптимального балансу",
      "enableNotifications": "Увімкнути сповіщення",
      "showPopupNotifications": "Показувати спливаючі сповіщення",
      "autoCloseTimeout": "Автозакриття (секунди)",
      "autoCloseTimeoutHint": "0 = ніколи не закривати",
      "windowFocusInterval": "Інтервал фокусування вікон (секунди)",
      "language": "Мова",
      "daysUntilDeactivation": "Днів до деактивації (макс: 30)",
      "daysUntilDelete": "Днів до видалення (макс: 120)",
      "active": "Активний",
      "debugLogging": "Рівень логування"
    },
    "notificationTypes": {
      "reminder": "Нагадування",
      "visa": "Візування",
      "email": "Email",
      "esn": "Стрічка",
      "system": "Системні",
      "custom": "Інші"
    }
  },
  "notifications": {
    "title": "Сповіщення",
    "empty": "Немає сповіщень",
    "search": "Пошук сповіщень...",
    "filterAll": "Всі типи",
    "sortNewest": "Спочатку нові",
    "sortOldest": "Спочатку старі",
    "sortUnread": "Спочатку непрочитані",
    "selectAll": "Обрати всі",
    "selectedCount": "{count} обрано",
    "markAsRead": "Позначити прочитаним",
    "markAllAsRead": "Позначити всі прочитаними",
    "delete": "Видалити",
    "deleteSelected": "Видалити обрані",
    "loadMore": "Завантажити ще ({count} залишилось)",
    "allLoaded": "Всі сповіщення завантажено",
    "openInCreatio": "Відкрити в Creatio",
    "created": "Створено",
    "visaDecision": {
      "label": "Рішення по візі",
      "select": "Оберіть рішення...",
      "canceled": "Скасовано",
      "negative": "Відхилено",
      "positive": "Погоджено",
      "apply": "Застосувати"
    }
  },
  "errors": {
    "required": "Це поле обов'язкове",
    "invalidUrl": "Будь ласка, введіть коректний HTTPS URL",
    "httpsRequired": "Дозволені тільки HTTPS з'єднання з міркувань безпеки",
    "maxValue": "Максимум {max}",
    "minValue": "Мінімум {min}",
    "connectionFailed": "Не вдалося підключитися до Creatio",
    "syncFailed": "Помилка синхронізації",
    "saveFailed": "Не вдалося зберегти налаштування"
  },
  "success": {
    "settingsSaved": "Налаштування успішно збережено",
    "markedAsRead": "{count} сповіщень позначено прочитаними",
    "deleted": "{count} сповіщень видалено",
    "synced": "Синхронізовано {count} змін",
    "connected": "Успішно підключено"
  },
  "confirmations": {
    "deleteNotification": "Видалити це сповіщення?",
    "deleteMultiple": "Видалити {count} сповіщень?",
    "clearCache": "Це очистить всі кешовані сповіщення. Продовжити?"
  },
  "aria": {
    "loading": "Завантаження...",
    "notification": "Сповіщення",
    "unreadNotification": "Непрочитане сповіщення",
    "readNotification": "Прочитане сповіщення",
    "deletedNotification": "Видалене сповіщення",
    "markAsReadButton": "Позначити сповіщення прочитаним",
    "deleteButton": "Видалити сповіщення",
    "selectAllCheckbox": "Обрати всі сповіщення",
    "notificationCount": "{count} непрочитаних сповіщень"
  }
}

```

**Формат en.json:**

```json
{
  "app": {
    "name": "Creatio Notifications",
    "title": "Notifications"
  },
  "connection": {
    "connected": "Connected to Creatio",
    "connecting": "Connecting...",
    "disconnected": "Disconnected",
    "error": "Connection error",
    "testConnection": "Test Connection",
    "testSuccess": "Connected successfully as {userName}",
    "testError": "Connection failed: {error}"
  },
  "settings": {
    "title": "Settings",
    "save": "Save Changes",
    "cancel": "Cancel",
    "groups": {
      "connection": "Connection",
      "notificationTypes": "Notification Types",
      "displaySettings": "Display Settings",
      "dataManagement": "Data Management",
      "advanced": "Advanced"
    },
    "fields": {
      "creatioUrl": "Creatio URL",
      "creatioUrlPlaceholder": "https://yoursite.creatio.com",
      "creatioUrlHint": "Example: https://yoursite.creatio.com",
      "syncInterval": "Sync Interval (seconds)",
      "syncIntervalHint": "Recommended: 30s for optimal balance",
      "enableNotifications": "Enable Notifications",
      "showPopupNotifications": "Show Popup Notifications",
      "autoCloseTimeout": "Auto-close timeout (seconds)",
      "autoCloseTimeoutHint": "0 = never close",
      "windowFocusInterval": "Window focus interval (seconds)",
      "language": "Language",
      "daysUntilDeactivation": "Days Until Deactivation (max: 30)",
      "daysUntilDelete": "Days Until Delete (max: 120)",
      "active": "Active",
      "debugLogging": "Debug Logging"
    },
    "notificationTypes": {
      "reminder": "Reminder",
      "visa": "Visa",
      "email": "Email",
      "esn": "ESN",
      "system": "System",
      "custom": "Custom"
    }
  },
  "notifications": {
    "title": "Notifications",
    "empty": "No notifications",
    "search": "Search notifications...",
    "filterAll": "All Types",
    "sortNewest": "Newest First",
    "sortOldest": "Oldest First",
    "sortUnread": "Unread First",
    "selectAll": "Select All",
    "selectedCount": "{count} selected",
    "markAsRead": "Mark as Read",
    "markAllAsRead": "Mark All as Read",
    "delete": "Delete",
    "deleteSelected": "Delete Selected",
    "loadMore": "Load More ({count} remaining)",
    "allLoaded": "All notifications loaded",
    "openInCreatio": "Open in Creatio",
    "created": "Created",
    "visaDecision": {
      "label": "Visa Decision",
      "select": "Select decision...",
      "canceled": "Canceled",
      "negative": "Negative",
      "positive": "Positive",
      "apply": "Apply"
    }
  },
  "errors": {
    "required": "This field is required",
    "invalidUrl": "Please enter a valid HTTPS URL",
    "httpsRequired": "Only HTTPS connections are allowed for security",
    "maxValue": "Maximum is {max}",
    "minValue": "Minimum is {min}",
    "connectionFailed": "Failed to connect to Creatio",
    "syncFailed": "Sync failed",
    "saveFailed": "Failed to save settings"
  },
  "success": {
    "settingsSaved": "Settings saved successfully",
    "markedAsRead": "{count} notifications marked as read",
    "deleted": "{count} notifications deleted",
    "synced": "Synced {count} changes",
    "connected": "Connected successfully"
  },
  "confirmations": {
    "deleteNotification": "Delete this notification?",
    "deleteMultiple": "Delete {count} notifications?",
    "clearCache": "This will clear all cached notifications. Continue?"
  },
  "aria": {
    "loading": "Loading...",
    "notification": "Notification",
    "unreadNotification": "Unread notification",
    "readNotification": "Read notification",
    "deletedNotification": "Deleted notification",
    "markAsReadButton": "Mark notification as read",
    "deleteButton": "Delete notification",
    "selectAllCheckbox": "Select all notifications",
    "notificationCount": "{count} unread notifications"
  }
}

```

### 9.3. Використання локалізації

**Функція перекладу з інтерполяцією:**

```jsx
// Структура helper функції
function t(key, params = {}) {
  const keys = key.split('.')
  let value = locale

  for (const k of keys) {
    value = value[k]
    if (!value) return key // Fallback на ключ якщо не знайдено
  }

  // Інтерполяція параметрів
  return value.replace(/\{(\w+)\}/g, (match, param) => {
    return params[param] !== undefined ? params[param] : match
  })
}

// Приклади використання:
// t('app.title') → "Notifications"
// t('success.markedAsRead', { count: 5 }) → "5 notifications marked as read"
// t('errors.maxValue', { max: 30 }) → "Maximum is 30"

```

### 9.4. Форматування дати/часу

**З урахуванням локалі та часового поясу:**

```jsx
// Структура форматування дати
function formatDate(isoDate, locale, timeZone) {
  const date = new Date(isoDate)

  // Повний формат
  const fullFormat = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: timeZone
  }).format(date)

  // Відносний час (для нещодавніх)
  const now = new Date()
  const diffMs = now - date
  const diffMins = Math.floor(diffMs / 60000)

  if (diffMins < 1) return t('timeAgo.justNow') // "Щойно" / "Just now"
  if (diffMins < 60) return t('timeAgo.minutesAgo', { count: diffMins })
  if (diffMins < 1440) {
    const hours = Math.floor(diffMins / 60)
    return t('timeAgo.hoursAgo', { count: hours })
  }

  return fullFormat
}

// Приклади виводу:
// UK: "12.10.2025 14:30" або "5 хвилин тому"
// EN: "10/12/2025 2:30 PM" або "5 minutes ago"

```

**Додати до локалізаційних файлів:**

```json
// uk.json
{
  "timeAgo": {
    "justNow": "Щойно",
    "minutesAgo": "{count} хв тому",
    "hoursAgo": "{count} год тому",
    "daysAgo": "{count} дн тому"
  }
}

// en.json
{
  "timeAgo": {
    "justNow": "Just now",
    "minutesAgo": "{count} min ago",
    "hoursAgo": "{count} hours ago",
    "daysAgo": "{count} days ago"
  }
}

```

---

## 10. Схеми даних (Джерело істини)

### 10.1. Об'єкт DnNotifications

**Призначення:** Зберігання повідомлень для користувачів Creatio

**Поля:**

| Поле | Тип | Nullable | Опис | Приклад значення |
| --- | --- | --- | --- | --- |
| `Id` | Guid | ❌ No | Унікальний ідентифікатор | `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx` |
| `CreatedOn` | DateTime | ❌ No | Дата/час створення (UTC) | `2025-10-12T14:30:00Z` |
| `ModifiedOn` | DateTime | ❌ No | Дата/час останньої зміни (UTC) | `2025-10-12T15:45:00Z` |
| `DnContact` | Lookup → Contact | ❌ No | Власник повідомлення | `{ "Id": "..." }` |
| `DnTitle` | String(250) | ❌ No | Заголовок повідомлення | `"Task assigned"` |
| `DnMessage` | String(500) | ✅ Yes | Текст повідомлення | `"You have a new task: Review Q4 report"` |
| `DnNotificationType` | String(50) | ❌ No | Тип повідомлення | `"Reminder"`, `"Visa"`, `"Email"`, `"ESN"`, `"System"`, `"Custom"` |
| `DnSourceUrl` | String(500) | ✅ Yes | URL джерела в Creatio | `"https://site.creatio.com/0/Nui/ViewModule.aspx#CardModule/ActivityPage/edit/..."` |
| `DnIsRead` | Boolean | ❌ No | Статус прочитано | `false` (default) |
| `DnDataRead` | DateTime | ✅ Yes | Дата/час прочитання | `2025-10-12T15:00:00Z` або `null` |
| `DnVisaCanceled` | Boolean | ❌ No | Віза скасована | `false` (default) |
| `DnVisaNegative` | Boolean | ❌ No | Віза відхилена | `false` (default) |
| `DnVisaPositive` | Boolean | ❌ No | Віза погоджена | `false` (default) |
| `DnDelete` | Boolean | ❌ No | Помічено на видалення | `false` (default) |

**Індекси (рекомендовані):**

- `IX_DnNotifications_DnContact` на `DnContact`
- `IX_DnNotifications_ModifiedOn` на `ModifiedOn` (для інкрементального sync)
- `IX_DnNotifications_DnIsRead` на `DnIsRead` (для фільтрації)

**Правила валідації:**

- `DnNotificationType` має бути одним з: `Reminder|Visa|Email|ESN|System|Custom`
- Тільки один з `DnVisa*` може бути `true` (взаємовиключність)
- Якщо `DnIsRead = true`, то `DnDataRead` має бути заповнено

### 10.2. Об'єкт DnAppUser

**Призначення:** Налаштування користувачів Chrome Extension

**Поля:**

| Поле | Тип | Nullable | Опис | Значення за замовчуванням |
| --- | --- | --- | --- | --- |
| `Id` | Guid | ❌ No | Унікальний ідентифікатор | Auto-generated |
| `CreatedOn` | DateTime | ❌ No | Дата/час створення | Auto |
| `ModifiedOn` | DateTime | ❌ No | Дата/час останньої зміни | Auto |
| `DnContact` | Lookup → Contact | ❌ No | **Ключ користувача (НЕЗМІННИЙ)** | Contact.Id |
| `DnDaysUntilDeactivation` | Integer | ❌ No | Днів до деактивації | `14` |
| `DnDaysUntiDelete` | Integer | ❌ No | Днів до видалення | `30` |
| `DnExternalUserId` | String(100) | ✅ Yes | Зовнішній ID (опційно) | `null` |
| `DnFerstSeenOn` | DateTime | ❌ No | Дата першої реєстрації | Timestamp створення |
| `DnIsActive` | Boolean | ❌ No | Активний статус | `true` |
| `DnLastActivityOn` | DateTime | ❌ No | Остання активність | Оновлюється при кожному підключенні |
| `DnLastIp` | String(45) | ✅ Yes | Остання IP адреса | `null` або `"192.168.1.100"` |
| `DnLastUserAgent` | String(500) | ✅ Yes | User Agent браузера | `"Mozilla/5.0..."` |
| `DnLocale` | String(10) | ✅ Yes | Мова інтерфейсу | `"uk-UA"`, `"en-US"` |
| `DnNotes` | String(1000) | ✅ Yes | Примітки адміністратора | `null` |
| `DnNotificationEnabled` | Boolean | ❌ No | Master toggle сповіщень | `true` |
| `DnReceiveNotifications` | Boolean | ❌ No | Reminder тип | `true` |
| `DnReceiveNotificationsApproval` | Boolean | ❌ No | Visa тип | `true` |
| `DnReceiveNotificationsEmail` | Boolean | ❌ No | Email тип | `true` |
| `DnReceiveNotificationsFeed` | Boolean | ❌ No | ESN тип | `true` |
| `DnReceiveNotificationsProcess` | Boolean | ❌ No | System тип (Process) | `true` |
| `DnReceiveNotificationsTask` | Boolean | ❌ No | System тип (Task) | `true` |
| `DnSessionCount` | Integer | ❌ No | Кількість сесій | `0` (інкремент при кожному підключенні) |
| `DnSysAdminUnit` | Lookup → SysAdminUnit | ✅ Yes | System користувач | `null` (опційно) |
| `DnTimeZone` | String(50) | ✅ Yes | Часовий пояс | `"Europe/Kyiv"` |
| `DnWebPushAllowed` | Boolean | ❌ No | Дозвіл на popup нотифікації | `false` |

**Унікальні обмеження:**

- `UNIQUE (DnContact)` — один запис на користувача

**Індекси:**

- `IX_DnAppUser_DnContact` на `DnContact` (унікальний)
- `IX_DnAppUser_DnIsActive` на `DnIsActive`

**Правила валідації:**

- `DnDaysUntilDeactivation` ≤ 30
- `DnDaysUntiDelete` ≤ 120
- `DnDaysUntiDelete` ≥ `DnDaysUntilDeactivation`

### 10.3. Об'єкт Contact (read-only для extension)

**Використання:** Отримання ідентифікатора авторизованого користувача

**Релевантні поля:**

| Поле | Тип | Опис |
| --- | --- | --- |
| `Id` | Guid | Унікальний ідентифікатор контакту |
| `Name` | String | Повне ім'я |
| `Email` | String | Email адреса |

**Запит для отримання Contact.Id:**

```
GET /rest/CreatioApiService/GetCurrentUserInfo
або
GET /0/odata/SysAdminUnit?$filter=Id eq CurrentUserId&$expand=Contact

```

### 10.4. Локальна схема (IndexedDB)

**Database Name:** `creatioNotificationsDB`

**Version:** 1

**Object Stores:**

### Store: `notifications`

```jsx
// Структура схеми
{
  keyPath: 'Id',
  indexes: [
    { name: 'contactId', keyPath: 'DnContact.Id', unique: false },
    { name: 'modifiedOn', keyPath: 'ModifiedOn', unique: false },
    { name: 'isRead', keyPath: 'DnIsRead', unique: false },
    { name: 'notificationType', keyPath: 'DnNotificationType', unique: false },
    { name: 'composite_contact_modified',
      keyPath: ['DnContact.Id', 'ModifiedOn'],
      unique: false }
  ]
}

```

**Приклад запису:**

```json
{
  "Id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "CreatedOn": "2025-10-12T14:30:00Z",
  "ModifiedOn": "2025-10-12T14:30:00Z",
  "DnContact": { "Id": "yyyyyyyy-yyyy-yyyy-yyyy-yyyyyyyyyyyy" },
  "DnTitle": "Task assigned",
  "DnMessage": "You have a new task...",
  "DnNotificationType": "Reminder",
  "DnSourceUrl": "https://...",
  "DnIsRead": false,
  "DnDataRead": null,
  "DnVisaCanceled": false,
  "DnVisaNegative": false,
  "DnVisaPositive": false,
  "DnDelete": false,
  "_localHash": "md5hash...",
  "_lastSynced": "2025-10-12T14:35:00Z"
}

```

### Store: `syncMetadata`

```jsx
{
  keyPath: 'key',
  // Зберігає metadata синхронізації
}

```

**Записи:**

```json
{
  "key": "lastSyncTimestamp",
  "value": "2025-10-12T14:35:00.000Z"
},
{
  "key": "contactId",
  "value": "yyyyyyyy-yyyy-yyyy-yyyy-yyyyyyyyyyyy"
},
{
  "key": "dnAppUserId",
  "value": "zzzzzzzz-zzzz-zzzz-zzzz-zzzzzzzzzzzz"
}

```

### Store: `offlineQueue`

```jsx
{
  keyPath: 'id',
  autoIncrement: true,
  indexes: [
    { name: 'timestamp', keyPath: 'timestamp', unique: false },
    { name: 'notificationId', keyPath: 'notificationId', unique: false }
  ]
}

```

**Приклад запису:**

```json
{
  "id": 1,
  "notificationId": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "action": "markAsRead",
  "payload": {
    "DnIsRead": true,
    "DnDataRead": "2025-10-12T15:00:00Z"
  },
  "timestamp": "2025-10-12T15:00:00Z",
  "retryCount": 0,
  "lastError": null
}

```

---

## 11. Потоки синхронізації (Flowcharts)

### 11.1. Повний потік авторизації та реєстрації

```
┌─────────────────────────────────────────────────────────┐
│ START: Extension Installed / Browser Restart            │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
         ┌───────────────────────┐
         │ Перевірити Settings:  │
         │ Creatio URL заповнено?│
         └──────────┬────────────┘
                    │
            ┌───────┴───────┐
            │               │
            ▼               ▼
    ┌──────────┐      ┌──────────┐
    │   НІ     │      │   ТАК    │
    └────┬─────┘      └────┬─────┘
         │                 │
         ▼                 ▼
  ┌──────────────┐   ┌───────────────────┐
  │ Показати     │   │ Detect Creatio    │
  │ status:      │   │ session від       │
  │ "URL Required"│   │ активних вкладок │
  │              │   └─────────┬─────────┘
  │ Блокувати    │             │
  │ всі виклики  │     ┌───────┴────────┐
  └──────────────┘     │                │
                       ▼                ▼
                ┌────────────┐   ┌─────────────┐
                │ Сесія є    │   │ Сесії немає │
                └──────┬─────┘   └──────┬──────┘
                       │                │
                       │                ▼
                       │         ┌─────────────────┐
                       │         │ Status: Error   │
                       │         │ "Not logged in  │
                       │         │  to Creatio"    │
                       │         └─────────────────┘
                       │
                       ▼
             ┌─────────────────────┐
             │ GET CurrentUserInfo │
             │ → Отримати          │
             │   Contact.Id        │
             └──────────┬──────────┘
                        │
                 ┌──────┴───────┐
                 │              │
                 ▼              ▼
          ┌──────────┐   ┌─────────┐
          │ Успіх    │   │ Помилка │
          └─────┬────┘   └────┬────┘
                │             │
                │             ▼
                │      ┌──────────────────┐
                │      │ Status: Error    │
                │      │ Retry через 5s   │
                │      │ Icon: червоний   │
                │      └──────────────────┘
                │
                ▼
      ┌──────────────────────┐
      │ Пошук DnAppUser:     │
      │ Filter: DnContact.Id │
      │ = Contact.Id         │
      └──────────┬───────────┘
                 │
         ┌───────┴────────┐
         │                │
         ▼                ▼
   ┌─────────┐      ┌──────────┐
   │ Знайдено│      │НЕ знайдено│
   └────┬────┘      └─────┬────┘
        │                 │
        ▼                 ▼
 ┌──────────────┐   ┌────────────────────┐
 │ Оновити:     │   │ Створити новий:    │
 │ • DnLast     │   │ • Всі поля за      │
 │   ActivityOn │   │   правилами (5.2)  │
 │ • DnSession  │   │ • DnContact =      │
 │   Count += 1 │   │   Contact.Id       │
 │ • DnLastIp   │   │ • DnFerstSeenOn =  │
 │ • Settings   │   │   now              │
 │   sync       │   │ • DnSessionCount=1 │
 └──────┬───────┘   └─────────┬──────────┘
        │                     │
        └──────────┬──────────┘
                   │
                   ▼
         ┌─────────────────────┐
         │ Зберегти локально:  │
         │ • Contact.Id        │
         │ • DnAppUser.Id      │
         │ • lastSyncTimestamp │
         └──────────┬──────────┘
                    │
                    ▼
           ┌────────────────────┐
           │ Status: Connected  │
           │ Icon: зелений      │
           │ Запустити periodic │
           │ sync (Alarms API)  │
           └────────────────────┘
                    │
                    ▼
              ┌──────────┐
              │   END    │
              └──────────┘

```

### 11.2. Періодичний потік синхронізації

```
┌──────────────────────────────────────────────────┐
│ TRIGGER: Alarm fired (кожні N секунд)            │
│          або Manual Sync (кнопка 🔄)             │
└─────────────────────┬────────────────────────────┘
                      │
                      ▼
            ┌──────────────────┐
            │ Перевірити стан: │
            │ • Connected?     │
            │ • Creatio URL?   │
            └────────┬─────────┘
                     │
              ┌──────┴───────┐
              │              │
              ▼              ▼
        ┌─────────┐    ┌──────────┐
        │   НІ    │    │   ТАК    │
        └────┬────┘    └────┬─────┘
             │              │
             ▼              ▼
      ┌──────────┐   ┌──────────────────────┐
      │ Skip sync│   │ PULL: Отримати нові/ │
      │ Exit     │   │ змінені notifications│
      └──────────┘   └──────────┬───────────┘
                                │
                     ┌──────────▼──────────┐
                     │ GET /odata/         │
                     │ DnNotifications     │
                     │ Filter:             │
                     │ • DnContact.Id =    │
                     │   Current           │
                     │ • DnDelete = false  │
                     │ • ModifiedOn >      │
                     │   lastSyncTimestamp │
                     └──────────┬──────────┘
                                │
                        ┌───────┴────────┐
                        │                │
                        ▼                ▼
                  ┌─────────┐      ┌──────────┐
                  │ Успіх   │      │ Помилка  │
                  └────┬────┘      └─────┬────┘
                       │                 │
                       │                 ▼
                       │          ┌──────────────┐
                       │          │ Retry logic: │
                       │          │ exponential  │
                       │          │ backoff      │
                       │          │ Max: 5 спроб │
                       │          └──────────────┘
                       │
                       ▼
            ┌──────────────────────┐
            │ Обробити отримані    │
            │ записи (N штук):     │
            │                      │
            │ Для кожного:         │
            │ • Перевірити в       │
            │   IndexedDB          │
            │ • Новий? → Add       │
            │ • Існуючий? → Порів- │
            │   няти hash, Update  │
            │ • Показати popup     │
            │   notification (якщо │
            │   DnIsRead=false)    │
            └──────────┬───────────┘
                       │
                       ▼
            ┌──────────────────────┐
            │ Оновити UI:          │
            │ • Refresh список     │
            │ • Update badge count │
            │ • Fade-in нові       │
            └──────────┬───────────┘
                       │
                       ▼
            ┌──────────────────────┐
            │ PUSH: Відправити     │
            │ локальні зміни       │
            │                      │
            │ 1. Перевірити        │
            │    offlineQueue      │
            │ 2. Batch PATCH для   │
            │    всіх змін         │
            │ 3. При успіху →      │
            │    очистити queue    │
            └──────────┬───────────┘
                       │
                       ▼
            ┌──────────────────────┐
            │ Оновити metadata:    │
            │ • lastSyncTimestamp  │
            │   = max(ModifiedOn)  │
            │ • lastSyncSuccess =  │
            │   now                │
            └──────────┬───────────┘
                       │
                       ▼
                 ┌──────────┐
                 │   END    │
                 └──────────┘

```

### 11.3. Потік дій користувача (Mark as Read / Delete / Visa)

```
┌──────────────────────────────────────────────┐
│ USER ACTION:                                 │
│ • Click "Mark as Read"                       │
│ • Click "Delete"                             │
│ • Select Visa Decision                       │
└─────────────────────┬────────────────────────┘
                      │
                      ▼
           ┌──────────────────────┐
           │ 1. Optimistic Update │
           │    Негайно оновити UI│
           │    (instant feedback)│
           └──────────┬───────────┘
                      │
                      ▼
           ┌──────────────────────┐
           │ 2. Оновити IndexedDB │
           │    • DnIsRead = true │
           │    • DnDataRead = now│
           │    • або DnDelete    │
           │    • або DnVisa*     │
           └──────────┬───────────┘
                      │
                      ▼
           ┌──────────────────────┐
           │ 3. Перевірити стан:  │
           │    Online?           │
           └──────────┬───────────┘
                      │
              ┌───────┴────────┐
              │                │
              ▼                ▼
       ┌──────────┐      ┌──────────┐
       │ ONLINE   │      │ OFFLINE  │
       └─────┬────┘      └─────┬────┘
             │                 │
             ▼                 ▼
  ┌──────────────────┐  ┌─────────────────┐
  │ Негайний PATCH:  │  │ Додати в        │
  │ POST /odata/     │  │ offlineQueue:   │
  │ DnNotifications  │  │ • action        │
  │ (notification.Id)│  │ • payload       │
  │                  │  │ • timestamp     │
  │ Body:            │  │ • retryCount=0  │
  │ { DnIsRead:true, │  └────────┬────────┘
  │   DnDataRead:... }│           │
  └────────┬─────────┘           │
           │                     │
    ┌──────┴──────┐              │
    │             │              │
    ▼             ▼              │
┌────────┐  ┌──────────┐        │
│ Успіх  │  │ Помилка  │        │
└───┬────┘  └─────┬────┘        │
    │             │              │
    │             ▼              │
    │      ┌──────────────┐     │
    │      │ Rollback UI  │     │
    │      │ Додати в     │     │
    │      │ offlineQueue │     │
    │      └──────────────┘     │
    │                            │
    └────────────┬───────────────┘
                 │
                 ▼
       ┌─────────────────────┐
       │ 4. Оновити UI:      │
       │ • Badge count       │
       │ • Card style        │
       │ • Show toast        │
       │   "Marked as read"  │
       └─────────────────────┘
                 │
                 ▼
            ┌─────────┐
            │   END   │
            └─────────┘

```

### 11.4. Потік офлайн → онлайн відновлення

```
┌──────────────────────────────────────┐
│ EVENT: Network status changed        │
│        navigator.onLine = true       │
└─────────────────┬────────────────────┘
                  │
                  ▼
       ┌──────────────────────┐
       │ 1. Показати banner:  │
       │    "Reconnected,     │
       │     syncing..."      │
       └──────────┬───────────┘
                  │
                  ▼
       ┌──────────────────────┐
       │ 2. Отримати всі      │
       │    записи з          │
       │    offlineQueue      │
       │    ORDER BY timestamp│
       └──────────┬───────────┘
                  │
          ┌───────▼────────┐
          │ Queue порожня? │
          └───────┬────────┘
                  │
          ┌───────┴────────┐
          │                │
          ▼                ▼
    ┌─────────┐      ┌──────────┐
    │   ТАК   │      │   НІ     │
    └────┬────┘      └─────┬────┘
         │                 │
         ▼                 ▼
  ┌──────────────┐  ┌──────────────────┐
  │ Виконати     │  │ 3. Згрупувати за │
  │ звичайний    │  │    типом дії:    │
  │ periodic sync│  │ • markAsRead (M) │
  └──────────────┘  │ • delete (D)     │
                    │ • visa (V)       │
                    └─────────┬────────┘
                              │
                              ▼
                   ┌──────────────────────┐
                   │ 4. Batch обробка:    │
                   │                      │
                   │ Для кожної групи:    │
                   │ • Сформувати batch   │
                   │   PATCH запит        │
                   │ • Відправити         │
                   │ • Обробити результат │
                   └──────────┬───────────┘
                              │
                      ┌───────┴────────┐
                      │                │
                      ▼                ▼
                ┌──────────┐     ┌──────────┐
                │ Всі успішні   │ Є помилки│
                └─────┬────┘     └─────┬────┘
                      │                │
                      │                ▼
                      │         ┌──────────────┐
                      │         │ Залишити    │
                      │         │ failed записи│
                      │         │ в queue      │
                      │         │ retryCount++ │
                      │         │              │
                      │         │ Якщо retry > │
                      │         │ 5 → видалити │
                      │         │ + log error  │
                      │         └──────────────┘
                      │
                      ▼
           ┌───────────────────────┐
           │ 5. Очистити успішні   │
           │    записи з queue     │
           └──────────┬────────────┘
                      │
                      ▼
           ┌───────────────────────┐
           │ 6. Виконати повний    │
           │    sync для перевірки │
           │    консистентності    │
           └──────────┬────────────┘
                      │
                      ▼
           ┌───────────────────────┐
           │ 7. Показати success:  │
           │    "Synced 15 changes"│
           │    (зелений toast)    │
           └───────────────────────┘
                      │
                      ▼
                 ┌─────────┐
                 │   END   │
                 └─────────┘

```

---

## 12. Логування та діагностика

### 12.1. Рівні логування

**Enum для рівнів:**

```jsx
const LogLevel = {
  OFF: 0,     // Логування вимкнено
  ERROR: 1,   // Тільки критичні помилки
  WARN: 2,    // Попередження + помилки
  INFO: 3,    // Інформаційні події + попередження + помилки
  DEBUG: 4    // Всі події включно з debug
}

```

**Контроль рівня:**

- Задається в Settings → Advanced → Debug Logging
- Зберігається в `chrome.storage.local.logLevel`
- Default: `INFO` для production, `DEBUG` для development

### 12.2. Структура лог-запису

**Формат JSON:**

```json
{
  "timestamp": "2025-10-12T14:30:00.123Z",
  "level": "INFO",
  "category": "sync",
  "message": "Sync completed successfully",
  "data": {
    "newNotifications": 5,
    "updatedNotifications": 2,
    "duration": 1234
  },
  "context": {
    "contactId": "xxxxxxxx-xxxx-...",
    "extensionVersion": "1.0.0",
    "browserVersion": "Chrome/120.0.0.0"
  }
}

```

### 12.3. Категорії логів

| Категорія | Опис | Приклади подій |
| --- | --- | --- |
| `auth` | Авторизація | Login, logout, session refresh |
| `sync` | Синхронізація | Pull start, push complete, errors |
| `notification` | Повідомлення | New notification, marked as read, deleted |
| `settings` | Налаштування | Settings saved, validation error |
| `network` | Мережа | Request sent, response received, timeout |
| `storage` | Локальне сховище | IndexedDB write, read, error |
| `ui` | Інтерфейс | Popup opened, settings page loaded |
| `error` | Помилки | Unhandled exceptions, API errors |

### 12.4. Приклади лог-записів

**Успішна авторизація:**

```json
{
  "timestamp": "2025-10-12T14:30:00.123Z",
  "level": "INFO",
  "category": "auth",
  "message": "User authenticated successfully",
  "data": {
    "contactId": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
    "userName": "John Doe",
    "isNewUser": false
  }
}

```

**Помилка синхронізації:**

```json
{
  "timestamp": "2025-10-12T14:35:15.456Z",
  "level": "ERROR",
  "category": "sync",
  "message": "Failed to sync notifications",
  "data": {
    "error": "Network timeout",
    "httpStatus": null,
    "retryCount": 2,
    "nextRetryIn": 10000
  },
  "stack": "Error: Network timeout\n  at syncManager.js:123..."
}

```

**Нове повідомлення:**

```json
{
  "timestamp": "2025-10-12T14:40:00.789Z",
  "level": "INFO",
  "category": "notification",
  "message": "New notification received",
  "data": {
    "notificationId": "yyyyyyyy-yyyy-yyyy-yyyy-yyyyyyyyyyyy",
    "type": "Visa",
    "title": "Approval request",
    "showPopup": true
  }
}

```

### 12.5. Збереження та ротація логів

**Стратегія зберігання:**

```jsx
// Структура storage
chrome.storage.local = {
  logs: [
    { /* log entry 1 */ },
    { /* log entry 2 */ },
    ...
  ],
  logSettings: {
    maxEntries: 1000,      // Максимум записів
    maxAge: 604800000,     // 7 днів в мілісекундах
    currentSize: 245678    // Поточний розмір в байтах
  }
}

```

**Ротація:**

```
При додаванні нового лог-запису:
  1. Перевірити currentSize
  2. ЯКЩО currentSize > 5MB або logs.length > maxEntries:
     ├─ Видалити найстаріші 20% записів
     └─ Оновити currentSize
  3. Додати новий запис
  4. Видалити записи старші за maxAge

```

### 12.6. Експорт логів

**Формат експорту:**

```json
{
  "exportDate": "2025-10-12T15:00:00.000Z",
  "extensionVersion": "1.0.0",
  "browserInfo": {
    "userAgent": "Mozilla/5.0...",
    "platform": "Win32",
    "language": "uk-UA"
  },
  "settings": {
    "creatioUrl": "https://***masked***",
    "syncInterval": 30,
    "logLevel": "INFO"
  },
  "stats": {
    "totalNotifications": 156,
    "unreadNotifications": 12,
    "lastSyncTimestamp": "2025-10-12T14:55:00.000Z",
    "syncErrorCount": 2
  },
  "logs": [
    { /* всі лог-записи */ }
  ]
}

```

**Filename pattern:**

```
creatio-notifications-logs-{timestamp}.json

Приклад:
creatio-notifications-logs-2025-10-12T15-00-00Z.json

```

### 12.7. Privacy та безпека логів

**Правила маскування:**

```jsx
// Структура функції маскування
function maskSensitiveData(logEntry) {
  // Маскувати URL (залишити тільки домен)
  if (logEntry.data.creatioUrl) {
    const url = new URL(logEntry.data.creatioUrl)
    logEntry.data.creatioUrl = `https://${url.hostname}`
  }

  // Маскувати email
  if (logEntry.data.email) {
    logEntry.data.email = logEntry.data.email.replace(
      /(.{2}).*(@.*)/,
      '$1***$2'
    )
  }

  // Маскувати IP
  if (logEntry.data.ip) {
    logEntry.data.ip = logEntry.data.ip.replace(
      /\d+\.\d+\.\d+\.\d+/,
      'xxx.xxx.xxx.xxx'
    )
  }

  // Видалити повні тексти повідомлень (тільки ID)
  if (logEntry.data.message && logEntry.data.message.length > 50) {
    logEntry.data.message = '[content masked]'
  }

  return logEntry
}

```

**Що НЕ логувати:**

- ❌ Cookies, токени, паролі
- ❌ Повні URL з query parameters (можуть містити sensitive data)
- ❌ Повний текст повідомлень користувачів
- ❌ Персональні дані (ПІБ, email в незамаскованому вигляді)

**Що можна логувати:**

- ✅ Timestamps
- ✅ HTTP статус коди
- ✅ Типи повідомлень
- ✅ Кількість записів
- ✅ Тривалість операцій
- ✅ Помилки (без sensitive stack traces)

---

## 13. Критерії якості, тестування та приймання

### 13.1. Мінімальні тест-кейси

### 13.1.1. Авторизація

| ID | Сценарій | Очікуваний результат |
| --- | --- | --- |
| AUTH-001 | Користувач відкриває extension з активною сесією Creatio | ✅ Автоматична авторизація, статус "Connected", зелена іконка |
| AUTH-002 | Creatio URL не заповнено | ✅ Статус "URL Required", блокування викликів, prompt для введення |
| AUTH-003 | Creatio URL некоректний формат | ❌ Показати validation error, червона обводка поля |
| AUTH-004 | Сесія Creatio втрачена (logout в іншій вкладці) | ✅ Статус "Disconnected", червона іконка, prompt для re-login |
| AUTH-005 | Відновлення після втрати мережі | ✅ Auto-reconnect через 5s, статус "Connecting" → "Connected" |
| AUTH-006 | Перше підключення нового користувача | ✅ Створено запис DnAppUser з усіма дефолтними значеннями |
| AUTH-007 | Повторне підключення існуючого користувача | ✅ Оновлено DnLastActivityOn, DnSessionCount += 1, DnContact НЕ змінено |

### 13.1.2. Синхронізація DnNotifications

| ID | Сценарій | Очікуваний результат |
| --- | --- | --- |
| SYNC-001 | Інкрементальний pull (є нові повідомлення) | ✅ Отримано тільки записи з ModifiedOn > lastSyncTimestamp |
| SYNC-002 | Інкрементальний pull (немає змін) | ✅ Порожня відповідь, UI не оновлюється, lastSyncTimestamp не змінюється |
| SYNC-003 | Повідомлення створено в Creatio | ✅ З'явилось в списку, показано popup notification, badge +1 |
| SYNC-004 | Повідомлення оновлено в Creatio | ✅ Локальний запис оновлено, UI refresh, без дублікатів |
| SYNC-005 | Повідомлення видалено в Creatio (DnDelete=true) | ✅ Видалено з локального кешу та UI |
| SYNC-006 | Офлайн: користувач позначив 5 повідомлень прочитаними | ✅ UI оновлено, додано 5 записів у offlineQueue |
| SYNC-007 | Онлайн після офлайну: відправка queue | ✅ Batch PATCH виконано, queue очищено, toast "Synced 5 changes" |
| SYNC-008 | Sync interval = 30s | ✅ Periodic sync виконується кожні 30 секунд ±1s |
| SYNC-009 | Помилка API (500 Server Error) | ✅ Retry через 5s → 10s → 20s (exponential), max 5 спроб |
| SYNC-010 | Таймаут запиту (> 10s) | ✅ Запит скасовано, retry, показано warning toast |

### 13.1.3. Дії користувача

| ID | Сценарій | Очікуваний результат |
| --- | --- | --- |
| ACT-001 | Mark as Read (одне повідомлення) | ✅ DnIsRead=true, DnDataRead=now, PATCH до Creatio, UI оновлено |
| ACT-002 | Mark All as Read (15 повідомлень) | ✅ Batch PATCH, всі 15 оновлено, toast "15 notifications marked as read" |
| ACT-003 | Delete (одне повідомлення) | ✅ DnDelete=true, PATCH, повідомлення зникло після sync |
| ACT-004 | Delete Selected (10 повідомлень) | ✅ Confirmation dialog, batch PATCH, всі 10 видалено |
| ACT-005 | Visa: Select "Positive" | ✅ DnVisaPositive=true, інші Visa* = false, PATCH негайно |
| ACT-006 | Visa: Змінити "Positive" на "Negative" | ✅ Конфлікт вирішено (last-write-wins), оновлено в Creatio |
| ACT-007 | Select All (50 повідомлень) | ✅ Всі 50 обрано, selected-count = "50 selected", bulk buttons enabled |
| ACT-008 | Unselect All | ✅ Всі знято виділення, count = "0 selected", bulk buttons disabled |

### 13.1.4. Settings та валідації

| ID | Сценарій | Очікуваний результат |
| --- | --- | --- |
| SET-001 | Days Until Deactivation = 35 (> max 30) | ❌ Validation error, червона обводка, tooltip "Maximum is 30 days" |
| SET-002 | Days Until Delete = 15 (< Days Until Deactivation 14) | ⚠️ Warning, tooltip "Should be ≥ Days Until Deactivation" |
| SET-003 | Sync Interval = 5s (< min 10) | ❌ Validation error "Minimum is 10 seconds" |
| SET-004 | Зміна Reminder checkbox OFF → ON | ✅ Debounce 2s, PATCH DnAppUser.DnReceiveNotifications, success toast |
| SET-005 | Зміна кольору Visa на #FF0000 | ✅ Збережено в chrome.storage.sync, усі Visa notification cards мають нову смугу |
| SET-006 | Зміна мови uk → en | ✅ Всі тексти UI перекладено, reload не потрібен |
| SET-007 | Clear Cache | ✅ Confirmation, IndexedDB очищено, toast, наступний sync завантажить всі дані |
| SET-008 | Export Logs | ✅ JSON файл скачано з маскованими sensitive даними |

### 13.1.5. UI/UX та доступність

| ID | Сценарій | Очікуваний результат |
| --- | --- | --- |
| UI-001 | Іконка extension при Connected | ✅ Зелена іконка, badge з кількістю непрочитаних |
| UI-002 | Іконка extension при Error | ✅ Червона іконка, badge "!", tooltip з описом помилки |
| UI-003 | Клік на Chrome popup notification | ✅ Відкрито extension popup, scroll до notification, highlight animation |
| UI-004 | Popup notification auto-close (timeout = 5s) | ✅ Закрито через 5 секунд |
| UI-005 | Popup notification auto-close (timeout = 0) | ✅ НЕ закривається автоматично, requireInteraction=true |
| UI-006 | Keyboard navigation (Tab через кнопки) | ✅ Focus indicators видимі, можна активувати Enter/Space |
| UI-007 | Screen reader (NVDA/JAWS) | ✅ Всі елементи анонсовано правильно, aria-labels працюють |
| UI-008 | prefers-reduced-motion = reduce | ✅ Всі анімації disabled або дуже швидкі (<50ms) |
| UI-009 | Color contrast (WCAG AA) | ✅ Всі комбінації тексту/фону мають контраст ≥4.5:1 |
|  |  |  |
|  |  |  |

Продовжую документ з місця зупинки (таблиця UI/UX тест-кейсів):

---

| UI-010 | Lazy loading (scroll до кінця списку, є ще 25) | ✅ Показано "Loading...", завантажено наступні 20, fade-in animation |
| UI-011 | Empty state (немає повідомлень) | ✅ Показано placeholder "No notifications" з іконкою |
| UI-012 | Пошук "invoice" (є 3 результати) | ✅ Показано тільки 3 повідомлення, інші приховані |
| UI-013 | Фільтр "Visa only" (є 8 віз) | ✅ Показано тільки 8 Visa notifications |
| UI-014 | Сортування "Oldest First" | ✅ Список пересортовано, найстаріші зверху |

### 13.1.6. Офлайн режим та надійність

| ID | Сценарій | Очікуваний результат |
| --- | --- | --- |
| OFF-001 | Втрата інтернету під час синху | ✅ Sync зупинено, статус "Offline", жовтий banner, queue накопичується |
| OFF-002 | Офлайн → 5 дій → онлайн | ✅ Auto-sync queue, всі 5 дій відправлено batch, toast "Synced 5 changes" |
| OFF-003 | Офлайн queue > 1000 записів | ⚠️ Warning "Queue limit reached", найстаріші 200 видалено |
| OFF-004 | Retry після 5 невдалих спроб | ❌ Запис видалено з queue, помилка залогована |
| OFF-005 | Browser crash під час синху | ✅ Після перезапуску queue відновлено з chrome.storage.local |
| OFF-006 | Extension update під час роботи | ✅ Service Worker restart, reconnect, збереження стану |

### 13.1.7. i18n та локалізація

| ID | Сценарій | Очікуваний результат |
| --- | --- | --- |
| I18N-001 | Браузер українською (uk-UA) | ✅ Extension автоматично українською |
| I18N-002 | Браузер англійською (en-US) | ✅ Extension автоматично англійською |
| I18N-003 | Зміна мови uk → en в Settings | ✅ Всі рядки перекладено без reload |
| I18N-004 | Дата/час для uk-UA, timezone Europe/Kyiv | ✅ Формат "12.10.2025 14:30" |
| I18N-005 | Дата/час для en-US, timezone America/New_York | ✅ Формат "10/12/2025 2:30 PM" |
| I18N-006 | Відносний час "5 хвилин тому" (uk) | ✅ "5 хв тому" |
| I18N-007 | Відносний час "5 minutes ago" (en) | ✅ "5 min ago" |

### 13.2. Definition of Done (DoD)

**Функціональні критерії:**

- ✅ Всі тест-кейси з розділу 13.1 пройдені успішно
- ✅ 0 критичних помилок (severity: critical)
- ✅ 0 блокуючих помилок (severity: blocker)
- ✅ < 5 major помилок (можуть бути виправлені в наступній версії)
- ✅ Повна відповідність схемам даних (розділ 10)
- ✅ Повна відповідність мапінгам полів (розділ 7.4)
- ✅ Всі правила конфліктів реалізовано (розділ 6.2.3)

**Технічні критерії:**

- ✅ Інтервали та debounce працюють згідно специфікації
- ✅ Batch updates реалізовано для масових операцій
- ✅ Офлайн queue працює коректно
- ✅ Експоненційний backoff для retry
- ✅ Таймаути запитів налаштовано (10 секунд)
- ✅ IndexedDB схема та індекси створено
- ✅ Chrome Storage Sync не перевищує ліміти (100KB)

**Безпека:**

- ✅ Всі запити тільки через HTTPS
- ✅ CSP (Content Security Policy) налаштовано в manifest
- ✅ Sensitive дані маскуються в логах
- ✅ Cookies/токени не зберігаються в storage
- ✅ Sanitization всіх даних від Creatio перед відображенням
- ✅ Whitelist дозволених доменів Creatio

**UI/UX:**

- ✅ WCAG 2.1 AA compliance (контрастність, клавіатурна навігація)
- ✅ Screen reader підтримка (ARIA атрибути)
- ✅ Prefers-reduced-motion підтримка
- ✅ Responsive layout (мінімум 320px ширина)
- ✅ Всі анімації плавні (CSS transitions)
- ✅ Focus indicators чітко видимі

**Документація:**

- ✅ README.md з інструкціями встановлення
- ✅ CHANGELOG.md з версіями та змінами
- ✅ Inline коментарі для складної логіки
- ✅ JSDoc для всіх публічних функцій (якщо використовується)
- ✅ Архітектурна діаграма актуальна

**Логування та діагностика:**

- ✅ Всі критичні події логуються
- ✅ Експорт логів працює
- ✅ Ротація логів запобігає overflow
- ✅ Debug режим доступний для troubleshooting
- ✅ Немає витоку персональних даних у логах

**i18n:**

- ✅ Всі рядки UI в локалізаційних файлах (uk.json, en.json)
- ✅ Жодного hardcoded тексту в коді
- ✅ Дата/час форматується за локаллю користувача
- ✅ Перемикання мови працює без reload

**Продуктивність:**

- ✅ Popup відкривається < 500ms
- ✅ Sync завершується < 3 секунди (для 100 повідомлень)
- ✅ UI не лагає при скролі (60 FPS)
- ✅ Memory leaks відсутні (перевірено profiler)
- ✅ IndexedDB queries оптимізовано (використання індексів)

### 13.3. Acceptance Criteria (Критерії приймання)

**Smoke Test (швидка перевірка перед release):**

1. ✅ Extension встановлюється без помилок
2. ✅ Авторізація працює з валідним Creatio URL
3. ✅ Sync отримує нові повідомлення
4. ✅ Mark as Read працює
5. ✅ Delete працює
6. ✅ Visa workflow працює
7. ✅ Settings зберігаються
8. ✅ i18n перемикається

**Regression Test (перед major updates):**

- Запустити всі тест-кейси з розділу 13.1
- Перевірити backward compatibility з попередньою версією storage schema
- Перевірити migration існуючих даних

**Performance Benchmarks:**

| Метрика | Мета | Макс допустимо |
| --- | --- | --- |
| Popup open time | < 300ms | 500ms |
| Sync 100 notifications | < 2s | 3s |
| Mark 50 as read (batch) | < 1s | 2s |
| IndexedDB write (1 record) | < 10ms | 50ms |
| IndexedDB read (all records) | < 50ms | 200ms |
| Memory usage (idle) | < 50MB | 100MB |
| Memory usage (active) | < 100MB | 200MB |

**Browser Compatibility:**

- ✅ Chrome 120+ (основна платформа)
- ✅ Edge 120+ (Chromium-based)
- ⚠️ Brave (можливі обмеження з приватністю)
- ❌ Firefox (не підтримується Manifest V3 в повному обсязі)

---

## 14. Продукційні обмеження та ризики

### 14.1. Технічні обмеження

**Chrome Extension ліміти:**

| Обмеження | Ліміт | Наш підхід |
| --- | --- | --- |
| chrome.storage.sync | 100KB загалом | ✅ Зберігати тільки Settings (< 10KB) |
| chrome.storage.local | Unlimited (але не більше disk space) | ✅ Використовувати для cache |
| IndexedDB | ~50MB per origin (залежить від disk space) | ✅ Достатньо для 10,000+ повідомлень |
| Service Worker lifetime | ~30 секунд idle → terminate | ✅ Використовувати Alarms API для periodic tasks |
| Concurrent connections | ~6 per domain | ✅ Batch запити, connection pooling |
| Badge text length | ~4 символи | ✅ Форматувати "99+" для великих чисел |

**Creatio API обмеження:**

| Обмеження | Вплив | Mitigation |
| --- | --- | --- |
| OData $select ліміт полів | Можливі помилки при запиті багатьох полів | ✅ Запитувати тільки необхідні поля |
| Rate limiting | 429 Too Many Requests | ✅ Exponential backoff, мінімум 10s interval |
| CORS політика | Можливі блокування запитів | ⚠️ Потребує налаштування Creatio адміністратором |
| Сесія timeout | 401 Unauthorized | ✅ Auto re-auth, показати prompt користувачу |
| Max response size | ~10MB (залежить від Creatio налаштувань) | ✅ Pagination, max 100 records per request |

### 14.2. Бізнес-ризики

**HIGH Priority:**

| Ризик | Ймовірність | Вплив | Mitigation |
| --- | --- | --- | --- |
| Зміна Creatio API | Середня | Високий | Версіонування API, backward compatibility |
| Зміна політики автентифікації Creatio | Низька | Критичний | Моніторинг змін, швидкий hotfix process |
| Chrome Manifest V3 deprecations | Середня | Високий | Підписка на Chrome Dev updates, швидка адаптація |

**MEDIUM Priority:**

| Ризик | Ймовірність | Вплив | Mitigation |
| --- | --- | --- | --- |
| Надмірне навантаження на Creatio (при великій кількості користувачів) | Середня | Середній | Рекомендувати адмінам встановити sync interval ≥30s |
| Конфлікти версій при одночасній роботі з Web UI | Висока | Низький | Last-write-wins strategy, показувати попередження |
| Неповна доступність IP/UserAgent | Висока | Низький | Поля опційні, не блокувати функціонал |

**LOW Priority:**

| Ризик | Ймовірність | Вплив | Mitigation |
| --- | --- | --- | --- |
| Корупція IndexedDB | Дуже низька | Середній | Backup в chrome.storage.local, rebuild from Creatio |
| Extension update під час активного використання | Середня | Низький | Graceful Service Worker restart |

### 14.3. Залежності від зовнішніх факторів

**Creatio Infrastructure:**

- ⚠️ **CORS налаштування:** Адміністратор Creatio має дозволити requests з `chrome-extension://[extension-id]`
- ⚠️ **Firewall rules:** Корпоративні firewall можуть блокувати WebSocket/long-polling (поки не використовується)
- ⚠️ **SSL certificates:** Тільки валідні HTTPS з trusted CA

**User Environment:**

- ⚠️ **Corporate proxies:** Можуть блокувати або модифікувати requests
- ⚠️ **Antivirus/Security software:** Може блокувати extension functionality
- ⚠️ **Browser extensions conflicts:** Інші extensions можуть конфліктувати (рідко)

### 14.4. Масштабованість

**Сценарії навантаження:**

| Сценарій | Кількість користувачів | Notifications per user | Req/sec до Creatio | Проблеми |
| --- | --- | --- | --- | --- |
| Малий офіс | 10-50 | 50-200 | ~1-2 | ✅ Немає проблем |
| Середня компанія | 100-500 | 100-500 | ~5-20 | ⚠️ Рекомендувати sync interval 30-60s |
| Велике підприємство | 1000+ | 200-1000 | ~50-100 | ⚠️ Sync interval ≥60s, можливо serverless backend |

**Рекомендації для великих deployments:**

1. **Централізований sync server** (поза MVP):
    - WebSocket server для real-time updates
    - Зменшення навантаження на Creatio
    - Batch aggregation
2. **Staggered sync intervals:**
    - Не синхронізувати всіх користувачів одночасно
    - Random jitter ±5 секунд
3. **Caching strategy:**
    - CDN для статичних ресурсів
    - Shared cache для read-only Creatio metadata

### 14.5. Compliance та Privacy

**GDPR (Європейський регламент):**

- ✅ Мінімізація даних: збираємо тільки необхідне
- ✅ Право на видалення: користувач може Clear Cache
- ✅ Право на експорт: Export Logs функція
- ✅ Прозорість: Privacy Policy в manifest description
- ⚠️ Потребує: юридичний review перед public release

**Персональні дані що обробляються:**

| Дані | Де зберігаються | Retention |
| --- | --- | --- |
| Contact.Id | IndexedDB, Creatio | До Clear Cache |
| IP адреса | Creatio (DnAppUser) | Indefinite (контролюється Creatio) |
| User Agent | Creatio (DnAppUser) | Indefinite |
| Тексти повідомлень | IndexedDB | До видалення в Creatio |
| Email (якщо в повідомленні) | IndexedDB | До видалення |

**Рекомендації:**

- Додати Privacy Policy URL в manifest
- Інформувати користувачів про збір даних при першому запуску
- Можливість opt-out для DnLastIp, DnLastUserAgent

---

## 15. План впровадження (Фази)

### 15.1. Фаза 1: Авторизація та базова синхронізація (2-3 тижні)

**Deliverables:**

- ✅ Manifest V3 setup
- ✅ Service Worker з Alarms API
- ✅ Авторізація через Creatio session
- ✅ Отримання Contact.Id
- ✅ Створення/оновлення DnAppUser
- ✅ Базовий OData pull DnNotifications (без інкрементального sync)
- ✅ IndexedDB schema
- ✅ Іконка зі станами (disconnected/connecting/connected/error)
- ✅ Простий popup з списком повідомлень (read-only)

**Критерії завершення:**

- Користувач бачить свої повідомлення з Creatio
- DnAppUser створюється при першому підключенні
- Periodic sync працює кожні 30 секунд

---

### 15.2. Фаза 2: Settings UI та повна синхронізація DnAppUser (2 тижні)

**Deliverables:**

- ✅ Options page з усіма групами Settings
- ✅ Валідації всіх полів
- ✅ Debounce 2 секунди для auto-save
- ✅ Синхронізація Settings → DnAppUser (повний мапінг з розділу 7.4)
- ✅ Color pickers для типів повідомлень
- ✅ i18n базова реалізація (uk, en)
- ✅ Test Connection button
- ✅ Export Logs, Clear Cache

**Критерії завершення:**

- Всі Settings зберігаються локально та синхронізуються з Creatio
- Валідації працюють (Days Until Deactivation ≤30, тощо)
- i18n перемикається без reload

---

### 15.3. Фаза 3: CRUD операції та Visa workflow (2-3 тижні)

**Deliverables:**

- ✅ Mark as Read (одиничний та масовий)
- ✅ Delete (одиничний та масовий)
- ✅ Visa dropdown з 3 варіантами
- ✅ Optimistic UI updates
- ✅ Push змін до Creatio (PATCH requests)
- ✅ Batch updates для масових дій
- ✅ Інкрементальний sync (ModifiedOn > lastSyncTimestamp)
- ✅ Conflict resolution (last-write-wins)
- ✅ Toolbar: Search, Filter, Sort
- ✅ Select All, Bulk actions

**Критерії завершення:**

- Всі CRUD операції працюють
- Visa workflow з взаємовиключністю
- Batch updates для 50+ повідомлень < 2 секунди
- Конфлікти вирішуються коректно

---

### 15.4. Фаза 4: Popup notifications та offline режим (1-2 тижні)

**Deliverables:**

- ✅ Chrome Notifications API інтеграція
- ✅ Auto-close timeout
- ✅ Priority для Visa (high)
- ✅ Click handlers (Mark as Read, Open in Creatio)
- ✅ Offline queue (offlineQueue IndexedDB store)
- ✅ Auto-sync після відновлення мережі
- ✅ Retry mechanism з exponential backoff
- ✅ Offline banner в UI

**Критерії завершення:**

- Popup notifications показуються для нових повідомлень
- Офлайн режим працює (5 дій → онлайн → auto-sync)
- Ретраї після помилок (max 5 спроб)

---

### 15.5. Фаза 5: Polish, доступність, тестування (2 тижні)

**Deliverables:**

- ✅ WCAG 2.1 AA compliance
- ✅ Screen reader підтримка (ARIA)
- ✅ Prefers-reduced-motion
- ✅ Keyboard navigation
- ✅ Всі анімації плавні
- ✅ Lazy loading для списку
- ✅ Empty states, Loading states
- ✅ Error messages локалізовано
- ✅ Повний набір тест-кейсів (розділ 13.1)
- ✅ Performance optimization
- ✅ Memory leak testing
- ✅ README.md, CHANGELOG.md

**Критерії завершення:**

- Всі тест-кейси пройдено
- DoD виконано (розділ 13.2)
- Performance benchmarks досягнуто
- Документація готова

---

### 15.6. Фаза 6: Pilot та Production Release (1 тиждень)

**Deliverables:**

- ✅ Internal pilot з 10-20 користувачами
- ✅ Bug fixing за результатами pilot
- ✅ Privacy Policy та Terms of Service
- ✅ Chrome Web Store listing (description, screenshots, icons)
- ✅ Support documentation
- ✅ Production release

**Критерії завершення:**

- 0 критичних/блокуючих помилок від pilot користувачів
- Extension опубліковано в Chrome Web Store
- Support канал налаштовано

---

### 15.7. Орієнтовний Timeline

```
┌─────────────────────────────────────────────────────────┐
│ Тиждень │ Фаза                                          │
├─────────┼───────────────────────────────────────────────┤
│ 1-3     │ Фаза 1: Авторизація + базова синхронізація   │
│ 4-5     │ Фаза 2: Settings UI + DnAppUser sync         │
│ 6-8     │ Фаза 3: CRUD + Visa workflow                 │
│ 9-10    │ Фаза 4: Popup notifications + offline        │
│ 11-12   │ Фаза 5: Polish + тестування                  │
│ 13      │ Фаза 6: Pilot + Release                      │
└─────────┴───────────────────────────────────────────────┘

Загалом: ~13 тижнів (3 місяці)

```

**Команда (рекомендована):**

- 1 Full-stack розробник (Chrome Extension + Creatio integration)
- 1 UI/UX дизайнер (part-time, фази 1-2)
- 1 QA engineer (part-time, фази 3-5)
- 1 Tech Lead / Architect (code review, architecture decisions)

---

## 16. Додаткові рекомендації

### 16.1. Моніторинг після релізу

**Metrics для відстеження:**

| Метрика | Інструмент | Частота |
| --- | --- | --- |
| Active users (DAU/MAU) | Chrome Web Store Analytics | Щоденно |
| Crash rate | Chrome Extension Error Console | Щогодини |
| Avg sync duration | Custom logging → Analytics | Щоденно |
| API error rate | Creatio logs | Щоденно |
| User retention (7/30 day) | Analytics | Щотижня |

**Alerts:**

- 🚨 Crash rate > 1% → Негайне розслідування
- ⚠️ Sync duration > 5s (p95) → Performance review
- ⚠️ API error rate > 5% → Перевірити Creatio availability

### 16.2. Майбутні покращення (поза MVP)

**V2.0 features:**

- 🔮 Real-time sync через WebSocket (замість polling)
- 🔮 Rich notifications з inline actions
- 🔮 Notification grouping (згрупувати схожі)
- 🔮 Snooze функція (відкласти нагадування)
- 🔮 Custom notification sounds
- 🔮 Desktop notifications (Windows/Mac native)
- 🔮 Mobile app (React Native)

**V3.0 features:**

- 🔮 AI-powered notification prioritization
- 🔮 Analytics dashboard (статистика по типах, часу відповіді)
- 🔮 Team collaboration (shared notifications)
- 🔮 Integration з Slack/Teams

### 16.3. Підтримка користувачів

**Канали:**

- 📧 Email support: support@company.com
- 💬 Community forum (якщо великий userbase)
- 📖 FAQ/Knowledge base
- 🐛 Bug reporting через Chrome Web Store або GitHub Issues

**SLA (рекомендовані):**

- Critical bugs: response < 4 години, fix < 24 години
- Major bugs: response < 1 день, fix < 3 дні
- Minor bugs: response < 3 дні, fix < 1 тиждень
- Feature requests: розглядаються щоквартально

---

## 17. Висновок

Цей документ є **вичерпною технічною специфікацією** для розробки Chrome Extension "Creatio Notifications". Він об'єднує найкращі елементи обох попередніх варіантів:

✅ **Від вашого варіанту:**

- Системна структура з нумерацією 0-15
- Scope та терміни на початку
- Інкрементальна синхронізація з timestamp
- Конфлікти (last-write-wins)
- Офлайн-режим з чергою
- Definition of Done
- Ризики та обмеження
- Детальний план впровадження

✅ **Від мого варіанту:**

- Візуальні діаграми та flowcharts
- Детальні UI mockups (ASCII)
- Конкретні кольори, розміри, CSS приклади
- Повна дизайн-система (typography, spacing, elevation)
- WCAG доступність з прикладами
- i18n з повними JSON файлами
- Animations та transitions

✅ **Додано:**

- Повні локалізаційні файли (uk.json, en.json)
- Детальні тест-кейси (65+ scenarios)
- Performance benchmarks
- Compliance (GDPR)
- Post-release моніторинг

**Документ готовий для:**

- ✅ Передачі команді розробників
- ✅ QA тестування
- ✅ Технічного аудиту
- ✅ Stakeholder review
- ✅ Production deployment

---

**Версія документу:** 1.0 Final

**Дата останнього оновлення:** 12.10.2025

**Автори:** Combined Specification (Ultimate Edition)

**Статус:** ✅ Ready for Development

---

**Наступні кроки:**

1. Review цього документу з командою
2. Створити project board (Jira/Linear/Asana) з task breakdown
3. Setup development environment
4. Створити Git repository з структурою файлів (розділ 3.2)
5. Початок Фази 1 розробки

[+ interface design](https://www.notion.so/interface-design-28cc6f628f0180ddb56ae91030b6209d?pvs=21)




**DnAppUser**
Повний опис обекта DnAppUser в Creatio

<EntityType Name="DnAppUser">
<Key>
<PropertyRef Name="Id"/>
</Key>
<Property Name="Id" Type="Edm.Guid"/>
<Property Name="CreatedOn" Type="Edm.DateTimeOffset"/>
<Property Name="CreatedById" Type="Edm.Guid"/>
<Property Name="ModifiedOn" Type="Edm.DateTimeOffset"/>
<Property Name="ModifiedById" Type="Edm.Guid"/>
<Property Name="ProcessListeners" Type="Edm.Int32"/>
<Property Name="DnSysAdminUnitId" Type="Edm.Guid"/>
<Property Name="DnContactId" Type="Edm.Guid"/>
<Property Name="DnNotes" Type="Edm.String" Nullable="false"/>
<Property Name="DnSessionCount" Type="Edm.Int32"/>
<Property Name="DnLastIp" Type="Edm.String" Nullable="false"/>
<Property Name="DnLastUserAgent" Type="Edm.String" Nullable="false"/>
<Property Name="DnWebPushAllowed" Type="Edm.Boolean"/>
<Property Name="DnNotificationsEnabled" Type="Edm.Boolean"/>
<Property Name="DnTimeZone" Type="Edm.String" Nullable="false"/>
<Property Name="DnLocale" Type="Edm.String" Nullable="false"/>
<Property Name="DnFirstSeenOn" Type="Edm.DateTimeOffset"/>
<Property Name="DnLastActivityOn" Type="Edm.DateTimeOffset"/>
<Property Name="DnIsActive" Type="Edm.Boolean"/>
<Property Name="DnWebPushEndpoint" Type="Edm.String" Nullable="false"/>
<Property Name="DnBrowserFingerprint" Type="Edm.String" Nullable="false"/>
<Property Name="DnExternalUserId" Type="Edm.String" Nullable="false"/>
<Property Name="DnReceiveNotificationsTask" Type="Edm.Boolean"/>
<Property Name="DnReceiveNotificationsProcess" Type="Edm.Boolean"/>
<Property Name="DnReceiveNotifications" Type="Edm.Boolean"/>
<Property Name="DnReceiveNotificationsEmail" Type="Edm.Boolean"/>
<Property Name="DnReceiveNotificationsFeed" Type="Edm.Boolean"/>
<Property Name="DnReceiveNotificationsApproval" Type="Edm.Boolean"/>
<Property Name="DnDaysUntilDelete" Type="Edm.Int32"/>
<Property Name="DnDaysUntilDeactivation" Type="Edm.Int32"/>
<NavigationProperty Name="CreatedBy" Type="Terrasoft.Configuration.OData.Contact"/>
<NavigationProperty Name="ModifiedBy" Type="Terrasoft.Configuration.OData.Contact"/>
<NavigationProperty Name="DnSysAdminUnit" Type="Terrasoft.Configuration.OData.SysAdminUnit" Partner="DnAppUserCollectionByDnSysAdminUnit"/>
<NavigationProperty Name="DnContact" Type="Terrasoft.Configuration.OData.Contact" Partner="DnAppUserCollectionByDnContact"/>
</EntityType>
