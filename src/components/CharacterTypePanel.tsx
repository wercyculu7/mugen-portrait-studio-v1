import { useState, useCallback } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { MugenCharacterData } from '@/lib/mugenParser';
import { normalizeClassifyResult } from '@/lib/aiReasoning';

import iconFire from '@/assets/icons/type-fire.png';
import iconIce from '@/assets/icons/type-ice.png';
import iconThunder from '@/assets/icons/type-thunder.png';
import iconWind from '@/assets/icons/type-wind.png';
import iconAqua from '@/assets/icons/type-aqua.png';
import iconDark from '@/assets/icons/type-dark.png';
import iconLight from '@/assets/icons/type-light.png';
import iconSpirit from '@/assets/icons/type-spirit.png';
import iconEdge from '@/assets/icons/type-edge.png';
import iconRanger from '@/assets/icons/type-ranger.png';
import iconBrawler from '@/assets/icons/type-brawler.png';
import iconPsycho from '@/assets/icons/type-psycho.png';
import iconSpeed from '@/assets/icons/type-speed.png';
import iconGuard from '@/assets/icons/type-guard.png';
import iconFlux from '@/assets/icons/type-flux.png';
import iconNature from '@/assets/icons/type-nature.png';
import iconPoison from '@/assets/icons/type-poison.png';
import iconEarth from '@/assets/icons/type-earth.png';
import iconSolar from '@/assets/icons/type-solar.png';
import iconLunar from '@/assets/icons/type-lunar.png';
import iconCosmic from '@/assets/icons/type-cosmic.png';
import iconBio from '@/assets/icons/type-bio.png';
import iconToxic from '@/assets/icons/type-toxic.png';
import iconFrost from '@/assets/icons/type-frost.png';
import iconHellfire from '@/assets/icons/type-hellfire.png';
import iconTech from '@/assets/icons/type-tech.png';
import iconArcane from '@/assets/icons/type-arcane.png';
import iconEnergy from '@/assets/icons/type-energy.png';
import iconMind from '@/assets/icons/type-mind.png';
import iconStealth from '@/assets/icons/type-stealth.png';
import iconVital from '@/assets/icons/type-vital.png';
import iconHex from '@/assets/icons/type-hex.png';
import iconDragon from '@/assets/icons/type-dragon.png';
import iconHoly from '@/assets/icons/type-holy.png';
import iconStorm from '@/assets/icons/type-storm.png';
import iconDefense from '@/assets/icons/type-defense.png';
import iconPrecision from '@/assets/icons/type-precision.png';
import iconBurst from '@/assets/icons/type-burst.png';
import iconAlchemy from '@/assets/icons/type-alchemy.png';
import iconRune from '@/assets/icons/type-rune.png';
import iconGravity from '@/assets/icons/type-gravity.png';
import iconVoid from '@/assets/icons/type-void.png';
import iconShadow from '@/assets/icons/type-shadow.png';
import iconRadiant from '@/assets/icons/type-radiant.png';
import iconCrystal from '@/assets/icons/type-crystal.png';
import iconWood from '@/assets/icons/type-wood.png';
import iconMagma from '@/assets/icons/type-magma.png';
import iconGlacier from '@/assets/icons/type-glacier.png';
import iconTempest from '@/assets/icons/type-tempest.png';
import iconAbyss from '@/assets/icons/type-abyss.png';
import iconCurseEye from '@/assets/icons/type-curse-eye.png';
import iconControl from '@/assets/icons/type-control.png';
import iconTrickster from '@/assets/icons/type-trickster.png';

export interface ClassifyResult {
  primaryType: string;
  secondaryType: string | null;
  confidence: number;
  reasoning: string;
}

interface CharacterTypePanelProps {
  charData: MugenCharacterData;
  classifyResult: ClassifyResult | null;
  onClassified: (result: ClassifyResult) => void;
}

