import { useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MugenLayout } from '@/components/MugenLayout';
import { PortraitCompositor } from '@/components/PortraitCompositor';
import { PortraitBanner9000 } from '@/components/PortraitBanner9000';
import { SffProcessor } from '@/components/SffProcessor';
import { getManifest } from '@/lib/portraitManifest';

export default function PortraitGeneratorPage() {
  const [searchParams] = useSearchParams();
  const gameId = searchParams.get('game') ?? undefined;

  const manifest9001 = getManifest('9001');

  // Shared state synced from the 9001 compositor
  const [sharedCharImg, setSharedCharImg] = useState<HTMLImageElement | null>(null);
  const [sharedTexts, setSharedTexts] = useState<Record<string, string>>({});

  const handleCharChange = useCallback((img: HTMLImageElement | null) => {
    setSharedCharImg(img);
  }, []);

  const handleTextsChange = useCallback((texts: Record<string, string>) => {
    setSharedTexts(texts);
  }, []);

  return (
    <MugenLayout>
      <div className="p-8 max-w-6xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Gerador de Portraits</h1>
          <p className="text-muted-foreground mt-1">
            Compositor automático — associe o PNG do personagem, edite textos e exporte
          </p>
        </div>

        {/* === Grupo 9001 — VS Screen === */}
        {manifest9001 && (
          <div className="mb-10">
            <h2 className="text-xl font-semibold text-foreground mb-4">
              Portrait 9001 — VS Screen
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
          />
        </div>

        {/* SFF Injector */}
        <div className="mt-8">
          <SffProcessor />
        </div>
      </div>
    </MugenLayout>
  );
}