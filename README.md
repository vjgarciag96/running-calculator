<img src="site/icon.svg" width="64" height="64" alt="">

# Running Calculator

Plan your 5K, 10K, half marathon, or marathon. Enter a goal finish time or a pace per
kilometre to calculate the other, with per-kilometre splits and cumulative times.
Your goal stays fixed when you switch distances.

The calculator also shows men's and women's world records for each distance and is
available in English and Spanish. [Open the calculator](https://runningtools.duckdns.org/)

The distance and course tools below are still being polished, so the public site leaves them
out. Build with `PREVIEW=1` to include them.

A second tool, the distance calculator, works out whichever of distance, time or pace you
leave out: 1:15:00 at 5:45 /km reaches 13.04 km, and 13.04 km at 5:45 /km takes 1:14:59.
Type in any box. One box stays pinned while the other two take turns being calculated, and
you can move the pin. A calculated distance is rounded down to the nearest 10 m, so you can
always reach it.

On the same page, the session planner adds up a session of segments at different paces:
3 km at 4:15, 3 km at 4:30, then 10 km at 5:45 takes 1:23:45 over 16.00 km.

A third tool, the course calculator, plans per-kilometre goal paces for a race course from its
GPX file, slowing the climbs and speeding the descents so the total matches your goal time. A
3.00 km course with a flat first km at 100 m, a km climbing to 150 m and a km back down to 100 m
gives 4:53, 5:38 and 4:29 /km for 15:00. The page also shows the course's distance, total ascent
and descent, and average pace. The file is read in your browser and never uploaded.

## Run locally

You’ll need Node.js 22.18 or newer and Python 3 for the local server.

```sh
npm ci
npm run build              # or PREVIEW=1 npm run build, with the distance and course tools
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

The build writes a static site to `site/`. Open [127.0.0.1:8000](http://127.0.0.1:8000/).
All calculations run in the browser.

## Checks

- `npm test` runs the unit tests.
- `npm run test:e2e` tests the built site after `npx playwright install chromium webkit`.
- `npm run fmt:check` checks formatting.
- `npm run size` checks, after a build, that each page and every file it loads stay within
  10 KiB gzipped.
