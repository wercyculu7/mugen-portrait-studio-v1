import { ReactNode } from 'react';
import { MugenSidebar } from './MugenSidebar';

interface MugenLayoutProps {
  children: ReactNode;
}

export function MugenLayout({ children }: MugenLayoutProps) {
  return (
    <div className="min-h-screen bg-background flex">
      <MugenSidebar />
      <main className="flex-1 ml-60 overflow-y-auto">
        {children}
      </main>
    </div>
  );
}
