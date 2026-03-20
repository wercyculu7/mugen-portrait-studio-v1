import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

interface Channel {
  id: string;
  name: string;
  description: string | null;
  type: string;
  parent_id: string | null;
  position: number;
  is_private: boolean;
  required_level: number;
  staff_only?: boolean;
  created_at: string;
}

interface ChannelMessage {
  id: string;
  channel_id: string;
  user_id: string;
  content: string;
  image_url: string | null;
  gif_url: string | null;
  reply_to_id: string | null;
  created_at: string;
  updated_at: string;
  profile?: {
    name: string;
    avatar_url: string | null;
    level: number;
  };
}

// Static channel structure matching the user's design
const STATIC_CHANNELS: Channel[] = [
  // 🛡️ Moderação (Category - staff only)
  { id: 'cat-moderacao', name: '🛡️ Moderação', description: null, type: 'category', parent_id: null, position: 0, is_private: false, required_level: 0, staff_only: true, created_at: '' },
  { id: 'ch-moderacao', name: '🛡️ | Moderação', description: 'Canal de moderação', type: 'text', parent_id: 'cat-moderacao', position: 1, is_private: false, required_level: 0, staff_only: true, created_at: '' },

  // 👋 Seja Bem-Vindo (Category)
  { id: 'cat-bemvindo', name: '👋 Seja Bem-Vindo', description: null, type: 'category', parent_id: null, position: 10, is_private: false, required_level: 0, created_at: '' },
  { id: 'ch-comece-aqui', name: '🤝 | Comece Aqui', description: 'Primeiros passos', type: 'text', parent_id: 'cat-bemvindo', position: 11, is_private: false, required_level: 0, created_at: '' },
  { id: 'ch-regras', name: '📜 | Regras da Comunidade', description: 'Regras', type: 'text', parent_id: 'cat-bemvindo', position: 12, is_private: false, required_level: 0, created_at: '' },
  { id: 'ch-avisos', name: '📢 | Avisos Gerais', description: 'Avisos', type: 'text', parent_id: 'cat-bemvindo', position: 13, is_private: false, required_level: 0, created_at: '' },
  { id: 'ch-comandos', name: '🤖 | Comandos dos Bots', description: 'Comandos', type: 'text', parent_id: 'cat-bemvindo', position: 14, is_private: false, required_level: 0, created_at: '' },

  // 💬 Conteúdo Gratuito (Category)
  { id: 'cat-gratuito', name: '💬 Conteúdo Gratuito', description: null, type: 'category', parent_id: null, position: 20, is_private: false, required_level: 0, created_at: '' },
  { id: 'ch-chat-geral', name: '💬 | Chat Geral (Gratuitos)', description: 'Chat geral', type: 'text', parent_id: 'cat-gratuito', position: 21, is_private: false, required_level: 0, created_at: '' },

  // 💎 Área Premium (Acesso Total) (Category)
  { id: 'cat-premium', name: '💎 Área Premium (Acesso Total)', description: null, type: 'category', parent_id: null, position: 30, is_private: true, required_level: 2, created_at: '' },
  { id: 'ch-pergunte', name: '🧠 | Pergunte ao Estrategista', description: 'Tire suas dúvidas', type: 'text', parent_id: 'cat-premium', position: 31, is_private: true, required_level: 2, created_at: '' },
  { id: 'ch-network', name: '🤝 | Network', description: 'Networking', type: 'text', parent_id: 'cat-premium', position: 32, is_private: true, required_level: 2, created_at: '' },
  { id: 'ch-alunos', name: '👥 | Alunos Premium', description: 'Alunos premium', type: 'text', parent_id: 'cat-premium', position: 33, is_private: true, required_level: 2, created_at: '' },
  { id: 'ch-portfolio', name: '🏛️ | Portfólio das Lendas', description: 'Mostre seu portfólio', type: 'forum', parent_id: 'cat-premium', position: 34, is_private: true, required_level: 2, created_at: '' },
  { id: 'ch-campo', name: '⚔️ | Campo de Batalha', description: 'Desafios e competições', type: 'forum', parent_id: 'cat-premium', position: 35, is_private: true, required_level: 2, created_at: '' },

  // 🎧 Salas de Mastermind (Category)
  { id: 'cat-mastermind', name: '🎧 Salas de Mastermind', description: null, type: 'category', parent_id: null, position: 40, is_private: true, required_level: 2, created_at: '' },
  { id: 'ch-guia-salas', name: '📌 | Guia Salas Mastermind', description: 'Guia das salas', type: 'text', parent_id: 'cat-mastermind', position: 41, is_private: true, required_level: 2, created_at: '' },
  { id: 'ch-sala-foco', name: '🎧 | Sala de Foco', description: 'Foco total', type: 'voice', parent_id: 'cat-mastermind', position: 42, is_private: true, required_level: 2, created_at: '' },
  { id: 'ch-oferta', name: '🎧 | Oferta Irresistível', description: 'Ofertas', type: 'voice', parent_id: 'cat-mastermind', position: 43, is_private: true, required_level: 2, created_at: '' },
  { id: 'ch-aquecimento', name: '🔥 | Aquecimento Inteligente FB', description: 'Facebook Ads', type: 'voice', parent_id: 'cat-mastermind', position: 44, is_private: true, required_level: 2, created_at: '' },
  { id: 'ch-meta-ads', name: '🎯 | Meta Ads Avançado', description: 'Meta Ads', type: 'voice', parent_id: 'cat-mastermind', position: 45, is_private: true, required_level: 2, created_at: '' },
  { id: 'ch-low-ticket', name: '💰 | Vendas Low-Ticket', description: 'Low Ticket', type: 'voice', parent_id: 'cat-mastermind', position: 46, is_private: true, required_level: 2, created_at: '' },
  { id: 'ch-gringa', name: '🌍 | Operação Gringa', description: 'Mercado internacional', type: 'voice', parent_id: 'cat-mastermind', position: 47, is_private: true, required_level: 2, created_at: '' },
];

