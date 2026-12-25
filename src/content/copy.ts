import { copySchema, type Copy } from './schemas';

/**
 * Site and story copy for the demo brand (Tidwood). One short line per story beat; beat ids and
 * their scroll ranges live in STORY_LINES in src/story/timeline.ts.
 */
export const copy: Copy = copySchema.parse({
  source: 'demo',
  siteTitle: 'Tidwood: from the tree to your table',
  siteDescription:
    'Follow one piece of wood from a living tree to a finished table in Addis Ababa.',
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
    { beat: 'showroomWalk', text: 'Four rooms across Addis. Come and sit at one.' },
    { beat: 'cityClose', text: 'Every piece started as a tree. Come see where it ended up.' },
  ],
  orbitHint: 'Drag to look around',
  showroom: {
    visit: 'Visit this showroom',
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
    markers: 'Tidwood showrooms on the map',
    open: 'Show {name}',
    hours: 'Hours',
    directions: 'Get directions',
    call: 'Call',
    close: 'Close',
  },
  contact: {
    heading: 'Come and sit at one.',
    intro:
      'Write to us about a piece, a size or a wood, or just come by. Four rooms, one workshop.',
    name: 'Your name',
    email: 'Email',
    message: 'What are you looking for?',
    branch: 'Nearest showroom',
    anyBranch: 'Any of them',
    send: 'Send',
    sending: 'Sending…',
    sent: 'Thank you. This is a demo, so your message was not sent anywhere.',
    invalid: 'Please check the fields marked.',
    emailLabel: 'Email',
    phoneLabel: 'Phone',
    socialsLabel: 'Elsewhere',
    showrooms: 'Showrooms',
  },
});
