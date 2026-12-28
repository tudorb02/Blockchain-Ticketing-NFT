import { useEffect, useEffectEvent, useState } from 'react';
import { subscribe } from '../chain/events';

/**
 * Citește date din contract și le recitește când apare un eveniment relevant.
 *
 *  - load(previous, logs): citirea; la prima citire și după o întrerupere, ambele sunt null
 *  - key: când se schimbă, datele vechi dispar și citirea o ia de la capăt
 *  - isRelevant(log): ce evenimente ale contractului schimbă aceste date
 *
 * Întoarce { data, error }. Cât timp ambele lipsesc, datele se încarcă.
 */
export function useChainData(load, key, isRelevant) {
  const [state, setState] = useState({});
  const loadData = useEffectEvent(load);
  const relevant = useEffectEvent(isRelevant);

  useEffect(() => {
    let active = true;
    let running = false;
    let current = null;
    let queue = null; // evenimentele care așteaptă; null = nimic de făcut
    let reloadAll = true;

    async function refresh() {
      if (running) return; // citirea în curs preia și ce s-a adăugat între timp
      running = true;
      while (active && (reloadAll || queue)) {
        const logs = queue;
        const full = reloadAll;
        queue = null;
        reloadAll = false;
        try {
          current = full ? await loadData(null, null) : await loadData(current, logs);
          if (active) setState({ key, data: current });
        } catch (error) {
          reloadAll = true; // reîncercăm la următorul bloc sau când nodul răspunde din nou
          if (current === null && active) setState({ key, error });
          break;
        }
      }
      running = false;
    }

    refresh();
    const unsubscribe = subscribe(({ logs, missed }) => {
      const changes = logs.filter(relevant);
      if (missed) reloadAll = true;
      else if (changes.length > 0) queue = [...(queue ?? []), ...changes];
      refresh();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [key]);

  return state.key === key ? state : {};
}
