import { useState, useCallback } from 'react';
import { Loader2, ScrollText, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { MugenCharacterData } from '@/lib/mugenParser';

export interface MovelistResult {
  movelistDat: string;
  confidence: number;
}

interface MovelistPanelProps {
  charData: MugenCharacterData;
  movelistResult: MovelistResult | null;
  onGenerated: (result: MovelistResult) => void;
}

export function MovelistPanel({ charData, movelistResult, onGenerated }: MovelistPanelProps) {
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerate = useCallback(async () => {
    if (!charData?.cmd) return;
    setIsGenerating(true);

    try {
      const { data, error } = await supabase.functions.invoke('generate-movelist', {
        body: {
          name: charData.def?.name,
          displayname: charData.def?.displayname,
          author: charData.def?.author,
          folderName: charData.folderName,
          comments: charData.def?.comments,
          commands: charData.cmd.commands,
          versiondate: charData.def?.versiondate,
          documentationFiles: charData.documentationFiles,
          defFields: charData.def?.allFields,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      onGenerated(data as MovelistResult);
      toast.success('Movelist gerado com sucesso!');
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Erro ao gerar movelist');
    } finally {
      setIsGenerating(false);
    }
  }, [charData, onGenerated]);

  const handleDownloadDat = useCallback(() => {
    if (!movelistResult) return;
    const blob = new Blob([movelistResult.movelistDat], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'movelist.dat';
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success('movelist.dat baixado!');
  }, [movelistResult]);

  return (
    <Card className="space-y-4 border-primary/20 bg-muted/30 p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ScrollText className="h-5 w-5 text-primary" />
          <h3 className="font-semibold text-foreground">Movelist (IA)</h3>
        </div>
        {!movelistResult && (
          <Button onClick={handleGenerate} disabled={isGenerating || !charData?.cmd} size="sm">
            {isGenerating ? (
              <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Gerando...</>
            ) : (
              <><ScrollText className="mr-1.5 h-4 w-4" /> Gerar agora</>
            )}
          </Button>
        )}
      </div>

      {!movelistResult && !isGenerating && (
        <p className="text-sm text-muted-foreground">
          Gera o <code className="rounded bg-secondary px-1 py-0.5 text-xs">movelist.dat</code> usando os nomes REAIS dos golpes da documentação. Nunca inventa nomes.
        </p>
      )}

      {movelistResult && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">{movelistResult.confidence}% confiança</Badge>
            <Button onClick={handleDownloadDat} size="sm" variant="outline">
              <Download className="mr-1.5 h-4 w-4" /> movelist.dat
            </Button>
            <Button onClick={handleGenerate} size="sm" variant="ghost" disabled={isGenerating}>
              {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Refazer'}
            </Button>
          </div>

          <Card className="overflow-hidden border-border bg-card p-0">
            <div className="max-h-[62vh] overflow-auto">
              <pre className="min-w-max whitespace-pre p-4 font-mono text-xs leading-relaxed text-foreground">
                {movelistResult.movelistDat}
              </pre>
            </div>
          </Card>
        </div>
      )}
    </Card>
  );
}