const TYPE_MAP: Record<string, { icon: string; label: string; color: string }> = {
  fire: { icon: iconFire, label: 'Fire', color: '#FF4500' },
  ice: { icon: iconIce, label: 'Ice', color: '#00BFFF' },
  thunder: { icon: iconThunder, label: 'Thunder', color: '#FFD700' },
  wind: { icon: iconWind, label: 'Wind', color: '#90EE90' },
  aqua: { icon: iconAqua, label: 'Aqua', color: '#1E90FF' },
  dark: { icon: iconDark, label: 'Dark', color: '#8B00FF' },
  light: { icon: iconLight, label: 'Light', color: '#FFFACD' },
  necro: { icon: iconPoison, label: 'Necro', color: '#9ACD32' },
  blade: { icon: iconEdge, label: 'Blade', color: '#C0C0C0' },
  gunner: { icon: iconPrecision, label: 'Gunner', color: '#CD5C5C' },
  spirit: { icon: iconSpirit, label: 'Spirit', color: '#E0FFFF' },
  edge: { icon: iconEdge, label: 'Edge', color: '#C0C0C0' },
  ranger: { icon: iconRanger, label: 'Ranger', color: '#228B22' },
  brawler: { icon: iconBrawler, label: 'Brawler', color: '#FF8C00' },
  psycho: { icon: iconPsycho, label: 'Psycho', color: '#DA70D6' },
  speed: { icon: iconSpeed, label: 'Speed', color: '#00FF7F' },
  guard: { icon: iconGuard, label: 'Guard', color: '#4682B4' },
  chaos: { icon: iconFlux, label: 'Chaos', color: '#FF00AC' },
  flux: { icon: iconFlux, label: 'Flux', color: '#FF00AC' },
  nature: { icon: iconNature, label: 'Nature', color: '#32CD32' },
  poison: { icon: iconPoison, label: 'Poison', color: '#9ACD32' },
  earth: { icon: iconEarth, label: 'Earth', color: '#8B4513' },
  solar: { icon: iconSolar, label: 'Solar', color: '#FFA500' },
  lunar: { icon: iconLunar, label: 'Lunar', color: '#B0C4DE' },
  cosmic: { icon: iconCosmic, label: 'Cosmic', color: '#7B68EE' },
  bio: { icon: iconBio, label: 'Bio', color: '#00FA9A' },
  toxic: { icon: iconToxic, label: 'Toxic', color: '#ADFF2F' },
  frost: { icon: iconFrost, label: 'Frost', color: '#ADD8E6' },
  hellfire: { icon: iconHellfire, label: 'Infernal', color: '#8B0000' },
  tech: { icon: iconTech, label: 'Tech', color: '#708090' },
  arcane: { icon: iconArcane, label: 'Arcane', color: '#4B0082' },
  energy: { icon: iconEnergy, label: 'Energy', color: '#00CED1' },
  mind: { icon: iconMind, label: 'Mind', color: '#FF69B4' },
  stealth: { icon: iconStealth, label: 'Stealth', color: '#2F4F4F' },
  vital: { icon: iconVital, label: 'Vital', color: '#DC143C' },
  hex: { icon: iconHex, label: 'Hex', color: '#9932CC' },
  dragon: { icon: iconDragon, label: 'Dragon', color: '#B22222' },
  holy: { icon: iconHoly, label: 'Holy', color: '#FFD700' },
  storm: { icon: iconStorm, label: 'Storm', color: '#778899' },
  defense: { icon: iconDefense, label: 'Defense', color: '#A9A9A9' },
  precision: { icon: iconPrecision, label: 'Precision', color: '#CD5C5C' },
  burst: { icon: iconBurst, label: 'Burst', color: '#FF6347' },
  alchemy: { icon: iconAlchemy, label: 'Alchemy', color: '#2E8B57' },
  rune: { icon: iconRune, label: 'Runa', color: '#20B2AA' },
  gravity: { icon: iconGravity, label: 'Gravity', color: '#6A5ACD' },
  void: { icon: iconVoid, label: 'Void', color: '#191970' },
  shadow: { icon: iconShadow, label: 'Shadow', color: '#36454F' },
  radiant: { icon: iconRadiant, label: 'Radiant', color: '#FAFAD2' },
  crystal: { icon: iconCrystal, label: 'Crystal', color: '#40E0D0' },
  wood: { icon: iconWood, label: 'Madeira', color: '#DEB887' },
  magma: { icon: iconMagma, label: 'Magma', color: '#FF4500' },
  glacier: { icon: iconGlacier, label: 'Glacier', color: '#B0E0E6' },
  tempest: { icon: iconTempest, label: 'Tempest', color: '#5F9EA0' },
  abyss: { icon: iconAbyss, label: 'Abyss', color: '#000080' },
  curse_eye: { icon: iconCurseEye, label: 'Curse Eye', color: '#800020' },
  control: { icon: iconControl, label: 'Control', color: '#4169E1' },
  trickster: { icon: iconTrickster, label: 'Trickster', color: '#9370DB' },
};

