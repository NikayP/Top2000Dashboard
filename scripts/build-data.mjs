import fs from "fs";
import path from "path";
import { ARTIST_COUNTRY, COUNTRY_NAMES } from "./artist-countries.mjs";

const CSV_PATH = path.join(process.cwd(), "data", "top2000.csv");
const OUT_PATH = path.join(process.cwd(), "public", "data", "top2000.json");

// RFC-4180 CSV parser
function parseCSV(text) {
  const rows = [];
  let row = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        cur += c;
      }
    } else {
      if (c === '"') {
        inQuotes = true;
      } else if (c === ",") {
        row.push(cur);
        cur = "";
      } else if (c === "\n") {
        row.push(cur.replace(/\r$/, ""));
        rows.push(row);
        row = [];
        cur = "";
      } else {
        cur += c;
      }
    }
  }
  if (cur.length || row.length) {
    row.push(cur.replace(/\r$/, ""));
    rows.push(row);
  }
  return rows;
}

// Explicit canonicalization map for spelling/casing/"The" duplicates in the Top 2000 CSV
const CANONICAL_MAP = {
  "di-rect": "DI-RECT",
  "2 brothers on the 4th floor": "2 Brothers On The 4th Floor",
  "bløf": "BLØF",
  "blof": "BLØF",
  "bjork": "Björk",
  "björk": "Björk",
  "golden earrings": "Golden Earring",
  "p!nk": "P!nk",
  "pink": "P!nk",
  "opposites": "The Opposites",
  "fortunes": "The Fortunes",
  "spencer davis group": "The Spencer Davis Group",
  "searchers": "The Searchers",
  "guess who": "The Guess Who",
  "marmalade": "The Marmalade",
  "three degrees": "The Three Degrees",
  "romantics": "The Romantics",
  "dave clark five": "The Dave Clark Five",
  "tremeloes": "The Tremeloes",
  "prodigy": "The Prodigy",
  "bachman turner overdrive": "Bachman-Turner Overdrive",
  "paul simon": "Paul Simon",
};

