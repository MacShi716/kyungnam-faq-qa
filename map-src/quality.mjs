/** Map render quality tiers. No DOM writes. */

export const QUALITY_KEY = "campus_map_quality";

const TIERS = ["low", "medium", "high"];

export function normalizeTier(value) {
  return TIERS.includes(value) ? value : "auto";
}

export function detectTier(env = {}) {
  const w = env.width ?? (typeof window !== "undefined" ? window.innerWidth : 1280);
  const coarse = env.coarse ?? false;
  const cores = env.cores ?? 4;
  if (coarse || w < 420) return "low";
  if (w < 820 || cores < 4) return "medium";
  return "high";
}

export function resolveTier(override, env) {
  const norm = normalizeTier(override);
  if (norm !== "auto") return norm;
  return detectTier(env);
}

/** Renderer knobs per tier. */
export function tierSettings(tier) {
  if (tier === "low") {
    return {
      pixelRatioMul: 0.72,
      antialias: false,
      shadows: false,
      shadowMapSize: 512,
      treeFactor: 0.35,
      skySegments: 16,
    };
  }
  if (tier === "medium") {
    return {
      pixelRatioMul: 0.88,
      antialias: true,
      shadows: true,
      shadowMapSize: 768,
      treeFactor: 0.65,
      skySegments: 22,
    };
  }
  return {
    pixelRatioMul: 1,
    antialias: true,
    shadows: true,
    shadowMapSize: 1024,
    treeFactor: 1,
    skySegments: 28,
  };
}