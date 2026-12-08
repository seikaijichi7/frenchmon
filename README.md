# PokéMots

A dark-mode Pokémon quiz: you are shown the **French** name and have to name the Pokémon in **English** — with autocomplete, point-costing hints, official artwork on reveal, and both a six-question round and an endless mode.

**Live site:** <https://seikaijichi7.github.io/frenchmon/>

## Features

- French → English naming quiz across all **1,025** Pokémon
- **Quick round** (6 questions) and **Endless mode**
- Filter by generation (Gen 1–9)
- Optional filter to skip the 165 Pokémon whose French and English names are identical
- Custom keyboard-accessible autocomplete (ignores case, accents, punctuation, and curly/straight apostrophes)
- Three progressive hints per question: primary type, secondary type, and a silhouette
- Official artwork revealed only after you answer, plus a round summary with missed Pokémon
- Points, per-round best streak, and an all-time best streak saved in `localStorage`
- Responsive dark UI, no framework, no build step

## Scoring and hints

Each question starts at **100 points**. Three hints unlock strictly in order and reduce that question's value:

| Hint | Cost | Result |
| --- | --- | --- |
| First type | −20 | Primary type |
| Second type | −30 | Secondary type, or “No second type” |
| Silhouette | −40 | Official artwork as a silhouette |

A fully hinted answer is worth **10 points**. Hint costs only reduce the points available for that question; a wrong or skipped answer always earns 0, never negative. Hints do not break the correct-answer streak. For single-type Pokémon, the second hint still costs 30 points and reveals that there is no second type.

## Run locally

Because the app fetches `data/pokemon.json`, serve the folder over HTTP rather than opening `index.html` directly:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Deploy to GitHub Pages

1. Push this repository to GitHub as `main`.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. The included workflow (`.github/workflows/pages.yml`) deploys on every push to `main`. You can also run it manually from the **Actions** tab.

Relative paths are used throughout, so it works from a project subpath such as `username.github.io/frenchmon/`.

## Data

`data/pokemon.json` contains 1,025 entries:

```json
{ "id": 1, "fr": "Bulbizarre", "en": "Bulbasaur", "generation": 1, "types": ["Grass", "Poison"] }
```

The names are the official in-game translations. Types come from PokeAPI's CSV export and follow the default form's slot order. Bulbapedia's [List of French Pokémon names](https://bulbapedia.bulbagarden.net/wiki/List_of_French_Pok%C3%A9mon_names) is protected by Cloudflare and rejects automated requests, so the build script pulls the same official data from [PokeAPI](https://pokeapi.co/), whose French and English labels match the Bulbapedia list (for example `Bulbizarre → Bulbasaur`, `Dracaufeu → Charizard`).

Regenerate the dataset after a new generation is added:

```bash
node scripts/build-data.mjs
```

Artwork is loaded from PokeAPI's sprite repository at reveal time.

## Project structure

```
index.html                 Markup for setup, quiz, and summary screens
styles.css                 Dark-mode design system and responsive layout
app.js                     Game state, autocomplete, points, hints, reveals
data/pokemon.json          Generated dataset (1,025 species with names and types)
scripts/build-data.mjs     Regenerates the dataset from PokeAPI
favicon.svg                Pokéball favicon
.github/workflows/pages.yml
```

## Credits

Fan-made project. Pokémon and character names are trademarks of Nintendo, Game Freak, and Creatures. Names and artwork are provided by [PokeAPI](https://pokeapi.co/).
