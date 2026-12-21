// Everything the dashboard shows. Change the words and numbers here; the layout reads them.
// (All names are placeholders. Avatars are initials on a colour, no photos.)

export const USER = { name: 'Alex', initials: 'AL' };

// avatar colours, by initials
export const AVATARS = {
  AL: ['#ffb347', '#f2700f'], SA: ['#2dd4bf', '#0e9f8e'], MA: ['#6aa8ff', '#3b6dff'], JO: ['#34d399', '#0ea371'],
  PR: ['#c084fc', '#8b5cf6'], LE: ['#fb7185', '#e11d48'], SO: ['#fbbf24', '#f59e0b'], OM: ['#818cf8', '#4f46e5'],
};

// top nav pills: [icon, label, width px]; the first one is shown active
export const NAV = [['home', 'Home', 94], ['film', 'Reels', 92], ['book', 'Guides', 98], ['gear', 'Settings', 106]];

// the floating rail: [icon, tooltip, page]. Items with a page switch to it; the others are just icons.
export const RAIL_ITEMS = [
  ['home', 'Home', 'home'], ['msg', 'Messages', 'messages'], ['cal', 'Calendar', null], ['down', 'Downloads', null],
  ['mark', 'Saved', 'saved'], ['pin', 'Places', null], ['heart', 'Analytics', 'analytics'],
];

// ---- Home
export const HOME = {
  title: `Good evening, ${USER.name}`,
  sub: "Here's how your reels did this week",
  // [icon, label, value, change, colour, sparkline points, 'g' (up) or 'r' (down)]
  stats: [
    ['film', 'Reels posted', '12', '+3', '#f5c542', [6, 9, 7, 11, 9, 13, 12, 16], 'g'],
    ['eye', 'Views', '1.2M', '+18.4%', '#3ddc84', [4, 6, 5, 8, 7, 10, 12, 15], 'g'],
    ['chat', 'Comments', '18.4k', '-3.1%', '#4c8dff', [12, 9, 13, 8, 11, 7, 10, 8], 'r'],
    ['send', 'Guides sent', '9.1k', '+14%', '#a78bfa', [5, 6, 8, 7, 10, 11, 12, 15], 'g'],
  ],
  chart: {
    title: 'Views', sub: 'Views per day · this week', badge: '+18.4% vs last week',
    axis: ['200k', '150k', '100k', '50k', '0'],
    days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    values: [0.55, 0.74, 0.64, 0.98, 0.9, 0.34, 0.2],     // 0..1 of the chart height
    highlight: 3,                                           // the glowing blue bar (Thu)
  },
  today: {
    date: 'Wednesday, 2 Dec',
    // [time, title, time range, colour, who]
    events: [
      ['09:30', 'Film trial reel 1', '09:30 – 10:15', '#4c8dff', ['AL']],
      ['11:00', 'Edit + delivery check', '11:00 – 12:30', '#f5c542', ['AL', 'SA']],
      ['14:30', 'Reply to brand deal', '14:30 – 15:00', '#ff6b6b', ['AL']],
      ['21:30', 'Post: Liquid Dashboard', '21:30', '#a78bfa', ['AL', 'SA']],
    ],
  },
  activity: [['MA', 'Maya', 'commented', 'LIQUID', 'on your reel', '2m ago'], ['SA', 'Sam', 'delivered', 'Trial reel 1', '', '18m ago']],
  team: [['SA', 'Sam', 'Editor'], ['AL', USER.name, 'Creator']],
  goal: { label: 'Trial reels', sub: '5 a day', pct: 0.82 },
};

