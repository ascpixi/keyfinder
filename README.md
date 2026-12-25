# asc's Keyfinder

This is a small web app that tells you what key a score is in! Drop an FL Studio score (`.fsc`) or a MIDI file onto [ascpixi.dev/keyfinder](https://ascpixi.dev/keyfinder), and it'll list the keys that fit, starting with the best one.

If there's no single key that fits, you'll also get to know about:
- key changes, with a list of keys for each section
- notes borrowed from outside the key, and the bars they're in
- chord progressions that don't stay in one key
    - Each chord comes with the scales that work over it, so you'll still know what to play!

Your files never leave your browser.

> [!NOTE]
> Every score is assumed to be in 4/4, and the drum channel of MIDI files is ignored.

## Running it locally

You'll need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
npm install
npm run dev
```

The app will be available at http://localhost:4321/keyfinder/. You can run the tests with `npm test`.
