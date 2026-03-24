/**
 * Local asset mapping for Group 9001 (VS Screen portrait).
 * These PNGs are bundled in the codebase — no Supabase storage needed.
 */

// Layer PNGs (mapped by manifest layer ID)
import BoxDoNome1 from '@/assets/9001/Box_do_Nome_1.png';
import BoxDoNome2 from '@/assets/9001/Box_do_Nome_2.png';
import Extreme from '@/assets/9001/Extreme.png';
import FrenteDoFundo2 from '@/assets/9001/Frente_do_fundo_2.png';
import Fundo1 from '@/assets/9001/Fundo_1.png';
import Fundo2 from '@/assets/9001/Fundo_2.png';
import FundoStatus1 from '@/assets/9001/Fundo_1-1.png';
import FundoStatus2 from '@/assets/9001/Fundo_2-2.png';
import FundoDoLogo1 from '@/assets/9001/Fundo_do_Logo_1.png';
import FundoDoLogo2 from '@/assets/9001/Fundo_do_Logo2.png';
import God from '@/assets/9001/God.png';
import Hard from '@/assets/9001/Hard.png';
import MoldePrata1 from '@/assets/9001/Molde_prata_1.png';
import MoldePrata2 from '@/assets/9001/molde_prata_2.png';
import Normal from '@/assets/9001/Normal.png';
import SetaAzul from '@/assets/9001/Seta_azul.png';
import SetaVermelho from '@/assets/9001/Seta_vermelho.png';
import SetasESoco1 from '@/assets/9001/Setas_e_soco_1.png';
import SetasESoco2 from '@/assets/9001/Setas_e_soco_2.png';
import Tracado1 from '@/assets/9001/Tracado_1.png';
import TrianguloVermelho from '@/assets/9001/Triangulo_Vermelho.png';
import TrianguloAzul from '@/assets/9001/Triangulo_azul.png';

// Special assets (not layer IDs — used separately)
import ability from '@/assets/9001/ability.png';
import moldeDoPers from '@/assets/9001/molde_do_personagem.png';
import moldeOv01 from '@/assets/9001/molde_01.png';
import moldeOv02 from '@/assets/9001/molde_02.png';
import moldeOv03 from '@/assets/9001/molde_03.png';
import moldeOv04 from '@/assets/9001/molde_04.png';
import moldeOv05 from '@/assets/9001/molde_05.png';
import moldeOv06 from '@/assets/9001/molde_06.png';

/**
 * Map from manifest layer ID → local image URL.
 * "Frente do fundo 1" reuses the same PNG as "Frente do fundo 2" (symmetric).
 * "Traçado 2" reuses "Traçado 1" (same mold, mirrored at render time).
 */
export const LOCAL_LAYER_ASSETS_9001: Record<string, string> = {
  'layer-28': Normal,
  'layer-29': Hard,
  'layer-30': Extreme,
  'layer-31': God,
  'layer-26': TrianguloVermelho,
  'layer-27': TrianguloAzul,
  'layer-7': Fundo1,
  'layer-1': Fundo2,
  'layer-8': FrenteDoFundo2, // P1 reuses same PNG
  'layer-2': FrenteDoFundo2,
  // layer-10 and layer-4 (Traçado / character slots) are NOT mapped here
  // — they get filled by the user-uploaded character PNG at runtime
  'layer-9': MoldePrata1,
  'layer-3': MoldePrata2,
  'layer-11': BoxDoNome1,
  'layer-5': BoxDoNome2,
  'layer-19': FundoDoLogo1,
  'layer-14': FundoDoLogo2,
  'layer-20': FundoStatus1,
  'layer-15': FundoStatus2,
  'layer-21': SetaVermelho,
  'layer-16': SetaAzul,
  'layer-23': SetasESoco1,
  'layer-18': SetasESoco2,
};

export const LOCAL_SPECIAL_ASSETS_9001 = {
  ability,
  moldeDoPers,
  overlayMolds: {
    1: moldeOv01,
    2: moldeOv02,
    3: moldeOv03,
    4: moldeOv04,
    5: moldeOv05,
    6: moldeOv06,
  } as Record<number, string>,
};
