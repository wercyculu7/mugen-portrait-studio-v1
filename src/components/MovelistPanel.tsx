import { useState, useCallback } from 'react';
import { Loader2, ScrollText, Download, Globe, FileText, Copy, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { MugenCharacterData } from '@/lib/mugenParser';

interface MoveEntry {
  name: string;
  input: string;
}

interface SiteData {
  icon?: string;
  title?: string;
  author?: string;
  releaseDate?: string;
  version?: string;
  platforms?: string[];
  officialSite?: string;
  installFolder?: string;
  selectDefEntry?: string;
  stageExample?: string;
  about?: string;
  controls?: MoveEntry[];
  basicAttacks?: MoveEntry[];
  specialAttacks?: MoveEntry[];
  superMoves?: MoveEntry[];
  extraTechniques?: MoveEntry[];
  hyperMovesLevel1?: MoveEntry[];
  hyperMovesLevel2?: MoveEntry[];
  hyperMovesLevel3?: MoveEntry[];
  exMotionsAndCounters?: string[];
  extras?: string[] | MoveEntry[];
  palettes?: string[];
  updates?: string[];
  trivia?: string[];
  thanksMessage?: string;
  footer?: string;
  description?: string;
  html?: string;
  sourceLinks?: string[];
}

export interface MovelistResult {
  movelistDat: string;
  siteData: SiteData;
  confidence: number;
}

interface MovelistPanelProps {
  charData: MugenCharacterData;
  movelistResult: MovelistResult | null;
  onGenerated: (result: MovelistResult) => void;
}

function renderMoveSection(title: string, moves?: MoveEntry[]) {
  if (!moves || moves.length === 0) return null;

  return (
    <div className="space-y-2">
      <h4 className="text-sm font-semibold text-foreground">{title}</h4>
      <div className="space-y-1">
        {moves.map((move, index) => (
          <div key={`${title}-${index}`} className="flex items-center justify-between gap-3 rounded-md border border-border bg-card px-3 py-2 text-sm">
            <span className="text-foreground">{move.name}</span>
            <Badge variant="secondary" className="font-mono text-xs">
              {move.input}
            </Badge>
          </div>
        ))}
      </div>
    </div>
  );
}

function renderStringSection(title: string, items?: string[]) {
  if (!items || items.length === 0) return null;

  return (
    <div className="space-y-2">
      <h4 className="text-sm font-semibold text-foreground">{title}</h4>
      <ul className="space-y-1 text-sm text-foreground">
        {items.map((item, index) => (
          <li key={`${title}-${index}`} className="rounded-md border border-border bg-card px-3 py-2">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MovelistPanel({ charData, movelistResult, onGenerated }: MovelistPanelProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [previewTab, setPreviewTab] = useState<string>('movelist');
  const [copiedHtml, setCopiedHtml] = useState(false);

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
      toast.success('Movelist e ficha HTML do site gerados com sucesso!');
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

  const handleCopyHtml = useCallback(async () => {
    const html = movelistResult?.siteData?.html;
    if (!html) return;

    await navigator.clipboard.writeText(html);
    setCopiedHtml(true);
    toast.success('HTML da ficha do site copiado!');
    window.setTimeout(() => setCopiedHtml(false), 2000);
  }, [movelistResult]);

  const siteData = movelistResult?.siteData;
  const richHtml = siteData?.html?.trim();
  const normalizedExtras = Array.isArray(siteData?.extras)
    ? siteData.extras.map((item) => (typeof item === 'string' ? item : `${item.name}${item.input ? ` — ${item.input}` : ''}`))
    : [];

  return (
    <Card className="space-y-4 border-primary/20 bg-muted/30 p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ScrollText className="h-5 w-5 text-primary" />
          <h3 className="font-semibold text-foreground">Movelist + ficha HTML do site (IA)</h3>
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
          Gera dois conteúdos separados: o <code className="rounded bg-secondary px-1 py-0.5 text-xs">movelist.dat</code> do jogo e a ficha HTML completa do site em PT-BR.
        </p>
      )}

      {movelistResult && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">{movelistResult.confidence}% confiança</Badge>
            <Button onClick={handleDownloadDat} size="sm" variant="outline">
              <Download className="mr-1.5 h-4 w-4" /> movelist.dat
            </Button>
            {richHtml && (
              <Button onClick={handleCopyHtml} size="sm" variant="outline">
                {copiedHtml ? <Check className="mr-1.5 h-4 w-4" /> : <Copy className="mr-1.5 h-4 w-4" />}
                Copiar HTML
              </Button>
            )}
            <Button onClick={handleGenerate} size="sm" variant="ghost" disabled={isGenerating}>
              {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Refazer'}
            </Button>
          </div>

          <Tabs value={previewTab} onValueChange={setPreviewTab}>
            <TabsList>
              <TabsTrigger value="movelist" className="gap-1.5">
                <FileText className="h-3.5 w-3.5" /> Movelist do jogo
              </TabsTrigger>
              <TabsTrigger value="site" className="gap-1.5">
                <Globe className="h-3.5 w-3.5" /> Ficha HTML do site
              </TabsTrigger>
            </TabsList>

            <TabsContent value="movelist">
              <Card className="overflow-hidden border-border bg-card p-0">
                <div className="max-h-[62vh] overflow-auto">
                  <pre className="min-w-max whitespace-pre p-4 font-mono text-xs leading-relaxed text-foreground">
                    {movelistResult.movelistDat}
                  </pre>
                </div>
              </Card>
            </TabsContent>

            <TabsContent value="site">
              <Card className="space-y-5 p-5">
                {siteData?.sourceLinks && siteData.sourceLinks.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-foreground">Links encontrados</h4>
                    <div className="space-y-1 text-sm">
                      {siteData.sourceLinks.map((link, index) => (
                        <a key={`${link}-${index}`} href={link} target="_blank" rel="noreferrer" className="block break-all text-primary underline">
                          {link}
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {richHtml ? (
                  <>
                    <div className="space-y-2">
                      <h4 className="text-sm font-semibold text-foreground">Prévia renderizada</h4>
                      <div className="max-h-[40vh] overflow-auto rounded-md border border-border bg-card p-4 pr-3 text-sm leading-7 text-foreground [&_a]:text-primary [&_a]:underline [&_strong]:font-semibold" dangerouslySetInnerHTML={{ __html: richHtml }} />
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-sm font-semibold text-foreground">HTML bruto da ficha</h4>
                      <div className="max-h-[32vh] overflow-auto rounded-md border border-border bg-card p-0">
                        <pre className="whitespace-pre-wrap break-words p-4 font-mono text-xs leading-relaxed text-foreground">
                          {richHtml}
                        </pre>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-5">
                    {siteData?.title && (
                      <div className="space-y-1">
                        <h4 className="text-base font-semibold text-foreground">
                          {siteData.icon ? `${siteData.icon} ` : ''}
                          {siteData.title}
                        </h4>
                        {siteData.description && <p className="text-sm italic text-muted-foreground">{siteData.description}</p>}
                        {siteData.about && <p className="text-sm text-foreground">{siteData.about}</p>}
                      </div>
                    )}

                    {renderMoveSection('🕹️ Controles', siteData?.controls)}
                    {renderMoveSection('⚔️ Golpes Especiais', siteData?.specialAttacks || siteData?.basicAttacks)}
                    {renderMoveSection('💥 Hypers (Nível 1)', siteData?.hyperMovesLevel1)}
                    {renderMoveSection('⚡ Hypers (Nível 2)', siteData?.hyperMovesLevel2)}
                    {renderMoveSection('🚀 Hypers (Nível 3)', siteData?.hyperMovesLevel3 || siteData?.superMoves)}
                    {renderStringSection('🔁 EX Motions e Counters', siteData?.exMotionsAndCounters)}
                    {renderStringSection('👟 Extras', normalizedExtras)}
                    {renderStringSection('🎨 Paletas de Cores', siteData?.palettes)}
                    {renderStringSection('✅ Atualizações e Melhorias', siteData?.updates)}
                    {renderStringSection('🧪 Curiosidades Técnicas', siteData?.trivia)}
                  </div>
                )}
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      )}
    </Card>
  );
}
