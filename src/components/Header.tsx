import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Search, ChevronDown, LogOut, User, Settings, Diamond, Home, Gamepad2, Users, MessageCircle, Shield } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { ProgressRing } from './ProgressRing';
import { Input } from '@/components/ui/input';
import { LEVELS } from '@/types';
import logoClasseA from '@/assets/logo-comunidade-classe-a.png';

interface HeaderProps {
  onMenuClick: () => void;
  overallProgress?: number;
  extraButton?: React.ReactNode;
}

const menuItems = [
  { id: 'home', label: 'Vitrine', icon: Home, path: '/' },
  { id: 'account', label: 'Minha Conta', icon: User, path: '/account' },
  { id: 'gamification', label: 'Níveis', icon: Gamepad2, path: '/levels' },
  { id: 'settings', label: 'Configurações', icon: Settings, path: '/settings' },
  { id: 'community', label: 'Comunidade', icon: Users, path: '/community' },
  { id: 'support', label: 'Suporte', icon: MessageCircle, path: '/support' },
];

export function Header({ onMenuClick, overallProgress = 0, extraButton }: HeaderProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, profile, logout, isAdmin } = useAuth();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const dropdownRef = useRef<HTMLDivElement>(null);
  const isHome = location.pathname === '/' || location.pathname === '/dashboard';
  const visibleMenuItems = isHome ? menuItems.filter((i) => i.id !== 'home') : menuItems;

  useEffect(() => {
    if (!isDropdownOpen) return;

    const onPointerDown = (e: PointerEvent) => {
      const el = dropdownRef.current;
      if (!el) return;
      if (!el.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [isDropdownOpen]);

  const userXp = profile?.xp || 0;
  const currentLevel = LEVELS.find(l => userXp >= l.minXp && userXp < l.maxXp) || LEVELS[0];

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchQuery('');
    }
  };

  const handleSearchClick = () => {
    navigate('/search');
  };

  const handleLogout = async () => {
    setIsDropdownOpen(false);
    await logout();
    navigate('/');
  };

  const handleMenuItemClick = (path: string) => {
    setIsDropdownOpen(false);
    navigate(path);
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-50 h-16 bg-background/80 backdrop-blur-xl border-b border-white/5">
      <div className="flex items-center justify-between h-full px-4 lg:px-6">
        {/* Left: Logo */}
        <div className="flex items-center gap-4">
          <div className="flex items-center cursor-pointer" onClick={() => navigate('/')}>
            <img 
              src={logoClasseA} 
              alt="Comunidade Classe A" 
              className="h-10 w-auto"
            />
          </div>
        </div>

        {/* Center: Search */}
        <form onSubmit={handleSearch} className="hidden md:flex flex-1 max-w-md mx-8">
          <div className="relative w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Buscar cursos, módulos..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 h-10 bg-white/5"
            />
          </div>
        </form>

        {/* Right: Progress + User */}
        <div className="flex items-center gap-3">
          {/* Extra Button (e.g. mobile channel sheet) */}
          {extraButton}

          {/* Mobile Search */}
          <button
            onClick={handleSearchClick}
            className="md:hidden p-2 hover:bg-white/5 rounded-lg transition-colors"
          >
            <Search className="w-5 h-5" />
          </button>

          {/* Progress Ring */}
          <div className="hidden sm:flex items-center gap-2">
            <ProgressRing progress={overallProgress} size={44} strokeWidth={3} />
          </div>

          {/* User Avatar/Dropdown - Now contains full menu */}
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className="flex items-center gap-2 p-2 hover:bg-white/5 rounded-lg transition-colors"
            >
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary to-primary/50 flex items-center justify-center">
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt={profile.name} className="w-full h-full rounded-full object-cover" />
                ) : (
                  <User className="w-5 h-5 text-primary-foreground" />
                )}
              </div>
              <ChevronDown className={`w-4 h-4 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Expanded Dropdown with full menu */}
            {isDropdownOpen && (
              <div className="absolute right-0 top-full mt-2 w-72 bg-card border border-white/10 rounded-xl shadow-2xl z-50 overflow-hidden animate-scale-in">
                {/* User Info Header */}
                <div className="p-4 border-b border-white/10">
                  <p className="font-semibold">Olá, {profile?.name?.split(' ')[0] || 'Usuário'}</p>
                  <p className="text-sm text-muted-foreground">{user?.email}</p>
                </div>

                {/* Gamification Stats */}
                <div className="p-3 border-b border-white/10 bg-white/5">
                  <div className="flex items-center gap-3">
                    <Diamond className="w-5 h-5 text-diamond" />
                    <span className="font-medium">{profile?.diamonds || 0} Diamantes</span>
                  </div>
                  <div className="flex items-center gap-3 mt-2">
                    <span className="text-lg">🏆</span>
                    <span className="font-medium">Nível {currentLevel.name}</span>
                  </div>
                </div>

                {/* Full Navigation Menu */}
                <div className="p-2">
                  {visibleMenuItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleMenuItemClick(item.path)}
                        className="w-full flex items-center gap-3 p-3 hover:bg-white/5 rounded-lg transition-colors text-left"
                      >
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}

                  {/* Admin Link */}
                  {isAdmin && (
                    <button
                      onClick={() => handleMenuItemClick('/admin')}
                      className="w-full flex items-center gap-3 p-3 hover:bg-white/5 rounded-lg transition-colors text-left"
                    >
                      <Shield className="w-4 h-4 text-yellow-500" />
                      <span>Admin</span>
                    </button>
                  )}
                </div>

                {/* Logout */}
                <div className="p-2 border-t border-white/10">
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-3 p-3 hover:bg-destructive/10 rounded-lg transition-colors text-left text-destructive"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sair</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
