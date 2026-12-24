# BitRace

A live skill race for BitCraft Online: pick a skill, Total XP or Total level and a few players, and watch their
levels, XP, the gap to the player above and the XP each is gaining an hour, with what each is doing now. Several
boards fit side by side, or wide, one under another.

**BitRace is now part of [BitDeck](https://bitdeck.typester.dev/race)**
([typester/bitdeck](https://github.com/typester/bitdeck)), with a map beside it. https://bitrace.pages.dev sends you on
to the same race there. This repository is no longer worked on.

Not affiliated with or endorsed by Clockwork Labs.

## Use it

- Pick a skill, then add players by their character names. **Add a board** for another skill or other players; up
  to 12 boards and 30 different players in all. The boards are kept in the address, so a link or a bookmark opens
  the same race; without one, the page opens on your last boards.
- **Total XP** and **Total level** count every skill but Hexite Gathering, as bitjita's leaderboard does.
- **XP/h** is what each player gained in the last 5, 10 or 30 minutes while the page was open, as an hourly rate.
  Until the page has been open that long, it is counted over the time so far and marked with `*`.
- **Behind** is the XP to the player above (levels on a Total level board). **Now** is the player's current action:
  a craft, gathering, hunting or combat with its target, or Idle and Offline. On a skill's board, work for another
  skill shows as that skill's name only.

## How it works

The page reads the game's public tables straight from the community relays (relay.bitcraftsync.app, then
relay.bitjita.com) over WebSocket, so it needs no server of its own. It follows each player in the region their
character is in, and counts the XP they gain while it is open; nothing is stored anywhere but in your browser.

## Run it

```sh
npm install
npm run dev
```

`npm test` runs the unit tests; `npm run build` builds `dist/`.

## Credits

Game data through the community relays bitcraftsync and bitjita.
