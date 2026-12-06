// The page's first step: the quality is settled (asked for on a first visit: settings.ts) before any of the island
// is loaded, since the island's parts read the settings as they are made.
import { begin, failed } from './loading';
import { choose, quality } from './settings';

choose().then(() => { begin(quality()); return import('./main'); }).catch((err) => { failed(String(err?.message ?? err), err); console.error(err); });
