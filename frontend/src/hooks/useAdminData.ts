import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api, tokenStore } from '../api';
import type { AdminData, Alert, Cluster, Complaint, MapData, Stats } from '../types';

export type AdminStatus = 'loading' | 'ready' | 'unauthorized' | 'error';

/**
 * Загружает всё для панели администрации и держит данные свежими:
 * раз в минуту опрашивает API, а новые обращения приходят сразу через SSE (/api/stream).
 */
export function useAdminData(hours: number, token: string) {
  const [data, setData] = useState<AdminData | null>(null);
  const [status, setStatus] = useState<AdminStatus>('loading');
  const [error, setError] = useState('');
  const [live, setLive] = useState(false);
  const lastRequest = useRef(0);

  const load = useCallback(async () => {
    const id = ++lastRequest.current;
    try {
      const q = `hours=${hours}`;
      const [stats, alerts, clusters, map, feed] = await Promise.all([
        api<Stats>(`/api/stats?${q}`),
        api<Alert[]>('/api/alerts'),
        api<Cluster[]>(`/api/clusters?${q}&limit=60`),
        api<MapData>(`/api/map?${q}`),
        api<Complaint[]>('/api/complaints?limit=40'),
      ]);
      if (id !== lastRequest.current) return; // пришёл более новый запрос
      setData({ stats, alerts, clusters, map, feed });
      setStatus('ready');
      setError('');
    } catch (err) {
      if (id !== lastRequest.current) return;
      if (err instanceof ApiError && err.status === 401) {
        setData(null);
        setStatus('unauthorized');
      } else {
        setError(err instanceof Error ? err.message : 'Не удалось загрузить данные');
        setStatus((s) => (s === 'ready' ? 'ready' : 'error'));
      }
    }
    // token нужен, чтобы перезагрузить данные после ввода пароля
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hours, token]);

  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    void load();
    const timer = setInterval(() => void loadRef.current(), 60_000);
    return () => clearInterval(timer);
  }, [load]);

  const ready = status === 'ready';
  useEffect(() => {
    if (!ready) return;
    const t = tokenStore.get();
    const es = new EventSource('/api/stream' + (t ? `?token=${encodeURIComponent(t)}` : ''));
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Несколько событий подряд превращаем в один запрос.
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void loadRef.current(), 350);
    };
    es.onopen = () => setLive(true);
    es.onerror = () => setLive(false);
    es.addEventListener('complaint', refresh);
    es.addEventListener('cluster', refresh);
    return () => {
      clearTimeout(timer);
      es.close();
      setLive(false);
    };
  }, [ready, token]);

  return { data, status, error, live, reload: load };
}
