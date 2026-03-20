-- Create community channels table (categories and channels)
CREATE TABLE public.community_channels (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  type TEXT NOT NULL DEFAULT 'text', -- 'text', 'voice', 'category'
  parent_id UUID REFERENCES public.community_channels(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  is_private BOOLEAN NOT NULL DEFAULT false,
  required_level INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create channel messages table
CREATE TABLE public.channel_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  channel_id UUID NOT NULL REFERENCES public.community_channels(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  content TEXT NOT NULL,
  image_url TEXT,
  gif_url TEXT,
  reply_to_id UUID REFERENCES public.channel_messages(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.community_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_messages ENABLE ROW LEVEL SECURITY;

-- RLS policies for channels
CREATE POLICY "Anyone can view public channels" 
ON public.community_channels 
FOR SELECT 
USING (is_private = false OR EXISTS (
  SELECT 1 FROM profiles WHERE user_id = auth.uid() AND level >= community_channels.required_level
));

CREATE POLICY "Admins can manage channels" 
ON public.community_channels 
FOR ALL 
USING (has_role(auth.uid(), 'admin'::app_role));

-- RLS policies for messages
CREATE POLICY "Users can view messages in accessible channels" 
ON public.channel_messages 
FOR SELECT 
USING (EXISTS (
  SELECT 1 FROM community_channels c 
  WHERE c.id = channel_messages.channel_id 
  AND (c.is_private = false OR EXISTS (
    SELECT 1 FROM profiles WHERE user_id = auth.uid() AND level >= c.required_level
  ))
));

CREATE POLICY "Users can send messages" 
ON public.channel_messages 
FOR INSERT 
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can edit their messages" 
ON public.channel_messages 
FOR UPDATE 
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their messages" 
ON public.channel_messages 
FOR DELETE 
USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'::app_role));

-- Create index for faster queries
CREATE INDEX idx_channel_messages_channel_id ON public.channel_messages(channel_id);
CREATE INDEX idx_channel_messages_created_at ON public.channel_messages(created_at);
CREATE INDEX idx_community_channels_parent_id ON public.community_channels(parent_id);

-- Enable realtime for messages
ALTER PUBLICATION supabase_realtime ADD TABLE public.channel_messages;

-- Function to auto-delete messages older than 30 days
CREATE OR REPLACE FUNCTION public.cleanup_old_messages()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Delete messages older than 30 days
  DELETE FROM public.channel_messages 
  WHERE created_at < NOW() - INTERVAL '30 days';
  
  -- Also clean up old images from storage if needed (logged for manual cleanup)
  RAISE NOTICE 'Cleanup completed at %', NOW();
END;
$$;

-- Insert default channels
INSERT INTO public.community_channels (name, description, type, position) VALUES
('BEM-VINDO', NULL, 'category', 0),
('GERAL', NULL, 'category', 1),
('ÁREA PREMIUM', NULL, 'category', 2);

-- Get the category IDs and insert child channels
INSERT INTO public.community_channels (name, description, type, parent_id, position)
SELECT '📜 regras', 'Regras da comunidade', 'text', id, 0
FROM public.community_channels WHERE name = 'BEM-VINDO' AND type = 'category';

INSERT INTO public.community_channels (name, description, type, parent_id, position)
SELECT '📢 avisos', 'Avisos importantes', 'text', id, 1
FROM public.community_channels WHERE name = 'BEM-VINDO' AND type = 'category';

INSERT INTO public.community_channels (name, description, type, parent_id, position)
SELECT '💬 chat-geral', 'Conversa livre', 'text', id, 0
FROM public.community_channels WHERE name = 'GERAL' AND type = 'category';

INSERT INTO public.community_channels (name, description, type, parent_id, position)
SELECT '🎯 dúvidas', 'Tire suas dúvidas', 'text', id, 1
FROM public.community_channels WHERE name = 'GERAL' AND type = 'category';

INSERT INTO public.community_channels (name, description, type, parent_id, position, is_private, required_level)
SELECT '⭐ sala-vip', 'Sala exclusiva para membros VIP', 'text', id, 0, true, 3
FROM public.community_channels WHERE name = 'ÁREA PREMIUM' AND type = 'category';

INSERT INTO public.community_channels (name, description, type, parent_id, position, is_private, required_level)
SELECT '🎙️ voz-premium', 'Canal de voz premium', 'voice', id, 1, true, 5
FROM public.community_channels WHERE name = 'ÁREA PREMIUM' AND type = 'category';