import { logger } from '../utils/logger.js';
import { sleep } from '../utils/helpers.js';

const LOGIN_ERROR = new Error('AUTH_REQUIRED');
LOGIN_ERROR.code = 'AUTH_REQUIRED';

const tenantState = {
  baseUrl: '',
  baseOrigin: '',
  knownTabId: null,
  injectedTabs: new Set(),
  lastContactId: null
};

chrome.tabs.onRemoved.addListener((tabId) => {
  tenantState.injectedTabs.delete(tabId);
  if (tenantState.knownTabId === tabId) {
    tenantState.knownTabId = null;
  }
});

export function setBaseUrl(url) {
  if (!url) {
    tenantState.baseUrl = '';
    tenantState.baseOrigin = '';
    tenantState.knownTabId = null;
    return;
  }
  const normalized = normalizeBase(url);
  tenantState.baseUrl = normalized;
  tenantState.baseOrigin = safeOrigin(normalized);
}

export function getBaseUrl() {
  return tenantState.baseUrl;
}

export function getBaseOrigin() {
  return tenantState.baseOrigin;
}

export function getKnownContactId() {
  return tenantState.lastContactId;
}

export function isAuthRequiredError(error) {
  if (!error) return false;
  if (error === LOGIN_ERROR) return true;
  const message = error.message || error.toString();
  return error.code === 'AUTH_REQUIRED' || message === 'AUTH_REQUIRED';
}

export async function ensureTenantTabOpenAndReady(options = {}) {
  if (!tenantState.baseOrigin) {
    throw new Error('Creatio URL not configured');
  }

  const {
    requireTerrasoft = false,
    createIfMissing = true,
    focus = false
  } = options;

  let tab = await findTenantTab();
  if (!tab && createIfMissing) {
    tab = await chrome.tabs.create({
      url: tenantState.baseUrl,
      active: Boolean(focus)
    });
    await waitForTabComplete(tab.id);
  }

  if (!tab) {
    throw new Error('Creatio tab not found');
  }

  tenantState.knownTabId = tab.id;

  let context = await inspectTab(tab.id);
  const maxTries = requireTerrasoft ? 5 : 2;
  let attempt = 0;

  while (attempt < maxTries && requireTerrasoft && context && !context.terrasoftReady) {
    await sleep(500);
    context = await inspectTab(tab.id);
    attempt += 1;
  }

  if (!context || context.ok === false) {
    throw new Error(context?.error || 'Failed to inspect Creatio tab');
  }

  if (context.isLogin) {
    throw LOGIN_ERROR;
  }

  if (context.origin !== tenantState.baseOrigin) {
    throw new Error('WRONG_TENANT');
  }

  if (requireTerrasoft && !context.terrasoftReady) {
    throw new Error('TERRASOFT_NOT_READY');
  }

  if (context.contactId) {
    tenantState.lastContactId = normalizeGuid(context.contactId);
  }

  return { tabId: tab.id, context };
}

export async function resolveContactId() {
  const { context } = await ensureTenantTabOpenAndReady({ requireTerrasoft: false });
  if (context.contactId) {
    tenantState.lastContactId = normalizeGuid(context.contactId);
    return tenantState.lastContactId;
  }

  const cascades = [
    async () => fetchCurrentUserContactOData(),
    async () => sessionServiceContact(),
    async () => configurationServiceContact()
  ];

  for (const task of cascades) {
    try {
      const result = await task();
      if (result) {
        tenantState.lastContactId = normalizeGuid(result);
        return tenantState.lastContactId;
      }
    } catch (error) {
      logger.warn('ContactId fallback failed:', error);
    }
  }

  throw LOGIN_ERROR;
}

export async function contentFetch(endpoint, options = {}) {
  const attempts = options.retries ?? 2;
  let lastError;

  for (let attempt = 0; attempt <= attempts; attempt++) {
    try {
      const { tabId } = await ensureTenantTabOpenAndReady({ requireTerrasoft: false });
      await ensureContentScript(tabId);
      const target = appendQuery(endpoint, options.params);
      const proxyOptions = { ...options };
      delete proxyOptions.params;
      const response = await sendProxyFetch(tabId, target, proxyOptions);
      if (!response) {
        throw new Error('Empty response from proxy');
      }
      if (response.isLoginPage) {
        throw LOGIN_ERROR;
      }
      if (response.error && !response.status) {
        throw new Error(response.error);
      }
      return normalizeProxyResponse(response);
    } catch (error) {
      if (isBridgeError(error) && tenantState.knownTabId) {
        tenantState.injectedTabs.delete(tenantState.knownTabId);
      }
      lastError = error;
      if (attempt === attempts) {
        throw error;
      }
      await sleep(400 * (attempt + 1));
    }
  }

  throw lastError || new Error('Unknown proxy error');
}

async function fetchCurrentUserContactOData() {
  const response = await contentFetch('/0/odata/Contact', {
    method: 'GET',
    params: {
      $select: 'Id',
      $top: '1',
      $filter: 'Id eq CurrentUserContactId()'
    }
  });

  if (!response.ok) {
    return null;
  }

  const value = response.data?.value;
  if (Array.isArray(value) && value.length > 0) {
    return value[0].Id;
  }
  return null;
}

async function sessionServiceContact() {
  const response = await contentFetch('/0/ServiceModel/SessionService.svc/GetCurrentUserInfo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: {}
  });

  if (!response.ok) {
    return null;
  }

  const data = response.data;
  return (
    data?.contactId ||
    data?.ContactId ||
    data?.GetCurrentUserInfoResult?.contactId ||
    data?.GetCurrentUserInfoResult?.ContactId ||
    null
  );
}

