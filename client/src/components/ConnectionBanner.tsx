import { useEffect, useState } from 'react';
import { useConnected } from '../hooks/useConnected';
import { SERVER_URL } from '../lib/socket';

/** Bandeau affiché si le serveur ne répond pas (ex. serveur Render gratuit en train de se réveiller). */
export function ConnectionBanner() {
  const connected = useConnected();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (connected) return setShow(false);
    const t = setTimeout(() => setShow(true), 1500);
    return () => clearTimeout(t);
  }, [connected]);

  if (!show) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-50 bg-amber-500/90 px-4 py-2 text-center text-sm font-medium text-slate-950">
      Connexion au serveur… (au premier lancement, le serveur peut mettre jusqu’à une minute à se réveiller)
      <span className="block text-xs opacity-75">Serveur : {SERVER_URL}</span>
    </div>
  );
}
