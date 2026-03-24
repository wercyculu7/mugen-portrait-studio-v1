import { useState, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FolderUp, CheckCircle, Loader2 } from 'lucide-react';
import { MugenLayout } from '@/components/MugenLayout';
import { PortraitCompositor } from '@/components/PortraitCompositor';
import { PortraitBanner9000 } from '@/components/PortraitBanner9000';
import { PortraitSmall9002 } from '@/components/PortraitSmall9002';
import { PortraitFull9003 } from '@/components/PortraitFull9003';
import { SffProcessor } from '@/components/SffProcessor';
import { getManifest } from '@/lib/portraitManifest';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';

const BUCKET = 'layer-pngs';

export default function PortraitGeneratorPage() {
  const [searchParams] = useSearchParams();
  const gameId = searchParams.get('game') ?? undefined;

  const manifest9001 = getManifest('9001');

  const [sharedCharImg, setSharedCharImg] = useState<HTMLImageElement | null>(null);
  const [sharedTexts, setSharedTexts] = useState<Record<string, string>>({});
  const [bannerCharAlign, setBannerCharAlign] = useState({ scale: 2.40, offsetX: 0, offsetY: -75 });

  // Bulk upload state
  const bulkInputRef = useRef<HTMLInputElement>(null);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [bulkProgress, setBulkProgress] = useState('');
  const [bulkDone, setBulkDone] = useState(false);
  const [bulkLocalFiles, setBulkLocalFiles] = useState<File[]>([]);

  const handleCharChange = useCallback((img: HTMLImageElement | null) => {
    setSharedCharImg(img);
  }, []);

  const handleTextsChange = useCallback((texts: Record<string, string>) => {
    setSharedTexts(texts);
  }, []);

  const handleBulkUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setBulkUploading(true);
    setBulkDone(false);
    setBulkProgress(`0 / ${files.length}`);

    const storagePath = manifest9001?.storagePath ?? 'group-9001';
    let uploaded = 0;
    const errors: string[] = [];

    for (const file of Array.from(files)) {
      const fileName = file.name.toLowerCase().endsWith('.png') ? file.name : `${file.name}.png`;
      const path = `${storagePath}/${fileName}`;

      try {
        const { error: upErr } = await supabase.storage
          .from(BUCKET)
          .upload(path, file, { upsert: true, contentType: 'image/png' });
        if (upErr) throw upErr;
        uploaded++;
      } catch (err: any) {
        console.error(`Upload falhou para ${file.name}:`, err);
        errors.push(`${file.name}: ${err.message}`);
      }
      setBulkProgress(`${uploaded} / ${files.length}`);
    }

    setBulkUploading(false);
    setBulkDone(true);
    setBulkProgress(
      errors.length > 0
        ? `${uploaded} enviados, ${errors.length} erros`
        : `${uploaded} arquivos enviados com sucesso!`
    );

    if (bulkInputRef.current) bulkInputRef.current.value = '';

    // Auto-reload page after 2s so compositor picks up the new PNGs
    setTimeout(() => window.location.reload(), 2000);
  }, [manifest9001]);

  return (
    <MugenLayout>
      <div className="p-8 max-w-6xl mx-auto">
        <div className="mb-8 flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Gerador de Portraits</h1>
            <p className="text-muted-foreground mt-1">
              Compositor automático — associe o PNG do personagem, edite textos e exporte
            </p>
          </div>

          {/* Bulk PNG upload */}
          <div className="flex flex-col items-end gap-2">
            <input
              ref={bulkInputRef}
              type="file"
              accept=".png"
              multiple
              className="hidden"
              onChange={handleBulkUpload}
            />
            <Button
              variant="outline"
              disabled={bulkUploading}
              onClick={() => bulkInputRef.current?.click()}
              className="gap-2"
            >
              {bulkUploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : bulkDone ? (
                <CheckCircle className="w-4 h-4 text-primary" />
              ) : (
                <FolderUp className="w-4 h-4" />
              )}
              Upload PNGs em lote (9001)
            </Button>
            {bulkProgress && (
              <span className="text-xs text-muted-foreground">{bulkProgress}</span>
            )}
          </div>
        </div>

        {/* === Grupo 9001 — VS Screen === */}
        {manifest9001 && (
          <div className="mb-10">
            <h2 className="text-xl font-semibold text-foreground mb-4">
              Portrait 9000,1 — VS Screen
              <span className="text-sm font-normal text-muted-foreground ml-2">3840×1080</span>
            </h2>
            <PortraitCompositor
              manifest={manifest9001}
              initialGameId={gameId}
              onCharacterImageChange={handleCharChange}
              onTextsChange={handleTextsChange}
            />
          </div>
        )}

        {/* === Grupo 9000,0 — Banner / Character Select === */}
        <div className="mb-10">
          <h2 className="text-xl font-semibold text-foreground mb-4">
            Portrait 9000,0 — Banner
            <span className="text-sm font-normal text-muted-foreground ml-2">3840×476</span>
          </h2>
          <PortraitBanner9000
            characterImage={sharedCharImg}
            characterName={sharedTexts['shared-name'] || ''}
            onCharAlignChange={setBannerCharAlign}
          />
        </div>

        {/* === 9002 + 9003 lado a lado === */}
        <div className="mb-10 grid grid-cols-2 gap-8">
          <div>
            <h2 className="text-xl font-semibold text-foreground mb-4">
              Portrait 9000,2 — Ícone
              <span className="text-sm font-normal text-muted-foreground ml-2">200×200</span>
            </h2>
            <PortraitSmall9002 characterImage={sharedCharImg} charAlign={bannerCharAlign} />
          </div>
          <div>
            <h2 className="text-xl font-semibold text-foreground mb-4">
              Portrait 9000,3 — Full
              <span className="text-sm font-normal text-muted-foreground ml-2">768×1366</span>
            </h2>
            <PortraitFull9003 characterImage={sharedCharImg} />
          </div>
        </div>

        {/* SFF Injector */}
        <div className="mt-8">
          <SffProcessor />
        </div>
      </div>
    </MugenLayout>
  );
}