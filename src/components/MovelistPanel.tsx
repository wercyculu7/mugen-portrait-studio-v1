import { useState, useCallback } from 'react';
import { Loader2, ScrollText, Download, Eye, EyeOff, Globe, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { MugenCharacterData } from '@/lib/mugenParser';

interface MoveEntry {
  name: string;
  input: string;
}

export interface MovelistResult {
  movelistDat: string;
  siteData: {
    description: string;
    controls: MoveEntry[];
    basicAttacks: MoveEntry[];
    specialAttacks: MoveEntry[];
    superMoves: MoveEntry[];
    extraTechniques: MoveEntry[];
    extras: MoveEntry[];
  };
  confidence: number;
}

interface MovelistPanelProps {
  charData: MugenCharacterData;
  movelistResult: MovelistResult | null;
  onGenerated: (result: MovelistResult) => void;
}

export function MovelistPanel({ charData, movelistResult, onGenerated }: MovelistPanelProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [previewTab, setPreviewTab] = useState<string>('ingame');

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
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      onGenerated(data as MovelistResult);
      toast.success('Movelist gerada com sucesso!');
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
    const a = document.createElement('a');
    a.href = url;
    a.download = 'movelist.dat';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('movelist.dat baixado!');
  }, [movelistResult]);

  const sectionConfig = [
    { key: 'controls', emoji: '🎮', label: 'Controles' },
    { key: 'basicAttacks', emoji: '⚔️', label: 'Golpes Básicos' },
    { key: 'specialAttacks', emoji: '💥', label: 'Golpes Especiais' },
    { key: 'superMoves', emoji: '⚡', label: 'Super Moves' },
    { key: 'extraTechniques', emoji: '🔥', label: 'Técnicas Extras' },
    { key: 'extras', emoji: '⚙️', label: 'Extras' },
  ] as const;

  return (
    <Card className="p-5 space-y-4 border-primary/20 bg-muted/30">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ScrollText className="w-5 h-5 text-primary" />
          <h3 className="font-semibold text-foreground">Movelist / Comandos (IA)</h3>
        </div>
        {!movelistResult && (
          <Button onClick={handleGenerate} disabled={isGenerating || !charData?.cmd} size="sm">
            {isGenerating ? (
              <><Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Gerando...</>
            ) : (
              <><ScrollText className="w-4 h-4 mr-1.5" /> Gerar Movelist</>
            )}
          </Button>
        )}
      </div>

      {!movelistResult && !isGenerating && (
        <p className="text-sm text-muted-foreground">
          A IA vai categorizar os golpes e gerar o <code className="text-xs bg-secondary px-1 py-0.5 rounded">movelist.dat</code> (inglês, in-game) + dados pro site (português).
        </p>
      )}

      {movelistResult && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Badge variant="default">{movelistResult.confidence}% confiança</Badge>
            <Button onClick={handleDownloadDat} size="sm" variant="outline">
              <Download className="w-4 h-4 mr-1.5" /> movelist.dat
            </Button>
            <Button onClick={handleGenerate} size="sm" variant="ghost" disabled={isGenerating}>
              {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Refazer'}
            </Button>
          </div>

          <Tabs value={previewTab} onValueChange={setPreviewTab}>
            <TabsList>
              <TabsTrigger value="ingame" className="gap-1.5">
                <FileText className="w-3.5 h-3.5" /> In-Game (EN)
              </TabsTrigger>
              <TabsTrigger value="site" className="gap-1.5">
                <Globe className="w-3.5 h-3.5" /> Site (PT-BR)
              </TabsTrigger>
            </TabsList>

            <TabsContent value="ingame">
              <Card className="p-0 overflow-hidden bg-black/90 border-border/50">
                <ScrollArea className="max-h-[500px]">
                  <pre className="p-4 text-xs font-mono text-green-400 whitespace-pre-wrap leading-relaxed">
                    {movelistResult.movelistDat}
                  </pre>
                </ScrollArea>
              </Card>
            </TabsContent>

            <TabsContent value="site">
              <Card className="p-5 space-y-5">
                <p className="text-sm text-muted-foreground italic">
                  {movelistResult.siteData.description}
                </p>

                {sectionConfig.map(({ key, emoji, label }) => {
                  const moves = movelistResult.siteData[key];
                  if (!moves || moves.length === 0) return null;
                  return (
                    <div key={key} className="space-y-2">
                      <h4 className="text-sm font-semibold text-foreground">
                        {emoji} {label}
                      </h4>
                      <div className="space-y-1">
                        {moves.map((m, i) => (
                          <div key={i} className="flex justify-between items-center py-1 px-2 rounded text-sm hover:bg-muted/50">
                            <span className="text-foreground">{m.name}</span>
                            <Badge variant="secondary" className="font-mono text-xs">
                              {m.input}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      )}
    </Card>
  );
}
