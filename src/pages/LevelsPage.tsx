import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trophy, Star, ArrowLeft, Lock, Check, Diamond, Zap, Crown, Medal } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Header } from '@/components/Header';
import { Sidebar } from '@/components/Sidebar';
import { LEVELS } from '@/types';
import { BADGE_LIST } from '@/data/mockData';
import { useRanking } from '@/hooks/useRanking';

export default function LevelsPage() {
  const navigate = useNavigate();
  const { user, profile, isAuthenticated, isLoading } = useAuth();
  const { ranking, isLoading: rankingLoading } = useRanking(10);
  
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('gamification');

  // Auth redirect disabled for now

  const currentLevel = LEVELS.find(l => profile && profile.xp >= l.minXp && profile.xp < l.maxXp) || LEVELS[0];
  const currentLevelIndex = LEVELS.findIndex(l => l.level === currentLevel.level);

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
        <div className="max-w-4xl mx-auto">
          {/* Back Button */}
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground mb-6 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>Voltar ao Dashboard</span>
          </button>

          {/* Current Status */}
          <div className="glass-card p-6 md:p-8 mb-6">
            <div className="flex flex-col md:flex-row items-center gap-6">
              <div className="w-24 h-24 rounded-full bg-gradient-to-br from-primary to-primary/50 flex items-center justify-center">
                <Trophy className="w-12 h-12 text-primary-foreground" />
              </div>
              
              <div className="text-center md:text-left flex-1">
                <h1 className="text-2xl font-bold mb-1">Nível {currentLevel.name}</h1>
                <p className="text-muted-foreground mb-4">Continue progredindo para desbloquear mais recompensas!</p>
                
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-4">
                  <div className="flex items-center gap-2 px-4 py-2 bg-white/5 rounded-lg">
                    <Zap className="w-5 h-5 text-gold" />
                    <span className="font-semibold">{profile?.xp || 0} XP</span>
                  </div>
                  <div className="flex items-center gap-2 px-4 py-2 bg-white/5 rounded-lg">
                    <Diamond className="w-5 h-5 text-diamond" />
                    <span className="font-semibold">{profile?.diamonds || 0} Diamantes</span>
                  </div>
                </div>
              </div>
            </div>

            {/* XP Progress to next level */}
            {currentLevelIndex < LEVELS.length - 1 && (
              <div className="mt-6">
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-muted-foreground">Próximo nível: {LEVELS[currentLevelIndex + 1].name}</span>
                  <span className="text-primary">{profile?.xp || 0}/{currentLevel.maxXp} XP</span>
                </div>
                <div className="h-3 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-primary to-primary/70 transition-all duration-500"
                    style={{ width: `${(((profile?.xp || 0) - currentLevel.minXp) / (currentLevel.maxXp - currentLevel.minXp)) * 100}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Ranking */}
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Crown className="w-6 h-6 text-gold" />
            Ranking
          </h2>
          <div className="glass-card mb-8 overflow-hidden">
            {rankingLoading ? (
              <div className="p-8 text-center">
                <div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin mx-auto" />
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {ranking.map((rankedUser) => {
                  const isCurrentUser = rankedUser.user_id === user?.id;
                  return (
                    <div
                      key={rankedUser.id}
                      className={`flex items-center gap-4 p-4 ${isCurrentUser ? 'bg-primary/10' : ''}`}
                    >
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold ${
                        rankedUser.rank === 1 ? 'bg-gold text-black' :
                        rankedUser.rank === 2 ? 'bg-gray-400 text-black' :
                        rankedUser.rank === 3 ? 'bg-amber-700 text-white' :
                        'bg-white/10'
                      }`}>
                        {rankedUser.rank}
                      </div>
                      <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center overflow-hidden">
                        {rankedUser.avatar_url ? (
                          <img src={rankedUser.avatar_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-sm font-bold">{rankedUser.name?.charAt(0) || '?'}</span>
                        )}
                      </div>
                      <div className="flex-1">
                        <p className="font-semibold">{rankedUser.name || 'Usuário'}</p>
                        <p className="text-sm text-muted-foreground">Nível {rankedUser.level}</p>
                      </div>
                      <div className="flex items-center gap-1 text-gold">
                        <Zap className="w-4 h-4" />
                        <span className="font-semibold">{rankedUser.xp}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* All Levels */}
          <h2 className="text-xl font-bold mb-4">Todos os Níveis</h2>
          <div className="grid gap-4 mb-8">
            {LEVELS.map((level) => {
              const isUnlocked = (profile?.xp || 0) >= level.minXp;
              const isCurrent = level.level === currentLevel.level;

              return (
                <div
                  key={level.level}
                  className={`glass-card p-4 flex items-center gap-4 ${
                    isCurrent ? 'border-primary/50 bg-primary/5' : ''
                  } ${!isUnlocked ? 'opacity-60' : ''}`}
                >
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                    isUnlocked ? 'bg-primary/20' : 'bg-white/5'
                  }`}>
                    {isUnlocked ? (
                      <Check className="w-6 h-6 text-primary" />
                    ) : (
                      <Lock className="w-5 h-5 text-muted-foreground" />
                    )}
                  </div>
                  
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold">Nível {level.level} - {level.name}</h3>
                      {isCurrent && (
                        <span className="px-2 py-0.5 bg-primary/20 text-primary text-xs rounded-full">
                          Atual
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {level.minXp} - {level.maxXp} XP
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    {[...Array(level.level)].map((_, i) => (
                      <Star
                        key={i}
                        className={`w-4 h-4 ${isUnlocked ? 'text-gold fill-gold' : 'text-muted-foreground'}`}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Badges */}
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Medal className="w-6 h-6 text-bronze" />
            Medalhas
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {BADGE_LIST.map((badge) => {
              const isUnlocked = false; // Will be updated with real data

              return (
                <div
                  key={badge.id}
                  className={`glass-card p-4 text-center ${!isUnlocked ? 'opacity-50 grayscale' : ''}`}
                >
                  <div className="text-4xl mb-2">{badge.icon}</div>
                  <h3 className="font-semibold mb-1">{badge.name}</h3>
                  <p className="text-xs text-muted-foreground">{badge.description}</p>
                  {isUnlocked && (
                    <div className="mt-2">
                      <Check className="w-4 h-4 text-primary mx-auto" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
}