// ---- Messages
export const MESSAGES = {
  // [initials, name, preview, time, unread]
  threads: [
    ['MA', 'Maya', 'Comment LIQUID worked, where’s the code?', '21:42', 2],
    ['JO', 'Jordan', 'How do the edges bend like that?', '21:38', 1],
    ['PR', 'Priya', 'Is this React or plain CSS?', 'Yesterday', 0],
    ['LE', 'Leo', 'Sent you my version of the card', 'Yesterday', 0],
    ['SO', 'Sofia', 'Does it work in Safari too?', 'Mon', 0],
    ['OM', 'Omar', 'LIQUID! Code please', 'Sun', 0],
  ],
  // [mine?, text, time]
  chat: [
    [0, 'Comment LIQUID worked, where’s the code?', '21:30'],
    [1, 'Just sent it! Check your message requests', '21:31'],
    [0, 'Got it. How do the rims bend the room like that?', '21:33'],
    [1, 'SVG displacement map + Snell’s law. It’s all in the guide', '21:34'],
    [0, 'Just built my first glass card, thank you', '21:42'],
  ],
  suggested: ['Here’s the code', 'Glad it worked!', 'Tag me when you post'],
  profile: {
    role: 'Frontend developer',
    info: [['film', 'Came from', 'LIQUID reel'], ['chat', 'Comments', '4 this week'], ['send', 'Guide', 'Sent 21:31']],
    files: [['file', 'liquidGlass.js', '6.2 KB'], ['file', 'GlassCard.jsx', '1.4 KB'], ['image', 'room.jpg', '0.5 MB']],
  },
};

// ---- Saved: [icon, tag, title, blurb, source, [colour 1, colour 2], link]
export const SAVED = [
  ['layers', 'Articles', 'Liquid Glass in the browser', 'Refraction with SVG filters and Snell’s law.', 'kube.io · Nov 18', ['#5b8cff', '#3f63d6'], 'https://kube.io/blog/liquid-glass-css-svg/'],
  ['code', 'Code', 'archisvaze / liquid-glass', 'The SVG displacement method, ported to JS.', 'github.com · Nov 20', ['#e4b544', '#b98a22'], 'https://github.com/archisvaze/liquid-glass'],
  ['play', 'Videos', 'Meet Liquid Glass · WWDC25', 'Apple’s design language for the new glass.', 'developer.apple.com · Jun 9', ['#9b7bff', '#6d4fe0'], 'https://developer.apple.com/videos/play/wwdc2025/219/'],
  ['code', 'Code', 'rdev / liquid-glass-react', 'Chromatic aberration in three passes.', 'github.com · Nov 21', ['#3ccf86', '#1f9e63'], 'https://github.com/rdev/liquid-glass-react'],
  ['zap', 'Links', 'Framer Motion docs', 'Ease-out entrances, no bounce.', 'motion.dev · Nov 22', ['#ff6b6b', '#d64545'], 'https://motion.dev/docs/react'],
  ['spark', 'Links', 'Lucide icons', 'The icon style on every rail and card.', 'lucide.dev · Nov 22', ['#5b8cff', '#3f63d6'], 'https://lucide.dev'],
  ['layers', 'Links', 'Vite', 'The dev server this project runs on.', 'vite.dev · Nov 23', ['#e4b544', '#b98a22'], 'https://vite.dev'],
  ['code', 'Code', 'liquid-dom', 'Profile maths, slope clamp, rim light.', 'github.com · Nov 24', ['#9b7bff', '#6d4fe0'], 'https://github.com/AndrewPrifer/liquid-dom'],
];

// ---- Analytics
export const ANALYTICS = {
  // [title, views, saves, 0..1, colour 1, colour 2]
  top: [
    ['Liquid Glass Carousel', '1.2M views', '412k saves', 0.86, '#e4b544', '#b98a22'],
    ['Glassy Dashboard', '640k views', '188k saves', 0.54, '#ff6b6b', '#d64545'],
    ['Lean stack, $20', '410k views', '96k saves', 0.33, '#5b8cff', '#3f63d6'],
  ],
  fans: [['MA', 'Maya', '41'], ['JO', 'Jordan', '33'], ['PR', 'Priya', '27'], ['SO', 'Sofia', '19'], ['OM', 'Omar', '12']],
  month: [['Followers', '+8.2k'], ['Saves', '696k'], ['Shares', '41k'], ['Watch time', '3,120 h']],
};
