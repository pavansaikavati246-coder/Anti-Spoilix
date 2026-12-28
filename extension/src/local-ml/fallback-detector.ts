import type { DetectionDecision, SpoilerCategory, SpoilerSeverity } from "@anti-spoilix/shared";
import type { ExtensionSettings } from "../types";

interface WeightedRule {
  pattern: RegExp;
  weight: number;
  category: SpoilerCategory;
}

const LOCAL_RULES: WeightedRule[] = [
  {
    pattern:
      /(?:\b(?:dies|died|dead|killed|kills|murdered|sacrifices himself|sacrificed|executed|mar gaya|mar gayi|maar dala|chanipoyadu|chanipoyindi|champesadu|sethutan|iranthuvittar|konnutan|marichu|konnu)\b|मर गया|मर गई|हत्या|చనిపోయాడు|చంపేశాడు|இறந்துவிட்டார்|செத்துட்டான்|മരിച്ചു|കൊന്നു)/i,
    weight: 0.48,
    category: "character_death",
  },
  {
    pattern:
      /(?:\b(?:turns out|revealed to be|is actually|true identity|real father|was the killer|traitor is|asli qatil|asli villain|asalu villain|unmayana villain|yathartha villain)\b|असली कातिल|असली विलेन|అసలు విలన్|உண்மையான வில்லன்|യഥാർത്ഥ വില്ലൻ)/i,
    weight: 0.44,
    category: "identity_revelation",
  },
  {
    pattern:
      /(?:\b(?:at the end|in the finale|ending reveals|ending revealed|ending explained|climax explained|climax revealed|post[- ]credits|final scene|spoiler alert|leaked climax|leaked ending|ant mein|climax mein|chivarlo|mudivil|avasanam)\b|अंत में|क्लाइमेक्स|చివర్లో|முடிவில்|അവസാനം)/i,
    weight: 0.42,
    category: "ending_revelation",
  },
  {
    pattern:
      /(?:\b(?:plot twist|big twist|secret twist|betrays|betrayed|secretly working|dhoka|mosam|dhrogam|chathichu)\b|धोखा|ट्विस्ट|మోసం|ట్విస్ట్|துரோகம்|ട്വിസ്റ്റ്|ചതിച്ചു)/i,
    weight: 0.36,
    category: "plot_twist",
  },
  {
    pattern:
      /(?:\b(?:season\s+\d+\s+episode\s+\d+|s\d{1,2}e\d{1,2})\b|सीजन\s*\d+|సీజన్\s*\d+|சீசன்\s*\d+|സീസൺ\s*\d+)/i,
    weight: 0.24,
    category: "episode_revelation",
  },
];

const SAFE_NEGATIONS =
  /(?:\b(?:no spoilers|spoiler[- ]free|worth watching|trailer|cinematography|soundtrack|theory|what if|bina spoiler|spoiler lekunda|spoiler illama|spoiler illathe)\b|बिना स्पॉइलर|స్పాయిలర్ లేకుండా|ஸ்பாய்லர் இல்லாமல்|സ്പോയിലർ ഇല്ലാതെ)/i;

export function runLocalFallbackDetection(
  items: Array<{ element_id: string; fingerprint: string; text: string }>,
  domain: string,
  settings: ExtensionSettings
): DetectionDecision[] {
  const siteRule = settings.protected_websites.find(
    (w) => domain === w.domain || domain.endsWith(`.${w.domain}`)
  );
  if (!settings.enabled || siteRule?.mode === "allowlist") {
    return items.map((item) => ({
      element_id: item.element_id,
      fingerprint: item.fingerprint,
      is_spoiler: false,
      severity: "non_spoiler",
      category: "none",
      confidence: 0.9,
      action: "allow",
      reason: siteRule?.mode === "allowlist" ? "site_allowlisted" : "protection_disabled",
      detected_entities: [],
      mode: "local_fallback",
    }));
  }

  return items.map((item) => {
    const lowerText = item.text.toLowerCase();
    const customMatch = settings.custom_keywords.find((kw) =>
      lowerText.includes(kw.keyword.toLowerCase())
    );
    if (customMatch) {
      return {
        element_id: item.element_id,
        fingerprint: item.fingerprint,
        is_spoiler: true,
        severity: "potential_spoiler",
        category: "plot_twist",
        confidence: 0.85,
        action: settings.auto_blur ? "blur" : "hide",
        reason: `local_keyword:${customMatch.keyword}`,
        matched_title: customMatch.keyword,
        detected_entities: [],
        mode: "local_fallback",
      };
    }

    const globalMatch = (settings.globalBlocklist ?? []).find((term) =>
      lowerText.includes(term.toLowerCase())
    );
    if (globalMatch) {
      return {
        element_id: item.element_id,
        fingerprint: item.fingerprint,
        is_spoiler: true,
        severity: "major_spoiler",
        category: "plot_twist",
        confidence: 0.9,
        action: settings.auto_blur ? "blur" : "hide",
        reason: `global_blocklist:${globalMatch}`,
        matched_title: globalMatch,
        detected_entities: [],
        mode: "local_fallback",
      };
    }

    let score = 0;
    let bestCategory: SpoilerCategory = "none";
    for (const rule of LOCAL_RULES) {
      if (rule.pattern.test(item.text)) {
        score += rule.weight;
        if (bestCategory === "none") {
          bestCategory = rule.category;
        }
      }
    }
    if (SAFE_NEGATIONS.test(item.text)) {
      score -= 0.3;
    }

    const threshold =
      settings.sensitivity === "high"
        ? 0.34
        : settings.sensitivity === "low"
          ? 0.65
          : 0.45;
    const clamped = Math.max(0, Math.min(0.95, Number(score.toFixed(2))));
    const isSpoiler = clamped >= threshold;
    const severity: SpoilerSeverity = !isSpoiler
      ? "non_spoiler"
      : clamped >= 0.7
        ? "major_spoiler"
        : "potential_spoiler";

    const category = isSpoiler ? bestCategory : "none";
    const categoryDisabled = isSpoiler && settings.disabledCategories.includes(category);
    const action = !isSpoiler || categoryDisabled ? "allow" : settings.auto_blur ? "blur" : "hide";

    return {
      element_id: item.element_id,
      fingerprint: item.fingerprint,
      is_spoiler: isSpoiler,
      severity,
      category,
      confidence: isSpoiler ? clamped : Number((1 - clamped).toFixed(2)),
      action,
      reason: categoryDisabled
        ? `category_disabled:${category}`
        : isSpoiler
          ? "local_fallback_heuristic"
          : "local_safe_discussion",
      detected_entities: [],
      mode: "local_fallback",
    };
  });
}
