import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { name, displayname, author, folderName, comments, moveNames } = await req.json();

    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY not configured");

    const systemPrompt = `Você é um especialista em nomenclatura de personagens MUGEN. Sua tarefa é analisar os metadados do personagem e produzir um nome limpo e padronizado.

Regras:
1. Remova prefixos como WIP_, BETA_, TEST_, v2, _final, _edit, _by_*, etc.
2. Se o nome estiver em caracteres chineses/japoneses/coreanos, traduza para o nome mais conhecido em inglês/romanizado.
3. Se o nome referencia um personagem de jogo de luta conhecido (Street Fighter, KOF, Marvel, etc.), use o nome canônico em inglês.
4. O formato slug deve ser: minúsculo, sem espaços, sem caracteres especiais, apenas letras e hífens. Exemplo: "ryu", "ken-masters", "terry-bogard"
5. O display name deve ser a versão própria, capitalizada. Exemplo: "Ryu", "Ken Masters", "Terry Bogard"
6. Se o personagem parece ser original (não de uma franquia conhecida), mantenha o nome original mas limpe-o.
7. O padrão do nome da pasta é: "originais-{slug}" para originais, ou "{franquia}-{slug}" para personagens conhecidos. Exemplos: "streetfighter-ryu", "kof-terry", "originais-darkwarrior"

IMPORTANTE: Todas as suas respostas (reasoning) devem ser em português brasileiro.

Você DEVE responder usando a ferramenta fornecida.`;

    const userPrompt = `Analise este personagem MUGEN e forneça o nome limpo:

- Campo name atual: "${name}"
- Campo displayname atual: "${displayname}"
- Autor: "${author}"
- Nome da pasta atual: "${folderName}"
- Comentários do arquivo .def: ${comments?.slice(0, 10)?.join(" | ") || "nenhum"}
- Nomes dos golpes do .cmd: ${moveNames?.slice(0, 20)?.join(", ") || "nenhum"}

Determine o nome canônico e gere o slug padronizado.`;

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
                  displayName: {
                    type: "string",
                    description: "Nome de exibição limpo e capitalizado (ex: 'Ryu', 'Terry Bogard')",
                  },
                  slug: {
                    type: "string",
                    description: "Slug minúsculo sem espaços ou caracteres especiais (ex: 'ryu', 'terry-bogard')",
                  },
                  folderName: {
                    type: "string",
                    description: "Nome completo da pasta no formato franquia-slug ou originais-slug (ex: 'streetfighter-ryu', 'originais-darkwarrior')",
                  },
                  franchise: {
                    type: "string",
                    description: "Franquia detectada ou 'original' se não for de uma franquia conhecida",
                  },
                  confidence: {
                    type: "number",
                    description: "Nível de confiança 0-100 na identificação do nome",
                  },
                  reasoning: {
                    type: "string",
                    description: "Breve explicação em português de como você identificou o personagem",
                  },
                },
                required: ["displayName", "slug", "folderName", "franchise", "confidence", "reasoning"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "set_character_name" } },
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Limite de requisições excedido, tente novamente depois." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Pagamento necessário." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("AI error:", response.status, t);
      throw new Error("Erro no gateway de IA");
    }

    const data = await response.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];

    if (!toolCall?.function?.arguments) {
      throw new Error("Sem resposta da IA");
    }

    const result = JSON.parse(toolCall.function.arguments);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("rename-character error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
