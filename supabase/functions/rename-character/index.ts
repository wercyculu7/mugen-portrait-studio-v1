// v3.0 - 2026-03-24 - Prompt robusto com investigação forense completa
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type DocumentationFile = { name: string; content: string };

function trim(value: string | undefined, max = 8000) {
  return (value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function collectOutputText(data: any) {
  const texts: string[] = [];
  for (const item of data?.output || []) {
    if (item?.type !== "message") continue;
    for (const c of item.content || []) {
      if (c?.type === "output_text" && c.text) texts.push(c.text);
    }
  }
  return texts.join("\n\n").trim();
}

async function runWebResearch(apiKey: string, context: { name?: string; displayname?: string; author?: string; folderName?: string }) {
  const nameHints = [context.name, context.displayname, context.folderName]
    .filter(Boolean)
    .map((v: string) => v.replace(/^originals?-/i, "").replace(/['"]/g, ""))
    .filter(v => v.length > 2);

  const uniqueHints = [...new Set(nameHints)].slice(0, 3);
  const searchQueries = uniqueHints.map(h => `"${h}" MUGEN character`).join(" OR ");
  const authorQuery = context.author ? ` author "${context.author.split("(")[0].split("-")[0].trim()}"` : "";

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4.1",
      input: `Pesquise na web informações sobre este personagem MUGEN. Preciso saber:
1. Qual é o NOME REAL do personagem (não o alias/título/projeto)?
2. É um personagem original ou de alguma franquia existente?
3. Quem é o autor real?
4. Existe site oficial?

Consultas sugeridas: ${searchQueries}${authorQuery}

Responda em português brasileiro, de forma objetiva.`,
      tools: [{ type: "web_search" }],
    }),
  });

  if (!response.ok) {
    console.error("web search error:", response.status, await response.text());
    return "Pesquisa web indisponível.";
  }

  const data = await response.json();
  return trim(collectOutputText(data), 6000) || "Pesquisa web sem resultados úteis.";
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { name, displayname, author, folderName, comments, moveNames, documentationFiles } = await req.json();

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY not configured");

    const docs = (documentationFiles || []) as DocumentationFile[];
    const docsText = docs
      .slice(0, 15)
      .map((doc) => `===== ARQUIVO: ${doc.name} =====\n${trim(doc.content, 8000)}`)
      .join("\n\n");

    // Web search
    const webResearch = await runWebResearch(OPENAI_API_KEY, { name, displayname, author, folderName });

    const systemPrompt = `Você é um investigador forense especializado em personagens MUGEN. Você recebe TODOS os arquivos de texto que existem dentro da pasta ZIP do personagem — DEF, CNS, CMD, README, TXT, NFO, HTML, e qualquer outro arquivo legível. Sua missão é vasculhar CADA LINHA de CADA ARQUIVO para encontrar informações sobre o personagem.

═══════════════════════════════════════════════════════════════
MÉTODO DE INVESTIGAÇÃO — SIGA RIGOROSAMENTE ESTA ORDEM
═══════════════════════════════════════════════════════════════

PASSO 1: LEIA TODOS OS ARQUIVOS
- Leia CADA arquivo de documentação fornecido, LINHA POR LINHA
- Não pule nenhum arquivo. Não ignore arquivos menores.
- Preste atenção especial em:
  * Linhas com ©© (copyright) → geralmente contém o nome real
  * Linhas de instalação "chars/NOME" ou "descompacte em chars/NOME" → nome real da pasta
  * Linhas de enredo/história → "NOME é um lutador que..." / "NOME procura..."
  * ASCII art ou banners decorativos → podem conter o nome ou alias
  * Campo "Author" no .def → formato comum: "NomePersonagem(NomeAutorReal)" ou "NomePersonagem - NomeAutorReal"
  * Comentários no .def (linhas com ;) → podem ter alias, títulos, ou nomes alternativos
  * Títulos de seções nos README → "Personagem: NOME" ou cabeçalhos em ASCII art
  * Qualquer menção a "Personagem Original" → indica que é criação do autor
  * O texto entre parênteses no campo Author → geralmente é o nome REAL do autor (pessoa), não do personagem

PASSO 2: IDENTIFIQUE O NOME REAL DO PERSONAGEM (displayName)
O nome REAL é aquele que aparece de forma consistente em MÚLTIPLAS fontes de alta confiança:
- Linha de copyright ©©NOME©© (confiança MÁXIMA)
- Caminho de instalação chars/NOME (confiança MÁXIMA)
- Campo Author antes do parêntese: "NOME(autor real)" (confiança ALTA)
- Enredo/história: "NOME é um guerreiro..." (confiança ALTA)
- Título do README após banner decorativo (confiança MÉDIA)
- Campo "name" do .def limpo de prefixos (confiança MÉDIA)

ERROS COMUNS QUE VOCÊ NÃO PODE COMETER:
- "CrivonMugen" é o nome do PROJETO/SITE do autor, NÃO do personagem
- Se o Author diz "Scaner(Lincoln Ferreira Torres)", "Scaner" é o PERSONAGEM e "Lincoln Ferreira Torres" é o AUTOR HUMANO
- Se o Author diz "Scaner - Lincoln Ferreira Torres", "Scaner" é o PERSONAGEM
- Comentários como ";Crivon Hero" no topo do .def são ALIAS/TÍTULOS, não o nome principal
- Nomes em ASCII art decorativo frequentemente são ALIAS ou TÍTULOS DO PROJETO
- O nome da pasta pode ter prefixos como "originals-" que devem ser removidos

PASSO 3: IDENTIFIQUE O "CONHECIDO COMO" (knownAs)
O "conhecido como" é um título épico, alias, ou apelido do personagem. É DIFERENTE do nome real.
Onde procurar:
- Comentários no .def: linhas como ";Crivon Hero" ou ";The Dark Knight"
- Títulos em ASCII art nos README/TXT
- Subtítulos como "O Guardião das Águas" ou "Lâmina do Destino"
- Títulos de versões especiais: "Scaner-EX" pode gerar "O Guerreiro EX"

SE NENHUM ALIAS FOR ENCONTRADO nos arquivos:
- Você DEVE INVENTAR um título épico baseado nos poderes, estilo e temática do personagem
- Analise os nomes dos golpes para entender os poderes
- Exemplos: se tem golpes de água → "O Senhor das Marés", se tem golpes de fogo → "A Chama Eterna"
- O título deve ser em português brasileiro, épico e memorável
- NUNCA deixe knownAs vazio — SEMPRE preencha com algo

PASSO 4: DETERMINE O SLUG E PASTA
- slug: nome real em minúsculo, sem espaços, nome+sobrenome COLADOS
  * "Scaner" → "scaner"
  * "Ryuko Robo" → "ryukorobo" (COLADO, sem hífen entre nome e sobrenome)
  * "Shadow Blade" → "shadowblade"
- folderName: prefixo-slug
  * Se a pasta original tem "originals-" → "originals-scaner"
  * Se tem "chars-" → "chars-scaner"
  * Se não tem prefixo → use "originals-" como padrão para personagens originais

PASSO 5: DETERMINE A FRANQUIA
- Se o personagem é de uma franquia conhecida (Street Fighter, King of Fighters, etc.) → use o nome da franquia em slug (ex: "street-fighter")
- Se é um personagem original criado pelo autor → "original"
- Se tiver dúvida, pesquise na web

═══════════════════════════════════════════════════════════════
REGRAS FINAIS
═══════════════════════════════════════════════════════════════
- O reasoning DEVE ser em português brasileiro
- NUNCA coloque alias no displayName
- NUNCA deixe knownAs vazio
- O slug NUNCA tem espaço, nome e sobrenome COLADOS
- Confidence deve refletir quantas fontes concordam com o nome escolhido

Você DEVE responder usando a ferramenta fornecida.`;

    const userPrompt = `INVESTIGUE este personagem MUGEN. Leia TODOS os arquivos abaixo com atenção máxima.

═══════════════════════════════════════
DADOS DO ARQUIVO .DEF
═══════════════════════════════════════
- Campo name: "${name || "vazio"}"
- Campo displayname: "${displayname || "vazio"}"
- Campo author: "${author || "não informado"}"
- Nome da pasta original: "${folderName || "não informado"}"
- Comentários do .def (linhas com ;): 
${(comments || []).slice(0, 30).map((c: string) => `  ; ${c}`).join("\n") || "  nenhum comentário"}

═══════════════════════════════════════
NOMES DOS GOLPES (do arquivo .cmd)
═══════════════════════════════════════
${(moveNames || []).slice(0, 40).join(", ") || "nenhum golpe encontrado"}

═══════════════════════════════════════
TODOS OS ARQUIVOS DE TEXTO DA PASTA (README, TXT, NFO, DEF, HTML, etc.)
Leia CADA UM deles com atenção. O nome do personagem pode estar em QUALQUER um.
═══════════════════════════════════════
${docsText || "Nenhum arquivo de documentação encontrado na pasta."}

═══════════════════════════════════════
PESQUISA NA WEB
═══════════════════════════════════════
${webResearch}

AGORA: Siga o método de investigação. Leia cada arquivo. Encontre o nome REAL. Encontre ou invente o "conhecido como". Preencha TODOS os campos.`;

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4.1",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "set_character_name",
              description: "Define o nome identificado do personagem MUGEN",
              parameters: {
                type: "object",
                properties: {
                  displayName: {
                    type: "string",
                    description: "Nome REAL do personagem. Baseado nas evidências de maior peso (copyright ©©, chars/, Author). Ex: 'Scaner', 'Ryuko Robo'. NUNCA colocar alias aqui.",
                  },
                  knownAs: {
                    type: "string",
                    description: "Título épico / alias / apelido. Extraído dos arquivos OU inventado se não encontrado. NUNCA VAZIO. Ex: 'Crivon Hero', 'O Guardião das Águas', 'Lâmina Sombria'.",
                  },
                  slug: {
                    type: "string",
                    description: "Slug minúsculo. Nome+sobrenome COLADOS sem hífen. Ex: 'scaner', 'ryukorobo'.",
                  },
                  folderName: {
                    type: "string",
                    description: "Nome final da pasta: prefixo-slug. Ex: 'originals-scaner'.",
                  },
                  franchise: {
                    type: "string",
                    description: "Franquia real (ex: 'street-fighter') ou 'original'.",
                  },
                  confidence: {
                    type: "number",
                    description: "Confiança 0-100.",
                  },
                  reasoning: {
                    type: "string",
                    description: "Explicação DETALHADA em português brasileiro. Liste TODOS os arquivos que você leu, o que encontrou em cada um, quais evidências usou para o nome e para o knownAs, e por que descartou outros candidatos.",
                  },
                },
                required: ["displayName", "knownAs", "slug", "folderName", "franchise", "confidence", "reasoning"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "set_character_name" } },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("rename-character AI error:", response.status, errorText);
      throw new Error("Erro no gateway de IA");
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];

    if (!toolCall?.function?.arguments) {
      throw new Error("Sem resposta estruturada da IA");
    }

    const result = JSON.parse(toolCall.function.arguments);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("rename-character error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
