'use client';

import {useEffect, useRef, useState} from 'react';
import {Alert, dueReminders, WorkState} from './workroom';
import type {useWorkroomStore} from './use-workroom-store';

export function useWorkroomClock(
  data: WorkState | null,
  setData: ReturnType<typeof useWorkroomStore>['setData'],
  setToast: (message: string) => void,
  setSelected: (id: string | null) => void,
) {
  const dataRef = useRef(data);
  dataRef.current = data;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (data?.timer?.endsAt) setNow(Date.now());
  }, [data?.timer?.endsAt]);
  const [permission, setPermission] = useState<string>('default');
  useEffect(() => {
    setPermission('Notification' in window ? Notification.permission : 'unsupported');
  }, []);
  useEffect(() => {
    const timer = setInterval(() => {
      const stamp = Date.now();
      const current = dataRef.current;
      if (!current) return;
      // Keep reminders precise without re-rendering the list every second.
      setNow((previous) =>
        current.timer?.endsAt || Math.floor(previous / 60000) !== Math.floor(stamp / 60000)
          ? stamp
          : previous,
      );
      const due = dueReminders(current.tasks, stamp);
      const timerFinished = current.timer?.endsAt && current.timer.endsAt <= stamp;
      const fresh: Alert[] = due.map((t) => ({
        id: crypto.randomUUID(),
        taskId: t.id,
        title: t.title,
        at: new Date(stamp).toISOString(),
        read: false,
      }));
      if (timerFinished) {
        const t = current.tasks.find((t) => t.id === current.timer?.taskId);
        fresh.push({
          id: crypto.randomUUID(),
          taskId: t?.id || null,
          title: `Focus session complete${t ? `: ${t.title}` : ''}`,
          at: new Date(stamp).toISOString(),
          read: false,
        });
      }
      if (!fresh.length) return;
      const ids = new Set(due.map((t) => t.id));
      const saved = setData((d) =>
        d
          ? {
              ...d,
              tasks: d.tasks.map((t) =>
                ids.has(t.id) ? {...t, notifiedAt: new Date(stamp).toISOString()} : t,
              ),
              alerts: [...fresh, ...d.alerts].slice(0, 100),
              timer: timerFinished ? null : d.timer,
            }
          : d,
      );
      if (!saved) return;
      setToast(fresh.length > 1 ? `${fresh.length} reminders need your attention.` : fresh[0].title);
      if ('Notification' in window && Notification.permission === 'granted') {
        for (const a of fresh) {
          try {
            const n = new Notification(a.title, {
              body: 'Open Workroom to review your next step.',
              tag: a.id,
            });
            n.onclick = () => {
              window.focus();
              setSelected(a.taskId);
              n.close();
            };
          } catch {
            /* The in-app notification remains available. */
          }
        }
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [setData, setToast, setSelected]);
  const notifyPermission = async () => {
    if (!('Notification' in window)) {
      setToast('This browser supports in-app reminders only.');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      setToast(
        result === 'granted'
          ? 'Desktop notifications enabled. Keep Workroom open for reminders.'
          : 'In-app reminders are active. Desktop notifications can be enabled in browser settings.',
      );
    } catch {
      setToast('Desktop notifications are unavailable. In-app reminders are still active.');
    }
  };
  return {now, permission, notifyPermission};
}
