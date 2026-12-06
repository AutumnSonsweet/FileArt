/** Wine notes: a sommelier's nose, palate and finish, with notes of increasingly unlikely things. */

import type { Grammar } from '../codec.ts';
import { enWords } from '../words.ts';

export const wine: Grammar = {
  lang: 'en',
  block: 25,
  titles: [
    'Château {estate} {grape}, Lot {#}',
    'Tasting Notes: {estate} {grape}',
    'Cellar Notes No. {#}: {region} {grape}',
    'Domaine {estate} {grape} Réserve',
    '{estate} Estate {grape}, Barrel {#}',
    'Tasted Blind: {a} {grape} From {region}',
    '{grape} From {region}: A Second Opinion',
    'Wine of the Week: {estate} {grape}',
    'Notes From the Cellar, Bin {#}',
    'Clos {estate}, Old Vines {grape}',
  ],
  outros: [
    'Tasted twice, in good faith.',
    "Sample provided by the winery. Opinions are the wine's own.",
    'Decant for an hour. Then another.',
  ],
  sentences: [
    'On the nose, {fruit}, {earth} and {absurd}.',
    'The nose opens with {fruit} and {spice}, then {absurd}.',
    'Notes of {fruit}, {spice} and {absurd}.',
    'Hints of {earth} and {spice} frame the {fruit}.',
    'On the palate, {texture} {fruit} and {character} {earth}.',
    'Mid-palate, {absurd} and {earth} emerge.',
    'The tannins are {texture}, like {absurd}.',
    'The finish is {texture} and {character}, lingering like {absurd}.',
    'Pairs with {pair} or {pair}, ideally {ideal}.',
    'Pours {color} with {a} {character} rim.',
    'A wine of great {quality} and little {quality}.',
    'There is {a} {character} {quality} here.',
    'Give it {time} and it reveals {absurd}.',
    'Behind the {fruit} lies {a} {texture} core of {earth}.',
    'Acidity is {acidity}; the oak is {character}.',
    'Nose: {fruit}, {earth}, {absurd}.',
    'It recalls {place} in {when}.',
    'Drink now through {year}, {ideal}.',
    'Score: {score} points, {caveat}.',
    'Young, but already {character} and {character}.',
    'This is {a} {character} wine that {wverb}.',
    'Whispers of {absurd} and {absurd}.',
    'Finish: {texture} and {character}, like {absurd}.',
    'Swirl it and {absurd} comes forward, {character} and {character}.',
    'Serve {ideal}, with {pair}.',
    'Palate: {texture} {fruit}, {character} {earth}.',
    'Best enjoyed {ideal} with {pair}.',
    'In the glass, it is {character}, then {character}.',
    'Overall, {a} {texture}, {character} {grape} that {wverb}.',
    'A touch of {earth} keeps the {fruit} {character}.',
    'Decant for {time}; serve {ideal} with {pair}.',
    'Not for {pair}; perfect for {pair}.',
    'Smells of {absurd}, tastes of {fruit} and {spice}.',
    'Think {fruit}, {earth}, {spice} and {absurd}.',
    'Faintly {character}, like {absurd}.',
    'Expect {fruit}, {earth} and a hint of {absurd}.',
    'Still {character}, but {character} underneath.',
    'Tasted {ideal}, it {wverb}.',
    'Comes alive with {pair}, {ideal}.',
    'Imagine {absurd}, but {texture}.',
    'It wants {pair} and gets {pair}.',
    'Like {absurd} dipped in {fruit}.',
    'Ripe {fruit}, {earth}, then {absurd} on the finish.',
    'Austere at first, then {character} and {texture}.',
    'Shows {fruit} and {spice}, with {absurd} behind.',
    'Lovely with {pair}, less so with {pair} or {pair}.',
    'Food: {pair}, {pair} or {pair}.',
    'Classic {grape}: {fruit}, {earth} and {absurd}.',
    'Quietly {character}, it {wverb}.',
    'Earthy, with {earth}, {earth} and {absurd}.',
    'Bright {fruit}, {texture} edges and a trace of {absurd}.',
    'Reminds me of {absurd} in {place}.',
    'Lingers on {spice} and {absurd}.',
    'Tastes like {absurd} with {fruit}.',
    'Feels {character}, maybe {character}.',
    'Unmistakably {grape}, and {character} about it.',
    'Smoke, {earth} and {fruit}, then {absurd}.',
    'Opens {character}, closes {character}.',
    'Firm {fruit} up front, {spice} and {absurd} behind.',
    'My notes say: {fruit}, {absurd}, {absurd}.',
    'Above all, it {wverb} and {wverb}.',
    'Gentle {earth}, {texture} {fruit}, {character} oak.',
    'With air, {absurd} and {spice} appear.',
    'Decidedly {character}, with {quality} to spare.',
  ],
  words: {
    estate: enWords(
      `Valmorel|Bellerive|Saint-Aubert|Roquefelle|Ombrelune|Verdier|Haut-Brissac|Fontenelle|Peyrelade|Montaubry|Sablonnet|Gravemont|Lune-Basse|Rocheval|Marbelle|Delaunay`,
    ),
    region: enWords(
      `Burgundy|Rioja|Piedmont|Napa|Mendoza|Tuscany|Alsace|Sonoma|Douro|Mosel|Rhône|Barossa|Willamette|Ribera|Marlborough|Jura`,
    ),
    grape: enWords(
      `cabernet franc|cabernet sauvignon|merlot|malbec|pinot noir|pinot gris|pinot blanc|pinot meunier|syrah|shiraz|grenache|mourvèdre|carignan|cinsault|gamay|nebbiolo|barbera|dolcetto|sangiovese|montepulciano|aglianico|primitivo|zinfandel|tempranillo|garnacha|mencía|touriga nacional|tannat|petit verdot|carménère|pinotage|blaufränkisch|zweigelt|saperavi|xinomavro|lagrein|teroldego|nero d'Avola|frappato|cannonau|chardonnay|sauvignon blanc|chenin blanc|riesling|gewürztraminer|viognier|marsanne|roussanne|sémillon|muscadet|albariño|godello|verdejo|grüner veltliner|furmint|assyrtiko|vermentino|fiano|greco|garganega|trebbiano|torrontés|picpoul|savagnin`,
    ),
    fruit: enWords(
      `black cherry|red cherry|sour cherry|morello|maraschino|kirsch|ripe plum|damson|sloe|prune|stewed plum|plum skin|dried fig|fig jam|dates|raisins|quince|baked pear|Asian pear|pear drops|green apple|baked apple|crab apple|apple skin|cider|apricot|dried apricot|white peach|yellow peach|nectarine|mango|papaya|guava|pineapple|lychee|melon|honeydew|cantaloupe|watermelon|kiwi|lime|Meyer lemon|lemon zest|lemon curd|orange peel|blood orange|tangerine|clementine|kumquat|grapefruit|pomelo|yuzu|bergamot|passion fruit|gooseberry|redcurrant|blackcurrant|cassis|cranberry|lingonberry|blueberry|bilberry|huckleberry|mulberry|boysenberry|loganberry|raspberry|strawberry|wild strawberry|elderberry|blackberry|bramble|rhubarb|pomegranate|persimmon|starfruit|dragon fruit|cherry pit|candied peel|marmalade|compote|fruitcake|mincemeat|applesauce|banana bread|apple pie|tarte tatin|cobbler|crumble|jam tart|jelly beans|fruit punch|fruit leather|grape soda|grape juice|cherry cola|Turkish delight|sangria|glacé cherry|candy apple|toffee apple|plum pudding|summer pudding|Eton mess|sorbet|fruit salad|tinned peaches|milkshake|lemonade|orange juice|Ribena|bubble gum|cough syrup|fruit gums|fig rolls|cherry pie|key lime pie|lemon meringue|peach cobbler|plum wine|smoothie|sherbet|ice pop|red fruit|black fruit|stone fruit|dried fruit|red berries`,
    ),
    earth: enWords(
      `wet slate|crushed rock|gravel|flint|chalk|graphite|pencil shavings|cedar|sandalwood|oak bark|pine resin|sap|tar|asphalt|leather|saddle soap|tobacco|cigar box|forest floor|wet leaves|moss|mushroom|truffle|soil|potting mix|clay|loam|dust|road dust|brick dust|violets|roses|lilac|iris|peony|jasmine|orange blossom|elderflower|lavender|chamomile|hay|straw|cut grass|green tea|black tea|Earl Grey|sage|thyme|rosemary|dill|basil|tomato leaf|green pepper|black olive|olive brine|sea spray|seaweed|iodine|oyster shell|sea salt|smoke|campfire|bonfire|charcoal|ash|soot|burnt toast|brioche|bread dough|yeast|butter|cream|yogurt|cheese rind|beeswax|lanolin|wet wool|camphor|menthol|eucalyptus|petrol|rubber|gunflint|struck match|iron|rust|blood|game|venison|bacon|salami|beef jerky|soy sauce|miso|coffee|espresso|cocoa|dark chocolate|milk chocolate|mocha|caramel|toffee|honey|nougat|marzipan|almond|hazelnut|walnut|chestnut|pecan|peanut brittle|sawdust|cardboard|wet dog|horse|barnyard|pine needles|bay leaf|potpourri|incense|old books|parchment|wax crayons|cellar damp|wet stone|river stones|quarry dust|volcanic ash`,
    ),
    spice: enWords(
      `clove|nutmeg|mace|cinnamon|cassia|cardamom|ginger|saffron|turmeric|cumin|coriander|sumac|paprika|chili|vanilla|allspice|juniper|star anise|aniseed|fennel seed|licorice|black pepper|white pepper|pink peppercorn|green peppercorn|Sichuan pepper|long pepper|wasabi|horseradish|mustard seed|celery salt|garam masala|five-spice|za'atar|ras el hanout|curry leaf|fenugreek|caraway|nigella|tamarind|lemongrass|galangal|bay|spearmint|peppermint|oregano|tarragon|marjoram|chervil|lovage|angelica|orris|myrrh|frankincense|chai|pumpkin spice|mulling spice|molasses|brown sugar|maple|treacle|smoked salt|dried mint|candied ginger`,
    ),
    absurd: enWords(
      `Tuesday|regret|nostalgia|small talk|tax season|a parked car|a library card|a fax machine|a wet tent|a pool toy|your ex|a substitute teacher|a junior senator|a retired detective|a lighthouse keeper|a snow day|a bank holiday|a long weekend|Sunday evening|Monday morning|a fire drill|a hotel lobby|a bus shelter|a gift shop|a bowling alley|a church pew|a lost glove|a beige minivan|a garden hose|a snow globe|a wool coat|a borrowed sweater|a desk drawer|a parking ticket|a rubber band|an old radiator|a cash register|a typewriter|a jukebox|a pay phone|a trombone|a rowboat|a mailbox|a lawn chair|a lampshade|a car wash|a coin purse|a hymn book|a rain boot|a teapot|a tea towel|an empty pool|a ski lift|a sauna|a ferry|a night bus|a postcard|a crossword|a jigsaw|a tax return|a spreadsheet|a group chat|a voicemail|a fridge magnet|a scented candle|a bath mat|a duvet|a library book|a dictionary|a rotary phone|a doorbell|a clothes peg|a lost sock|a junk drawer|a key ring|gossip|quiet confidence|mild panic|faint guilt|decorum|bad news|an old grudge|a white lie|a second chance|a missed call|a near miss|a polite no|an inside joke|a long story|a summer romance|a quiet divorce|a minor scandal|a tax audit|a job interview|a first date|a group hug|a pep talk|a hot take|a false alarm|a plot twist|a cliffhanger|a rerun|a sequel|a sitcom|a cover band|a school play|a card trick|a slow clap|an awkward pause|a sigh|a shrug|a wink|a hunch|a rumor|a dad joke|a limerick|a wedding toast|a sermon|a webinar|a lecture|a mall Santa|a tour guide|a mime|a lifeguard|a night porter|a tax lawyer|a librarian|a landlord|a ghost|your old school|your boss|wet dog|damp wool|a new car|old money|cheap perfume|a bus seat|chlorine|hot asphalt|a gym bag|a school bus|a cafeteria|a photocopier|a stapler|an office party|a fire alarm|a carpool|a road trip|a layover|a delayed train|a canceled flight|a hotel minibar|a motel pool|a ski resort|an abandoned mall|an unpaid invoice|a quiet Sunday|the hour before rain|the last bus home|the eulogy|the second act|the B-side|the fine print|the group project|the office fridge|the waiting list|the dial tone|the hold music|the quiet car|the night shift|the school run|the last slice|a cold call|a cold shoulder|a warm welcome|a soft launch|a hard reset|a brief silence|a long goodbye|an encore|an overdue book|an unread email|a brass band|a marching band|a harp|a kazoo|a banjo|a tuba|a hot tub|a trampoline|a treehouse|a sandcastle|a lemonade stand|a garage sale|a bake sale|a raffle|a bingo hall|a pub quiz|a karaoke night|a slow dance|a prom photo|a yearbook|a diary|a love letter|a ransom note|a sticky note|a horoscope|a tarot card|a coupon|a receipt|a warranty|an Allen key|a screwdriver|a toolbox|a tape measure|a ladder|a leaf blower|a lawnmower|a garden gnome|a weather vane|a scarecrow|a wax museum|a planetarium|a petting zoo|an aquarium|a pet shop|a goldfish|a hamster|a ferret|a llama|a swan|a pigeon|a seagull|ambition|ennui|dread|grief|envy|self-pity|wanderlust|jet lag|a hangover|a headache|a mortgage|a pension|a promotion|a layoff|a long meeting|a French film|a silent film|a podcast|a TED talk|a fun fact|a haiku|a sonnet|a paper bag|a fire escape|a revolving door|a coat rack|a lost umbrella|a hat stand|a fruit bowl|a salad spinner|a toaster|a kettle|a microwave|a spice rack|a bread bin|a biscuit tin|a lunchbox|a thermos|a hip flask|a picnic hamper|a deck chair|a beach towel|a sun lounger|a pedalo|a canoe|a houseboat|a caravan|a camper van|a station wagon|a tow truck|an ice cream van|a milk float|a tractor|a golf cart|a minigolf course|a tennis net|a locker room|a sack race|a spelling bee|a science fair|a talent show|a school disco|a barn dance|a conga line|a pottery class|a night class|a book signing|a poetry reading|an open mic|a jazz brunch|a dinner party|a cocktail party|a hen night|a baby shower|a christening|a retirement party|a leaving card|a get-well card|a sympathy card|a chain letter|a pen pal|a fan letter|a speeding ticket|a jury summons|a council meeting|a town hall|a noise complaint|a neighbor's cat|a missing poster|a lost dog|a bus timetable|a replacement bus|a ticket barrier|a cloakroom ticket|a cinema stub|a popcorn bucket|a slushie|a fairground|a waltzer|a carousel|a Ferris wheel|a bumper car|a seaside pier|a penny arcade|a claw machine|a pinball machine|a slot machine|a phone box|a post office queue|a call center|a help desk|a dial-up modem|a floppy disk|a pager|a Walkman|a VHS tape|a mixtape|a Polaroid|a slide projector|an overhead projector|a chalkboard|a whiteboard|a flip chart|a laser pointer|a name badge|a lanyard|an icebreaker|a trust fall|an away day|a fire warden|a first-aid kit|a hard hat|a traffic cone|a roundabout|a speed bump|a car park|a toll booth|a service station|a lay-by|a hitchhiker|a tour bus|a double-decker|a cable car|a gondola|a tandem|a unicycle|a pogo stick|a skateboard|a go-kart|a sled|a snowman|an igloo|a ski jump|a youth hostel|a bunk bed|a sleeping bag|an air mattress|a camping stove|a compass|a sundial|an hourglass|a metronome|a music box|a cuckoo clock|a grandfather clock|an alarm clock|a wind chime|a doormat|a letterbox|a peephole|a door chain|a spare key|a padlock|a pawn shop|a thrift store|a jumble sale|a car boot sale|a flea market|an auction house|an antique shop|a corner shop|a launderette|a dry cleaner|a barber's chair|a hair salon|a tanning bed|an eye test|a flu jab|a blood test|a reception desk|a hotel corridor|a room service tray|a trouser press|a bathrobe|a shower cap|a sewing kit|a hotel pen|a wake-up call|a late checkout|a lost passport|a duty-free bag|a boarding pass|a middle seat|a neck pillow|an eye mask|a life jacket|an emergency exit|a baggage carousel|a lost suitcase|a customs officer|a passport photo|a tax form|a parking meter|a bus pass|a library fine|a gym membership|a yoga mat|a spin class|a protein shake|a tracksuit|a cardigan|a bow tie|a top hat|a bowler hat|a beret|a bobble hat|a raincoat|a fleece|a dressing gown|a hot-water bottle|an electric blanket|a nightlight|a teddy bear|a rocking horse|a kite|a frisbee|a beach ball|a rubber duck|a bath bomb|a loofah|a toothbrush|a hairbrush|a shoehorn|a lint roller|a sock puppet|a ventriloquist|a clown|a juggler|a busker|a town crier|a traffic warden|a census taker|a dog walker|a window cleaner|a chimney sweep|a milkman|a paperboy|a plumber|an electrician|a locksmith|a notary|an estate agent|a tax inspector|an actuary|a bailiff|a gobstopper|a candy cane|a gingerbread man|a cream tea|a cucumber sandwich|a sausage roll|a pork pie|a vol-au-vent|a cheese board|a gravy boat|a doily|a seating plan|a best man|a church fete`,
    ),
    texture: enWords(
      `silky|satiny|velvety|plush|supple|round|lush|glossy|polished|smooth|creamy|chewy|grippy|firm|taut|tight|lean|sinewy|muscular|chunky|dense|broad|ample|generous|opulent|rich|juicy|fleshy|fine-grained|sandy|dusty|powdery|chalky|gritty|coarse|rustic|rough|raw|angular|linear|crisp|crunchy|brittle|nervy|wiry|sharp|pointed|focused|precise|tense|coiled|compact|svelte|slender|sleek|lithe|light|airy|lacy|delicate|gauzy|feathery|hefty|heavy|stern|austere|severe|rigid|stiff|hard|soft|tender|gentle|mellow|mild|warm|cool|chilly|dry|bone-dry|sweet|tart|bitter|salty|savory|briny|smoky|oily|waxy|buttery|jammy|sticky|syrupy|grainy|gravelly|stony|flinty|steely|saline|earthy|spicy|peppery|herbal|floral|fruity|ripe|green|zesty|bright|vivid|electric|fresh|clean|pure|crystalline|glassy|seamless|layered|structured|sculpted|chiseled|tailored|woven|burnished|leathery|woody|toasty|nutty`,
    ),
    character: enWords(
      `shy|smug|coy|sly|wry|glib|terse|prim|bold|brash|brave|calm|kind|witty|moody|sulky|needy|nosy|fussy|bossy|vain|proud|humble|modest|earnest|honest|candid|frank|sincere|aloof|cagey|guarded|wary|nervous|anxious|restless|wistful|pensive|brooding|morose|sullen|gloomy|cheerful|chatty|sociable|outgoing|flirty|cheeky|sassy|smarmy|polite|courteous|formal|stuffy|prudish|pious|stoic|serene|unbothered|mysterious|cryptic|evasive|defensive|litigious|petty|jealous|nostalgic|romantic|loyal|clingy|distant|frosty|intense|dramatic|theatrical|sarcastic|ironic|well-read|overdressed|underdressed|self-aware|self-made|old-money|bilingual|divorced|retired|academic|bookish|nerdy|sporty|outdoorsy|suburban|provincial|worldly|jaded|naive|precocious|wise|dignified|regal|haughty|snobbish|pretentious|folksy|pastoral|confident|insecure|ambitious|lonely|grumpy|sleepy|giddy|tipsy|hungover|thoughtful|patient|impatient|stubborn|curious|bashful|awkward|charming|smitten|homesick|lovesick|heartbroken|blunt|cocky|daring|demure|devout|droll|eager|elegant|feisty|fickle|fiery|fragile|frugal|gruff|hasty|hearty|hopeful|jolly|jumpy|laconic|lofty|lucid|macho|meek|mellow|naughty|noble|obsessive|plucky|poised|prickly|quirky|rakish|rowdy|rueful|saintly|scrappy|secretive|serious|shady|sheepish|shrewd|snappy|solemn|spiky|spoiled|stylish|suave|sunny|surly|tactful|tearful|testy|timid|touchy|tragic|trusting|uptight|upbeat|urbane|vague|weary|wicked|wily|zealous|arrogant|artsy|astute|blasé|bubbly|carefree|catty|chummy|clueless|cynical|dapper|deadpan|dreamy|edgy|emotional|fretful|funny|gracious|grateful|greedy|guilty|hapless|helpful|idle|jovial|judgmental|messy|mopey|mousy|offbeat|passionate|passive-aggressive|peevish|perky|picky|playful|pompous|pragmatic|preachy|private|puzzled|quiet|relaxed|reserved|sardonic|scornful|shifty|silly|slick|sloppy|snarky|snooty|somber|spiritual|stately|studious|tired|unhurried|unruly|vigilant|wholesome|withdrawn|worried|zany|zen`,
    ),
    color: enWords(
      `deep garnet|pale straw|inky purple|brick red|bright ruby|onion skin|pale gold|old gold|amber|copper|salmon pink|rose gold|cherry red|blood red|plum purple|violet|magenta|crimson|scarlet|maroon|oxblood|claret|mahogany|tawny|beige|lemon yellow|lime green|green-gold|straw gold|butter yellow|hazy gold|cloudy amber|murky brown|opaque black|near-black|jet black|bruised purple|dusky mauve|faded pink|ballet pink|coral|peach|burnt orange|rust|cola brown|tea brown|iced tea|polished brass|bronze|pewter|pale lemon|water-white|crystal clear|cranberry red|ruby red|cardinal red|fire-engine red|sunset orange|medium garnet|dark cherry|purple-black|blue-black|inky black|dusty rose`,
    ),
    pair: enWords(
      `roast duck|duck confit|roast lamb|lamb chops|oysters|scallops|trout|salmon|sushi|tacos|cold pizza|pad thai|ramen|dumplings|curry|chili|lasagna|risotto|paella|cassoulet|brisket|ribs|burgers|hot dogs|nachos|popcorn|pretzels|olives|prosciutto|pâté|brie|Comté|cheddar|blue cheese|goat cheese|feta|halloumi|mushrooms|roast chicken|fried chicken|meatloaf|pot roast|venison|quail|pheasant|rabbit stew|lentil stew|goulash|bratwurst|pierogi|fish and chips|crab cakes|lobster|mussels|clam chowder|tomato soup|grilled cheese|mac and cheese|cereal|leftovers|takeout|birthday cake|cheesecake|tiramisu|crème brûlée|tax season|a breakup|your in-laws|a rainy Tuesday|jury duty|a funeral|a first date|a long flight|a delayed train|a power cut|a performance review|bad news|good news|small talk|book club|a board meeting|a group project|a quiet night in|a long bath|a soap opera|reality TV|self-doubt|a crossword|a job offer|a layoff|a promotion|a divorce|a wedding|a reunion|a road trip|a heatwave|a snowstorm|a thunderstorm|a blackout|Thanksgiving|Christmas Eve|a Monday|Sunday lunch|brunch|a picnic|a barbecue|an awkward silence|an argument|an apology|a confession|a long phone call|your mother|your landlord|your accountant|a bad haircut|a parking ticket|the season finale|the World Cup|a chess match|a karaoke night|light reading|heavy metal|jazz|opera|sad songs|a good book|bad poetry|a mystery novel`,
    ),
    ideal: enWords(
      `by candlelight|in silence|on a Wednesday|outdoors|alone|with friends|after a breakup|during a storm|in the bath|on a train|at a funeral|on a first date|before noon|after midnight|at dawn|at dusk|in a hammock|in a hurry|at leisure|from a mug|from the bottle|with your shoes off|standing up|lying down|in good company|in pajamas|in a tuxedo|at the beach|by the fire|under a blanket|on a balcony|in a parked car|with the window open|with the lights off|while crying|in moderation|in secret|in public|at a wedding|at brunch|slightly chilled|at room temperature|well chilled|half asleep|wide awake|on a Sunday|on a school night|on payday|on your birthday|after work|before dinner|after dinner|with dessert|without food|on an empty stomach|from a teacup|from a jam jar|from a paper cup|in a crystal glass|in a plastic cup|in the garden|in the kitchen|in the garage|on the porch|on the roof|on a boat|on a ferry|on a plane|at the airport|at the office|at your desk|at a picnic|at a barbecue|after a long day|after a phone call|before a big decision|while reading Proust|while doing taxes|while job hunting|with old friends|with new friends|with strangers|with your mother|with your boss|with a dog|with a cat|with a good book|with jazz on|with the TV off|in the rain|in the snow|in late autumn|in high summer|in early spring|in winter|over the holidays|on vacation|at sea|at altitude|in a bathrobe|in sunglasses|in a cardigan|in your best coat|with no plans|with low expectations|with an open mind|out of duty|reluctantly|cautiously|slowly|sparingly|generously|occasionally|privately|ceremonially|defiantly|wistfully|in small sips|in one gulp|with both hands|with a straw|with a clear conscience|after a swim|after a run|before a nap|after a nap|between meetings|during the credits`,
    ),
    year: enWords(
      `2027|2028|2029|2030|2031|2032|2033|2034|2035|2036|2037|2038|2039|2040|2041|2042|2043|2044|2045|2046|2047|2048|2049|2050|2051|2052|2053|2054|2055|2056|2057|2058|Easter|Christmas|your wedding|your divorce|retirement|the next election|next Thursday|spring|the weekend|the end of the decade|your fortieth|the sequel|the merger|the heat death of the universe|the next recession|the next eclipse|your next promotion|the end of your lease|the World Cup|the Olympics|the reunion|graduation|the midterms|your fiftieth|half-time|the next royal wedding|the thaw|bedtime|the credits|the last episode|roughly Easter|the next ice age`,
    ),
    time: enWords(
      `an hour|two hours|ten minutes|a minute|a moment|a decade|a week|a year|a month|a long lunch|a short film|a podcast|an episode|a nap|a lifetime|an eternity|a fortnight|a season|a winter|a summer|a heartbeat|a commute|a sermon|a meeting|a phone call|a coffee break|a power nap|a rain delay|an opera|an encore|three songs|one song|a chapter|a novel|a news cycle|a full moon|a lunar cycle|a tax year|half an hour|forty minutes|twenty minutes|five years|a few years|six months|a semester|a sabbatical|a gap year|a long walk|a short walk|a bath|a crossword|a jigsaw|a sitcom|a double feature|an overture|a hymn|a sonnet|a TED talk|a good cry|a long sigh|a single sigh|an afternoon|an evening|a Sunday`,
    ),
    place: enWords(
      `Burgundy|Sicily|Lisbon|Ohio|Provence|Tuscany|the Loire|Napa|Bordeaux|Paris|Rome|Vienna|Prague|Berlin|Oslo|Dublin|Cardiff|Leeds|Cleveland|Delaware|a ferry|a bowling alley|a dentist's office|a hotel bar|an airport|a train station|a motel|a ski lodge|a campsite|a dorm room|a lecture hall|a waiting room|your first apartment|a beach house|a garden party|a wedding|a funeral|Kyoto|Marseille|Naples|Seville|Porto|Bruges|Zurich|Geneva|Ghent|Krakow|Tbilisi|Santorini|Crete|Corsica|Cornwall|Kent|Vermont|Maine|Oregon|Idaho|Texas|Kansas|New Jersey|Florida|a suburb|a cul-de-sac|a laundromat`,
    ),
    when: enWords(
      `January|February|March|April|May|June|July|August|September|October|November|December|spring|summer|autumn|winter|1987|1994|1999|2003|1972|1968|1981|1990|2008|2011|the rain|the snow|a heatwave|a drought|the off-season|late August|early June|midwinter|high summer|a power cut|a recession|a strike|a fog|Lent|Advent|term time|the holidays|half-term|peak season|rush hour|the eighties|the nineties|the seventies|its youth|happier times|better days|a dream|black and white|a flashback|slow motion|the small hours|a downpour|a bad year|a good year|an election year|the sixties|late spring|deep winter`,
    ),
    score: enWords(`84|85|86|87|88|89|90|91|92|93|94|95|96|97|98|99`),
    caveat: enWords(
      `with reservations|provisionally|reluctantly|for now|with love|on a curve|out of pity|out of respect|generously|grudgingly|in good faith|after lunch|under protest|pending appeal|pending a second bottle|with an asterisk|off the record|between us|in pencil|in ink|unanimously|by a narrow margin|after a recount|sober|emotionally|legally|spiritually|technically|for the label alone|for effort|for the cork|for the price|for nostalgia|for my mother|with a shrug|with a sigh|with a wink|with a straight face|without irony|with irony|blind|twice|on reflection|on the second night|on day two|in hindsight|after some thought|without hesitation|with mild alarm|with great joy|with tears|between sobs|at most|at least|easily|barely|narrowly|comfortably|honestly|allegedly|unofficially|officially|as a treat|as a warning`,
    ),
    acidity: enWords(
      `bright|lively|racy|mouthwatering|assertive|laser-sharp|tender|well-judged|precise|zesty|vibrant|brisk|crisp|searching|prim|juicy|tart|tangy|sharp|keen|piercing|electric|vivid|fresh|lifted|focused|nervy|taut|firm|soft|low|high|polite|frank|earnest|bossy|chatty|loud|quiet|shy|insistent|relentless|cheerful|youthful|bracing|lemony|citric|saline|salty|mineral|thrilling|jittery|caffeinated|anxious|ambitious|eager|perky|peppy|zippy|snappy|crunchy|chalky|restless|gentle`,
    ),
    quality: enWords(
      `restraint|poise|nerve|tension|grace|charm|wit|focus|depth|finesse|power|balance|verve|gall|swagger|candor|humility|ambition|patience|integrity|purpose|presence|conviction|subtlety|character|polish|elegance|energy|drive|vigor|mystery|warmth|honesty|modesty|guile|menace|melancholy|longing|ennui|angst|dread|dignity|mischief|whimsy|irony|gravitas|clarity|purity|length|structure|backbone|spine|muscle|heft|breadth|lift|freshness|chutzpah|moxie|pluck|spirit|soul|nuance|tact`,
    ),
    wverb: enWords(
      `rewards patience|knows its worth|owes you nothing|needs a hug|needs food|needs time|wants attention|reads Proust|quotes Rilke|hates Mondays|loves a crowd|avoids eye contact|keeps secrets|tells the truth|tells white lies|holds a grudge|pays its taxes|votes early|drives a Volvo|wears tweed|wears linen|owns a boat|plays chess|plays the cello|plays it safe|takes risks|takes its time|means well|tries too hard|speaks softly|says little|says too much|listens well|overshares|apologizes|forgives slowly|remembers names|forgets birthdays|writes letters|sends postcards|calls its mother|misses its ex|follows the rules|breaks the rules|cites sources|does yoga|runs marathons|naps|journals|meditates|gardens|knits|bakes bread|collects stamps|hoards napkins|sulks|blushes|winks|shrugs|sighs|flirts|gossips|complains|negotiates|delegates|procrastinates|overthinks|knows a guy|knows the owner|has a podcast|has a lawyer|has a curfew|has opinions|has a past|has range|has nothing to prove|has read the classics|deserves better glassware|makes no promises|keeps its own counsel|is still finding itself|is in therapy|is between jobs|is on a cleanse|is not your friend|is mostly harmless|is trying its best|is quietly furious|refuses to elaborate|asks for nothing|asks too many questions|answers in riddles|never calls back|always calls back|rarely smiles|smiles a lot|dances badly|sings in the shower|cries at weddings|tips well|splits the bill|picks up the check|parks badly|drives stick|cycles to work|walks to work|works from home|works weekends|skips breakfast|hates cilantro|loves jazz|loves a sale|fears commitment|fears the dentist|trusts no one|trusts the process|checks the weather|recycles|composts|irons its socks|labels everything|knows your secret|remembers 1987|predates the internet|outstays its welcome|earns its keep|pulls its weight|keeps receipts`,
    ),
  },
};
