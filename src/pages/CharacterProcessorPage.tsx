import { useState, useCallback } from 'react';
import { MugenLayout } from '@/components/MugenLayout';
import { Upload, FileText, Swords, Shield, Heart, Zap, User, FolderOpen, Wand2, Download, Check, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from 'sonner';
import { processCharacterZip, type MugenCharacterData } from '@/lib/mugenParser';
import { supabase } from '@/integrations/supabase/client';
import { CharacterTypePanel, type ClassifyResult } from '@/components/CharacterTypePanel';
import { MovelistPanel, type MovelistResult } from '@/components/MovelistPanel';
import { DifficultyPanel, type DifficultyResult } from '@/components/DifficultyPanel';

interface RenameResult {
  displayName: string;
  slug: string;
  folderName: string;
  franchise: string;
  confidence: number;
  reasoning: string;
}

export default function CharacterProcessorPage() {
  const [charData, setCharData] = useState<MugenCharacterData | null>(null);
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [renameResult, setRenameResult] = useState<RenameResult | null>(null);
  const [classifyResult, setClassifyResult] = useState<ClassifyResult | null>(null);
  const [movelistResult, setMovelistResult] = useState<MovelistResult | null>(null);
  const [difficultyResult, setDifficultyResult] = useState<DifficultyResult | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  const handleFile = useCallback(async (file: File) => {
    if (!file.name.endsWith('.zip')) {
      toast.error('Envie um arquivo .zip com a pasta do personagem');
      return;
    }
    setIsProcessing(true);
    setRenameResult(null);
    setClassifyResult(null);
    setMovelistResult(null);
    setDifficultyResult(null);
    try {
      const data = await processCharacterZip(file);
      setCharData(data);
      setOriginalFile(file);
      toast.success(`Personagem "${data.def?.displayname || data.folderName}" processado!`);
    } catch (err) {
      console.error(err);
      toast.error('Erro ao processar o ZIP');
    } finally {
      setIsProcessing(false);
    }
  }, []);

  const handleRename = useCallback(async () => {
    if (!charData?.def) return;
    setIsRenaming(true);
    try {
      const moveNames = charData.cmd?.commands.map(c => c.name) || [];
      const { data, error } = await supabase.functions.invoke('rename-character', {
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

      setRenameResult(data as RenameResult);
      toast.success(`IA identificou: ${data.displayName} (${data.franchise})`);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Erro ao renomear com IA');
    } finally {
      setIsRenaming(false);
    }
  }, [charData]);

  const handleDownloadRenamed = useCallback(async () => {
    if (!originalFile || !renameResult || !charData) return;
    setIsDownloading(true);
    try {
      const JSZip = (await import('jszip')).default;
      const zip = await JSZip.loadAsync(originalFile);
      const newZip = new JSZip();

      const oldPrefix = charData.folderName;
      const newFolder = renameResult.folderName;

      // Find the main .def filename
      const defFile = charData.files.find(f => f.type === 'def');
      const oldDefName = defFile?.name.split('/').pop()?.replace('.def', '') || oldPrefix;

      for (const [path, entry] of Object.entries(zip.files)) {
        if (entry.dir) continue;

        // Rebuild path with new folder name
        let newPath = path;
        if (path.startsWith(oldPrefix + '/')) {
          newPath = newFolder + '/' + path.slice(oldPrefix.length + 1);
        } else if (path.startsWith(oldPrefix + '\\')) {
          newPath = newFolder + '/' + path.slice(oldPrefix.length + 1);
        }

        // Rename the .def file to match folder name
        const fileName = newPath.split('/').pop() || '';
        if (fileName.toLowerCase() === oldDefName.toLowerCase() + '.def') {
          const dir = newPath.substring(0, newPath.lastIndexOf('/') + 1);
          newPath = dir + renameResult.slug + '.def';
        }

        const content = await entry.async('uint8array');

        // If it's the .def file, update name/displayname inside
        if (newPath.endsWith('.def')) {
          const text = new TextDecoder().decode(content);
          const updated = text
            .replace(/^(name\s*=\s*).*$/mi, `$1"${renameResult.displayName}"`)
            .replace(/^(displayname\s*=\s*).*$/mi, `$1"${renameResult.displayName}"`);
          newZip.file(newPath, updated);
        } else {
          newZip.file(newPath, content);
        }
      }

      const blob = await newZip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${renameResult.folderName}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('ZIP renomeado baixado!');
    } catch (err) {
      console.error(err);
      toast.error('Erro ao gerar ZIP renomeado');
    } finally {
      setIsDownloading(false);
    }
  }, [originalFile, renameResult, charData]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, [handleFile]);

  const onFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  }, [handleFile]);

  return (
    <MugenLayout>
      <div className="p-6 max-w-6xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Processador de Personagens</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Faça upload de um ZIP com a pasta do personagem MUGEN para extrair todas as informações
          </p>
        </div>

        {/* Upload Zone */}
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          className={`
            border-2 border-dashed rounded-xl p-10 text-center transition-all cursor-pointer
            ${dragOver ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'}
            ${isProcessing ? 'pointer-events-none opacity-60' : ''}
          `}
          onClick={() => document.getElementById('zip-input')?.click()}
        >
          <input id="zip-input" type="file" accept=".zip" className="hidden" onChange={onFileInput} />
          <Upload className="w-10 h-10 mx-auto mb-3 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">
            {isProcessing ? 'Processando...' : 'Arraste um ZIP aqui ou clique para selecionar'}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            ZIP contendo a pasta do personagem (.def, .cns, .cmd)
          </p>
        </div>

        {/* Results */}
        {charData && (
          <>
            {/* FASE 2: Rename Panel */}
            <Card className="p-5 space-y-4 border-primary/30 bg-primary/5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wand2 className="w-5 h-5 text-primary" />
                  <h3 className="font-semibold text-foreground">Renomeação Automática (IA)</h3>
                </div>
                {!renameResult && (
                  <Button onClick={handleRename} disabled={isRenaming} size="sm">
                    {isRenaming ? (
                      <><Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Analisando...</>
                    ) : (
                      <><Wand2 className="w-4 h-4 mr-1.5" /> Identificar & Renomear</>
                    )}
                  </Button>
                )}
              </div>

              {!renameResult && !isRenaming && (
                <p className="text-sm text-muted-foreground">
                  A IA vai analisar o nome, golpes e metadados do personagem para identificar quem é e gerar o nome padronizado.
                </p>
              )}

              {renameResult && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="text-muted-foreground">Nome atual:</span>
                        <Badge variant="outline" className="font-mono line-through">{charData.def?.displayname || charData.folderName}</Badge>
                      </div>
                      <div className="flex items-center gap-2 text-sm">
                        <span className="text-muted-foreground">Novo nome:</span>
                        <Badge className="font-semibold">{renameResult.displayName}</Badge>
                      </div>
                      <div className="flex items-center gap-2 text-sm">
                        <span className="text-muted-foreground">Pasta atual:</span>
                        <Badge variant="outline" className="font-mono line-through">{charData.folderName}</Badge>
                      </div>
                      <div className="flex items-center gap-2 text-sm">
                        <span className="text-muted-foreground">Nova pasta:</span>
                        <Badge className="font-mono">{renameResult.folderName}</Badge>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="text-muted-foreground">Franquia:</span>
                        <Badge variant="secondary">{renameResult.franchise}</Badge>
                      </div>
                      <div className="flex items-center gap-2 text-sm">
                        <span className="text-muted-foreground">Confiança:</span>
                        <Badge variant={renameResult.confidence >= 80 ? "default" : "secondary"}>
                          {renameResult.confidence}%
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-2 italic">
                        {renameResult.reasoning}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button onClick={handleDownloadRenamed} disabled={isDownloading} size="sm">
                      {isDownloading ? (
                        <><Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Gerando...</>
                      ) : (
                        <><Download className="w-4 h-4 mr-1.5" /> Baixar ZIP Renomeado</>
                      )}
                    </Button>
                    <Button onClick={handleRename} variant="outline" size="sm" disabled={isRenaming}>
                      {isRenaming ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Refazer'}
                    </Button>
                  </div>
                </div>
              )}
            </Card>

            {/* FASE 3: Type Classification Panel */}
            <CharacterTypePanel
              charData={charData}
              classifyResult={classifyResult}
              onClassified={setClassifyResult}
            />

            {/* FASE 4: Movelist Generation Panel */}
            <MovelistPanel
              charData={charData}
              movelistResult={movelistResult}
              onGenerated={setMovelistResult}
            />

            {/* FASE 5: Difficulty Classification Panel */}
            <DifficultyPanel
              charData={charData}
              originalFile={originalFile}
              difficultyResult={difficultyResult}
              onClassified={setDifficultyResult}
              renameSlug={renameResult?.folderName}
            />

            <Tabs defaultValue="info" className="space-y-4">
              <TabsList>
                <TabsTrigger value="info">Informações</TabsTrigger>
                <TabsTrigger value="stats">Stats</TabsTrigger>
                <TabsTrigger value="moves">Golpes ({charData.cmd?.commands.length || 0})</TabsTrigger>
                <TabsTrigger value="files">Arquivos ({charData.files.length})</TabsTrigger>
              </TabsList>

              {/* INFO TAB */}
              <TabsContent value="info">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Card className="p-5 space-y-4">
                    <h3 className="font-semibold text-foreground flex items-center gap-2">
                      <User className="w-4 h-4" /> Dados do Personagem
                    </h3>
                    <div className="space-y-2 text-sm">
                      <InfoRow label="Nome" value={charData.def?.name} />
                      <InfoRow label="Display Name" value={charData.def?.displayname} />
                      <InfoRow label="Autor" value={charData.def?.author} />
                      <InfoRow label="Versão" value={charData.def?.versiondate} />
                      <InfoRow label="Pasta" value={charData.folderName} />
                      <InfoRow label="Paletas" value={charData.def?.palDefaults} />
                    </div>
                  </Card>

                  <Card className="p-5 space-y-4">
                    <h3 className="font-semibold text-foreground flex items-center gap-2">
                      <FolderOpen className="w-4 h-4" /> Arquivos Referenciados (.def)
                    </h3>
                    <div className="space-y-2 text-sm">
                      {charData.def?.files && Object.entries(charData.def.files).map(([key, val]) => (
                        <InfoRow key={key} label={key} value={val} />
                      ))}
                      {(!charData.def?.files || Object.keys(charData.def.files).length === 0) && (
                        <p className="text-muted-foreground italic">Nenhum arquivo referenciado encontrado</p>
                      )}
                    </div>
                  </Card>

                  {charData.def?.comments && charData.def.comments.length > 0 && (
                    <Card className="p-5 space-y-3 md:col-span-2">
                      <h3 className="font-semibold text-foreground">Comentários / História</h3>
                      <ScrollArea className="max-h-48">
                        <div className="space-y-1 text-xs text-muted-foreground font-mono">
                          {charData.def.comments.slice(0, 50).map((c, i) => (
                            <p key={i}>{c}</p>
                          ))}
                        </div>
                      </ScrollArea>
                    </Card>
                  )}
                </div>
              </TabsContent>

              {/* STATS TAB */}
              <TabsContent value="stats">
                {charData.cns ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Card className="p-5 space-y-4">
                      <h3 className="font-semibold text-foreground flex items-center gap-2">
                        <Shield className="w-4 h-4" /> Atributos Principais
                      </h3>
                      <div className="space-y-3">
                        <StatBar label="Life" value={charData.cns.stats.life} max={2000} icon={<Heart className="w-3.5 h-3.5 text-red-400" />} color="bg-red-500" />
                        <StatBar label="Power" value={charData.cns.stats.power} max={5000} icon={<Zap className="w-3.5 h-3.5 text-yellow-400" />} color="bg-yellow-500" />
                        <StatBar label="Attack" value={charData.cns.stats.attack} max={200} icon={<Swords className="w-3.5 h-3.5 text-orange-400" />} color="bg-orange-500" />
                        <StatBar label="Defence" value={charData.cns.stats.defence} max={200} icon={<Shield className="w-3.5 h-3.5 text-blue-400" />} color="bg-blue-500" />
                        <StatBar label="Fall Defence Up" value={charData.cns.stats.fallDefenceUp} max={100} icon={<Shield className="w-3.5 h-3.5 text-cyan-400" />} color="bg-cyan-500" />
                        <StatBar label="Air Juggle" value={charData.cns.stats.airjuggle} max={30} icon={<Zap className="w-3.5 h-3.5 text-purple-400" />} color="bg-purple-500" />
                      </div>
                    </Card>

                    <div className="space-y-4">
                      <Card className="p-5 space-y-3">
                        <h3 className="font-semibold text-foreground text-sm">Tamanho (Size)</h3>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <InfoRow label="X Scale" value={String(charData.cns.size.xscale)} />
                          <InfoRow label="Y Scale" value={String(charData.cns.size.yscale)} />
                          <InfoRow label="Height" value={String(charData.cns.size.height)} />
                          <InfoRow label="Ground Back" value={String(charData.cns.size.groundBack)} />
                          <InfoRow label="Ground Front" value={String(charData.cns.size.groundFront)} />
                        </div>
                      </Card>

                      <Card className="p-5 space-y-3">
                        <h3 className="font-semibold text-foreground text-sm">Movimento</h3>
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <InfoRow label="Air Jumps" value={String(charData.cns.movement.airjumpNum)} />
                          <InfoRow label="Air Jump Height" value={String(charData.cns.movement.airjumpHeight)} />
                          <InfoRow label="Y Accel" value={String(charData.cns.movement.yaccel)} />
                          <InfoRow label="Stand Friction" value={String(charData.cns.movement.standFriction)} />
                        </div>
                      </Card>
                    </div>
                  </div>
                ) : (
                  <Card className="p-8 text-center text-muted-foreground">
                    Nenhum arquivo .cns encontrado no ZIP
                  </Card>
                )}
              </TabsContent>

              {/* MOVES TAB */}
              <TabsContent value="moves">
                {charData.cmd && charData.cmd.commands.length > 0 ? (
                  <Card className="p-0 overflow-hidden">
                    <ScrollArea className="max-h-[500px]">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-[200px]">Nome do Golpe</TableHead>
                            <TableHead>Comando (MUGEN)</TableHead>
                            <TableHead>Comando (Legível)</TableHead>
                            <TableHead className="w-[80px] text-right">Tempo</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {charData.cmd.commands.map((cmd, i) => (
                            <TableRow key={i}>
                              <TableCell className="font-medium">{cmd.name}</TableCell>
                              <TableCell className="font-mono text-xs text-muted-foreground">{cmd.command}</TableCell>
                              <TableCell>
                                <Badge variant="secondary" className="font-mono text-xs">
                                  {cmd.commandReadable}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right text-muted-foreground">{cmd.time}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </ScrollArea>
                  </Card>
                ) : (
                  <Card className="p-8 text-center text-muted-foreground">
                    Nenhum arquivo .cmd encontrado ou nenhum golpe detectado
                  </Card>
                )}
              </TabsContent>

              {/* FILES TAB */}
              <TabsContent value="files">
                <Card className="p-0 overflow-hidden">
                  <ScrollArea className="max-h-[400px]">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Arquivo</TableHead>
                          <TableHead className="w-[100px]">Tipo</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {charData.files.map((f, i) => (
                          <TableRow key={i}>
                            <TableCell className="font-mono text-xs">{f.name}</TableCell>
                            <TableCell>
                              <Badge variant={f.type === 'other' ? 'outline' : 'default'} className="text-[10px]">
                                {f.type.toUpperCase()}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                </Card>
              </TabsContent>
            </Tabs>
          </>
        )}
      </div>
    </MugenLayout>
  );
}

// ==================== SUB-COMPONENTS ====================

function InfoRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex justify-between items-center py-1 border-b border-border/50 last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-foreground text-right max-w-[60%] truncate">
        {value || <span className="text-muted-foreground/50 italic">—</span>}
      </span>
    </div>
  );
}

function StatBar({ label, value, max, icon, color }: {
  label: string; value: number; max: number;
  icon: React.ReactNode; color: string;
}) {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          {icon} {label}
        </span>
        <span className="font-bold text-foreground">{value}</span>
      </div>
      <div className="h-2 rounded-full bg-secondary overflow-hidden">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
