import { copySchema, type Copy } from './schemas';

/**
 * Site and story copy for Maika Furniture (client mode). One short line per story beat; beat ids
 * and their scroll ranges live in STORY_LINES in src/story/timeline.ts. The story lines are the
 * concept's own (kept as asked); the lines about how the wood is worked are claims for Maika to
 * approve before sign-off.
 */
export const copy: Copy = copySchema.parse({
  source: 'client',
  siteTitle: 'Maika Furniture: designed for comfort, built for life',
  siteDescription:
    'Follow one piece of wood from a living tree to a finished table, then walk into the Maika Furniture showroom.',
  demoLabel: 'Demo brand, concept by Rhizan Tech',
  skipStory: 'Skip the story',
  progressLabel: 'Story chapters',
  sound: { label: 'Sound', on: 'on', off: 'off' },
  storyLines: [
    { beat: 'forestIntro', text: 'Every table we make begins here, before morning.' },
    { beat: 'forestRings', text: 'This one stood here for a hundred years.' },
    { beat: 'grainTurn', text: 'Every ring is a year.' },
    { beat: 'workshopSaw', text: 'We cut slowly, and always with the grain.' },
    { beat: 'workshopJoin', text: 'Every joint is fitted before anything is glued.' },
    { beat: 'workshopOil', text: 'Oil brings the colour up from inside the wood.' },
    { beat: 'tableReveal', text: 'And then, one day, it is a table.' },
    { beat: 'showroomWalk', text: 'Room by room. Come and sit in one.' },
    { beat: 'cityClose', text: 'Every piece started as a tree. Come see where it ended up.' },
  ],
  orbitHint: 'Drag to look around',
  categories: {
    living: 'Sofas and armchairs',
    dining: 'Dining',
    kitchens: 'Kitchens',
    office: 'Office fit-outs',
    closets: 'Closets and storage',
    details: 'Details and accessories',
    workshop: 'How we make it',
  },
  showroom: {
    visit: 'Visit the showroom',
    themes: { dining: 'Dining room', living: 'Living room', bedroom: 'Bedroom', office: 'Study' },
    count: 'Room {n} of {total}',
  },
  inspect: {
    pieces: 'Pieces in this room',
    open: 'Look closer at the {name}',
    close: 'Close',
    wood: 'Wood',
    size: 'Size',
    finish: 'Finish',
    price: 'Price',
    availability: 'Availability',
    units: 'Units',
    seeIn: 'See it in {branch}',
    ask: 'Ask about this piece',
    askPrice: 'Ask for price',
    askSubject: 'About the {name}',
    hint: 'Drag to turn it',
  },
  diagram: {
    top: 'Top: three boards from one log',
    apron: 'Apron',
    joint: 'Mortise and tenon',
    leg: 'Leg',
  },
  city: {
    markers: 'Maika Furniture on the map',
    open: 'Show {name}',
    hours: 'Hours',
    directions: 'Get directions',
    call: 'Call',
    close: 'Close',
    mapRegion: 'Map of Addis Ababa with the Maika Furniture showrooms',
    mapHint: 'Drag to explore · pinch or Ctrl/⌘ + scroll to zoom',
  },
  contact: {
    heading: 'Come and sit at one.',
    intro: 'Write to us about a piece, a kitchen or a whole office, or come by the showroom.',
    name: 'Your name',
    email: 'Email',
    message: 'What are you looking for?',
    branch: 'Nearest showroom',
    anyBranch: 'Any of them',
    send: 'Send',
    sending: 'Sending…',
    sent: 'Thank you. This preview does not send messages yet.',
    invalid: 'Please check the fields marked.',
    emailLabel: 'Email',
    phoneLabel: 'Phone',
    socialsLabel: 'Elsewhere',
    showrooms: 'Visit us',
    about: 'About: {name}',
    askMessage: 'I would like to know more about {name}.',
  },
  nav: { label: 'Main', story: 'The story', pieces: 'Pieces', contact: 'Contact' },
  pieces: {
    title: 'Pieces',
    description:
      'Sofas, dining, kitchens, office fit-outs, wardrobes and details by Maika Furniture, Addis Ababa.',
    // From Maika's own logo and flyer (assets-src/maika, frames 22, 48 and 77).
    eyebrow: 'Furniture & Interior Design · Since 1987',
    heroLine: 'Designed for comfort, built for life.',
    heroSub: 'Where style meets quality and comfort becomes a lifestyle.',
    scrollCue: 'See the collections',
    // Lines below are copy for Maika to approve (like the story lines above).
    intro: 'Six kinds of work under one roof, from a single armchair to a whole office.',
    indexLabel: 'Collections',
    filterLabel: 'Collections',
    all: 'All',
    makesLabel: 'What we make',
    askAbout: 'Ask about {name}',
    // The photos are stock, chosen to match Maika's work: the page says so, every time.
    illustrative: 'Photos are illustrative. Maika’s own pieces are in the showroom.',
    closing: {
      line: 'Come and sit in one.',
      text: 'The photos here set the mood. The real pieces are in the showroom, waiting to be sat in.',
      cta: 'Write to us',
    },
    process: {
      heading: 'How we make it',
      steps: [
        { title: 'The tree', text: 'Every piece started as a tree.' },
        { title: 'The workshop', text: 'Cut, joined and fitted.' },
        { title: 'The room', text: 'Finished and set in place.' },
      ],
      link: 'Follow one piece from tree to table',
    },
    credits: {
      heading: 'Photo credits',
      line: '{author} on Unsplash',
      licence: 'Used under the Unsplash License.',
    },
    seeRoom: 'See the collection',
  },
  // Amharic accents, for Maika to check before sign-off (words only, no claims). The tibeb line
  // credits where the border ornament comes from.
  amharic: {
    welcome: 'እንኳን ደህና መጡ',
    city: 'አዲስ አበባ',
    chapters: {
      forest: 'ጫካ',
      grain: 'እንጨት',
      workshop: 'ዎርክሾፕ',
      tableReveal: 'ጠረጴዛ',
      showroom: 'ማሳያ ክፍል',
      city: 'ከተማ',
    },
    categories: {
      living: 'ሳሎን',
      dining: 'መመገቢያ',
      kitchens: 'ማዕድ ቤት',
      office: 'ቢሮ',
      closets: 'ቁም ሣጥን',
      details: 'ማስጌጫ',
      workshop: 'ዎርክሾፕ',
    },
    yearMark: 'ዓ.ም.',
    pattern: 'The border is drawn after ጥበብ (tibeb), the woven edge of Ethiopian cloth.',
  },
});
