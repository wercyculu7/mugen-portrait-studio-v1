import React from 'react';
import { Trophy, Diamond, Target, Award, Lock } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { LEVELS, Badge } from '@/types';
import { BADGE_LIST } from '@/data/mockData';

export function GamificationPanel() {
  const { profile } = useAuth();
  
  const userXp = profile?.xp || 0;
  const currentLevel = LEVELS.find(l => userXp >= l.minXp && userXp < l.maxXp) || LEVELS[0];
  const nextLevel = LEVELS.find(l => l.level === currentLevel.level + 1);
  const xpProgress = ((userXp - currentLevel.minXp) / (currentLevel.maxXp - currentLevel.minXp)) * 100;
  return (
    <div className="min-h-screen pt-20 px-6 pb-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-8">Gamificação</h1>

        {/* Level Card */}
        <div className="glass-card p-6 mb-8">
          <div className="flex items-center gap-6 mb-6">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-primary to-primary/50 flex items-center justify-center">
              <Trophy className="w-10 h-10 text-primary-foreground" />
            </div>
            <div className="flex-1">
              <h2 className="text-2xl font-bold mb-1">Nível {currentLevel.level}: {currentLevel.name}</h2>
              <p className="text-muted-foreground">
                {nextLevel
                  ? `Faltam ${currentLevel.maxXp - userXp} XP para o próximo nível`
                  : 'Você alcançou o nível máximo!'}
              </p>
            </div>
          </div>

          {/* XP Progress */}
          <div className="mb-4">
            <div className="flex justify-between text-sm mb-2">
              <span className="text-muted-foreground">{userXp} XP</span>
              <span className="text-primary font-semibold">{currentLevel.maxXp} XP</span>
            </div>
            <div className="h-4 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-primary via-primary to-primary/70 rounded-full transition-all duration-700"
                style={{ 
                  width: `${xpProgress}%`,
                  boxShadow: '0 0 20px hsl(var(--primary) / 0.5)',
                }}
              />
            </div>
          </div>

          {/* Level Milestones */}
          <div className="flex justify-between mt-6">
            {LEVELS.slice(0, 5).map((level) => (
              <div
                key={level.level}
                className={`flex flex-col items-center ${
                  userXp >= level.minXp ? 'text-primary' : 'text-muted-foreground'
                }`}
              >
                <div className={`w-8 h-8 rounded-full flex items-center justify-center mb-1 ${
                  userXp >= level.minXp ? 'bg-primary text-primary-foreground' : 'bg-muted'
                }`}>
                  {level.level}
                </div>
                <span className="text-xs">{level.name}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <div className="glass-card p-4 text-center">
            <Diamond className="w-8 h-8 text-diamond mx-auto mb-2" />
            <p className="text-2xl font-bold">{profile?.diamonds || 0}</p>
            <p className="text-sm text-muted-foreground">Diamantes</p>
          </div>
          <div className="glass-card p-4 text-center">
            <Trophy className="w-8 h-8 text-gold mx-auto mb-2" />
            <p className="text-2xl font-bold">{profile?.level || 1}</p>
            <p className="text-sm text-muted-foreground">Nível Atual</p>
          </div>
          <div className="glass-card p-4 text-center">
            <Target className="w-8 h-8 text-primary mx-auto mb-2" />
            <p className="text-2xl font-bold">{userXp}</p>
            <p className="text-sm text-muted-foreground">XP Total</p>
          </div>
          <div className="glass-card p-4 text-center">
            <Award className="w-8 h-8 text-primary mx-auto mb-2" />
            <p className="text-2xl font-bold">0</p>
            <p className="text-sm text-muted-foreground">Medalhas</p>
          </div>
        </div>

        {/* Badges */}
        <div className="glass-card p-6">
          <h3 className="text-xl font-bold mb-6">Medalhas</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {BADGE_LIST.map((badge) => {
              const isUnlocked = false; // TODO: fetch from user_badges table
              return (
                <div
                  key={badge.id}
                  className={`relative p-4 rounded-xl border text-center transition-all ${
                    isUnlocked
                      ? 'border-primary/50 bg-primary/5'
                      : 'border-white/10 bg-white/5 opacity-50'
                  }`}
                >
                  {!isUnlocked && (
                    <div className="absolute top-2 right-2">
                      <Lock className="w-4 h-4 text-muted-foreground" />
                    </div>
                  )}
                  <span className="text-4xl mb-2 block">{badge.icon}</span>
                  <p className="font-semibold text-sm mb-1">{badge.name}</p>
                  <p className="text-xs text-muted-foreground">{badge.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
