

## Plano: Molde do Personagem como Máscara de Recorte

### O que vai acontecer

O PNG do molde (`molde_do_personagem.png`) será usado como **máscara de recorte** para os slots de personagem. Quando você subir um PNG de personagem (reto), ele será automaticamente recortado dentro da forma do molde (torta). O personagem não vai passar acima de Y=142px.

### Passos

1. **Copiar o molde para o projeto** — salvar `molde_do_personagem.png` em `src/assets/` para uso direto no código

2. **Adicionar campo `clipMask` no ManifestLayer** (`portraitManifest.ts`)
   - Novo campo opcional `clipMaskAsset?: string` nos slots de character
   - Limite superior `clipTopY?: number` = 142 para impedir o personagem de passar da linha

3. **Criar lógica de máscara no compositor** (`PortraitCompositor.tsx`)
   - Para cada slot de personagem com `clipMaskAsset`:
     - Criar um canvas temporário (offscreen)
     - Desenhar o personagem nesse canvas (respeitando o limite Y=142)
     - Aplicar o molde com `globalCompositeOperation = 'destination-in'` — isso recorta o personagem na forma do molde
     - Desenhar o resultado no canvas principal com a transform correta
   - No preview DOM: usar CSS `mask-image` com o mesmo molde PNG

4. **Aplicar nos dois lados** — P1 e P2 usam o mesmo molde (P2 pode ser espelhado se necessário)

5. **Ajustar ordem de renderização**
   - Character (recortado pelo molde): renderOrder 5
   - Molde prata (frame metálico por cima): renderOrder 6 (já está assim)
   - Difficulty: renderOrder 15 (já está na frente)

### Resultado
- Personagem reto → entra no molde torto → fica recortado automaticamente
- Não passa de Y=142px
- Molde prata fica por cima como frame
- Funciona nos dois lados (P1 e P2)

### Arquivos afetados
- `src/assets/molde_do_personagem.png` (novo)
- `src/lib/portraitManifest.ts` (adicionar clipMask nos character slots)
- `src/components/PortraitCompositor.tsx` (lógica de máscara + limite Y)

