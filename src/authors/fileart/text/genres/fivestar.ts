/**
 * Five-star review: an unnamed product changed everything, and there are updates.
 *
 * A reviewer counts (what it cost, how many more they ordered, how many people they told), and
 * the figures are where the bits are cheapest; those patterns come first, then the two-word
 * verdicts. The rest is the review: the features, the relatives, the updates and the edits.
 *
 * The figures are things that happened (ordered 23 more, held 300 pounds), not standing facts
 * (owns 23, holds 300 pounds): a long review comes back to each, and a fact given twice with
 * two figures contradicts itself where an event only happens again.
 */

import type { Grammar } from '../codec.ts';
import { enWords } from '../words.ts';

/** 10 to 99. */
const ten = Array.from({ length: 90 }, (_, i) => String(10 + i));

/** 100 to 999. */
const hun = Array.from({ length: 900 }, (_, i) => String(100 + i));

/** What it cost: 10.00 to 99.99 dollars. */
const cash = Array.from({ length: 9000 }, (_, i) => `$${Math.floor(i / 100) + 10}.${String(i % 100).padStart(2, '0')}`);

/** What it is worth: 100 to 999 dollars. */
const bucks = hun.map((n) => `$${n}`);

export const fivestar: Grammar = {
  lang: 'en',
  block: 18,
  // A light lean: past 0.3 the long sentences (the updates, the backstory) all but stop coming.
  lean: 0.22,
  // Sentences are a few words long, a dozen to a paragraph, so a favourite pattern shows soon: none more than three times its even share.
  most: 3,
  // A paragraph orders once, names one unit, gives one rating, and says each kind of thing one way.
  once: [
    ['Just ordered {ten} more.', 'Grabbed {ten} more.', 'Back for {ten} more.', 'Unit {ten} arrived.', 'Already ordered {another} and {another}.'],
    ['Gifted {ten} more.', 'Kept {ten}, gifted {ten}.'],
    ['Week {ten}: still {still}.', 'Day {hun} and still {still}.', 'On day {hun} of daily use.', 'Still {still}.'],
    ['Tried {ten} others since.', 'Returned {ten} dupes.'],
    ['Rated {hun}/5 by my {who}.', "I'd give it {more} stars.", '10/10, would {would}.'],
    ['Wow.', 'Just wow.'],
    ['Five stars.', 'Five stars! {honestly}.', 'Five stars from my {who} and my {who}.', 'Five stars for the {feature} alone.'],
    ['Named mine {name}.', 'Named the new one {name}.', 'Meet {name}.'],
    ['Update: my {who} {did} it.', 'Another update: {later}.'],
    ['Edit: {edit}.', 'Edit {hun}: {edit}.'],
    ['Zero {nomore}.', 'No more {nomore}.'],
    ['Superb {feature}.', 'Solid {feature}.'],
    ['Shockingly {adj}.', 'Weirdly {adj}.', 'Somehow {adj}.'],
    ['Truly {adj}.', 'Almost too {adj}.'],
    ['Simple to {easy}.', 'A breeze to {easy}.', 'Fun to {easy}.', 'Easy to {easy}, easy to {easy}.'],
    ['Perfect for {use}.', 'Made for {use}.', 'Great for {use} and {use}.'],
    ['Ideal for {rec}.', 'Attention, {rec}.', 'Gift idea for {rec}.', 'Highly recommend to {rec} and {rec}.'],
    ['Fixed my {lifepart}.', 'Saved my {lifepart}.', 'Upgraded my {lifepart}.'],
    ['Trust me.', 'Not kidding.'],
    ['On the fence? {favor}.', 'Pro tip: {favor}.', 'Do yourself a favor: {favor}.'],
    ['Bought one for my {relative}, then my {relative}.', 'Got it for my {relative}, kept it.', 'Get one for your {relative}.'],
  ],
  titles: [
    '{absolutely}!',
    'Best Purchase of {span}',
    'Exceeded All My Expectations',
    "Five Stars Isn't Enough",
    'Wow. Just Wow.',
    'Changed My Life (and My {lifepart})',
    'Buy It. Trust Me.',
    'I Was Wrong About This',
    'Worth Every Penny',
    'Day {#}: Still Obsessed',
    'Five Stars. Would Buy Again.',
    "I Bought This for My {relative}. Now It's Mine.",
    'Week {#} Update: Still Perfect',
    'My {fan} Is Obsessed',
    "Don't Overthink It. Just Buy It.",
    'Even My {fan} Approves',
  ],
  outros: ['Verified Purchase', '1,284 people found this helpful', 'Was this review helpful? Yes (412) No (3)'],
  sentences: [
    // Figures: a reviewer counts.
    'Spent {cash} more.',
    'Would pay {bucks}.',
    'Saved me {bucks}.',
    'Used it {hun} times.',
    'Grabbed {ten} more.',
    'Just ordered {ten} more.',
    'Gifted {ten} more.',
    'Told {hun} people.',
    'Week {ten}: still {still}.',
    'Unit {ten} arrived.',
    'Sold {ten} friends on it.',
    'Tried {ten} others since.',
    'Read {hun} reviews since.',
    'Returned {ten} dupes.',
    'Set up in {ten} seconds.',
    'Ran it {hun} hours.',
    'Held {hun} pounds.',
    'On day {hun} of daily use.',
    'Rated {hun}/5 by my {who}.',
    'Back for {ten} more.',
    'Shipped in {ten} hours.',
    'Lost {ten} pounds.',
    'Slept {ten} hours.',
    'Compliments today: {ten}.',
    'Converted {ten} coworkers.',
    'Asked by {ten} neighbors.',
    'Edit {hun}: {edit}.',
    'Dropped it {hun} times.',
    'Kept {ten}, gifted {ten}.',
    // Said in passing.
    'Wow.',
    'Just wow.',
    'Trust me.',
    'No notes.',
    'Game changer.',
    "Chef's kiss.",
    'Five stars.',
    'Take my money.',
    'Thank me later.',
    'You need this.',
    'Not kidding.',
    'I cried.',
    'Worth it.',
    'Enough said.',
    "Run, don't walk.",
    'Add to cart.',
    'Regrets: zero.',
    // The rest is the review.
    'Superb {feature}.',
    'Shockingly {adj}.',
    'Weirdly {adj}.',
    'Named mine {name}.',
    'Shipping was {cash}.',
    'Fixed my {lifepart}.',
    'Goodbye, {nomore}.',
    'Zero {nomore}.',
    'Simple to {easy}.',
    'Perfect for {use}.',
    'Ideal for {rec}.',
    'Attention, {rec}.',
    'What {a} {part}!',
    'Solid {feature}.',
    'Such {a} {adj} {part}.',
    'One {adj} {part}.',
    'Its {feature}? {qual}.',
    'Bless that {feature}.',
    'Somehow {adj}.',
    'Truly {adj}.',
    'Almost too {adj}.',
    'Both {adj} and {adj}.',
    'Tipped the driver {cash}.',
    'Meet {name}.',
    'Saved my {lifepart}.',
    'Upgraded my {lifepart}.',
    'Cash back: {cash}.',
    'A breeze to {easy}.',
    'Fun to {easy}.',
    'Made for {use}.',
    'Tell your {who}.',
    'Hide it from your {who}.',
    'Get one for your {relative}.',
    'Still {still}.',
    'Absolutely {absolutely}.',
    'Update: my {who} {did} it.',
    'Update on {name}: {gerald}.',
    'Another update: {later}.',
    'Would buy again, {buyagain}.',
    'Only complaint: {complaint}.',
    'I was skeptical, but {skeptical}.',
    'Easy to {easy}, easy to {easy}.',
    'Backstory: {backstory}.',
    'Better {lifepart}, better {lifepart}.',
    'Arrived {arrived}.',
    'Even my {who} {react}.',
    "I've tried {tried} and {tried}.",
    'Worth every {penny}.',
    'After {duration}, {result}.',
    'Do yourself a favor: {favor}.',
    'Not sponsored, I just {really}.',
    "I'd give it {more} stars.",
    'Honestly, {honestly}.',
    'Love that {feature}.',
    'Support was {cs}.',
    'The {feature} is {qual}.',
    'Already ordered {another} and {another}.',
    '10/10, would {would}.',
    'Pros: the {feature} and the {feature}. Cons: {complaint}.',
    'Bought it during {whim}.',
    'Highly recommend to {rec} and {rec}.',
    'Edit: {edit}.',
    'Not to be dramatic, but {dramatic}.',
    'First, {start}.',
    'Bonus: {somehow}.',
    'My {who} and I {weboth}.',
    'Named the new one {name}.',
    'Fits in {fits}.',
    'Great for {use} and {use}.',
    'Sturdy, {adj} and {adj}.',
    'Bought one for my {relative}, then my {relative}.',
    'Got it for my {relative}, kept it.',
    'Thank you, {thanks}!',
    'As {a} {persona}, I {approve}.',
    'Five stars from my {who} and my {who}.',
    "Can't stop {cantstop}.",
    'Life before this? {before}.',
    "Compared to {tried}, it's {qual}.",
    "Wish I'd bought it {sooner}.",
    'Five stars! {honestly}.',
    'On the fence? {favor}.',
    'Pro tip: {favor}.',
    'That {feature}, though.',
    'Love the {feature} and the {feature}.',
    'Smells like {smells}.',
    'Feels like {feels}.',
    'Looks {looks} in person.',
    'Survived {survived} and {survived}.',
    'No more {nomore}.',
    'Daily since {since}.',
    "It's {qual}! {honestly}.",
    'Now I {nowi}.',
    'Ordered at {time}, here by {time}.',
    'Gift idea for {rec}.',
    'Ask my {who} or my {who}.',
    'Who knew {chore} could be this {fun}?',
    'Five stars for the {feature} alone.',
    'Day {hun} and still {still}.',
  ],
  words: {
    ten,
    hun,
    cash,
    bucks,
    span: enWords(`my life|all time|this decade|my adult life|this century|my thirties|this lifetime|any kind`),
    fan: enWords(`husband|wife|mother|dog|therapist|book club|landlord|whole family`),
    absolutely: enWords(
      `life-changing|obsessed|worth it|perfect|flawless|game-changing|in love|thrilled|blown away|delighted|speechless|the best|wonderful|stunning|incredible|magical|brilliant|amazing|fantastic|unreal|essential|iconic|elite|addictive|genius|gorgeous|smitten|hooked|sold|converted|no regrets|elated|lovely|beautiful|divine|heavenly|transformative|astonishing|breathtaking|mind-blowing|jaw-dropping|unbelievable|outstanding|superb|spectacular|sensational|phenomenal|extraordinary|remarkable|marvelous|ideal|excellent|glorious|majestic|epic|legendary|top-tier|first-class|world-class|best in class|grateful|ecstatic|overjoyed|enchanted`,
    ),
    who: enWords(
      `husband|wife|mom|dad|dog|cat|therapist|book club|landlord|kids|neighbor|boss|coworkers|pastor|trainer|mail carrier|grandson|granddaughter|roommate|sister|brother|nephew|niece|aunt|uncle|cousin|grandma|grandpa|in-laws|mother-in-law|father-in-law|best friend|ex|dentist|barber|hairdresser|vet|doctor|accountant|lawyer|plumber|mechanic|parrot|hamster|goldfish|bunny|ferret|tortoise|horse|chickens|bridge club|running club|choir|bowling team|softball team|knitting circle|HOA|tenants|students|team|manager|personal trainer|teenager|toddler|twins|stepdad|stepmom|godmother|piano teacher|yoga teacher|chiropractor|pharmacist|mail room|doorman|nanny|babysitter|housekeeper|gardener|contractor|electrician|realtor|banker|optometrist|pediatrician|podiatrist|dermatologist|life coach|sponsor|priest|rabbi|imam|bishop|music teacher|scout troop|carpool|lunch crew|gym buddies|bandmates|fantasy league|group chat|old roommate|college friends|high school friends|work wife|work husband|Uber driver|pizza guy|barista|bartender|hair stylist|pet groomer|pet sitter|dental hygienist|first wife|future wife|fiancée|partner|PTA|golf buddies|stepkids|harshest critic|biggest fan|inner child|downstairs neighbor|upstairs neighbor|landlady|daughter|podcast co-host`,
    ),
    did: enWords(
      `stole|hid|blessed|named|hugged|borrowed|painted|photographed|reviewed|renamed|adopted|regifted|framed|insured|decorated|serenaded|knighted|baptized|interviewed|sketched|kissed|licked|sat on|guarded|alphabetized|polished|waxed|dusted|ironed|knitted a cozy for|built a shelf for|wrote a poem about|wrote a song about|threw a party for|made a scrapbook for|took a selfie with|fell asleep on|lost, then found|tried to return|tried to eat|tried to buy|asked about|asked to borrow|asked to keep|cried over|prayed over|toasted|meditated with|slept next to|took a nap with|brought snacks for|bought a hat for|made a bed for|sang to|waved at|bowed to|saluted|vouched for|fought me for|drew|ranked|graded|tweeted about|carved a statue of`,
    ),
    name: enWords(
      `Gerald|Doug|Linda|Big Steve|Kevin|Brenda|Sir Reginald|Mr. Biscuits|Dolores|Barbara|Clive|Nigel|Pam|Rhonda|Earl|Mabel|Walter|Gloria|Frank|Duchess|Captain|Pickles|Muffin|Tater Tot|Waffles|Cheddar|Noodle|Meatball|Buttons|Chester|Bernard|Gus|Hank|Lloyd|Marge|Norma|Phyllis|Ruth|Stan|Ted|Vern|Wanda|Yvonne|Bruce|Carl|Diane|Gary|Helen|Irene|Judy|Ken|Lou|Myrtle|Otis|Pearl|Roy|Shirley|Vince|Agnes|Benny|Cookie|Dot|Fern|Hazel|Martha|Bob|Eugene|Florence|Gladys|Harold|Ida|Jerry|Leonard|Maureen|Opal|Percy|Rosalind|Sal|Tina|Ursula|Vera|Wilbur|Yolanda|Zelda|Arnold|Beatrice|Cecil|Dennis|Edna|Fred|Gertrude|Herb|Ivan|Joan|Kurt|Lorraine|Morris|Nancy|Oscar|Patty|Reggie|Sylvia|Terry|Viola|Winston|Albert|Bonnie|Curtis|Darlene|Elmer|Francine|Gordon|Hilda|Jasper|Kathleen|Lenny|Milton|Nadine|Ollie|Priscilla|Rupert|Sadie|Thelma|Velma|Wendell|Bubbles|Princess|Professor Fluff`,
    ),
    gerald: enWords(
      `thriving|still perfect|doing great|living its best life|now has a sibling|survived the move|came camping with us|now sleeps in the guest room|went to the beach|met the neighbors|has a fan club|made the Christmas card|got a little scratch|in the will now|still the favorite|on the mantel now|visited Grandma|survived the toddler|got a birthday cake|still undefeated|holding up beautifully|outlived the warranty|in every family photo|better than ever|retired to the lake house|back from the shop|got a matching cover|now has a nickname|went to college with my son|on its third vacation|survived the dishwasher|now insured`,
    ),
    later: enWords(
      `still perfect|still five stars|still obsessed|bought one for the lake house|it broke, so I bought two more|my husband admits I was right|the company sent me a hat|the cat sleeps in the box|it outlasted two phones|the seller and I are pen pals|it moved with me|my mother-in-law wants one|no notes|the hype is real|still using it daily|bought three more|customer service sent a card|the dog accepted it|we had it blessed|I wrote a song about it|my doctor noticed|it's in my will now|people at work ask about it|it went to college with my son|I started a support group|my neighbor bought one|it came on vacation|it has a scratch now, like me|the smell went away|we named it Gerald|Gerald has a sibling|it was mentioned in a wedding toast|it survived airport security|the company followed me back|my husband reads this nightly|it's on the mantel|I'm writing a sequel|it got a birthday party|we renewed our vows near it|it's been a year, still perfect|the kids fought over it|I bought the hat too|it won the family vote|my boss bought one|my ex asked for it back|it fixed the wobbly table|we took it camping|it's in our Christmas card|it outlived the warranty|it's my screensaver now|I've gifted six|the box is now a cat bed|the cat is in charge of it now|it made the local news|my grandma wants one|it's still the best|I'm still here, and so is it|we got a second one|it's still quiet|nothing has changed|still worth it|it's a family heirloom now|we threw it a party|my landlord wants one`,
    ),
    buyagain: enWords(
      `and will|in a heartbeat|in every color|without hesitation|and already have|twice|and again|for everyone I know|no question|no doubt|happily|gladly|instantly|today|tomorrow|right now|at full price|at double the price|in bulk|for my mom|for my enemies|for Gerald|blindfolded|without reading reviews|in a second|every year|for every birthday|for the whole office|on repeat|forever|obviously|duh|with joy|without blinking|without asking my husband|right this second|this minute|on sight|sight unseen|on my lunch break|at any price|at triple the price|in a flash|in a minute|for my sister|for my neighbor|for the lake house|for the car|for a stranger|for my future kids|again and again|no hesitation|no regrets|eagerly|proudly|immediately|absolutely|definitely|a hundred times|ten times over|by the dozen|then buy more|if they let me|until they stop me`,
    ),
    complaint: enWords(
      `none|the box|the wait|the tape|the sticker|the font on the box|the bubble wrap|the price, but worth it|my wallet|it ends|it's too good|it's not a person|it made me cry|it's a bit loud|it's a bit small|it's heavier than it looks|it hums a little|it squeaks on Tuesdays|the lid sticks|the manual is in Portuguese|no teal option|no off switch|it doesn't fold|it caught fire once, briefly|the color is off|I didn't buy it sooner|it arrived a day early|my cat wants it|my dog fears it|my husband hogs it|my neighbors are jealous|I have to share it|I want another|I talk about it too much|too many compliments|hard to put down|people keep asking|I now need two|my old one feels jealous|it shows fingerprints|it attracts cat hair|the cord is short|the cord could be longer|it comes in one color|the scent fades|the beeping|the instructions are vague|the packaging is hard to open|the shipping took four days|the photo doesn't do it justice|my kids broke the first one|it's a fingerprint magnet|the app is clunky|Gerald hogs it|the ferret stole it|too shiny|too pretty to use|it's addictive|my ex has one too|it sold out|the long waitlist|the hype|the guilt of loving it|my own impatience|the size|the noise|the weight|the glue|the smell|the hum|the click|the twist ties|the zip ties|the screws|the Allen key|the setup|the assembly|the charger|the battery|it's small|it's heavy|it's big|it's bright|it's shiny|it's quiet|it's tall|it beeps|it creaks|it rattles|it sticks|it wobbles|it slides|it scratches|it smudges|it's fragile|it's too nice|it's too cute|it's too popular|nothing yet|nothing real|zero|zilch|not a thing|no lid|no case|no strap|no manual|the delivery guy|the mailman|the porch pirate|my budget|my landlord|my HOA|my ego|my patience|Mondays|gravity|physics|shelf space|counter space|closet space|cat hair|dog hair|dust|fingerprints|glare|lint|crumbs`,
    ),
    skeptical: enWords(
      `it won me over in minutes|now I'm a believer|here we are|the results speak for themselves|I've never been so wrong|by day two I ordered more|it proved me wrong|now I tell strangers about it|I've since apologized to it|one use changed my mind|it earned my trust|my wife was right|the reviews were right|it worked the first time|now I own three|look at me now|it's now my whole personality|I caved, and I'm glad|it delivered|my doubts lasted an hour|the first morning sold me|I was wrong, happily|I'm a convert|it just works|now I'm writing this|I owe my sister an apology|it did everything it promised|that lasted a day|I stand corrected|Gerald changed my mind|it grew on me fast|wow`,
    ),
    easy: enWords(
      `set up|use|clean|store|assemble|carry|understand|travel with|gift|hide from my kids|explain|recommend|fall asleep next to|show off|lend out|pack|love|wipe down|charge|fold|open|close|hold|lift|move|stack|hang|mount|ship|wrap|refill|empty|rinse|dry|switch on|adjust|reset|fix|maintain|operate|install|pair|sync|style|match|decorate with|cook with|live with|talk about|brag about|photograph|admire|find|reach|grab|spot|share|unbox|repack|unfold|wash|polish|dust|tuck away|scrub|squeeze|pour|plug in|unplug|mail|label|stash|swap|toss in a bag|zip up|button|snap shut|slide in|roll up|pull out|put away|set down|pick up|turn on|turn off|dim|brighten|tune|program|schedule|customize|personalize|monogram|engrave|paint|sketch|sew|hem|patch|repair|upgrade|scale|refold|hand-wash|machine-wash|air-dry|steam|iron|sharpen|oil|seal|stain|water|feed|walk|teach|learn|master|trust|forget about|remember|recognize|hug|pet|cuddle|nap with|lock|dress up`,
    ),
    backstory: enWords(
      `I was born in Ohio in 1962|my grandfather was a sailor|I've moved eleven times|I used to swim competitively|my husband and I met bowling|I've had back trouble since the nineties|our basement flooded in 2017|I'm a Gemini|my daughter marries in June|I have three cats and a ferret|I spent 2009 in Portugal|I was a hall monitor|I'm left-handed|my first car was beige|I once met a magician|I don't trust escalators|I'm a retired dentist|I grew up on a farm|I've been divorced twice|I collect spoons|I've never owned a microwave|I'm a night-shift nurse|I live above a bakery|my twins are teething|I just turned seventy|I'm training for a marathon|I host Thanksgiving|I'm in a polka band|I raise goats|I'm very tall|I work from a boat|I'm an only child`,
    ),
    lifepart: enWords(
      `marriage|posture|mornings|sleep|commute|career|golf game|skin|attitude|kitchen|weekends|credit score|back|friendships|Mondays|hair|coffee|naps|lunches|dinners|evenings|vibes|focus|mood|energy|balance|grip|stance|swing|handwriting|parking|cooking|baking|grilling|lawn|garden|houseplants|closet|garage|pantry|desk|bathroom|bedroom|patio|porch|camping|fishing|hiking|road trips|picnics|parties|date nights|family dinners|holidays|birthdays|Sundays|Fridays|weeknights|routine|habits|budget|savings|knees|shoulders|neck|feet|teeth|smile|breathing|digestion|hydration|workouts|yoga|running|cycling|swimming|tennis|pickleball|bowling|karaoke|dancing|singing|reading|journaling|meditation|prayer life|social life|love life|confidence|self-esteem|outlook|patience|manners|parenting|teamwork|meetings|emails|calls|video calls|travel|packing|lunch breaks|snacks|smoothies|soup|salads|toast|pancakes|leftovers|laundry|ironing|dishes|cleaning|vacuuming|organizing|lighting|ambiance|aesthetic|decor|neighbors|relationships|boundaries|priorities|memory|willpower|luck|karma|life`,
    ),
    arrived: enWords(
      `two days early|well packaged|in a box inside a box|on my birthday, which felt like a sign|slightly dented but perfect|faster than my last relationship|before I'd finished checking out|with a free sticker|while I was in the shower|on time and in one piece|at my neighbor's house, but still|wrapped like a gift|in the rain, unharmed|at six in the morning|exactly when promised|smelling faintly of lavender|overnight|the next day|same day|on a Sunday|during dinner|during a blizzard|before my coffee|with a handwritten note|with extra screws|with a tiny manual|fully charged|fully assembled|already my favorite|like a gift from above|ahead of schedule|right on time|in perfect shape|in a cute box|in a huge box|in a tiny box|with no fuss|with a smiley face on the box|at the perfect moment|on our anniversary|on a terrible day|just in time for the holidays|just in time for the party|by drone, I think|by bicycle courier|via a very kind driver|safe and sound|in record time|in mint condition|in two boxes|cold, but fine|warm from the truck|while I was napping|while I was at work|while my dog barked|after a single nap|after one sleep|a week early|a full month early|with a coupon|with a thank-you card|with a bonus gift|with a lollipop|unscathed`,
    ),
    react: enWords(
      `noticed right away|asked where I got it|tried to take it home|can't stop talking about it|stopped by to see it|gave it a standing ovation|cried a little|called it a game-changer|went quiet|said I seemed lighter|started using it|wrote me a thank-you card|finally respected me|took a photo of it|asked if I'd lost weight|asked for the link|approved|gasped|clapped|cheered|wept|applauded|got jealous|got emotional|got one too|bought two|hid it from me|tried to sell it|sniffed it|growled at it|bowed to it|stole it|named it|fell for it|said wow|nodded slowly|hugged me|hugged it|high-fived me|asked questions|asked to borrow it|took notes|did a double take|whistled|teared up|laughed|smiled for once|called me a genius|called the company|left a review too|ordered their own|sent it to friends|posted about it|made a toast|wrote a poem|lit a candle|said nothing, which is huge|blinked twice|sat down|stood up|cancelled plans|asked to move in|offered to buy it|wanted a turn`,
    ),
    tried: enWords(
      `every brand out there|the expensive ones|the cheap knockoffs|the one from TV|six other versions|the European ones|the Japanese one|my sister's|dozens of others|the one at the hotel|the store brand|the pro version|the one my dentist uses|the 2019 version|every model since 2004|the infomercial one|the fancy one|the viral one|the budget one|the one everyone has|my mom's old one|the one in the catalog|the Swedish one|the Italian one|the German one|the one with the app|the one with the remote|the one my boss swears by|the one from the mall|the one from the airport|the one at the gym|knockoffs galore|three cheaper ones|a dozen others|the big-name brand|the off-brand one|the hand-me-down|the one from my wedding registry|the heavy one|the light one|the folding one|the pink one|the gold one|the one in the ads|the one my yoga teacher sells|the one on sale|the one with the warranty|the vintage one|the plastic one|the metal one|the wooden one|the bamboo one|the one my ex left|the one from the drugstore|the one from the gas station|the one from the cruise ship|the deluxe one|the mini one|the one from the flea market|the subscription one|the one from the farmers market|two from the thrift store|the French one|the one my neighbor lent me|dupes|the cheap one|the old one|the new one|the big one|the small one|the red one|the blue one|the green one|the black one|the white one|the silver one|the round one|the square one|the tall one|the short one|the loud one|the quiet one|the smart one|the electric one|the manual one|the cordless one|the corded one|the travel one|the kids' one|the one from Japan|the one from Italy|the one from the outlet|the one at work|the one at my mom's|the one at church|the one in the lobby|the one in my office|the one from the ad|my aunt's|my neighbor's|my boss's|my ex's|my dad's|my grandma's|my roommate's|my old one|Grandpa's|knockoff after knockoff|five others|ten others|twenty others|all of them|every single one|every color|the whole aisle|half the internet|the cheapest|the priciest|a few fancier ones|a few cheaper ones|one from a kiosk|one from a yard sale|one from a vending machine|one my sister made|the generic one|the luxury one|the classic one|the famous one`,
    ),
    penny: enWords(
      `penny|cent|dollar|dime|nickel|quarter|minute of the wait|hour on hold|bit of the hype|bit of counter space|second of shipping|day of waiting|ounce|inch|gram|square inch|step to the mailbox|refresh of the tracking page|mile the truck drove|tear I shed|coin|buck|credit card point|gift card dollar|paycheck|hour of research|review I read|late-night scroll|hard-earned cent|ad I sat through|week of saving|sleepless night|last cent|bit of the wait|bit of effort|second of my time|minute on the phone|mile I drove|swipe of my card|click|bit of trust|single star|sigh|coupon|loyalty point|bit of shelf space|millimeter|pound|calorie|carb|hour of sleep I lost|bead of sweat|drop of sweat|teardrop|paper cut|eye roll from my wife|raised eyebrow|holiday bonus|birthday dollar|allowance dollar|piggy bank coin|tax refund dollar|sock-drawer dollar|single click`,
    ),
    duration: enWords(
      `three weeks|two months|a year|six days|about a week|eleven months|a little over a year|almost three years|one full summer|two winters|most of the spring|five weeks|nearly a decade|ten days|four months|a long weekend|two weeks|a month|nine days|six weeks|a semester|one winter|three summers|half a year|a fiscal year|two Christmases|three birthdays|one pregnancy|a whole season|a heat wave|a cold snap|a road trip|a move|a renovation|a divorce|a wedding|a honeymoon|two layoffs|one full moon cycle|a tax season|a school year|a football season|three moves|forty days|ninety days|a hundred days|a fortnight|seven weeks|eight months|a leap year|a decade|a lifetime, it feels like|a busy week|one long winter|one hot summer|two springs|six full moons|a sabbatical|a book club cycle|nine months|eighteen months|two years|a quarter|a soccer season`,
    ),
    result: enWords(
      `it still works like new|I'm still amazed|I've never looked back|my life is unrecognizable|it hasn't let me down|I need another|I can't stop smiling|I've told everyone|it's family now|I still get excited|it beat every promise|I regret nothing|my mornings are different|I've quit other brands|I feel brand new|the magic hasn't faded|it looks brand new|it's still my favorite|I'm a different person|I sleep like a baby|my back thanks me|my husband is converted|the kids fight over it|I'd buy it again today|not a single scratch|zero problems|it's still going strong|I'm hooked|it's part of the routine|I'm a better cook|my plants are thriving|I've lost count of the compliments|I don't remember life before|it's paid for itself|I've gifted five|it works better than day one|I'm still in the honeymoon phase|nothing has broken|I've recommended it at church|it's on my nightstand|I've bought backups|my skin is glowing|I'm calmer|I'm more organized|my neighbors are jealous|it's become a ritual|I'm writing this review|I trust it completely|it's never failed|I wave at it each morning|we're inseparable|I take it everywhere|it's earned its spot|the dog trusts it|it outshines everything|I've stopped complaining|it holds up beautifully|still five stars|my house runs on it|I hum while using it|my coffee tastes better|I finally relax|I'm sold for life|the honeymoon continues`,
    ),
    favor: enWords(
      `buy two|get one now|stop reading reviews|just order it|buy one for your mother|get the bigger size|skip the cheap ones|add it to your cart|treat yourself|don't wait like I did|order the bundle|gift one to someone you love|trust the hype|clear some counter space|cancel your weekend plans|read my review again|buy it already|get the blue one|get two and thank me later|ignore the one-star reviews|tell your friends|check your cart|close this tab and buy it|pick the bigger box|get the warranty, just because|buy the matching set|order before it sells out|let yourself have nice things|stop overthinking it|listen to me|just trust me|buy it for your future self|get one for the office|get one for the car|order it tonight|order three|sell your old one|donate your old one|make room on the shelf|tell your mother|forgive yourself and buy it|do it for your back|do it for your mornings|do it for Gerald|go big|go for the deluxe|grab one while you can|hit buy now|put it on your wish list|put it on your registry|skip dinner out and buy this|splurge|say yes|commit|take the leap|believe the reviews|join us|join the club|live a little|upgrade your life|be the person with one|start today|get it in every color|trust your gut|try|go for it|click buy|cart it|snag one|grab two|grab three|snag two|treat your mom|treat your feet|spoil yourself|spoil your dog|indulge|invest in yourself|invest in this|take my word|believe me|believe the hype|get three|get a spare|stock up|stockpile|buy in bulk|buy a backup|buy one, then another|ask for it for your birthday|put it on your list|hint to your spouse|send this to your husband|send this to your mom|text your sister|tell your boss|tell everyone|show your doctor|ask your dentist|ask around|ask my neighbor|just look at it|look at the photos|read the reviews|skip the line|act fast|act now|hurry|move fast|be brave|be bold|be smart|be kind to yourself|yes, buy it|yes, this one|do not hesitate|no regrets|no excuses|you deserve it|you want this|you won't regret it|you're welcome|pay it forward|vote with your wallet|get the big one|rethink your life|choose joy|follow your heart`,
    ),
    really: enWords(
      `love it|needed you to know|have a lot of feelings|want everyone to have one|can't stop talking about it|mean it|need this to stay in stock|believe in this|like it a normal amount|think about it a lot|want to help|care about you|got carried away|had to share|felt called to write this|owe it a review|have no chill|wanted to say thanks|became this kind of person|have a platform, sort of|talk too much|had a lot of coffee|got emotional|love a good deal|live for this|wanted it on the record|believe in you|enjoy writing reviews|feel very happy|feel strongly|support this company|felt it was my duty`,
    ),
    more: enWords(
      `six|ten|a hundred|eleven|seven|twelve|a thousand|infinite|a million|twenty|nine|a few more|extra|gold|fifty|two hundred|fifteen|forty|a billion|thirty|eight|a dozen|several thousand|all the|bonus|a galaxy of|a sky full of|countless|even more|a trillion|three hundred|a zillion|thirteen|fourteen|a gazillion|a whole sky of|a constellation of|a few dozen|all available|more than five|way more|all my|a bajillion|unlimited|a lifetime of|a truckload of|a bucket of|a basket of|a parade of|a sea of|my last|my remaining|five|one hundred|one million|a few hundred|several hundred|a ridiculous number of|a heap of|a mountain of|a pile of|a cosmos of|a heavenly host of|my entire supply of`,
    ),
    honestly: enWords(
      `I don't know how I lived without it|it's the best thing I've bought all year|I'm emotional writing this|it's better than the photos|it gave me my evenings back|I'd marry it|it lives on my nightstand|I tell strangers about it|I check on it at night|I've bought it for everyone|I've never loved an object more|my only regret is waiting|it's a little embarrassing|words fail me|I want to hug the designer|this review doesn't do it justice|I hug it sometimes|it's the highlight of my day|I'd buy it again tomorrow|I've never been this loyal|it has more personality than my friends|the house feels empty without it|I cried reading other reviews|I mentioned it at a funeral|it lives rent-free in my head|I bought a spare just to have it|I might get it framed|nothing comes close|it gets better every day|I'd follow this company anywhere|I'd trust it with my secrets|it's perfect|I'm obsessed|I get it now|it slaps|I love it|I mean it|it just works|it's that good|I'm still processing|it's my favorite thing|I said wow out loud|I think about it daily|it sparks joy|I'm a fan for life|this is my new personality|I don't deserve it|it deserves better than me|my standards are ruined|I'm never going back|I'm not okay|it's art|it's a vibe|I'm smitten|it changed me|I was not ready|it's flawless|I'm in awe|it fixed something in me|I keep smiling|I'm a believer|I'm hooked|what a time to be alive|it's a keeper|I'm in love|I'm so happy|I'm shook|I'm sold|I'm thrilled|I'm amazed|I'm floored|I gasped|I squealed|I danced|I screamed|it's unreal|it's magic|it's genius|it's gorgeous|it's stunning|it's divine|it's elite|it's iconic|it's the one|it's a dream|it's a ten|it rules|it delivers|it's worth it|it's so good|nothing to add|ten out of ten|top marks|ten stars|best purchase ever|best decision ever|life-changing|game-changing|mind-blowing|perfection|pure joy|pure magic|zero regrets|believe the hype|take it from me|buy it|just buy it|go buy it|what more do you want|I'm speechless|I'm a new person|my heart is full|my soul is healed|I feel seen|I feel whole|I need two|I bought two|I'm buying more|it's my everything|it's my baby|it's my person|we're in love|we're soulmates|it gets me|it's a must|it's peak|I'm converted|I'm glowing`,
    ),
    // A feature one can have one of: after "a" and "one".
    part: enWords(
      `lid|handle|color|finish|hinge|cord|button|base|stand|strap|zipper|clasp|grip|texture|smell|sound|click|glow|shine|shape|design|box|manual|warranty|price|seam|edge|corner|curve|knob|dial|switch|light|timer|display|screen|speaker|battery|charger|cable|plug|case|pouch|bag|sleeve|cover|spout|nozzle|filter|tray|drawer|shelf|hook|clip|magnet|latch|lock|wheel|foot|leg|arm|frame|panel|surface|coating|glaze|cushion|lining|pocket|label|logo|font|tag|ribbon|feel|scent|hum|vibe|aura|presence|personality|range|reach|fit|sparkle|sheen|matte finish|setup|app|remote|carrying case|little door|night mode|quiet mode|ring|buckle|snap|seal|vent|fan|motor|blade|point|brush|basket|bowl|cup|mug|jar|bottle|flask|cork|stopper|camera|lens|mirror|crystal|cuff|collar|hood|heel|sole|ruffle|fringe|tassel|sequin|patina|weave|mount|pedestal|kickstand|tripod|trigger|lever|pedal|spring|slider|toggle|dimmer|bulb|lamp|shade|beam|alarm|chime|beep|buzz|whir|purr|whistle|jingle|echo|tone|pitch|profile|silhouette|angle|tilt|bounce|gift box|tote|dust bag|keychain|charm|sticker|decal|badge|emblem|monogram|engraving|serial number|brand name|slogan|mascot|origin story|soul|spirit|attitude`,
    ),
    cs: enWords(
      `incredibly responsive|lovely|very kind about the fire|a man named Doug, who was wonderful|faster than my own family|polite to a fault|the best I've ever had|warm and human|up at 2 a.m., like me|patient with my questions|better than the product, somehow|so nice I sent a fruit basket|there for me|prompt and professional|genuinely concerned for me|not needed, but I called anyway|a delight|a dream|wonderful|amazing|kind|speedy|friendly|helpful|so sweet|on it|top tier|chef's kiss|exceptional|world-class|very calm|very patient|human, thank goodness|a woman named Pat, a saint|five stars on its own|available on Christmas|bilingual and kind|faster than the shipping|nicer than my family|actually helpful|truly caring|a real person|a joy to talk to|worth calling just to chat|funny, too|so good I called twice|great at listening|better than therapy|on my side|thorough|tireless|gracious|cheerful|calm in a crisis|honest with me|generous with stickers|gentle with my dad|sweet about my typos|unreasonably nice|legendary|stellar|lightning fast|a pleasure|refreshingly human`,
    ),
    feature: enWords(
      `lid|handle|color|finish|weight|hinge|cord|button|base|stand|strap|zipper|clasp|grip|texture|smell|sound|click|glow|shine|shape|size|design|packaging|box|manual|warranty|price|value|stitching|seam|edge|corner|curve|trim|knob|dial|switch|light|timer|display|screen|speaker|battery|charger|cable|plug|case|pouch|bag|sleeve|cover|spout|nozzle|filter|tray|drawer|shelf|hook|clip|magnet|latch|lock|wheel|foot|leg|arm|frame|panel|surface|coating|paint|glaze|wood|steel|brass|chrome|leather|fabric|cushion|padding|foam|lining|pocket|label|logo|font|tag|ribbon|craftsmanship|engineering|attention to detail|balance|feel|heft|scent|hum|silence|vibe|energy|aura|presence|personality|mood lighting|airflow|suction|pressure|speed|power|range|reach|capacity|storage|fit|stretch|softness|warmth|sparkle|sheen|gloss|matte finish|setup|app|remote|carrying case|little door|night mode|quiet mode|ring|buckle|snap|velcro|seal|vent|fan|motor|blade|point|brush|basket|bowl|cup|mug|jar|bottle|flask|cork|stopper|camera|lens|mirror|glass|crystal|stone|marble|granite|ceramic|porcelain|enamel|copper|bronze|silver|velvet|silk|wool|linen|cotton|silicone|bamboo|oak|walnut|maple|teak|birch|mesh|embroidery|cuff|collar|hood|heel|sole|ruffle|fringe|tassel|sequin|glitter|shimmer|patina|polish|varnish|lacquer|grain|weave|thread|mount|pedestal|kickstand|tripod|trigger|lever|pedal|spring|slider|toggle|dimmer|bulb|lamp|shade|beam|alarm|chime|beep|buzz|whir|purr|whistle|jingle|echo|bass|volume|tone|pitch|profile|silhouette|symmetry|angle|tilt|height|width|depth|thickness|bounce|squish|torque|gift box|tote|dust bag|keychain|charm|sticker|decal|badge|emblem|monogram|engraving|serial number|brand name|slogan|mascot|origin story|soul|spirit|charisma|dignity|attitude|swagger`,
    ),
    qual: enWords(
      `unreal|incredible|museum-grade|solid|flawless|top-notch|beyond words|amazing|outstanding|unmatched|heirloom-level|top-shelf|perfect|gorgeous|stunning|sleek|sturdy|elegant|luxurious|premium|rock-solid|buttery|smooth|silky|crisp|bright|quiet|whisper-quiet|satisfying|addictive|well balanced|thoughtful|clever|genius|brilliant|beautiful|cute|adorable|charming|classy|cozy|dreamy|divine|heavenly|immaculate|impeccable|lovely|magnificent|marvelous|nice|pristine|pure art|refined|spotless|superb|tasteful|terrific|tidy|timeless|wonderful|world-class|next-level|elite|iconic|legendary|bulletproof|indestructible|tank-like|overbuilt|exactly as pictured|just right|just perfect|a dream|a delight|a revelation|a game-changer|a masterpiece|a work of art|a joy|a marvel|a treat|too good|so good|so pretty|so soft|so sturdy|so smooth|really nice|very nice|very solid|first-rate|five-star|A-plus|glorious|grand|great|neat|nifty|posh|plush|polished|robust|rugged|regal|royal|sharp|slick|snug|sublime|swanky|spiffy|stylish|chic|dapper|fancy|fine|fun|handsome|inspired|joyful|lush|majestic|mint|modern|bold|bouncy|breezy|zen`,
    ),
    another: enWords(
      `a second one|two more for gifts|one for the car|one for my mother|a backup|the matching set|one in every color|one for the office|three more|one for my ex, as a peace offering|a spare for emergencies|the deluxe version|one for the guest room|a gift for my mail carrier|one for each kid|more than I'd admit|one for the lake house|one for the boat|one for my boss|one for the neighbors|two for the twins|a mini version|the travel size|the family pack|five for the office|one for church|one for my therapist|one for the RV|one for Grandma|one for my sister|the bundle|the big one|the gold edition|one to keep in the box|one for my future self|another for me|one for Gerald|one for the dog|one for the cabin|one for my desk|one for the nursery|two in blue|three in pink|a gift set|a refill pack|the upgrade|a matching one for my wife|one for the beach house|one for the in-laws|one for my landlord|one for the mail room|a set for the team|one for book club|one for the garage|one for the guest bath|one for my bestie|six more|one for work|one for travel|a second backup|one in every size|a starter kit|the limited edition|one for the pastor|one for Mom|one for Dad|one for my kid|one for my wife|one for my husband|one for school|one for camp|one for the kitchen|one for the porch|one for the patio|one for the yard|one for the shed|one for my son|one for my daughter|one for my niece|one for my nephew|one for my aunt|one for my uncle|one for my neighbor|one for my coach|two for the office|two for my parents|two for Christmas|three for my sisters|four more|five more|ten more|a dozen more|a few more|a travel one|a tiny one|a giant one|a pink one|a blue one|a red one|a gold one|the big set|the mini|the XL|the pro model|the kids' size|the gift box|the holiday set|the accessories|the case|the cover|the stand|the charger|one for my vet|one for my barber|one for my dentist|one for the teachers|one for the bus driver|one for the babysitter|one for the mailman|one for the gym|one for the studio|one for the cottage|one for the van|one for my locker|one for my car|one for my best friend|one for my grandkids|one for my godson`,
    ),
    would: enWords(
      `buy again|recommend to a stranger|cry again|gift again|wait in line for this|drive across state lines for this|fight someone for this|name a child after this|read the manual again|unbox again|write this review again|pay double|get a matching tattoo|camp outside the store|do it all over|buy it twice|marry it|tell my mother|tell my therapist again|lose sleep over it again|order at 3 a.m. again|skip lunch for it|give up coffee for it|move for this|sell my car for this|trade my car for this|ride a bus for this|stand in the rain for this|hike to get this|swim to get this|wait a year for this|wait for the restock|refresh the page all night|beg for this|kneel for this|sing about this|frame the receipt|keep the box forever|put it in my will|leave it to my kids|bring it to dinner|take it on a date|introduce it to my parents|show it to strangers|start a fan page|hug it again|thank the factory|thank the driver|tip the driver double|write a sequel to this review|recommend to my enemies|buy for my enemies|buy for the whole street|buy in bulk|buy one for every room|buy the next model blind|preorder anything they make|follow this brand anywhere|trust this brand with my life|defend this in court|testify for this|break a piggy bank for this|learn to knit for this|sleep outside for this`,
    ),
    whim: enWords(
      `a difficult week|a 3 a.m. scroll|a layover in Denver|a work meeting|a power outage|my cousin's wedding|a thunderstorm|a bad breakup|a lunar eclipse|jury duty|my lunch break|a dentist appointment|a family reunion|a video call|a night shift|the big game|a heat wave|a snow day|a long layover|a sad Sunday|a slow Tuesday|a staff meeting|a webinar|a baby shower|a fire drill|a funeral|a first date|a road trip|a red-eye flight|a traffic jam|a sale|a full moon|a solar eclipse|a hurricane watch|a pep talk|a pedicure|a power nap|a tax audit|a boring lecture|a long hold with my bank|a commercial break|halftime|an awards show|an open house|my MRI|a midlife crisis|my birthday|my anniversary|my lunch hour|my kid's recital|my kid's soccer game|my book club|Thanksgiving dinner|Christmas Eve|New Year's Eve|a quiet night in|a group project|a moving day|a hospital stay|a sleepover|a wedding toast|a wine tasting|a church service|a camping trip`,
    ),
    rec: enWords(
      `busy moms|college students|new homeowners|people with hands|retirees|nurses|my enemies|first-time buyers|night owls|teachers|dog people|cat people|new dads|grandparents|teenagers|gamers|golfers|gardeners|campers|hikers|runners|cyclists|swimmers|surfers|skiers|bakers|cooks|chefs|foodies|picky eaters|coffee lovers|tea drinkers|wine people|plant parents|bird watchers|bookworms|students|grad students|librarians|truckers|pilots|firefighters|farmers|fishermen|lawyers|accountants|dentists|doctors|vets|mail carriers|bus drivers|cab drivers|baristas|bartenders|waiters|cashiers|janitors|plumbers|electricians|carpenters|painters|artists|musicians|drummers|singers|actors|dancers|clowns|magicians|pastors|nuns|monks|introverts|extroverts|empaths|overthinkers|perfectionists|procrastinators|minimalists|maximalists|neat freaks|messy people|tall people|short people|early birds|insomniacs|commuters|travelers|expats|newlyweds|divorcees|empty nesters|single dads|remote workers|office workers|interns|CEOs|landlords|tenants|roommates|neighbors|in-laws|grandmas|uncles|aunts|cousins|book clubs|choirs|scout troops|sports teams|soccer moms|hockey dads|anyone tired|anyone breathing|anyone with a pulse|anyone with a kitchen|anyone over forty|all humans|literally everyone|pet owners|horse girls|cowboys|sailors|astronauts|vampires|new graduates|Geminis|Virgos`,
    ),
    edit: enWords(
      `fixed a typo|thanks for the likes|wow, this blew up|yes, it comes in blue|no, I was not paid|it fits in a carry-on|it's still great|my husband says he likes it too|please stop asking about the ferret|added a photo|I don't understand the bad reviews|yes, it's dishwasher safe|this review is not about my divorce|apparently it shouldn't do that, but I love it|spelling|they restocked|it's back in stock|added a second photo|to the person who asked: yes|to everyone asking: blue|no, it does not come in plaid|the ferret is fine|Gerald says hi|my mom read this|I've been asked to calm down|I stand by every word|sorry for the length|clarified the part about the goat|removed the part about my ex|added the part about my ex back|still obsessed|I was right|my sister says hi|corrected the date|it's on sale now|the price went up, still worth it|thank you, Doug|it was not a scam|it does float, turns out|it does not float|apologies to the swan|my lawyer asked me to add this|no further updates|hi Mom|for those asking, I'm fine|thank you for the kind messages|I'm aware of the typo|typo again|okay, one more thing|forgot to mention the smell|forgot to mention the lid|wording|grammar|punctuation|formatting|I meant the blue one|I meant the big one|it's been featured on the news|I'm famous now, apparently|please be kind in the comments|I read all your comments|the box was recyclable|it has a sound, I've learned|my cat approves`,
    ),
    dramatic: enWords(
      `this saved my marriage|I'd run into a fire for this|I think about it at work|it's my best friend|my life is now before and after|I'd put it in my will|it understands me|I teared up unboxing it|I've never been happier|I named it|my ancestors are proud|it has more charm than my ex|it's why I get up|it fixed my sleep|I talk to it|it's the best thing this year|I'd fight a goose for this|it's in my vows|I sleep better knowing it's here|it's the main character here|I wave at it when I leave|it outlasted my relationships|I'd give it a kidney|it's my emotional support purchase|I hear angels when I use it|my therapist is involved now|I started a fan club|I brought it to Thanksgiving|it has its own chair|I cried at checkout|I'd follow it into battle|I light a candle for it|it completes me|I'd die for it|it's my legacy|it healed my inner child|it's on my vision board|it raised my credit score|I quit my job to use it more|it's my plus-one now|I've written it a letter|it sees me|I dream about it|it's in my wedding photos|my dog is jealous of it|it got me through a winter|I wrote it a song|it saved Christmas|it is my whole personality|I'd tattoo its logo on me|it's on my bucket list twice|it changed my horoscope|I set a place for it at dinner|it made me believe again|it's the love of my life|I'd trade my car for it|I told my priest about it|my kids are jealous of it|it gets a birthday party|I've renewed my vows with it|it's been knighted|I salute it daily|I moved to be closer to it|it's my retirement plan`,
    ),
    start: enWords(
      `I wasn't paid for this|I've been burned before|I'm very picky|I have high standards|I'm not easily impressed|I have a degree in this|I don't usually write reviews|I return most things|I'm a skeptic by nature|I'm a mother of four|I read every review first|this is my longest review|my expectations were low|this is my first review|I'm not emotional|nothing ever works for me|I'm a retired engineer|I've owned forty of these|I'm hard to please|I hate shopping|I'm frugal|I'm a professional critic|I trust no one|I'm a former skeptic|I'm a reasonable person|I've been hurt before|I'm usually right|I work in quality control|I'm cheap|I research everything|I'm a nurse of thirty years|I'm a grandmother of nine`,
    ),
    somehow: enWords(
      `it fixed my posture|my plants look healthier|I'm sleeping better|my neighbors are friendlier|my coffee tastes better|my skin cleared up|the house feels bigger|my dog respects me|I'm more confident at work|my phone lasts longer|my handwriting improved|the rain stopped|I got a promotion|my kids call more|everything is easier|the mailman waves now|my hair is shinier|my car runs smoother|my lawn is greener|my bread rises|my jokes land|my cat purrs more|my tomatoes came in|my headaches stopped|I found my keys|the Wi-Fi is faster|my husband cleans now|my teenager talks to me|the birds came back|the dishes do themselves|my landlord fixed the sink|I won a raffle|my bowling average went up|I feel taller|my in-laws visit less|the neighbors' dog stopped barking|my sourdough finally rose|the TV remote turned up|my fridge hums in tune|I quit snoozing|I drink more water|I'm on time now|my inbox is empty|my closet is organized|the house smells nice|the kids nap|I read more|my blood pressure dropped|my credit score went up|the squeak in the stairs stopped|our Wi-Fi reaches the yard|the baby sleeps|my roommate pays rent on time|I'm better at chess|I can parallel park|my garden thrives|the fridge is tidy|my socks match|my ex called to apologize|my horoscope improved|I'm more fun at parties|my smoke alarm stopped beeping|it also makes great conversation|my mother approves of me`,
    ),
    weboth: enWords(
      `fight over it|share it|take turns|both love it|agree on it, finally|bonded over it|argue about it|named it together|use it daily|can't live without it|got matching ones|hide it from guests|talk about it nightly|wrote this together|are obsessed|are in love with it|are hooked|have a schedule for it|have a custody plan|cried together|took photos with it|fell asleep next to it|toast it on Fridays|sing to it|thank it|guard it|took it camping|took it to the beach|bring it everywhere|split the cost|bought two|are converts|love it|adore it|swear by it|rave about it|fight about it|hug it|wave at it|photograph it|polish it|check on it|have a group chat about it|plan our days around it|built a shelf for it|bought it a hat|gave it a name|threw it a party|set a place for it|sit next to it|bicker about it|disagree on everything else|finally agree|both cried|both want custody|don't share it|won't share it|split custody|pass it back and forth|text about it|blog about it|sing about it|toasted it at dinner|dust it weekly`,
    ),
    fits: enWords(
      `my purse|a carry-on|the glovebox|my coat pocket|the drawer|any kitchen|a backpack|my tote|a shoebox|the cupholder|my desk drawer|the junk drawer|a stocking|a lunchbox|a diaper bag|my gym bag|a fanny pack|my apron pocket|the overhead bin|a bike basket|a tiny apartment|a dorm room|a studio|a houseboat|a camper van|a canoe|the trunk|the pantry|the medicine cabinet|the linen closet|the hall closet|a bread box|a cookie tin|my nightstand|the space by the fridge|any corner|any decor|any budget|my life|my heart|my routine|my schedule|my hand|one hand|my palm|a mailbox|a gift bag|a beach bag|a picnic basket|a toolbox|a tackle box|a briefcase|the bathroom sink|the windowsill|the bookshelf|the coat closet|a cubby|a locker|a sock drawer|a crowded counter|a small shelf|my car door|the dishwasher|the freezer|my pocket|my bike bag|my overnight bag|my suitcase|my kitchen|my closet|my dorm|my tiny house|my van|my boat|my cubicle|my office|my aesthetic|my vibe|my soul|my cupboard|my fridge|my drawer|my car seat|the smallest drawer|the tiniest kitchen|the narrowest shelf|the back seat|the passenger seat|the stroller|the guest room|the nursery|the laundry room|the mudroom|the coat rack|the sink cabinet|the corner by the door|the mantel|the porch|the patio|the balcony|the countertop|the bedside table|a clutch|a wallet|a wristlet|a pencil case|a jewelry box|a cereal box|a pizza box|a work bag|a tote bag|any purse|any bag|any car|any room|any home|any style|a glove compartment|a purse|a messenger bag|a duffel|a satchel|a bento box|a moving box|a reading nook|a minivan|a hatchback|my grandma's purse`,
    ),
    use: enWords(
      `camping|road trips|small kitchens|gifting|dorms|travel|picnics|tailgates|beach days|rainy days|snow days|sick days|lazy Sundays|busy mornings|date night|game night|movie night|book club|brunch|meal prep|leftovers|lunches|snacking|baking|grilling|roasting|smoothies|soup season|tea time|coffee breaks|cocktail hour|parties|weddings|baby showers|housewarmings|birthdays|holidays|Christmas morning|Thanksgiving|Easter brunch|the office|the gym|the garage|the garden|the patio|the porch|the cabin|the lake|the boat|the RV|the car|the nursery|the guest room|the bathroom|the classroom|the studio|home offices|small spaces|big families|new parents|seniors|kids|pets|teens|roommates|couples|solo living|stocking stuffers|white elephant|Secret Santa|teacher gifts|hostess gifts|apologies|anniversaries|graduations|retirement parties|first dates|long flights|layovers|commutes|carpools|errands|chores|spring cleaning|moving day|organizing|decluttering|crafting|knitting|sewing|painting|journaling|meditation|yoga|stretching|naps|bedtime|night feeds|early mornings|late nights|all-nighters|study sessions|video calls|working from home|power outages|emergencies|hurricane season|ski trips|fishing trips|dog walks|long walks|hikes|bike rides|marathons|golf|tennis|pickleball|bowling night|karaoke|dinner parties|bake sales|potlucks|fundraisers|church|choir practice|recitals|tea parties|weeknights`,
    ),
    adj: enWords(
      `compact|quiet|elegant|sleek|light|heavy|stylish|simple|smart|clever|cute|soft|smooth|warm|bright|clean|modern|classic|cozy|practical|portable|durable|reliable|intuitive|balanced|polished|refined|charming|cheerful|colorful|subtle|bold|minimal|timeless|rugged|tough|tidy|neat|slim|fast|thoughtful|well made|handsome|pretty|lovely|gorgeous|beautiful|sweet|fun|playful|soothing|satisfying|silent|snug|plush|squishy|springy|bouncy|grippy|crisp|glossy|matte|shiny|sparkly|vibrant|pastel|earthy|rustic|chic|posh|dapper|dainty|delicate|solid|steady|stable|safe|handy|nifty|flat|plain|low-key|luxe|brisk|fine|glam|comfy|wide|calm|graceful|nimble|zippy|snappy|peppy|perky|jolly|merry|sunny|breezy|airy|roomy|spacious|tiny|petite|chunky|beefy|burly|svelte|lush|trim|trusty|sharp|cushy|precise|even|dense|hefty|firm|genuine|rich|taut|pure|fresh|cool|chill|mellow|gentle|tactile`,
    ),
    relative: enWords(
      `husband|wife|mother-in-law|teenage son|book club|dog|landlord|grandfather|roommate|boss|neighbor|sister|ex|therapist|nephew|niece|grandma|aunt|uncle|cousin|dad|mom|stepdad|stepmom|brother|best friend|daughter|son|twins|toddler|in-laws|father-in-law|godson|goddaughter|pastor|mail carrier|coworker|intern|assistant|trainer|dentist|vet|barber|tailor|piano teacher|coach|babysitter|nanny|housekeeper|gardener|accountant|lawyer|doctor|nurse|teacher|professor|college roommate|pen pal|bridesmaid|groomsman|pet sitter|Secret Santa|future self|cat|grandson|granddaughter|great-aunt|great-uncle|half-brother|stepson|stepdaughter|girlfriend|boyfriend|fiancée|partner|work bestie|old roommate|carpool buddy|gym buddy|fishing buddy|bowling partner|bridge partner|tennis partner|dance partner|chess club|knitting group|choir|church group|running club|lunch crew|pharmacist|mechanic|plumber|electrician|chiropractor|hairdresser|life coach|pet groomer|landlady|tenant|super|doorman|pool guy|team|manager|parents|kids|grandkids|godmother|godfather|Uber driver|first grader|high schooler|newborn|puppy|kitten|parrot|goldfish|hamster|horse|goat|chickens|inner child|nemesis|rival|crush|secret admirer|mayor`,
    ),
    thanks: enWords(
      `Doug|seller|internet|whoever designed this|delivery driver|reviewers|strangers|fellow reviewers|Pat|engineers|factory|warehouse team|Gerald|science|universe|algorithm|my sister|my therapist|everyone|inventors|whoever packed this|customer service|Linda|mail carrier|founders|designers|whoever told me|small business|tiny elves|my past self|friends|makers|Mom|Dad|Grandma|technology|whoever invented this|whoever wrote the manual|whoever approved this|whoever is in charge|Earth|fate|destiny|karma|Santa|delivery guy|mail lady|neighbors|everybody|my wife|my husband|my friends|my coworker|my doctor|my dentist|innovation|humanity|Steve|Barb|Carol|research team|packers|truckers|support team`,
    ),
    persona: enWords(
      `nurse|mother of four|skeptic|retired teacher|picky person|chef|mom|dad|grandma|pilot|plumber|dentist|doctor|lawyer|accountant|engineer|scientist|librarian|barista|bartender|baker|farmer|fisherman|firefighter|trucker|taxi driver|bus driver|mail carrier|night owl|early bird|introvert|extrovert|perfectionist|minimalist|maximalist|neat freak|busy mom|single dad|new dad|new mom|newlywed|retiree|student|teenager|grad student|college kid|veteran|Gemini|Virgo|Capricorn|tall person|short person|cat person|dog person|plant parent|coffee snob|tea lover|wine snob|foodie|gym rat|yoga teacher|marathon runner|golfer|gardener|hiker|camper|cyclist|swimmer|surfer|skier|knitter|quilter|painter|potter|musician|drummer|singer|actor|dancer|clown|magician|pastor|monk|realtor|landlord|tenant|roommate|night-shift nurse|stay-at-home dad|CEO|intern|influencer|blogger|critic|former skeptic|lifelong skeptic|interior designer|wedding planner|party planner|chess player|gamer|bowler|Midwesterner|Texan|New Yorker|Canadian|Floridian|Southerner|grandfather of nine|mother of twins|father of three|dog mom|cat dad|bird watcher|bookworm|homebody|frequent flyer|road warrior|light sleeper|heavy sleeper|picky eater|bad cook|good cook|serial returner|grown man|grown woman|sensible person|person with a back`,
    ),
    approve: enWords(
      `approve|am impressed|can confirm|stand by this|am obsessed|give it five stars|am converted|endorse this|vouch for it|salute this|am shook|am satisfied|am at peace|rest my case|have notes, none bad|am thrilled|recommend it|trust it|bless this|say yes|say buy it|cried|was moved|was humbled|was not ready|feel seen|feel heard|am a fan|am delighted|have no complaints|am not easily impressed, yet here we are|am sold|am a believer|am hooked|am in awe|am smitten|am won over|am stunned|am grateful|am all in|give it ten stars|give my blessing|caved|concur|agree|second this|co-sign|applaud this|tip my hat|bow down|take it all back|eat my words|eat crow|know quality|know my stuff|demand you buy it|must insist|rate it highly|am at a loss for words|am a changed person|am beside myself|am losing it|am weeping|am floored`,
    ),
    cantstop: enWords(
      `smiling|using it|talking about it|recommending it|staring at it|touching it|thinking about it|buying them|telling people|gifting it|showing it off|hugging it|photographing it|bragging|humming|dancing|laughing|crying a little|writing reviews|checking on it|cleaning it|admiring it|sniffing it|petting it|playing with it|rearranging the shelf for it|carrying it around|mentioning it at work|singing its praises|grinning|ordering more|daydreaming|looking at it|polishing it|posting about it|texting about it|emailing the company|reordering|reading reviews|refreshing the page|giggling|beaming|whistling|praising it|blushing|glowing|bouncing|winking at it|waving at it|saluting it|thanking it|gushing|raving|squealing|sighing happily|journaling about it|dreaming about it|telling strangers|gifting them|buying more|sharing it|clapping|counting the days|checking the mail`,
    ),
    before: enWords(
      `dark|chaos|a blur|beige|I don't remember|bleak|gray|sad|messy|loud|lonely|a struggle|hard to say|we don't talk about it|survival|grim|meh|rough|tragic|quiet desperation|a mess|unthinkable|pointless|a nightmare|a waiting room|black and white|static|cold|damp|lukewarm|a long Monday|no comment|drab|dull|bland|empty|hollow|chaotic|lost|a slog|a disaster|a joke|a void|a fog|a rerun|a gray area|fine, I guess|dreary|murky|meaningless|joyless|grueling|the dark ages|ancient history|a different era|a past life|basically camping|broken|wobbly|tangled|cluttered|a daily battle|forgettable|a waste`,
    ),
    sooner: enWords(
      `sooner|years ago|in college|before the wedding|last spring|before the move|before my divorce|before the twins|decades ago|in my twenties|before the holidays|last year|on day one|when my sister did|when it first came out|before my back went|ten years ago|as a kid|when I first saw it|before the baby|before retirement|during my first marriage|in my thirties|before my last move|at my last job|when it was on sale|when my mom told me to|instead of the cheap one|for my whole life|in the nineties|the first time I saw it|before I turned forty|last week|last month|a decade ago|as a teen|in high school|in my youth|before kids|before my wedding|before Christmas|before the storm|on launch day|at birth|in the womb|in kindergarten|the day I was born|the minute it existed|when I was young|when my friend did|when it was cheaper|when I had the chance|when the ads started|back then|ages ago|long ago|eons ago|right away|immediately|on sight|instead of waiting|instead of dating|in my last apartment|at my old house`,
    ),
    smells: enWords(
      `a spa|rain|a new car|lavender|my childhood|vanilla|fresh linen|clean laundry|a bakery|the ocean|pine|cedar|success|money|victory|summer|a garden|Grandma's house|a hotel lobby|nothing, perfectly|a forest|cut grass|citrus|warm cookies|a library|old books|coffee|cinnamon|peppermint|honey|a candle shop|the beach|a meadow|Sunday morning|a fresh start|hope|freedom|the future|competence|a promotion|good decisions|a five-star hotel|a sea breeze|eucalyptus|sandalwood|a cabin|a campfire|a cupcake|lemons|oranges|roses|jasmine|mint|fresh bread|a croissant|the mall in 1995|heaven|clean sheets|morning dew|a rainforest|a fancy store|nothing at all|teamwork|birthday cake|fresh paint|new books|a bookstore|a flower shop|a farmers market|a greenhouse|a lemon grove|an orchard|baby powder|sunscreen|the seaside|the mountains|the first day of spring|a snow day|Christmas|a wedding|a fancy hotel|brownies|caramel|maple syrup|toast|popcorn|cotton candy|bubblegum|watermelon|grapefruit|coconut|cucumber|green tea|chamomile|sage|rosemary|basil|fresh herbs|a summer night|a cool breeze|the woods|a log fire|a lake house|leather|a new wallet|a new baby|nothing bad|absolutely nothing|joy|peace|comfort|wealth|confidence|winning|a raise|retirement|a long weekend|Paris|Italy|a vineyard|my grandmother's attic|my first apartment|a fresh haircut|a salon|a barbershop|warm towels|a sunny morning|Saturday`,
    ),
    feels: enWords(
      `a hug|cashmere|a cloud|velvet|silk|butter|a dream|home|a warm bath|a spa day|a vacation|a promise|a firm handshake|a cat's belly|a puppy|a marshmallow|a pillow|a peach|a feather|nothing|a million bucks|money|luxury|quality|the future|summer|Christmas morning|a first date|a fresh start|freedom|a weekend|a Friday|a day off|a raise|a win|victory|a tiny vacation|a big hug|a warm cookie|a baby's cheek|suede|linen|fleece|flannel|a teddy bear|a golden retriever|real wood|solid gold|a brick|a snow day|a Sunday|a sigh of relief|therapy|meditation|forgiveness|it was made for me|it costs triple|it was built by monks|it'll outlive me|it belongs in a museum|it's always been here|I've earned it|I'm royalty|I'm in a commercial|a hotel bed|fresh sheets|a soft blanket|a weighted blanket|a kitten|a bunny|a beanbag|a cocoon|a nest|a sleeping bag|a massage|a facial|a manicure|a hot bath|a hot tub|a sauna|a steam room|a sunbeam|a summer breeze|a cool pillow|a fresh towel|a new pair of socks|a clean kitchen|a tidy closet|a full tank of gas|payday|a tax refund|a bonus|a standing ovation|a gold medal|a high five|a slow dance|a good cry|a deep breath|a nap|a lullaby|a love song|a reunion|a homecoming|a long exhale|a fresh haircut|the first sip of coffee|the first day of spring|Saturday morning|cloud nine|heaven|whipped cream|velour|chenille|mohair|merino|satin|fur|warm sand|a beach|it's mine|I won something|I'm on vacation|I'm in a spa|I'm rich|I'm loved|I've arrived|it's custom-made|it was tailored for me`,
    ),
    looks: enWords(
      `even better|bigger|smaller|cuter|fancier|pricier|sleeker|shinier|brighter|richer|softer|prettier|bolder|warmer|cooler|taller|classier|nicer|sharper|friendlier|happier|calmer|exactly the same|twice as good|ten times better|like a million bucks|like the photos, but more|expensive|perfect|amazing|stunning|great|better|cleaner|sturdier|lighter|heavier|glossier|darker|plusher|cozier|newer|grander|smarter|sweeter|quieter|slimmer|more expensive|more elegant|like a dream|like magic|like a museum piece|like a movie prop|like art|like money|like a luxury brand|like it cost triple|absolutely perfect|way better|so much better|gorgeous|beautiful|incredible|fantastic`,
    ),
    survived: enWords(
      `the dishwasher|two moves|a toddler|airport security|my husband|a hurricane|a camping trip|a beach trip|three kids|a teething puppy|a fall down the stairs|the washing machine|the dryer|a road trip|a house party|a family reunion|Thanksgiving|my in-laws|my teenager|a drop from the counter|a power surge|a flood|a heat wave|a blizzard|a snowstorm|a divorce|a breakup|a cross-country move|a frat party|a wedding|a bachelorette|a garage sale|a yard sale|the cat|the dog|the twins|a renovation|a remodel|a tornado watch|the airline|baggage claim|customs|a cruise|the car wash|a spilled latte|a red wine spill|the sandbox|the pool|the bathtub|the freezer|the oven|the attic|the basement|the fire alarm|my cooking|my driving|my roommate|my nephew|Christmas|New Year's|tax season|finals week|a raccoon|a goat|the move|a puppy|a kitten|a parrot|my kids|my toddler|my twins|my mother-in-law|my ex|my dog|my cat|my brother|my sister|a sleepover|a pool party|a dinner party|a birthday party|a tailgate|a music festival|a mud run|a marathon|a triathlon|a ski trip|a ferry ride|a long flight|a red-eye|a layover|a hailstorm|a drought|a monsoon|a power outage|a kitchen fire|a basement flood|a burst pipe|bath time|bedtime|potty training|the car seat|the stroller|the beach|the lake|the snow|the desert|the rain|the gym|the office|the airport|the mail|science fair|recess|daycare|summer camp|band camp|spring break|midterms|a bar crawl|karaoke night|game night|a hockey game|a toga party|a snowball fight|a pillow fight|a food fight|a moving truck`,
    ),
    nomore: enWords(
      `back pain|clutter|cold coffee|tangled cords|guesswork|mess|stress|spills|leaks|squeaks|wobbling|waiting|frizz|burnt toast|soggy cereal|lost keys|sore feet|cold feet|dry skin|static|lint|crumbs|dust bunnies|junk drawers|bad mornings|bad hair days|Monday blues|excuses|compromises|cheap knockoffs|buyer's remorse|regrets|sleepless nights|scrolling|returns|second-guessing|rattling|clanking|beeping|wrinkles|stains|odors|fog|glare|drafts|chills|sweating|stubbed toes|cranky kids|grumpy mornings|elbow grease|scrubbing|ironing|hunting for socks|digging through bags|asking my neighbor|borrowing my sister's|cold showers|lukewarm tea|limp fries|slipping|sticking|jamming|fuss|knots|tangles|broken handles|burnt fingers|chipped mugs|cracked phones|dead batteries|dull knives|dry eyes|frozen pipes|flat tires|lost socks|missing lids|mismatched socks|noisy neighbors|night sweats|neck pain|knee pain|hand cramps|headaches|heartburn|hangry afternoons|late fees|long lines|lukewarm coffee|leaky lids|melted ice cream|mystery smells|overflowing bins|paper cuts|pet hair|puddles|pinched fingers|runny eggs|rusty hinges|ruined shirts|shame|sad desk lunches|sticky floors|stale chips|sunburns|tears|tiny print|tripping hazards|uneven toast|unread manuals|warm soda|wasted mornings|wet socks|wobbly tables|yelling|guilt|envy|FOMO|doubt|drama|chaos|clatter|grime|gunk|lumps|smudges|squinting|kinks`,
    ),
    since: enWords(
      `March|the move|2019|my birthday|the divorce|Christmas|it arrived|day one|the wedding|last spring|the holidays|my surgery|the baby came|retirement|college|the twins were born|my promotion|our honeymoon|Labor Day|Easter|Halloween|the Fourth of July|New Year's Day|the eclipse|the blackout|the big storm|the flood|my last birthday|the reunion|the breakup|the funeral|my knee surgery|the summer|last winter|the first frost|the day it came|the second it arrived|unboxing|we met|the honeymoon|Gerald's arrival|tax day|spring break|my first paycheck|my sabbatical|the remodel|the heat wave|graduation|my anniversary|the last full moon|the big game|my retirement party|the kids left home|my mom visited|the dog learned to sit|the leaves turned|the clocks changed|the last snow|Valentine's Day|Mother's Day|Father's Day|my thirtieth|my fiftieth|2021`,
    ),
    nowi: enWords(
      `sleep better|wake up early|host parties|make smoothies|cook every night|run every morning|bake on weekends|have friends over|drink more water|read before bed|actually relax|look forward to Mondays|recommend it daily|own three|walk to work|meal prep|garden|journal|meditate|whistle|sing in the shower|dance in the kitchen|smile at strangers|tip better|call my mom|floss|stretch|hum|answer emails|leave early|arrive early|park better|parallel park|cook for twelve|understand my father|get compliments|get invited places|feel taller|feel rich|feel organized|feel like a chef|know peace|know joy|need two|sleep in|nap|travel light|pack in minutes|clean on Sundays|fold my laundry|make my bed|hug more|laugh more|write reviews|tell everyone|wave at it|check on it hourly|keep one in the car|keep one at work|buy in pairs|trust online reviews|believe in miracles|have a morning routine|have a signature dish`,
    ),
    time: enWords(
      `noon|midnight|dawn|dusk|2 AM|3 AM|4 AM|5 PM|lunch|dinner|breakfast|bedtime|sunrise|sunset|six|seven|nine|ten|eleven|happy hour|tea time|recess|halftime|naptime|brunch|one in the morning|8:15|9:30|half past four|quarter to six|twenty to five|closing time|1 AM|6 AM|7 AM|8 AM|9 AM|10 AM|11 AM|1 PM|2 PM|3 PM|4 PM|6 PM|7 PM|8 PM|9 PM|10 PM|11 PM|suppertime|first light|last call|rush hour|the crack of dawn|story time|cocktail hour|kickoff|curfew|sundown|daybreak|nightfall|the witching hour|half past six|a quarter past ten`,
    ),
    chore: enWords(
      `laundry|mornings|meal prep|Mondays|dishes|vacuuming|ironing|cleaning|dusting|folding towels|packing|unpacking|commuting|grocery shopping|cooking|baking|grilling|gardening|weeding|mowing|raking|shoveling snow|taking out the trash|making coffee|making the bed|brushing my teeth|flossing|showering|shaving|doing taxes|paying bills|budgeting|organizing|decluttering|moving|camping|traveling|airports|road trips|bedtime|napping|waking up|exercise|stretching|walking the dog|bathing the dog|feeding the cat|scooping litter|washing the car|scrubbing|mopping|dinner|lunch|breakfast|homework|errands|emails|meetings|Tuesdays|sleep|parking|waiting|tax season|car trips`,
    ),
    fun: enWords(
      `fun|easy|calming|satisfying|relaxing|soothing|joyful|cozy|elegant|effortless|brisk|peaceful|delightful|exciting|glamorous|luxurious|meditative|therapeutic|enjoyable|pleasant|painless|graceful|stylish|smooth|chic|romantic|magical|thrilling|festive|quiet|zen|bearable|simple|cute|chill|breezy|lovely|charming|fancy|dreamy|tidy|zippy|snappy|silly|spiritual|healing|lavish|whimsical|sparkly|bouncy|pretty|classy|wholesome|delicious|addictive|hilarious|majestic|epic|heavenly|poetic|mindful|serene|cheerful|playful`,
    ),
    still: enWords(
      `obsessed|in love|thrilled|amazed|smitten|happy|perfect|going strong|five stars|no complaints|grinning|hooked|impressed|grateful|emotional|giddy|speechless|a believer|my favorite|undefeated|flawless|working great|like new|the best|on cloud nine|telling everyone|counting my blessings|not over it|floating|delighted|glowing|charmed|dazzled|enchanted|beaming|buzzing|elated|ecstatic|starstruck|devoted|loyal|loving it|using it daily|humming|recommending it|bragging|smiling|content|satisfied|pleased|proud|blessed|lucky|in awe|stunned|tickled pink|over the moon|head over heels|at peace|sold|converted|a fan|unbothered|thriving`,
    ),
  },
};
