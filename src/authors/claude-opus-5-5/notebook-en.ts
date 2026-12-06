/** The microscopist's notebook, in English. Lists are one option per line. */

import type { Notebook } from './notebook.ts';

const list = (text: string) => text.split('\n').map((s) => s.trim()).filter(Boolean);

export const english: Notebook = {
  lang: 'en',
  block: 12,
  titles: [
    'Notes at the Microscope',
    'A Notebook of Small Glass',
    'What the Lamp Showed',
    'Night Slides',
    'Under the Blue Filter',
    'A Drop of Sea Water',
    'The Glass Houses',
    'Specimens Without Names',
  ],
  prefaces: [
    'These are the notes from the nights I could not sleep. The lamp is the old brass one, and the filter is a disc of blue glass I cut myself. Every shell here is smaller than anything I could hold, and every one was alive once.',
    'I have kept this notebook for years. Most nights there is nothing to see. On the nights there is, I write it down before the light changes.',
    'A drop of water holds more than you would think. I put it under the cover glass, turn up the lamp, and wait for my eyes to forget the room.',
    'Diatoms build their houses out of glass. By the time they reach me they are gone, but the houses keep. These are the ones I found.',
    'The rule is simple: one shell to a page, written down as it was, with nothing added. The light does the rest.',
    'The house is asleep. The microscope is warm from the lamp. I have a jar of water and the whole night.',
    'My eyes are not what they were, so I write things down while they are still bright. Here is what the light showed me.',
    'I do not know the names of most of them. I know where the water came from, and when, and what they looked like in the blue. That will have to do.',
  ],
  closings: [
    'Here the pages run out. The slides are in the cedar box, wrapped in the blue cloth, in the order I found them.',
    'That is all of them. I turned the lamp down and sat a while in the dark, which was not quite dark.',
    'I will go back to the harbour when the weather turns. There is always more water, and there is always more in it.',
    'The jar is empty now. I rinsed it and set it on the sill to dry, upside down, the way my father did.',
    'Enough for one notebook. My hand is tired and the birds have started.',
    'I counted them all again before bed. None of them had moved, which is the point of glass.',
    'If anyone reads this, I hope they look for themselves. A lamp, a drop of water, a little patience.',
    'The last slide is still on the stage. I will leave it there tonight, with the lamp off, and let it rest in the dark it came from.',
  ],
  heading: (n) => `No. ${n}.`,
  opening: [
    'From {source}, {hour}.',
    'Water from {source}, {hour}.',
    'A drop taken from {source}, {hour}.',
    'Out of {source}, {hour}.',
    'The sample is from {source}, {hour}.',
    'Still working through {source}, {hour}.',
    'Back to {source}, {hour}.',
    'Something from {source}, {hour}.',
  ],
  form: [
    'On the slide, {shape}, {size}, {trait}.',
    'There is {shape} here, {size}, {trait}.',
    'In the middle of the field lies {shape}, {trait}.',
    'I find {shape}, {size}, {trait}.',
    'Tonight it is {shape}, {size}.',
    'Drifting into view, {shape}, {trait}.',
    'Under the low power, {shape}, {size}, {trait}.',
    'First I see {shape}, {size}.',
  ],
  cycle: [
    [
      'In the {light} it burns {glow}, {shade}.',
      'Against the {light} it shows {glow}, {shade}.',
      'The {light} turns it {glow}.',
      'Lit from below, it is {glow}, {shade}.',
      'Where the {light} touches it, the glass goes {glow}.',
      'With the filter in, it glows {glow}, {shade}.',
      'Its edges catch the {light} and come back {glow}.',
      'Seen against the {light}, it is {glow}, {shade}.',
    ],
    [
      'I count {count} {rows}, {run}.',
      'There are {count} {rows}, {run}, {end}.',
      'Across its face run {count} {rows}, {run}.',
      'The {rows} number {count}, {run}.',
      'By my count, {count} {rows}, {run}.',
      'Near the edge I make out {count} {rows}, {run}, {end}.',
      'It carries {count} {rows}, {run}, {end}.',
      'Under the high power, {count} {rows}, {run}.',
    ],
    [
      'It looks like {like}.',
      'It reminds me of {like}.',
      'I keep thinking of {like}.',
      'My mother would have called it {like}.',
      'It could be {like}.',
      'Half asleep, I took it for {like}.',
      'In another life it was {like}.',
      'Seen quickly, it is {like}.',
    ],
    [
      'When I {touch}, it {answer}.',
      'I {touch}; it {answer}.',
      'Each time I {touch}, it {answer}.',
      'If I {touch}, it {answer}.',
      'As soon as I {touch}, it {answer}.',
      'Once I {touch}, it {answer}.',
      'Whenever I {touch}, it {answer}.',
      'Even when I {touch}, it {answer}.',
    ],
    [
      'I do not know its name; I have been calling it {nick}.',
      'It was alive {ago}, and it is still exact.',
      'Somewhere there must be {many} like it, and none the same.',
      'I think it built this house {how}.',
      'It made no sound when it died, and has made none since.',
      'I wonder what it {wonder}.',
      'There is no hurry in it anywhere.',
      'I would like to tell someone, {but}.',
      'All that care, for a thing {size}.',
      'Perhaps {perhaps}.',
      'If I could keep only one, it would be this.',
      'It asks nothing of me but attention.',
      'On the label I wrote {nick}, and the date.',
      'The house is quiet; only the lamp ticks.',
      'I stay with it {while}.',
      'Nobody else is awake to see it.',
    ],
    [
      'Outside, {outside}.',
      'Somewhere in the house, {house}.',
      'The lamp {lamp}.',
      'Down at the harbour, {harbour}.',
      'Beyond the window, {outside}.',
      'In the next room, {house}.',
      'On the table beside me, {table}.',
      'Far off, {far}.',
    ],
  ],
  last: [
    'I wrote down what I could and let the lamp cool.',
    'I left it there for the morning.',
    'Then the water dried at the edge of the cover glass, and that was that.',
    'I labelled the slide and put it with the others.',
    'The kettle had gone cold by then.',
    'I turned the lamp down and sat for a while in the dark.',
    'When I looked up, the window had gone grey.',
    'I set it in the box beside the last one.',
  ],
  words: {
    source: list(`
      the harbour jar
      the rain barrel by the shed
      a scraping off the pier
      the ditch behind the church
      the pond at the edge of the wood
      a bowl of melted snow
      the bottom of the well bucket
      the moss on the north wall
      a stone lifted from the river
      the salt marsh at low tide
      the fountain in the square
      a cup of open sea
      the gutter after the storm
      the trough in the lower field
      a jar of estuary mud
      the tide pool below the steps
      the lily pond in the park
      a flooded wheel rut
      the stream under the footbridge
      the bark of the old willow
      the vase of dead tulips
      a puddle on the quay
      the water butt by the greenhouse
      the canal lock
      the rock pool past the lighthouse
      the reservoir overflow
      a ladle of the mill race
      the fish tank in the hall
      the birdbath
      the bilge of the rowing boat
      the spring above the village
      the frozen edge of the lake
      the sand under the jetty
      the green film on the cistern
      a shell washed up on the shingle
      the peat bog on the moor
      the ferry crossing
      the drain in the courtyard
      the slipway at the boatyard
      a sample sent by post
      the flowerpot saucer
      the mud of the duck pond
      the brine of the herring barrels
      the eel trap
      the ice that formed on the bucket
      the weir
      the seaweed on the breakwater
      the river after the flood
      the cattle pond
      the fen behind the station
      the dew on the cabbage leaves
      the old quarry pool
      the anchor chain
      the hollow of a tree stump
      the paddling pool next door
      the inlet where the herons stand
      a bottle brought back by the tide
      the dock at the end of the road
      the snowmelt on the roof
      the oyster beds
      the boathouse steps
      the channel at the mouth of the bay
      the marsh where the curlews call
      the kitchen sink, by accident
    `),
    hour: list(`
      a little after two
      near midnight
      before the birds
      in the last hour of dark
      while the kettle cooled
      on a night of wind
      on the first cold night
      with the window open
      long after the house was asleep
      just before dawn
      under a full moon
      during the rain
      at a quarter to four
      late on a Sunday
      in the blue hour
      after the last train
      with snow coming
      on a still night
      when the clock struck one
      on a night without stars
      after a long day
      in the small hours
      with the fire low
      during a thunderstorm
      on the shortest night
      on a foggy night
      when the tide was out
      with the radio murmuring
      before I went to bed
      an hour before light
      on a warm night in June
      while the street was quiet
    `),
    shape: list(`
      a disc
      a small boat
      a needle
      a star of glass
      a triangle with soft corners
      a spindle
      a wheel
      a lozenge
      an oval
      a coin
      a shield
      a long reed
      a crescent
      a ladder
      a fan
      a lens
      a pillbox
      a little drum
      a square with dimpled sides
      a ribbon of cells
      a comb
      a cushion
      a seed
      a feather
      a violin
      a keel
      a barrel
      a sieve
      a button
      a raft
      a pebble
      a hairpin
    `),
    size: list(`
      smaller than a grain of salt
      no wider than an eyelash
      the size of a full stop
      about the width of a hair
      smaller than the dot on this i
      too small to cast a shadow
      no bigger than a speck of pollen
      half the width of a thread
      fine enough to slip through silk
      the width of a cobweb strand
      less than a tenth of a millimetre
      small enough to ride a raindrop
      smaller than a mote in a sunbeam
      no heavier than a breath
      a little larger than its neighbours
      so small it seems to be all edge
    `),
    trait: list(`
      its rim beaded all the way round
      split down the middle by a seam
      ribbed like the underside of a leaf
      its ends drawn out to fine points
      with a clear window at the centre
      its edge crimped like a pie crust
      pitted all over with tiny wells
      with a single bright eye near the rim
      its two halves fitted like a pillbox
      with spokes running out from the hub
      its surface crossed by fine lines
      with knobs at both ends
      its sides gently waisted
      with a twist along its length
      its pores set in rows like stitches
      with a keel along one side
      its centre raised like a boss
      with a ring of spines
      its pattern finer than I can count
      with three soft horns
      its lines fanning out from the middle
      with a pale band across its waist
      its glass thicker at the edges
      with a seam that stops short of the middle
      its face divided into slices
      with a frill of glass around it
      its outline perfectly even
      with one end broader than the other
      its markings arranged in a spiral
      with a scatter of dots at the centre
      its walls so thin they shimmer
      with a dark knot at its heart
    `),
    light: list(`
      blue
      deep blue
      indigo
      green field
      violet
      sea-green
      lamplight
      cobalt
      dark field
      red light
      teal
      midnight blue
      slate grey
      wine-dark field
      moss-green field
      inky blue
    `),
    glow: list(`
      amber
      pale gold
      the colour of honey
      rose
      a soft coral
      the yellow of old ivory
      pale green
      silver
      white as frost
      the pink of a shell
      copper
      lemon
      the gold of late afternoon
      a faint violet
      cream
      peach
      the green of young barley
      almost white
      the colour of weak tea
      sea-glass green
      a warm orange
      pearl
      candle yellow
      the red of a coal
      straw
      apricot
      the grey of moth wings
      lilac
      brass
      jade
      the blue of a gas flame
      ash-pale
    `),
    shade: list(`
      darker toward the middle
      brightest at the rim
      as if lit from inside
      fading at the ends
      with a white line along every edge
      deepening where the glass is thick
      clear as water in the gaps
      flickering when I breathe
      steady as a candle
      brighter on one side
      paler than its neighbours
      like a coal under ash
      as if it had kept some daylight
      barely there at all
      the same all over
      glinting where the ribs cross
    `),
    count: list(`
      eleven
      twelve
      thirteen
      fourteen
      fifteen
      sixteen
      seventeen
      eighteen
      nineteen
      twenty-one
      twenty-two
      twenty-three
      twenty-four
      twenty-five
      twenty-six
      twenty-seven
      twenty-eight
      twenty-nine
      thirty-one
      thirty-two
      thirty-three
      thirty-four
      thirty-five
      thirty-six
      thirty-seven
      thirty-eight
      thirty-nine
      forty-one
      forty-two
      forty-three
      forty-four
      forty-five
      forty-six
      forty-seven
      forty-eight
      forty-nine
      fifty-one
      fifty-two
      fifty-three
      fifty-four
      fifty-five
      fifty-six
      fifty-seven
      fifty-eight
      fifty-nine
      sixty-one
      sixty-two
      sixty-three
      sixty-four
      sixty-five
      sixty-six
      sixty-seven
      sixty-eight
      sixty-nine
      seventy-one
      seventy-two
      seventy-three
      seventy-four
      seventy-five
      seventy-six
      seventy-seven
      seventy-eight
      seventy-nine
      eighty-one
    `),
    rows: list(`
      rows of pores
      ribs
      rays
      lines of beads
      furrows
      spokes
      rows of dots
      fine striae
      chambers
      ridges
      threads of light
      little windows
      pleats
      grooves
      stitches of glass
      rings
    `),
    run: list(`
      running in from the edge
      laid side by side like piano keys
      curving gently toward the ends
      radiating from the centre
      each one exactly like the last
      packed closer near the rim
      crossing one another at a slant
      set in pairs
      spaced as evenly as a ruler
      bending around the seam
      thinning as they go
      parted down the middle
      arranged like the seeds of a sunflower
      bowed outward at the waist
      broken here and there
      converging at the tips
    `),
    end: list(`
      and stopping short of the centre
      and leaving a clear pool in the middle
      and meeting at a seam
      and ending in a bright dot
      and fading before the tips
      and touching the rim
      and none of them touching
      and every one complete
      and one of them missing
      and all of them pointing home
      and smaller toward the middle
      and doubling near the edge
      and gathering at both ends
      and holding the light between them
      and never quite straight
      and closing like a hand
    `),
    like: list(`
      a rose window in a church under the sea
      a wheel from a toy clock
      the inside of a pomegranate
      a dandelion clock before the wind
      a boat carved from frost
      a fern frond pressed in a book
      a lace collar
      the iris of a cat
      a snowflake that decided to stay
      a lantern with all its panes lit
      the seed head of honesty
      a fishbone, very clean
      a shield for someone very small
      a city seen from a night flight
      the grille of an old radio
      a ripple caught and kept
      a beehive cut in half
      a compass rose
      a pressed flower made of glass
      the ribs of an umbrella
      a sand dollar
      the face of a sunflower
      an abacus
      a moth wing under frost
      a tiny harp
      a mill wheel
      the floor plan of a cathedral
      the bottom of a basket
      a jellyfish in a jar
      a pocket watch with no hands
      a bridge seen from below
      a ladder for an ant
      a leaf skeleton
      the sole of a dancing shoe
      a peppercorn split open
      a bicycle wheel, spinning
      a starfish asleep
      the back of a beetle
      a pierced tin lampshade
      the eye of a peacock feather
      a piece of honeycomb
      a frozen splash
      a maple seed on its way down
      a hand mirror
      a medal for patience
      the eye of a needle, looking back
      a quilted bedspread
      a bead of stained glass
      a pie with a lattice top
      half an orange
      a moon with its craters in rows
      a satellite dish for a mouse
      a birdcage
      the scales of a fish
      a woven mat
      the drum of a music box
      a tambourine for a wren
      a mandolin
      a house for a hermit crab
      a slice of agate
      an empty theatre, seen from the stage
      the frost on a car roof
      a kite caught in a tree
      a raindrop with bones
    `),
    touch: list(`
      turn the fine focus
      breathe on the glass
      tap the stage
      dim the lamp
      slide the filter across
      lean closer
      change to the high power
      close one eye
      nudge the slide
      open the diaphragm
      tilt the mirror
      move the lamp
      rest my hand on the table
      blink
      lift the cover glass a little
      wait long enough
      count again
      look away and back
      shift my chair
      rack the tube down
      turn the slide round
      swap the blue filter for green
      let my eyes go soft
      draw it
      warm my hands on the lamp
      say its name out loud
      hold my breath
      open the window
      wipe the eyepiece
      add a drop of water
      lower the condenser
      raise the condenser
    `),
    answer: list(`
      rises out of the blue and sinks back
      goes on being exactly itself
      trembles and is still
      turns a quarter turn, slowly
      loses its colour and finds it again
      seems to breathe
      sharpens until it hurts to look
      softens into a ghost of itself
      slides out of the field and comes back
      stays where it is, as it has for years
      shows a second pattern under the first
      throws a faint rainbow at its edge
      doubles, then is one again
      brightens like a coal
      does nothing at all, which I like
      shivers in the water
      lies down flat
      stands on its edge for a moment
      goes dark at the centre
      lets the light through its pores
      gives up nothing new
      settles a little deeper
      drifts toward the warmth
      keeps its secret
      looks back
      glints along every rib
      turns from gold to green
      becomes all outline
      shows a crack I had not seen
      steadies, like a held note
      dims as though it were tired
      flares at the rim
    `),
    nick: list(`
      the lantern
      the little clock
      the bishop
      the comet
      the moth
      the abbess
      the compass
      the sparrow
      the tin soldier
      the widow
      the minnow
      the old moon
      the crown
      the thimble
      the cartwheel
      the pilgrim
      the ferryman
      the button
      the parasol
      the shepherd
      the kite
      the cellist
      the beekeeper
      the snail
      the anchor
      the sleeper
      the orphan
      the keystone
      the lamplighter
      the quiet one
      the chandelier
      the seed
    `),
    ago: list(`
      before the town was built
      when this coast was under ice
      a few weeks ago, no more
      before anyone had a name for it
      the spring my grandfather was born
      before the church was finished
      last summer
      before the first lighthouse
      before the river changed course
      when the marsh was still a bay
      some thousands of years ago
      only last week, in the harbour
      before the railway came
      in some year nobody wrote down
      when the oaks on the hill were acorns
      before anyone blew glass by hand
    `),
    many: list(`
      a million
      ten thousand
      a thousand more
      a whole sea of them
      countless
      a great many
      hundreds more
      whole beaches of them
      millions
      cliffs full
      billions
      more than there are stars
      a teaspoonful
      a cloud of them
      a few
      dozens
    `),
    how: list(`
      one pore at a time
      without hurrying
      in the dark, by feel
      from the inside out
      out of nothing but sea
      the way frost writes on glass
      while it slept
      with no plan written anywhere
      over two slow days
      exactly as its mother did
      a little larger than the last
      in perfect silence
      by dividing itself in two
      from light and a little silica
      without ever seeing it
      for no one in particular
    `),
    wonder: list(`
      would make of me
      was doing when the water froze
      remembers, if anything
      sees, if it sees
      would think of this lamp
      did all those years
      ate
      dreamed of
      was called by its neighbours
      felt when the sun came up
      made of the tides
      knew about winter
      heard of the storm
      would say if it could
      kept in its centre
      wanted
    `),
    but: list(`
      but there is no one awake
      but it would sound like nothing
      but I would not know where to start
      but I think it prefers the quiet
      but the words are all too big
      but by morning it will feel like a dream
      but who would believe the colours
      but I only have this page
    `),
    perhaps: list(`
      it is still listening
      the sea misses it
      it never noticed it was small
      somebody else will find its twin
      it was the last of its kind in that pond
      I am the only one who will ever see it
      it is happier as glass
      it knows I am here
      that is enough
      small things are the oldest
      it was beautiful for no one
      the lamp is the first sun it has seen in years
      nothing is ever really lost
      it would rather have stayed in the dark
      it is dreaming
      I have it the wrong way up
    `),
    outside: list(`
      the wind has dropped
      it has started to rain
      a fox is crossing the lane
      the frost is coming down
      an owl keeps asking the same question
      the moon has moved two panes
      a car goes by and is gone
      the sea is turning over in its sleep
      the gate is knocking in the wind
      the snow has stopped
      a dog barks once
      the streetlamp flickers
      the stars are out over the roofs
      fog has filled the garden
      a ship sounds its horn
      nothing moves at all
    `),
    house: list(`
      a clock is ticking
      the pipes knock
      someone turns over in their sleep
      the cat jumps down from a chair
      a floorboard settles
      the fridge hums and stops
      a door eases shut on its own
      the stairs creak once
    `),
    lamp: list(`
      hums
      ticks as it warms
      throws my shadow up the wall
      has warmed the table
      makes a small room inside the room
      draws a moth to the glass
      flickers and steadies
      is the only light on the street
    `),
    harbour: list(`
      a bell buoy is ringing
      the boats knock together
      the tide is coming in
      a light is moving on the water
      the gulls are quiet for once
      the ropes creak
      someone is still awake on a trawler
      the water slaps the steps
    `),
    table: list(`
      my tea has gone cold
      the pencil has rolled to the edge
      the jar catches the lamplight
      my notes are in a pile
      a cover glass has cracked
      the box of slides lies open
      a drop of water is drying
      my glasses are folded on the page
    `),
    far: list(`
      a train goes over the bridge
      a church bell strikes the hour
      thunder walks along the hills
      a dog answers another dog
      the foghorn calls
      a car alarm stops
      someone laughs in the street
      the last bus turns for home
    `),
    while: list(`
      until the lamp ticks
      longer than I meant to
      until my eyes ache
      until the tea goes cold
      for a long time
      until the first bus goes by
      as long as it will let me
      until I forget the room
    `),
  },
};
