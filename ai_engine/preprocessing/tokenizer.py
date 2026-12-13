from typing import List
import regex

TOKEN_RE = regex.compile(r"[\p{L}\p{M}\p{N}]+(?:'[\p{L}]+)?")

STOPWORDS = {
    "a", "an", "the", "and", "or", "but", "if", "in", "on", "at", "to", "for",
    "of", "with", "by", "from", "as", "is", "are", "was", "were", "be", "been",
    "being", "it", "its", "this", "that", "these", "those", "i", "me", "my",
    "you", "your", "we", "our", "they", "their", "so", "very", "just", "really",
    # Hindi common particles
    "है", "हैं", "था", "थी", "थे", "का", "की", "के", "को", "में", "से", "पर", "और", "यह", "वह",
    "hai", "hain", "tha", "thi", "ka", "ki", "ke", "ko", "mein", "se", "aur",
    # Telugu / Tamil / Malayalam common particles
    "లో", "ని", "కి", "కు", "మరియు", "ఉంది", "lo", "ni", "ki", "ga", "undi",
    "ஒரு", "மற்றும்", "இந்த", "அந்த", "oru", "indha", "andha",
    "ഒരു", "ആണ്", "ഈ", "ആ", "oru", "aanu", "ee",
}


def tokenize(text: str, remove_stopwords: bool = False) -> List[str]:
    """Unicode-aware tokenizer preserving Devanagari, Telugu, Tamil, Malayalam, and Latin marks."""
    tokens = [tok.lower() for tok in TOKEN_RE.findall(text)]
    if remove_stopwords:
        return [t for t in tokens if t not in STOPWORDS]
    return tokens
