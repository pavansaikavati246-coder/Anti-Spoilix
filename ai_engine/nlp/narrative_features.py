import re
from typing import Dict

# Multilingual death / ending / twist / identity / safe cues
DEATH_CUE_RE = re.compile(
    r"(?:"
    r"\b(?:dies|died|dead|death|killed|kills|murdered|sacrifices|sacrificed|executed|perishes|passes away)\b|"
    r"\b(?:mar gaya|mar gayi|maut|maar dala|maar diya|hatya|shaheed|qatl)\b|"
    r"\b(?:chanipoyadu|chanipoyindi|chanipothadu|champesadu|champesindi|maranam)\b|"
    r"\b(?:sethutan|sethuta|sethupoyitan|iranthuvittar|konnutan|kolai)\b|"
    r"\b(?:marichu|marichupoyi|konnu|kolapatha|maranam)\b|"
    r"\b(?:muere|murio|asesinado|meurt|tue)\b|"
    r"मर गया|मर गई|मौत|हत्या|मार डाला|मार दिया|"
    r"చనిపోయాడు|చనిపోయింది|చంపేశాడు|చంపేసింది|మరణం|"
    r"இறந்துவிட்டார்|செத்துட்டான்|செத்துவிட்டாள்|கொன்றுவிட்டான்|கொலை|"
    r"മരിച്ചു|മരിച്ചുപോയി|കൊന്നു|കൊലപ്പെടുത്തി|"
    r"ಸತ್ತ|ಕೊಂದ|죽었다|죽음|死んだ|殺された"
    r")",
    re.IGNORECASE,
)

ENDING_CUE_RE = re.compile(
    r"(?:"
    r"\b(?:in the end|at the end|final scene|ending|post[- ]credits|finale|last episode|concludes with|ends up)\b|"
    r"\b(?:ant mein|akhir mein|aakhir mein|climax mein|last scene)\b|"
    r"\b(?:chivarlo|chivari scene|climax lo|mugimpu|ending lo)\b|"
    r"\b(?:mudivil|kadaisi scene|climax la|ending la)\b|"
    r"\b(?:avasanam|climaxil|endingil|avasanathe scene)\b|"
    r"\b(?:al final|escena final|a la fin)\b|"
    r"अंत में|आखिर में|क्लाइमेक्स|अंतिम सीन|"
    r"చివర్లో|క్లైమాక్స్|చివరి సీన్|ముగింపులో|"
    r"முடிவில்|கடைசி காட்சி|கிளைமாக்ஸ்|"
    r"അവസാനം|ക്ലൈമാക്സിൽ|അവസാന സീൻ|"
    r"결말|엔딩|最後に"
    r")",
    re.IGNORECASE,
)

TWIST_CUE_RE = re.compile(
    r"(?:"
    r"\b(?:plot twist|turns out|revealed to be|secretly|was actually|betrays|betrayed|double agent|alive all along|hallucination|time loop)\b|"
    r"\b(?:dhoka|gaddari|pata chalta hai|zinda hai|asli raaz)\b|"
    r"\b(?:mosam|twist entante|brathike unnadu|nijam bayatapadindi)\b|"
    r"\b(?:dhrogam|uyiroda irukan|twist enna na|unmai theriyuthu)\b|"
    r"\b(?:chathichu|jeevichirippundu|sathyam purathuvannu)\b|"
    r"धोखा|गद्दारी|जिंदा है|असली राज|ट्विस्ट|"
    r"మోసం|బతికే ఉన్నాడు|ట్విస్ట్|నిజం బయటపడింది|"
    r"துரோகம்|உயிரோடு இருக்கான்|ட்விஸ்ட்|உண்மை|"
    r"ചതിച്ചു|ജീവിച്ചിരിപ്പുണ്ട്|ട്വിസ്റ്റ്|സത്യം"
    r")",
    re.IGNORECASE,
)

