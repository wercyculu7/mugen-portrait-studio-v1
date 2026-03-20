import { useState, useMemo } from 'react';
import { Smile, Clock, Star, Search } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';

// Standard emoji categories
const EMOJI_CATEGORIES = {
  frequent: {
    name: 'Usados com frequência',
    icon: Clock,
    emojis: [] as string[],
  },
  estrategista: {
    name: 'Estrategista Digital',
    icon: Star,
    emojis: ['🚀', '💎', '🏆', '⭐', '🔥', '💪', '🎯', '📈', '💰', '🌟', '👑', '✨'],
  },
  smileys: {
    name: 'Smileys & Pessoas',
    icon: Smile,
    emojis: [
      '😀', '😃', '😄', '😁', '😅', '😂', '🤣', '😊', '😇', '🙂', '🙃', '😉',
      '😌', '😍', '🥰', '😘', '😗', '😙', '😚', '😋', '😛', '😜', '🤪', '😝',
      '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '🤨', '😐', '😑', '😶', '😏', '😒',
      '🙄', '😬', '😮', '🤯', '😴', '🥳', '🤠', '😎', '🤓', '🧐', '😕', '😟',
      '🙁', '☹️', '😮', '😯', '😲', '😳', '🥺', '😦', '😧', '😨', '😰', '😥',
      '😢', '😭', '😱', '😖', '😣', '😞', '😓', '😩', '😫', '🥱', '😤', '😡',
      '😠', '🤬', '😈', '👿', '💀', '☠️', '💩', '🤡', '👹', '👺', '👻', '👽',
    ],
  },
  gestures: {
    name: 'Gestos & Corpo',
    icon: Smile,
    emojis: [
      '👋', '🤚', '🖐️', '✋', '🖖', '👌', '🤌', '🤏', '✌️', '🤞', '🤟', '🤘',
      '🤙', '👈', '👉', '👆', '🖕', '👇', '☝️', '👍', '👎', '✊', '👊', '🤛',
      '🤜', '👏', '🙌', '👐', '🤲', '🤝', '🙏', '✍️', '💅', '🤳', '💪', '🦾',
    ],
  },
  objects: {
    name: 'Objetos',
    icon: Smile,
    emojis: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❤️‍🔥', '❤️‍🩹',
      '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟', '☮️', '✝️', '☪️', '🕉️',
      '☸️', '✡️', '🔯', '🕎', '☯️', '☦️', '🛐', '⛎', '♈', '♉', '♊', '♋',
      '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓', '🆔', '⚛️', '🉑', '☢️',
    ],
  },
  nature: {
    name: 'Animais & Natureza',
    icon: Smile,
    emojis: [
      '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐻‍❄️', '🐨', '🐯', '🦁',
      '🐮', '🐷', '🐸', '🐵', '🙈', '🙉', '🙊', '🐒', '🐔', '🐧', '🐦', '🐤',
      '🦆', '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🐛', '🦋', '🐌',
    ],
  },
};

const STORAGE_KEY = 'emoji-frequently-used';

interface EmojiPickerProps {
  onEmojiSelect: (emoji: string) => void;
  trigger?: React.ReactNode;
}

export function EmojiPicker({ onEmojiSelect, trigger }: EmojiPickerProps) {
  const [open, setOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<keyof typeof EMOJI_CATEGORIES>('smileys');
  const [searchQuery, setSearchQuery] = useState('');

  // Load frequently used emojis from localStorage
  const frequentEmojis = useMemo(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as { emoji: string; count: number }[];
        return parsed.sort((a, b) => b.count - a.count).slice(0, 24).map(e => e.emoji);
      }
    } catch (e) {
      console.error('Error loading frequent emojis:', e);
    }
    return [];
  }, [open]); // Re-check when popover opens

  const saveFrequentEmoji = (emoji: string) => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      let emojis: { emoji: string; count: number }[] = [];
      
      if (stored) {
        emojis = JSON.parse(stored);
      }

      const existing = emojis.find(e => e.emoji === emoji);
      if (existing) {
        existing.count++;
      } else {
        emojis.push({ emoji, count: 1 });
      }

      // Keep only top 50
      emojis = emojis.sort((a, b) => b.count - a.count).slice(0, 50);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(emojis));
    } catch (e) {
      console.error('Error saving frequent emoji:', e);
    }
  };

  const handleEmojiClick = (emoji: string) => {
    saveFrequentEmoji(emoji);
    onEmojiSelect(emoji);
    setOpen(false);
  };

  const categories = useMemo(() => {
    const cats = { ...EMOJI_CATEGORIES };
    cats.frequent.emojis = frequentEmojis;
    return cats;
  }, [frequentEmojis]);

  const filteredEmojis = useMemo(() => {
    if (!searchQuery) return null;
    
    const allEmojis: string[] = [];
    Object.values(EMOJI_CATEGORIES).forEach(cat => {
      allEmojis.push(...cat.emojis);
    });
    
    // For now, just return all since we can't really search emoji names without a library
    return allEmojis;
  }, [searchQuery]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {trigger || (
          <button className="p-2 hover:text-foreground text-muted-foreground transition-colors">
            <Smile className="w-5 h-5" />
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent 
        className="w-[352px] p-0 bg-[#2b2d31] border-[#1e1f22] shadow-xl" 
        side="top" 
        align="end"
        sideOffset={8}
      >
        {/* Search */}
        <div className="p-3 border-b border-[#1e1f22]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Pesquisar emoji"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#1e1f22] border-0 rounded-md py-1.5 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-[#5865f2]"
            />
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-1 px-2 py-1.5 border-b border-[#1e1f22] overflow-x-auto scrollbar-none">
          {Object.entries(categories).map(([key, cat]) => {
            if (key === 'frequent' && cat.emojis.length === 0) return null;
            const Icon = cat.icon;
            return (
              <button
                key={key}
                onClick={() => setActiveCategory(key as keyof typeof EMOJI_CATEGORIES)}
                className={cn(
                  "p-2 rounded transition-colors flex-shrink-0",
                  activeCategory === key 
                    ? "bg-[#404249] text-foreground" 
                    : "text-muted-foreground hover:bg-[#35373c] hover:text-foreground"
                )}
                title={cat.name}
              >
                <Icon className="w-5 h-5" />
              </button>
            );
          })}
        </div>

        {/* Emojis Grid */}
        <ScrollArea className="h-[280px]">
          <div className="p-2">
            {/* Category Name */}
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2 px-1">
              {filteredEmojis ? 'Resultados' : categories[activeCategory].name}
            </p>

            {/* Emojis */}
            <div className="grid grid-cols-8 gap-0.5">
              {(filteredEmojis || categories[activeCategory].emojis).map((emoji, i) => (
                <button
                  key={`${emoji}-${i}`}
                  onClick={() => handleEmojiClick(emoji)}
                  className="w-9 h-9 flex items-center justify-center text-2xl hover:bg-[#404249] rounded transition-colors"
                >
                  {emoji}
                </button>
              ))}
            </div>

            {!filteredEmojis && activeCategory === 'frequent' && categories.frequent.emojis.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-8">
                Os emojis que você usar aparecerão aqui
              </p>
            )}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
