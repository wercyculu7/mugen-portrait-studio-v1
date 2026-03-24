import { useState, useCallback, useRef } from 'react';
import { MugenLayout } from '@/components/MugenLayout';
import { StagingProvider, useStagingContext } from '@/contexts/StagingContext';
import { type StagingCharacter, type StagingStatus, type CharacterName, buildFinalName } from '@/types/staging';
import { Upload, Search, Check, AlertTriangle, Clock, Filter, FileText, Trash2, ChevronUp, ChevronDown, Loader2, Shield, Heart, Zap, Swords, Flame, Snowflake, BoltIcon as Lightning, Wind, Droplets, Moon, Sun, Skull, Brain, Sparkles, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from 'sonner';

// Power icons map
const powerIcons: Record<string, any> = {
  'Fogo': Flame,
  'Gelo': Snowflake,
  'Eletricidade': Lightning,
  'Vento': Wind,
  'Água': Droplets,
  'Trevas': Moon,
  'Luz': Sun,
  'Veneno': Skull,
  'Psíquico': Brain,
  'Ki/Energia': Sparkles,
};

const classificationColors: Record<string, string> = {
  normal: 'bg-green-500/20 text-green-400 border-green-500/30',
  hard: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  extreme: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  god: 'bg-red-500/20 text-red-400 border-red-500/30',
};

const statusIcons: Record<StagingStatus, any> = {
  pendente: Clock,
  aprovado: Check,
  ajustar: AlertTriangle,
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
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    // Check for folder via webkitGetAsEntry
    const items = e.dataTransfer.items;
    const files: File[] = [];
    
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
    // Future: trigger actual file renaming here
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
            <div className="flex items-center justify-between">
              <TabsList>
                <TabsTrigger value="list">Lista ({ctx.characters.length})</TabsTrigger>
                <TabsTrigger value="preview">Select.def Preview</TabsTrigger>
              </TabsList>

              <div className="flex items-center gap-2">
                {/* Filter */}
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

                {/* Counters */}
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

                <Button variant="destructive" size="sm" onClick={ctx.clearAll}>
                  <Trash2 className="w-3.5 h-3.5 mr-1" /> Limpar
                </Button>
              </div>
            </div>

            {/* LIST TAB */}
            <TabsContent value="list" className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Characters Table */}
                <div className="lg:col-span-2">
                  <Card className="overflow-hidden">
                    <ScrollArea className="max-h-[600px]">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-12">#</TableHead>
                            <TableHead>Nome Final</TableHead>
                            <TableHead className="w-16">Life</TableHead>
                            <TableHead className="w-16">Power</TableHead>
                            <TableHead className="w-16">Atk</TableHead>
                            <TableHead className="w-12">Lvl</TableHead>
                            <TableHead className="w-20">Tipo</TableHead>
                            <TableHead className="w-24">Status</TableHead>
                            <TableHead className="w-16">Ações</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredChars.map(char => {
                            const StatusIcon = statusIcons[char.status];
                            return (
                              <TableRow
                                key={char.id}
                                className={`cursor-pointer transition-colors ${selectedId === char.id ? 'bg-primary/10' : 'hover:bg-muted/50'}`}
                                onClick={() => setSelectedId(char.id)}
                              >
                                <TableCell className="font-mono text-xs text-muted-foreground">{char.order}</TableCell>
                                <TableCell>
                                  <div>
                                    <span className="font-medium text-sm">{char.finalName}</span>
                                    {char.originalFolderName !== char.finalName && (
                                      <span className="text-xs text-muted-foreground ml-2 line-through">{char.originalFolderName}</span>
                                    )}
                                  </div>
                                  {char.detectedPowers.length > 0 && (
                                    <div className="flex gap-1 mt-0.5">
                                      {char.detectedPowers.map(p => {
                                        const Icon = powerIcons[p] || Sparkles;
                                        return (
                                          <span key={p} className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                                            <Icon className="w-3 h-3" />
                                          </span>
                                        );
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
                                  <Badge variant="outline" className="text-[10px] px-1.5">
                                    L{char.level}
                                  </Badge>
                                </TableCell>
                                <TableCell>
                                  <Badge className={`text-[10px] px-1.5 border ${classificationColors[char.classification]}`}>
                                    {char.classification.toUpperCase()}
                                  </Badge>
                                </TableCell>
                                <TableCell>
                                  <Badge className={`text-[10px] px-1.5 border ${statusColors[char.status]}`}>
                                    <StatusIcon className="w-3 h-3 mr-0.5" />
                                    {char.status}
                                  </Badge>
                                </TableCell>
                                <TableCell>
                                  <div className="flex gap-0.5">
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-6 w-6"
                                      onClick={(e) => { e.stopPropagation(); ctx.reorderCharacter(char.id, char.order - 1); }}
                                      disabled={char.order <= 1}
                                    >
                                      <ChevronUp className="w-3 h-3" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-6 w-6"
                                      onClick={(e) => { e.stopPropagation(); ctx.reorderCharacter(char.id, char.order + 1); }}
                                      disabled={char.order >= ctx.characters.length}
                                    >
                                      <ChevronDown className="w-3 h-3" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-6 w-6 text-destructive"
                                      onClick={(e) => { e.stopPropagation(); ctx.removeCharacter(char.id); }}
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </Button>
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
                <div className="lg:col-span-1">
                  {selectedChar ? (
                    <CharacterEditPanel char={selectedChar} />
                  ) : (
                    <Card className="p-8 flex flex-col items-center justify-center text-center min-h-[300px]">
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
                  if (valid) {
                    toast.success('Tudo validado! Pode aplicar.');
                  } else {
                    errors.forEach(e => toast.error(e));
                  }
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
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-primary" />
                  <h3 className="font-semibold text-foreground">Preview do select.def</h3>
                </div>
                <ScrollArea className="max-h-[500px]">
                  <pre className="text-xs font-mono bg-background/50 p-4 rounded-lg border border-border whitespace-pre-wrap">
                    {ctx.getSelectDefPreview() || '; Nenhum personagem no staging'}
                  </pre>
                </ScrollArea>
                <p className="text-xs text-muted-foreground">
                  Personagens com status "ajustar" são excluídos da prévia.
                </p>
              </Card>
            </TabsContent>
          </Tabs>
        )}
      </div>
    </MugenLayout>
  );
}

/** Detail/edit panel for a single character */
function CharacterEditPanel({ char }: { char: StagingCharacter }) {
  const ctx = useStagingContext();

  const handleNameChange = (field: keyof CharacterName, value: string | number) => {
    const updated = { ...char.nameStructure, [field]: value };
    ctx.updateCharacterName(char.id, updated);
  };

  return (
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
            <Input
              value={char.nameStructure.base}
              onChange={e => handleNameChange('base', e.target.value)}
              className="h-8 text-xs font-mono"
            />
          </div>
          <div>
            <label className="text-[10px] text-muted-foreground">Versão</label>
            <Input
              value={char.nameStructure.version}
              onChange={e => handleNameChange('version', e.target.value)}
              className="h-8 text-xs font-mono"
            />
          </div>
          <div>
            <label className="text-[10px] text-muted-foreground">Estilo</label>
            <Input
              value={char.nameStructure.style}
              onChange={e => handleNameChange('style', e.target.value)}
              className="h-8 text-xs font-mono"
              placeholder="cvs, svc, etc"
            />
          </div>
          <div>
            <label className="text-[10px] text-muted-foreground">V (número)</label>
            <Input
              type="number"
              min={0}
              value={char.nameStructure.vNumber}
              onChange={e => handleNameChange('vNumber', parseInt(e.target.value) || 0)}
              className="h-8 text-xs font-mono"
            />
          </div>
        </div>
        <div className="flex items-center gap-2 mt-1">
          <span className="text-[10px] text-muted-foreground">Resultado:</span>
          <Badge className="font-mono text-xs">{char.finalName}</Badge>
        </div>
      </div>

      {/* Display name */}
      <div>
        <label className="text-xs font-medium text-muted-foreground">Display Name</label>
        <Input
          value={char.displayName}
          onChange={e => ctx.updateCharacter(char.id, { displayName: e.target.value })}
          className="h-8 text-xs mt-1"
        />
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-2">
        <div className="flex items-center gap-1.5 text-xs">
          <Heart className="w-3.5 h-3.5 text-red-400" />
          <span className="text-muted-foreground">Life:</span>
          <span className="font-mono font-semibold">{char.life}</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <Zap className="w-3.5 h-3.5 text-yellow-400" />
          <span className="text-muted-foreground">Power:</span>
          <span className="font-mono font-semibold">{char.power}</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <Swords className="w-3.5 h-3.5 text-orange-400" />
          <span className="text-muted-foreground">Atk:</span>
          <span className="font-mono font-semibold">{char.attack}</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <Shield className="w-3.5 h-3.5 text-blue-400" />
          <span className="text-muted-foreground">Def:</span>
          <span className="font-mono font-semibold">{char.defence}</span>
        </div>
      </div>

      {/* Level & Classification */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1">
          <span className="text-xs text-muted-foreground">Level:</span>
          <Badge variant="outline" className="text-xs">L{char.level}</Badge>
        </div>
        <Select
          value={char.classification}
          onValueChange={v => ctx.updateCharacter(char.id, { classification: v as any })}
        >
          <SelectTrigger className="h-7 w-28 text-[10px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="normal">NORMAL</SelectItem>
            <SelectItem value="hard">HARD</SelectItem>
            <SelectItem value="extreme">EXTREME</SelectItem>
            <SelectItem value="god">GOD</SelectItem>
          </SelectContent>
        </Select>
        {char.classification !== char.classificationSuggested && (
          <span className="text-[10px] text-muted-foreground">(sugerido: {char.classificationSuggested})</span>
        )}
      </div>

      {/* Powers */}
      {char.detectedPowers.length > 0 && (
        <div>
          <label className="text-xs font-medium text-muted-foreground">Poderes Detectados</label>
          <div className="flex flex-wrap gap-1 mt-1">
            {char.detectedPowers.map(p => {
              const Icon = powerIcons[p] || Sparkles;
              return (
                <Badge key={p} variant="secondary" className="text-[10px] gap-1">
                  <Icon className="w-3 h-3" /> {p}
                </Badge>
              );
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
          <Button
            size="sm"
            variant={char.status === 'aprovado' ? 'default' : 'outline'}
            onClick={() => ctx.setStatus(char.id, 'aprovado')}
            className="flex-1 text-xs h-8"
          >
            <Check className="w-3.5 h-3.5 mr-1" /> Aprovado
          </Button>
          <Button
            size="sm"
            variant={char.status === 'ajustar' ? 'destructive' : 'outline'}
            onClick={() => ctx.setStatus(char.id, 'ajustar')}
            className="flex-1 text-xs h-8"
          >
            <AlertTriangle className="w-3.5 h-3.5 mr-1" /> Ajustar
          </Button>
          <Button
            size="sm"
            variant={char.status === 'pendente' ? 'secondary' : 'outline'}
            onClick={() => ctx.setStatus(char.id, 'pendente')}
            className="flex-1 text-xs h-8"
          >
            <Clock className="w-3.5 h-3.5 mr-1" /> Pendente
          </Button>
        </div>
      </div>
    </Card>
  );
}

export default function StagingPage() {
  return (
    <StagingProvider>
      <StagingPageContent />
    </StagingProvider>
  );
}
