import { lazy, Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { LoadingState } from './components/StateViews';
import { NotFoundPage } from './pages/NotFoundPage';

const HomePage = lazy(() => import('./pages/HomePage').then((module) => ({ default: module.HomePage })));
const DiaryListPage = lazy(() =>
  import('./pages/DiaryListPage').then((module) => ({ default: module.DiaryListPage })),
);
const DiaryEditorPage = lazy(() =>
  import('./pages/DiaryEditorPage').then((module) => ({ default: module.DiaryEditorPage })),
);
const DiaryDetailPage = lazy(() =>
  import('./pages/DiaryDetailPage').then((module) => ({ default: module.DiaryDetailPage })),
);
const OnThisDayPage = lazy(() =>
  import('./pages/OnThisDayPage').then((module) => ({ default: module.OnThisDayPage })),
);
const StatsPage = lazy(() => import('./pages/StatsPage').then((module) => ({ default: module.StatsPage })));
const TemplatesPage = lazy(() =>
  import('./pages/TemplatesPage').then((module) => ({ default: module.TemplatesPage })),
);
const AiAskPage = lazy(() => import('./pages/AiAskPage').then((module) => ({ default: module.AiAskPage })));
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((module) => ({ default: module.SettingsPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'diary', element: <DiaryListPage /> },
      { path: 'diary/new', element: <DiaryEditorPage /> },
      { path: 'diary/:id', element: <DiaryDetailPage /> },
      { path: 'diary/:id/edit', element: <DiaryEditorPage /> },
      { path: 'on-this-day', element: <OnThisDayPage /> },
      { path: 'stats', element: <StatsPage /> },
      { path: 'templates', element: <TemplatesPage /> },
      { path: 'ai', element: <AiAskPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Suspense
        fallback={
          <div className="app-shell">
            <div className="mx-auto max-w-3xl px-4 py-16">
              <LoadingState label="正在加载界面…" />
            </div>
          </div>
        }
      >
        <RouterProvider router={router} />
      </Suspense>
    </QueryClientProvider>
  );
}