// Fixed band/duo names that contain "&", "and", ",", "+", or "x" and should NOT be split
const FIXED_GROUPS = new Set([
  "Simon & Garfunkel",
  "Suzan & Freek",
  "Acda & De Munnik",
  "Earth, Wind & Fire",
  "Crosby, Stills, Nash & Young",
  "Crosby, Stills & Nash",
  "Ike & Tina Turner",
  "Hall & Oates",
  "Nick & Simon",
  "Bob Marley & The Wailers",
  "Prince & The Revolution",
  "Prince & The New Power Generation",
  "Tom Petty & The Heartbreakers",
  "Nick Cave & The Bad Seeds",
  "Florence + The Machine",
  "Kool & The Gang",
  "Sly & The Family Stone",
  "Derek & The Dominos",
  "The Mamas & The Papas",
  "Gladys Knight & The Pips",
  "Gerry & The Pacemakers",
  "Booker T & The MG's",
  "Dave Dee Dozy Beaky Mick & Tich",
  "Emerson, Lake & Palmer",
  "Of Monsters And Men",
  "Mumford & Sons",
  "Veldhuis & Kemper",
  "Cuby & the Blizzards",
  "Herman Brood & His Wild Romance",
  "Bruce Hornsby & The Range",
  "Bob Seger & The Silver Bullet Band",
  "Mike & The Mechanics",
  "Earth & Fire",
  "Charly Lownoise & Mental Theo",
  "Macklemore & Ryan Lewis",
  "Katrina & The Waves",
  "Joan Jett & The Blackhearts",
  "Echo & The Bunnymen",
  "Edward Sharpe & The Magnetic Zeros",
  "Nathaniel Rateliff & The Night Sweats",
  "Bill Haley & His Comets",
  "Sonny & Cher",
  "Womack & Womack",
  "Rufus & Chaka Khan",
  "Sam & Dave",
  "Zager & Evans",
  "Flash & The Pan",
  "Blood Sweat & Tears",
  "Godley & Creme",
  "Fluitsma & Van Tijn",
  "Bolland & Bolland",
  "Mouth & MacNeal",
  "Long Tall Ernie & Shakers",
  "Hank The Knife & The Jets",
  "Corry & De Rekels",
  "Danny & the Juniors",
  "Peter & Gordon",
  "Ashford & Simpson",
  "Peaches & Herb",
  "Captain & Tennille",
  "England Dan & John Ford Coley",
  "Marvin, Welch & Farrar",
  "McGuinn, Clark & Hillman",
  "Linda, Roos & Jessica",
  "HUNTR/X",
  "Paul McCartney & Wings",
  "Guus Meeuwis & Vagant",
  "Steve Harley & Cockney Rebel",
  "Cliff Richard & The Shadows",
  "Diana Ross & The Supremes",
  "John Lennon & Plastic Ono Band",
  "Dr Hook & The Medicine Show",
  "Dr. Hook",
  "Lange Frans & Baas B",
  "Brigitte Kaandorp & Herman Finkers",
  "Serge Gainsbourg & Jane Birkin",
  "Youssou N'Dour & Neneh Cherry",
  "Khruangbin & Leon Bridges",
  "Glen Hansard & Marketa Irglova",
  "Communards & Sarah Jane Morris",
  "Marvin Gaye & Tammi Terrell",
  "Roger Glover & Guests",
  "Bill Medley & Jennifer Warnes",
  "Sylvain Poons & Oetze Verschoor",
  "Scott Fitzgerald & Yvonne Keeley",
  "Elaine Paige & Barbara Dickson",
  "Jermaine Jackson & Pia Zadora",
  "Billy Preston & Syreeta",
  "Barry & Eileen",
  "Greenfield & Cook",
  "Spooky & Sue",
  "Ryuichi Sakamoto & David Sylvian",
  "Melanie & Edwin Hawkins singers",
  "Gary Puckett & Union Gap",
  "Tommy James and the Shondells",
  "Wayne Fontana & The Mindbenders",
  "Billy J. Kramer & the Dakotas",
  "Johnny Kidd & the Pirates",
  "Joey Dee & the Starlighters",
  "Freddie & the Dreamers",
  "Johnny & the Hurricanes",
  "Herb Alpert & The Tijuana Brass",
  "Country Joe & The Fish",
  "Huey Lewis & the News",
  "Jonathan Richman & The Modern Lovers",
  "Roberto Jacketti & the Scooters",
  "Kid Creole & Coconuts",
  "Harold Melvin & The Blue Notes",
  "Harold Melvin & Blue Notes",
  "MFSB & The Three Degrees",
  "The Isley Brothers",
  "Ian Dury & Blockheads",
  "Sutherland Brothers And Quiver",
  "Mighty Sparrow and Byron Lee",
  "Bob & Earl",
  "Esther & Abi Ofarim",
  "Guys & Dolls",
  "Bill & Buster",
  "Milk & Honey",
  "Mac & Katie Kissoon",
  "Jay & The Americans",
  "Delaney & Bonnie & Friends",
  "Moments & Whatnauts",
  "Chas & Dave",
  "James & Bobby Purify",
  "Sheila & Black Devotion",
  "Smokey Robinson (& The Miracles)",
  "Salt -N- Pepa",
  "Yarbrough & Peoples",
  "Brighouse & Rastrick Brass Band",
  "Dawn & Tony Orlando",
  "John Fred & His Playboy Band",
  "Shirley & Company",
  "Mel & Kim",
  "Art Sullivan & Kiki",
  "Bar-kays",
  "KC & The Sunshine Band",
  "P!nk & Willow Sage Hart",
]);

function canonicalizeArtist(raw) {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  const key = trimmed.toLowerCase();
  if (CANONICAL_MAP[key]) return CANONICAL_MAP[key];
  return trimmed;
}

