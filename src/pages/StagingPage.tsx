import { useState, useCallback, useRef, useEffect } from 'react';
import { MugenLayout } from '@/components/MugenLayout';
import { useStagingContext } from '@/contexts/StagingContext';
import { type StagingCharacter, type StagingStatus, type CharacterName, buildFinalName } from '@/types/staging';
import {
  Upload, Search, Check, AlertTriangle, Clock, Filter, FileText, Trash2,
  ChevronUp, ChevronDown, Loader2, Shield, Heart, Zap, Swords, Flame,
  Snowflake, Wind, Droplets, Moon, Sun, Skull, Brain, Sparkles, Eye,
  Wand2, Download, ScrollText, Terminal, X, ExternalLink
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { CharacterTypePanel, type ClassifyResult } from '@/components/CharacterTypePanel';
import { MovelistPanel, type MovelistResult } from '@/components/MovelistPanel';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription
} from '@/components/ui/dialog';

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Progress } from '@/components/ui/progress';

function ClearButton({ onClear }: { onClear: () => void }) {
  const [confirmed, setConfirmed] = useState(false);
  const [countdown, setCountdown] = useState(3);

  useEffect(() => {
    if (!confirmed) return;
    if (countdown <= 0) {
      onClear();
      setConfirmed(false);
      setCountdown(3);
      return;
    }
    const t = setTimeout(() => setCountdown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [confirmed, countdown, onClear]);

  if (confirmed) {
    return (
      <div className="flex items-center gap-2">
        <Progress value={((3 - countdown) / 3) * 100} className="w-20 h-2" />
        <span className="text-xs text-destructive font-medium">Limpando em {countdown}s...</span>
        <Button size="sm" variant="outline" onClick={() => { setConfirmed(false); setCountdown(3); }}>
          <X className="w-3 h-3 mr-1" /> Cancelar
        </Button>
      </div>
    );
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="destructive" size="sm">
          <Trash2 className="w-3.5 h-3.5 mr-1" /> Limpar
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Tem certeza que deseja limpar?</AlertDialogTitle>
          <AlertDialogDescription>
            Todos os personagens e dados de IA serão apagados. Essa ação não pode ser desfeita.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={() => setConfirmed(true)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            Limpar tudo
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const powerIcons: Record<string, any> = {
  'Fogo': Flame, 'Gelo': Snowflake, 'Vento': Wind, 'Água': Droplets,
  'Trevas': Moon, 'Luz': Sun, 'Veneno': Skull, 'Psíquico': Brain,
  'Ki/Energia': Sparkles, 'Eletricidade': Zap,
};

const classificationColors: Record<string, string> = {
  normal: 'bg-green-500/20 text-green-400 border-green-500/30',
  hard: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  extreme: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  god: 'bg-red-500/20 text-red-400 border-red-500/30',
};

const statusIcons: Record<StagingStatus, any> = {
  pendente: Clock, aprovado: Check, ajustar: AlertTriangle,
};

const statusColors: Record<StagingStatus, string> = {
  pendente: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  aprovado: 'bg-green-500/20 text-green-400 border-green-500/30',
  ajustar: 'bg-red-500/20 text-red-400 border-red-500/30',
};

function StagingPageContent() {
  const ctx = useStagingContext();
  const [filter, setFilter] = useState<StagingStatus | 'todos'>('todos');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [parentFolder, setParentFolder] = useState('originais');
  const [dragOver, setDragOver] = useState(false);
  const [logCharId, setLogCharId] = useState<string | null>(null);
  const [editPanelTab, setEditPanelTab] = useState('edit');
  const [originPopupCharId, setOriginPopupCharId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Listen for custom event from CharacterEditPanel to open origin popup
  useEffect(() => {
    const handler = (e: Event) => {
      const charId = (e as CustomEvent).detail;
      if (charId) setOriginPopupCharId(charId);
    };
    window.addEventListener('open-origin-popup', handler);
    return () => window.removeEventListener('open-origin-popup', handler);
  }, []);

  const filteredChars = ctx.getFilteredCharacters(filter);
  const selectedChar = selectedId ? ctx.characters.find(c => c.id === selectedId) : null;

  const handleFiles = useCallback(async (files: FileList | File[]) => {
    const zipFiles = Array.from(files).filter(f => f.name.endsWith('.zip'));
    if (zipFiles.length === 0) {
      toast.error('Nenhum arquivo ZIP encontrado');
      return;
    }
    await ctx.addCharactersFromFiles(zipFiles, parentFolder);
  }, [ctx, parentFolder]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files: File[] = [];
    const items = e.dataTransfer.items;
    if (items) {
      for (let i = 0; i < items.length; i++) {
        const file = items[i].getAsFile();
        if (file) files.push(file);
      }
    } else {
      for (let i = 0; i < e.dataTransfer.files.length; i++) {
        files.push(e.dataTransfer.files[i]);
      }
    }
    handleFiles(files);
  }, [handleFiles]);

  const handleApply = useCallback(() => {
    const { valid, errors } = ctx.validateBeforeApply();
    if (!valid) {
      errors.forEach(e => toast.error(e));
      return;
    }
    toast.success('Todos os personagens validados! Pronto para aplicar.');
  }, [ctx]);

  return (
    <MugenLayout>
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-foreground">Staging — Pré-Processamento</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Analise personagens antes de qualquer alteração. Nenhum arquivo é modificado até você aplicar.
          </p>
        </div>

        {/* Upload Zone */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-4">
            <div className="flex-1">
              <label className="text-xs text-muted-foreground mb-1 block">Nome da pasta de origem</label>
              <Input
                value={parentFolder}
                onChange={e => setParentFolder(e.target.value)}
                placeholder="Ex: originais"
                className="h-9 text-sm"
              />
            </div>
            <div className="pt-5">
              <Button
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={ctx.isProcessing}
              >
                {ctx.isProcessing ? (
                  <><Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Processando...</>
                ) : (
                  <><Upload className="w-4 h-4 mr-1.5" /> Selecionar ZIPs</>
                )}
              </Button>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".zip"
            multiple
            className="hidden"
            onChange={e => e.target.files && handleFiles(e.target.files)}
          />

          <div
            onDragOver={e => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer
              ${dragOver ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}
              ${ctx.isProcessing ? 'pointer-events-none opacity-60' : ''}
            `}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
            <p className="text-sm text-foreground font-medium">
              Arraste ZIPs aqui ou clique para selecionar
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Múltiplos arquivos ZIP suportados — processamento em lote
            </p>
          </div>
        </Card>

        {ctx.characters.length > 0 && (
          <Tabs defaultValue="list" className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <TabsList>
                <TabsTrigger value="list">Lista ({ctx.characters.length})</TabsTrigger>
                <TabsTrigger value="preview">Select.def Preview</TabsTrigger>
              </TabsList>

              <div className="flex items-center gap-2">
                <Select value={filter} onValueChange={(v) => setFilter(v as any)}>
                  <SelectTrigger className="w-36 h-8 text-xs">
                    <Filter className="w-3 h-3 mr-1" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    <SelectItem value="pendente">Pendentes</SelectItem>
                    <SelectItem value="aprovado">Aprovados</SelectItem>
                    <SelectItem value="ajustar">Ajustar</SelectItem>
                  </SelectContent>
                </Select>

                <Badge variant="outline" className="text-xs gap-1">
                  <Clock className="w-3 h-3 text-yellow-400" />
                  {ctx.characters.filter(c => c.status === 'pendente').length}
                </Badge>
                <Badge variant="outline" className="text-xs gap-1">
                  <Check className="w-3 h-3 text-green-400" />
                  {ctx.characters.filter(c => c.status === 'aprovado').length}
                </Badge>
                <Badge variant="outline" className="text-xs gap-1">
                  <AlertTriangle className="w-3 h-3 text-red-400" />
                  {ctx.characters.filter(c => c.status === 'ajustar').length}
                </Badge>

                <ClearButton onClear={ctx.clearAll} />
              </div>
            </div>

            {/* LIST TAB */}
            <TabsContent value="list" className="space-y-0">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4" style={{ height: 'calc(100vh - 340px)', minHeight: '400px' }}>
                {/* Characters Table */}
                <div className="lg:col-span-2 min-h-0">
                  <Card className="overflow-hidden h-full flex flex-col">
                    <ScrollArea className="flex-1">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-12">#</TableHead>
                            <TableHead>Nome Final</TableHead>
                            <TableHead className="w-14">Life</TableHead>
                            <TableHead className="w-14">Power</TableHead>
                            <TableHead className="w-14">Atk</TableHead>
                            <TableHead className="w-10">Lvl</TableHead>
                            <TableHead className="w-14">Order</TableHead>
                            <TableHead className="w-20">Tipo</TableHead>
                            <TableHead className="w-20">Status</TableHead>
                            <TableHead className="w-20">Ações</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredChars.map(char => {
                            const StatusIcon = statusIcons[char.status];
                            const aiData = ctx.aiResults[char.id];
                            const isAIWorking = aiData?.isRenaming || aiData?.isClassifying;
                            const isReady = ctx.isCharReady(char.id);
                            const isCurrentlyProcessing = ctx.processingCharId === char.id;
                            return (
                              <TableRow
                                key={char.id}
                                className={`transition-colors ${isReady ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'} ${selectedId === char.id ? 'bg-primary/10' : isReady ? 'hover:bg-muted/50' : ''}`}
                                onClick={() => {
                                  if (isReady) setSelectedId(char.id);
                                }}
                              >
                                <TableCell className="font-mono text-xs text-muted-foreground">{char.order}</TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-1">
                                    <span className="font-medium text-sm">{char.finalName}</span>
                                    {isCurrentlyProcessing && (
                                      <Loader2 className="w-3 h-3 inline-block animate-spin text-primary" />
                                    )}
                                    {isReady && !isCurrentlyProcessing && (
                                      <Check className="w-3 h-3 inline-block text-green-500" />
                                    )}
                                    {aiData?.logs && aiData.logs.length > 0 && (
                                      <button
                                        onClick={(e) => { e.stopPropagation(); setLogCharId(char.id); }}
                                        className="ml-1 p-0.5 rounded hover:bg-muted"
                                        title="Ver logs da IA"
                                      >
                                        <Terminal className="w-3 h-3 text-muted-foreground hover:text-primary" />
                                      </button>
                                    )}
                                  </div>
                                  <div className="text-xs text-muted-foreground">
                                    {char.displayName}
                                    {char.knownAs && (
                                      <span className="ml-1.5 italic text-primary/70">"{char.knownAs}"</span>
                                    )}
                                    {(char.possibleOrigin || char.alternativeLore) && (
                                      <button
                                        className="ml-1.5 inline-flex items-center gap-0.5 text-yellow-500 hover:text-yellow-400"
                                        title={`Possível origem: ${char.possibleOrigin?.franchise || char.alternativeLore?.franchise}`}
                                        onClick={e => { e.stopPropagation(); setOriginPopupCharId(char.id); }}
                                      >
                                        <AlertTriangle className="w-3 h-3" />
                                        {char.isSearchingAlternativeLore && (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        )}
                                      </button>
                                    )}
                                    {char.originalFolderName !== char.finalName && (
                                      <span className="ml-2 line-through">{char.originalFolderName}</span>
                                    )}
                                  </div>
                                  {char.detectedPowers.length > 0 && (
                                    <div className="flex gap-1 mt-0.5">
                                      {char.detectedPowers.map(p => {
                                        const Icon = powerIcons[p] || Sparkles;
                                        return <Icon key={p} className="w-3 h-3 text-muted-foreground" />;
                                      })}
                                    </div>
                                  )}
                                </TableCell>
                                <TableCell>
                                  <span className="text-xs flex items-center gap-1">
                                    <Heart className="w-3 h-3 text-red-400" /> {char.life}
                                  </span>
                                </TableCell>
                                <TableCell>
                                  <span className="text-xs flex items-center gap-1">
                                    <Zap className="w-3 h-3 text-yellow-400" /> {char.power}
                                  </span>
                                </TableCell>
                                <TableCell>
                                  <span className="text-xs flex items-center gap-1">
                                    <Swords className="w-3 h-3 text-orange-400" /> {char.attack}
                                  </span>
                                </TableCell>
                                <TableCell>
                                  <Badge variant="outline" className="text-[10px] px-1.5">L{char.level}</Badge>
                                </TableCell>
                                <TableCell>
                                  <Badge variant="outline" className="text-[10px] px-1.5 font-mono">O{char.selectDefOrder}</Badge>
                                </TableCell>
                                <TableCell>
                                  {(() => {
                                    const orderTypeMap: Record<number, string> = { 1: 'normal', 3: 'hard', 4: 'extreme', 5: 'god' };
                                    const tipo = orderTypeMap[char.selectDefOrder] || 'normal';
                                    return (
                                      <Badge className={`text-[10px] px-1.5 border ${classificationColors[tipo]}`}>
                                        {tipo.toUpperCase()}
                                      </Badge>
                                    );
                                  })()}
                                </TableCell>
                                <TableCell>
                                  <Badge className={`text-[10px] px-1.5 border ${statusColors[char.status]}`}>
                                    <StatusIcon className="w-3 h-3 mr-0.5" />
                                    {char.status}
                                  </Badge>
                                </TableCell>
                                <TableCell>
                                  <div className="flex gap-0.5">
                                    <Button variant="ghost" size="icon" className="h-6 w-6"
                                      onClick={(e) => { e.stopPropagation(); ctx.reorderCharacter(char.id, char.order - 1); }}
                                      disabled={char.order <= 1}
                                    ><ChevronUp className="w-3 h-3" /></Button>
                                    <Button variant="ghost" size="icon" className="h-6 w-6"
                                      onClick={(e) => { e.stopPropagation(); ctx.reorderCharacter(char.id, char.order + 1); }}
                                      disabled={char.order >= ctx.characters.length}
                                    ><ChevronDown className="w-3 h-3" /></Button>
                                    <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive"
                                      onClick={(e) => { e.stopPropagation(); ctx.removeCharacter(char.id); }}
                                    ><Trash2 className="w-3 h-3" /></Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </ScrollArea>
                  </Card>
                </div>

                {/* Detail / Edit Panel */}
                <div className="lg:col-span-1 min-h-0 flex flex-col gap-0">
                  {selectedChar && (
                    <div className="inline-flex h-9 w-full items-center justify-center rounded-lg bg-muted p-1 text-muted-foreground mb-2">
                      {['edit', 'ai', 'moves'].map(tab => (
                        <button
                          key={tab}
                          onClick={() => setEditPanelTab(tab)}
                          className={`flex-1 inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium transition-all ${
                            editPanelTab === tab
                              ? 'bg-background text-foreground shadow'
                              : 'hover:bg-background/50 hover:text-foreground'
                          }`}
                        >
                          {tab === 'edit' ? 'Editar' : tab === 'ai' ? 'IA' : 'Golpes'}
                          {tab === 'ai' && (ctx.aiResults[selectedChar.id]?.isRenaming || ctx.aiResults[selectedChar.id]?.isClassifying) && (
                            <Loader2 className="w-3 h-3 ml-1 animate-spin" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                  {selectedChar ? (
                    <Card className="overflow-hidden flex-1 min-h-0 flex flex-col">
                      <ScrollArea className="flex-1">
                        <CharacterEditPanel char={selectedChar} activeTab={editPanelTab} />
                      </ScrollArea>
                    </Card>
                  ) : (
                    <Card className="p-8 flex flex-col items-center justify-center text-center h-full min-h-[300px]">
                      <Eye className="w-10 h-10 text-muted-foreground mb-3" />
                      <p className="text-sm text-muted-foreground">
                        Selecione um personagem na lista para editar
                      </p>
                    </Card>
                  )}
                </div>
              </div>

              {/* Apply Button */}
              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={() => {
                  const { valid, errors } = ctx.validateBeforeApply();
                  if (valid) toast.success('Tudo validado! Pode aplicar.');
                  else errors.forEach(e => toast.error(e));
                }}>
                  <Search className="w-4 h-4 mr-1.5" /> Validar
                </Button>
                <Button onClick={handleApply} className="min-w-[140px]">
                  <Check className="w-4 h-4 mr-1.5" /> Aplicar Tudo
                </Button>
              </div>
            </TabsContent>

            {/* SELECT.DEF PREVIEW TAB */}
            <TabsContent value="preview">
              <Card className="p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="w-5 h-5 text-primary" />
                    <h3 className="font-semibold text-foreground">Preview do select.def</h3>
                  </div>
                  <div>
                    <input
                      type="file"
                      accept=".txt,.def"
                      className="hidden"
                      id="import-selectdef"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const text = await file.text();
                        ctx.importSelectDefList(text);
                        e.target.value = '';
                      }}
                    />
                    <Button size="sm" variant="outline" onClick={() => document.getElementById('import-selectdef')?.click()}>
                      <Upload className="w-3.5 h-3.5 mr-1.5" /> Importar TXT/DEF
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Importe um TXT ou select.def com os personagens e suas orders. O sistema cruza pelo nome da pasta.
                </p>
                <ScrollArea className="max-h-[500px]">
                  <pre className="text-xs font-mono bg-background/50 p-4 rounded-lg border border-border whitespace-pre-wrap">
                    {ctx.getSelectDefPreview() || '; Nenhum personagem no staging'}
                  </pre>
                </ScrollArea>
                <p className="text-xs text-muted-foreground">
                  Formato: personagem,stages/.def,ORDER=01,includestage=1
                </p>
              </Card>
            </TabsContent>
          </Tabs>
        )}

        {/* AI Log Viewer */}
        {logCharId && (() => {
          const logChar = ctx.characters.find(c => c.id === logCharId);
          const logs = ctx.aiResults[logCharId]?.logs || [];
          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setLogCharId(null)}>
              <div className="w-full max-w-2xl max-h-[80vh] bg-card border border-border rounded-xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between p-4 border-b border-border">
                  <div className="flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-primary" />
                    <h3 className="font-semibold text-foreground text-sm">Logs da IA — {logChar?.displayName || logChar?.finalName}</h3>
                  </div>
                  <button onClick={() => setLogCharId(null)} className="p-1 rounded hover:bg-muted">
                    <X className="w-4 h-4 text-muted-foreground" />
                  </button>
                </div>
                <div className="overflow-auto max-h-[70vh] p-4 space-y-4">
                  {logs.length === 0 && (
                    <p className="text-sm text-muted-foreground">Nenhum log registrado.</p>
                  )}
                  {logs.map((log, i) => (
                    <div key={i} className="space-y-2 border border-border rounded-lg p-3">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[10px]">{log.type}</Badge>
                        <span className="text-[10px] text-muted-foreground">{new Date(log.timestamp).toLocaleTimeString('pt-BR')}</span>
                      </div>
                      <details className="text-xs">
                        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Request enviado</summary>
                        <pre className="mt-1 p-2 bg-muted rounded text-[10px] font-mono overflow-auto max-h-40 whitespace-pre-wrap">{JSON.stringify(log.request, null, 2)}</pre>
                      </details>
                      <details open className="text-xs">
                        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Response recebida</summary>
                        <pre className="mt-1 p-2 bg-muted rounded text-[10px] font-mono overflow-auto max-h-60 whitespace-pre-wrap">{JSON.stringify(log.response, null, 2)}</pre>
                      </details>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Origin Popup Dialog */}
        <OriginPopupDialog
          charId={originPopupCharId}
          onClose={() => setOriginPopupCharId(null)}
        />
      </div>
    </MugenLayout>
  );
}

/** Popup dialog showing possible origin details, alternative lore, and accept button */
function OriginPopupDialog({ charId, onClose }: { charId: string | null; onClose: () => void }) {
  const ctx = useStagingContext();
  const char = charId ? ctx.characters.find(c => c.id === charId) : null;

  if (!char) {
    return (
      <Dialog open={!!charId} onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent><DialogHeader><DialogTitle>Nenhum personagem</DialogTitle></DialogHeader></DialogContent>
      </Dialog>
    );
  }

  const origin = char.possibleOrigin;
  const lore = char.alternativeLore;
  const isSearching = char.isSearchingAlternativeLore;

  const handleAccept = () => {
    ctx.acceptAlternativeLore(char.id);
    onClose();
  };

  const handleRetrySearch = () => {
    ctx.runSecondLoreSearch(char.id);
  };

  return (
    <Dialog open={!!charId} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-xl max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-yellow-500" />
            <span>Possível Origem Detectada</span>
          </DialogTitle>
          <DialogDescription>
            O personagem <span className="font-semibold text-foreground">{char.displayName}</span> pode ser de outra franquia.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 pr-2">
          <div className="space-y-4">
            {/* Origin info */}
            {origin && (
              <Card className="p-3 bg-yellow-500/10 border-yellow-500/30 space-y-2">
                <p className="text-sm font-medium text-yellow-500">
                  Possível franquia: <span className="text-foreground font-bold">{origin.franchise}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  Fonte: {origin.source}
                </p>
                {origin.url && (
                  <a
                    href={origin.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-primary hover:underline inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" /> Ver no MUGEN Archive
                  </a>
                )}
              </Card>
            )}

            {/* Loading state */}
            {isSearching && (
              <Card className="p-4 flex items-center gap-3 bg-muted/30">
                <Loader2 className="w-5 h-5 animate-spin text-primary" />
                <div>
                  <p className="text-sm font-medium">Buscando lore alternativa...</p>
                  <p className="text-xs text-muted-foreground">Pesquisando na internet a história real deste personagem</p>
                </div>
              </Card>
            )}

            {/* Alternative lore found */}
            {lore && !isSearching && (
              <>
                {/* Story in PT-BR */}
                {lore.storyPtBr && (
                  <Card className="p-4 space-y-2 border-primary/20">
                    <div className="flex items-center gap-2">
                      <span className="text-base">🇧🇷</span>
                      <h4 className="font-semibold text-sm text-foreground">História Real (PT-BR)</h4>
                    </div>
                    <p className="text-xs text-foreground/90 leading-relaxed whitespace-pre-wrap max-h-48 overflow-auto">
                      {lore.storyPtBr}
                    </p>
                  </Card>
                )}

                {/* Story in English */}
                {lore.story && (
                  <details className="text-xs">
                    <summary className="cursor-pointer text-muted-foreground hover:text-foreground font-medium">
                      📄 Ver história em inglês
                    </summary>
                    <Card className="mt-2 p-3">
                      <p className="text-xs text-foreground/80 leading-relaxed whitespace-pre-wrap max-h-40 overflow-auto">
                        {lore.story}
                      </p>
                    </Card>
                  </details>
                )}

                {/* Sources */}
                {lore.sources && (
                  <Card className="p-3 bg-muted/30 space-y-1">
                    <p className="text-[11px] text-muted-foreground">
                      <span className="font-medium text-foreground">📚 Fontes: </span>
                      {lore.sources}
                    </p>
                  </Card>
                )}

                {/* Search links */}
                {lore.searchLinks.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-muted-foreground">🔗 Links das buscas:</p>
                    {lore.searchLinks.map((link, i) => (
                      <a
                        key={i}
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-primary hover:underline flex items-center gap-1 truncate"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{link}</span>
                      </a>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* No lore found yet and not searching */}
            {!lore && !isSearching && origin && (
              <Card className="p-4 bg-muted/30 text-center space-y-2">
                <p className="text-sm text-muted-foreground">Nenhuma lore alternativa encontrada ainda.</p>
                <Button size="sm" variant="outline" onClick={handleRetrySearch}>
                  <Search className="w-3.5 h-3.5 mr-1.5" /> Buscar lore
                </Button>
              </Card>
            )}
          </div>
        </ScrollArea>

        {/* Action buttons */}
        <div className="flex gap-2 pt-3 border-t border-border">
          {lore && (
            <Button onClick={handleAccept} className="flex-1" variant="default">
              <Check className="w-4 h-4 mr-1.5" /> Aceitar história alternativa
            </Button>
          )}
          {isSearching && (
            <Button disabled className="flex-1" variant="outline">
              <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Buscando...
            </Button>
          )}
          <Button onClick={onClose} variant="outline" className={lore ? '' : 'flex-1'}>
            {lore ? 'Manter original' : 'Fechar'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Detail/edit panel for a single character — includes AI functions */
function CharacterEditPanel({ char, activeTab }: { char: StagingCharacter; activeTab: string }) {
  const ctx = useStagingContext();
  const aiData = ctx.aiResults[char.id] || {};
  const [isDownloading, setIsDownloading] = useState(false);

  const handleNameChange = (field: keyof CharacterName, value: string | number) => {
    const updated = { ...char.nameStructure, [field]: value };
    ctx.updateCharacterName(char.id, updated);
  };

  // Download renamed ZIP
  const handleDownloadRenamed = useCallback(async () => {
    if (!char.originalZipFile || !char.parsedData) return;
    setIsDownloading(true);
    try {
      const JSZip = (await import('jszip')).default;
      const zip = await JSZip.loadAsync(char.originalZipFile);
      const newZip = new JSZip();
      const oldPrefix = char.originalFolderName;
      const newFolder = char.finalName;
      const defFile = char.parsedData.files.find(f => f.type === 'def');
      const oldDefName = defFile?.name.split('/').pop()?.replace('.def', '') || oldPrefix;

      for (const [path, entry] of Object.entries(zip.files)) {
        if (entry.dir) continue;
        let newPath = path;
        if (path.startsWith(oldPrefix + '/') || path.startsWith(oldPrefix + '\\')) {
          newPath = newFolder + '/' + path.slice(oldPrefix.length + 1);
        }
        const fileName = newPath.split('/').pop() || '';
        if (fileName.toLowerCase() === oldDefName.toLowerCase() + '.def') {
          const dir = newPath.substring(0, newPath.lastIndexOf('/') + 1);
          newPath = dir + newFolder + '.def';
        }
        const content = await entry.async('uint8array');
        if (newPath.endsWith('.def')) {
          const text = new TextDecoder().decode(content);
          const updated = text
            .replace(/^(name\s*=\s*).*$/mi, `$1"${char.displayName}"`)
            .replace(/^(displayname\s*=\s*).*$/mi, `$1"${char.displayName}"`);
          newZip.file(newPath, updated);
        } else {
          newZip.file(newPath, content);
        }
      }
      const blob = await newZip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${newFolder}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('ZIP renomeado baixado!');
    } catch (err) {
      console.error(err);
      toast.error('Erro ao gerar ZIP renomeado');
    } finally {
      setIsDownloading(false);
    }
  }, [char]);

  return (
    <div className="p-3 space-y-3">
      {/* EDIT TAB */}
      {activeTab === 'edit' && (
          <Card className="p-4 space-y-4">
            <h3 className="font-semibold text-sm text-foreground">Editar Personagem</h3>

            {/* Original info */}
            <div className="text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Original:</span>
                <span className="font-mono">{char.originalFolderName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Display original:</span>
                <span className="font-mono">{char.originalDisplayName}</span>
              </div>
            </div>

            {/* Name structure editor */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground">Estrutura do Nome (JSON)</label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-muted-foreground">Base</label>
                  <Input value={char.nameStructure.base} onChange={e => handleNameChange('base', e.target.value)} className="h-8 text-xs font-mono" />
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground">Versão</label>
                  <Input value={char.nameStructure.version} onChange={e => handleNameChange('version', e.target.value)} className="h-8 text-xs font-mono" />
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground">Estilo</label>
                  <Input value={char.nameStructure.style} onChange={e => handleNameChange('style', e.target.value)} className="h-8 text-xs font-mono" placeholder="cvs, svc, etc" />
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground">V (número)</label>
                  <Input type="number" min={0} value={char.nameStructure.vNumber} onChange={e => handleNameChange('vNumber', parseInt(e.target.value) || 0)} className="h-8 text-xs font-mono" />
                </div>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-[10px] text-muted-foreground">Resultado:</span>
                <Badge className="font-mono text-xs">{char.finalName}</Badge>
              </div>
            </div>

            {/* Final Name (editable) */}
            <div>
              <label className="text-xs font-medium text-muted-foreground">Name (pasta/def)</label>
              <Input value={char.finalName} onChange={e => ctx.updateCharacter(char.id, { finalName: e.target.value })} className="h-8 text-xs font-mono mt-1" />
            </div>

            {/* Display name */}
            <div>
              <label className="text-xs font-medium text-muted-foreground">Display Name</label>
              <Input value={char.displayName} onChange={e => ctx.updateCharacter(char.id, { displayName: e.target.value })} className="h-8 text-xs mt-1" />
            </div>

            {/* Known As */}
            <div>
              <label className="text-xs font-medium text-muted-foreground">Conhecido como</label>
              <Input value={char.knownAs} onChange={e => ctx.updateCharacter(char.id, { knownAs: e.target.value })} className="h-8 text-xs mt-1" placeholder="Ex: Crivon Hero, O Filho de Krypton" />
            </div>

            {/* Known As Details Card */}
            {char.knownAs && (char.knownAsReason || char.knownAsTranslation) && (
              <Card className="p-3 space-y-1.5 bg-primary/5 border-primary/20">
                {char.knownAsReason && (
                  <p className="text-[11px] text-muted-foreground italic">
                    <span className="text-foreground font-medium not-italic">Why: </span>
                    {char.knownAsReason}
                  </p>
                )}
                {char.knownAsTranslation && (
                  <p className="text-[11px] text-primary/80">
                    <span className="font-medium">🇧🇷 </span>
                    {char.knownAsTranslation}
                  </p>
                )}
                <p className="text-[10px] font-medium mt-1">
                  {char.knownAsSource === 'official' && (
                    <span className="text-green-500">✅ Apelido original (fonte oficial)</span>
                  )}
                  {char.knownAsSource === 'local' && (
                    <span className="text-blue-500">📁 Apelido dos arquivos locais</span>
                  )}
                  {char.knownAsSource === 'community' && (
                    <span className="text-yellow-500">🌐 Apelido da comunidade</span>
                  )}
                  {char.knownAsSource === 'created' && (
                    <span className="text-orange-500">🤖 Apelido criado pela IA</span>
                  )}
                  {!char.knownAsSource && (
                    <span className="text-muted-foreground">⏳ Fonte não identificada</span>
                  )}
                </p>
              </Card>
            )}

            {/* Possible Origin — button to open popup */}
            {(char.possibleOrigin || char.alternativeLore) && (
              <Card className="p-3 space-y-1.5 bg-yellow-500/10 border-yellow-500/30 cursor-pointer hover:bg-yellow-500/15 transition-colors"
                onClick={() => {
                  // Find the parent StagingPageContent's setOriginPopupCharId
                  // We dispatch a custom event to communicate
                  window.dispatchEvent(new CustomEvent('open-origin-popup', { detail: char.id }));
                }}
              >
                <div className="flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-yellow-500 shrink-0" />
                  <span className="text-xs font-medium text-yellow-500">
                    {char.isSearchingAlternativeLore ? 'Buscando lore alternativa...' : 'Possível origem detectada — clique para ver'}
                  </span>
                  {char.isSearchingAlternativeLore && (
                    <Loader2 className="w-3 h-3 animate-spin text-yellow-500" />
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Pode ser de: <span className="font-semibold text-foreground">{char.possibleOrigin?.franchise || char.alternativeLore?.franchise}</span>
                </p>
              </Card>
            )}

            {/* Stats */}
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-1.5 text-xs"><Heart className="w-3.5 h-3.5 text-red-400" /><span className="text-muted-foreground">Life:</span><span className="font-mono font-semibold">{char.life}</span></div>
              <div className="flex items-center gap-1.5 text-xs"><Zap className="w-3.5 h-3.5 text-yellow-400" /><span className="text-muted-foreground">Power:</span><span className="font-mono font-semibold">{char.power}</span></div>
              <div className="flex items-center gap-1.5 text-xs"><Swords className="w-3.5 h-3.5 text-orange-400" /><span className="text-muted-foreground">Atk:</span><span className="font-mono font-semibold">{char.attack}</span></div>
              <div className="flex items-center gap-1.5 text-xs"><Shield className="w-3.5 h-3.5 text-blue-400" /><span className="text-muted-foreground">Def:</span><span className="font-mono font-semibold">{char.defence}</span></div>
            </div>

            {/* Level, Order & Classification */}
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-1">
                <span className="text-xs text-muted-foreground">Level:</span>
                <Badge variant="outline" className="text-xs">L{char.level}</Badge>
              </div>
              <div className="flex items-center gap-1">
                <span className="text-xs text-muted-foreground">Order:</span>
                <Badge variant="outline" className="text-xs font-mono">O{char.selectDefOrder}</Badge>
              </div>
              {(() => {
                const orderTypeMap: Record<number, string> = { 1: 'normal', 3: 'hard', 4: 'extreme', 5: 'god' };
                const tipo = orderTypeMap[char.selectDefOrder] || 'normal';
                return (
                  <Badge className={`text-[10px] px-1.5 border ${classificationColors[tipo]}`}>
                    {tipo.toUpperCase()}
                  </Badge>
                );
              })()}
            </div>

            {/* Manual Order field */}
            <div>
              <label className="text-xs font-medium text-muted-foreground">Order (select.def)</label>
              <Select value={String(char.selectDefOrder)} onValueChange={v => ctx.updateCharacter(char.id, { selectDefOrder: parseInt(v) } as any)}>
                <SelectTrigger className="h-8 w-full text-xs mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Order 1 — Normal</SelectItem>
                  <SelectItem value="3">Order 3 — Hard</SelectItem>
                  <SelectItem value="4">Order 4 — Extreme</SelectItem>
                  <SelectItem value="5">Order 5 — Good</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Powers */}
            {char.detectedPowers.length > 0 && (
              <div>
                <label className="text-xs font-medium text-muted-foreground">Poderes Detectados</label>
                <div className="flex flex-wrap gap-1 mt-1">
                  {char.detectedPowers.map(p => {
                    const Icon = powerIcons[p] || Sparkles;
                    return <Badge key={p} variant="secondary" className="text-[10px] gap-1"><Icon className="w-3 h-3" /> {p}</Badge>;
                  })}
                </div>
              </div>
            )}

            {/* Problems */}
            {char.problems.length > 0 && (
              <div>
                <label className="text-xs font-medium text-destructive">Possíveis Problemas</label>
                <div className="space-y-1 mt-1">
                  {char.problems.map((p, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-xs text-destructive">
                      <AlertTriangle className="w-3 h-3" /> {p}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Status buttons */}
            <div className="space-y-2 pt-2 border-t border-border">
              <label className="text-xs font-medium text-muted-foreground">Status</label>
              <div className="flex gap-2">
                <Button size="sm" variant={char.status === 'aprovado' ? 'default' : 'outline'} onClick={() => ctx.setStatus(char.id, 'aprovado')} className="flex-1 text-xs h-8">
                  <Check className="w-3.5 h-3.5 mr-1" /> Aprovado
                </Button>
                <Button size="sm" variant={char.status === 'ajustar' ? 'destructive' : 'outline'} onClick={() => ctx.setStatus(char.id, 'ajustar')} className="flex-1 text-xs h-8">
                  <AlertTriangle className="w-3.5 h-3.5 mr-1" /> Ajustar
                </Button>
                <Button size="sm" variant={char.status === 'pendente' ? 'secondary' : 'outline'} onClick={() => ctx.setStatus(char.id, 'pendente')} className="flex-1 text-xs h-8">
                  <Clock className="w-3.5 h-3.5 mr-1" /> Pendente
                </Button>
              </div>
            </div>

            {/* Download ZIP */}
            <Button onClick={handleDownloadRenamed} disabled={isDownloading} size="sm" className="w-full" variant="outline">
              {isDownloading ? (
                <><Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Gerando...</>
              ) : (
                <><Download className="w-4 h-4 mr-1.5" /> Baixar ZIP Renomeado</>
              )}
            </Button>
          </Card>
        )}

        {/* AI TAB — Rename + Classify */}
        {activeTab === 'ai' && (
          <div className="space-y-3">
            {/* AI Rename */}
            <Card className="p-4 space-y-3 border-primary/30 bg-primary/5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wand2 className="w-4 h-4 text-primary" />
                  <h3 className="font-semibold text-sm text-foreground">Renomeação (IA)</h3>
                </div>
                <Button onClick={() => ctx.runAIRename(char.id)} disabled={!!aiData.isRenaming} size="sm" variant="outline" className="text-xs h-7">
                  {aiData.isRenaming ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <><Wand2 className="w-3.5 h-3.5 mr-1" /> {aiData.rename ? 'Re-identificar' : 'Identificar'}</>}
                </Button>
              </div>
              {aiData.rename && (
                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">Nome IA:</span>
                    <Badge className="font-semibold">{aiData.rename.displayName}</Badge>
                  </div>
                  {aiData.rename.knownAs && (
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground">Conhecido como:</span>
                      <Badge variant="outline" className="font-semibold italic">{aiData.rename.knownAs}</Badge>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">Franquia:</span>
                    <Badge variant="secondary">{aiData.rename.franchise}</Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">Confiança:</span>
                    <Badge variant={aiData.rename.confidence >= 80 ? "default" : "secondary"}>{aiData.rename.confidence}%</Badge>
                  </div>
                  <p className="text-muted-foreground italic">{aiData.rename.reasoning}</p>
                </div>
              )}
              {!aiData.rename && !aiData.isRenaming && (
                <p className="text-xs text-muted-foreground">A IA identifica o personagem automaticamente ao processar. Clique para re-identificar.</p>
              )}
              {aiData.isRenaming && (
                <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <Loader2 className="w-3 h-3 animate-spin" /> Identificando personagem...
                </p>
              )}
            </Card>

            {/* Type Classification */}
            <CharacterTypePanel
              charData={char.parsedData}
              classifyResult={aiData.classify || null}
              onClassified={(result) => ctx.setAIResult(char.id, 'classify', result)}
            />
          </div>
        )}

        {/* MOVES TAB */}
        {activeTab === 'moves' && (
          <div className="space-y-3">
            <MovelistPanel
              charData={char.parsedData}
              movelistResult={aiData.movelist || null}
              onGenerated={(result) => ctx.setAIResult(char.id, 'movelist', result)}
            />

            {/* Portuguese Translation Card */}
            {char.descriptionTranslation && (
              <Card className="p-4 space-y-2 border-primary/20 bg-muted/30">
                <div className="flex items-center gap-2">
                  <span className="text-base">🇧🇷</span>
                  <h4 className="font-semibold text-sm text-foreground">História (Tradução PT-BR)</h4>
                </div>
                <p className="text-xs text-foreground/90 leading-relaxed whitespace-pre-wrap">
                  {char.descriptionTranslation}
                </p>
                {char.descriptionSources && (
                  <div className="pt-2 border-t border-border">
                    <p className="text-[11px] text-muted-foreground">
                      <span className="font-medium text-foreground">📚 Fontes: </span>
                      {char.descriptionSources}
                    </p>
                  </div>
                )}
              </Card>
            )}
          </div>
        )}
    </div>
  );
}

export default function StagingPage() {
  return <StagingPageContent />;
}