async function configurationServiceContact() {
  const response = await contentFetch('/0/ServiceModel/ConfigurationService.svc/GetCurrentUserInfo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: {}
  });

  if (!response.ok) {
    return null;
  }

  const data = response.data;
  return data?.contactId || data?.ContactId || null;
}

async function findTenantTab() {
  if (!tenantState.baseOrigin) {
    return null;
  }

  const candidates = await chrome.tabs.query({
    url: `${tenantState.baseOrigin}/*`
  });

  if (candidates && candidates.length > 0) {
    return candidates.find((tab) => !tab.url?.includes('NuiLogin')) || candidates[0];
  }
  return null;
}

async function waitForTabComplete(tabId) {
  const maxWait = 45000;
  const interval = 500;
  let waited = 0;

  while (waited < maxWait) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab.status === 'complete') {
        return;
      }
      await sleep(interval);
      waited += interval;
    } catch (error) {
      throw new Error('Creatio tab closed before initialization');
    }
  }
}

async function inspectTab(tabId) {
  try {
    const [result] = await runScriptingExecuteScript({
      target: { tabId },
      world: 'MAIN',
      func: () => {
        try {
          const origin = location.origin;
          const href = location.href;
          const path = location.pathname || '';
          const loginRegex = /(\/|^)(Nui)?Login/i;
          const isLogin = loginRegex.test(path) || loginRegex.test(href);
          const terrasoftReady = Boolean(globalThis.Terrasoft && globalThis.Terrasoft.SysValue);
          const contactId = terrasoftReady
            ? (globalThis.Terrasoft.SysValue.CURRENT_USER_CONTACT?.value || null)
            : null;
          return {
            ok: true,
            origin,
            href,
            isLogin,
            terrasoftReady,
            contactId
          };
        } catch (error) {
          return { ok: false, error: error?.message || 'inspect_failed' };
        }
      }
    });

    return result?.result || { ok: false, error: 'no_result' };
  } catch (error) {
    logger.error('inspectTab failed:', error);
    return { ok: false, error: error?.message || 'inspect_exception' };
  }
}

async function ensureContentScript(tabId) {
  if (tenantState.injectedTabs.has(tabId)) {
    return;
  }

  try {
    await runScriptingExecuteScript({
      target: { tabId },
      files: ['content/proxy.js']
    });

    await runScriptingExecuteScript({
      target: { tabId },
      files: ['content/proxy-page.js'],
      world: 'MAIN'
    });
  } catch (error) {
    logger.error('Failed to inject proxy scripts:', error);
    tenantState.injectedTabs.delete(tabId);
    throw error;
  }

  tenantState.injectedTabs.add(tabId);
}

async function sendProxyFetch(tabId, endpoint, options) {
  try {
    return await new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(
        tabId,
        {
          action: 'proxyFetch',
          endpoint,
          options
        },
        (response) => {
          const error = chrome.runtime.lastError;
          if (error) {
            return reject(new Error(error.message));
          }
          resolve(response);
        }
      );
    });
  } catch (error) {
    if (String(error.message || '').includes('Receiving end does not exist')) {
      tenantState.injectedTabs.delete(tabId);
    }
    throw error;
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.action !== 'injectProxyBridge') {
    return undefined;
  }

  if (!sender?.tab?.id) {
    sendResponse({ ok: false, error: 'No sender tab' });
    return;
  }

  runScriptingExecuteScript({
    target: { tabId: sender.tab.id },
    files: ['content/proxy-page.js'],
    world: 'MAIN'
  })
    .then(() => sendResponse({ ok: true }))
    .catch((error) => {
      logger.error('Failed to inject proxy bridge via runtime message:', error);
      sendResponse({ ok: false, error: error?.message || 'inject_failed' });
    });

  return true;
});

function normalizeProxyResponse(response) {
  const normalized = {
    ok: Boolean(response.ok),
    status: response.status || 0,
    statusText: response.statusText || '',
    isLoginPage: Boolean(response.isLoginPage),
    url: response.url,
    redirected: Boolean(response.redirected),
    contentType: response.contentType || '',
    raw: response
  };

  if (response.data !== undefined) {
    normalized.data = response.data;
  } else if (response.bodyText) {
    normalized.data = response.bodyText;
  } else {
    normalized.data = null;
  }

  return normalized;
}

function isBridgeError(error) {
  if (!error) {
    return false;
  }
  const message = String(error.message || error);
  return (
    message.includes('Bridge initialization timeout') ||
    message.includes('proxyFetch is not a function') ||
    message.includes('Receiving end does not exist') ||
    message.includes('No matching bridge ready')
  );
}

async function runScriptingExecuteScript(params) {
  if (chrome.scripting && typeof chrome.scripting.executeScript === 'function') {
    return chrome.scripting.executeScript(params);
  }
  throw new Error('Scripting API unavailable in this browser. Please update Chrome.');
}

function appendQuery(endpoint, params = null) {
  if (!params || typeof params !== 'object' || Object.keys(params).length === 0) {
    return endpoint;
  }

  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.append(key, value);
    }
  }

  const queryString = searchParams.toString();
  if (!queryString) {
    return endpoint;
  }

  return endpoint.includes('?') ? `${endpoint}&${queryString}` : `${endpoint}?${queryString}`;
}

function normalizeBase(url) {
  return url.replace(/\/$/, '');
}

function safeOrigin(url) {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
}

function normalizeGuid(id) {
  if (!id) return null;
  const lower = id.toLowerCase();
  if (lower.includes('-')) return lower;
  return `${lower.substring(0, 8)}-${lower.substring(8, 12)}-${lower.substring(12, 16)}-${lower.substring(
    16,
    20
  )}-${lower.substring(20)}`;
}
