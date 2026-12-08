import { useEffect, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { AppShell } from '@/components/AppShell';
import { Toaster } from '@/components/ui';
import ErrorBoundary from '@/components/ErrorBoundary';
import { OutputPage } from '@/pages/Output';
import { onRealtime } from '@/lib/realtime';

const DashboardPage = lazy(() => import('@/pages/Dashboard').then((m) => ({ default: m.DashboardPage })));
const ThemesPage = lazy(() => import('@/pages/Themes').then((m) => ({ default: m.ThemesPage })));
const StudioPage = lazy(() => import('@/pages/Studio').then((m) => ({ default: m.StudioPage })));
const AnimationPage = lazy(() => import('@/pages/AnimationStudio').then((m) => ({ default: m.AnimationPage })));
const MarketplacePage = lazy(() => import('@/pages/Marketplace').then((m) => ({ default: m.MarketplacePage })));
const MatchControlPage = lazy(() => import('@/pages/MatchControl').then((m) => ({ default: m.MatchControlPage })));
const PackagesPage = lazy(() => import('@/pages/Packages').then((m) => ({ default: m.PackagesPage })));
const AssetsPage = lazy(() => import('@/pages/Assets').then((m) => ({ default: m.AssetsPage })));
const ImageToThemePage = lazy(() => import('@/pages/ImageToTheme').then((m) => ({ default: m.ImageToThemePage })));
const LeaderboardPage = lazy(() => import('@/pages/Leaderboard').then((m) => ({ default: m.LeaderboardPage })));
const DiscoverPage = lazy(() => import('@/pages/Discover').then((m) => ({ default: m.DiscoverPage })));
const SettingsPage = lazy(() => import('@/pages/Settings').then((m) => ({ default: m.SettingsPage })));
const NotFoundPage = lazy(() => import('@/pages/NotFound').then((m) => ({ default: m.NotFoundPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 15_000,
    },
  },
});

function RealtimeDataBridge() {
  const queryClient = useQueryClient();
  useEffect(
    () =>
      onRealtime('data:invalidate', () => {
        queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
        queryClient.invalidateQueries({ queryKey: ['stats'] });
      }),
    [queryClient],
  );
  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <RealtimeDataBridge />
        <BrowserRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<DashboardPage />} />
              <Route path="themes" element={<ThemesPage />} />
              <Route path="marketplace" element={<MarketplacePage />} />
              <Route path="studio" element={<StudioPage />} />
              <Route path="studio/:themeId" element={<StudioPage />} />
              <Route path="animation" element={<AnimationPage />} />
              <Route path="animation/:themeId" element={<AnimationPage />} />
              <Route path="match" element={<MatchControlPage />} />
              <Route path="packages" element={<PackagesPage />} />
              <Route path="generate" element={<ImageToThemePage />} />
              <Route path="leaderboard" element={<LeaderboardPage />} />
              <Route path="discover" element={<DiscoverPage />} />
              <Route path="assets" element={<AssetsPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
            <Route path="/output" element={<OutputPage />} />
            <Route path="/output/:themeRef" element={<OutputPage />} />
            <Route path="/output/:themeRef/:graphicKey" element={<OutputPage />} />
            <Route path="/output/theme/:themeRef" element={<OutputPage />} />
            <Route path="/output/theme/:themeRef/:graphicKey" element={<OutputPage />} />
          </Routes>
        </BrowserRouter>
        <Toaster />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
