"""Build a large, balanced multilingual spoiler dataset across English, Hindi, Telugu, Tamil, Malayalam, Kannada, Spanish, French, Korean, and Japanese."""
from pathlib import Path
import random
import pandas as pd


def _build_rows() -> list[dict[str, str]]:
    rows: list[dict[str, str]] = []

    def add(text: str, label: str, category: str, language: str) -> None:
        rows.append(
            {
                "text": text.strip(),
                "label": label,
                "category": category,
                "language": language,
            }
        )

    # -------------------------------------------------------------------------
    # 1. ENGLISH (Movies, TV Series, Anime, Reviews, Hard Negatives)
    # -------------------------------------------------------------------------
    en_titles = [
        ("Severance", "Mark Scout", "Gemma", 2, 7),
        ("Breaking Bad", "Walter White", "Hank Schrader", 5, 14),
        ("Stranger Things", "Eleven", "Eddie Munson", 4, 9),
        ("The Last of Us", "Joel", "Ellie", 2, 2),
        ("Attack on Titan", "Eren Yeager", "Mikasa", 4, 28),
        ("Succession", "Logan Roy", "Kendall", 4, 3),
        ("Mirzapur", "Guddu Pandit", "Munna Bhaiya", 2, 10),
        ("Sacred Games", "Sartaj Singh", "Ganesh Gaitonde", 2, 8),
        ("Dark", "Jonas Kahnwald", "Martha", 3, 8),
        ("Squid Game", "Seong Gi-hun", "Oh Il-nam", 1, 9),
        ("House of the Dragon", "Rhaenyra", "Daemon", 2, 8),
        ("The Boys", "Billy Butcher", "Homelander", 4, 8),
        ("Jujutsu Kaisen", "Gojo Satoru", "Sukuna", 3, 12),
        ("Money Heist", "Tokyo", "The Professor", 5, 5),
        ("Game of Thrones", "Ned Stark", "Jon Snow", 1, 9),
        ("Arcane", "Jinx", "Vi", 2, 9),
    ]
    for title, ch1, ch2, s, ep in en_titles:
        add(f"I finally started watching {title} tonight and the cinematography in the pilot is stunning.", "non_spoiler", "none", "en")
        add(f"No spoilers please! I am only halfway through Season {s} of {title} and loving {ch1}'s acting.", "non_spoiler", "none", "en")
        add(f"The background score and sound design in {title} gave me chills without giving anything away.", "non_spoiler", "none", "en")
        add(f"Is {title} worth watching if I enjoy slow-burn mysteries featuring characters like {ch1} and {ch2}?", "non_spoiler", "none", "en")
        add(f"Avoiding social media until I finish {title} Season {s} Episode {ep} this weekend!", "non_spoiler", "none", "en")
        add(f"What if {ch2} is just pretending to help {ch1}? Just a fan theory before the finale!", "non_spoiler", "none", "en")
        add(f"Wait until you reach {title} Season {s} Episode {ep}, that hallway scene flips everything about {ch2}.", "potential_spoiler", "episode_revelation", "en")
        add(f"In Season {s} Episode {ep} of {title}, {ch1} discovers a hidden file proving the syndicate lied.", "potential_spoiler", "episode_revelation", "en")
        add(f"There is a huge plot twist near the ending of {title} Season {s} when {ch2} breaks the truce.", "potential_spoiler", "plot_twist", "en")
        add(f"By the end of {title} Episode {ep}, the archive tape exposes {ch2}'s secret alliance.", "potential_spoiler", "identity_revelation", "en")
        add(f"Watch closely in the {title} post-credits scene because the countdown clock resets.", "potential_spoiler", "ending_revelation", "en")
        add(f"In {title} Season {s} Episode {ep}, {ch2} is killed right in front of {ch1} during the ambush.", "major_spoiler", "character_death", "en")
        add(f"Major spoiler for {title}: {ch1} dies at the end after sacrificing himself to stop the crisis.", "major_spoiler", "character_death", "en")
        add(f"Turns out {ch2} was actually the masked villain orchestrating {title} from Season 1.", "major_spoiler", "identity_revelation", "en")
        add(f"In the {title} series finale, the ending reveals {ch1} was trapped inside a simulation the entire time.", "major_spoiler", "ending_revelation", "en")
        add(f"Plot twist in {title}: {ch2} betrays {ch1} and executes the commander in the final scene.", "major_spoiler", "plot_twist", "en")

    # Additional standalone English movie/show classics
    en_extra = [
        ("Tony Stark dies at the end of Avengers Endgame after snapping the Infinity Gauntlet.", "major_spoiler", "character_death"),
        ("Darth Vader is revealed to be Luke Skywalker's real father in The Empire Strikes Back.", "major_spoiler", "identity_revelation"),
        ("Bruce Willis's character in The Sixth Sense was dead the entire time.", "major_spoiler", "plot_twist"),
        ("Tyler Durden turns out to be a split personality hallucination in Fight Club.", "major_spoiler", "identity_revelation"),
        ("Howard Hamlin is shot dead in Jimmy and Kim's apartment by Lalo Salamanca.", "major_spoiler", "character_death"),
        ("Snape kills Dumbledore at the top of the Astronomy Tower in Half-Blood Prince.", "major_spoiler", "character_death"),
        ("In Shutter Island, Teddy Daniels turns out to be patient Andrew Laeddis.", "major_spoiler", "identity_revelation"),
        ("At the end of Parasite, Ki-taek stabs Mr. Park and hides in the underground bunker.", "major_spoiler", "ending_revelation"),
        ("Honestly, the costume design and practical effects in Dune Part Two deserve every award.", "non_spoiler", "none"),
        ("Can someone confirm the runtime and release date of the next season without spoilers?", "non_spoiler", "none"),
        ("Left the cinema speechless after the premiere, zero spoilers—just go see it on IMAX!", "non_spoiler", "none"),
        ("I really hope my favorite detective survives the next episode, the tension is unreal.", "non_spoiler", "none"),
        ("In Episode 6 the vault opens and shows why the commander fled the station.", "potential_spoiler", "episode_revelation"),
        ("The penultimate episode reveals that the loyal bodyguard erased all the security logs.", "potential_spoiler", "plot_twist"),
    ]
    for t, lbl, cat in en_extra:
        add(t, lbl, cat, "en")

    # -------------------------------------------------------------------------
    # 2. HINDI (Devanagari) & HINGLISH (Romanized Hindi)
    # -------------------------------------------------------------------------
    hi_entities = [
        ("मिर्जापुर", "मुन्ना भैया", "गुड्डू पंडित", 2, 10),
        ("सेक्रेड गेम्स", "सरताज सिंह", "गणेश गायतोंडे", 2, 8),
        ("द फैमिली मैन", "श्रीकांत तिवारी", "चेल्लम सर", 2, 9),
        ("पंचायत", "अभिषेक", "प्रधान जी", 3, 8),
        ("बाहुबली", "कटप्पा", "अमरेंद्र बाहुबली", 1, 1),
        ("आरआरआर", "राम", "भीम", 1, 1),
        ("पुष्पा", "पुष्पा राज", "भंवर सिंह", 2, 1),
        ("कल्कि 2898 एडी", "भैरव", "अश्वत्थामा", 1, 1),
        ("जवान", "आजाद", "विक्रम राठौड़", 1, 1),
        ("दृश्यम", "विजय सलगांवकर", "मीरा", 2, 1),
        ("एनिमल", "रणविजय", "अबरार", 1, 1),
        ("पाताल लोक", "हाथीराम चौधरी", "हथौड़ा त्यागी", 1, 9),
    ]
    for title, c1, c2, s, ep in hi_entities:
        # Devanagari Hindi
        add(f"{title} का ट्रेलर देखकर बहुत मजा आया, बिना स्पॉइलर के बताओ फिल्म कैसी है?", "non_spoiler", "none", "hi")
        add(f"{title} में {c1} की शानदार अभिनय और म्यूजिक जबरदस्त है, जरूर देखें।", "non_spoiler", "none", "hi")
        add(f"कृपया {title} सीजन {s} का कोई स्पॉइलर न दें, मैं अभी एपिसोड 2 पर हूं।", "non_spoiler", "none", "hi")
        add(f"शायद {title} के अगले भाग में {c1} और {c2} साथ आएंगे, यह सिर्फ मेरा अंदाजा है।", "non_spoiler", "none", "hi")
        add(f"{title} सीजन {s} एपिसोड {ep} में बड़ा मोड़ आता है जब {c2} का पुराना राज खुलता है।", "potential_spoiler", "episode_revelation", "hi")
        add(f"{title} के बीच में ही पता चलता है कि {c1} को टीम के अंदर से धोखा मिल रहा है।", "potential_spoiler", "plot_twist", "hi")
        add(f"क्लाइमेक्स से ठीक पहले {title} में {c2} गुप्त फाइल लेकर गायब हो जाता है।", "potential_spoiler", "ending_revelation", "hi")
        add(f"{title} के अंत में {c2} की मौत हो जाती है और {c1} उसे बचा नहीं पाता।", "major_spoiler", "character_death", "hi")
        add(f"बड़ा स्पॉइलर: {title} सीजन {s} में {c1} ने {c2} को गोली मारकर हत्या कर दी।", "major_spoiler", "character_death", "hi")
        add(f"{title} के क्लाइमेक्स में खुलासा होता है कि {c2} ही असली कातिल और विलेन था।", "major_spoiler", "identity_revelation", "hi")
        add(f"{title} के अंतिम सीन में {c1} खुद को बलिदान कर देता है ताकि शहर बच सके।", "major_spoiler", "ending_revelation", "hi")

        # Hinglish (Romanized Hindi)
        add(f"{title} bina spoiler ke batao kaisi lagi, trailer aur bgm bahut mast hai!", "non_spoiler", "none", "hi-Latn")
        add(f"Bhai {title} mein {c1} ki acting zabardast hai, season {s} ka intezar nahi ho raha.", "non_spoiler", "none", "hi-Latn")
        add(f"Koi spoiler mat dena yaar, main abhi {title} dekhna shuru kar raha hoon.", "non_spoiler", "none", "hi-Latn")
        add(f"{title} season {s} episode {ep} mein ek bada twist aata hai jab {c2} ka raaz khulta hai.", "potential_spoiler", "episode_revelation", "hi-Latn")
        add(f"Interval ke baad {title} mein pata chalta hai ki {c1} ko apne hi dost se dhoka mila.", "potential_spoiler", "plot_twist", "hi-Latn")
        add(f"{title} ke ant mein {c2} mar gaya aur {c1} aakhiri scene mein badla leta hai.", "major_spoiler", "character_death", "hi-Latn")
        add(f"Spoiler alert: {title} mein {c1} ne {c2} ko maar dala aur asli villain khud commander tha!", "major_spoiler", "identity_revelation", "hi-Latn")
        add(f"{title} ke climax mein {c2} ki maut ho jati hai aur post credit scene mein {c1} zinda nikla.", "major_spoiler", "ending_revelation", "hi-Latn")

    # -------------------------------------------------------------------------
    # 3. TELUGU (Script) & TENGLISH (Romanized Telugu)
    # -------------------------------------------------------------------------
    te_entities = [
        ("బాహుబలి", "కట్టప్ప", "అమరేంద్ర బాహుబలి", 2, 1),
        ("ఆర్ఆర్ఆర్", "రామ్", "భీమ్", 1, 1),
        ("పుష్ప 2", "పుష్ప రాజ్", "భన్వర్ సింగ్", 2, 1),
        ("సలార్", "దేవా", "వరదరాజ మన్నార్", 1, 1),
        ("కల్కి 2898 ఏడీ", "భైరవ", "కర్ణుడు", 1, 1),
        ("దేవర", "దేవర", "వరద", 1, 1),
        ("ఈగ", "నాని", "సుదీప్", 1, 1),
        ("మగధీర", "కాలభైరవ", "రణదేవ్ బిల్లా", 1, 1),
        ("రంగస్థలం", "చిట్టిబాబు", "కుమార్ బాబు", 1, 1),
        ("విక్రమ్", "విక్రమ్", "సந்தానం", 1, 1),
        ("బ్రేకింగ్ బ్యాడ్", "వాల్టర్ వైట్", "హ్యాంక్", 5, 14),
    ]
    for title, c1, c2, s, ep in te_entities:
        # Telugu Script
        add(f"{title} సినిమా ట్రైలర్ మరియు సంగీతం అద్భుతంగా ఉన్నాయి, స్పాయిలర్ లేకుండా రివ్యూ చెప్పండి.", "non_spoiler", "none", "te")
        add(f"{title} లో {c1} నటన చాలా బాగుంది, థియేటర్లో చూడటానికి బెస్ట్ మూవీ.", "non_spoiler", "none", "te")
        add(f"దయచేసి {title} గురించి స్పాయిలర్లు చెప్పకండి, నేను ఈ వీకెండ్ లో చూస్తాను.", "non_spoiler", "none", "te")
        add(f"బహుశా {title} లో {c2} మళ్ళీ తిరిగి వస్తాడేమో అని నాకు అనిపిస్తోంది.", "non_spoiler", "none", "te")
        add(f"{title} సీజన్ {s} ఎపిసోడ్ {ep} లో {c2} గురించి ఊహించని ట్విస్ట్ బయటపడుతుంది.", "potential_spoiler", "episode_revelation", "te")
        add(f"{title} ఇంటర్వెల్ సీన్ లో {c1} తన స్నేహితుడే మోసం చేశాడని తెలుసుకుంటాడు.", "potential_spoiler", "plot_twist", "te")
        add(f"{title} క్లైమాక్స్ లో చివరి సీన్ చూస్తే {c2} నిజమైన ఉద్దేశం అర్థమవుతుంది.", "potential_spoiler", "ending_revelation", "te")
        add(f"{title} చివర్లో {c2} చనిపోయాడు, {c1} శత్రువులందరినీ చంపేశాడు.", "major_spoiler", "character_death", "te")
        add(f"పెద్ద స్పాయిలర్: {title} లో అసలు విలన్ {c2} కాదు, {c1} తండ్రి వెనుక ఉండి నడిపించాడు.", "major_spoiler", "identity_revelation", "te")
        add(f"{title} ముగింపులో {c1} తన ప్రాణాలను త్యాగం చేసి {c2} ను కాపాడతాడు.", "major_spoiler", "ending_revelation", "te")

        # Tenglish (Romanized Telugu)
        add(f"{title} movie spoiler lekunda cheppandi bros, bgm and cinematography chala bagundi anta!", "non_spoiler", "none", "te-Latn")
        add(f"{title} lo {c1} acting super undi, theatre experience miss avvakandi.", "non_spoiler", "none", "te-Latn")
        add(f"Evaru spoilers ivvakandi please, nenu repu {title} movie chustunna.", "non_spoiler", "none", "te-Latn")
        add(f"{title} interval bang lo oka pedda twist undi, {c2} gurinchi nijam bayatapadindi.", "potential_spoiler", "plot_twist", "te-Latn")
        add(f"Season {s} Episode {ep} lo {c1} ki secret letter dorukutundi, story motham maruthundi.", "potential_spoiler", "episode_revelation", "te-Latn")
        add(f"{title} chivarlo {c2} chanipoyadu, {c1} climax lo villain ni champesadu!", "major_spoiler", "character_death", "te-Latn")
        add(f"Major spoiler: {title} lo asalu villain {c2} eh ani climax lo reveal chestaru, {c1} ni mosam chesadu.", "major_spoiler", "identity_revelation", "te-Latn")
        add(f"{title} ending lo {c1} chanipokunda brathike unnadu ani post credits lo chupistaru.", "major_spoiler", "ending_revelation", "te-Latn")

    # -------------------------------------------------------------------------
    # 4. TAMIL (Script) & TANGLISH (Romanized Tamil)
    # -------------------------------------------------------------------------
    ta_entities = [
        ("விக்ரம்", "விக்ரம்", "அமர்", 1, 1),
        ("லியோ", "பார்த்திபன்", "ஆண்டனி தாஸ்", 1, 1),
        ("ஜெயிலர்", "முத்துவேல் பாண்டியன்", "வர்மன்", 1, 1),
        ("கைதி", "டில்லி", "பிஜாய்", 1, 1),
        ("மகாராஜா", "மகாராஜா", "செல்வம்", 1, 1),
        ("பொன்னியின் செல்வன்", "அருள்மொழிவர்மன்", "ஆதித்த கரிகாலன்", 2, 1),
        ("வட சென்னை", "அன்பு", "ராஜன்", 1, 1),
        ("சுழல்", "சக்கரை", "நந்தினி", 1, 8),
        ("வேட்டையன்", "அதியன்", "சத்யதேவ்", 1, 1),
        ("அமரன்", "முகுந்த்", "இந்து", 1, 1),
    ]
    for title, c1, c2, s, ep in ta_entities:
        # Tamil Script
        add(f"{title} படம் ஸ்பாய்லர் இல்லாமல் எப்படி இருக்கிறது? இசை மற்றும் டிரெய்லர் அருமை.", "non_spoiler", "none", "ta")
        add(f"{title} படத்தில் {c1} நடிப்பு பிரமாதம், குடும்பத்துடன் பார்க்க வேண்டிய படம்.", "non_spoiler", "none", "ta")
        add(f"தயவுசெய்து {title} கதையை சொல்லாதீர்கள், நான் நாளைதான் படம் பார்க்கப் போகிறேன்.", "non_spoiler", "none", "ta")
        add(f"ஒருவேளை {title} இரண்டாம் பாகத்தில் {c2} மீண்டும் வருவார் என்று நினைக்கிறேன்.", "non_spoiler", "none", "ta")
        add(f"{title} சீசன் {s} எபிசோட் {ep} இல் {c2} மறைத்த பெரிய ரகசியம் வெளிவருகிறது.", "potential_spoiler", "episode_revelation", "ta")
        add(f"{title} இடைவேளை காட்சியில் {c1} தன் நண்பனால் துரோகம் செய்யப்பட்டதை அறிகிறார்.", "potential_spoiler", "plot_twist", "ta")
        add(f"{title} கிளைமாக்ஸ் காட்சிக்கு முன் {c2} உண்மையான அடையாளம் குறித்த குறிப்பு வருகிறது.", "potential_spoiler", "identity_revelation", "ta")
        add(f"{title} முடிவில் {c2} கொல்லப்பட்டு இறந்துவிட்டார், {c1} பழிவாங்குகிறார்.", "major_spoiler", "character_death", "ta")
        add(f"பெரிய ஸ்பாய்லர்: {title} படத்தில் உண்மையான வில்லன் {c2} தான், {c1} இதை இறுதியில் கண்டுபிடிக்கிறார்.", "major_spoiler", "identity_revelation", "ta")
        add(f"{title} கடைசி காட்சியில் {c1} உயிரிழந்து தன் மக்களை காப்பாற்றுகிறார்.", "major_spoiler", "ending_revelation", "ta")

        # Tanglish (Romanized Tamil)
        add(f"{title} spoiler illama review sollunga nanba, bgm vera level nu solranga!", "non_spoiler", "none", "ta-Latn")
        add(f"{title} padathula {c1} acting sema mass, theatre la miss pannathinga.", "non_spoiler", "none", "ta-Latn")
        add(f"Please yaarum {title} spoilers podathinga, naan inime thaan paaka poren.", "non_spoiler", "none", "ta-Latn")
        add(f"{title} interval la oru periya twist iruku, {c2} dhrogam pannitan nu theriyuthu.", "potential_spoiler", "plot_twist", "ta-Latn")
        add(f"Season {s} Episode {ep} la {c1} oru secret room ah open panraan, story eh maaruthu.", "potential_spoiler", "episode_revelation", "ta-Latn")
        add(f"{title} mudivil {c2} sethutan, {c1} climax la ella villain aiyum konnutan!", "major_spoiler", "character_death", "ta-Latn")
        add(f"Spoiler alert: {title} la unmayana villain {c2} illa, {c1} oda boss thaan asli kolaiyali!", "major_spoiler", "identity_revelation", "ta-Latn")
        add(f"{title} ending la {c1} sethupoyitan nu ninaicha post credits la uyiroda irukan!", "major_spoiler", "ending_revelation", "ta-Latn")

    # -------------------------------------------------------------------------
    # 5. MALAYALAM (Script) & MANGLISH (Romanized Malayalam)
    # -------------------------------------------------------------------------
    ml_entities = [
        ("ദൃശ്യം", "ജോർജ്കുട്ടി", "വരുൺ", 2, 1),
        ("മഞ്ഞുമ്മൽ ബോയ്സ്", "സുഭാഷ്", "കുട്ടൻ", 1, 1),
        ("ഭ്രമയുഗം", "കൊടുമൺ പോറ്റി", "തേവൻ", 1, 1),
        ("ലൂസിഫർ", "സ്റ്റീഫൻ നെടുമ്പള്ളി", "ബോബി", 1, 1),
        ("ആവേശം", "രംഗൻ", "അമ്പാൻ", 1, 1),
        ("പ്രേമലു", "സച്ചിൻ", "റീനു", 1, 1),
        ("മിന്നൽ മുരളി", "ജെയ്സൺ", "ഷിബു", 1, 1),
        ("കുമ്പളങ്ങി നൈറ്റ്സ്", "ഷമ്മി", "ബോബി", 1, 1),
        ("മാർക്കോ", "മാർക്കോ", "വിക്ടർ", 1, 1),
        ("കേരള ക്രൈം ഫയൽസ്", "മനോജ്", "ഷിജു", 1, 6),
    ]
    for title, c1, c2, s, ep in ml_entities:
        # Malayalam Script
        add(f"{title} സിനിമ സ്പോയിലർ ഇല്ലാതെ എങ്ങനെയുണ്ട്? സംഗീതവും ട്രെയിലറും ഗംഭീരമാണ്.", "non_spoiler", "none", "ml")
        add(f"{title} ചിത്രത്തിൽ {c1} മികച്ച അഭിനയമാണ് കാഴ്ചവെച്ചത്, തീർച്ചയായും കാണേണ്ട സിനിമ.", "non_spoiler", "none", "ml")
        add(f"ദയവായി {title} കഥയിലെ ട്വിസ്റ്റുകൾ പറയരുത്, ഞാൻ നാളെയാണ് കാണുന്നത്.", "non_spoiler", "none", "ml")
        add(f"ഒരുപക്ഷേ {title} രണ്ടാം ഭാഗത്തിൽ {c2} തിരിച്ചുവരാൻ സാധ്യതയുണ്ട്.", "non_spoiler", "none", "ml")
        add(f"{title} സീസൺ {s} എപ്പിസോഡ് {ep} ൽ {c2} മറച്ചുവെച്ച വലിയ രഹസ്യം പുറത്തുവരുന്നു.", "potential_spoiler", "episode_revelation", "ml")
        add(f"{title} ഇന്റർവെൽ സമയത്ത് {c1} നെ സ്വന്തം സുഹൃത്ത് ചതിച്ചതായി അറിയുന്നു.", "potential_spoiler", "plot_twist", "ml")
        add(f"{title} ക്ലൈമാക്സിന് തൊട്ടുമുമ്പ് {c2} യഥാർത്ഥത്തിൽ ആരാണെന്ന സൂചന ലഭിക്കുന്നു.", "potential_spoiler", "identity_revelation", "ml")
        add(f"{title} അവസാനം {c2} മരിച്ചു, {c1} ശത്രുവിനെ കൊലപ്പെടുത്തി.", "major_spoiler", "character_death", "ml")
        add(f"വലിയ സ്പോയിലർ: {title} സിനിമയിൽ യഥാർത്ഥ വില്ലൻ {c2} അല്ല, {c1} തന്നെയാണ് കൊലയാളി!", "major_spoiler", "identity_revelation", "ml")
        add(f"{title} അവസാന സീനിൽ {c1} തന്റെ ജീവൻ ബലിയർപ്പിച്ച് കുടുംബത്തെ രക്ഷിക്കുന്നു.", "major_spoiler", "ending_revelation", "ml")

        # Manglish (Romanized Malayalam)
        add(f"{title} spoiler illathe parayu machane, bgm and making adipoli aanennu kettallo!", "non_spoiler", "none", "ml-Latn")
        add(f"{title} padathil {c1} kidilan acting aanu, theatre watch must aanu.", "non_spoiler", "none", "ml-Latn")
        add(f"Aarum spoilers idalle please, njan nale rathri {title} kaanan povuva.", "non_spoiler", "none", "ml-Latn")
        add(f"{title} interval kazhiyumbo oru nalla twist undu, {c2} chathichu ennu manasilavum.", "potential_spoiler", "plot_twist", "ml-Latn")
        add(f"Season {s} Episode {ep} il {c1} police stationil ninnu secret evidence kandupidikkunnu.", "potential_spoiler", "episode_revelation", "ml-Latn")
        add(f"{title} avasanam {c2} marichu, {c1} climax il villain ne konnu!", "major_spoiler", "character_death", "ml-Latn")
        add(f"Spoiler alert: {title} il yathartha villain {c2} aanu, {c1} ne chathichathu avan thanne!", "major_spoiler", "identity_revelation", "ml-Latn")
        add(f"{title} climaxil {c1} marichupoyi ennu karuthiyal post credit il jeevichirippundu!", "major_spoiler", "ending_revelation", "ml-Latn")

    # -------------------------------------------------------------------------
    # 6. KANNADA, SPANISH, FRENCH, KOREAN, JAPANESE
    # -------------------------------------------------------------------------
    kn_entities = [
        ("ಕೆಜಿಎಫ್", "ರಾಕಿ ಭಾಯ್", "ಅಧೀರ", 2, 1),
        ("ಕಾಂತಾರ", "ಶಿವ", "ಮುರಳೀಧರ", 1, 1),
        ("ವಿಕ್ರಾಂತ್ ರೋಣ", "ವಿಕ್ರಾಂತ್ ರೋಣ", "ಸಂಜು", 1, 1),
        ("ಸಪ್ತ ಸಾಗರದಾಚೆ ಎಲ್ಲೋ", "ಮನು", "ಪ್ರಿಯಾ", 1, 1),
        ("ಲೂಸಿಯಾ", "ನಿಕ್ಕಿ", "ಶ್ವೇತಾ", 1, 1),
        ("ಉಳಿದವರು ಕಂಡಂತೆ", "ರಿಚ್ಚಿ", "ರಘು", 1, 1),
    ]
    for title, c1, c2, s, ep in kn_entities:
        add(f"{title} ಚಿತ್ರದ ಸಂಗೀತ ಮತ್ತು {c1} ನಟನೆ ಅದ್ಭುತವಾಗಿದೆ, ಸ್ಪಾಯಿಲರ್ ಇಲ್ಲದೆ ಹೇಳಿ.", "non_spoiler", "none", "kn")
        add(f"ದಯವಿಟ್ಟು {title} ಕಥೆಯನ್ನು ಹೇಳಬೇಡಿ, ನಾನು ಇನ್ನೂ ಸಿನಿಮಾ ನೋಡಿಲ್ಲ.", "non_spoiler", "none", "kn")
        add(f"{title} ಚಿತ್ರದಲ್ಲಿ {c1} ಅಭಿನಯ ತುಂಬಾ ಚೆನ್ನಾಗಿದೆ, ಟ್ರೇಲರ್ ಸೂಪರ್.", "non_spoiler", "none", "kn")
        add(f"{title} ಸೀಸನ್ {s} ಎಪಿಸೋಡ್ {ep} ನಲ್ಲಿ {c2} ಕುರಿತು ದೊಡ್ಡ ಟ್ವಿಸ್ಟ್ ಸಿಗುತ್ತದೆ.", "potential_spoiler", "episode_revelation", "kn")
        add(f"{title} ಕ್ಲೈಮ್ಯಾಕ್ಸ್ ಹತ್ತಿರ ಬಂದಾಗ {c2} ರಹಸ್ಯ ಬಯಲಾಗುತ್ತದೆ.", "potential_spoiler", "plot_twist", "kn")
        add(f"{title} ಮಧ್ಯಂತರದಲ್ಲಿ {c1} ಗೆ ತನ್ನ ಸ್ನೇಹಿತನೇ ಮೋಸ ಮಾಡಿದ್ದಾನೆ ಎಂದು ತಿಳಿಯುತ್ತದೆ.", "potential_spoiler", "plot_twist", "kn")
        add(f"{title} ಅಂತ್ಯದಲ್ಲಿ {c2} ಸತ್ತನು ಮತ್ತು {c1} ನಿಜವಾದ ಹಂತಕನನ್ನು ಕೊಂದನು.", "major_spoiler", "character_death", "kn")
        add(f"ದೊಡ್ಡ ಸ್ಪಾಯಿಲರ್: {title} ಚಿತ್ರದಲ್ಲಿ ನಿಜವಾದ ವಿಲನ್ {c2} ಅಲ್ಲ, {c1} ತಾನೇ ಕೊಲೆಗಾರ.", "major_spoiler", "identity_revelation", "kn")

    # Additional varied social/forum phrasing across EN, HI, TE, TA, ML
    conversational_pack = [
        # English varied discussions & hard negatives
        ("Anyone else watching the new season tonight? Please keep comments spoiler-free!", "non_spoiler", "none", "en"),
        ("Can't believe how good the editing and color grading are in this thriller.", "non_spoiler", "none", "en"),
        ("I hate when people post character death rumors with zero proof, let's wait for the release.", "non_spoiler", "none", "en"),
        ("Heard the ending is controversial, no spoilers please until Sunday!", "non_spoiler", "none", "en"),
        ("Around minute 42 of Episode 5, the vault code reveals the spy's birthdate.", "potential_spoiler", "episode_revelation", "en"),
        ("Midway through Act 2, the witness admits she forged the police report.", "potential_spoiler", "plot_twist", "en"),
        ("In the final five minutes, the detective opens the locker and finds his own badge inside.", "potential_spoiler", "ending_revelation", "en"),
        ("Confirmed spoiler: the captain is executed by firing squad in the season finale.", "major_spoiler", "character_death", "en"),
        ("Spoiler: the helpful neighbor was the serial killer wearing a disguise the whole movie.", "major_spoiler", "identity_revelation", "en"),
        ("The ending shows the protagonist waking up in 1985, revealing the whole rescue failed.", "major_spoiler", "ending_revelation", "en"),
        # Hindi / Hinglish varied discussions
        ("इस वेब सीरीज की सिनेमैटोग्राफी और डायलॉग कमाल के हैं, बिना स्पॉइलर रिव्यू पढ़ें।", "non_spoiler", "none", "hi"),
        ("दोस्तों प्लीज आखिरी एपिसोड का सस्पेंस मत बताना, मैं रात को देखूंगा।", "non_spoiler", "none", "hi"),
        ("तीसरे एपिसोड के आखिर में पता चलता है कि गवाह ने झूठी गवाही दी थी।", "potential_spoiler", "episode_revelation", "hi"),
        ("इंटरवल से ठीक पहले हीरो को एहसास होता है कि उसका भाई ही गद्दार है।", "potential_spoiler", "plot_twist", "hi"),
        ("असली सस्पेंस यही है कि आखिरी सीन में मुख्य किरदार की गोली लगने से मौत हो जाती है।", "major_spoiler", "character_death", "hi"),
        ("फिल्म के अंत में खुलासा होता है कि पुलिस ऑफिसर ही मास्टरमाइंड और असली कातिल था।", "major_spoiler", "identity_revelation", "hi"),
        ("Yaar koi bina spoiler ke batao ki climax worth watching hai ya nahi?", "non_spoiler", "none", "hi-Latn"),
        ("Season 2 ka trailer fire hai, background music aur action next level lag raha hai!", "non_spoiler", "none", "hi-Latn"),
        ("Episode 6 ke last 5 minutes mein ek shock twist aata hai jab secret diary milti hai.", "potential_spoiler", "episode_revelation", "hi-Latn"),
        ("Ending mein villain ne hero ke mentor ko maar diya aur khud jail se bhaag gaya.", "major_spoiler", "character_death", "hi-Latn"),
        # Telugu / Tenglish varied discussions
        ("ఈ సినిమాలో బ్యాక్‌గ్రౌండ్ స్కోర్ అదిరిపోయింది, స్పాయిలర్లు లేకుండా థియేటర్లో ఎంజాయ్ చేయండి.", "non_spoiler", "none", "te"),
        ("ఎపిసోడ్ 4 లో హీరో రహస్య గదిలో ఉన్న పాత ఫోటోను చూసి షాక్ అవుతాడు.", "potential_spoiler", "episode_revelation", "te"),
        ("సినిమా చివర్లో అసలు హంతకుడు డిటెక్టివ్ సోదరుడే అని నిజం బయటపడుతుంది.", "major_spoiler", "identity_revelation", "te"),
        ("Heroine chivarlo chanipothundi ani evaru cheppakandi, wait—already spoiler vachesindi!", "major_spoiler", "character_death", "te-Latn"),
        ("Theatre lo sound quality super undi, no spoilers just go watch with friends!", "non_spoiler", "none", "te-Latn"),
        ("Interval scene lo hero ki thana friend eh undercover cop ani telustundi.", "potential_spoiler", "plot_twist", "te-Latn"),
        # Tamil / Tanglish varied discussions
        ("இந்த படத்தின் ஒளிப்பதிவும் பின்னணி இசையும் அபாரம், ஸ்பாய்லர் இல்லாமல் பாருங்கள்.", "non_spoiler", "none", "ta"),
        ("எபிசோட் 7 முடிவில் காணாமல் போன சாட்சி உயிரோடு இருப்பது தெரியவருகிறது.", "potential_spoiler", "episode_revelation", "ta"),
        ("கிளைமாக்ஸில் கதாநாயகன் தன்னை தியாகம் செய்து குடும்பத்தை காப்பாற்றி உயிரிழக்கிறார்.", "major_spoiler", "character_death", "ta"),
        ("Padam semma mass, bgm ku theatre ah adhiruthu! Zero spoilers, must watch.", "non_spoiler", "none", "ta-Latn"),
        ("Episode 4 la villain oda secret hideout kandupidikuranga, semma twist!", "potential_spoiler", "episode_revelation", "ta-Latn"),
        ("Climax la unmayana traitor police commissioner thaan nu reveal aaguthu, hero avana konnutan!", "major_spoiler", "identity_revelation", "ta-Latn"),
        # Malayalam / Manglish varied discussions
        ("ഈ ത്രില്ലറിന്റെ മേക്കിംഗും പശ്ചാത്തല സംഗീതവും ഗംഭീരം, സ്പോയിലർ ഇല്ലാതെ കാണൂ.", "non_spoiler", "none", "ml"),
        ("അഞ്ചാമത്തെ എപ്പിസോഡിൽ നായകൻ ഒളിപ്പിച്ച തെളിവ് പോലീസ് കണ്ടെത്തുന്നു.", "potential_spoiler", "episode_revelation", "ml"),
        ("ക്ലൈമാക്സിൽ സഹോദരൻ തന്നെയാണ് കൊലയാളി എന്ന് തെളിയുകയും അവൻ മരിക്കുകയും ചെയ്യുന്നു.", "major_spoiler", "character_death", "ml"),
        ("Padam adipoli aanu, cinematography and BGM kidilan! No spoilers please.", "non_spoiler", "none", "ml-Latn"),
        ("Second half thudakkathil oru heavy twist undu, witness kallam paranjathanennu manasilavum.", "potential_spoiler", "plot_twist", "ml-Latn"),
        ("Avasanam villain swantham achan thanne aanennu reveal aakunnu, climaxil pulli marichu!", "major_spoiler", "identity_revelation", "ml-Latn"),
    ]
    for t, lbl, cat, lang in conversational_pack:
        add(t, lbl, cat, lang)

    global_samples = [
        # Spanish
        ("Acabo de empezar La Casa de Papel sin spoilers, la fotografia es excelente.", "non_spoiler", "none", "es"),
        ("No me digan el final de la temporada 2, apenas voy en el capitulo 3.", "non_spoiler", "none", "es"),
        ("En el episodio 7 descubren que el inspector estaba ayudando al profesor.", "potential_spoiler", "episode_revelation", "es"),
        ("Gran spoiler: Berlin muere sacrificandose al final del atraco en el banco.", "major_spoiler", "character_death", "es"),
        ("Al final de la pelicula se revela que el detective era el asesino real.", "major_spoiler", "identity_revelation", "es"),
        # French
        ("J'adore la bande-annonce de Lupin saison 3, sans spoilers s'il vous plait.", "non_spoiler", "none", "fr"),
        ("La mise en scene et la musique de cette serie sont vraiment incroyables.", "non_spoiler", "none", "fr"),
        ("Dans l'episode 5, on decouvre le secret cache dans le sous-sol.", "potential_spoiler", "episode_revelation", "fr"),
        ("Spoiler majeur: le heros meurt a la fin en sauvant sa fille.", "major_spoiler", "character_death", "fr"),
        ("A la fin du film, le commissaire est revele etre le vrai traitre.", "major_spoiler", "identity_revelation", "fr"),
        # Korean
        ("오징어 게임 시즌 2 예고편 진짜 기대된다 스포일러 없이 보고 싶어요.", "non_spoiler", "none", "ko"),
        ("이번 영화 연기랑 음악이 너무 좋았어요 꼭 극장에서 보세요.", "non_spoiler", "none", "ko"),
        ("6화 마지막 장면에서 비밀 통로가 열리면서 반전이 시작된다.", "potential_spoiler", "episode_revelation", "ko"),
        ("스포일러 주의: 결국 오일남 할아버지가 게임의 흑막이자 설계자였다.", "major_spoiler", "identity_revelation", "ko"),
        ("엔딩에서 주인공이 죽고 딸만 탈출하는 비극적인 결말이다.", "major_spoiler", "character_death", "ko"),
        # Japanese
        ("進撃の巨人の作画と音楽が最高すぎる、ネタバレなしで楽しみたい。", "non_spoiler", "none", "ja"),
        ("第8話の最後で地下室の秘密に関する重大なヒントが出る。", "potential_spoiler", "episode_revelation", "ja"),
        ("ネタバレ注意：最後にエレンがミカサに殺されて物語が完結する。", "major_spoiler", "character_death", "ja"),
        ("映画の黒幕は最初から味方のふりをしていた副隊長だった。", "major_spoiler", "identity_revelation", "ja"),
    ]
    for t, lbl, cat, lang in global_samples:
        add(t, lbl, cat, lang)

    # Deduplicate strictly on exact text while preserving reproducible order
    seen = set()
    unique_rows = []
    for r in rows:
        if r["text"] not in seen:
            seen.add(r["text"])
            unique_rows.append(r)

    random.Random(42).shuffle(unique_rows)
    return unique_rows


def main() -> None:
    out_path = Path(__file__).resolve().parent / "processed" / "spoilers_dataset.csv"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    df = pd.DataFrame(_build_rows())
    df.to_csv(out_path, index=False, encoding="utf-8")
    print(f"Wrote {len(df)} unique multilingual samples to {out_path}")
    print("Labels:", df["label"].value_counts().to_dict())
    print("Languages:", df["language"].value_counts().to_dict())


if __name__ == "__main__":
    main()
