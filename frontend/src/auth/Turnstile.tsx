import { useEffect, useRef, useState } from 'react';

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      theme: string;
      language: string;
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
      'timeout-callback': () => void;
    }
  ) => string;
  remove: (id: string) => void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const scriptUrl = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** Load the shared script once; each mounted component owns and removes its widget. */
export function Turnstile({
  siteKey,
  onToken,
  resetKey,
}: {
  siteKey: string;
  onToken: (token: string) => void;
  resetKey: number;
}) {
  const container = useRef<HTMLDivElement>(null);
  const callback = useRef(onToken);
  callback.current = onToken;
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    let widget: string | undefined;
    setFailed(false);
    callback.current('');
    const fail = () => {
      if (active) {
        callback.current('');
        setFailed(true);
      }
    };
    const render = () => {
      if (!active) return;
      if (!window.turnstile) {
        script?.remove();
        fail();
        return;
      }
      try {
        widget = window.turnstile.render(container.current!, {
          sitekey: siteKey,
          action: 'register',
          theme: 'dark',
          language: 'es',
          callback: (token) => {
            if (active) {
              setFailed(false);
              callback.current(token);
            }
          },
          'expired-callback': () => {
            if (active) callback.current('');
          },
          'error-callback': fail,
          'timeout-callback': fail,
        });
      } catch {
        fail();
      }
    };
    let script = document.querySelector<HTMLScriptElement>(`script[src="${scriptUrl}"]`);
    const scriptFailed = () => {
      script?.remove();
      fail();
    };
    if (window.turnstile) render();
    else {
      if (!script) {
        script = document.createElement('script');
        script.src = scriptUrl;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener('load', render);
      script.addEventListener('error', scriptFailed);
    }
    return () => {
      active = false;
      script?.removeEventListener('load', render);
      script?.removeEventListener('error', scriptFailed);
      if (widget !== undefined) window.turnstile?.remove(widget);
    };
  }, [siteKey, resetKey, retry]);

  return (
    <div className="captcha-block">
      <div ref={container} aria-label="Comprobación de seguridad Turnstile" />
      {failed && (
        <p className="field-error" role="alert">
          No se pudo completar la comprobación. Reinténtalo.
        </p>
      )}
      <button type="button" className="text-button" onClick={() => setRetry((value) => value + 1)}>
        Reintentar comprobación
      </button>
    </div>
  );
}
