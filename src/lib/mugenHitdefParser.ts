/**
 * MUGEN HitDef Parser
 * Extracts [HitDef] data from .st/.cns state files to calculate a "power score"
 * that determines how overpowered a character is.
 */

export interface HitDefData {
  damage: number[];       // [hit, guard] damage values
  guardflag: string;      // empty = unblockable
  fall: boolean;          // forces knockdown
  pausetime: number[];    // [self, enemy] pause frames
  p2stateno: number | null; // custom state for opponent
  powerCost: number;      // power required (from trigger: power >= X)
  statedefId: number;     // which statedef this belongs to
}

export interface AIAggressiveness {
  aiCommandCount: number;
  hasAIFile: boolean;
  aiChangeStateCount: number;
  aiTriggerComplexity: number;
}

export interface PowerScore {
  totalScore: number;
  tier: 'normal' | 'semi-boss' | 'boss' | 'unfightable';
  order: 1 | 3 | 4 | 5;
  level: number; // 1-5
  badge: string;
  breakdown: {
    avgDamage: number;
    maxDamage: number;
    unblockableCount: number;
    knockdownRatio: number;
    avgPausetime: number;
    customStateCount: number;
    lowCostSuperCount: number;
    hitdefCount: number;
    statsScore: number;
    aiScore: number;
  };
}

export interface StatsInput {
  life: number;
  power: number;
  attack: number;
  defence: number;
}

/**
 * Parse all [HitDef] controllers from state file content (.st or .cns)
 */
