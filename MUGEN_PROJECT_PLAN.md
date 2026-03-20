# Projeto MUGEN - Planejamento

## Resumo
Sistema web para automatizar a criação de portraits de personagens MUGEN e site/vitrine de personagens.

---

## Funcionalidades Planejadas

### 1. Gerador de Portraits
- Upload de imagem do personagem
- Template com **dois lados** (normal e espelhado/invertido)
- Imagem centralizada automaticamente em cada lado
- Campos de texto preenchidos automaticamente nos dois lados (ex: nome do personagem, "Power Life", etc.)
- Baseado em **camadas** (similar ao PSD): cada camada tem uma função (texto, imagem, etc.)
- **Exportação em PNG transparente** via Canvas HTML5
- O usuário baixa o PNG e insere manualmente no SFF (Fighter Factory) nos grupos 9000, 9001, 9002

### 2. Parser de Arquivos MUGEN
- **Arrastar e soltar** arquivos `.cns` e `.def` no sistema
- Parser automático do formato `chave = valor` (não precisa de IA para isso)
- Extração de stats: `life`, `power`, `attack`, `defence`, `fall.defence_up`, `airjuggle`, etc.
- Seções parseadas: `[Data]`, `[Size]`, `[Velocity]`, `[Movement]`, etc.
- Os valores extraídos preenchem automaticamente os campos do portrait e da página do site

### 3. Site/Vitrine de Personagens
- Página individual gerada automaticamente para cada personagem
- Mesmas imagens do portrait usadas no site
- **IA para gerar descrição** do personagem baseada nos stats do `.cns`
- Publicação com um clique — portrait + página do site
- Incorporar o site MUGEN existente do usuário neste projeto

---

## Limitações Conhecidas
- **Arquivos `.sff`** são binários proprietários — o sistema NÃO consegue editá-los
- O usuário precisa usar o Fighter Factory para inserir os portraits no `.sff`
- **Arquivos `.snd`** e `.air` também são binários e não serão editados pelo sistema
- Arquivos de texto (`.def`, `.cmd`, `.cns`) podem ser lidos e parseados normalmente

## Tecnologias Previstas
- **Canvas HTML5** para composição e exportação dos portraits (PNG transparente)
- **Parser de texto** simples para `.cns` e `.def` (formato INI-like)
- **Lovable AI** para geração de descrições dos personagens
- **Lovable Cloud** para armazenamento de templates, imagens e dados dos personagens
- Possível uso de biblioteca PSD (ex: `@webtoon/psd`) se for usar templates PSD diretamente

---

## Status
🟡 **Planejado** — será desenvolvido em projeto futuro.
