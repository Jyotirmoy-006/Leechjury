---
inclusion: fileMatch
fileMatchPattern: "src/{ui,leech}/**"
---

# Motion rules

- One `requestAnimationFrame` loop drives every leech and water surface (`apparatus.ts`). Don't add a
  second loop or CSS keyframes for the leeches.
- Leech movement must follow the crawl cycle in `src/leech/gait.ts`. If you change the gait, keep its
  property tests passing: suckers never move backwards while climbing, and stretch stays within limits.
- The bell, hammer and phone pulse fire when a leech reaches its tube, never on a separate timer, so
  sound and picture can't drift apart.
- Honour `prefers-reduced-motion`: leeches jump to their final pose, with no bubbles and no wobble.
- Pause the loop while `document.hidden`.
