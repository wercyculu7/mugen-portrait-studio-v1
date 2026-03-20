import { useState, useRef, useCallback } from 'react';
import {
  Upload, Download, FileArchive, Loader2,
  AlertCircle, CheckCircle2, Image as ImageIcon, X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';

interface PortraitSlot {
  file: File | null;
  preview: string | null;
}

const SLOT_LABELS: Record<number, string> = {
  0: '9000,0 — Portrait Grande',
  1: '9000,1 — Portrait Pequeno',
  2: '9000,2 — Portrait Extra 1',
  3: '9000,3 — Portrait Extra 2',
};

export function SffProcessor({ className }: { className?: string }) {
  const [sffFile, setSffFile] = useState<File | null>(null);
  const [portraits, setPortraits] = useState<Record<number, PortraitSlot>>({
    0: { file: null, preview: null },
    1: { file: null, preview: null },
    2: { file: null, preview: null },
    3: { file: null, preview: null },
  });
  const [processing, setProcessing] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultFilename, setResultFilename] = useState('edited.sff');

  const sffInputRef = useRef<HTMLInputElement>(null);
  const pngInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  const hasPngs = Object.values(portraits).some(s => s.file !== null);

  const handleSffDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.name.toLowerCase().endsWith('.sff')) {
      setSffFile(file);
      setError(null);
      setResultUrl(null);
    } else {
      setError('Selecione um arquivo .sff válido');
    }
  }, []);

  const handleSffSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSffFile(file);
      setError(null);
      setResultUrl(null);
    }
    e.target.value = '';
  }, []);

  const handlePngSelect = useCallback((slot: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const preview = URL.createObjectURL(file);
      setPortraits(prev => ({
        ...prev,
        [slot]: { file, preview },
      }));
      setError(null);
      setResultUrl(null);
    }
    e.target.value = '';
  }, []);

  const removePng = useCallback((slot: number) => {
    setPortraits(prev => {
      if (prev[slot].preview) URL.revokeObjectURL(prev[slot].preview!);
      return { ...prev, [slot]: { file: null, preview: null } };
    });
  }, []);

  const handleProcess = useCallback(async () => {
    if (!sffFile || !hasPngs) return;

    setProcessing(true);
    setError(null);
    setStatus('Enviando arquivos...');
    setResultUrl(null);

    try {
      const formData = new FormData();
      formData.append('sff', sffFile);

      let count = 0;
      for (let i = 0; i <= 3; i++) {
        if (portraits[i].file) {
          formData.append(`portrait_${i}`, portraits[i].file!);
          count++;
        }
      }

      setStatus(`Processando SFF com ${count} portrait(s)... isso pode levar alguns segundos`);

      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token || anonKey;

      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/process-sff`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'apikey': anonKey,
          },
          body: formData,
        }
      );

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errBody.error || `HTTP ${response.status}`);
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const filename = sffFile.name.replace(/\.sff$/i, '-edited.sff');

      setResultUrl(url);
      setResultFilename(filename);
      setStatus(`SFF processado com sucesso! ${(blob.size / 1024).toFixed(0)}KB`);
    } catch (err: any) {
      setError(err.message || 'Erro ao processar SFF');
      setStatus(null);
    } finally {
      setProcessing(false);
    }
  }, [sffFile, portraits, hasPngs]);

  const handleDownload = useCallback(() => {
    if (!resultUrl) return;
    const a = document.createElement('a');
    a.href = resultUrl;
    a.download = resultFilename;
    a.click();
  }, [resultUrl, resultFilename]);

  return (
    <div className={cn('rounded-xl border border-border bg-card overflow-hidden', className)}>
      {/* Header */}
      <div className="px-5 py-4 border-b border-border bg-muted/30">
        <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
          <FileArchive className="w-5 h-5 text-primary" />
          Injetor SFF v2
        </h3>
        <p className="text-xs text-muted-foreground mt-1">
          Faça upload do arquivo .sff + portraits PNG → receba o SFF editado pronto para uso
        </p>
      </div>

      <div className="p-5 space-y-5">
        {/* SFF Upload */}
        <div>
          <label className="text-sm font-medium text-foreground mb-2 block">
            1. Arquivo SFF do personagem
          </label>
          <input
            ref={sffInputRef}
            type="file"
            accept=".sff"
            className="hidden"
            onChange={handleSffSelect}
          />
          <div
            onDragOver={e => e.preventDefault()}
            onDrop={handleSffDrop}
            onClick={() => sffInputRef.current?.click()}
            className={cn(
              'border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors',
              sffFile
                ? 'border-primary/50 bg-primary/5'
                : 'border-border hover:border-primary/30 hover:bg-muted/20'
            )}
          >
            {sffFile ? (
              <div className="flex items-center justify-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-primary" />
                <div className="text-left">
                  <p className="text-sm font-medium text-foreground">{sffFile.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {(sffFile.size / 1024 / 1024).toFixed(2)} MB — clique para trocar
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <Upload className="w-8 h-8 text-muted-foreground mx-auto" />
                <p className="text-sm text-muted-foreground">
                  Arraste o arquivo <strong>.sff</strong> aqui ou clique para selecionar
                </p>
                <p className="text-xs text-muted-foreground/60">Máximo: 25MB</p>
              </div>
            )}
          </div>
        </div>

        {/* Portrait PNGs */}
        <div>
          <label className="text-sm font-medium text-foreground mb-2 block">
            2. Portraits PNG (pelo menos 1)
          </label>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map(slot => (
              <div key={slot} className="space-y-1.5">
                <input
                  ref={el => { pngInputRefs.current[slot] = el; }}
                  type="file"
                  accept="image/png"
                  className="hidden"
                  onChange={e => handlePngSelect(slot, e)}
                />
                <button
                  onClick={() => pngInputRefs.current[slot]?.click()}
                  className={cn(
                    'w-full aspect-[3/4] rounded-lg border-2 border-dashed transition-colors overflow-hidden relative',
                    portraits[slot].file
                      ? 'border-primary/50 bg-primary/5'
                      : 'border-border hover:border-primary/30 hover:bg-muted/20'
                  )}
                >
                  {portraits[slot].preview ? (
                    <>
                      <img
                        src={portraits[slot].preview!}
                        alt={`Portrait ${slot}`}
                        className="w-full h-full object-contain"
                      />
                      <button
                        onClick={e => { e.stopPropagation(); removePng(slot); }}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full gap-1 p-2">
                      <ImageIcon className="w-5 h-5 text-muted-foreground" />
                      <span className="text-[10px] text-muted-foreground text-center leading-tight">
                        {SLOT_LABELS[slot]}
                      </span>
                    </div>
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-center gap-2 text-destructive bg-destructive/10 rounded-lg p-3">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span className="text-xs">{error}</span>
          </div>
        )}

        {/* Status */}
        {status && !error && (
          <div className="flex items-center gap-2 text-primary bg-primary/10 rounded-lg p-3">
            {processing ? (
              <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            )}
            <span className="text-xs">{status}</span>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center gap-3">
          <Button
            onClick={handleProcess}
            disabled={!sffFile || !hasPngs || processing}
            className="gap-2"
          >
            {processing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileArchive className="w-4 h-4" />
            )}
            {processing ? 'Processando...' : 'Processar SFF'}
          </Button>

          {resultUrl && (
            <Button onClick={handleDownload} variant="outline" className="gap-2">
              <Download className="w-4 h-4" />
              Baixar {resultFilename}
            </Button>
          )}
        </div>

        {/* Info */}
        <div className="text-[11px] text-muted-foreground/60 space-y-1 border-t border-border pt-3">
          <p>• Suporta apenas SFF v2 (MUGEN 1.0/1.1) com sprites 24/32 bits</p>
          <p>• Remove automaticamente os sprites antigos do grupo 9000 (índices 0-3)</p>
          <p>• Arquivos acima de 25MB devem ser editados manualmente no Fighter Factory</p>
          <p>• Os PNGs são injetados como PNG32 (32 bits com transparência)</p>
        </div>
      </div>
    </div>
  );
}
