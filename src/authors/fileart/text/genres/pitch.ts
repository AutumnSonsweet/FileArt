/** Startup pitch: a founder on stage, a trillion-dollar market and traction that is not traction. */

import type { Grammar } from '../codec.ts';
import { enWords } from '../words.ts';

const names = `Vybe|Lumen|Flockr|Nudge|Kindrd|Zestly|Orbit|Hatchd|Quillo|Embr|Driftly|Pebbl|Tandem|Plinth|Glimmr|Sockr|Nappr|Grieflo|Soupify|Mulchly|Rentr|Tippd|Yawnly|Snaccr|Puddl|Brunchly|Gossipy|Chorely|Crumbz|Lintr|Toastr|Hugly`;

export const pitch: Grammar = {
  lang: 'en',
  block: 24,
  cast: names.split('|').map((co) => ({ co })),
  titles: [
    '{co}: The {brand} for {market}',
    '{co} Seed Deck, v{#}',
    '{co}: {market}, Reimagined',
    'Demo Day: {co}',
    '{co}: Disrupting {market}',
    'Why {co} Will Be Bigger Than {brand}',
    '{co} Series A Deck (Final, v{#})',
    'Pitch: {co} and the Future of {market}',
    "{co}: We're Fixing {market}",
    'Confidential: {co} Investor Deck',
  ],
  intro: 'Hi, everyone. Thanks for having us.',
  outros: [
    "Thank you. We'll take questions now.",
    'Thank you. The deck is in your inbox, and so is the term sheet.',
    "Thank you. Let's build the future together.",
  ],
  sentences: [
    "We're building the {brand} for {market}.",
    'Think {brand} meets {brand}, but for {market}.',
    "Our TAM is {money}, and that's just {segment}.",
    "We're not a company. We're {a} {buzz} {movement} for {persona}.",
    'Our platform is {buzz}, {buzz} and {buzz}.',
    'Since launch, {kpi} are up {pct} {period}.',
    "We're raising {money} at {a} {valuation} valuation.",
    'The ask is simple: {money} and {ask}.',
    "Problem: {market} still can't {cant}.",
    'Imagine {market}, but {buzz}.',
    'Our secret sauce? {edge}, {edge} and {edge}.',
    'Unlike {brand}, we {differ}.',
    'Our founders met at {brand} and left to {mission} {market}.',
    'We have no competitors, just {only} like {brand}.',
    'Our moat is {edge} and {edge}.',
    '"{quote}," say our {persona}.',
    'Phase two: {buzz} {market} for {persona}.',
    'Nobody has touched {market} since {since}.',
    'We call it {buzz} {market}.',
    'We talked to {num} {persona}. All said yes.',
    "We've already {done} and {done}.",
    'This is the {brand} moment for {market}.',
    'Key metric: {kpi}, up {pct} {period}.',
    'Make no mistake: {persona} will pay for {buzz} {market}.',
    'Why now? {whynow}.',
    'Revenue? {revenue}.',
    'And this is just {beginning}. Next: {market}.',
    'Picture {persona} using {brand} for {market}.',
    'In five years, {co} will be the {brand} of {market}.',
    "We're live in {live} and {live}.",
    'Our users are {persona}, {persona} and {persona}.',
    'Meet {co}: {a} {buzz} {thing} for {persona}.',
    'Basically, our {thing} turns {market} into {market}.',
    'We monetize via {model}, {model} and {model}.',
    'At {co}, we {differ}.',
    'Investors include {investor}, {investor} and {investor}.',
    "We've signed LOIs with {num} {persona}.",
    "We're hiring {persona} who love {market}.",
    'The market for {market} is worth {money}.',
    'Gen Z spends {money} a year on {market}.',
    'Our burn is {money} a month, mostly on {market}.',
    'We pivoted from {market} to {market}.',
    'We launch in {live} by {when}.',
    'Our AI can {mission} {market} in {speed}.',
    'Our mission: to {mission} {market} for {persona}.',
    'Retention among {persona} is {pct}.',
    'We grew {pct} after {event}.',
    'The data is clear: {persona} love {market}.',
    'Customers pay {price} a month for {buzz} {market}.',
    "It's {brand} for {market}, but {buzz}.",
    'With {co}, {market} can finally be {buzz}.',
    'Our CAC is {price}; our LTV is {money}.',
    'Even {brand} tried {market} once. It failed.',
    "We're the only {buzz} {thing} in {live}.",
    'Our Discord has {num} {persona}.',
    'Let me say that again: {brand} for {market}.',
    'By design, our {thing} is {buzz} and {buzz}.',
    'Pricing? {price} a month, or {price} for {persona}.',
    'Our team: {num} {persona}, {num} {persona} and a dog.',
    "Versus {brand}, we're {pct} cheaper and {pct} more {buzz}.",
    'Our roadmap: {phase}, {phase}, then {phase}.',
    'Early adopters: {persona} in {live}.',
    'Our ideal customer? {persona} with {market}.',
    'We beat {brand} on {kpi} in {live}.',
  ],
  words: {
    brand: enWords(
      `Uber|Airbnb|Netflix|Tinder|Spotify|Peloton|Duolingo|Slack|Shopify|Zillow|Venmo|Pinterest|Strava|Canva|Notion|Etsy|LinkedIn|Tamagotchi|Wikipedia|Costco|Craigslist|Fitbit|Lego|Twitch|Waze|Instagram|Yelp|Roomba|Excel|Tupperware|Kickstarter|the DMV|IKEA|Amazon|Google|the iPhone|Tesla|Nike|Lululemon|Starbucks|Patagonia|Disney|Pixar|Nintendo|Pokémon|Tetris|Minecraft|Roblox|Fortnite|Zoom|Dropbox|Stripe|PayPal|Robinhood|Coinbase|Bitcoin|eBay|Groupon|MySpace|Facebook|TikTok|Snapchat|WhatsApp|Reddit|Tumblr|Vine|WeWork|Blockbuster|Kodak|Nokia|BlackBerry|Segway|Clippy|Siri|Alexa|Uniqlo|Zara|McDonald's|Chipotle|Sweetgreen|Subway|Domino's|Red Bull|Gatorade|Coca-Cola|LaCroix|Oatly|Whole Foods|Trader Joe's|Walmart|Target|Home Depot|Sephora|Glossier|Warby Parker|Casper|Allbirds|Headspace|Grubhub|DoorDash|Instacart|Lyft|Furby|Barbie|Hot Wheels|Nerf|Crocs|Velcro|Post-it|Scrabble|Monopoly|Jenga|Wordle|Shazam|Kindle|Goodreads|Napster|Hulu|ESPN|NASA|the Post Office|FedEx|Rolex|Vespa|Volvo|Ferrari|Gmail|YouTube`,
    ),
    market: enWords(
      `naps|grief|socks|soup|rent|mulch|gutters|lawns|haircuts|funerals|weddings|divorce|toddlers|teens|retirees|houseplants|parking|leftovers|small talk|tax season|birthdays|laundry|jury duty|babysitting|awkward silences|first dates|bird watching|school lunches|potholes|moving boxes|family dinners|hangovers|umbrellas|garage sales|tipping|voicemail|wedding speeches|group chats|loneliness|dog walking|sourdough|kombucha|crossword clues|cat videos|dad jokes|gossip|regret|nostalgia|Mondays|brunch|lunch|snacks|napkins|ketchup|toast|cereal|ice cubes|tap water|sunlight|weather|puddles|snow days|chores|errands|queues|traffic|carpools|car washes|bike locks|keys|wallets|receipts|coupons|warranties|instructions|passwords|small print|spam|junk mail|thank-you notes|apologies|excuses|compliments|eye contact|handshakes|hugs|high-fives|sneezing|yawning|blinking|sleep|dreams|insomnia|snoring|pillows|blankets|bedtime|alarm clocks|mornings|coffee|decaf|oat milk|smoothies|salad|kale|tofu|bread|bagels|pizza|tacos|sandwiches|crumbs|dishes|fridge magnets|junk drawers|attics|basements|garages|sheds|fences|neighbors|landlords|roommates|in-laws|cousins|grandparents|pets|goldfish|hamsters|pigeons|squirrels|geese|worms|compost|recycling|trash day|plumbing|drywall|paint|wallpaper|furniture|flat-pack|ladders|lightbulbs|batteries|chargers|cables|dongles|printers|spreadsheets|meetings|calendars|deadlines|emails|résumés|cover letters|job interviews|icebreakers|name tags|potlucks|office birthdays|fire drills|elevator music|hold music|waiting rooms|sick days|vacations|souvenirs|postcards|luggage|airports|layovers|jet lag|sunscreen|mosquitoes|camping|picnics|barbecues|fireworks|confetti|balloons|party hats|piñatas|karaoke|bowling|mini golf|bingo|board games|jigsaws|knitting|stamps|scrapbooking|pottery|choirs|homework|book reports|cursive|detention|recess|yearbooks|reunions|obituaries|wills|inheritance|retirement|pensions|mortgages|credit scores|budgets|piggy banks|loose change|lottery tickets|horoscopes|tarot|vibes|manifesting|journaling|gratitude|breathing|posture|stretching|hydration|vitamins|flossing|toothpaste|beards|eyebrows|shoelaces|zippers|buttons|ironing|dry cleaning|lint|hangers|closets|mirrors|selfies|captions|hashtags|emojis|ringtones|hot dogs|lemonade stands|bake sales|fundraisers|raffles|marathons|gyms|yoga|nail salons|tattoos|piercings|hair dye|wigs|hats|prom night|salt|pepper|bacon|pancakes|waffles|muffins|donuts|cupcakes|cookies|candy|gum|mints|popcorn|pretzels|chips|salsa|hummus|pasta|noodles|dumplings|sushi|ramen|burritos|nachos|hot sauce|mustard|mayo|pickles|olives|lemons|bananas|avocados|apples|grapes|berries|jam|ice cream|milkshakes|iced tea|juice|soda|wine|beer|cocktails|espresso|lattes|cold brew|matcha|cocoa|commutes|speeding tickets|car insurance|oil changes|flat tires|road trips|gas stations|train delays|packages|deliveries|returns|refunds|reviews|ratings|tips|surveys|paperwork|passports|taxes|invoices|bills|savings|lullabies|diapers|strollers|car seats|playdates|summer camp|field trips|science fairs|spelling bees|braces|glasses|allergies|hiccups|flu season|gray hair|dandruff|sweat|perfume|makeup|skincare|sunglasses|sandals|sneakers|pajamas|bubble baths|plungers|dust|clutter|mattresses|candles|smoke alarms|gardens|lawnmowers|bird feeders|gnomes|hot tubs|friendships|first impressions|breakups|crushes|flirting|texting|ghosting|old flames|blind dates|speed dating|matchmaking|engagements|proposals|honeymoons|anniversaries|baby showers|gender reveals|quinceañeras|greeting cards|chain letters|rumors|secrets|promises|grudges|feuds|arguments|debates|opinions|noise complaints|HOAs|book clubs|choir practice|chess|poker|ping-pong|fishing|hiking|baking|quilting|woodworking|origami|calligraphy|crosswords|sudoku|puzzles|magic tricks|juggling|tap dance|line dancing|ballet|opera|jazz|air guitar|kazoos|banjos|ukuleles|marching bands|layoffs|promotions|raises|bonuses|payroll|expense reports|timesheets|standups|retros|offsites|all-hands|town halls|org charts|OKRs|slide decks|memos|whiteboards|sticky notes|paper jams|conference calls|video calls|mute buttons|background noise|reply-alls|business cards|lanyards|swag|latte runs|office plants|desk chairs|standing desks|boredom|ambition|patience|kindness|silence|chaos|luck|karma|guilt|envy|joy|curiosity|procrastination|motivation|habits|routines|nightmares|déjà vu|small wins|midlife crises|existential dread|Sunday scaries|FOMO|burnout|self-care|me time|alone time|quality time|horses|cows|chickens|goats|llamas|alpacas|bees|ants|owls|seagulls|raccoons|sunsets|sunrises|flowers|bouquets|cats|dogs|vinyl|cassettes|DVDs|VHS|landlines|pagers|fax machines|typewriters|bubble wrap|duct tape|glitter|sock drawers|free samples|group projects|sick notes|spare keys`,
    ),
    buzz: enWords(
      `AI-native|cloud-first|community-led|mobile-only|radically transparent|carbon-neutral|privacy-forward|creator-centric|vertically integrated|API-driven|gamified|fully remote|founder-led|hyper-local|zero-trust|emotionally intelligent|blockchain-optional|deeply human|frictionless|web3-adjacent|quantum-ready|beautifully simple|infinitely scalable|vibe-coded|regulation-proof|mission-driven|on-chain|default-alive|Gen Z-approved|nonlinear|post-SaaS|serverless|headless|open-source|subscription-based|asset-light|capital-efficient|product-led|data-driven|user-obsessed|mindful|holistic|sustainable|plant-based|gluten-free|ethically sourced|artisanal|bespoke|premium|freemium|decentralized|peer-to-peer|on-demand|always-on|real-time|voice-first|swipe-based|AR-enabled|metaverse-ready|cloud-native|edge-native|AI-powered|GPT-powered|agentic|autonomous|self-driving|smart|connected|wearable|immersive|social|viral|sticky|addictive|habit-forming|delightful|magical|joyful|cozy|calm|wholesome|playful|unapologetic|bold|disruptive|category-defining|best-in-class|enterprise-grade|military-grade|hospital-grade|museum-quality|zero-waste|net-zero|climate-positive|ESG-aligned|inclusive|accessible|multiplayer|single-player|asynchronous|bite-sized|snackable|modular|composable|programmable|tokenized|fractional|crowdsourced|community-owned|employee-owned|bootstrapped|venture-scale|pre-revenue|unicorn-ready|IPO-ready|TikTok-native|LinkedIn-native|offline-first|analog|handcrafted|small-batch|farm-to-table|direct-to-consumer|B2B2C|no-code|low-code|lightweight|turnkey`,
    ),
    thing: enWords(
      `platform|marketplace|app|super-app|operating system|protocol|network|ecosystem|community|copilot|agent|dashboard|wallet|subscription box|toolkit|API|data layer|trust layer|engine|social network|search engine|chatbot|wearable|smart ring|vending machine|kiosk|browser extension|mobile game|newsletter|podcast|SaaS|loyalty program|membership club|robot|drone fleet|ghost kitchen|pop-up|dating app|CRM|knowledge graph|digital twin|metaverse|DAO|NFT drop|stablecoin|neobank|credit card|insurance product|fintech|edtech platform|healthtech|proptech|legaltech|foodtech|concierge|helpline|hotline|meal kit|starter kit|matchmaking service|booking engine|feed|bot|widget`,
    ),
    persona: enWords(
      `dentists|dog owners|landlords|baristas|college students|retirees|wedding planners|gym regulars|nurses|freelancers|plumbers|influencers|middle managers|venture capitalists|busy parents|new parents|teachers|librarians|accountants|lawyers|farmers|chefs|truck drivers|pilots|firefighters|lifeguards|realtors|florists|bakers|butchers|tailors|barbers|hairdressers|dog walkers|cat people|birdwatchers|golfers|cyclists|runners|gamers|streamers|podcasters|bloggers|poets|novelists|actors|magicians|clowns|mimes|DJs|drummers|choir singers|bus drivers|cab drivers|astronauts|sailors|fishermen|beekeepers|vintners|sommeliers|bartenders|bouncers|night owls|early risers|introverts|extroverts|millennials|boomers|teenagers|grandmas|uncles|stepdads|twins|roommates|neighbors|exes|tourists|commuters|expats|nomads|campers|hikers|surfers|skiers|bowlers|knitters|gardeners|hobbyists|collectors|hoarders|minimalists|vegans|carnivores|foodies|picky eaters|insomniacs|hypochondriacs|optimists|skeptics|founders|interns|CFOs|CEOs|HR managers|recruiters|consultants|coaches|therapists|life coaches|yoga teachers|personal trainers|chiropractors|dermatologists|vets|pharmacists|paramedics|electricians|carpenters|roofers|locksmiths|mail carriers|crossing guards|park rangers|zookeepers|lighthouse keepers|wizards|pirates|cowboys`,
    ),
    money: enWords(
      `$1M|$2M|$3M|$4M|$5M|$6M|$7M|$8M|$9M|$12M|$15M|$20M|$25M|$40M|$60M|$90M|$100M|$250M|$500M|$1B|$2B|$3B|$5B|$8B|$10B|$40B|$80B|$100B|$400B|$1T|$4T|$9T|$50K|$80K|$120K|$250K|$400K|$750K|$900K|$1.5M|$2.5M|$3.7M|$4.2M|$6.9M|$1.1B|$2.4B|$7.5B|$1.2T|$40K|$5K|$9K|$20K|$99K|$300K|$600K|$1.8M|$11M|$13M|$18M|$30M|$70M|$140M|$300M|$12B`,
    ),
    price: enWords(
      `$0.99|$1.99|$2.99|$3.50|$4.99|$5.50|$8.50|$9.99|$14.99|$19.99|$12|$15|$25|$29|$35|$40|$45|$49|$60|$65|$70|$80|$95|$99|$180|$199|$220|$300|$500|$750|$1,000|$2,000`,
    ),
    valuation: enWords(
      `eye-watering|nine-figure|ten-figure|deeply reasonable|conservative|pre-revenue|unicorn-adjacent|founder-friendly|vibes-based|aspirational|post-money|pre-product|highly defensible|AI-adjusted|billion-dollar|rounded-up|heavily discounted|modest|humble|frankly generous|bold|fair|fun|spiritual|emotional|vibes-adjusted|astrological|aggressive|ambitious|optimistic|patriotic|forward-looking|back-of-napkin|spreadsheet-backed|mom-approved|gut-feel|nonnegotiable|negotiable|friends-and-family|seven-figure|eight-figure|cap-table-friendly|dilutive|non-dilutive|pre-seed|post-seed|pre-IPO|post-pivot|pre-pivot|hand-wavy|creative|interpretive|theoretical|hypothetical|Series A|meme|sentimental|nostalgic|vintage|organic|artisanal|gluten-free|lucky|crypto-adjusted`,
    ),
    pct: enWords(
      `7%|9%|12%|18%|23%|31%|37%|40%|44%|58%|64%|71%|85%|93%|99%|110%|120%|140%|180%|200%|240%|300%|312%|400%|450%|500%|600%|700%|860%|900%|1,000%|1,100%|1,400%|1,900%|2,000%|2,500%|3,000%|4,000%|5,000%|9,000%|10,000%|12,000%|15%|27%|50%|66%|75%|101%|150%|250%|350%|800%|1,200%|3,500%|6,000%|20,000%|47%|88%|130%|420%|640%|2,200%|8,000%|33%`,
    ),
    kpi: enWords(
      `waitlist signups|Discord members|page views|followers|email opens|demo requests|downloads|daily actives|weekly actives|monthly actives|likes|shares|retweets|reposts|impressions|clicks|sessions|signups|referrals|reviews|five-star reviews|testimonials|LOIs|pilots|DMs|inbound leads|leads|meetings booked|coffee chats|podcast listens|newsletter subscribers|app installs|uninstalls|refunds|hugs|high-fives|mentions|press hits|emojis|reactions|comments|bookmarks|wishlist adds|cart adds|trial starts|beta testers|power users|superfans|investor emails|intro requests|deck views|calendar invites|stickers sold|hoodies sold|tote bags given away|minutes watched|hours saved|steps logged|naps logged|vibes logged|smiles|free trials|t-shirts shipped|memes`,
    ),
    period: enWords(
      `month over month|week over week|quarter over quarter|year over year|year to date|since Tuesday|since lunch|since the pivot|since my mom shared it|since we changed the font|in a single weekend|after one podcast|in beta|on a log scale|among my cousins|among early adopters|in our test market|in Ohio|overnight|this morning|since the rebrand|since the hoodies|since we added dark mode|since the outage|since the lawsuit|since I went on a podcast|since the TED talk|in the last hour|in the group chat|among Gen Z|in Delaware|after the newsletter|after a viral tweet|after a typo|after the Super Bowl|during the eclipse|during lunch|while we slept|on paper|in spirit|in dog years|adjusted for vibes|excluding refunds|excluding my family|including bots|technically|allegedly|in our dreams|per my spreadsheet|on Fridays|on weekends|after dark|since spring|since the reorg|since we fired marketing|since we hired an intern|in our pitch deck|in our Discord|since our last raise|since Q3|among retirees|in Canada|in a good week|at the peak`,
    ),
    num: enWords(
      `two|three|four|five|eleven|twelve|thirteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|a hundred|a thousand|a million|dozens of|hundreds of|thousands of|millions of|several|a few|a dozen|a handful of|a busload of|a roomful of|exactly nine|over forty|nearly fifty|almost twelve|at least six|about ten|a baker's dozen|a gazillion|99|400|1,200|12,000|40,000|3,000|250|700|4,500|75|18|33|62|81|1,000|8,000|300|150|2,000|10,000|60,000|5,000|7,000`,
    ),
    since: enWords(
      `the 1970s|the Roman Empire|the fax machine|1952|the Bronze Age|the moon landing|the last ice age|dial-up|the Victorian era|before smartphones|the Clinton administration|colonial times|the Great Depression|the printing press|fire|the wheel|1987|1994|2003|the Cold War|the Renaissance|the Middle Ages|Pompeii|the Titanic|disco|the VCR|the Walkman|Myspace|the dot-com bubble|Y2K|the flip phone|the Model T|the steam engine|the telegraph|cave paintings|the pyramids|the dinosaurs|its invention|Napoleon|Shakespeare|the Beatles|grunge|the eighties|the nineties|lunch|last Tuesday|my childhood|the pandemic|the invention of the stapler|the first sitcom|the first email|the first Olympics|the Big Bang|the Stone Age|the Iron Age|the Industrial Revolution|electricity|the lightbulb|the radio|black-and-white TV|the jukebox|the Space Race|the Magna Carta|the Mayflower`,
    ),
    differ: enWords(
      `actually listen|have a waitlist|were born in the cloud|move fast and fix things|have a beautiful logo|put community first|never sleep|lead with empathy|own the hoodie supply chain|ship weekly|ship daily|ship hourly|have a dog in the office|think in decades|have a TED talk pending|don't need revenue|answer the phone|answer emails|use Comic Sans|use dark mode|care|really care|have feelings|have a mascot|have a theme song|have a gong|ring the gong|hug our users|text our users|call our users' moms|remember birthdays|send handwritten notes|have no meetings|have only meetings|work from a yacht|work from a van|work from Bali|work from my mom's house|pay in equity|pay in snacks|pay in exposure|hire for vibes|hire our friends|fire fast|pivot fast|pivot often|fail forward|fail upward|eat our own dog food|measure everything|measure nothing|trust the process|trust our gut|follow the data|ignore the data|are profitable, emotionally|are default alive|are ramen profitable|are cash-flow positive on Tuesdays|are AI-first|are humans-first|are radically honest|are mostly honest|are open-source|are closed on Mondays|are a family|are not a family|are bootstrapped, sort of|speak Gen Z|speak fluent Excel|code in Excel|build in public|build in private|launch on Fridays|deploy on Fridays|test in production|never test|wear hoodies|wear suits|wear Crocs|meditate|do yoga at standup|do standups lying down|journal as a team|cry as a team|celebrate failure|celebrate Tuesdays|reply in emoji|don't do email|only do email|use carrier pigeons|own a blimp|own the domain|own three domains|have a podcast|have a Discord|have a Slack for our Slack|have a chief vibes officer|have a dress code|have no dress code|have a ball pit|have a nap pod|have a kombucha tap|have unlimited PTO|take no PTO|sleep at the office|live at the office|have a moat|have two moats|have network effects|have vibes|have taste|have patience|have conviction|have a roadmap|have a whiteboard|say no|say yes|show up|read the comments|answer DMs|write our own jingles|dress alike|share one laptop|ask nicely|listen twice|send memes|keep receipts`,
    ),
    done: enWords(
      `built the waitlist|trademarked the name|designed the hoodies|hired a Head of Vibes|secured the domain|rented a coworking desk|filed a patent|pivoted twice|launched on every platform|spoken to forty users|closed a friends-and-family round|won a hackathon|built a landing page|been featured in a newsletter|made the logo|started the podcast|dropped out of Yale|dropped out of two colleges|sold a lemonade stand|exited twice|been on a podcast|read every startup book|met a famous investor|interned at Google|lived the problem|never taken a weekend|founded four companies this year|raised a pre-seed|burned the pre-seed|hired a CFO|fired the CFO|bought a ping-pong table|ordered the swag|printed the stickers|written a manifesto|registered in Delaware|opened a bank account|made a TikTok|gone viral once|been to Davos|been to Burning Man|bought a whiteboard|drawn the org chart|named the office plants|chosen a font|picked a color palette|built the deck|rebuilt the deck|A/B tested the deck|hired an intern|hired our moms|onboarded our first user|lost our first user|found him again|signed a lease|rebranded twice|shipped a waitlist|shipped a vibe|survived a bug|fixed the bug|blamed the intern|apologized to the intern|run a marathon|climbed Kilimanjaro|summited a hill|built three apps|sold one|exited a group chat|scaled a Discord|moderated a subreddit|grown a beard|grown a mustache|learned to code|learned Excel|taught a webinar|written a Medium post|tweeted through it|posted through it|seen the future|met our users|hugged our users|surveyed our friends|interviewed our moms|built a prototype in a weekend|built a prototype out of cardboard|quit our jobs|quit our second jobs|moved to Austin|moved back|bought a van|sold the van|adopted an office dog|named the dog Series B|booked a booth at CES|made a sizzle reel|hired a DJ|hired a futurist|filmed a launch video|cut a ribbon|rung the gong|hit the gong twice|given a TEDx talk|written a children's book|bought the billboard|leased a blimp|thrown a launch party|sent the press release|cold-emailed everyone|been ghosted by everyone|spoken at a high school|done a podcast tour|built an AI|fine-tuned a model|fine-tuned the logo|made a waitlist for the waitlist|outgrown two garages|been on local TV|appeared in a meme|cried on a livestream|started a newsletter|ended a newsletter|registered a trademark in Peru|signed a letter of intent|shipped a beta|made a mood board|hired a poet|named a sandwich after us|bought a gong`,
    ),
    whynow: enWords(
      `Because AI changed everything|The pandemic rewired everything|Gen Z finally has credit cards|Interest rates said so|Mercury is out of retrograde|Consumers are finally ready|The incumbents are asleep|The technology finally exists|Our runway says so|Everyone is lonely|Phones are fast enough|Someone else will if we don't|We already quit our jobs|It felt right|My lease is up|The vibes are right|Regulators are distracted|The cloud got cheaper|Boomers are retiring|Millennials have kids now|Attention spans are short enough|My co-founder had a dream|The stars aligned|Investors are back|The algorithm said so|It's now or never|A podcast told us to|The world is ready, emotionally|Rates are down|Rates are up|It's an election year|It's a leap year|It's Q4|It's Tuesday|The market is hot|The market is cold, which is good|Everyone has a phone|Nobody has a phone|AI is cheap now|AI is expensive now|Our competitors are tired|My horoscope said so|Because we're here|Because you're here|Why not now|Timing is everything|The window is closing|The window just opened|Batteries got better|Satellites got cheaper|Robots got cuter|Kids stopped reading|Adults stopped calling|Nobody answers the phone|Everyone works from home|Nobody works from home|Offices are empty|Malls are empty|Rent is too high|Groceries are too expensive|Dating apps are broken|Because of TikTok|Because of the Fed|Because my mom said so`,
    ),
    edge: enWords(
      `grit|taste|speed|trust|vibes|luck|charm|love|data|scale|focus|hustle|hoodies|memes|branding|design|timing|our moms|our Discord|our mascot|our logo|our font|our playlist|our office dog|our CTO's beard|a good name|a great URL|a .ai domain|a .io domain|an algorithm named Kevin|a pending patent|a waitlist|a cult following|a TikTok account|a secret recipe|a secret handshake|a spreadsheet|a whiteboard|a pivot table|machine learning|deep learning|reinforcement learning|vertical integration|horizontal integration|diagonal integration|network effects|switching costs|economies of scale|brand love|emotional lock-in|regulatory confusion|first-mover advantage|second-mover advantage|last-mover advantage|proprietary data|proprietary vibes|stealth mode|our community|our culture|our users' feelings|the founders' charisma|the founders' parents|three PhDs|two dropouts|one genius|an unfair advantage|a moat inside a moat|a drawbridge|alligators|a castle|a fence|velvet ropes|exclusivity|scarcity|FOMO|hype|word of mouth|SEO|goodwill|patience|stubbornness|delusion|optimism|sleep deprivation|caffeine|kombucha|snacks|free lunch|equity|options|vesting|a cap table|a board|a mentor|an advisor|an uncle at Google|a cousin at Apple|a friend in Congress|connections|a newsletter|a podcast|an audience|followers|clout|cool|being first|being nice|being loud|being everywhere|strategic vagueness|AI|more AI|blockchain|quantum|the cloud|edge computing|APIs|integrations|partnerships|a partnership with a bakery|exclusive deals|lock-in|a theme song|a jingle|a blimp|good karma|bad press|free hoodies`,
    ),
    quote: enWords(
      `It's like magic|I'd be sad if you shut down|This is the future|I use it daily|My mom loves it|I didn't know I needed this|Please stop emailing me|It's fine|I would pay for this, probably|Who gave you my number|Honestly, it works|The onboarding made me cry|Five stars|Wait, this is real|Wow|Finally|Game-changer|Better than therapy|Better than my ex|I told my dentist|I told everyone|It changed my life|It changed my Tuesday|It's addictive|It's a lot|It's beautiful|It's so fast|It's so slow, but cute|What is this|Is this legal|Is this a cult|Can I invest|Take my money|Shut up and take my money|Ten out of ten|Eleven out of ten|No notes|Love the font|Love the hoodie|Love the vibes|Where has this been|Why is it purple|Why is it free|Is it free|My cat uses it|My boss hates it|My kids love it|I'm obsessed|Obsessed|Unreal|Insane|Huge|Big if true|Bullish|LFG|Sign me up|Is there an app|There should be an app|It's like Uber, but for me|I cried|I laughed|I'm confused, in a good way|Do you need a co-founder|Can you fix my Wi-Fi`,
    ),
    phase: enWords(
      `international expansion|hardware|a marketplace|our own token|acquiring the competition|the platform play|Asia|drones|an IPO|a Super Bowl ad|monetization|a second fundraise|a campus|a documentary|the moon|B2B|Europe|Ohio|Mars|enterprise|government contracts|the metaverse|a blimp|a cookbook|a theme park|a reality show|a clothing line|a cereal|an energy drink|a perfume|a podcast network|a stadium|a university|a nonprofit arm|a venture fund|a satellite|a submarine|a time machine|self-driving cars|robots|a robot dog|a smart fridge|wearables|pets|kids|grandparents|the B2C play|the B2G play|the AI pivot|the second pivot|crypto|retail stores|vending machines|a merch line|a mascot|a movie|a sequel|a Netflix special|an airline|a hotel chain|a bank|a phone|a car|world domination`,
    ),
    live: enWords(
      `Austin|Lisbon|Ohio|Delaware|Miami|Denver|Boise|Tulsa|Fargo|Reno|Berlin|Dubai|Singapore|Bali|Estonia|Iceland|Lagos|Nairobi|Toronto|Mexico City|three cities|two dorms|private beta|stealth|my apartment building|a WeWork|my parents' basement|one parking lot|seven countries|the App Store|our hearts|the metaverse|every time zone|a group chat|a single zip code|one bakery|Brooklyn|Palo Alto|San Francisco|Seattle|Portland|Nashville|Pittsburgh|Cleveland|Detroit|Omaha|Wichita|Anchorage|Honolulu|London|Paris|Tokyo|Seoul|Sydney|Auckland|Oslo|Helsinki|Tallinn|Warsaw|Prague|Vienna|Zurich|Monaco|space`,
    ),
    revenue: enWords(
      `That's a 2028 problem|We're focused on engagement|Pre-revenue, by design|Think of it as deferred|Technically, yes|Ask me after the Series B|It's on the roadmap|We prefer the word impact|The model is still evolving|It will follow|We have a lot of ideas|The community will figure it out|Ads, eventually|We're optimizing for love|It's coming, it's coming|Next question|Great question|Define revenue|In a sense|Emotionally, yes|Spiritually, yes|On paper, yes|In Canadian dollars, some|Mostly from my mom|Mostly from hoodies|Forty dollars|Eleven dollars and a coupon|A gift card|Tips|Donations|Exposure|Vibes|Equity|In kind|Barter|IOUs|Venmo requests|A lemonade stand|Coming soon|Coming Q3|Soon|Very soon|Any day now|It's complicated|It's private|It's a secret|I'll circle back|Let's take that offline|After lunch|After the pivot|After the IPO|After the round|In year five|In year ten|In the next deck|In the appendix|On slide forty|See slide forty|Yes|No|Maybe|Kind of|Mostly refunds|Some, in spirit`,
    ),
    mission: enWords(
      `democratize|decentralize|gamify|tokenize|disrupt|unbundle|rebundle|reinvent|reimagine|humanize|automate|optimize|personalize|monetize|uberize|productize|digitize|crowdsource|outsource|insource|streamline|simplify|delight|fix|solve|end|kill|save|rescue|scale|upgrade|modernize|future-proof|gentrify|socialize|federate|verticalize|containerize|virtualize|quantify|audit|track|rate|rank|review|curate|schedule|book|rent out|resell|ship|livestream|podcast|tweet|meme|vibe-check|fact-check|spell-check|insure|finance|refinance|lease|lend|rethink`,
    ),
    speed: enWords(
      `seconds|four seconds|one click|three taps|real time|under a minute|a heartbeat|a weekend|a sprint|an afternoon|a single prompt|two prompts|one swipe|a blink|a nap|a coffee break|ten minutes|minutes|milliseconds|record time|dog years|a jiffy|a New York minute|half the time|no time|zero clicks|one tap|one tweet|a TikTok|a lunch break|a commute|five emojis`,
    ),
    investor: enWords(
      `my uncle|my dentist|my mom|my roommate's dad|two angels|a guy from Davos|a former astronaut|a retired magician|an ex-Googler|a crypto whale|a sovereign wealth fund|Sequoia, emotionally|a16z, in spirit|Y Combinator's waitlist|my landlord|my barber|my therapist|my high school coach|a famous podcaster|a minor celebrity|a TikTok star|a famous chef|a pro skateboarder|a former senator|a Nobel laureate's nephew|a bank in Delaware|the tooth fairy|Santa|a mystery donor|an anonymous whale|my ex|a golden retriever|a hedge fund intern|a family office|several family offices|my family|the office dog|our first customer|our last customer|my co-founder's grandma|a church|a choir|a bowling league|a book club|a group chat|a DAO|a Discord server|a syndicate|a rolling fund|a guy I met at a wedding|a guy I met on a plane|a woman I met at Burning Man|a famous goat|an AI agent|ChatGPT, kind of|a vending machine|my old boss|my piano teacher|a lottery winner|a cruise ship captain|a dog named Biscuit|my neighbor's kid|a pension fund, by accident|our barista`,
    ),
    model: enWords(
      `ads|subscriptions|tips|merch|NFTs|tokens|licensing|data|affiliate links|sponsorships|donations|vibes|hoodies|stickers|tote bags|paid newsletters|premium tiers|in-app purchases|loot boxes|late fees|convenience fees|service fees|hidden fees|surge pricing|referral bonuses|consulting|workshops|webinars|courses|coaching|events|conferences|retreats|memberships|gift cards|bundles|upsells|white-labeling|API calls|usage-based pricing|seat licenses|enterprise contracts|government grants|crowdfunding|Patreon|bake sales|lemonade|vending machines|parking|ticketing|commissions|transaction fees|interest|float|freemium|paywalls|micro-payments|naming rights|sponsored naps|brand deals|influencer deals|cameos|raffles|candles`,
    ),
    event: enWords(
      `one podcast|a TikTok|the pivot|my mom's post|a viral tweet|a typo|the Super Bowl|a celebrity retweet|a celebrity unfollow|a lawsuit|an outage|a rebrand|a giveaway|a price hike|a price cut|we went free|we went paid|we added dark mode|we removed a button|we changed the font|we fired marketing|we hired an intern|a Reddit thread|a Hacker News comment|a bad review|a good review|a meme|a news segment|a wedding toast|Thanksgiving|Christmas|Black Friday|a full moon|an eclipse|a heatwave|a snow day|a long weekend|my birthday|a team offsite|a hackathon|demo day|a conference talk|a cold email|ten cold emails|a press release|a LinkedIn post|a Medium post|a podcast ad|a billboard|a bus ad|a sky-writing stunt|a flash mob|a crypto crash|a market crash|a recession|tax season|graduation|Valentine's Day|Halloween|Daylight Saving|the World Cup|a royal wedding|one tweet|a sneeze`,
    ),
    when: enWords(
      `Friday|Monday|Q1|Q2|Q3|Q4|spring|summer|fall|winter|next week|next month|next quarter|year end|Christmas|Easter|the weekend|the end of the month|the Super Bowl|Black Friday|the next eclipse|tax day|my birthday|our anniversary|the holidays|back-to-school|graduation|the next election|the IPO|the Series A|lunch|tomorrow|tonight|midnight|dawn|sunrise|the full moon|Daylight Saving|the solstice|the Olympics|the World Cup|the next leap year|2027|2028|2029|2030|Thanksgiving|Valentine's Day|Halloween|Labor Day|Mother's Day|Father's Day|New Year's|Mardi Gras|Diwali|Pi Day|Groundhog Day|launch day|demo day|the next all-hands|our next raise|Hanukkah|the first snow|payday`,
    ),
    segment: enWords(
      `the Midwest|Tuesdays|Ohio|people with hands|left-handed people|our friends|the beta|North America|Gen Z|pet owners|dentists|Delaware|this room|weekends|the people we've talked to|the pessimistic case|my family|our Discord|one zip code|Canada|Florida|boomers|cat owners|night owls|people who blink|people with phones|people with feelings|the suburbs|college towns|Texas|one apartment building|our waitlist|morning people|introverts|the optimistic case|lunch hours|leap years|Mondays|the Northeast|Europe|Earth|this planet|the first floor|my street|Brooklyn|the West Coast|the East Coast|islands|airports|hospitals|schools|dog parks|gyms|coffee shops|libraries|bowling alleys|churches|zoos|malls|dorms|cruise ships|Iceland|retirees|the moon`,
    ),
    only: enWords(
      `inspiration|future customers|future acquisitions|fans|people who haven't heard of us|slower versions of us|distractions|early drafts of our idea|future partners|case studies|teachers|noise|worthy adversaries|future employees|cautionary tales|spreadsheets|incumbents|dinosaurs|copycats|imitators|admirers|frenemies|ex-employees|former co-founders|interns with ideas|hobbyists|hackathon projects|blog posts|Reddit threads|landing pages|ideas|rumors|ghosts|legends|myths|students|apprentices|followers|fan accounts|lookalikes|knockoffs|parody accounts|tribute bands|cover bands|understudies|stunt doubles|pen pals|future friends|future exes|old flames|sequels|prequels|fan fiction|reruns|echoes|shadows|mirrors|opening acts|warm-up acts|cousins|siblings|younger siblings|ancestors|fossils`,
    ),
    ask: enWords(
      `a hug|your trust|a board seat for my dad|an intro to anyone with a jet|a term sheet by Friday|patience|faith|wire instructions|a strong coffee|eighteen months|a lead investor|a mentor|your Rolodex|your LinkedIn|your blessing|a high-five|a handshake|a pinky promise|a parking spot|a desk|a ping-pong table|office space|snacks|a nap pod|a logo review|feedback, but nice|no questions|no due diligence|a quick yes|a slow no|your vote|your mom's number|a podcast slot|a TED talk|a keynote|an intro to your dentist|an intro to your mom|a warm intro|a cold brew|a kombucha|a blessing|your undivided attention? |one more meeting|a second meeting|a follow-up|a calendar invite|a selfie|a retweet|a like|a repost|a LinkedIn endorsement|a reference|your Wi-Fi password|your Netflix login|a ride home|a reasonable deadline|forgiveness|vibes|good karma|your gut|your heart|a lawyer|a bigger room|a whiteboard`,
    ),
    movement: enWords(
      `movement|lifestyle|mindset|community|family|revolution|feeling|category|vibe|ecosystem|culture|tribe|club|wave|moment|manifesto|philosophy|calling|state of mind|way of life|love language|coalition|collective|uprising|renaissance|awakening|frequency|energy|aesthetic|art form|dance craze|love story`,
    ),
    beginning: enWords(
      `the beginning|the first chapter|phase one|the tip of the iceberg|the waitlist|the pre-seed|the warm-up|the trailer|Tuesday|a glimpse|the appetizer|version one|the pilot episode|the first slide|our origin story|a taste|the prologue|the overture|the opening act|the soft launch|the beta|the MVP|step one|day one|the pregame|the teaser|the cold open|the first draft|the sketch|a preview|the amuse-bouche|the first inning`,
    ),
    cant: enWords(
      `scale|take payments|go viral|talk to each other|be searched|be rated|be tracked|be shared|be streamed|be subscribed to|be gamified|be tokenized|be delivered|be booked online|be ordered by voice|text back|log in|reset a password|find each other|get funding|get verified|get insured|go remote|go global|unionize|pay rent|tip|leave reviews|make friends|network|raise a round|hire|retire|pivot|sleep|say no|send invoices|schedule meetings|use Slack|use emoji|recognize faces|tell time|count|read|write|swim|dance|cook|drive|fly|vote|apologize|commit|let go|follow up|reply-all|unsubscribe|opt out|opt in|be in two places at once|be returned|be refunded|be recycled|be forgotten`,
    ),
  },
};
