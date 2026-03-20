import { useState } from 'react';
import { Hash, Bell, BellOff, Pin, Users, AtSign, HelpCircle, Search } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

interface Channel {
  id: string;
  name: string;
  description: string | null;
  type: string;
}

type NotificationSetting = 'all' | 'mentions' | 'none';

interface ChannelHeaderProps {
  channel: Channel;
  showMembers: boolean;
  onToggleMembers: () => void;
  pinnedCount?: number;
  onShowPinned?: () => void;
}

export function ChannelHeader({ 
  channel, 
  showMembers, 
  onToggleMembers,
  pinnedCount = 0,
  onShowPinned
}: ChannelHeaderProps) {
  const [notificationSetting, setNotificationSetting] = useState<NotificationSetting>('all');

  const getNotificationIcon = () => {
    switch (notificationSetting) {
      case 'none':
        return <BellOff className="w-5 h-5" />;
      default:
        return <Bell className="w-5 h-5" />;
    }
  };

  const getNotificationLabel = () => {
    switch (notificationSetting) {
      case 'all':
        return 'Todas as mensagens';
      case 'mentions':
        return 'Apenas @menções';
      case 'none':
        return 'Notificações desativadas';
    }
  };

  return (
    <div className="h-12 border-b border-[#1e1f22] flex items-center px-4 gap-2 flex-shrink-0 shadow-sm">
      {/* Channel Info */}
      <Hash className="w-5 h-5 text-muted-foreground flex-shrink-0" />
      <h3 className="font-semibold text-foreground">{channel.name}</h3>
      
      {channel.description && (
        <>
          <div className="w-px h-5 bg-[#3f4147] mx-2 flex-shrink-0" />
          <span className="text-sm text-muted-foreground truncate hidden sm:block">
            {channel.description}
          </span>
        </>
      )}

      {/* Spacer */}
      <div className="flex-1" />

      {/* Actions */}
      <TooltipProvider delayDuration={200}>
        <div className="flex items-center gap-0.5">
          {/* Threads/Topics - placeholder */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button className="p-2 hover:bg-[#35373c] text-muted-foreground hover:text-foreground rounded transition-colors hidden sm:flex">
                <AtSign className="w-5 h-5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="bg-[#111214] border-none text-xs">
              Menções
            </TooltipContent>
          </Tooltip>

          {/* Notifications */}
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <button 
                    className={cn(
                      "p-2 rounded transition-colors hidden sm:flex",
                      notificationSetting === 'none' 
                        ? "text-destructive/70 hover:text-destructive hover:bg-destructive/10" 
                        : "hover:bg-[#35373c] text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {getNotificationIcon()}
                  </button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="bg-[#111214] border-none text-xs">
                {getNotificationLabel()}
              </TooltipContent>
            </Tooltip>
            <DropdownMenuContent 
              align="end" 
              className="w-56 bg-[#111214] border-[#1e1f22]"
            >
              <div className="px-2 py-1.5">
                <p className="text-xs font-semibold text-muted-foreground uppercase">
                  Configurações de notificação
                </p>
              </div>
              <DropdownMenuSeparator className="bg-[#1e1f22]" />
              <DropdownMenuItem 
                onClick={() => setNotificationSetting('all')}
                className={cn(
                  "cursor-pointer",
                  notificationSetting === 'all' && "bg-[#5865f2]/20 text-[#5865f2]"
                )}
              >
                <Bell className="w-4 h-4 mr-2" />
                Todas as mensagens
              </DropdownMenuItem>
              <DropdownMenuItem 
                onClick={() => setNotificationSetting('mentions')}
                className={cn(
                  "cursor-pointer",
                  notificationSetting === 'mentions' && "bg-[#5865f2]/20 text-[#5865f2]"
                )}
              >
                <AtSign className="w-4 h-4 mr-2" />
                Apenas @menções
              </DropdownMenuItem>
              <DropdownMenuItem 
                onClick={() => setNotificationSetting('none')}
                className={cn(
                  "cursor-pointer",
                  notificationSetting === 'none' && "bg-[#5865f2]/20 text-[#5865f2]"
                )}
              >
                <BellOff className="w-4 h-4 mr-2" />
                Nada
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Pinned Messages */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button 
                onClick={onShowPinned}
                className="p-2 hover:bg-[#35373c] text-muted-foreground hover:text-foreground rounded transition-colors relative hidden sm:flex"
              >
                <Pin className="w-5 h-5" />
                {pinnedCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-destructive text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                    {pinnedCount}
                  </span>
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="bg-[#111214] border-none text-xs">
              Mensagens fixadas
            </TooltipContent>
          </Tooltip>

          {/* Members Toggle */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button 
                onClick={onToggleMembers}
                className={cn(
                  "p-2 rounded transition-colors",
                  showMembers 
                    ? "bg-[#404249] text-foreground" 
                    : "hover:bg-[#35373c] text-muted-foreground hover:text-foreground"
                )}
              >
                <Users className="w-5 h-5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="bg-[#111214] border-none text-xs">
              {showMembers ? 'Ocultar lista de membros' : 'Mostrar lista de membros'}
            </TooltipContent>
          </Tooltip>

          {/* Search - placeholder */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button className="p-2 hover:bg-[#35373c] text-muted-foreground hover:text-foreground rounded transition-colors hidden lg:flex">
                <Search className="w-5 h-5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="bg-[#111214] border-none text-xs">
              Pesquisar
            </TooltipContent>
          </Tooltip>

          {/* Help */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button className="p-2 hover:bg-[#35373c] text-muted-foreground hover:text-foreground rounded transition-colors hidden lg:flex">
                <HelpCircle className="w-5 h-5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="bg-[#111214] border-none text-xs">
              Ajuda
            </TooltipContent>
          </Tooltip>
        </div>
      </TooltipProvider>
    </div>
  );
}
