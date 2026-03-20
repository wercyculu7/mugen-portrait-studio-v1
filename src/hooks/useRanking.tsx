import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

interface RankingUser {
  id: string;
  user_id: string;
  name: string;
  avatar_url: string | null;
  xp: number;
  level: number;
  rank?: number;
}

export function useRanking(limit: number = 10) {
  const [ranking, setRanking] = useState<RankingUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchRanking = useCallback(async () => {
    setIsLoading(true);

    const { data, error } = await supabase
      .from('profiles')
      .select('id, user_id, name, avatar_url, xp, level')
      .order('xp', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('Error fetching ranking:', error);
      setIsLoading(false);
      return;
    }

    const rankedUsers = (data || []).map((user, index) => ({
      ...user,
      rank: index + 1,
    }));

    setRanking(rankedUsers);
    setIsLoading(false);
  }, [limit]);

  useEffect(() => {
    fetchRanking();
  }, [fetchRanking]);

  return {
    ranking,
    isLoading,
    refresh: fetchRanking,
  };
}
