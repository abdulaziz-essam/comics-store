// Regenerates seed.json from the client's seed data: node server/gen-seed.mjs
import { writeFileSync } from 'node:fs'
import { SEED_COMICS } from '../src/data/seed.js'
writeFileSync(new URL('./seed.json', import.meta.url), JSON.stringify(SEED_COMICS, null, 1))
console.log(SEED_COMICS.length, 'comics written')