function splitCollaborators(canonicalCredit) {
  if (FIXED_GROUPS.has(canonicalCredit)) return [canonicalCredit];

  // Check if it has feat./ft./x/vs./&
  const hasCollab = /\s+(ft\.?|feat\.?|x|vs\.?)\s+|\s+&\s+/i.test(canonicalCredit);
  if (!hasCollab) return [canonicalCredit];

  // Protect known fixed groups inside larger collaborations (e.g. "Suzan & Freek & Snelle")
  let temp = canonicalCredit;
  const placeholders = [];
  for (const grp of FIXED_GROUPS) {
    if (temp.includes(grp)) {
      const token = `__GRP${placeholders.length}__`;
      placeholders.push({ token, grp });
      temp = temp.replace(grp, token);
    }
  }

  const parts = temp
    .split(/\s+(?:ft\.?|feat\.?|x|vs\.?)\s+|\s+&\s+|,\s+/i)
    .map((p) => {
      let restored = p.trim();
      for (const { token, grp } of placeholders) {
        restored = restored.replace(token, grp);
      }
      return canonicalizeArtist(restored);
    })
    .filter(Boolean);

  return [...new Set(parts)];
}

// Detect regional Dutch dialects (Streektaal)
const STREEKTAAL_ARTISTS = new Set([
  "Rowwen Hèze",
  "Normaal",
  "Skik",
  "Ede Staal",
  "Daniel Lohues",
  "De Kast",
  "Neet Oét Lottum",
  "Lex Uiting",
  "Bökkers",
  "Twarres",
  "Gé Reinders",
  "Boh Foi Toch",
  "Oos Joos",
  "De Hûnekop",
  "Höllenboer",
]);

const INSTRUMENTAL_SONGS = new Set([
  "Albatross",
  "Oxygene IV",
  "Tubular Bells",
  "Una Mattina",
  "Comptine D'Un Autre Été: L'Après-Midi (Amélie)",
  "Once Upon A Time In The West",
  "Take Five",
  "Apache",
  "Sandstorm",
  "Adagio For Strings",
  "Traffic",
  "Children",
  "Chariots Of Fire",
  "Green Onions",
  "Time Is Tight",
  "Telstar",
  "Popcorn",
  "Classical Gas",
  "Crockett's Theme",
  "Axel F",
  "Rhapsody In Blue",
  "In The Mood",
  "Moonlight Serenade",
  "Take The A train",
  "Bluesette",
  "Il Silenzio",
  "Samba Pa Ti",
  "Europa (Earth's Cry Heaven's Smile)",
  "Sylvia",
  "House Of The King",
  "Going Home (Theme From Local Hero)",
  "Peter Gunn Theme",
  "The 5th",
  "Air",
  "Second Waltz",
  "Adios Nonino",
  "Lily Was Here",
  "Local Hero",
  "Theme From 'Deer Hunter'",
  "Afrikaan Beat",
  "Wonderful Land",
  "Guitar Tango",
  "36-24-36",
  "Petite Fleur",
  "Stranger On The Shore",
  "Bittersweet Samba",
  "The Entertainer",
  "Love's Theme",
  "L'Amour Est Bleu",
  "Walk Don't Run",
  "Wheels",
  "Man Of Action",
  "Ole Guapa",
  "Garden Party",
  "Also Sprach Zarathustra",
  "Soulfinger",
  "Song For Guy",
]);

function inferCountry(artists, credit) {
  if (ARTIST_COUNTRY[credit]) return ARTIST_COUNTRY[credit];
  for (const a of artists) {
    if (ARTIST_COUNTRY[a]) return ARTIST_COUNTRY[a];
  }
  return "UNKNOWN";
}

