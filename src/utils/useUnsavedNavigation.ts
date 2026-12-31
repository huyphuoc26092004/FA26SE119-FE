import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router-dom';
import { dialogs } from '../app/notifications';

export function useUnsavedNavigation(dirty: boolean, message: string) {
  const allowLeave = useRef(false);
  const pending = useRef<Promise<boolean> | null>(null);
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    dirty && !allowLeave.current && currentLocation.pathname !== nextLocation.pathname);

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    const confirmation = pending.current ??= dialogs.confirm({ message, tone: 'danger' });
    let active = true;
    void confirmation.then((confirmed) => {
      if (!active) return;
      pending.current = null;
      if (confirmed) blocker.proceed();
      else blocker.reset();
    });
    return () => { active = false; };
  }, [blocker, message]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (allowLeave.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  return allowLeave;
}
