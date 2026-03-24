import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const {
      name,
      displayname,
      author,
      folderName,
      comments,
      commands,
      versiondate,
      documentationFiles,
      defFields,
    } = await req.json();

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY not configured");

    const commandsStr = commands?.map((c: any) => `${c.name}: ${c.command} (legível: ${c.commandReadable})`).join("\n") || "none";
    const docsStr = documentationFiles?.length
      ? documentationFiles.map((doc: any) => `### ${doc.name}\n${doc.content}`).join("\n\n")
      : "Nenhum documento auxiliar encontrado.";
    const defFieldsStr = defFields && typeof defFields === "object"
      ? Object.entries(defFields).map(([key, value]) => `${key}: ${value}`).join("\n")
      : "Nenhum campo extra do DEF informado.";

    const systemPrompt = `Você é um especialista em personagens MUGEN e deve gerar DOIS artefatos diferentes para o mesmo personagem:

1. movelist.dat (em INGLÊS, formato in-game, compacto)
2. descrição do SITE (em PORTUGUÊS BRASILEIRO, formato HTML com <br>, <strong> e <a>)

REGRAS CRÍTICAS:
- O conteúdo do SITE NÃO é um movelist resumido.
- O SITE deve seguir a estrutura editorial fornecida pelo usuário, com metadados, instalação, texto sobre o personagem, controles, golpes, hypers por nível, extras, paletas, melhorias, curiosidades e fechamento.
- Use PRIORIDADE MÁXIMA para documentos da pasta (TXT, README, HTML, NFO, comentários do DEF). Se houver conflito entre comandos e documentação, explique de forma coerente, mas preserve os nomes oficiais encontrados nos documentos.
- Quando faltar algum dado, use fallback seguro como "Não informado". Nunca invente site oficial, data exata ou versão exata sem base.
- O bloco HTML do SITE deve vir pronto para colar no site, com quebras <br> e títulos em <strong>, no estilo do exemplo do usuário.
- Escolha um ícone/emoji coerente para o personagem (ex.: 🤖, 🔥, ⚡, 👊, 🗡️).
- Para movelist.dat, mantenha o formato clássico do jogo, em inglês, com cabeçalhos MUGEN <#f0f000>:TITLE:</>.
- Para o site, os nomes dos golpes podem permanecer no nome original quando isso fizer mais sentido.
- Responda obrigatoriamente via tool call.

ESTRUTURA OBRIGATÓRIA DO SITE:
- Linha inicial com emoji + Personagem
- Autor
- Lançamento
- Versão
- Plataforma
- Site oficial
- Instalação
- Sobre o personagem
- Controles
- Golpes Especiais
- Hypers Nível 1
- Hypers Nível 2
- Hypers Nível 3
- EX Motions e Counters
- Extras
- Paletas de Cores
- Atualizações e Melhorias
- Curiosidades Técnicas
- Obrigado por jogar
- Rodapé com autor
`;

    const userPrompt = `Gere o conteúdo para este personagem MUGEN.

METADADOS PRINCIPAIS:
- Nome interno: "${name || "Não informado"}"
- Display name: "${displayname || name || "Não informado"}"
- Autor: "${author || "Não informado"}"
- Pasta: "${folderName || "Não informado"}"
- Versão/Data: "${versiondate || "Não informado"}"

CAMPOS DO DEF:
${defFieldsStr}

COMENTÁRIOS DO DEF:
${comments?.join(" | ") || "Nenhum comentário."}

COMANDOS EXTRAÍDOS DO CMD:
${commandsStr}

DOCUMENTOS AUXILIARES DA PASTA:
${docsStr}

IMPORTANTE:
- Monte o HTML do site no formato editorial brasileiro que o usuário mostrou.
- O campo installFolder e selectDefEntry devem seguir a pasta atual detectada, salvo se a documentação disser explicitamente outra coisa.
- Se houver informações suficientes nos documentos, detalhe paletas, updates e curiosidades.
- Se não houver documentação suficiente, preencha essas seções com conteúdo conservador e claramente inferido.
- Gere o movelist.dat separadamente, em inglês, para o jogo.`;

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
              name: "set_movelist",
              description: "Define o movelist.dat e a ficha HTML do site do personagem",
              parameters: {
                type: "object",
                properties: {
                  movelistDat: {
                    type: "string",
                    description: "Conteúdo completo do movelist.dat em inglês, formato in-game MUGEN.",
                  },
                  siteData: {
                    type: "object",
                    properties: {
                      icon: { type: "string", description: "Emoji do personagem, como 🤖 ou 🔥" },
                      title: { type: "string", description: "Nome principal exibido no site" },
                      author: { type: "string", description: "Autor do personagem" },
                      releaseDate: { type: "string", description: "Data de lançamento em português ou 'Não informado'" },
                      version: { type: "string", description: "Versão do personagem ou 'Não informado'" },
                      platforms: {
                        type: "array",
                        items: { type: "string" },
                        description: "Plataformas compatíveis",
                      },
                      officialSite: { type: "string", description: "URL oficial ou 'Não informado'" },
                      installFolder: { type: "string", description: "Pasta sugerida para chars/" },
                      selectDefEntry: { type: "string", description: "Entrada para select.def" },
                      stageExample: { type: "string", description: "Exemplo de linha para cenário" },
                      about: { type: "string", description: "Descrição rica do personagem em PT-BR" },
                      controls: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            name: { type: "string" },
                            input: { type: "string" },
                          },
                          required: ["name", "input"],
                          additionalProperties: false,
                        },
                      },
                      specialAttacks: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            name: { type: "string" },
                            input: { type: "string" },
                          },
                          required: ["name", "input"],
                          additionalProperties: false,
                        },
                      },
                      hyperMovesLevel1: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            name: { type: "string" },
                            input: { type: "string" },
                          },
                          required: ["name", "input"],
                          additionalProperties: false,
                        },
                      },
                      hyperMovesLevel2: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            name: { type: "string" },
                            input: { type: "string" },
                          },
                          required: ["name", "input"],
                          additionalProperties: false,
                        },
                      },
                      hyperMovesLevel3: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            name: { type: "string" },
                            input: { type: "string" },
                          },
                          required: ["name", "input"],
                          additionalProperties: false,
                        },
                      },
                      exMotionsAndCounters: {
                        type: "array",
                        items: { type: "string" },
                      },
                      extras: {
                        type: "array",
                        items: { type: "string" },
                      },
                      palettes: {
                        type: "array",
                        items: { type: "string" },
                      },
                      updates: {
                        type: "array",
                        items: { type: "string" },
                      },
                      trivia: {
                        type: "array",
                        items: { type: "string" },
                      },
                      thanksMessage: { type: "string", description: "Mensagem final, ex.: Obrigado por jogar!" },
                      footer: { type: "string", description: "Assinatura final com autor" },
                      html: {
                        type: "string",
                        description: "HTML completo pronto para o site, usando <br>, <strong> e <a> conforme o modelo do usuário.",
                      },
                    },
                    required: [
                      "icon",
                      "title",
                      "author",
                      "releaseDate",
                      "version",
                      "platforms",
                      "officialSite",
                      "installFolder",
                      "selectDefEntry",
                      "stageExample",
                      "about",
                      "controls",
                      "specialAttacks",
                      "hyperMovesLevel1",
                      "hyperMovesLevel2",
                      "hyperMovesLevel3",
                      "exMotionsAndCounters",
                      "extras",
                      "palettes",
                      "updates",
                      "trivia",
                      "thanksMessage",
                      "footer",
                      "html"
                    ],
                    additionalProperties: false,
                  },
                  confidence: {
                    type: "number",
                    description: "Confiança geral de 0 a 100",
                  },
                },
                required: ["movelistDat", "siteData", "confidence"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "set_movelist" } },
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded, try again later." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Payment required." }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const errorText = await response.text();
      console.error("OpenAI error:", response.status, errorText);
      throw new Error("Falha ao gerar movelist e descrição do site");
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];

    if (!toolCall?.function?.arguments) {
      throw new Error("No tool call response from AI");
    }

    const result = JSON.parse(toolCall.function.arguments);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("generate-movelist error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});