import { useState, useCallback } from 'react';
import { Loader2, ScrollText, Download, Globe, Link2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import type { MugenCharacterData } from '@/lib/mugenParser';
import { extractMovelist } from '@/lib/movelistExtractor';

export interface WebSearchDebug {
  perplexityUsed: boolean;
  perplexityError: string | null;
  perplexityMode?: 'original-origin-check' | 'full-search' | 'skipped';
  searchTermFinal?: string;
  authorUsed?: string;
  authorSource?: string;
  queriesSentPerMode?: string[];
  pageUrlLida?: string;
  webContentLength: number;
  webContentPreview?: string;
  webCitationsCount: number;
  webCitations?: string[];
  documentDomains?: string[];
  documentUrlsSent?: string[];
}

export interface MovelistResult {
  movelistDat: string;
  confidence: number;
  webSearchDebug?: WebSearchDebug;
  debug?: {
    txtFilesRead: Array<{ name: string; length: number; preview: string }>;
    extractedMovesCount: number;
    extractedSections: string[];
    fallbackReason: string;
    fallbackUsed: 'none' | 'cmd' | 'empty';
    descriptionSource: 'local' | 'internet' | 'none';
    descriptionDetails: string;
  };
}

interface MovelistPanelProps {
  charData: MugenCharacterData;
  movelistResult: MovelistResult | null;
  onGenerated: (result: MovelistResult) => void;
  displayName?: string;
  knownAs?: string;
}

export function MovelistPanel({ charData, movelistResult, onGenerated, displayName, knownAs }: MovelistPanelProps) {
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerate = useCallback(async () => {
    if (!charData) return;
    setIsGenerating(true);

    try {
      // 100% LOCAL — no Edge Function, no LLM
      const name = displayName || charData.def?.displayname || charData.def?.name || charData.folderName;
      const result = extractMovelist(charData, name, knownAs || '');
      onGenerated(result);
      toast.success('Movelist gerado com sucesso! (local, sem IA)');
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Erro ao gerar movelist');
    } finally {
      setIsGenerating(false);
    }
  }, [charData, onGenerated, displayName, knownAs]);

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
          <h3 className="font-semibold text-foreground">Movelist (Local)</h3>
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
            {movelistResult.debug && (
              <Badge variant={movelistResult.debug.fallbackUsed === 'none' ? 'default' : 'secondary'}>
                {movelistResult.debug.fallbackUsed === 'none' ? 'Lido dos TXT' : movelistResult.debug.fallbackUsed === 'cmd' ? 'Fallback CMD' : 'Sem golpes'}
              </Badge>
            )}
            <Button onClick={handleDownloadDat} size="sm" variant="outline">
              <Download className="mr-1.5 h-4 w-4" /> movelist.dat
            </Button>
            <Button onClick={handleGenerate} size="sm" variant="ghost" disabled={isGenerating}>
              {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Refazer'}
            </Button>
          </div>

          {movelistResult.debug && (
            <Card className="space-y-3 border-border bg-muted/20 p-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">Debug da leitura / descrição</p>
                <p className="text-xs text-muted-foreground">
                  TXT lidos: {movelistResult.debug.txtFilesRead.length} · golpes extraídos: {movelistResult.debug.extractedMovesCount}
                </p>
                <p className="text-xs text-muted-foreground">
                  Descrição: {movelistResult.debug.descriptionSource} · {movelistResult.debug.descriptionDetails}
                </p>
                {movelistResult.debug.extractedSections.length > 0 && (
                  <p className="text-xs text-muted-foreground">Seções: {movelistResult.debug.extractedSections.join(', ')}</p>
                )}
                {movelistResult.debug.fallbackReason && (
                  <p className="text-xs text-muted-foreground">Motivo do fallback: {movelistResult.debug.fallbackReason}</p>
                )}
              </div>

              <div className="space-y-2">
                {movelistResult.debug.txtFilesRead.length === 0 && (
                  <p className="text-xs text-muted-foreground">Nenhum arquivo .txt foi encontrado para análise.</p>
                )}
                {movelistResult.debug.txtFilesRead.map((file) => (
                  <details key={file.name} className="rounded-md border border-border bg-card p-3">
                    <summary className="cursor-pointer text-xs font-medium text-foreground">
                      {file.name} <span className="text-muted-foreground">({file.length} chars)</span>
                    </summary>
                    <pre className="mt-2 whitespace-pre-wrap break-words text-[10px] leading-relaxed text-muted-foreground">
                      {file.preview || 'Arquivo sem preview disponível.'}
                    </pre>
                  </details>
                ))}
              </div>
            </Card>
          )}

          {movelistResult.webSearchDebug && (
            <Card className="space-y-3 border-border bg-muted/20 p-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-primary" />
                  <p className="text-sm font-semibold text-foreground">Debug da busca web (Perplexity + OpenAI)</p>
                </div>
                <p className="text-xs text-muted-foreground">
                  Perplexity: {movelistResult.webSearchDebug.perplexityUsed ? '✅ Usado' : '❌ Não usado'}
                  {movelistResult.webSearchDebug.perplexityMode === 'original-origin-check' && ' · Modo: verificação de origem (originais)'}
                  {movelistResult.webSearchDebug.perplexityError && ` · ${movelistResult.webSearchDebug.perplexityMode === 'original-origin-check' ? 'Aviso' : 'Erro'}: ${movelistResult.webSearchDebug.perplexityError}`}
                </p>
              </div>

              {/* ═══ NOVO: Debug detalhado da busca ═══ */}
              <div className="space-y-1 rounded-md border border-border bg-card p-3">
                <p className="text-xs font-semibold text-foreground">🔍 Detalhes da busca</p>
                {movelistResult.webSearchDebug.searchTermFinal && (
                  <p className="text-[10px] text-muted-foreground">
                    <span className="font-medium text-foreground">Termo buscado:</span>{' '}
                    <code className="rounded bg-muted px-1">{movelistResult.webSearchDebug.searchTermFinal.slice(0, 200)}</code>
                  </p>
                )}
                <p className="text-[10px] text-muted-foreground">
                  <span className="font-medium text-foreground">Autor usado:</span>{' '}
                  {movelistResult.webSearchDebug.authorUsed || '(nenhum)'}
                  {movelistResult.webSearchDebug.authorSource && ` · Fonte: ${movelistResult.webSearchDebug.authorSource}`}
                </p>
                {movelistResult.webSearchDebug.pageUrlLida && (
                  <p className="text-[10px] text-muted-foreground">
                    <span className="font-medium text-foreground">URL da página lida:</span>{' '}
                    <a href={movelistResult.webSearchDebug.pageUrlLida} target="_blank" rel="noopener noreferrer" className="text-primary underline break-all">
                      {movelistResult.webSearchDebug.pageUrlLida}
                    </a>
                  </p>
                )}
                <p className="text-[10px] text-muted-foreground">
                  Conteúdo web: {movelistResult.webSearchDebug.webContentLength} chars · Citações: {movelistResult.webSearchDebug.webCitationsCount}
                </p>
              </div>

              {/* Queries enviadas por modo */}
              {movelistResult.webSearchDebug.queriesSentPerMode && movelistResult.webSearchDebug.queriesSentPerMode.length > 0 && (
                <details className="rounded-md border border-border bg-card p-3">
                  <summary className="cursor-pointer text-xs font-medium text-foreground">
                    🔎 Queries enviadas ({movelistResult.webSearchDebug.queriesSentPerMode.length})
                  </summary>
                  <ul className="mt-2 space-y-0.5">
                    {movelistResult.webSearchDebug.queriesSentPerMode.map((q, i) => (
                      <li key={i} className="text-[10px] text-muted-foreground break-all font-mono">{q}</li>
                    ))}
                  </ul>
                </details>
              )}

              {/* Preview do conteúdo web */}
              {movelistResult.webSearchDebug.webContentPreview && (
                <details className="rounded-md border border-border bg-card p-3">
                  <summary className="cursor-pointer text-xs font-medium text-foreground">
                    📄 Preview do conteúdo web ({movelistResult.webSearchDebug.webContentLength} chars)
                  </summary>
                  <pre className="mt-2 whitespace-pre-wrap text-[10px] text-muted-foreground max-h-40 overflow-auto">
                    {movelistResult.webSearchDebug.webContentPreview}
                  </pre>
                </details>
              )}

              {movelistResult.webSearchDebug.documentUrlsSent && movelistResult.webSearchDebug.documentUrlsSent.length > 0 && (
                <details className="rounded-md border border-border bg-card p-3">
                  <summary className="cursor-pointer text-xs font-medium text-foreground">
                    <Link2 className="mr-1 inline h-3 w-3" />
                    URLs dos arquivos enviadas ({movelistResult.webSearchDebug.documentUrlsSent.length})
                  </summary>
                  <ul className="mt-2 space-y-0.5">
                    {movelistResult.webSearchDebug.documentUrlsSent.map((url, i) => (
                      <li key={i} className="text-[10px] text-muted-foreground break-all">{url}</li>
                    ))}
                  </ul>
                </details>
              )}

              {movelistResult.webSearchDebug.webCitations && movelistResult.webSearchDebug.webCitations.length > 0 && (
                <details className="rounded-md border border-border bg-card p-3">
                  <summary className="cursor-pointer text-xs font-medium text-foreground">
                    <Globe className="mr-1 inline h-3 w-3" />
                    Citações web encontradas ({movelistResult.webSearchDebug.webCitations.length})
                  </summary>
                  <ul className="mt-2 space-y-0.5">
                    {movelistResult.webSearchDebug.webCitations.map((url, i) => (
                      <li key={i} className="text-[10px] text-muted-foreground break-all">{url}</li>
                    ))}
                  </ul>
                </details>
              )}
            </Card>
          )}

          <Card className="overflow-hidden border-border bg-card p-0">
            <div className="max-h-[62vh] overflow-auto">
              <pre className="whitespace-pre-wrap break-words p-4 font-mono text-xs leading-relaxed text-foreground">
                {movelistResult.movelistDat}
              </pre>
            </div>
          </Card>
        </div>
      )}
    </Card>
  );
}
