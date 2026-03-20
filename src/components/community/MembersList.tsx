import { useEffect, useState } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

interface Member {
  user_id: string;
  name: string;
  avatar_url: string | null;
  level: number;
}

interface MembersListProps {
  isVisible: boolean;
}

export function MembersList({ isVisible }: MembersListProps) {
  const [members, setMembers] = useState<Member[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!isVisible) return;

    const fetchMembers = async () => {
      setIsLoading(true);
      const { data, error } = await supabase
        .from('profiles')
        .select('user_id, name, avatar_url, level')
        .order('level', { ascending: false })
        .limit(100);

      if (error) {
        console.error('Error fetching members:', error);
      } else {
        setMembers(data || []);
      }
      setIsLoading(false);
    };

    fetchMembers();
  }, [isVisible]);

  if (!isVisible) return null;

  // Group members by role/level
  const admins = members.filter(m => m.level >= 10);
  const moderators = members.filter(m => m.level >= 7 && m.level < 10);
  const vips = members.filter(m => m.level >= 5 && m.level < 7);
  const regularMembers = members.filter(m => m.level < 5);

  const MemberGroup = ({ title, members, color }: { title: string; members: Member[]; color?: string }) => {
    if (members.length === 0) return null;
    
    return (
      <div className="mb-4">
        <h3 className={cn(
          "text-[11px] font-semibold uppercase tracking-wide mb-2 px-2",
          color || "text-muted-foreground"
        )}>
          {title} — {members.length}
        </h3>
        <div className="space-y-0.5">
          {members.map(member => (
            <button
              key={member.user_id}
              className="flex items-center gap-3 w-full px-2 py-1.5 rounded hover:bg-[#35373c] transition-colors group"
            >
              <div className="relative">
                <Avatar className="w-8 h-8">
                  <AvatarImage src={member.avatar_url || ''} />
                  <AvatarFallback className="bg-[#5865f2] text-white text-xs">
                    {member.name.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 rounded-full border-2 border-[#2b2d31]" />
              </div>
              <div className="flex-1 min-w-0 text-left">
                <p className="text-sm font-medium text-foreground/80 group-hover:text-foreground truncate">
                  {member.name}
                </p>
              </div>
              <span className={cn(
                "text-[10px] px-1.5 py-0.5 rounded font-medium",
                member.level >= 10 ? "bg-amber-500 text-white" :
                member.level >= 7 ? "bg-purple-500 text-white" :
                member.level >= 5 ? "bg-blue-500 text-white" :
                "bg-[#5865f2] text-white"
              )}>
                Nv.{member.level}
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="w-60 bg-[#2b2d31] border-l border-[#1e1f22] flex flex-col h-full">
      <ScrollArea className="flex-1 py-4 px-2">
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <div className="w-6 h-6 border-2 border-[#5865f2]/30 border-t-[#5865f2] rounded-full animate-spin" />
          </div>
        ) : (
          <>
            <MemberGroup title="Administradores" members={admins} color="text-amber-500" />
            <MemberGroup title="Moderadores" members={moderators} color="text-purple-500" />
            <MemberGroup title="VIP" members={vips} color="text-blue-500" />
            <MemberGroup title="Membros" members={regularMembers} />
          </>
        )}
      </ScrollArea>
    </div>
  );
}
