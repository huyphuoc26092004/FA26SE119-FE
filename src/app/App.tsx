import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { router } from './router';
import { queryClient } from './queryClient';
import NotificationHost from './NotificationHost';
import { settleDialog, useNotificationStore } from './notifications';

export default function App() {
  useEffect(() => {
    let locationKey = router.state.location.key;
    return router.subscribe(({ location }) => {
      if (location.key === locationKey) return;
      locationKey = location.key;
      const { dialog } = useNotificationStore.getState();
      if (dialog) settleDialog(dialog, null);
    });
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <NotificationHost />
    </QueryClientProvider>
  );
}
