import { useState, useRef, useEffect } from 'react';
import { Send, ImagePlus, Gift, Plus, Hash, Trash2 } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { EmojiPicker } from './EmojiPicker';
import { ChannelHeader } from './ChannelHeader';
import { MembersList } from './MembersList';

interface Message {
  id: string;
  channel_id: string;
  user_id: string;
  content: string;
  image_url: string | null;
  gif_url: string | null;
  created_at: string;
  profile?: {
    name: string;
    avatar_url: string | null;
    level: number;
  };
}

interface Channel {
  id: string;
  name: string;
  description: string | null;
  type: string;
}

interface ChatAreaProps {
  channel: Channel | null;
  messages: Message[];
  onSendMessage: (content: string, imageUrl?: string, gifUrl?: string) => Promise<boolean>;
  onDeleteMessage: (messageId: string) => Promise<boolean>;
  isSending: boolean;
}

export function ChatArea({ 
  channel, 
  messages, 
  onSendMessage, 
  onDeleteMessage,
  isSending 
}: ChatAreaProps) {
  const { user } = useAuth();
  const [messageInput, setMessageInput] = useState('');
  const [showMembers, setShowMembers] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async () => {
    if (!messageInput.trim() || isSending) return;

    const content = messageInput.trim();
    setMessageInput('');
    await onSendMessage(content);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleEmojiSelect = (emoji: string) => {
    setMessageInput(prev => prev + emoji);
  };

  const formatMessageDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    
    if (isToday) {
      return `Hoje às ${format(date, 'HH:mm', { locale: ptBR })}`;
    }
    return format(date, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
  };

  const getLevelBadgeColor = (level: number) => {
    if (level >= 10) return 'bg-amber-500 text-white';
    if (level >= 7) return 'bg-purple-500 text-white';
    if (level >= 5) return 'bg-blue-500 text-white';
    return 'bg-[#5865f2] text-white';
  };

  if (!channel) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#313338]">
        <div className="text-center text-muted-foreground">
          <Hash className="w-16 h-16 mx-auto mb-4 opacity-20" />
          <p className="text-lg font-medium">Selecione um canal</p>
          <p className="text-sm">Escolha um canal na barra lateral para começar</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex bg-[#313338]">
      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Channel Header with Actions */}
        <ChannelHeader
          channel={channel}
          showMembers={showMembers}
          onToggleMembers={() => setShowMembers(prev => !prev)}
          pinnedCount={0}
        />

        {/* Messages Area */}
        <ScrollArea className="flex-1 px-4" ref={scrollRef}>
          <div className="py-4 space-y-4">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16">
                <div className="w-16 h-16 rounded-full bg-[#5865f2] flex items-center justify-center mb-4">
                  <Hash className="w-8 h-8 text-white" />
                </div>
                <h3 className="text-xl font-bold text-foreground mb-1">
                  Bem-vindo ao #{channel.name}!
                </h3>
                <p className="text-muted-foreground text-sm">
                  Este é o começo do canal #{channel.name}.
                </p>
              </div>
            ) : (
              messages.map((message, index) => {
                const showAvatar = index === 0 || 
                  messages[index - 1].user_id !== message.user_id ||
                  new Date(message.created_at).getTime() - new Date(messages[index - 1].created_at).getTime() > 300000;

                return (
                  <div 
                    key={message.id} 
                    className={cn(
                      "group relative hover:bg-[#2e3035] rounded px-2 py-0.5 -mx-2",
                      showAvatar && "mt-4 pt-1"
                    )}
                  >
                    <div className={cn("flex gap-4", !showAvatar && "pl-[52px]")}>
                      {showAvatar && (
                        <Avatar className="w-10 h-10 flex-shrink-0 mt-0.5 cursor-pointer hover:opacity-80 transition-opacity">
                          <AvatarImage src={message.profile?.avatar_url || ''} />
                          <AvatarFallback className="bg-[#5865f2] text-white">
                            {message.profile?.name?.charAt(0).toUpperCase() || 'U'}
                          </AvatarFallback>
                        </Avatar>
                      )}

                      <div className="flex-1 min-w-0">
                        {showAvatar && (
                          <div className="flex items-baseline gap-2 mb-0.5">
                            <span className="font-medium text-foreground hover:underline cursor-pointer">
                              {message.profile?.name || 'Usuário'}
                            </span>
                            <span className={cn(
                              "text-[10px] px-1.5 py-0.5 rounded font-medium",
                              getLevelBadgeColor(message.profile?.level || 1)
                            )}>
                              Nv.{message.profile?.level || 1}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              {formatMessageDate(message.created_at)}
                            </span>
                          </div>
                        )}

                        <div className="text-[15px] text-foreground/90 break-words leading-relaxed">
                          {message.content}
                        </div>
                        
                        {message.image_url && (
                          <img 
                            src={message.image_url} 
                            alt="Imagem" 
                            className="mt-2 max-w-md rounded-lg cursor-pointer hover:opacity-90 transition-opacity"
                          />
                        )}

                        {message.gif_url && (
                          <img 
                            src={message.gif_url} 
                            alt="GIF" 
                            className="mt-2 max-w-sm rounded-lg"
                          />
                        )}
                      </div>
                    </div>

                    {/* Message Actions */}
                    {message.user_id === user?.id && (
                      <div className="absolute -top-3 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <div className="flex items-center gap-0.5 bg-[#2b2d31] border border-[#1e1f22] rounded shadow-lg">
                          <button
                            onClick={() => onDeleteMessage(message.id)}
                            className="p-1.5 hover:bg-destructive/20 text-muted-foreground hover:text-destructive transition-colors rounded"
                            title="Apagar mensagem"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </ScrollArea>

        {/* Message Input */}
        <div className="px-4 pb-6 pt-2 flex-shrink-0">
          <div className="flex items-center bg-[#383a40] rounded-lg">
            <button className="p-3 hover:text-foreground text-muted-foreground transition-colors">
              <Plus className="w-5 h-5" />
            </button>
            
            <input
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Conversar em #${channel.name}`}
              className="flex-1 bg-transparent border-0 outline-none text-[15px] text-foreground placeholder:text-muted-foreground py-3"
              disabled={isSending}
            />

            <div className="flex items-center gap-1 pr-2">
              <button className="p-2 hover:text-foreground text-muted-foreground transition-colors">
                <Gift className="w-5 h-5" />
              </button>
              <button className="p-2 hover:text-foreground text-muted-foreground transition-colors">
                <ImagePlus className="w-5 h-5" />
              </button>
              <EmojiPicker onEmojiSelect={handleEmojiSelect} />
            </div>
          </div>
        </div>
      </div>

      {/* Members List */}
      <MembersList isVisible={showMembers} />
    </div>
  );
}
