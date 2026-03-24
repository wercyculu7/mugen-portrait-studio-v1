import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Image, Users, FileText, Download, Settings, Home, Layers, Upload, Bot, Gamepad2, ChevronDown, ChevronRight, Trash2, ClipboardList } from 'lucide-react';
import { cn } from '@/lib/utils';
import { loadGamePresets, type GamePreset } from '@/components/PortraitCompositor';

const navItems = [
  { label: 'Início', icon: Home, path: '/' },
  { label: 'Gerador de Portraits', icon: Image, path: '/portrait-generator' },
  { label: 'Processador IA', icon: Bot, path: '/character-processor' },
  { label: 'Staging', icon: ClipboardList, path: '/staging' },
  { label: 'Extrator PSD', icon: FileText, path: '/psd-extractor' },
  { label: 'Parser de Arquivos', icon: FileText, path: '/parser' },
  { label: 'Meus Personagens', icon: Layers, path: '/characters' },
  { label: 'Vitrine Pública', icon: Download, path: '/showcase' },
  { label: 'Configurações', icon: Settings, path: '/settings' },
];

export function MugenSidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [gamesOpen, setGamesOpen] = useState(true);
  const [gamePresets, setGamePresets] = useState<GamePreset[]>([]);

  // Refresh presets when navigating or on mount
  useEffect(() => {
    setGamePresets(loadGamePresets());
  }, [location.pathname]);

  // Listen for storage changes (when presets are saved in PortraitCompositor)
  useEffect(() => {
    const handler = () => setGamePresets(loadGamePresets());
    window.addEventListener('storage', handler);
    // Also poll periodically since same-tab storage events don't fire
    const interval = setInterval(handler, 2000);
    return () => {
      window.removeEventListener('storage', handler);
      clearInterval(interval);
    };
  }, []);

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

        {/* Jogos section */}
        <div className="pt-3">
          <button
            onClick={() => setGamesOpen(!gamesOpen)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground transition-all duration-200"
          >
            <Gamepad2 className="w-[18px] h-[18px] flex-shrink-0" />
            <span className="flex-1 text-left">Jogos</span>
            {gamePresets.length > 0 && (
              <span className="text-[10px] bg-primary/15 text-primary px-1.5 py-0.5 rounded-full">
                {gamePresets.length}
              </span>
            )}
            {gamesOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>

          {gamesOpen && (
            <div className="ml-4 pl-4 border-l border-sidebar-border space-y-0.5 mt-1">
              {gamePresets.length === 0 ? (
                <p className="text-[10px] text-muted-foreground/60 px-3 py-2">
                  Nenhum jogo salvo ainda
                </p>
              ) : (
                gamePresets.map(preset => {
                  const isActive = location.search.includes(`game=${preset.id}`);
                  return (
                    <button
                      key={preset.id}
                      onClick={() => navigate(`/portrait-generator?game=${preset.id}`)}
                      className={cn(
                        "w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
                        isActive
                          ? "bg-primary/15 text-primary"
                          : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
                      )}
                    >
                      <span className="truncate flex-1 text-left">{preset.name}</span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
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
