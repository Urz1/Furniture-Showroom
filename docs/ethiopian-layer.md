# The Ethiopian layer

The site keeps its design: one piece of wood, from tree to table to the city. This layer adds
Ethiopian details on top of it, as quiet accents. It adds no new claims about Maika: words,
patterns and dates only.

## What it draws on

- **ጥበብ (tibeb).** The woven border of Ethiopian cotton cloth: the habesha kemis, the netela,
  the gabi. The word also means art and wisdom. It is woven on the loom with the cloth.
  - Its usual motifs are crosses, stepped diamonds, zigzags, triangles and stars.
  - A pattern repeated, or doubled along an edge, is held to be stronger. So the edges here
    are doubled threads.
- **Ethiopic script and numerals.** Amharic is written in Ge'ez script (ፊደል). Ethiopia also
  has its own numerals, which have no zero: ፩ ፪ ፫ … ፲ … ፻.
- **The Ethiopian calendar.** The year starts on Meskerem 1, which is 11 September (12
  September before a Gregorian leap year). It runs 7 to 8 years behind the Gregorian year,
  written as "ዓ.ም.": 2026 is mostly ፳፻፲፱ ዓ.ም. (2019).
- **Jimma/Gurage stools** (noted for later, not used yet). Three-legged seats carved from one
  block, often of wanza (Cordia africana).

## Where it shows

| Where                      | What                                                                                                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Story progress line        | The active chapter's Amharic name (ጫካ, እንጨት, ዎርክሾፕ, ጠረጴዛ, ማሳያ ክፍል, ከተማ): above the line on wide screens, beside the label on phones                                |
| Pieces: collections index  | Each collection's Amharic name beside the English one (ሳሎን, መመገቢያ, ማዕድ ቤት, ቢሮ, ቁም ሣጥን, ማስጌጫ)                                                                       |
| Pieces: chapter heads      | The Ethiopic numeral under the number (01 / ፩), and the Amharic name under the title                                                                               |
| Pieces                     | A woven tibeb band between the hero and the collections; tibeb threads edge the collection bar and the closing card                                                |
| Contact (story and pieces) | A tibeb thread, "እንኳን ደህና መጡ" (welcome) over the heading, and a closing line: Maika Furniture · አዲስ አበባ · the year in the Ethiopian calendar, in Ethiopic numerals |
| Pieces footer              | A one-line credit for the pattern: drawn after ጥበብ, the woven edge of Ethiopian cloth                                                                              |
| Story opening              | "እንኳን ደህና መጡ" (welcome) on a tibeb thread over the first frame, before the walk begins                                                                             |
| Continue button (phones)   | "Continue · ይቀጥሉ" (polite form)                                                                                                                                    |
| Inspect card               | A tibeb thread along its top edge                                                                                                                                  |
| Collections viewer         | Each collection's Amharic name beside the English one                                                                                                              |
| Shortlist tray             | A tibeb thread over the title                                                                                                                                      |
| Map                        | Already bilingual: neighbourhood names in English and Amharic, from OpenStreetMap                                                                                  |

## How it is built

- **Copy.** It all lives in `src/content/copy.ts` (`amharic`). The schema checks that every entry
  holds Ethiopic script, and every element showing it carries `lang="am"`.
  **For Maika to check before sign-off:** the Amharic words, especially ዎርክሾፕ (workshop, a
  loanword), ማስጌጫ (details and accessories) and ይቀጥሉ (continue).
- **Fonts.** Noto Serif Ethiopic and Noto Sans Ethiopic (OFL), subset to the 78 characters the
  site uses by `npm run fonts:ethiopic`.
  - Size: 32 KB and 25 KB, against about 180 KB each for the full Ethiopic sets.
  - They join the serif and sans stacks through `unicode-range`, so any Amharic text picks the
    right face.
  - A test fails if new Amharic copy needs a character the subset lacks.
- **Pattern.** The tibeb pattern is our own drawing, in `src/ui/tibebPattern.ts`, built from the
  traditional vocabulary above.
  - The colours are earthy versions of tibeb's usual gold, red and green, on Maika's cream.
  - It is one SVG tile repeated by CSS, so it costs no request and no script.
- **Helpers.** Ethiopic numerals and the Ethiopian year are in `src/content/format.ts`, with tests.

## Sources

- [Habesha Kemis, Netela and Tibeb: Ethiopian Textiles (Geeza Cultures)](https://www.geezacultures.com/en/blog/habesha-kemis-ethiopian-textiles)
- [Tilet: Ethiopian hand-woven borders, explained (Derbaba)](https://derbaba.com/blog/tibeb-vs-tilet)
- [Made in Ethiopia? (BGSU Africana Studies conference paper)](https://scholarworks.bgsu.edu/cgi/viewcontent.cgi?article=1040&context=africana_studies_conf)
- [Selected indigenous Ethiopian traditional weaving designs (ResearchGate)](https://www.researchgate.net/publication/352742226_Selected_Indigenous_Ethiopian_Traditional_Weaving_Designs_for_Beauty_and_Diversity_of_Ethiopian_People)
- [Ethiopian traditional clothing (ethiopianculture.org)](https://www.ethiopianculture.org/ethiopian-traditional-clothing)
- [Jimma stool (Museum of the Peace Corps Experience)](https://museumofthepeacecorpsexperience.org/peace-corps-60-virtual-exhibition/jimma-stool)
