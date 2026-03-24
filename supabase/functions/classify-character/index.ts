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

    const systemPrompt = `Você é um analista de personagens de luta MUGEN. Sua tarefa é classificar o tipo elemental/combate de um personagem com base nos nomes dos golpes, nome do personagem e metadados.

Tipos disponíveis (escolha 1 primário, opcionalmente 1 secundário):
- fire: Ataques de fogo, explosões, chamas (ex: Hadouken, Fire Ball, Inferno)
- ice: Ataques de gelo/congelamento (ex: Ice Beam, Frozen, Blizzard, Sub-Zero)
- thunder: Elétrico/raio (ex: Thunder, Spark, Lightning, Raiden)
- wind: Vento/aéreo (ex: Tornado, Hurricane, Gale, Fujin)
- aqua: Ataques de água (ex: Tsunami, Tidal, Water, Aqua)
- dark: Trevas/sombra/demônio (ex: Shadow, Dark, Demon, Hell, Nightmare)
- light: Luz/sagrado/divino (ex: Holy, Divine, Sacred, Angel, Flash)
- necro: Morte/veneno/maldição (ex: Poison, Death, Skull, Curse, Plague)
- blade: Usuário de arma/espada (ex: Slash, Cut, Blade, Sword, Katana)
- gunner: Armas de fogo/projéteis (ex: Shoot, Gun, Bullet, Missile, Bomb)
- brawler: Lutador corpo a corpo puro, artes marciais (ex: Punch, Kick, Uppercut)
- psycho: Psíquico/telecinese/magia (ex: Psycho, Mind, Teleport, Magic, Soul)
- speed: Velocidade/rush (ex: Rush, Dash, Flash, Rapid, Blitz)
- guard: Defensivo/tanque (ex: Shield, Counter, Block, Reflect, Armor)
- chaos: Imprevisível/aleatório/multi-elemento (ex: Random, Wild, Morph, Copy)
- tech: Robótico/tecnológico/mecânico (ex: Robot, Mecha, Cyber, Missile, Laser, Beam, Voltekka)

Regras:
1. Todo personagem DEVE ter um tipo primário.
2. Tipo secundário é opcional - adicione apenas se claramente suportado pelos golpes.
3. "brawler" é o padrão se o personagem é um lutador genérico sem elemento claro.
4. Olhe os nomes dos golpes primeiro (sinal mais forte), depois nome do personagem, depois comentários.
5. Personagens conhecidos: use seu conhecimento (ex: Ryu = fire+brawler, Sub-Zero = ice, Scorpion = fire, Ragna = dark+blade).
6. Personagens robóticos/mecânicos com lasers, mísseis, etc. devem ser classificados como "tech".

IMPORTANTE: O campo reasoning DEVE ser escrito em português brasileiro.

Você DEVE responder usando a ferramenta fornecida.`;

    const userPrompt = `Classifique este personagem MUGEN:

- Nome: "${displayname || name}"
- Autor: "${author || 'desconhecido'}"
- Pasta: "${folderName}"
- Comentários: ${comments?.slice(0, 10)?.join(" | ") || "nenhum"}
- Nomes dos golpes (do .cmd): ${moveNames?.slice(0, 30)?.join(", ") || "nenhum"}

Determine o tipo primário e o tipo secundário opcional.`;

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
              name: "set_character_type",
              description: "Define a classificação de tipo elemental/combate do personagem",
              parameters: {
                type: "object",
                properties: {
                  primaryType: {
                    type: "string",
                    enum: ["fire", "ice", "thunder", "wind", "aqua", "dark", "light", "necro", "blade", "gunner", "brawler", "psycho", "speed", "guard", "chaos", "tech"],
                    description: "O tipo primário de combate do personagem",
                  },
                  secondaryType: {
                    type: "string",
                    enum: ["fire", "ice", "thunder", "wind", "aqua", "dark", "light", "necro", "blade", "gunner", "brawler", "psycho", "speed", "guard", "chaos", "tech", "none"],
                    description: "Tipo secundário opcional, ou 'none' se não aplicável",
                  },
                  confidence: {
                    type: "number",
                    description: "Nível de confiança 0-100 na classificação",
                  },
                  reasoning: {
                    type: "string",
                    description: "Breve explicação em português de por que esses tipos foram escolhidos, citando nomes de golpes específicos ou conhecimento do personagem",
                  },
                },
                required: ["primaryType", "secondaryType", "confidence", "reasoning"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "set_character_type" } },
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
    if (result.secondaryType === "none") result.secondaryType = null;

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("classify-character error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
