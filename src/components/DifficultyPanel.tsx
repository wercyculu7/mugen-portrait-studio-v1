import { useState, useCallback } from 'react';
import { Loader2, Shield, Skull, Swords, Zap, Crown, AlertTriangle, Copy, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { MugenCharacterData } from '@/lib/mugenParser';
import { parseHitDefs, calculatePowerScore, type PowerScore, type StatsInput } from '@/lib/mugenHitdefParser';

export interface DifficultyResult {
  order: number;
  level: number;
  badge: string;
  reasoning: string;
  confidence: number;
  powerScore: PowerScore;
}

interface DifficultyPanelProps {
  charData: MugenCharacterData;
  originalFile: File | null;
  difficultyResult: DifficultyResult | null;
  onClassified: (result: DifficultyResult) => void;
  renameSlug?: string;
}

const ORDER_CONFIG: Record<number, { icon: React.ReactNode; label: string; color: string; bg: string }> = {
  1: { icon: <Shield className="w-5 h-5" />, label: 'Normal', color: 'text-green-400', bg: 'bg-green-500/10 border-green-500/30' },
  3: { icon: <Swords className="w-5 h-5" />, label: 'Semi-Boss', color: 'text-yellow-400', bg: 'bg-yellow-500/10 border-yellow-500/30' },
  4: { icon: <Crown className="w-5 h-5" />, label: 'Boss', color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/30' },
  5: { icon: <Skull className="w-5 h-5" />, label: 'Unfightable', color: 'text-purple-400', bg: 'bg-purple-500/10 border-purple-500/30' },
};

export function DifficultyPanel({ charData, originalFile, difficultyResult, onClassified, renameSlug }: DifficultyPanelProps) {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleAnalyze = useCallback(async () => {
    if (!charData?.cns || !originalFile) return;
    setIsAnalyzing(true);

    try {
      // Step 1: Parse HitDefs from ALL .st and .cns files in the ZIP
      const JSZip = (await import('jszip')).default;
      const zip = await JSZip.loadAsync(originalFile);

      let allHitDefs: ReturnType<typeof parseHitDefs> = [];

      for (const [path, entry] of Object.entries(zip.files)) {
        if (entry.dir) continue;
        const ext = path.split('.').pop()?.toLowerCase();
        if (ext === 'st' || ext === 'cns') {
          const content = await entry.async('string');
          const hitdefs = parseHitDefs(content);
          allHitDefs = allHitDefs.concat(hitdefs);
        }
      }

      const stats: StatsInput = {
        life: charData.cns.stats.life,
        power: charData.cns.stats.power,
        attack: charData.cns.stats.attack,
        defence: charData.cns.stats.defence,
      };

      // Step 2: Calculate local power score
      const powerScore = calculatePowerScore(allHitDefs, stats);

      // Step 3: Send to AI for refinement
      const { data, error } = await supabase.functions.invoke('classify-difficulty', {
        body: {
          name: charData.def?.name,
          displayname: charData.def?.displayname,
          stats,
          hitdefAnalysis: {
            ...powerScore.breakdown,
            totalScore: powerScore.totalScore,
          },
          moveCount: charData.cmd?.commands.length || 0,
          comments: charData.def?.comments?.slice(0, 10),
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const result: DifficultyResult = {
        order: data.order,
        level: data.level,
        badge: data.badge,
        reasoning: data.reasoning,
        confidence: data.confidence,
        powerScore,
      };

      onClassified(result);
      const cfg = ORDER_CONFIG[data.order] || ORDER_CONFIG[1];
      toast.success(`Order ${data.order} — ${cfg.label} (${data.badge})`);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Erro ao classificar dificuldade');
    } finally {
      setIsAnalyzing(false);
    }
  }, [charData, originalFile, onClassified]);

  const selectDefLine = difficultyResult
    ? `${renameSlug || charData.folderName}, stages/.def, ORDER=${String(difficultyResult.order).padStart(2, '0')}, includestage=1;`
    : '';

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(selectDefLine);
    setCopied(true);
    toast.success('Linha do select.def copiada!');
    setTimeout(() => setCopied(false), 2000);
  }, [selectDefLine]);

  const orderCfg = difficultyResult ? (ORDER_CONFIG[difficultyResult.order] || ORDER_CONFIG[1]) : null;

  return (
    <Card className={`p-5 space-y-4 border ${difficultyResult && orderCfg ? orderCfg.bg : 'border-border'}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-orange-400" />
          <h3 className="font-semibold text-foreground">Classificação de Dificuldade (IA)</h3>
        </div>
        {!difficultyResult && (
          <Button onClick={handleAnalyze} disabled={isAnalyzing || !originalFile} size="sm" variant="secondary">
            {isAnalyzing ? (
              <><Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Analisando HitDefs...</>
            ) : (
              <><Zap className="w-4 h-4 mr-1.5" /> Classificar Dificuldade</>
            )}
          </Button>
        )}
      </div>

      {!difficultyResult && !isAnalyzing && (
        <p className="text-sm text-muted-foreground">
          Analisa todos os HitDefs dos arquivos .st/.cns (dano, imbloqueáveis, knockdowns, pausetime) + stats para determinar o Order automaticamente.
        </p>
      )}

      {difficultyResult && orderCfg && (
        <div className="space-y-5">
          {/* Main result */}
          <div className="flex items-center gap-4">
            <div className={`flex items-center gap-2 px-4 py-3 rounded-lg border ${orderCfg.bg}`}>
              <span className={orderCfg.color}>{orderCfg.icon}</span>
              <div>
                <div className={`font-bold text-lg ${orderCfg.color}`}>Order {difficultyResult.order}</div>
                <div className="text-xs text-muted-foreground">{orderCfg.label}</div>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <Badge variant="outline" className="w-fit">Lv{difficultyResult.level} — {difficultyResult.badge}</Badge>
              <div className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">Confiança:</span>
                <Badge variant={difficultyResult.confidence >= 80 ? "default" : "secondary"}>
                  {difficultyResult.confidence}%
                </Badge>
              </div>
            </div>
          </div>

          {/* Score breakdown */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Score de Apelação</span>
              <span className="font-mono font-bold">{difficultyResult.powerScore.totalScore}/100</span>
            </div>
            <Progress value={difficultyResult.powerScore.totalScore} className="h-2" />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <MetricCard label="HitDefs" value={difficultyResult.powerScore.breakdown.hitdefCount} />
            <MetricCard label="Dano Médio" value={difficultyResult.powerScore.breakdown.avgDamage} />
            <MetricCard label="Dano Máx." value={difficultyResult.powerScore.breakdown.maxDamage} warn={difficultyResult.powerScore.breakdown.maxDamage > 200} />
            <MetricCard label="Imbloqueáveis" value={difficultyResult.powerScore.breakdown.unblockableCount} warn={difficultyResult.powerScore.breakdown.unblockableCount > 2} />
            <MetricCard label="Knockdown %" value={`${Math.round(difficultyResult.powerScore.breakdown.knockdownRatio * 100)}%`} />
            <MetricCard label="Pausetime Méd." value={`${difficultyResult.powerScore.breakdown.avgPausetime}f`} warn={difficultyResult.powerScore.breakdown.avgPausetime > 15} />
            <MetricCard label="Custom States" value={difficultyResult.powerScore.breakdown.customStateCount} warn={difficultyResult.powerScore.breakdown.customStateCount > 3} />
            <MetricCard label="Score Stats" value={`${difficultyResult.powerScore.breakdown.statsScore}/30`} />
          </div>

          {/* Select.def line */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Linha pra select.def:</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-xs bg-background border rounded-md px-3 py-2 font-mono text-foreground">
                {selectDefLine}
              </code>
              <Button size="icon" variant="ghost" onClick={handleCopy} className="shrink-0">
                {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
              </Button>
            </div>
          </div>

          <p className="text-xs text-muted-foreground italic">{difficultyResult.reasoning}</p>

          <Button onClick={handleAnalyze} variant="outline" size="sm" disabled={isAnalyzing}>
            {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Reanalisar'}
          </Button>
        </div>
      )}
    </Card>
  );
}

function MetricCard({ label, value, warn }: { label: string; value: string | number; warn?: boolean }) {
  return (
    <div className={`rounded-md border px-3 py-2 ${warn ? 'border-red-500/40 bg-red-500/5' : 'border-border'}`}>
      <div className="text-muted-foreground">{label}</div>
      <div className={`font-bold text-sm ${warn ? 'text-red-400' : 'text-foreground'}`}>{value}</div>
    </div>
  );
}