export function useCommunityChannels() {
  const { user, profile, isAdmin } = useAuth();
  const [messages, setMessages] = useState<ChannelMessage[]>([]);
  const [selectedChannel, setSelectedChannel] = useState<Channel | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);

  // Filter channels based on staff status using useMemo for stability
  const accessibleChannels = useMemo(() => {
    return STATIC_CHANNELS.filter(channel => {
      // Staff-only channels visible only to admins
      if (channel.staff_only && !isAdmin) return false;
      return true;
    });
  }, [isAdmin]);

  // Fetch messages for a channel
  const fetchMessages = useCallback(async (channelId: string) => {
    const { data, error } = await supabase
      .from('channel_messages')
      .select('*')
      .eq('channel_id', channelId)
      .order('created_at', { ascending: true })
      .limit(100);

    if (error) {
      console.error('Error fetching messages:', error);
      return;
    }

    // Fetch profiles for each message
    if (data && data.length > 0) {
      const userIds = [...new Set(data.map(m => m.user_id))];
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, name, avatar_url, level')
        .in('user_id', userIds);

      const profileMap = new Map(profiles?.map(p => [p.user_id, p]) || []);
      
      const messagesWithProfiles = data.map(msg => ({
        ...msg,
        profile: profileMap.get(msg.user_id) || { name: 'Usuário', avatar_url: null, level: 1 }
      }));

      setMessages(messagesWithProfiles);
    } else {
      setMessages([]);
    }
  }, []);

  // Send message
  const sendMessage = async (content: string, imageUrl?: string, gifUrl?: string) => {
    if (!user || !selectedChannel) return false;

    setIsSending(true);
    const { error } = await supabase
      .from('channel_messages')
      .insert({
        channel_id: selectedChannel.id,
        user_id: user.id,
        content,
        image_url: imageUrl || null,
        gif_url: gifUrl || null,
      });

    setIsSending(false);

    if (error) {
      console.error('Error sending message:', error);
      return false;
    }

    return true;
  };

  // Delete message
  const deleteMessage = async (messageId: string) => {
    const { error } = await supabase
      .from('channel_messages')
      .delete()
      .eq('id', messageId);

    if (error) {
      console.error('Error deleting message:', error);
      return false;
    }

    return true;
  };

  // Select channel and load messages
  const selectChannel = useCallback((channel: Channel) => {
    if (channel.type === 'category') return;
    setSelectedChannel(channel);
    fetchMessages(channel.id);
  }, [fetchMessages]);

  // Realtime subscription for messages
  useEffect(() => {
    if (!selectedChannel) return;

    const channel = supabase
      .channel(`messages-${selectedChannel.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'channel_messages',
          filter: `channel_id=eq.${selectedChannel.id}`,
        },
        async (payload) => {
          if (payload.eventType === 'INSERT') {
            // Fetch profile for new message
            const { data: profileData } = await supabase
              .from('profiles')
              .select('user_id, name, avatar_url, level')
              .eq('user_id', (payload.new as ChannelMessage).user_id)
              .single();

            const newMessage = {
              ...(payload.new as ChannelMessage),
              profile: profileData || { name: 'Usuário', avatar_url: null, level: 1 }
            };

            setMessages(prev => [...prev, newMessage]);
          } else if (payload.eventType === 'DELETE') {
            setMessages(prev => prev.filter(m => m.id !== payload.old.id));
          } else if (payload.eventType === 'UPDATE') {
            setMessages(prev => prev.map(m => 
              m.id === payload.new.id ? { ...m, ...payload.new } : m
            ));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedChannel]);

  // Organize channels into categories
  const organizedChannels = accessibleChannels.reduce((acc, channel) => {
    if (channel.type === 'category') {
      acc.push({
        ...channel,
        children: accessibleChannels.filter(c => c.parent_id === channel.id)
      });
    }
    return acc;
  }, [] as (Channel & { children: Channel[] })[]);

  return {
    channels: organizedChannels,
    messages,
    selectedChannel,
    selectChannel,
    sendMessage,
    deleteMessage,
    isLoading,
    isSending,
    refetchChannels: () => {},
  };
}