export function CharacterTypePanel({ charData, classifyResult, onClassified }: CharacterTypePanelProps) {
  const [isClassifying, setIsClassifying] = useState(false);

  const handleClassify = useCallback(async () => {
    if (!charData?.def) return;
    setIsClassifying(true);

    try {
      const moveNames = charData.cmd?.commands.map((command) => command.name) || [];
      const { data, error } = await supabase.functions.invoke('classify-character', {
        body: {
          name: charData.def.name,
          displayname: charData.def.displayname,
          author: charData.def.author,
          folderName: charData.folderName,
          comments: charData.def.comments,
          moveNames,
          documentationFiles: charData.documentationFiles,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const normalizedData = normalizeClassifyResult(data as ClassifyResult, {
        name: charData.def.name,
        displayname: charData.def.displayname,
        folderName: charData.folderName,
        comments: charData.def.comments,
        moveNames,
        documentationFiles: charData.documentationFiles,
      });

      onClassified(normalizedData);
      const primary = TYPE_MAP[normalizedData.primaryType];
      const secondary = normalizedData.secondaryType ? TYPE_MAP[normalizedData.secondaryType] : null;
      toast.success(`Tipo: ${primary?.label}${secondary ? ` + ${secondary.label}` : ''}`);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Erro ao classificar tipo');
    } finally {
      setIsClassifying(false);
    }
  }, [charData, onClassified]);

  const renderTypeBadge = (typeId: string) => {
    const typeData = TYPE_MAP[typeId];
    if (!typeData) return null;

    return (
      <div className="flex items-center gap-2 rounded-lg border px-3 py-2" style={{ borderColor: typeData.color, backgroundColor: `${typeData.color}15` }}>
        <img src={typeData.icon} alt={typeData.label} className="h-6 w-6 object-contain" />
        <span className="text-sm font-bold" style={{ color: typeData.color }}>{typeData.label}</span>
      </div>
    );
  };

  return (
    <Card className="space-y-4 border-accent/30 bg-accent/5 p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-accent" />
          <h3 className="font-semibold text-foreground">Classificação de Tipo (IA)</h3>
        </div>
        {!classifyResult && (
          <Button onClick={handleClassify} disabled={isClassifying} size="sm" variant="secondary">
            {isClassifying ? (
              <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Classificando...</>
            ) : (
              <><Sparkles className="mr-1.5 h-4 w-4" /> Classificar Tipo</>
            )}
          </Button>
        )}
      </div>

      {!classifyResult && !isClassifying && (
        <p className="text-sm text-muted-foreground">
          A IA analisa golpes, metadados e documentos da pasta para determinar o tipo principal do personagem.
        </p>
      )}

      {classifyResult && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-muted-foreground">Tipo:</span>
            {renderTypeBadge(classifyResult.primaryType)}
            {classifyResult.secondaryType && (
              <>
                <span className="text-xs text-muted-foreground">+</span>
                {renderTypeBadge(classifyResult.secondaryType)}
              </>
            )}
          </div>

          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Confiança:</span>
            <Badge variant={classifyResult.confidence >= 80 ? 'default' : 'secondary'}>
              {classifyResult.confidence}%
            </Badge>
          </div>

          <p className="text-xs italic text-muted-foreground">{classifyResult.reasoning}</p>

          <Button onClick={handleClassify} variant="outline" size="sm" disabled={isClassifying}>
            {isClassifying ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Reclassificar'}
          </Button>
        </div>
      )}
    </Card>
  );
}

export { TYPE_MAP };