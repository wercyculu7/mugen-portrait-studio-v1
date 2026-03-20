import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Moon, Sun, Globe, Shield, ArrowLeft, ChevronRight, Mail, Smartphone, Key, Monitor } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { Header } from '@/components/Header';
import { Sidebar } from '@/components/Sidebar';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';

export default function SettingsPage() {
  const navigate = useNavigate();
  const { profile, updateProfile, isAuthenticated, isLoading } = useAuth();
  const { theme, toggleTheme } = useTheme();
  
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('home');
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showSessionsModal, setShowSessionsModal] = useState(false);
  const [passwordData, setPasswordData] = useState({ current: '', new: '', confirm: '' });
  const [changingPassword, setChangingPassword] = useState(false);

  // Auth redirect disabled for now

  const handleToggle = async (key: string, value: boolean) => {
    const updates: Record<string, any> = {};
    
    switch (key) {
      case 'notifications_enabled':
        updates.notifications_enabled = value;
        break;
      case 'autoplay':
        updates.autoplay = value;
        break;
    }

    const success = await updateProfile(updates);
    if (success) {
      toast({
        title: "Configuração atualizada",
        description: "Suas preferências foram salvas.",
      });
    }
  };

  const handleLanguageChange = async (language: string) => {
    await updateProfile({ language });
    toast({
      title: "Idioma atualizado",
      description: `Idioma alterado para ${language === 'pt' ? 'Português' : 'Inglês'}`,
    });
  };

  const handleChangePassword = async () => {
    if (passwordData.new !== passwordData.confirm) {
      toast({
        title: "Erro",
        description: "As senhas não coincidem",
        variant: "destructive",
      });
      return;
    }

    if (passwordData.new.length < 6) {
      toast({
        title: "Erro",
        description: "A nova senha deve ter no mínimo 6 caracteres",
        variant: "destructive",
      });
      return;
    }

    setChangingPassword(true);

    const { error } = await supabase.auth.updateUser({
      password: passwordData.new,
    });

    if (error) {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    } else {
      toast({
        title: "Senha alterada!",
        description: "Sua senha foi atualizada com sucesso.",
      });
      setShowPasswordModal(false);
      setPasswordData({ current: '', new: '', confirm: '' });
    }

    setChangingPassword(false);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header onMenuClick={() => setSidebarOpen(true)} overallProgress={0} />
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      <main className="pt-20 pb-20 px-4 md:px-6">
        <div className="max-w-2xl mx-auto">
          {/* Back Button */}
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground mb-6 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Voltar ao Dashboard</span>
          </button>

          <h1 className="text-2xl font-bold mb-6">Configurações</h1>

          {/* Notifications */}
          <div className="glass-card p-6 mb-4">
            <div className="flex items-center gap-3 mb-4">
              <Bell className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold">Notificações</h2>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Mail className="w-5 h-5 text-muted-foreground" />
                  <div>
                    <p className="font-medium">Notificações</p>
                    <p className="text-sm text-muted-foreground">Receba atualizações sobre novos cursos</p>
                  </div>
                </div>
                <Switch
                  checked={profile?.notifications_enabled ?? true}
                  onCheckedChange={(checked) => handleToggle('notifications_enabled', checked)}
                />
              </div>
            </div>
          </div>

          {/* Appearance */}
          <div className="glass-card p-6 mb-4">
            <div className="flex items-center gap-3 mb-4">
              {theme === 'dark' ? (
                <Moon className="w-5 h-5 text-primary" />
              ) : (
                <Sun className="w-5 h-5 text-primary" />
              )}
              <h2 className="text-lg font-semibold">Aparência</h2>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Modo Escuro</p>
                  <p className="text-sm text-muted-foreground">Usar tema escuro na plataforma</p>
                </div>
                <Switch
                  checked={theme === 'dark'}
                  onCheckedChange={toggleTheme}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Autoplay de Vídeos</p>
                  <p className="text-sm text-muted-foreground">Iniciar vídeos automaticamente</p>
                </div>
                <Switch
                  checked={profile?.autoplay ?? true}
                  onCheckedChange={(checked) => handleToggle('autoplay', checked)}
                />
              </div>
            </div>
          </div>

          {/* Language */}
          <div className="glass-card p-6 mb-4">
            <div className="flex items-center gap-3 mb-4">
              <Globe className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold">Idioma</h2>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => handleLanguageChange('pt')}
                className={`flex-1 p-3 rounded-lg border transition-colors ${
                  profile?.language === 'pt' ? 'border-primary bg-primary/10' : 'border-white/10 hover:bg-white/5'
                }`}
              >
                <span className="text-2xl mb-1">🇧🇷</span>
                <p className="text-sm font-medium">Português</p>
              </button>
              <button
                onClick={() => handleLanguageChange('en')}
                className={`flex-1 p-3 rounded-lg border transition-colors ${
                  profile?.language === 'en' ? 'border-primary bg-primary/10' : 'border-white/10 hover:bg-white/5'
                }`}
              >
                <span className="text-2xl mb-1">🇺🇸</span>
                <p className="text-sm font-medium">English</p>
              </button>
            </div>
          </div>

          {/* Security */}
          <div className="glass-card p-6">
            <div className="flex items-center gap-3 mb-4">
              <Shield className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold">Segurança</h2>
            </div>

            <button
              onClick={() => setShowPasswordModal(true)}
              className="w-full flex items-center justify-between p-3 rounded-lg hover:bg-white/5 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Key className="w-5 h-5 text-muted-foreground" />
                <div className="text-left">
                  <p className="font-medium">Alterar Senha</p>
                  <p className="text-sm text-muted-foreground">Atualize sua senha de acesso</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </button>

            <button
              onClick={() => setShowSessionsModal(true)}
              className="w-full flex items-center justify-between p-3 rounded-lg hover:bg-white/5 transition-colors mt-2"
            >
              <div className="flex items-center gap-3">
                <Monitor className="w-5 h-5 text-muted-foreground" />
                <div className="text-left">
                  <p className="font-medium">Sessões Ativas</p>
                  <p className="text-sm text-muted-foreground">Gerencie seus dispositivos conectados</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>
        </div>
      </main>

      {/* Password Modal */}
      {showPasswordModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-card rounded-2xl p-6">
            <h3 className="text-xl font-bold mb-4">Alterar Senha</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">Nova Senha</label>
                <Input
                  type="password"
                  value={passwordData.new}
                  onChange={(e) => setPasswordData(prev => ({ ...prev, new: e.target.value }))}
                  placeholder="Mínimo 6 caracteres"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">Confirmar Nova Senha</label>
                <Input
                  type="password"
                  value={passwordData.confirm}
                  onChange={(e) => setPasswordData(prev => ({ ...prev, confirm: e.target.value }))}
                  placeholder="Repita a nova senha"
                />
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <Button
                variant="ghost"
                className="flex-1"
                onClick={() => setShowPasswordModal(false)}
              >
                Cancelar
              </Button>
              <Button
                variant="neon"
                className="flex-1"
                onClick={handleChangePassword}
                disabled={changingPassword}
              >
                {changingPassword ? 'Salvando...' : 'Salvar'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Sessions Modal */}
      {showSessionsModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-card rounded-2xl p-6">
            <h3 className="text-xl font-bold mb-4">Sessões Ativas</h3>
            
            <div className="space-y-3">
              <div className="flex items-center gap-3 p-3 bg-white/5 rounded-lg">
                <Monitor className="w-8 h-8 text-primary" />
                <div className="flex-1">
                  <p className="font-medium">Este dispositivo</p>
                  <p className="text-sm text-muted-foreground">Sessão atual</p>
                </div>
                <span className="px-2 py-1 bg-primary/20 text-primary text-xs rounded">Ativo</span>
              </div>
            </div>

            <p className="text-sm text-muted-foreground mt-4">
              Apenas sua sessão atual está ativa. Para sair de todos os dispositivos, faça logout.
            </p>

            <Button
              variant="ghost"
              className="w-full mt-6"
              onClick={() => setShowSessionsModal(false)}
            >
              Fechar
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
