import React, { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Home, User, Gamepad2, Users, MessageCircle, X, Diamond, Trophy, LogOut, Settings, Shield } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { LEVELS } from '@/types';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: string;
  onTabChange: (tab: string) => void;
}

const menuItems = [
  { id: 'home', label: 'Vitrine', icon: Home, path: '/dashboard' },
  { id: 'account', label: 'Minha Conta', icon: User, path: '/account' },
  { id: 'gamification', label: 'Níveis', icon: Gamepad2, path: '/levels' },
  { id: 'settings', label: 'Configurações', icon: Settings, path: '/settings' },
  { id: 'community', label: 'Comunidade', icon: Users, path: '/community' },
  { id: 'support', label: 'Suporte', icon: MessageCircle, path: '/support' },
];

export function Sidebar({ isOpen, onClose, activeTab, onTabChange }: SidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, logout, isAdmin } = useAuth();

  const sidebarRef = useRef<HTMLElement>(null);
  const isHome = location.pathname === '/' || location.pathname === '/dashboard';
  const visibleMenuItems = isHome ? menuItems.filter((i) => i.id !== 'home') : menuItems;

  useEffect(() => {
    if (!isOpen) return;

    const onPointerDown = (e: PointerEvent) => {
      const el = sidebarRef.current;
      if (!el) return;
      if (!el.contains(e.target as Node)) {
        onClose();
      }
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [isOpen, onClose]);
  
  const currentLevel = LEVELS.find(l => profile && profile.xp >= l.minXp && profile.xp < l.maxXp) || LEVELS[0];
  const xpProgress = profile ? ((profile.xp - currentLevel.minXp) / (currentLevel.maxXp - currentLevel.minXp)) * 100 : 0;

  const handleItemClick = (item: typeof menuItems[0]) => {
    if (item.path) {
      navigate(item.path);
      onClose();
    } else {
      onTabChange(item.id);
      onClose();
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <>
      {/* Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
          onClick={onClose}
        />
      )}

      {/* Sidebar */}
      <aside
        ref={sidebarRef}
        className={`fixed right-0 top-0 h-full w-72 bg-sidebar border-l border-white/5 z-[60] transform transition-transform duration-300 ease-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-white/5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary to-primary/50 flex items-center justify-center">
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt={profile.name} className="w-full h-full rounded-full object-cover" />
                ) : (
                  <User className="w-5 h-5 text-primary-foreground" />
                )}
              </div>
              <div>
                <p className="font-semibold text-sm">Olá, {profile?.name?.split(' ')[0] || 'Usuário'}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-white/5 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 p-3">
            {visibleMenuItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => handleItemClick(item)}
                  className={`w-full flex items-center gap-3 p-3 rounded-lg transition-all duration-200 mb-1 ${
                    activeTab === item.id
                      ? 'bg-primary/10 text-primary'
                      : 'hover:bg-white/5 text-foreground'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="font-medium">{item.label}</span>
                </button>
              );
            })}

            {/* Admin Link */}
            {isAdmin && (
              <button
                onClick={() => { navigate('/admin'); onClose(); }}
                className="w-full flex items-center gap-3 p-3 rounded-lg transition-all duration-200 mb-1 hover:bg-white/5 text-foreground"
              >
                <Shield className="w-5 h-5 text-yellow-500" />
                <span className="font-medium">Admin</span>
              </button>
            )}
          </nav>

          {/* Gamification Stats */}
          <div 
            className="p-4 mx-3 mb-3 bg-white/5 rounded-xl border border-white/10 cursor-pointer hover:bg-white/10 transition-colors"
            onClick={() => {
              navigate('/levels');
              onClose();
            }}
          >
            <div className="flex items-center gap-2 mb-3">
              <Diamond className="w-5 h-5 text-diamond" />
              <span className="font-semibold">{profile?.diamonds || 0} Diamantes</span>
            </div>
            <div className="flex items-center gap-2 mb-3">
              <Trophy className="w-5 h-5 text-gold" />
              <span className="font-semibold">Nível {currentLevel.name}</span>
            </div>
            <div className="mt-2">
              <div className="flex justify-between text-xs text-muted-foreground mb-1">
                <span>{profile?.xp || 0} XP</span>
                <span>{currentLevel.maxXp} XP</span>
              </div>
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-primary to-primary/50 rounded-full transition-all duration-500"
                  style={{ width: `${xpProgress}%` }}
                />
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="p-3 border-t border-white/5">
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 p-3 hover:bg-destructive/10 rounded-lg transition-colors text-destructive"
            >
              <LogOut className="w-5 h-5" />
              <span className="font-medium">Sair</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
