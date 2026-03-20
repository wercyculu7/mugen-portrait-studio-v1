import { useState } from 'react';
import { Mic, MicOff, Headphones, HeadphoneOff, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface UserControlsBarProps {
  userName: string;
  userAvatar?: string | null;
  userStatus?: string;
}

export function UserControlsBar({ 
  userName, 
  userAvatar, 
  userStatus = 'Online' 
}: UserControlsBarProps) {
  const [isMuted, setIsMuted] = useState(false);
  const [isDeafened, setIsDeafened] = useState(false);

  const toggleMute = () => {
    setIsMuted(prev => !prev);
  };

  const toggleDeafen = () => {
    setIsDeafened(prev => {
      // If deafening, also mute
      if (!prev) {
        setIsMuted(true);
      }
      return !prev;
    });
  };

  return (
    <div className="h-[52px] bg-[#232428] px-2 flex items-center gap-2">
      <div className="relative cursor-pointer hover:opacity-80 transition-opacity">
        <Avatar className="w-8 h-8">
          <AvatarImage src={userAvatar || ''} />
          <AvatarFallback className="bg-[#5865f2] text-white text-sm">
            {userName.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div 
          className={cn(
            "absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-[#232428]",
            isDeafened || isMuted ? "bg-gray-500" : "bg-green-500"
          )} 
        />
      </div>
      
      <div className="flex-1 min-w-0 cursor-pointer hover:bg-[#35373c] rounded px-1 py-0.5 transition-colors">
        <p className="text-sm font-medium text-foreground truncate">{userName}</p>
        <p className="text-[11px] text-muted-foreground truncate">
          {isDeafened ? 'Ensurdecido' : isMuted ? 'Silenciado' : userStatus}
        </p>
      </div>

      <TooltipProvider delayDuration={100}>
        <div className="flex items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <button 
                onClick={toggleMute}
                className={cn(
                  "p-1.5 rounded transition-colors",
                  isMuted 
                    ? "bg-destructive/20 text-destructive hover:bg-destructive/30" 
                    : "hover:bg-[#35373c] text-muted-foreground hover:text-foreground"
                )}
              >
                {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            </TooltipTrigger>
            <TooltipContent side="top" className="bg-[#111214] border-none text-xs">
              {isMuted ? 'Ativar microfone' : 'Silenciar microfone'}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button 
                onClick={toggleDeafen}
                className={cn(
                  "p-1.5 rounded transition-colors",
                  isDeafened 
                    ? "bg-destructive/20 text-destructive hover:bg-destructive/30" 
                    : "hover:bg-[#35373c] text-muted-foreground hover:text-foreground"
                )}
              >
                {isDeafened ? <HeadphoneOff className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
              </button>
            </TooltipTrigger>
            <TooltipContent side="top" className="bg-[#111214] border-none text-xs">
              {isDeafened ? 'Ativar áudio' : 'Desativar áudio'}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button className="p-1.5 hover:bg-[#35373c] rounded transition-colors text-muted-foreground hover:text-foreground">
                <Settings className="w-4 h-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top" className="bg-[#111214] border-none text-xs">
              Configurações do usuário
            </TooltipContent>
          </Tooltip>
        </div>
      </TooltipProvider>
    </div>
  );
}
