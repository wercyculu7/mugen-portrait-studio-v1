import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

type DocumentationFile = {
  name: string;
  content: string;
};

function trimText(value: string | undefined, max = 4000) {
  return (value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function collectOutputText(data: any) {
  const texts: string[] = [];

  for (const item of data?.output || []) {
    if (item?.type !== "message") continue;
    for (const content of item.content || []) {
      if (content?.type === "output_text" && content.text) {
        texts.push(content.text);
      }
    }
  }

  return texts.join("\n\n").trim();
}

async function runWebResearch(apiKey: string, context: { name?: string; displayname?: string; author?: string; folderName?: string }) {
  const query = [
    context.displayname || context.name || context.folderName || "",
    context.author || "",
    "MUGEN character author official site",
  ].filter(Boolean).join(" ");

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      input: `Pesquise na web informações reais sobre este personagem MUGEN. Foque em nome canônico, franquia correta, autor real, site oficial do autor e aliases conhecidos.\n\nConsulta base: ${query}\n\nResponda em português brasileiro, de forma curta e objetiva, citando apenas o que for plausível.`,
      tools: [{ type: "web_search" }],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("rename-character web search error:", response.status, errorText);
    return "Pesquisa web indisponível.";
  }

  const data = await response.json();
  return trimText(collectOutputText(data), 6000) || "Pesquisa web sem resultados úteis.";
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { name, displayname, author, folderName, comments, moveNames, documentationFiles } = await req.json();

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY not configured");

    const docs = (documentationFiles || []) as DocumentationFile[];
    const docsText = docs
      .slice(0, 8)
      .map((doc) => `### ${doc.name}\n${trimText(doc.content, 5000)}`)
      .join("\n\n");

    const looksGeneric = [displayname, name, folderName]
      .filter(Boolean)
      .some((value: string) => /^(originals-|chars-|char-|mugen-|new-)/i.test(value) || value.toLowerCase().includes("scaner") || value.toLowerCase() === (folderName || "").toLowerCase());

    const shouldUseWebSearch = looksGeneric || docsText.length < 400;
    const webResearch = shouldUseWebSearch
      ? await runWebResearch(OPENAI_API_KEY, { name, displayname, author, folderName })
      : "Pesquisa web não necessária; a documentação local já fornece contexto suficiente.";

    const systemPrompt = `Você é um especialista em nomenclatura de personagens MUGEN. Sua tarefa é analisar metadados, documentação local e, quando houver, pesquisa web complementar, para produzir um nome limpo e padronizado.

Regras:
1. Remova prefixos como WIP_, BETA_, TEST_, v2, _final, _edit, _by_*, etc.
2. Se o nome estiver em japonês/chinês/coreano, traduza/romanize para o nome mais conhecido.
3. Se o personagem pertencer a uma franquia conhecida, use o nome canônico mais aceito.
4. O slug deve ser minúsculo. Nome e sobrenome são SEMPRE COLADOS sem hífen (ex: ryukorobo, shadowblade, scanercrivonhero). Hífen só separa prefixo-slug ou slug-estilo.
5. O displayName é APENAS o nome próprio do personagem, limpo e capitalizado (ex: "Scaner", "Ryuko Robo", "Shadow Blade"). NÃO inclua aliases, títulos ou "conhecido como" aqui.
6. O campo knownAs é o título/apelido/alias pelo qual o personagem é conhecido. Busque nos comentários do .def (linhas com ";NomeAlias" no topo), nos documentos da pasta, ou na internet. Se não encontrar nada, INVENTE um título épico e criativo que combine com o estilo do personagem.
7. Se for um original, mantenha o nome original limpo e classifique a franquia como "original".
8. O folderName deve ser "originais-{slug}" para personagens originais, ou "{franquia}-{slug}" para personagens conhecidos. Nome+sobrenome COLADOS no slug.
9. Prioridade das fontes: documentação da pasta > comentários/nomes dos golpes > pesquisa web complementar.
10. O campo reasoning deve ser em português brasileiro.

Você DEVE responder usando a ferramenta fornecida.`;

    const userPrompt = `Analise este personagem MUGEN e gere o nome final padronizado:

- Campo name atual: "${name || "não informado"}"
- Campo displayname atual: "${displayname || "não informado"}"
- Autor: "${author || "não informado"}"
- Nome da pasta atual: "${folderName || "não informado"}"
- Comentários do .def: ${(comments || []).slice(0, 15).join(" | ") || "nenhum"}
- Nomes dos golpes do .cmd: ${(moveNames || []).slice(0, 25).join(", ") || "nenhum"}

DOCUMENTAÇÃO LOCAL:
${docsText || "Nenhuma documentação local adicional encontrada."}

PESQUISA WEB COMPLEMENTAR:
${webResearch}

Determine o nome canônico, a franquia e o slug padronizado.`;

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "set_character_name",
              description: "Define o nome limpo e padronizado do personagem",
              parameters: {
                type: "object",
                properties: {
                  displayName: { type: "string", description: "Nome de exibição limpo e capitalizado (ex: 'Scaner'). NÃO incluir aliases ou títulos aqui." },
                  knownAs: { type: "string", description: "Título ou apelido pelo qual o personagem é conhecido (ex: 'Crivon Hero', 'O Filho de Krypton'). Busque nos comentários do .def, docs ou invente um épico se não encontrar." },
                  slug: { type: "string", description: "Slug minúsculo, nome+sobrenome COLADOS sem hífen (ex: 'ryukorobo', 'shadowblade'). Hífen só para separar prefixo ou estilo." },
                  folderName: { type: "string", description: "Nome completo da pasta: prefixo-slug (ex: 'originais-ryukorobo'). Nome+sobrenome COLADOS." },
                  franchise: { type: "string", description: "Franquia detectada ou 'original'" },
                  confidence: { type: "number", description: "Nível de confiança 0-100" },
                  reasoning: { type: "string", description: "Breve explicação em português brasileiro" },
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