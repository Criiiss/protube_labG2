import { useEffect, useState } from 'react';
import './analytics.css';
import { CONSENT_EVENT, getConsent, setConsent } from './track';

// cookies banner, nothing is tracked until the user clicks Aceptar (can be changed in /terms)
export function CookieConsent() {
  const [consent, setState] = useState(getConsent);

  useEffect(() => {
    const update = () => setState(getConsent());
    window.addEventListener(CONSENT_EVENT, update);
    return () => window.removeEventListener(CONSENT_EVENT, update);
  }, []);

  if (consent) return null;
  return (
    <div className="cookie-banner" role="region" aria-label="Consentimiento de analíticas">
      <p>
        ¿Nos dejas recoger estadísticas anónimas de uso (qué vídeos se ven y desde dónde)? No guardamos tu IP; solo un
        identificador aleatorio en este navegador. Ayuda a los creadores a ver cómo funcionan sus vídeos.{' '}
        <a href="#/terms">Más información</a>
      </p>
      <button type="button" className="text-button" onClick={() => setConsent('denied')}>
        Rechazar
      </button>
      <button type="button" className="analytics-button" onClick={() => setConsent('granted')}>
        Aceptar
      </button>
    </div>
  );
}
