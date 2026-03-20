import React from 'react';
import { Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import bannerDesktop from '@/assets/banner-desktop.png';
import bannerMobile from '@/assets/banner-mobile.png';

interface WelcomeSectionProps {
  onWatchWelcome: () => void;
}

export function WelcomeSection({ onWatchWelcome }: WelcomeSectionProps) {
  return (
    <section className="relative overflow-hidden">
      {/* Floating green particles */}
      <div className="absolute inset-0 pointer-events-none z-10">
        <div className="absolute top-[15%] left-[20%] w-3 h-3 bg-primary rounded-full animate-float opacity-80 blur-[1px]" />
        <div className="absolute top-[25%] right-[30%] w-2 h-2 bg-primary rounded-full animate-float opacity-60" style={{ animationDelay: '0.5s' }} />
        <div className="absolute top-[40%] left-[40%] w-4 h-4 bg-primary rounded-full animate-float opacity-70 blur-[2px]" style={{ animationDelay: '1s' }} />
        <div className="absolute top-[60%] right-[20%] w-2.5 h-2.5 bg-primary rounded-full animate-float opacity-50" style={{ animationDelay: '1.5s' }} />
        <div className="absolute top-[70%] left-[15%] w-2 h-2 bg-primary rounded-full animate-float opacity-60" style={{ animationDelay: '0.3s' }} />
        <div className="absolute top-[30%] left-[60%] w-3.5 h-3.5 bg-primary rounded-full animate-float opacity-40 blur-[1px]" style={{ animationDelay: '0.8s' }} />
        <div className="absolute top-[50%] right-[40%] w-2 h-2 bg-primary rounded-full animate-float opacity-70" style={{ animationDelay: '1.2s' }} />
        <div className="absolute top-[80%] left-[50%] w-3 h-3 bg-primary rounded-full animate-float opacity-50 blur-[1px]" style={{ animationDelay: '0.7s' }} />
      </div>

      {/* Desktop Banner (lg and up) */}
      <div className="hidden lg:block relative">
        <img 
          src={bannerDesktop} 
          alt="Comunidade Classe A" 
          className="w-full h-auto"
        />
        {/* Button positioned to the right side of the person */}
        <div className="absolute top-1/2 right-[8%] -translate-y-1/2 z-20">
          <Button variant="neon" size="lg" onClick={onWatchWelcome} className="group">
            <Play className="w-4 h-4 mr-2 fill-current group-hover:scale-110 transition-transform" />
            Assistir Boas-Vindas
          </Button>
        </div>
      </div>

      {/* Tablet Banner (md to lg) */}
      <div className="hidden md:block lg:hidden relative">
        <img 
          src={bannerDesktop} 
          alt="Comunidade Classe A" 
          className="w-full h-auto"
        />
        {/* Smaller button for tablet */}
        <div className="absolute top-1/2 right-[5%] -translate-y-1/2 z-20">
          <Button variant="neon" size="sm" onClick={onWatchWelcome} className="group text-xs">
            <Play className="w-3 h-3 mr-1 fill-current group-hover:scale-110 transition-transform" />
            Assistir Boas-Vindas
          </Button>
        </div>
      </div>

      {/* Mobile Banner */}
      <div className="md:hidden relative">
        <img 
          src={bannerMobile} 
          alt="Comunidade Classe A" 
          className="w-full h-auto"
        />
        {/* Small button positioned in top left corner */}
        <div className="absolute top-3 left-3 z-20">
          <Button variant="neon" size="sm" onClick={onWatchWelcome} className="group text-xs px-3 py-1.5">
            <Play className="w-3 h-3 mr-1 fill-current group-hover:scale-110 transition-transform" />
            Assistir Boas-Vindas
          </Button>
        </div>
      </div>
    </section>
  );
}
