/**
 * Regenerates data/pokemon.json from PokeAPI's official species-name data.
 *
 * The Bulbapedia "List of French Pokémon names" page is protected by
 * Cloudflare and rejects automated requests, so we use PokeAPI's copy of the
 * official game translations, which contains the same names (verified against
 * Bulbapedia samples such as Bulbizarre -> Bulbasaur).
 *
 * Run: node scripts/build-data.mjs
 */
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CSV_URL =
  'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species_names.csv';

const LANG_FR = 5;
const LANG_EN = 9;
const MAX_SPECIES = 1025;

const GENERATIONS = [
  { gen: 1, name: 'Kanto', from: 1, to: 151 },
  { gen: 2, name: 'Johto', from: 152, to: 251 },
  { gen: 3, name: 'Hoenn', from: 252, to: 386 },
  { gen: 4, name: 'Sinnoh', from: 387, to: 493 },
  { gen: 5, name: 'Unova', from: 494, to: 649 },
  { gen: 6, name: 'Kalos', from: 650, to: 721 },
  { gen: 7, name: 'Alola', from: 722, to: 809 },
  { gen: 8, name: 'Galar', from: 810, to: 905 },
  { gen: 9, name: 'Paldea', from: 906, to: MAX_SPECIES },
];

const generationOf = (id) => GENERATIONS.find((g) => id >= g.from && id <= g.to).gen;

/** Minimal CSV row splitter: trims spaces and unquotes simple fields. */
function parseCsvLine(line) {
  const fields = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      fields.push(field);
      field = '';
    } else {
      field += char;
    }
  }
  fields.push(field);
  return fields;
}

const response = await fetch(CSV_URL);
if (!response.ok) {
  throw new Error(`Failed to fetch ${CSV_URL}: ${response.status} ${response.statusText}`);
}

const lines = (await response.text()).split(/\r?\n/);
const byId = new Map();

for (const line of lines.slice(1)) {
  if (!line.trim()) continue;
  const [idRaw, langRaw, name] = parseCsvLine(line);
  const id = Number(idRaw);
  const lang = Number(langRaw);
  if (!Number.isInteger(id) || id < 1 || id > MAX_SPECIES) continue;
  if (lang !== LANG_FR && lang !== LANG_EN) continue;

  const entry = byId.get(id) ?? { id };
  entry[lang === LANG_FR ? 'fr' : 'en'] = name;
  byId.set(id, entry);
}

const pokemon = [];

for (let id = 1; id <= MAX_SPECIES; id += 1) {
  const entry = byId.get(id);
  if (!entry?.fr || !entry?.en) {
    throw new Error(`Missing French or English name for species #${id}`);
  }
  pokemon.push({
    id,
    fr: entry.fr,
    en: entry.en,
    generation: generationOf(id),
  });
}

const outFile = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'pokemon.json');
await mkdir(dirname(outFile), { recursive: true });
await writeFile(outFile, `${JSON.stringify(pokemon)}\n`);

console.log(`Wrote ${pokemon.length} Pokémon to ${outFile}`);
