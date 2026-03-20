import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Calculate date 30 days ago
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    console.log(`Cleaning up messages older than: ${thirtyDaysAgo.toISOString()}`);

    // Delete old messages
    const { data, error, count } = await supabase
      .from('channel_messages')
      .delete()
      .lt('created_at', thirtyDaysAgo.toISOString())
      .select('id');

    if (error) {
      console.error('Error deleting old messages:', error);
      throw error;
    }

    const deletedCount = data?.length || 0;
    console.log(`Successfully deleted ${deletedCount} messages`);

    // Also clean up old community posts if needed
    const { data: postsData, error: postsError } = await supabase
      .from('community_posts')
      .delete()
      .lt('created_at', thirtyDaysAgo.toISOString())
      .select('id');

    if (postsError) {
      console.error('Error deleting old posts:', postsError);
    }

    const deletedPostsCount = postsData?.length || 0;
    console.log(`Successfully deleted ${deletedPostsCount} old community posts`);

    return new Response(
      JSON.stringify({ 
        success: true, 
        deletedMessages: deletedCount,
        deletedPosts: deletedPostsCount,
        cutoffDate: thirtyDaysAgo.toISOString()
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    );
  } catch (error: unknown) {
    console.error('Cleanup error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ success: false, error: errorMessage }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500 
      }
    );
  }
});
