import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';

import './index.css';

import { Toaster } from '@/components/ui/Toaster';
import { router } from './app/router';
import { wakeBackend } from '@/lib/api/client';
import { isDemo } from '@/features/demo/demo';
import { startAutopilot } from '@/features/demo/autopilot';

// 잠든 배포 백엔드를 미리 깨운다(client.ts wakeBackend 참고)
wakeBackend();
// 시연 영상 촬영 모드(?demo)면 다음 버튼을 저절로 누른다. ?demo=new는 이 기기 기록을 지우고 새 사용자로 처음부터
if (new URLSearchParams(window.location.search).get('demo') === 'new') {
  localStorage.clear();
  window.history.replaceState(null, '', `${window.location.pathname}?demo`);
}
if (isDemo()) startAutopilot();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* 라우트 밖에 한 번만 마운트 — 어느 페이지에서든 toast.success(...) 등으로 띄울 수 있음 */}
    <Toaster />
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
