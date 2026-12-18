/**
 * Utility for performing fetch requests with automatic Exponential Backoff retries on 429 (Too Many Requests)
 * or transient network errors, bypassing browser extension fetch hooks (like frame_ant.js) for same-origin /api/ routes.
 */

export interface FetchWithRetryOptions extends RequestInit {
  maxRetries?: number;
  initialDelayMs?: number;
  backoffFactor?: number;
  retryOnStatusCodes?: number[];
  onRetry?: (attempt: number, delayMs: number, status: number) => void;
}

function createOfflineFallbackResponse(status = 503, statusText = 'Service Unavailable'): Response {
  return new Response(
    JSON.stringify({
      success: false,
      offline: true,
      error: 'Network unavailable',
      message: 'Сервер временно недоступен'
    }),
    {
      status,
      statusText,
      headers: { 'Content-Type': 'application/json' }
    }
  );
}

export function xhrFetch(url: string, options: RequestInit = {}): Promise<Response> {
  if (typeof window !== 'undefined' && typeof (window as any).__xhrFetchSameOrigin === 'function') {
    return (window as any).__xhrFetchSameOrigin(url, options);
  }

  return new Promise<Response>((resolve) => {
    try {
      const xhr = new XMLHttpRequest();
      const method = (options.method || 'GET').toUpperCase();
      xhr.open(method, url, true);
      xhr.responseType = 'arraybuffer';

      if (options.headers) {
        if (typeof Headers !== 'undefined' && options.headers instanceof Headers) {
          options.headers.forEach((v, k) => xhr.setRequestHeader(k, v));
        } else if (Array.isArray(options.headers)) {
          options.headers.forEach(([k, v]) => {
            if (k && v !== undefined) xhr.setRequestHeader(k, String(v));
          });
        } else if (typeof options.headers === 'object') {
          Object.entries(options.headers).forEach(([k, v]) => {
            if (v !== undefined) xhr.setRequestHeader(k, String(v));
          });
        }
      }

      if (options.signal) {
        if (options.signal.aborted) {
          resolve(createOfflineFallbackResponse(499, 'Client Closed Request'));
          return;
        }
        options.signal.addEventListener(
          'abort',
          () => {
            try {
              xhr.abort();
            } catch {}
          },
          { once: true }
        );
      }

      xhr.onload = () => {
        try {
          const rawHeaders = xhr.getAllResponseHeaders() || '';
          const headers = new Headers();
          rawHeaders
            .trim()
            .split(/[\r\n]+/)
            .forEach((line) => {
              const idx = line.indexOf(': ');
              if (idx > 0) {
                const hName = line.substring(0, idx).trim();
                const hVal = line.substring(idx + 2).trim();
                if (hName) {
                  try {
                    headers.append(hName, hVal);
                  } catch {}
                }
              }
            });
          const status = xhr.status || 200;
          const isNullBody = status === 204 || status === 205 || status === 304;
          resolve(
            new Response(isNullBody ? null : xhr.response, {
              status,
              statusText: xhr.statusText || 'OK',
              headers
            })
          );
        } catch {
          resolve(createOfflineFallbackResponse(503, 'Service Unavailable'));
        }
      };

      xhr.onerror = () => resolve(createOfflineFallbackResponse(503, 'Service Unavailable'));
      xhr.ontimeout = () => resolve(createOfflineFallbackResponse(504, 'Gateway Timeout'));
      xhr.onabort = () => resolve(createOfflineFallbackResponse(499, 'Client Closed Request'));

      xhr.send((options.body as any) !== undefined ? (options.body as any) : null);
    } catch {
      resolve(createOfflineFallbackResponse(503, 'Service Unavailable'));
    }
  });
}

export async function fetchWithRetry(
  url: string,
  options: FetchWithRetryOptions = {}
): Promise<Response> {
  const {
    maxRetries = 2,
    initialDelayMs = 800,
    backoffFactor = 2,
    retryOnStatusCodes = [429, 502, 503, 504],
    onRetry,
    ...fetchOptions
  } = options;

  const isSameOriginApi =
    typeof url === 'string' &&
    (url.startsWith('/api/') ||
      url.startsWith('/.well-known/') ||
      (typeof window !== 'undefined' &&
        window.location &&
        url.startsWith(`${window.location.origin}/api/`)));

  let attempt = 0;

  while (true) {
    try {
      const response = isSameOriginApi
        ? await xhrFetch(url, fetchOptions)
        : await fetch(url, fetchOptions);

      if (retryOnStatusCodes.includes(response.status) && attempt < maxRetries) {
        attempt++;
        const delay = initialDelayMs * Math.pow(backoffFactor, attempt - 1) + Math.random() * 200;

        if (onRetry) {
          onRetry(attempt, delay, response.status);
        }

        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }

      return response;
    } catch {
      if (attempt < maxRetries) {
        attempt++;
        const delay = initialDelayMs * Math.pow(backoffFactor, attempt - 1) + Math.random() * 200;

        if (onRetry) {
          onRetry(attempt, delay, 0);
        }

        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      return createOfflineFallbackResponse(503, 'Service Unavailable');
    }
  }
}
