(() => {
  if (window.__creatioProxyPageReady) {
    window.postMessage({ channel: 'CREATIO_PROXY', type: 'PROXY_READY' }, '*');
    return;
  }

  window.__creatioProxyPageReady = true;

  const CHANNEL = 'CREATIO_PROXY';
  const LOGIN_REGEX = /(\/|^)(Nui)?Login/i;

  function isLoginPage() {
    try {
      const path = window.location.pathname || '';
      if (LOGIN_REGEX.test(path)) {
        return true;
      }
      const href = window.location.href || '';
      return LOGIN_REGEX.test(href);
    } catch {
      return false;
    }
  }

  function needsCsrf(method = 'GET') {
    const upper = method.toUpperCase();
    return !['GET', 'HEAD', 'OPTIONS'].includes(upper);
  }

  function readCookie(name) {
    try {
      const match = document.cookie.match(new RegExp('(^|; )' + name + '=([^;]*)'));
      return match ? decodeURIComponent(match[2]) : '';
    } catch {
      return '';
    }
  }

  function buildAbsoluteUrl(endpoint) {
    if (!endpoint) {
      return window.location.origin;
    }
    if (/^https?:\/\//i.test(endpoint)) {
      return endpoint;
    }
    if (endpoint.startsWith('/')) {
      return `${window.location.origin}${endpoint}`;
    }
    return `${window.location.origin}/${endpoint}`;
  }

  function xhr(url, { method, headers, body, timeout }) {
    return new Promise((resolve) => {
      const request = new XMLHttpRequest();
      request.open(method, url, true);
      request.withCredentials = true;
      request.timeout = typeof timeout === 'number' ? timeout : 45000;

      Object.entries(headers || {}).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          request.setRequestHeader(key, value);
        }
      });

      request.onload = () => {
        const contentType = request.getResponseHeader('Content-Type') || '';
        const isJson = contentType.includes('application/json');
        let payload = request.responseText;
        if (isJson && payload) {
          try {
            payload = JSON.parse(payload);
          } catch {
            // fall through
          }
        }

        const responseUrl = request.responseURL || url;
        const loginDetected = LOGIN_REGEX.test(responseUrl);

        resolve({
          ok: request.status >= 200 && request.status < 300,
          status: request.status,
          statusText: request.statusText,
          url: responseUrl,
          redirected: responseUrl !== url,
          isLoginPage: loginDetected,
          contentType,
          data: payload,
          bodyText: request.responseText
        });
      };

      request.onerror = (event) => {
        console.error('[Creatio Proxy] XHR network error', {
          url,
          method,
          status: request.status,
          readyState: request.readyState,
          responseUrl: request.responseURL,
          event
        });
        resolve({ ok: false, status: 0, statusText: 'Network error', error: 'Network error' });
      };
      request.ontimeout = () => {
        console.error('[Creatio Proxy] XHR timeout', {
          url,
          method,
          timeout: request.timeout,
          readyState: request.readyState
        });
        resolve({ ok: false, status: 0, statusText: 'Timeout', error: 'Timeout' });
      };

      try {
        request.send(body ?? null);
      } catch (error) {
        console.error('[Creatio Proxy] XHR send failed', { url, method, error });
        resolve({
          ok: false,
          status: 0,
          statusText: 'Request failed',
          error: error?.message || 'Request failed'
        });
      }
    });
  }

  async function handleProxyFetch(message = {}) {
    if (isLoginPage()) {
      return { ok: false, status: 401, isLoginPage: true };
    }

    const endpoint = message.endpoint || '';
    const options = message.options || {};
    const method = (options.method || 'GET').toUpperCase();
    const headers = Object.assign({}, options.headers || {});

    if (!headers['Accept']) {
      headers['Accept'] = 'application/json';
    }

    if (options.body && typeof options.body !== 'string' && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    headers['X-Requested-With'] = headers['X-Requested-With'] || 'XMLHttpRequest';

    if (needsCsrf(method) && !headers['BPMCSRF']) {
      const csrf = readCookie('BPMCSRF');
      if (csrf) {
        headers['BPMCSRF'] = csrf;
      }
    }

    const body =
      options.body && typeof options.body !== 'string'
        ? JSON.stringify(options.body)
        : options.body ?? null;

    const url = buildAbsoluteUrl(endpoint);
    return xhr(url, { method, headers, body, timeout: options.timeout });
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) {
      return;
    }
    const message = event.data;
    if (!message || message.channel !== CHANNEL || message.type !== 'PROXY_REQUEST') {
      return;
    }

    const { requestId, payload } = message;
    handleProxyFetch(payload)
      .then((response) => {
        window.postMessage(
          { channel: CHANNEL, type: 'PROXY_RESPONSE', requestId, payload: response },
          '*'
        );
      })
      .catch((error) => {
        window.postMessage(
          {
            channel: CHANNEL,
            type: 'PROXY_RESPONSE',
            requestId,
            payload: { ok: false, status: 0, error: error?.message || 'proxy error' }
          },
          '*'
        );
      });
  });

  try {
    document.documentElement.setAttribute('data-creatio-proxy-bridge', 'ready');
  } catch {
    // ignore DOM access issues
  }

  window.postMessage({ channel: CHANNEL, type: 'PROXY_READY' }, '*');
})();