export function parseHitDefs(text: string): HitDefData[] {
  const hitdefs: HitDefData[] = [];
  const lines = text.split('\n');
  
  let currentStatedef = -1;
  let inHitDef = false;
  let currentHitDef: Partial<HitDefData> = {};

  let inStateBlock = false;
  let stateBlockHasType = false;

  for (const rawLine of lines) {
    const line = rawLine.split(';')[0].trim();
    if (!line) continue;

    // Detect [Statedef X]
    const statedefMatch = line.match(/^\[statedef\s+(-?\d+)\s*\]/i);
    if (statedefMatch) {
      currentStatedef = parseInt(statedefMatch[1]);
      if (inHitDef && currentHitDef.damage) {
        hitdefs.push(finalizeHitDef(currentHitDef, currentStatedef));
      }
      inHitDef = false;
      inStateBlock = false;
      stateBlockHasType = false;
      currentHitDef = {};
      continue;
    }

    // Detect [State X, HitDef] (explicit header)
    const hitdefMatch = line.match(/^\[state\s+.*,\s*hitdef\s*\]/i);
    if (hitdefMatch) {
      if (inHitDef && currentHitDef.damage) {
        hitdefs.push(finalizeHitDef(currentHitDef, currentStatedef));
      }
      inHitDef = true;
      inStateBlock = true;
      stateBlockHasType = false;
      currentHitDef = { statedefId: currentStatedef };
      continue;
    }

    // Detect any other [State X, ...] block
    const stateMatch = line.match(/^\[state\s/i);
    if (stateMatch) {
      if (inHitDef && currentHitDef.damage) {
        hitdefs.push(finalizeHitDef(currentHitDef, currentStatedef));
      }
      inHitDef = false;
      inStateBlock = true;
      stateBlockHasType = false;
      currentHitDef = {};
      continue;
    }

    // Detect any other section header = end of state block
    if (line.match(/^\[/i)) {
      if (inHitDef && currentHitDef.damage) {
        hitdefs.push(finalizeHitDef(currentHitDef, currentStatedef));
      }
      inHitDef = false;
      inStateBlock = false;
      stateBlockHasType = false;
      currentHitDef = {};
      continue;
    }

    // Inside a [State] block, detect "type = HitDef" (inline type declaration)
    if (inStateBlock && !inHitDef && !stateBlockHasType) {
      const typeMatch = line.match(/^type\s*=\s*hitdef\s*$/i);
      if (typeMatch) {
        inHitDef = true;
        stateBlockHasType = true;
        currentHitDef = { statedefId: currentStatedef };
        continue;
      }
      // Mark if we see any type = X (not hitdef), so we stop looking
      const otherTypeMatch = line.match(/^type\s*=\s*\S+/i);
      if (otherTypeMatch) {
        stateBlockHasType = true;
        continue;
      }
    }

    if (!inHitDef) continue;

    // Parse hitdef params
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim().toLowerCase();
    const value = line.slice(eqIdx + 1).trim();

    switch (key) {
      case 'damage':
        currentHitDef.damage = value.split(',').map(v => {
          const n = parseInt(v.trim());
          return isNaN(n) ? 0 : n;
        });
        break;
      case 'guardflag':
        currentHitDef.guardflag = value.replace(/"/g, '').trim();
        break;
      case 'fall':
        currentHitDef.fall = value.trim() === '1';
        break;
      case 'pausetime':
      case 'guard.pausetime':
        if (!currentHitDef.pausetime) {
          currentHitDef.pausetime = value.split(',').map(v => {
            const n = parseInt(v.trim());
            return isNaN(n) ? 0 : n;
          });
        }
        break;
      case 'p2stateno':
        const stateNo = parseInt(value);
        if (!isNaN(stateNo)) currentHitDef.p2stateno = stateNo;
        break;
    }
  }

  // Don't forget last hitdef
  if (inHitDef && currentHitDef.damage) {
    hitdefs.push(finalizeHitDef(currentHitDef, currentStatedef));
  }

  return hitdefs;
}

function finalizeHitDef(partial: Partial<HitDefData>, statedefId: number): HitDefData {
  return {
    damage: partial.damage || [0, 0],
    guardflag: partial.guardflag ?? 'MA',
    fall: partial.fall ?? false,
    pausetime: partial.pausetime || [0, 0],
    p2stateno: partial.p2stateno ?? null,
    powerCost: partial.powerCost ?? 0,
    statedefId: partial.statedefId ?? statedefId,
  };
}

/**
 * Calculate a "power score" from parsed HitDefs + character stats.
 * Higher score = more overpowered.
 */
export function calculatePowerScore(
  hitdefs: HitDefData[],
  stats: StatsInput,
  aiData?: AIAggressiveness
): PowerScore {
  const hitdefCount = hitdefs.length;
  const ai = aiData || { aiCommandCount: 0, hasAIFile: false, aiChangeStateCount: 0, aiTriggerComplexity: 0 };

  // AI aggressiveness score (0-50 points) — THIS IS THE DOMINANT FACTOR
  let aiScore = 0;
  // Dedicated AI file = very aggressive character
  if (ai.hasAIFile) aiScore += 15;
  // AI command count (triggers with var(59), AILevel, random)
  if (ai.aiCommandCount > 60) aiScore += 15;
  else if (ai.aiCommandCount > 30) aiScore += 10;
  else if (ai.aiCommandCount > 10) aiScore += 5;
  // ChangeState count (AI decisions / attack chains)
  if (ai.aiChangeStateCount > 40) aiScore += 10;
  else if (ai.aiChangeStateCount > 20) aiScore += 7;
  else if (ai.aiChangeStateCount > 10) aiScore += 3;
  // Player reading (p2dist, p2movetype, enemynear) = GOD-level AI
  if (ai.aiTriggerComplexity > 40) aiScore += 10;
  else if (ai.aiTriggerComplexity > 20) aiScore += 7;
  else if (ai.aiTriggerComplexity > 5) aiScore += 3;
  aiScore = Math.round(aiScore);

  if (hitdefCount === 0 && aiScore === 0) {
    return {
      totalScore: 0,
      tier: 'normal',
      order: 1,
      level: 1,
      badge: 'Normal',
      breakdown: {
        avgDamage: 0, maxDamage: 0, unblockableCount: 0,
        knockdownRatio: 0, avgPausetime: 0, customStateCount: 0,
        lowCostSuperCount: 0, hitdefCount: 0, statsScore: 0, aiScore: 0,
      },
    };
  }

  // Calculate metrics
  const damages = hitdefs.map(h => h.damage[0] || 0);
  const avgDamage = hitdefCount > 0 ? damages.reduce((a, b) => a + b, 0) / hitdefCount : 0;
  const maxDamage = hitdefCount > 0 ? Math.max(...damages) : 0;

  const unblockableCount = hitdefs.filter(h => !h.guardflag || h.guardflag === '').length;
  const knockdownCount = hitdefs.filter(h => h.fall).length;
  const knockdownRatio = hitdefCount > 0 ? knockdownCount / hitdefCount : 0;

  const pausetimes = hitdefs.map(h => (h.pausetime[1] || 0));
  const avgPausetime = hitdefCount > 0 ? pausetimes.reduce((a, b) => a + b, 0) / hitdefCount : 0;

  const customStateCount = hitdefs.filter(h => h.p2stateno !== null).length;
  const lowCostSuperCount = 0;

  // Stats-based score (0-30 points)
  let statsScore = 0;
  if (stats.life > 1200) statsScore += Math.min((stats.life - 1000) / 100, 10);
  if (stats.attack > 110) statsScore += Math.min((stats.attack - 100) / 10, 10);
  if (stats.defence > 110) statsScore += Math.min((stats.defence - 100) / 10, 5);
  if (stats.power > 3000) statsScore += Math.min((stats.power - 3000) / 1000, 5);

  // Damage score (0-25 points)
  let damageScore = 0;
  if (avgDamage > 80) damageScore += Math.min((avgDamage - 60) / 10, 15);
  if (maxDamage > 200) damageScore += Math.min((maxDamage - 200) / 50, 10);

  // Unblockable score (0-20 points)
  const unblockableScore = Math.min(unblockableCount * 5, 20);

  // Knockdown score (0-10 points)
  const knockdownScore = knockdownRatio > 0.5 ? Math.min(knockdownRatio * 10, 10) : 0;

  // Pausetime abuse (0-10 points)
  const pauseScore = avgPausetime > 12 ? Math.min((avgPausetime - 10) / 2, 10) : 0;

  // Custom state abuse (0-15 points)
  const customStateScore = Math.min(customStateCount * 3, 15);

  const totalScore = Math.min(100, Math.round(
    statsScore + damageScore + unblockableScore + knockdownScore + pauseScore + customStateScore + aiScore
  ));

  // Determine tier
  let tier: PowerScore['tier'];
  let order: PowerScore['order'];
  let level: number;
  let badge: string;

  if (totalScore <= 20) {
    tier = 'normal'; order = 1; level = 1; badge = 'Normal';
  } else if (totalScore <= 40) {
    tier = 'normal'; order = 1; level = 2; badge = 'Normal';
  } else if (totalScore <= 55) {
    tier = 'semi-boss'; order = 3; level = 3; badge = 'Hard';
  } else if (totalScore <= 75) {
    tier = 'boss'; order = 4; level = 4; badge = 'Extreme';
  } else {
    tier = 'unfightable'; order = 5; level = 5; badge = 'Good';
  }

  return {
    totalScore,
    tier,
    order,
    level,
    badge,
    breakdown: {
      avgDamage: Math.round(avgDamage),
      maxDamage,
      unblockableCount,
      knockdownRatio: Math.round(knockdownRatio * 100) / 100,
      avgPausetime: Math.round(avgPausetime * 10) / 10,
      customStateCount,
      lowCostSuperCount,
      hitdefCount,
      statsScore: Math.round(statsScore),
      aiScore,
    },
  };
}
