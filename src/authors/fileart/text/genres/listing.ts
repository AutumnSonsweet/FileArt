/** Real estate listing: agent-speak, where cozy means small and full of potential means the roof. */

import type { Grammar } from '../codec.ts';
import { enWords } from '../words.ts';

export const listing: Grammar = {
  lang: 'en',
  block: 17,
  titles: [
    'Just Listed: {a} {adj} {home} in {town}',
    "{#} {street}: {adj} {home}, Won't Last",
    'Price Improvement! {adj} {home} in {town}',
    'Cozy {home} Near Everything',
    'Investor Special: {#} {street}',
    'Open House Sunday: {#} {street}',
    'Move-In Ready {home} in {town}',
    'Bring Your Vision: {home} on {street}',
    'New Price: {adj} {home} on a Quiet Cul-de-Sac',
    'Hidden Gem in {town}',
    'Coming Soon: {adj} {home} in {town}',
    'Back on the Market: {#} {street}',
  ],
  outros: [
    'Information deemed reliable but not guaranteed.',
    'Buyer to verify square footage, schools and dreams.',
    'Call today. Seriously, today.',
  ],
  sentences: [
    'Welcome home to this {adj} {home} in {town}!',
    'Needs {needs}.',
    'Bring your {bring}!',
    'Steps from {near}!',
    'Lots of {lots} and {lots}!',
    'Perfect for {buyer}.',
    'Boasts {inside} and {outside}.',
    'Inside, the {room} features {inside}.',
    'As-is, with {asis}.',
    'Priced to {priced}.',
    'All offers due {due}.',
    'About {sqft} square feet, {generous}.',
    'Imagine {imagine} in your new {room}!',
    "A little {effort} and it's {dream}!",
    'New: {update}!',
    'Bonus: {bonus}!',
    'Sun-filled {room} with {inside}!',
    'Near {near}, yet {yet}.',
    "Don't miss this {adj} {opportunity}!",
    'Location, location, {loc}!',
    'Seller is {motivated} and {motivated}.',
    'Please {showing} and {showing}.',
    'Same owners since {year}.',
    'Investors: {investor}!',
    'Book a showing {when}!',
    'Offered at {price}.',
    'Sleeps {count}, bathes {count}.',
    'Nestled on {street} in {town}.',
    'Minutes to {near} and {near}.',
    'Enjoy {enjoy} from your {spot}.',
    'The {room} has {inside} and {inside}.',
    'Upstairs, {inside} and {inside}.',
    'Downstairs, {inside} and {inside}.',
    'Outside, {outside} and {outside}.',
    'Built in {year}, updated {when}.',
    'Walk to {near}, {near} and {near}.',
    'HOA dues cover {hoa} and {hoa}.',
    'Ask about {asis}!',
    'Comes with {asis} and {asis}.',
    'Truly {adj} and {adj}.',
    'What {a} {adj} {home}!',
    'Rare {adj} {home} on {street}!',
    'Price improved to {price}!',
    'Original {orig} and {orig}!',
    'Just listed in {town}!',
    'Open house {when}!',
    "Won't last {last}!",
    'Updated {room}, original {room}.',
    'Unique {home}, needs {needs}.',
    'Bring the {fam}, the {fam} and the {fam}!',
    'Room for the {fam}!',
    'Ideal for {buyer} or {buyer}.',
    'Set in {a} {area} part of {town}.',
    'Corner lot on {street}!',
    'Only {sqft} square feet, all of it {adj}.',
    'Great bones, {adj} {room}!',
    'Zoned for {zoned}!',
    'Seller will leave {asis}.',
    'New {orig}, original {orig}.',
    'Come for the {room}, stay for the {room}!',
    'Sunny {room}, {adj} {room}.',
    'Parking: {parking}.',
    'Close to {near}, far from {near}.',
    'Must-see {room}!',
  ],
  words: {
    adj: enWords(
      `cozy|charming|quaint|sun-drenched|bright|airy|rustic|vintage|historic|quirky|intimate|efficient|low-maintenance|turnkey|well-loved|lived-in|storybook|eclectic|classic|cute|sweet|original|unique|spacious|deceptively spacious|gracious|stately|sprawling|tucked-away|secluded|private|unpretentious|modest|humble|sincere|solid|sturdy|characterful|custom|timeless|nostalgic|retro|mid-century|period|breezy|peaceful|tranquil|whimsical|enchanting|magical|romantic|dreamy|serene|cheerful|welcoming|inviting|warm|snug|compact|petite|bijou|cottagey|well-priced|move-in ready|freshly painted|rarely available|picture-perfect|light-filled|well-kept|tidy|clean|cared-for|updated|refreshed|reimagined|renovated|recently painted|newly carpeted|freshly staged|staged|furnished|unfurnished|empty|haunted|spirited|lively|vibrant|colorful|bold|dramatic|elegant|refined|regal|grand|majestic|palatial|generous|ample|roomy|open|flowing|functional|practical|flexible|versatile|adaptable|creative|artistic|bohemian|funky|kitschy|campy|eccentric|unusual|distinctive|iconic|legendary|famous|notorious|beloved|cherished|treasured|hidden|forgotten|overlooked|underrated|undervalued|affordable`,
    ),
    home: enWords(
      `starter home|cottage|bungalow|studio|loft|condo|townhome|Craftsman|Victorian|split-level|ranch|garden flat|A-frame|duplex|fixer-upper|carriage house|Cape Cod|colonial|farmhouse|cabin|chalet|triplex|tiny home|rowhouse|brownstone|walk-up|penthouse|mobile home|houseboat|yurt|treehouse|bunker|lighthouse|church conversion|firehouse|schoolhouse|Tudor|Queen Anne|saltbox|shotgun house|dogtrot|villa|manor|mansion|homestead|log cabin|chateau|castle|silo conversion|barn conversion|garage apartment|in-law suite|basement unit|attic apartment|retreat|hideaway|bachelor pad|Dutch colonial|Spanish revival|Georgian|beach house|lake house|guesthouse|Airstream`,
    ),
    town: enWords(
      `Maple Heights|Maple Falls|Maple Creek|Maple Ridge|Maple Hollow|Maple Park|Maple Grove|Maple Valley|Cedar Heights|Cedar Falls|Cedar Creek|Cedar Ridge|Cedar Hollow|Cedar Park|Cedar Grove|Cedar Valley|Willow Heights|Willow Falls|Willow Creek|Willow Ridge|Willow Hollow|Willow Park|Willow Grove|Willow Valley|Oak Heights|Oak Falls|Oak Creek|Oak Ridge|Oak Hollow|Oak Park|Oak Grove|Oak Valley|Pine Heights|Pine Falls|Pine Creek|Pine Ridge|Pine Hollow|Pine Park|Pine Grove|Pine Valley|Birch Heights|Birch Falls|Birch Creek|Birch Ridge|Birch Hollow|Birch Park|Birch Grove|Birch Valley|Elm Heights|Elm Falls|Elm Creek|Elm Ridge|Elm Hollow|Elm Park|Elm Grove|Elm Valley|Ash Heights|Ash Falls|Ash Creek|Ash Ridge|Ash Hollow|Ash Park|Ash Grove|Ash Valley|Briar Heights|Briar Falls|Briar Creek|Briar Ridge|Briar Hollow|Briar Park|Briar Grove|Briar Valley|Fox Heights|Fox Falls|Fox Creek|Fox Ridge|Fox Hollow|Fox Park|Fox Grove|Fox Valley|Hazel Heights|Hazel Falls|Hazel Creek|Hazel Ridge|Hazel Hollow|Hazel Park|Hazel Grove|Hazel Valley|Clay Heights|Clay Falls|Clay Creek|Clay Ridge|Clay Hollow|Clay Park|Clay Grove|Clay Valley|Stone Heights|Stone Falls|Stone Creek|Stone Ridge|Stone Hollow|Stone Park|Stone Grove|Stone Valley|Mill Heights|Mill Falls|Mill Creek|Mill Ridge|Mill Hollow|Mill Park|Mill Grove|Mill Valley|Spring Heights|Spring Falls|Spring Creek|Spring Ridge|Spring Hollow|Spring Park|Spring Grove|Spring Valley|Lake Heights|Lake Falls|Lake Creek|Lake Ridge|Lake Hollow|Lake Park|Lake Grove|Lake Valley`,
    ),
    street: enWords(
      `Juniper Street|Juniper Lane|Juniper Court|Juniper Drive|Juniper Way|Juniper Road|Juniper Avenue|Juniper Place|Sycamore Street|Sycamore Lane|Sycamore Court|Sycamore Drive|Sycamore Way|Sycamore Road|Sycamore Avenue|Sycamore Place|Chestnut Street|Chestnut Lane|Chestnut Court|Chestnut Drive|Chestnut Way|Chestnut Road|Chestnut Avenue|Chestnut Place|Magnolia Street|Magnolia Lane|Magnolia Court|Magnolia Drive|Magnolia Way|Magnolia Road|Magnolia Avenue|Magnolia Place|Hawthorn Street|Hawthorn Lane|Hawthorn Court|Hawthorn Drive|Hawthorn Way|Hawthorn Road|Hawthorn Avenue|Hawthorn Place|Linden Street|Linden Lane|Linden Court|Linden Drive|Linden Way|Linden Road|Linden Avenue|Linden Place|Poplar Street|Poplar Lane|Poplar Court|Poplar Drive|Poplar Way|Poplar Road|Poplar Avenue|Poplar Place|Aspen Street|Aspen Lane|Aspen Court|Aspen Drive|Aspen Way|Aspen Road|Aspen Avenue|Aspen Place|Cypress Street|Cypress Lane|Cypress Court|Cypress Drive|Cypress Way|Cypress Road|Cypress Avenue|Cypress Place|Laurel Street|Laurel Lane|Laurel Court|Laurel Drive|Laurel Way|Laurel Road|Laurel Avenue|Laurel Place|Dogwood Street|Dogwood Lane|Dogwood Court|Dogwood Drive|Dogwood Way|Dogwood Road|Dogwood Avenue|Dogwood Place|Walnut Street|Walnut Lane|Walnut Court|Walnut Drive|Walnut Way|Walnut Road|Walnut Avenue|Walnut Place|Hickory Street|Hickory Lane|Hickory Court|Hickory Drive|Hickory Way|Hickory Road|Hickory Avenue|Hickory Place|Alder Street|Alder Lane|Alder Court|Alder Drive|Alder Way|Alder Road|Alder Avenue|Alder Place|Beech Street|Beech Lane|Beech Court|Beech Drive|Beech Way|Beech Road|Beech Avenue|Beech Place|Mulberry Street|Mulberry Lane|Mulberry Court|Mulberry Drive|Mulberry Way|Mulberry Road|Mulberry Avenue|Mulberry Place`,
    ),
    near: enWords(
      `the interstate|downtown|the beach|a bus stop|the airport|the casino|the quarry|the landfill|a Costco|the mall|the dog park|the rail yard|the water tower|a gas station|the hospital|the county jail|the fairgrounds|two coffee shops|a Waffle House|the freeway|the high school|a cemetery|the golf course|the marina|the outlet mall|the ski lift|a trailhead|the lake|a vape shop|the DMV|the bowling alley|a drive-thru|the stadium|the zoo|the river|the creek|the ballpark|the library|the post office|city hall|the courthouse|the train station|the bus depot|a Target|a Walmart|a Trader Joe's|a food truck|a taco stand|the pier|the boardwalk|the brewery|a winery|a farm stand|the farmers market|a yoga studio|a tattoo parlor|a pawn shop|a laundromat|a car wash|the swap meet|the flea market|the rodeo grounds|the speedway|the racetrack|a pickleball court|the tennis courts|a skate park|the YMCA|a gym|a church|three churches|a mosque|a synagogue|the college|the university|the campus|the fire station|the police station|the dump|the power plant|a cell tower|the wind farm|the cannery|the old mill|the docks|the ferry|the light rail|the subway|the bike path|the greenway|a nature preserve|the state park|the mountains|the desert|the ocean|the bay|the harbor|the canal|the levee|the dam|the reservoir|the pond|a duck pond|the orchard|a vineyard|the cornfield|a horse farm|the dairy|a petting zoo|the aquarium|the museum|the theater|the drive-in|a cinema|the arcade|a karaoke bar|the pub|a dive bar|a diner|the bakery|a pizzeria|the deli|a bodega|the corner store|a garden center|the nursery|a daycare|top schools`,
    ),
    needs: enWords(
      `a little TLC|some love|a new roof|paint|updating|work|vision|a dreamer|a handy owner|cosmetic updates|a deep clean|an exorcist|a structural engineer|patience|new windows|a furnace|plumbing|wiring|drywall|flooring|a kitchen|a bathroom|gutters|a porch|a foundation|fresh eyes|a believer|your touch|an investor|a miracle|imagination|a contractor|permits|an inspection|a priest|sunlight|a hug|a dumpster|pest control|a plumber|an electrician|a mason|a landscaper|closure|a fresh start|everything|a little work|stairs|a door|doors|walls|a ceiling|courage|faith|elbow grease|a weekend|a year|a decade|cash|a vision board|a hammer|a bulldozer|nothing, really|a buyer`,
    ),
    bring: enWords(
      `imagination|vision|toolbox|contractor|decorator|checkbook|hard hat|dreams|paint swatches|tape measure|best offer|sense of humor|architect|patience|flashlight|whole family|dog|cat|kids|in-laws|mom|lawyer|therapist|inspector|plumber|cousin|pickup truck|crowbar|ladder|sledgehammer|work gloves|boots|Pinterest board|mood board|wallet|savings|pre-approval|down payment|offer letter|love letter|good shoes|rain boots|sunglasses|camera|tripod|easel|guitar|yoga mat|green thumb|power drill|level|stud finder|bug spray|hiking boots|sense of adventure|wheelbarrow|piano|houseplants|furniture|moving truck|friends|appetite|A-game|lucky socks`,
    ),
    lots: enWords(
      `potential|charm|character|natural light|storage|history|curb appeal|personality|upside|quirks|possibilities|opportunity|room to grow|space|closets|windows|stairs|doors|outlets|nooks|crannies|corners|light|shade|privacy|parking|trees|grass|weeds|ivy|moss|squirrels|birds|deer|wildlife|neighbors|traffic|nature|warmth|soul|heart|love|memories|stories|ghosts|surprises|style|texture|wood|brick|stone|tile|carpet|paneling|mirrors|shelving|cabinets|counter space|cupboards|options|promise|value|equity|land`,
    ),
    buyer: enWords(
      `first-time buyers|investors|downsizers|empty nesters|minimalists|artists|remote workers|light sleepers|night owls|short people|hobbits|collectors|cat lovers|dog people|gardeners|golfers|musicians|drummers|teachers|nurses|retirees|newlyweds|roommates|landlords|flippers|dreamers|optimists|contractors|DIYers|tinkerers|introverts|young families|big families|tall people|ghosts|vampires|hermits|monks|poets|novelists|painters|potters|sculptors|bakers|chefs|foodies|wine lovers|beer lovers|birdwatchers|stargazers|astronomers|anglers|hunters|campers|hikers|cyclists|runners|skiers|surfers|sailors|boaters|pilots|truckers|commuters|students|grad students|professors|doctors|lawyers|accountants|engineers|programmers|gamers|streamers|podcasters|influencers|bloggers|YouTubers|actors|dancers|singers|magicians|clowns|jugglers|mimes|pirates|cowboys|farmers|beekeepers|horse lovers|plant lovers|book lovers|bookworms|movie buffs|history buffs|train lovers|car buffs|hoarders|neat freaks|homebodies|extroverts|hosts|party people|snowbirds|expats|nomads|travelers|twins|triplets|grandparents|in-laws|bachelors|divorcees|widowers|couples|singles|retired spies|witches|wizards|knights|sleepwalkers|early risers|anyone|everyone|the right buyer|cash buyers|bargain hunters|house hunters`,
    ),
    room: enWords(
      `kitchen|primary suite|living room|den|basement|attic|sunroom|garage|foyer|pantry|mudroom|laundry nook|half bath|powder room|breakfast nook|bonus room|loft|study|library|parlor|great room|family room|rec room|dining room|guest room|nursery|office|crawl space|porch|sleeping porch|closet|walk-in closet|wine cellar|root cellar|butler's pantry|guest suite|man cave|craft room|music room|game room|media room|home gym|darkroom|sewing room|reading nook|bunk room|playroom|wet bar|sauna|cellar|carport|shed|workshop|studio|turret|tower|widow's walk|stairwell|hallway|landing|vestibule|cupola|breezeway|back porch`,
    ),
    inside: enWords(
      `original hardwood|vaulted ceilings|exposed brick|a fireplace|wood paneling|a wet bar|shag carpet|a sunken den|a conversation pit|built-ins|a skylight|crown molding|a clawfoot tub|a pocket door|a laundry chute|a dumbwaiter|a bidet|a jetted tub|popcorn ceilings|a drop ceiling|track lighting|a ceiling fan|linoleum|terrazzo|parquet|a gas range|a pellet stove|a wood stove|baseboard heat|window units|a breakfast bar|an island|granite counters|laminate counters|tile counters|a farmhouse sink|a pot filler|a trash compactor|a mural|a mirrored wall|a chandelier|stained glass|glass block|a bay window|a picture window|a Juliet balcony|a spiral staircase|a secret door|a panic room|a sauna|a pool table|a wine fridge|a bar cart|a dartboard|a disco ball|a fainting couch|a laundry room|a mudroom bench|a window seat|a reading loft|central air|radiators|a boiler|a smart thermostat|a doorbell camera|an intercom|a tenant|a ghost|a cat door|a dog door|a doggy shower|a cedar closet|a walk-in pantry|a butler's pantry|a coffee bar|an elevator|a stair lift|wide doorways|high ceilings|low ceilings|sloped ceilings|beamed ceilings|tin ceilings|plaster walls|wainscoting|board and batten|shiplap|subway tile|pink tile|green tile|avocado appliances|harvest gold appliances|stainless appliances|new appliances|no appliances|a dishwasher|a garbage disposal|a double oven|a six-burner range|a spice rack|a lazy Susan|a chalkboard wall|a bowling lane|a home theater|a screening room|a darkroom|a gym|an indoor pool|a steam room|a rain shower|a soaking tub|a double vanity|a bonus room|a breakfast nook|a pantry|a laundry closet|a Dutch door|French doors|barn doors|a game room|a man cave|a craft room|a music room|a nursery|an office nook|a hidden room|a crawl space|a sunroom`,
    ),
    outside: enWords(
      `a newer roof|a hot tub|a koi pond|a fire pit|a pergola|a gazebo|a shed|a carport|a workshop|a she-shed|a dog run|a chicken coop|a greenhouse|a pool (as-is)|a rope swing|a tire swing|a treehouse|a trampoline|a basketball hoop|a putting green|a bocce court|a sport court|a slide|a moat|a turret|a bell tower|a weathervane|a widow's walk|a root cellar|a storm shelter|a bomb shelter|a well|a septic tank|solar panels|a heat pump|a security gate|a fence|a hedge|a rose garden|a veggie patch|fruit trees|a lemon tree|an apple tree|a fig tree|a palm tree|a magnolia|an oak|a weeping willow|a hammock|a porch swing|a rocking chair|a gnome village|a birdbath|a bird feeder|a fountain|a pond|a creek|a water view|a mountain view|a city view|a partial view|a seasonal view|a view of the dump|a cul-de-sac|a corner lot|a flag lot|a double lot|a long driveway|a circular drive|a gravel drive|a two-car garage|a single-car garage|a tandem garage|a boat slip|a dock|a boathouse|a boat ramp|a helipad|a horse barn|a paddock|a riding ring|a silo|a windmill|a water tower|a cistern|an outhouse|a bunkhouse|a guest cottage|a casita|an ADU|a granny flat|a studio over the garage|a rental unit|a lap pool|a plunge pool|a cold plunge|a sleeping porch|a front porch|a back deck|a wraparound porch|a balcony|a cupola|a dormer|a skating rink|a storage unit|a generator|a swamp cooler|a picnic table|a clothesline|a sandbox|a pizza oven|an outdoor kitchen|a bike shed|a garden shed|a lamppost|a flagpole|a stone wall|a sprinkler system|a retaining wall|a tool shed|a mailbox|a garden gnome|a patio|a deck|a pool house|a horseshoe pit|a duck pond|a vineyard`,
    ),
    orig: enWords(
      `hardwood|tile|carpet|wallpaper|wiring|windows|fixtures|paneling|plumbing|molding|linoleum|cabinets|doors|hinges|knobs|faucets|shutters|siding|shingles|gutters|stairs|railings|banisters|mantels|radiators|ductwork|insulation|drywall|plaster|lath|beams|rafters|joists|floors|floorboards|grout|caulk|paint|trim|baseboards|countertops|sinks|toilets|tubs|showers|vanities|mirrors|curtains|blinds|screens|locks|keys|mailbox|doorbell|furnace|boiler|water heater|appliances|fridge|stove|oven|range hood|chimney|porch`,
    ),
    asis: enWords(
      `the furniture|the smell|the tenant|the piano|the neighbors|the garden gnomes|the appliances|the mystery key|the aquarium|the HOA|the basement situation|the view|the wallpaper|the ghost|the trampoline|the original carpet|the cat|the dog|the parrot|the boat|the RV|the hot tub|the pool table|the organ|the antlers|the taxidermy|the curtains|the mural|the shed|the hens|the goats|the bees|the koi|the tortoise|the ferrets|the sofa|the waterbed|the mattress|the dartboard|the lava lamps|the bar|the jukebox|the pinball machine|the treadmill|the snowblower|the lawnmower|the minivan|the junk drawer|the attic boxes|the paint cans|the tires|the sauna|the gazebo|the gnome village|the bunker supplies|the safe (locked)|the crawl space|the ham radio|the satellite dish|the antenna|the doorbell|the chandelier|the mood|the vibes`,
    ),
    effort: enWords(
      `elbow grease|imagination|creativity|vision|work|paint|faith|luck|patience|love|money|help|hammering|drywall|time|optimism|caffeine|grit|sweat|spackle|duct tape|courage|TLC|grout|landscaping|staging|lighting|mulch|cash|prayer|wine|sanding`,
    ),
    dream: enWords(
      `your forever home|the home of your dreams|a showstopper|the envy of the block|a lovely rental|something special|a cozy retreat|a buyer's dream|an entertainer's paradise|the talk of the town|a magazine cover|your next chapter|a real home|a solid investment|habitable|livable|legal|a gem|a palace|a castle|a sanctuary|an oasis|a retreat|paradise|a dream|a showplace|a stunner|a jewel box|a cash cow|an Airbnb|a B&B|a wedding venue|a museum|a film set|a tiny mansion|a love nest|a party house|a home office|a yoga retreat|an art studio|a recording studio|a man cave|a she-shed|a family compound|a commune|a cat sanctuary|a dog hotel|a bakery|a cafe|a speakeasy|a haunted house|a bunker|a mini-mansion|a vacation home|a winter escape|a summer place|a teardown, eventually|a duplex|three condos|anything|almost anything|a hidden gem|a starter castle|a fortress`,
    ),
    update: enWords(
      `a mailbox|a smoke detector|a doorbell|LED bulbs|a water heater|a toilet seat|blinds|a door handle|a porch step|mulch|a light switch|a ceiling patch|a welcome mat|house numbers|a garden hose|a shower curtain|a thermostat|a fence post|a gate latch|a screen door|a storm door|half a roof|a downspout|caulk|fresh grout|a lockbox|a deadbolt|a doorknob|a ceiling fan|a furnace filter|a window|a dishwasher|a sump pump|a breaker|an outlet|a light fixture|a rug|a curtain rod|a towel bar|a mirror|a medicine cabinet|a vanity|a faucet|a shower head|a dryer vent|a chimney cap|a weathervane|a flag|a birdhouse|a shed door|a sprinkler|sod|a hedge|a gnome|a hammock|a fire extinguisher|a padlock|a keypad|a key fob|a laundry sink|a hand towel|a soap dish|a hook|a coat of paint`,
    ),
    bonus: enWords(
      `the shed conveys|the washer stays|the cat stays|the piano stays|the hot tub stays|a koi pond|a third bathroom, technically|a secret staircase|a parking spot|an extra closet|solar panels (leased)|a musical doorbell|a fenced yard|no HOA|low taxes|a pantry|a basement bar|a garage fridge|a mudroom|two sheds|a pole barn|a carport|a gazebo|a fire pit|a tire swing|a treehouse|a bunker|a second kitchen|a summer kitchen|a root cellar|a wine cellar|a dog run|a chicken coop|fresh eggs|free firewood|a lemon tree|fig trees|a grape arbor|a hedge maze|a putting green|a bocce court|a pond|a creek|a pier|a boat slip|deeded beach access|lake rights|mineral rights|air rights|water rights|a view of the fireworks|the neighbor's pool|free cable, maybe|working radiators|a fainting couch|a laundry chute|a dumbwaiter|a panic room|a sauna|a cold plunge|a ghost|a hermit crab|the gnomes|it's haunted`,
    ),
    when: enWords(
      `today|tonight|tomorrow|this weekend|this Saturday|this Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|right now|at noon|at dawn|at dusk|by appointment|before it's gone|while you can|ASAP|this afternoon|this evening|after work|before work|on your lunch break|over lunch|after school|after church|after brunch|at sunset|at sunrise|at high tide|at low tide|in daylight|by flashlight|by candlelight|with snacks|with cookies|between storms|between showers|on a whim|on Labor Day|on the Fourth|on Halloween|on Groundhog Day|next week|next month|next spring|any day now|any minute|soon|very soon|immediately|instantly|yesterday|nightly|weekly|hourly|daily|all weekend|all day|before brunch|at midnight|on Super Bowl Sunday|after dark`,
    ),
    last: enWords(
      `long|the weekend|past Friday|a week|till Sunday|the month|another winter|forever|at this price|the hour|the night|through lunch|until spring|the open house|a day|two days|three days|the season|beyond Tuesday|the holidays|past noon|this long|the summer|your coffee break|the inspection|the appraisal|the rain|a second look|the commute home|ten minutes|the credits|the first showing`,
    ),
    priced: enWords(
      `sell|move|go fast|impress|please|spark a bidding war|be gone by Sunday|get your attention|shock|delight|tempt|thrill|charm|vanish|disappear|fly|attract a crowd|start a conversation|make you look twice|settle an estate|close by Friday|cover the liens|pay off the boat|fund a retirement|make the neighbors jealous|turn heads|stop traffic|break the internet|be talked about|win hearts|lure investors|clear the books`,
    ),
    due: enWords(
      `Monday at five|by Friday noon|Sunday night|before the open house|yesterday|by Tuesday|with a love letter|within the hour|after the inspection|at the open house|ASAP|by the full moon|Wednesday, sharp|in cash|tonight|by midnight|at dawn|before lunch|after lunch|in triplicate|in person|by fax|by carrier pigeon|on a napkin|in writing|in crayon|by text|in pencil|with references|with snacks|highest and best|with a dog photo`,
    ),
    generous: enWords(
      `generous|optimistic|aspirational|a little hopeful|measured from the street|more of a feeling|an estimate|approximate|a vibe|negotiable|a guess|an educated guess|a rumor|a ballpark|historical|seasonal|theoretical|emotional|spiritual|from 1974|including the yard|including the garage|after renovations|pending|unverified|in dog years|plus or minus|subjective|rounded up|a personal best|creative|lovingly rounded`,
    ),
    imagine: enWords(
      `hosting Thanksgiving|raising a family|working from home|growing herbs|taking calls|crying a little|doing yoga|practicing cello|reading|napping|baking bread|brewing beer|painting|journaling|knitting|meditating|hosting game night|watching the game|binge-watching|sipping wine|sipping coffee|folding laundry|doing taxes|writing a novel|starting a podcast|learning drums|lifting weights|stretching|dancing|singing|sleeping in|waking up|eating cereal|making pancakes|grilling|composting|potting plants|playing chess|playing piano|building Lego|assembling furniture|unpacking|decorating|hanging art|throwing parties|entertaining|celebrating|proposing|getting married|retiring|thriving|living|being happy|hiding from the kids|zoning out|storing bikes|setting up a train set|raising chickens|feeding birds|stargazing|whittling|quilting|doing puzzles|fixing things`,
    ),
    enjoy: enWords(
      `morning coffee|sunsets|birdsong|the sounds of nature|the highway hum|quiet evenings|barbecues|partial water views|the neighbors' fireworks|passing trains|lake views (seasonal)|afternoon light|fresh country air|the breeze|the stars|the rain|thunderstorms|snowfall|the leaves|the sunrise|the parade|the marching band|church bells|the ice cream truck|the school pickup line|airshows|the airport|the stadium lights|the farmers' roosters|goats next door|city lights|the skyline|the moon|fog|the tide|the creek|frogs|crickets|cicadas|owls|the deer|wild turkeys|the bus schedule|your morning paper|the newspaper|a cold drink|a hot toddy|sweet tea|lemonade|cocktails|wine|a book|a nap|the silence|the chaos|people-watching|the weather|summer|fall foliage|spring blooms|winter|the fireworks|pizza|the quiet`,
    ),
    spot: enWords(
      `porch|balcony|breakfast nook|patio|deck|bay window|kitchen sink|parking space|fire escape|lawn chair|window seat|half bath|hallway|stoop|carport|Juliet balcony|hammock|hot tub|rocking chair|recliner|couch|bed|bathtub|garden|backyard|front yard|rooftop|roof deck|treehouse|gazebo|sunroom|attic window|dormer|driveway|garage|swing|sofa|armchair|beanbag|futon|tub|shower|desk|kitchen table|dining table|island|stool|bar stool|bench|picnic table|fire pit|pool|dock|pier|boat|canoe|tent|cabana|chaise|daybed|loveseat|ottoman|easy chair|toilet`,
    ),
    area: enWords(
      `up-and-coming|vibrant|quiet|transitional|sought-after|walkable|established|colorful|lively|emerging|family-friendly|tree-lined|convenient|authentic|evolving|close-knit|historic|leafy|sleepy|bustling|artsy|trendy|hip|gritty|edgy|eclectic|diverse|friendly|safe-ish|peaceful|rural|semi-rural|suburban|urban|central|desirable|coveted|exclusive|gated|private|secluded|scenic|hilly|flat|windy|sunny|foggy|breezy|coastal|lakeside|riverside|mountain|downtown|uptown|midtown|industrial|bohemian|blue-collar|prestigious|famous|notorious|haunted|forgotten|gentrifying`,
    ),
    opportunity: enWords(
      `opportunity|gem|find|diamond in the rough|blank canvas|chance|value|offering|property|starter|project|home|listing|deal|steal|bargain|treasure|charmer|beauty|cutie|stunner|showstopper|classic|original|survivor|time capsule|labor of love|money pit|sleeper|unicorn|keeper|wonder`,
    ),
    loc: enWords(
      `location|potential|parking|schools|sunsets|zoning|convenience|vibes|views|value|commute|transit|access|privacy|proximity|frontage|acreage|elevation|drainage|exposure|lighting|neighbors|nightlife|noise|nature|walkability|appreciation|equity|taxes|tacos|pizza|coffee|brunch|bagels|beer|wine bars|yoga|pickleball|trails|trees|the lake|the train|the mall|the highway|the airport|the school district|the HOA|the casino|the view|the vibe|the price|the porch|the pool|cul-de-sac|corner lot|fiber internet|cell service|Wi-Fi|sidewalks|streetlights|squirrels|deer|ducks|luck`,
    ),
    motivated: enWords(
      `motivated|flexible|ready to deal|moving to Florida|already gone|open to offers|emotionally done|relocating for love|not answering questions|attached to the curtains|in a hurry|selling the boat too|sentimental|a retired magician|realistic|unrealistic|tired|exhausted|optimistic|negotiable|reachable by fax|on a cruise|in witness protection|very nice|very tall|a dentist|a former child star|leaving the country|leaving the cat|out of state|in Arizona|grieving|divorcing|retiring|downsizing|upsizing|cash-poor|house-rich|eager|patient|impatient|firm|soft|aware|unaware|surprised|delighted|nervous|serious|generous|stubborn|proud|honest|famous|anonymous|a ghost|a trust|a shell company|the bank|the state|the estate|my cousin|my mother|me`,
    ),
    showing: enWords(
      `remove shoes|mind the dog|use the side door|bring a flashlight|ignore the smell|skip the basement|knock twice|watch the third step|call ahead|park on the street|keep the cat in|avoid the attic|wipe your feet|close the gate|lock up|turn off the lights|leave a card|sign the guestbook|wear a hard hat|bring snacks|be gentle|be brief|whisper|duck|hold the railing|feed the fish|water the plants|say hi to the tenant|ignore the tenant|ignore the ghost|don't open the freezer|don't touch the thermostat|don't flush|don't feed the goats|don't sit on the couch|don't pet the dog|text first|ring twice|enter through the garage|exit through the gift shop|take a flyer|take your time|take photos|hold your breath|lower your voice|lower expectations|be kind|bring a friend|bring cash|bring a priest|test the floors|test the water|trust the process|walk softly|stay together|stay on the path|count the stairs|check the closets|open the windows|close the windows|admire the tile|compliment the gnomes|use the porta-potty|wave at the camera`,
    ),
    investor: enWords(
      `rental potential|cash flow, on paper|the lot alone|the numbers work|zoned for a duplex|a teardown with heart|good bones|a basement unit|room for an ADU|a 2% cap rate|a 9% cap rate|short-term rental potential|Airbnb potential|a value play|a land play|a long game|a quick flip|a slow flip|a forever hold|tenants in place|month-to-month tenants|no tenants|one tenant|the tenant stays|below market rent|above market vibes|sweat equity|instant equity|forced appreciation|deferred maintenance|a 1031 candidate|an estate sale|a short sale|a bank sale|a tax lien|seller financing|assumable loan|motivated seller|creative terms|cash only|bring cash|bring a crew|bring a vision|bring lawyers|subdivide it|split the lot|add a unit|add a floor|add a pool|raise the roof|scrape it|flip it|hold it|rent it|list it on Airbnb|run the numbers|trust me|do the math|don't do the math|think long-term|think short-term|act fast|ask about the easement|a cash cow`,
    ),
    hoa: enWords(
      `snow removal|the pool|the gate|trash|water|landscaping|the clubhouse|drama|gossip|the newsletter|the fountain|the guard|the tennis courts|the lake|the geese|goose control|the golf cart|holiday lights|the mailroom|the gym|the sauna|lawn care|roof repairs|pest control|security|insurance|the elevator|the doorman|parking|bike storage|the dog park|the pond|the bylaws|the lawyers|the meetings|the minutes|the Christmas party|the summer picnic|the board's lunches|fines|more fines|the pickleball nets|the shuttle|cable|internet|sewer|recycling|compost|the community garden|the gazebo|the playground|the splash pad|the hot tub|the sign at the entrance|the flag|the mulch|the fence|the cameras|the president's ego|the treasurer's boat|the lawsuit|the special assessment|very little|everything`,
    ),
    count: enWords(
      `one|two|three|four|five|six|eight|ten|twelve|a family|a crowd|a couple|several|plenty|nobody|everyone`,
    ),
    year: enWords(
      `1892|1898|1903|1907|1911|1914|1918|1922|1925|1928|1931|1936|1939|1941|1946|1948|1950|1951|1952|1953|1954|1955|1956|1957|1958|1959|1960|1961|1962|1963|1964|1965|1966|1967|1968|1969|1970|1971|1972|1973|1974|1975|1976|1977|1978|1979|1980|1981|1982|1983|1984|1985|1986|1987|1988|1989|1990|1991|1992|1993|1994|1995|1996|1997`,
    ),
    price: enWords(
      `$79,900|$99,000|$129,900|$149,000|$159,900|$175,000|$189,000|$199,999|$214,500|$225,000|$239,900|$249,000|$265,000|$274,900|$289,000|$299,999|$315,000|$329,900|$345,000|$359,000|$375,000|$389,900|$399,000|$412,000|$425,000|$439,900|$449,000|$465,000|$479,000|$489,900|$499,000|$515,000|$529,000|$549,900|$575,000|$599,000|$625,000|$649,900|$675,000|$699,000|$725,000|$749,000|$775,000|$799,000|$825,000|$849,900|$875,000|$899,000|$925,000|$949,000|$975,000|$999,999|$1.1M|$1.3M|$1.5M|$1.75M|$1.9M|$2.2M|$2.5M|$3M|$4.2M|$6.5M|$12M|$64,000`,
    ),
    sqft: enWords(
      `312|333|340|365|380|398|404|412|420|430|444|455|469|470|486|498|501|512|520|530|545|555|560|575|588|600|610|625|640|650|655|666|672|680|690|702|718|720|730|745|750|760|775|777|790|805|818|830|845|850|860|875|888|890|900|910|925|940|950|955|960|975|990|999`,
    ),
    parking: enWords(
      `street|tandem|one car|a carport|permit only|the lawn|the neighbor's|the curb|a gravel pad|on-site, sort of|first come, first served|two cars, small ones|a bike rack|valet (the seller)|a shared drive|alley access|the church lot|a garage (full)|plenty|ample|limited|none|creative|seasonal|by lottery|negotiable|a long story|across the street|down the block|in the back|out front|under the tree`,
    ),
    zoned: enWords(
      `chickens|horses|goats|a duplex|mixed use|light industry|dreams|anything, probably|a home business|a second unit|livestock|bees|a food truck|a lemonade stand|a tiny home|two tiny homes|agriculture|retail|fun|greatness|a llama|a moat|a windmill|a vineyard|a helipad|a drive-thru|a church|a car wash|a commune|a museum|a bakery|a dance studio`,
    ),
    fam: enWords(
      `kids|dog|cat|boat|RV|piano|horses|chickens|goats|bees|in-laws|twins|drum kit|grandkids|band|bikes|kayaks|canoe|camper|trampoline|hot tub|pool table|ping-pong table|books|plants|ferns|cactus|parrot|iguana|snake|ferrets|rabbits|hamster|fish|aquarium|easel|loom|kiln|lathe|tools|grill|smoker|telescope|treadmill|Peloton|sofa|sectional|futon|bunk beds|crib|stroller|wagon|sled|skis|surfboard|golf clubs|guitar|cello|harp|accordion|organ|llamas|whole family|dinosaurs`,
    ),
    yet: enWords(
      `a world away|surprisingly private|tucked away|peaceful|secluded|quiet most nights|hidden from view|set back from the road|far enough|blissfully quiet|never boring|far from everything|affordable|country-like|so serene|somehow calm|mostly quiet|totally private|oddly peaceful|strangely calm|perfectly quiet|well insulated|soundproofed, mostly|out of earshot|downwind|upwind|uphill|out of sight|private-ish|rarely flooded|still charming|still standing|still cozy|very quiet|eerily quiet|dead quiet|not too close|safe, statistically|zoned residential|off the grid|off the map|undiscovered|unbothered|unhurried|untouched|uncrowded|unspoiled|unaffected|remote|rural|rustic|leafy|shaded|sheltered|serene|sleepy|sunny|bright|breezy|cool|calm|cozy|charming|insulated`,
    ),
  },
};
