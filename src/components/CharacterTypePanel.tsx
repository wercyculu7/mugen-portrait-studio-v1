import { useState, useCallback } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { MugenCharacterData } from '@/lib/mugenParser';

import iconFire from '@/assets/icons/type-fire.png';
import iconIce from '@/assets/icons/type-ice.png';
import iconThunder from '@/assets/icons/type-thunder.png';
import iconWind from '@/assets/icons/type-wind.png';
import iconAqua from '@/assets/icons/type-aqua.png';
import iconDark from '@/assets/icons/type-dark.png';
import iconLight from '@/assets/icons/type-light.png';
import iconNecro from '@/assets/icons/type-necro.png';
import iconBlade from '@/assets/icons/type-blade.png';
import iconGunner from '@/assets/icons/type-gunner.png';
import iconBrawler from '@/assets/icons/type-brawler.png';
import iconPsycho from '@/assets/icons/type-psycho.png';
import iconSpeed from '@/assets/icons/type-speed.png';
import iconGuard from '@/assets/icons/type-guard.png';
import iconChaos from '@/assets/icons/type-chaos.png';

export interface ClassifyResult {
  primaryType: string;
  secondaryType: string | null;
  confidence: number;
  reasoning: string;
}

interface CharacterTypePanelProps {
  charData: MugenCharacterData;
  classifyResult: ClassifyResult | null;
  onClassified: (result: ClassifyResult) => void;
}

const TYPE_MAP: Record<string, { icon: string; label: string; color: string }> = {
  fire:    { icon: iconFire,    label: 'Fire',    color: '#FF4500' },
  ice:     { icon: iconIce,     label: 'Ice',     color: '#00BFFF' },
  thunder: { icon: iconThunder, label: 'Thunder', color: '#FFD700' },
  wind:    { icon: iconWind,    label: 'Wind',    color: '#90EE90' },
  aqua:    { icon: iconAqua,    label: 'Aqua',    color: '#1E90FF' },
  dark:    { icon: iconDark,    label: 'Dark',    color: '#8B00FF' },
  light:   { icon: iconLight,   label: 'Light',   color: '#FFFACD' },
  necro:   { icon: iconNecro,   label: 'Necro',   color: '#9B59B6' },
  blade:   { icon: iconBlade,   label: 'Blade',   color: '#C0C0C0' },
  gunner:  { icon: iconGunner,  label: 'Gunner',  color: '#FF6347' },
  brawler: { icon: iconBrawler, label: 'Brawler', color: '#FF8C00' },
  psycho:  { icon: iconPsycho,  label: 'Psycho',  color: '#DA70D6' },
  speed:   { icon: iconSpeed,   label: 'Speed',   color: '#00FF7F' },
  guard:   { icon: iconGuard,   label: 'Guard',   color: '#4682B4' },
  chaos:   { icon: iconChaos,   label: 'Chaos',   color: '#FF00AC' },
};

export function CharacterTypePanel({ charData, classifyResult, onClassified }: CharacterTypePanelProps) {
  const [isClassifying, setIsClassifying] = useState(false);

  const handleClassify = useCallback(async () => {
    if (!charData?.def) return;
    setIsClassifying(true);
    try {
      const moveNames = charData.cmd?.commands.map(c => c.name) || [];
      const { data, error } = await supabase.functions.invoke('classify-character', {
        body: {
          name: charData.def.name,
          displayname: charData.def.displayname,
          author: charData.def.author,
          folderName: charData.folderName,
          comments: charData.def.comments,
          moveNames,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      onClassified(data as ClassifyResult);
      const primary = TYPE_MAP[data.primaryType];
      const secondary = data.secondaryType ? TYPE_MAP[data.secondaryType] : null;
      toast.success(`Tipo: ${primary?.emoji} ${primary?.label}${secondary ? ` + ${secondary.emoji} ${secondary.label}` : ''}`);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Erro ao classificar tipo');
    } finally {
      setIsClassifying(false);
    }
  }, [charData, onClassified]);

  const renderTypeBadge = (typeId: string) => {
    const t = TYPE_MAP[typeId];
    if (!t) return null;
    return (
      <div
        className="flex items-center gap-2 px-3 py-2 rounded-lg border"
        style={{ borderColor: t.color, backgroundColor: `${t.color}15` }}
      >
        <img src={t.icon} alt={t.label} className="w-6 h-6 object-contain" />
        <span className="font-bold text-sm" style={{ color: t.color }}>{t.label}</span>
      </div>
    );
  };

  return (
    <Card className="p-5 space-y-4 border-accent/30 bg-accent/5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-accent" />
          <h3 className="font-semibold text-foreground">Classificação de Tipo (IA)</h3>
        </div>
        {!classifyResult && (
          <Button onClick={handleClassify} disabled={isClassifying} size="sm" variant="secondary">
            {isClassifying ? (
              <><Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Classificando...</>
            ) : (
              <><Sparkles className="w-4 h-4 mr-1.5" /> Classificar Tipo</>
            )}
          </Button>
        )}
      </div>

      {!classifyResult && !isClassifying && (
        <p className="text-sm text-muted-foreground">
          A IA vai analisar os golpes e metadados do personagem para determinar o tipo elemental/combate.
        </p>
      )}

      {classifyResult && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-sm text-muted-foreground">Tipo:</span>
            {renderTypeBadge(classifyResult.primaryType)}
            {classifyResult.secondaryType && (
              <>
                <span className="text-muted-foreground text-xs">+</span>
                {renderTypeBadge(classifyResult.secondaryType)}
              </>
            )}
          </div>

          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Confiança:</span>
            <Badge variant={classifyResult.confidence >= 80 ? "default" : "secondary"}>
              {classifyResult.confidence}%
            </Badge>
          </div>

          <p className="text-xs text-muted-foreground italic">
            {classifyResult.reasoning}
          </p>

          <Button onClick={handleClassify} variant="outline" size="sm" disabled={isClassifying}>
            {isClassifying ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Reclassificar'}
          </Button>
        </div>
      )}
    </Card>
  );
}

export { TYPE_MAP };
