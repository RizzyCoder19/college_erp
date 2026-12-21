# Liquid Glass Dashboard (React + Framer Motion)

The full code of the liquid glass dashboard from the LIQUID reel: a room photo behind real liquid glass panels, a pill
nav and a floating rail, and four pages (Home, Messages, Saved, Analytics) that build in card by card when you click the rail.

## Run it (3 steps)
You need Node.js 20.19 or newer (https://nodejs.org).

1. Unzip this folder and open a terminal inside it.
2. `npm install`
3. `npm run dev`, then open the address it prints (http://localhost:5173) in Chrome.

Click the rail on the left: home = Home, speech bubble = Messages, bookmark = Saved, heart = Analytics.
Hover an icon for its tooltip.

## Swap the room photo
`public/room.jpg` is the background (2560 x 1440). Replace it with any photo of your own, same name, and reload.
A wide, sharp photo with strong lines (windows, shelves, a skyline) shows the glass best: the rims visibly bend them.
To use another file name, change `ROOM` at the top of `src/Dashboard.jsx`.

## Change the words and numbers
Everything on screen comes from `src/data.js`: your name, the four stat cards, the chart's seven bars, today's events,
the message threads and chat, the saved links, and the analytics. Edit it and save: the page reloads by itself.
All names in it are placeholders.

## Where the tricks are
- **Liquid glass**, `src/liquidGlass.js`. Each surface gets an SVG displacement map used as `backdrop-filter: url(#id)`:
  a rounded "squircle" lens across the rim (the bezel), Snell's law at IOR 1.5 for how far light bends, laid along the
  rounded rectangle's edge, so only the rim bends the room. Three passes at slightly different strengths for R, G and B
  give the thin colour fringe (`disp` 0.04 / 0.05). A no-fold cap keeps the bend smooth on thin pills.
- **Frosted centre, clear rim.** The map's blue channel is a mask. The filter lays a blurred copy (`frostC`) over the
  sharp refracted one inside it, so text stays readable while the rim stays crystal clear. Presets: `GLASS` in the same file.
- **Use it on anything:** `const glass = useLiquidGlass(GLASS.card); <div ref={glass} className="my-card" />`.
  It takes the corner radius from your CSS and re-bakes when the element changes size.
- **The page switch**, `src/GlassCard.jsx` + `src/pages.jsx`. Every card has `enter={[delay, duration]}` and
  `exit={[delay, duration]}` in frames at 30 fps (the reel's own numbers), ease-out, no bounce. Framer Motion's
  `AnimatePresence` lets the old page leave in its stagger while the new one starts 9 frames after the click.
- **Never fade the wrapper.** A parent with opacity below 1 cuts the glass inside it off from the room, so the glass
  goes flat while it fades. Only the glass layer and the content fade; the wrapper only moves.
- **The intro**, `Room` in `src/Dashboard.jsx`: the photo starts at `blur(12px) brightness(0.5)` and sharpens to
  `blur(0) brightness(0.8)` in 28 frames, once it has loaded.
- The dashboard is drawn on a 1440 x 920 board and scaled to fit the window.

## Browsers
Liquid glass works in Chromium browsers (Chrome, Edge, Brave, Arc). Safari and Firefox don't support
`backdrop-filter: url()`, so there the same surfaces get a frosted blur instead, automatically. Best on a computer.

`npm run build` makes a static site in `dist/` you can host anywhere.

## Credits
Liquid glass method (all MIT): [archisvaze/liquid-glass](https://github.com/archisvaze/liquid-glass),
[kube.io's article](https://kube.io/blog/liquid-glass-css-svg/), [AndrewPrifer/liquid-dom](https://github.com/AndrewPrifer/liquid-dom),
[rdev/liquid-glass-react](https://github.com/rdev/liquid-glass-react). Icons drawn in the style of [Lucide](https://lucide.dev).
React is by Meta, Framer Motion by Motion, Vite by its contributors. The room photo was generated for this project.
