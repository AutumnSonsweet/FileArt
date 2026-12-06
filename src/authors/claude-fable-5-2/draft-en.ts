/**
 * The weaver's draft for the cloth, in English: the same loom and the same day as draft-zh.ts.
 * Short orders for the hands, and between them what she notices while they are busy. Shafts and
 * counts are written as figures, as drafts write them, and the first half of the patterns are
 * the draft's own shorthand, little but their words.
 */

import type { Grammar } from '../fileart/text/codec.ts';
import { enWords } from '../fileart/text/words.ts';

export const draftEn: Grammar = {
  lang: 'en',
  block: 26,
  // Leaner than this and the shorthand takes over: she would stop looking up from the loom.
  lean: 0.15,
  titles: ['Draft for {a} {color} {weave}', '{weave} in {color}', 'A Length of {color} {yarn}', 'Cloth Woven {time}'],
  intro: 'Dress the loom. The warp is on; follow the draft.',
  outros: [
    'Cut it from the loom and leave three inches of fringe.',
    'Done. Take the cloth down and hold it to the light.',
    'Stop here. The rest of the warp is for the next one.',
  ],
  sentences: [
    // Orders in the draft's own shorthand.
    'Sheds {n}-{n}-{n}, {color} {yarn}.',
    'Shed {n}: {color}.',
    'Shafts {n}, {n}, {n}; {color} {yarn}.',
    'Use {color} {yarn}.',
    'Now {color}.',
    'Ground {color}, pattern {color}.',
    'Next, {weave}.',
    'Tread {n}, {n}, {n}, {n}.',
    'Weft: {color} {yarn}.',
    'Warp: {color}, {c} ends.',
    'Order: {n}, {n}, {n}, {n}.',
    'Then {color}, {c} picks.',
    'And {color}, {c} more.',
    'Back to {color}.',
    'Edge in {color}.',
    'Stripe: {color}, {color}, {color}.',
    'Pair {color} with {color}.',
    'Float {c} over {n}.',
    'Repeat {c} times.',
    'Reverse at {n}.',
    'Keep {color} going.',
    'More {color}.',
    'Less {color}; more {color}.',
    'Try {color} {yarn}.',
    'Turn at shaft {n}.',
    'Up {n}, down {n}.',
    'Twice through {n} and {n}.',
    'Finish the {weave} in {color}.',
    'Border: {c} picks of {color}.',
    'Pattern weft, {color} {yarn}.',
    'Selvedge in {color} {yarn}.',
    'In {color}, {c} picks; in {color}, {c}.',
    // Orders said in full.
    'Lift {n} and {n}, throw {color} {yarn}, beat {force}.',
    'Treadle {n}, then {n}; {c} picks of {color}.',
    'Change to {color} and weave {weave} for {c} inches.',
    'Begin the {weave}: {color} for ground, {color} for pattern.',
    'Throw {c} picks of {color} {yarn}.',
    'Pass {color} over {n}, under {n}.',
    'Beat {force}, then {force}.',
    'Weave {weave} in {color} {yarn}.',
    'Join the {color} {yarn}; hide the tail at shaft {n}.',
    'Carry {color} on for {c} inches and stop.',
    'End the {color}; start {color} {yarn}.',
    'Let off {c} inches of warp and take up {c} turns.',
    'Slacken shaft {n}, tighten shaft {n}.',
    'Clear the shed: {c} ends are crossed at shaft {n}.',
    'Count {c} picks of {color}, {c} of {color}.',
    'Leave {c} picks unbeaten; beat the next {force}.',
    'Hold down {n}, pick up {n}, and lay in {color} {yarn}.',
    'Inlay {c} spots of {color} between the {color}.',
    'Wind {c} bobbins of {color} {yarn}.',
    'Roll the cloth {c} turns until the {weave} shows.',
    'Ply {color} with {color}.',
    'Soak the {color} {yarn} and dry it {time}.',
    'Dye {c} ounces of {yarn} {color}.',
    'Hang the {color} {yarn} out {time}.',
    'Measure: {c} feet and {c} inches so far.',
    'Cut the {color}, leaving {c} inches.',
    'Tie {c} knots and bury them in the {weave}.',
    'Go back and mend {c} picks of {color}.',
    'Drop shaft {n}; {color} covers {color}.',
    'Stop and check the {weave} against the draft.',
    'Unpick {c} rows and throw {color} again.',
    'Match the point of the {weave} to shaft {n}.',
    'Thread {n} up, {n} down, for {weave}.',
    'Sley {c} ends of {color} to the dent.',
    'Split the {color} into {c}; double the {color}.',
    'Raise {n} and send {color} {yarn} across.',
    'Double {color} with {color} for {c} picks.',
    'Skip {c} picks and let the warp show.',
    'Hem with {color} {yarn}, {c} stitches to the inch.',
    'Slow down at the {weave}; beat {force}.',
    // What she notices meanwhile.
    'Outside, {thing}; {time} the room is {calm}.',
    'This band looks like {scene}.',
    'On the cloth, {color} lies next to {color}.',
    'The warp is {ts}, the weft {ts}.',
    'The shuttle runs {ts}; the hands are {calm}.',
    'Under the noise of the loom, {thing}.',
    'Tea at the bench {time}.',
    'The sky {sky}; use {color}.',
    'Rain comes and the thread goes {ts}.',
    'Far off, {thing}; never mind.',
    'The cat sleeps on the {yarn}, {calm}.',
    'Today, {c} inches. Enough.',
    'Last night I dreamed of {scene}, so: {color}.',
    'My mother said {weave} wants {color}.',
    'By lamplight {color} is nearly {color}.',
    'From a distance, {scene}; close up, {weave}.',
    'A mistake: {color} where {color} should be. Leave it.',
    'No correction here; think of {scene}.',
    "Someone asks the price. {c} days' work.",
    'Spun {time}, this {yarn} is {ts}.',
    'The cloth wants {c} yards; the mind wants to be {calm}.',
    'Rest {c} minutes and listen to {thing}.',
    'If you hear {thing}, beat {force}.',
    'Another {c} picks and the {weave} closes.',
  ],
  words: {
    n: enWords('1|2|3|4|5|6|7|8'),
    c: enWords('2|3|4|5|6|7|8|9'),
    yarn: enWords('wool|linen|silk|cotton|hemp|ramie|mohair|alpaca|flax|jute|tow|yak|nettle|angora|cashmere|tussah'),
    force: enWords('gently|firmly|twice|once|lightly|hard|evenly|slowly|well|soft|fast|thrice|close|loose|square|true'),
    color: enWords(
      'madder|indigo|weld|walnut|ochre|saffron|cochineal|woad|lichen|logwood|sumac|henna|alder|birch|moss|slate|' +
        'cream|ivory|rust|amber|copper|bronze|pewter|charcoal|ink|soot|chalk|bone|sand|clay|brick|plum|' +
        'damson|sloe|heather|thistle|fern|sage|olive|juniper|pine|teal|azure|cobalt|navy|dusk|dawn|mist|' +
        'frost|pearl|rose|coral|poppy|garnet|russet|umber|sienna|tawny|honey|straw|wheat|barley|oat|peat|' +
        'red|blue|green|gold|grey|black|white|brown|tan|buff|fawn|dun|ecru|jade|lime|mint|' +
        'leaf|reed|rush|bark|ash|oak|elm|yew|fig|wine|ruby|sky|sea|foam|snow|milk|' +
        'bay|roan|dove|mole|fox|hare|stone|flint|iron|steel|lead|tin|brass|cherry|peach|lemon|' +
        'violet|lilac|mauve|iris|jet|onyx|opal|beet|bran|corn|rye|hay|hazel|holly|ivy|tar',
    ),
    weave: enWords(
      "tabby|twill|herringbone|goose-eye|bird's-eye|rosepath|monk's belt|honeycomb|huckaback|basket weave|diamond twill|broken twill|satin|overshot|summer and winter|waffle weave|" +
        'rep|crepe|leno|lace|damask|sateen|canvas|chevron|check|stripe|log cabin|crackle|dimity|point twill|shadow weave|double weave',
    ),
    time: enWords(
      'at dawn|at noon|at dusk|after dark|in rain|in frost|in snow|by lamplight|by moonlight|before breakfast|after supper|at first light|in high wind|on a clear day|at midsummer|at midwinter|' +
        'at night|in fog|in mist|in sun|in June|in May|in March|in April|at Easter|at Lammas|at harvest|in thaw|in a gale|at low tide|in spring|in autumn',
    ),
    thing: enWords(
      "rain|wind|a blackbird|a church bell|the river|a far train|the kettle|a neighbour's radio|footsteps|a dog|the clock|geese|a gate|thunder|a door|children|" +
        'bees|rooks|a wren|a cart|hail|the sea|a saw|an owl|a fox|hooves|a bell|the fire|a kite|sheep|a tap|a broom',
    ),
    scene: enWords(
      'a ploughed field|roof tiles|fish scales|a flight of geese|stone steps|frost on a window|river light|bracken|a dry-stone wall|wet slate|a starling flock|tide marks|birch bark|a hayfield|lamplight on snow|woodsmoke|' +
        'rain|surf|ash|reeds|shingle|a weir|a hedge|furrows|ripples|embers|lichen|stubble|a moor|thatch|cobbles|a net',
    ),
    sky: enWords('darkens|clears|turns grey|turns gold|goes white|lowers|opens|softens|dims|lifts|pales|reddens|thickens|breaks|closes|yellows'),
    ts: enWords('even|tight|slack|soft|strong|smooth|rough|fine|dry|damp|true|taut|limp|firm|thin|flat'),
    calm: enWords('quiet|slow|light|steady|warm|cool|empty|full|still|easy|sure|calm|idle|glad|clear|free'),
  },
};
