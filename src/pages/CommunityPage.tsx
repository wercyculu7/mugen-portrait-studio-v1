import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Header } from '@/components/Header';
import { Sidebar } from '@/components/Sidebar';
import { ChannelSidebar } from '@/components/community/ChannelSidebar';
import { ChatArea } from '@/components/community/ChatArea';
import { MobileChannelSheet } from '@/components/community/MobileChannelSheet';
import { useCommunityChannels } from '@/hooks/useCommunityChannels';

export default function CommunityPage() {
  const navigate = useNavigate();
  const { user, profile, isAuthenticated, isLoading } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mobileChannelSheetOpen, setMobileChannelSheetOpen] = useState(false);
  
  const {
    channels,
    selectedChannel,
    selectChannel,
    messages,
    sendMessage,
    deleteMessage,
    isSending,
  } = useCommunityChannels();

  const userLevel = profile?.level || 1;

  // Auth redirect disabled for now

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header 
        onMenuClick={() => setSidebarOpen(true)} 
        overallProgress={0}
        extraButton={
          <MobileChannelSheet
            channels={channels}
            selectedChannelId={selectedChannel?.id || null}
            onSelectChannel={selectChannel}
            userLevel={userLevel}
            open={mobileChannelSheetOpen}
            onOpenChange={setMobileChannelSheetOpen}
          />
        }
      />
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeTab="community"
        onTabChange={() => {}}
      />

      <div className="flex-1 flex pt-16">
        {/* Channel Sidebar - Desktop */}
        <div className="hidden md:flex h-[calc(100vh-4rem)]">
          <ChannelSidebar
            channels={channels}
            selectedChannelId={selectedChannel?.id || null}
            onSelectChannel={selectChannel}
            userLevel={userLevel}
            userName={profile?.name || 'Usuário'}
            userAvatar={profile?.avatar_url}
            userStatus={`Nível ${userLevel}`}
          />
        </div>

        {/* Chat Area */}
        <div className="flex-1 flex flex-col">
          <ChatArea
            channel={selectedChannel}
            messages={messages}
            onSendMessage={sendMessage}
            onDeleteMessage={deleteMessage}
            isSending={isSending}
          />
        </div>
      </div>
    </div>
  );
}
