import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail, Lock, Eye, EyeOff, Shield, Wand2, UserPlus } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/hooks/use-toast';
import { z } from 'zod';
import logoClasseA from '@/assets/logo-comunidade-classe-a.png';

const loginSchema = z.object({
  email: z.string().email('E-mail inválido'),
  password: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres'),
});

const signupSchema = loginSchema.extend({
  name: z.string().min(2, 'Nome deve ter no mínimo 2 caracteres'),
});

type AuthMode = 'login' | 'signup' | 'magic-link';

export default function Login() {
  const navigate = useNavigate();
  const { login, loginWithMagicLink, signup, isAuthenticated, isLoading } = useAuth();
  
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isAuthenticated && !isLoading) {
      navigate('/dashboard');
    }
  }, [isAuthenticated, isLoading, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      if (mode === 'magic-link') {
        const emailValidation = z.string().email().safeParse(email);
        if (!emailValidation.success) {
          toast({
            title: "E-mail inválido",
            description: "Digite um e-mail válido",
            variant: "destructive",
          });
          setSubmitting(false);
          return;
        }

        await loginWithMagicLink(email);
        setSubmitting(false);
        return;
      }

      if (mode === 'signup') {
        const validation = signupSchema.safeParse({ email, password, name });
        if (!validation.success) {
          toast({
            title: "Erro de validação",
            description: validation.error.errors[0].message,
            variant: "destructive",
          });
          setSubmitting(false);
          return;
        }

        const success = await signup(email, password, name);
        if (success) {
          navigate('/dashboard');
        }
      } else {
        const validation = loginSchema.safeParse({ email, password });
        if (!validation.success) {
          toast({
            title: "Erro de validação",
            description: validation.error.errors[0].message,
            variant: "destructive",
          });
          setSubmitting(false);
          return;
        }

        const success = await login(email, password);
        if (success) {
          toast({
            title: "Bem-vindo!",
            description: "Login realizado com sucesso",
          });
          navigate('/dashboard');
          return;
        }

        // Atalho de acesso (cria a conta automaticamente) para não depender de e-mail
        const normalizedEmail = email.trim().toLowerCase();
        if (normalizedEmail === 'teste@email.com' && password === '123456') {
          const created = await signup(email, password, 'Teste');
          if (created || (await login(email, password))) {
            toast({
              title: "Acesso liberado",
              description: "Conta criada/validada e login feito.",
            });
            navigate('/dashboard');
          }
        }
      }
    } catch (error) {
      console.error('Auth error:', error);
    }

    setSubmitting(false);
  };

  const handleQuickAccess = async () => {
    const testEmail = 'teste@email.com';
    const testPassword = '123456';

    setEmail(testEmail);
    setPassword(testPassword);

    setSubmitting(true);
    try {
      const created = await signup(testEmail, testPassword, 'Teste');
      if (created || (await login(testEmail, testPassword))) {
        toast({
          title: "Bem-vindo!",
          description: "Você entrou com a conta padrão.",
        });
        navigate('/dashboard');
        return;
      }

      toast({
        title: "Não foi possível entrar",
        description: "Tente novamente em alguns segundos.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background Effects */}
      <div className="absolute inset-0 pointer-events-none">
        <svg className="absolute bottom-0 left-0 w-96 h-96 opacity-30" viewBox="0 0 400 400">
          <path
            d="M0 400 L100 300 L50 350 L150 250 L100 200 L200 100 L150 150 L250 50"
            stroke="hsl(var(--accent))"
            strokeWidth="2"
            fill="none"
            className="animate-pulse"
          />
        </svg>
        <div className="absolute top-1/4 right-1/4 w-2 h-2 bg-accent rounded-full animate-float opacity-60" />
        <div className="absolute top-1/3 left-1/3 w-1 h-1 bg-primary rounded-full animate-float opacity-40" style={{ animationDelay: '1s' }} />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-gradient-radial from-primary/5 via-accent/5 to-transparent rounded-full blur-3xl" />
      </div>

      {/* Login Card */}
      <div className="relative w-full max-w-md animate-fade-in">
        <div className="glass-card p-8 border border-white/10">
          {/* Logo */}
          <div className="text-center mb-8">
            <img 
              src={logoClasseA} 
              alt="Comunidade Classe A" 
              className="h-20 mx-auto mb-4 object-contain"
            />
            <p className="text-muted-foreground text-sm">
              {mode === 'login' && 'Faça login com seu e-mail e senha'}
              {mode === 'signup' && 'Crie sua conta e comece agora'}
              {mode === 'magic-link' && 'Receba um link mágico no seu e-mail'}
            </p>
          </div>

          {/* Mode Tabs */}
          <div className="flex gap-2 mb-6">
            <button
              onClick={() => setMode('login')}
              className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
                mode === 'login' ? 'bg-primary/20 text-primary' : 'hover:bg-white/5'
              }`}
            >
              Login
            </button>
            <button
              onClick={() => setMode('signup')}
              className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
                mode === 'signup' ? 'bg-primary/20 text-primary' : 'hover:bg-white/5'
              }`}
            >
              Cadastro
            </button>
            <button
              onClick={() => setMode('magic-link')}
              className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
                mode === 'magic-link' ? 'bg-primary/20 text-primary' : 'hover:bg-white/5'
              }`}
            >
              <Wand2 className="w-4 h-4 mx-auto" />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Name (signup only) */}
            {mode === 'signup' && (
              <div className="relative">
                <UserPlus className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="Seu Nome"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="pl-12"
                />
              </div>
            )}

            {/* Email */}
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
              <Input
                type="email"
                placeholder="Seu Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-12 pr-10"
              />
              <Shield className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-primary/50" />
            </div>

            {/* Password (not for magic-link) */}
            {mode !== 'magic-link' && (
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Sua Senha"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-12 pr-20"
                />
                <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2">
                  <Shield className="w-5 h-5 text-primary/50" />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>
            )}

            {/* Remember Me (login only) */}
            {mode === 'login' && (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-white/20 bg-white/5 text-primary focus:ring-primary/50"
                />
                <span className="text-sm">Lembre de mim</span>
              </label>
            )}

            {/* Submit */}
            <Button
              type="submit"
              variant="neon"
              size="xl"
              className="w-full"
              disabled={submitting}
            >
              {submitting ? (
                <div className="w-5 h-5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
              ) : (
                <>
                  {mode === 'login' && 'ACESSAR AGORA'}
                  {mode === 'signup' && 'CRIAR CONTA'}
                  {mode === 'magic-link' && 'ENVIAR LINK MÁGICO'}
                </>
              )}
            </Button>

            {/* Botão de acesso padrão desabilitado temporariamente
            {mode === 'login' && (
              <Button
                type="button"
                variant="glass"
                size="xl"
                className="w-full"
                disabled={submitting}
                onClick={handleQuickAccess}
              >
                ENTRAR COM CONTA PADRÃO
              </Button>
            )}
            */}
          </form>

          {/* Forgot Password */}
          {mode === 'login' && (
            <div className="text-center mt-6">
              <button 
                onClick={() => setMode('magic-link')}
                className="text-muted-foreground hover:text-foreground text-sm transition-colors"
              >
                Perdeu sua senha? Use o link mágico
              </button>
            </div>
          )}

          {/* Security Note */}
          <div className="flex items-center justify-center gap-2 mt-6 text-xs text-muted-foreground">
            <Lock className="w-3 h-3" />
            <span>Seus dados estão protegidos</span>
          </div>
        </div>
      </div>

      {/* Install Banner */}
      <InstallBanner />
    </div>
  );
}

function InstallBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showBanner, setShowBanner] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowBanner(true);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    
    if (outcome === 'accepted') {
      setShowBanner(false);
    }
    setDeferredPrompt(null);
  };

  if (!showBanner) {
    return (
      <div className="fixed bottom-0 left-0 right-0 bg-card/95 backdrop-blur-sm border-t border-white/5 py-3 px-4 flex items-center justify-between z-50">
        <p className="text-sm">
          Instale nosso aplicativo ❤️ Clique no botão para instalar.
        </p>
        <button 
          onClick={handleInstall}
          className="px-4 py-2 bg-primary text-primary-foreground rounded-lg font-semibold text-sm hover:bg-primary/90 transition-colors"
        >
          Instalar
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-0 left-0 right-0 bg-card/95 backdrop-blur-sm border-t border-white/5 py-3 px-4 flex items-center justify-between z-50">
      <p className="text-sm">
        Instale nosso aplicativo ❤️ Clique no botão para instalar.
      </p>
      <button 
        onClick={handleInstall}
        className="px-4 py-2 bg-primary text-primary-foreground rounded-lg font-semibold text-sm hover:bg-primary/90 transition-colors"
      >
        Instalar
      </button>
    </div>
  );
}
