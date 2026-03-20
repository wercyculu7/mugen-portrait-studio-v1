import { Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { ChannelSidebar } from './ChannelSidebar';

interface Channel {
  id: string;
  name: string;
  description: string | null;
  type: string;
  is_private: boolean;
  required_level: number;
  children?: Channel[];
}

interface MobileChannelSheetProps {
  channels: (Channel & { children: Channel[] })[];
  selectedChannelId: string | null;
  onSelectChannel: (channel: Channel) => void;
  userLevel: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function MobileChannelSheet({ 
  channels, 
  selectedChannelId, 
  onSelectChannel,
  userLevel,
  open,
  onOpenChange
}: MobileChannelSheetProps) {
  const handleSelectChannel = (channel: Channel) => {
    onSelectChannel(channel);
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden">
          <Menu className="w-5 h-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="p-0 w-72">
        <ChannelSidebar
          channels={channels}
          selectedChannelId={selectedChannelId}
          onSelectChannel={handleSelectChannel}
          userLevel={userLevel}
        />
      </SheetContent>
    </Sheet>
  );
}
