# Sail Through Venice

Row a gondola through a living Venice built from real survey data. The Grand Canal, Rialto, the Bridge of Sighs, and the narrow canals are all connected, from first light to lamplight.

**Play:** https://pankajkumardev.github.io/sail-through-venice/

## Run it

```bash
npm install
npm run dev
```

Open http://127.0.0.1:5199. The city data is already in `public/data`.

| Key | Action |
|---|---|
| W A S D | row and turn, Shift to row harder |
| C | change seat |
| M | chart |
| T | hour and weather |
| G | tour |

## What is in the city

Canal lines, building footprints, and bridges come from OpenStreetMap. Ground height comes from Copernicus DEM. The buildings, water, gondola, traffic, and score are generated in code. Audio credits are in `public/audio/CREDITS.md`.

## Checks

```bash
npm test
npm run build
```