IDENTITY_CUE_RE = re.compile(
    r"(?:"
    r"\b(?:real father|real mother|true identity|is actually|masked villain|real killer|was the killer|the traitor is|clone of|innie is)\b|"
    r"\b(?:asli qatil|asli killer|asli villain|asli baap|asli gaddar|khud hi villain)\b|"
    r"\b(?:asalu villain|asalu killer|nijamaina tandri|asalu mosagadu)\b|"
    r"\b(?:unmayana villain|unmayana kolaiyali|asalu appa)\b|"
    r"\b(?:yathartha villain|yathartha kolali|swantham achan)\b|"
    r"असली कातिल|असली विलेन|असली बाप|असली गद्दार|"
    r"అసలు విలన్|అసలు హంతకుడు|నిజమైన తండ్రి|"
    r"உண்மையான வில்லன்|உண்மையான கொலையாளி|"
    r"യഥാർത്ഥ വില്ലൻ|യഥാർത്ഥ കൊലയാളി|"
    r"범인|흑막|黒幕|正体"
    r")",
    re.IGNORECASE,
)

NON_SPOILER_DISCUSSION_RE = re.compile(
    r"(?:"
    r"\b(?:no spoilers|spoiler[- ]free|worth watching|cinematography|soundtrack|bgm|acting|release date|trailer|cannot wait|excited to watch|highly recommend|rating|review)\b|"
    r"\b(?:bina spoiler|zabardast acting|superhit|paisa vasool|trailer mast|bgm killer|must watch)\b|"
    r"\b(?:spoiler lekunda|chala bagundi|bgm adirindi|super cinema|acting super)\b|"
    r"\b(?:spoiler illama|sema padam|bgm vera level|semma acting|mass padam)\b|"
    r"\b(?:spoiler illathe|adipoli padam|kidilan bgm|super cinema|must watch)\b|"
    r"बिना स्पॉइलर|शानदार अभिनय|म्यूजिक जबरदस्त|ट्रेलर|"
    r"స్పాయిలర్ లేకుండా|అద్భుతమైన నటన|సంగీతం బాగుంది|ట్రైలర్|"
    r"ஸ்பாய்லர் இல்லாமல்|சிறந்த நடிப்பு|இசை அருமை|டிரெய்லர்|"
    r"സ്പോയിലർ ഇല്ലാതെ|മികച്ച അഭിനയം|സംഗീതം|ട്രെയിലർ"
    r")",
    re.IGNORECASE,
)

NEGATION_OR_HYPOTHETICAL_RE = re.compile(
    r"(?:"
    r"\b(?:hope|hopefully|what if|imagine if|theory|predict|prediction|would be cool|don't tell me|avoiding spoilers|shayad|kya pata|emo|oruvela|oru paksham)\b|"
    r"शायद|अगर|అనుకుంటున్నాను|ஒருவேளை|ഒരുപക്ഷേ"
    r")",
    re.IGNORECASE,
)


def extract_narrative_features(text: str) -> Dict[str, float]:
    """Compute multilingual linguistic & narrative cues across English, Hindi, Telugu, Tamil, Malayalam, etc."""
    if not text:
        return {
            "death_cues": 0.0,
            "ending_cues": 0.0,
            "twist_cues": 0.0,
            "identity_cues": 0.0,
            "non_spoiler_cues": 0.0,
            "hypothetical_cues": 0.0,
            "has_season_ep_ref": 0.0,
            "exclamation_ratio": 0.0,
        }

    death_hits = len(DEATH_CUE_RE.findall(text))
    ending_hits = len(ENDING_CUE_RE.findall(text))
    twist_hits = len(TWIST_CUE_RE.findall(text))
    identity_hits = len(IDENTITY_CUE_RE.findall(text))
    non_spoiler_hits = len(NON_SPOILER_DISCUSSION_RE.findall(text))
    hypo_hits = len(NEGATION_OR_HYPOTHETICAL_RE.findall(text))
    has_se = (
        1.0
        if re.search(
            r"(?:\b(s\d{1,2}e?\d{0,3}|season\s+\d+|episode\s+\d+|ep\s*\d+)\b|सीजन\s*\d+|సీజన్\s*\d+|சீசன்\s*\d+|സീസൺ\s*\d+)",
            text,
            re.I,
        )
        else 0.0
    )
    excl = text.count("!") / max(len(text), 1)

    return {
        "death_cues": float(death_hits),
        "ending_cues": float(ending_hits),
        "twist_cues": float(twist_hits),
        "identity_cues": float(identity_hits),
        "non_spoiler_cues": float(non_spoiler_hits),
        "hypothetical_cues": float(hypo_hits),
        "has_season_ep_ref": has_se,
        "exclamation_ratio": float(excl),
    }
