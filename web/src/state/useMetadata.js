import { useEffect, useState } from 'react';
import { loadMetadata } from '../chain/ipfs';

/** Metadatele IPFS ale unui eveniment. null cât timp se încarcă sau dacă lipsesc. */
export function useMetadata(uri) {
  const [loaded, setLoaded] = useState({});
  useEffect(() => {
    let active = true;
    loadMetadata(uri).then((metadata) => active && setLoaded({ uri, metadata }));
    return () => {
      active = false;
    };
  }, [uri]);
  return loaded.uri === uri ? loaded.metadata : null;
}
