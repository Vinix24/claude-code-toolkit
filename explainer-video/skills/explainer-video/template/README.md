# Explainer videos

Made with [Remotion](https://www.remotion.dev) by the explainer-video skill. Remotion is free
for individuals, for-profit organisations with up to 3 employees, non-profits and evaluation;
larger companies need a Remotion Company License (https://remotion.pro).

```
npm run check  -- stories/<name>.json                  # validate brand and storyboard
npm run stills -- stories/<name>.json --format both    # one still per scene
npm run render -- stories/<name>.json --format 4x5     # the video, in out/
npm run studio -- stories/<name>.json                  # Remotion Studio with this storyboard
npm run typecheck

node src/engine/cli/clips.mjs doctor                                    # what works for clips here
node src/engine/cli/clips.mjs transcript <video>                        # a whole video as sentences with times
node src/engine/cli/clips.mjs make clips/<name>                         # from clip.json to stills and MP4s in out/

node src/engine/cli/screen.mjs doctor                                   # what works for screen demos here
node src/engine/cli/screen.mjs web walkthroughs/<name>                  # play and record steps.json
node src/engine/cli/screen.mjs desktop walkthroughs/<name> --seconds 60 # record the screen while you demonstrate
node src/engine/cli/screen.mjs stills walkthroughs/<name> --format all  # one still per step, a contact sheet
node src/engine/cli/screen.mjs render walkthroughs/<name> --format 16x9 # the demo, in out/
```

`brand.json` holds the brand, including how captions look; `src/engine/examples/` has complete
examples. `stories/` holds one storyboard per video, `clips/` one folder per clip with its
`clip.json`, `walkthroughs/` one folder per screen demo. `.browser-profiles/` holds login sessions of web walkthroughs; never
commit it. Your own scenes go in `src/scenes/custom/`, your own compositions next to
`src/Root.tsx`. Everything in `src/engine/` belongs to the engine and is replaced by an
update; see `src/engine/README.md`.
