import { ChevronDown, Hash, Volume2, Lock, MessageSquare } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { UserControlsBar } from './UserControlsBar';

interface Channel {
  id: string;
  name: string;
  description: string | null;
  type: string;
  is_private: boolean;
  required_level: number;
  children?: Channel[];
}

interface ChannelSidebarProps {
  channels: (Channel & { children: Channel[] })[];
  selectedChannelId: string | null;
  onSelectChannel: (channel: Channel) => void;
  userLevel: number;
  userName?: string;
  userAvatar?: string | null;
  userStatus?: string;
}

export function ChannelSidebar({ 
  channels, 
  selectedChannelId, 
  onSelectChannel,
  userLevel,
  userName = 'Usuário',
  userAvatar,
  userStatus = 'Online'
}: ChannelSidebarProps) {
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(new Set());

  const toggleCategory = (categoryId: string) => {
    setCollapsedCategories(prev => {
      const next = new Set(prev);
      if (next.has(categoryId)) {
        next.delete(categoryId);
      } else {
        next.add(categoryId);
      }
      return next;
    });
  };

  const getChannelIcon = (channel: Channel) => {
    if (channel.is_private && userLevel < channel.required_level) {
      return <Lock className="w-5 h-5 text-muted-foreground/60" />;
    }
    if (channel.type === 'voice') {
      return <Volume2 className="w-5 h-5 text-muted-foreground" />;
    }
    if (channel.type === 'forum') {
      return <MessageSquare className="w-5 h-5 text-muted-foreground" />;
    }
    if (channel.is_private) {
      return <Lock className="w-5 h-5 text-muted-foreground" />;
    }
    return <Hash className="w-5 h-5 text-muted-foreground" />;
  };

  return (
    <div className="w-60 bg-[#2b2d31] flex flex-col h-full">
      {/* Server Header */}
      <div className="h-12 px-4 flex items-center border-b border-[#1e1f22] shadow-sm hover:bg-[#35373c] cursor-pointer transition-colors">
        <h2 className="font-bold text-foreground truncate">Estrategista Digital</h2>
        <ChevronDown className="w-4 h-4 ml-auto text-muted-foreground" />
      </div>

      {/* Channels List */}
      <div className="flex-1 overflow-y-auto py-3 scrollbar-thin">
        {channels.map(category => (
          <div key={category.id} className="mb-1">
            {/* Category Header */}
            <button
              onClick={() => toggleCategory(category.id)}
              className="flex items-center gap-0.5 px-1 py-1.5 w-full text-left text-[11px] font-semibold text-muted-foreground/80 uppercase tracking-wide hover:text-muted-foreground transition-colors group"
            >
              <ChevronDown 
                className={cn(
                  "w-3 h-3 transition-transform",
                  collapsedCategories.has(category.id) && "-rotate-90"
                )} 
              />
              <span className="truncate">{category.name}</span>
            </button>

            {/* Channels */}
            {!collapsedCategories.has(category.id) && (
              <div className="space-y-0.5 px-2">
                {category.children?.map(channel => {
                  const isLocked = channel.is_private && userLevel < channel.required_level;
                  const isSelected = selectedChannelId === channel.id;

                  return (
                    <button
                      key={channel.id}
                      onClick={() => !isLocked && onSelectChannel(channel)}
                      disabled={isLocked}
                      className={cn(
                        "flex items-center gap-1.5 px-2 py-1.5 rounded w-full text-left transition-all group/channel",
                        isSelected 
                          ? "bg-[#404249] text-white" 
                          : "text-muted-foreground hover:bg-[#35373c] hover:text-foreground",
                        isLocked && "opacity-40 cursor-not-allowed"
                      )}
                    >
                      {getChannelIcon(channel)}
                      <span className="text-[15px] truncate flex-1">{channel.name}</span>
                      {isLocked && (
                        <span className="text-[10px] bg-[#5865f2] text-white px-1.5 py-0.5 rounded font-medium">
                          Nv.{channel.required_level}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* User Status Bar */}
      <UserControlsBar
        userName={userName}
        userAvatar={userAvatar}
        userStatus={userStatus}
      />
    </div>
  );
}
