import { SERVER_URL } from './socket';

/** Les médias servis par notre serveur (/media/…) sont à préfixer par son adresse. */
export const mediaUrl = (path: string) => (path.startsWith('/') ? `${SERVER_URL}${path}` : path);
