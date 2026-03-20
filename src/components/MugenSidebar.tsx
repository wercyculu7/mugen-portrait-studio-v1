import { useLocation, useNavigate } from 'react-router-dom';
import { Image, Users, FileText, Download, Settings, Home, Layers, Upload, Bot } from 'lucide-react';
import { cn } from '@/lib/utils';

const navItems = [
  { label: 'Início', icon: Home, path: '/' },
  { label: 'Gerador de Portraits', icon: Image, path: '/portrait-generator' },
  { label: 'Processador IA', icon: Bot, path: '/character-processor' },
  { label: 'Parser de Arquivos', icon: FileText, path: '/parser' },
  { label: 'Meus Personagens', icon: Layers, path: '/characters' },
  { label: 'Vitrine Pública', icon: Download, path: '/showcase' },
  { label: 'Configurações', icon: Settings, path: '/settings' },
];

export function MugenSidebar() {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <aside className="w-60 h-screen bg-sidebar border-r border-sidebar-border flex flex-col fixed left-0 top-0 z-40">
      {/* Logo / Brand */}
      <div className="h-16 flex items-center px-5 border-b border-sidebar-border">
        <div className="flex items-center gap-3 cursor-pointer" onClick={() => navigate('/')}>
          <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center">
            <span className="text-primary-foreground font-black text-sm">M</span>
          </div>
          <div>
            <h1 className="font-bold text-sm text-sidebar-foreground leading-tight">MUGEN</h1>
            <p className="text-[10px] text-muted-foreground leading-tight">Portrait Studio</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;

          return (
            <button
              key={item.path}
              onClick={() => navigate(item.path)}
              className={cn(
                "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200",
                isActive
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
              )}
            >
              <Icon className="w-[18px] h-[18px] flex-shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-sidebar-border">
        <p className="text-[11px] text-muted-foreground text-center">
          MUGEN Portrait Studio v0.1
        </p>
      </div>
    </aside>
  );
}
