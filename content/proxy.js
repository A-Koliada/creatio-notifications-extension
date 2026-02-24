(() => {
  const CHANNEL = 'CREATIO_PROXY';
  const BRIDGE_ATTR = 'data-creatio-proxy-bridge';
  const MAX_TIMEOUT = 60000;
  const DEFAULT_TIMEOUT = 45000;
  const INIT_TIMEOUT = 5000;

  const pendingResponses = new Map();
  const readyWaiters = [];
  let bridgeReady = false;

  let bridgeInjectionPromise = null;

  function injectPageBridge() {
    if (bridgeInjectionPromise) {
      return bridgeInjectionPromise;
    }

    bridgeInjectionPromise = new Promise((resolve) => {
      chrome.runtime.sendMessage({ action: 'injectProxyBridge' }, (response) => {
        bridgeInjectionPromise = null;
        if (response?.ok) {
          resolve();
        } else {
          console.error('[Creatio Proxy] Failed to request page bridge injection', response?.error);
        }
      });
    });

    return bridgeInjectionPromise;
  }

  function waitForBridgeReady() {
    if (bridgeReady) {
      return Promise.resolve();
    }
    injectPageBridge().catch(() => {});

    return new Promise((resolve, reject) => {
      const waiter = {
        resolve,
        reject,
        timeout: setTimeout(() => {
          const index = readyWaiters.indexOf(waiter);
          if (index >= 0) {
            readyWaiters.splice(index, 1);
          }
          bridgeReady = false;
          const doc = document.documentElement;
          if (doc && doc.getAttribute(BRIDGE_ATTR) !== 'ready') {
            doc.removeAttribute(BRIDGE_ATTR);
          }
          reject(new Error('Bridge initialization timeout'));
        }, INIT_TIMEOUT)
      };
      readyWaiters.push(waiter);
    });
  }

  function markBridgeReady() {
    bridgeReady = true;
    const doc = document.documentElement;
    if (doc) {
      doc.setAttribute(BRIDGE_ATTR, 'ready');
    }
    while (readyWaiters.length) {
      const waiter = readyWaiters.shift();
      clearTimeout(waiter.timeout);
      waiter.resolve();
    }
  }

  function dispatchProxyRequest(payload, timeoutMs) {
    return waitForBridgeReady().then(
      () =>
        new Promise((resolve, reject) => {
          const requestId = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
          const timeout = setTimeout(() => {
            pendingResponses.delete(requestId);
            reject(new Error('Proxy request timeout'));
          }, timeoutMs);

          pendingResponses.set(requestId, { resolve, reject, timeout });
          window.postMessage(
            {
              channel: CHANNEL,
              type: 'PROXY_REQUEST',
              requestId,
              payload
            },
            '*'
          );
        })
    );
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) {
      return;
    }
    const message = event.data;
    if (!message || message.channel !== CHANNEL) {
      return;
    }

    if (message.type === 'PROXY_READY') {
      markBridgeReady();
      return;
    }

    if (message.type === 'PROXY_RESPONSE') {
      const { requestId, payload } = message;
      const pending = pendingResponses.get(requestId);
      if (!pending) {
        return;
      }
      pendingResponses.delete(requestId);
      clearTimeout(pending.timeout);
      pending.resolve(payload);
    }
  });

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || message.action !== 'proxyFetch') {
      return undefined;
    }

    const timeout =
      Math.max(1000, Math.min(MAX_TIMEOUT, Number(message.options?.timeout) || DEFAULT_TIMEOUT));

    dispatchProxyRequest(
      {
        endpoint: message.endpoint,
        options: message.options || {}
      },
      timeout
    )
      .then(sendResponse)
      .catch((error) => {
        sendResponse({ ok: false, status: 0, error: error?.message || 'proxy error' });
      });

    return true;
  });
})();
