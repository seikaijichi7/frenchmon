/**
 * Regenerates data/pokemon.json from PokeAPI's official species-name and type data.
 *
 * The Bulbapedia "List of French Pokémon names" page is protected by
 * Cloudflare and rejects automated requests, so we use PokeAPI's copy of the
 * official game translations, which contains the same names (verified against
 * Bulbapedia samples such as Bulbizarre -> Bulbasaur).
 *
 * Types come from the same repository's CSV export and are attached to each
 * species' default form in slot order (primary type first).
 *
 * Run: node scripts/build-data.mjs
 */
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CSV_BASE = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/';
const NAMES_CSV = `${CSV_BASE}pokemon_species_names.csv`;
const POKEMON_CSV = `${CSV_BASE}pokemon.csv`;
const TYPES_CSV = `${CSV_BASE}types.csv`;
const POKEMON_TYPES_CSV = `${CSV_BASE}pokemon_types.csv`;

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
const titleCase = (value) => value.charAt(0).toUpperCase() + value.slice(1);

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

/** Fetches a CSV export and returns an array of row objects keyed by header. */
async function fetchCsv(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`);
  }

  const [headerLine, ...lines] = (await response.text()).split(/\r?\n/);
  const header = parseCsvLine(headerLine);

  return lines
    .filter((line) => line.trim())
    .map((line) => {
      const values = parseCsvLine(line);
      return Object.fromEntries(header.map((key, index) => [key, values[index] ?? '']));
    });
}

const [nameRows, pokemonRows, typeRows, pokemonTypeRows] = await Promise.all([
  fetchCsv(NAMES_CSV),
  fetchCsv(POKEMON_CSV),
  fetchCsv(TYPES_CSV),
  fetchCsv(POKEMON_TYPES_CSV),
]);

/* Names ------------------------------------------------------------------ */

const byId = new Map();

for (const row of nameRows) {
  const id = Number(row.pokemon_species_id);
  const lang = Number(row.local_language_id);
  if (!Number.isInteger(id) || id < 1 || id > MAX_SPECIES) continue;
  if (lang !== LANG_FR && lang !== LANG_EN) continue;

  const entry = byId.get(id) ?? { id };
  entry[lang === LANG_FR ? 'fr' : 'en'] = row.name;
  byId.set(id, entry);
}

/* Types ------------------------------------------------------------------ */

// Each species can have many forms; the quiz uses the default form.
const defaultPokemonBySpecies = new Map();
for (const row of pokemonRows) {
  if (row.is_default === '1') {
    defaultPokemonBySpecies.set(Number(row.species_id), Number(row.id));
  }
}

const typeNameById = new Map(typeRows.map((row) => [Number(row.id), row.identifier]));

const typesByPokemon = new Map();
for (const row of pokemonTypeRows) {
  const pokemonId = Number(row.pokemon_id);
  const list = typesByPokemon.get(pokemonId) ?? [];
  list.push({
    slot: Number(row.slot),
    name: typeNameById.get(Number(row.type_id)),
  });
  typesByPokemon.set(pokemonId, list);
}

/* Assemble --------------------------------------------------------------- */

const pokemon = [];
let singleType = 0;
let dualType = 0;

for (let id = 1; id <= MAX_SPECIES; id += 1) {
  const entry = byId.get(id);
  if (!entry?.fr || !entry?.en) {
    throw new Error(`Missing French or English name for species #${id}`);
  }

  const defaultId = defaultPokemonBySpecies.get(id);
  const types = (typesByPokemon.get(defaultId) ?? [])
    .sort((a, b) => a.slot - b.slot)
    .map((type) => type.name)
    .filter(Boolean)
    .map(titleCase);

  if (types.length === 0) {
    throw new Error(`Missing type data for species #${id}`);
  }

  if (types.length === 1) singleType += 1;
  else dualType += 1;

  pokemon.push({
    id,
    fr: entry.fr,
    en: entry.en,
    generation: generationOf(id),
    types,
  });
}

const outFile = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'pokemon.json');
await mkdir(dirname(outFile), { recursive: true });
await writeFile(outFile, `${JSON.stringify(pokemon)}\n`);

console.log(
  `Wrote ${pokemon.length} Pokémon (${singleType} single-type, ${dualType} dual-type) to ${outFile}`,
);