function inferLanguage(artistCredit, artists, title, country) {
  if (INSTRUMENTAL_SONGS.has(title)) return "Instrumentaal";

  const t = title.toLowerCase();

  // Streektaal check
  if (artists.some((a) => STREEKTAAL_ARTISTS.has(a))) {
    // Some songs by De Kast / Daniel Lohues / Rowwen Heze are regional
    if (
      /\b(nij|foarby|fietse|zuuje|mich|blaosmuziek|bisto|fryslân|boerenlul|oerend|deurdonderen|kold|iederene|bloemkole|amerikaan|west)\b/i.test(
        t
      ) ||
      artists.some((a) =>
        ["Rowwen Hèze", "Normaal", "Skik", "Ede Staal", "Neet Oét Lottum", "Bökkers", "De Hûnekop", "Boh Foi Toch"].includes(a)
      )
    ) {
      return "Streektaal";
    }
  }

  // Dutch title heuristic
  const dutchWords =
    /\b(het|een|van|voor|naar|niet|mij|jou|zijn|haar|maar|als|met|door|over|onder|zonder|weer|toch|alles|liefde|leven|nacht|dag|zon|wind|zee|dorp|stad|hart|ogen|hand|tijd|laat|kom|blijf|geef|wacht|kijk|weet|voel|houd|ik|jij|wij|ons|m'n|'t|'n|deze|waar|wanneer|waarom|iemand|niemand|altijd|nooit|alleen|samen|vriend|vrienden|vrouw|man|kind|meisje|jongen|papa|mama|moeder|vader|zomer|winter|regen|licht|donker|stil|mooi|mooie|groot|klein|oud|nieuw|goed|slecht|lang|kort|ver|dichtbij|binnen|buiten|boven|beneden|terug|weg|thuis|wereld|land|hemel|aarde|vuur|water|bloed|tranen|lach|huil|droom|dromen|slaap|wakker|dans|dansen|zing|zingen|speel|spelen|loop|lopen|rij|rijden|vlieg|vliegen|zwem|zwemmen|val|vallen|sta|staan|zit|zitten|lig|liggen|zie|zien|hoor|horen|zeg|zeggen|vraag|vragen|geef|geven|neem|nemen|maak|maken|doe|doen|ga|gaan|kom|komen|heb|hebben|ben|bent|word|worden|kan|kunnen|wil|willen|moet|moeten|mag|mogen|zal|zullen)\b/i;

  // French heuristic
  const frenchWords =
    /\b(je|tu|il|elle|nous|vous|le|la|les|un|une|des|du|au|aux|et|ou|mais|pour|avec|sans|dans|sur|sous|pas|plus|tout|tous|mon|ma|mes|ton|ta|tes|son|sa|ses|qui|que|quoi|ne|quitte|voilà|formidable|papaoutai|enfer|alors|danse|belle|histoire|bohème|regrette|rien|lacs|hier|encore|mer|neige|amour|vie|rose|nuit|jour|coeur|femme|homme|garcons|filles|chansons|mamma|paroles|flirt|voyage|poupée|cire|champs|elysées|dansez|maintenant)\b/i;

  // German heuristic
  const germanWords =
    /\b(ich|du|er|sie|es|wir|ihr|der|die|das|ein|eine|und|oder|aber|nicht|mit|von|zu|für|auf|aus|bei|nach|über|unter|durch|ohne|gegen|um|bis|seit|während|wegen|trotz|deutschland|sonne|hast|engel|zeit|atemlos|nacht|luftballons|völlig|losgelöst|haus|see|halt|mich|weg|kristallnach|verdammt|lieb|mutter|mensch|skandal|freunde|getraumt|irgendwie|irgendwo|irgendwann|unbeschreiblich|weiblich|blumen|marmor|stein|junge|frieden|morgen|santa)\b/i;

  // Spanish heuristic
  const spanishWords =
    /\b(el|la|los|las|un|una|de|del|en|con|por|para|sin|sobre|entre|hasta|desde|que|como|cuando|donde|quien|todo|nada|algo|siempre|nunca|mi|tu|su|yo|tú|nosotros|luna|quiero|solitudine|gustas|eres|camisa|negra|despacito|bamba|macarena|bailamos|señorita|corazon|perla|bamboleo|amores|guantanamera|marina|volare|cantare|vida)\b/i;

  // Italian heuristic
  const italianWords =
    /\b(vivo|lei|musica|partiro|volo|solitudine|zitti|buoni|cose|della|vita|ti|amo|sento|celeste|bastasse|canzone|emozione|sempre|vivere|canto|azzuro|bambola|treni|gente|mare|sincerita|italiano|mondo|buona|sera|felicita|gloria|storia|amore)\b/i;

  if (country === "NL" && dutchWords.test(t)) return "Nederlands";
  if (country === "BE" && dutchWords.test(t) && !frenchWords.test(t)) return "Nederlands";
  if ((country === "FR" || country === "BE" || country === "CA") && frenchWords.test(t)) return "Frans";
  if ((country === "DE" || country === "AT") && germanWords.test(t)) return "Duits";
  if (country === "IT" && italianWords.test(t)) return "Italiaans";
  if ((country === "ES" || country === "CO" || country === "CU" || country === "PR") && spanishWords.test(t))
    return "Spaans";

  // Fallback checks regardless of country
  if (/\b(je|het|mij|jou|niet|liefde|zomer|avond|dorp|brabant|oceaan|zonnestralen|vlieger|bloed|tranen)\b/i.test(t) && (country === "NL" || country === "BE" || country === "UNKNOWN")) {
    return "Nederlands";
  }
  if (frenchWords.test(t) && /\b(je|la|le|les|des|une|pour|dans|avec|rien|tout|vous|nous)\b/i.test(t) && !/\b(the|you|my|love|in|of|to)\b/i.test(t)) {
    return "Frans";
  }
  if (germanWords.test(t) && /\b(ich|du|die|der|das|nicht|und|mich|dich|durch|nach)\b/i.test(t) && !/\b(the|you|my|love|in|of|to)\b/i.test(t)) {
    return "Duits";
  }

  return "Engels";
}

function main() {
  const raw = fs.readFileSync(CSV_PATH, "utf8");
  const rows = parseCSV(raw.trim());
  const header = rows[0];
  const data = rows.slice(1);

  const years = header.slice(6).map((y) => parseInt(y, 10)); // [2026, 2025, ..., 1999]
  const yearsAsc = [...years].reverse(); // [1999, 2000, ..., 2026]

  const songs = data.map((row, idx) => {
    const rawArtist = row[0].trim();
    const title = row[1].trim();
    const releaseYear = parseInt(row[3], 10);
    const day2026 = row[4]?.trim() || null;
    const hour2026 = row[5]?.trim() || null;

    const artist = canonicalizeArtist(rawArtist);
    const artists = splitCollaborators(artist);
    const country = inferCountry(artists, artist);
    const language = inferLanguage(artist, artists, title, country);

    // Compact ranks array aligned with yearsAsc (index 0 = 1999, index 27 = 2026)
    // null if not in chart that year
    const ranks = new Array(yearsAsc.length).fill(null);
    for (let i = 0; i < years.length; i++) {
      const val = row[6 + i]?.trim();
      if (val) {
        const pos = parseInt(val, 10);
        if (!Number.isNaN(pos)) {
          ranks[yearsAsc.length - 1 - i] = pos;
        }
      }
    }

    return {
      id: idx + 1,
      a: artist, // canonical artist credit
      as: artists, // individual artists array (for collaboration toggle)
      t: title, // song title
      y: releaseYear, // release year
      c: country, // ISO-2 country code
      l: language, // language label
      d: day2026, // Dag_2026
      h: hour2026, // Uur_2026
      r: ranks, // ranks[0..27] for 1999..2026
    };
  });

  // Verification stats
  let knownCountryEntries = 0;
  let totalEntries = 0;
  const langCounts = {};
  const countryCounts = {};
  for (const s of songs) {
    const appearances = s.r.filter((x) => x !== null).length;
    totalEntries += appearances;
    if (s.c !== "UNKNOWN") knownCountryEntries += appearances;
    langCounts[s.l] = (langCounts[s.l] || 0) + appearances;
    countryCounts[s.c] = (countryCounts[s.c] || 0) + appearances;
  }

  const output = {
    meta: {
      years: yearsAsc,
      totalSongs: songs.length,
      countryNames: COUNTRY_NAMES,
      generatedAt: new Date().toISOString(),
    },
    songs,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(output));

  const sizeKB = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
  console.log(`Built ${OUT_PATH} (${sizeKB} KB)`);
  console.log(`Total songs: ${songs.length}, Total chart entries: ${totalEntries}`);
  console.log(
    `Country coverage (by chart entries): ${((knownCountryEntries / totalEntries) * 100).toFixed(1)}%`
  );
  console.log("Language distribution (entries):", langCounts);
  console.log(
    "Top 10 countries (entries):",
    Object.entries(countryCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
  );
}

main();
