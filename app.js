/* ==========================================================================
   PokéMots — French-name Pokémon quiz
   ========================================================================== */

const GENERATIONS = [
  { gen: 1, name: 'Kanto', from: 1, to: 151 },
  { gen: 2, name: 'Johto', from: 152, to: 251 },
  { gen: 3, name: 'Hoenn', from: 252, to: 386 },
  { gen: 4, name: 'Sinnoh', from: 387, to: 493 },
  { gen: 5, name: 'Unova', from: 494, to: 649 },
  { gen: 6, name: 'Kalos', from: 650, to: 721 },
  { gen: 7, name: 'Alola', from: 722, to: 809 },
  { gen: 8, name: 'Galar', from: 810, to: 905 },
  { gen: 9, name: 'Paldea', from: 906, to: 1025 },
];

const GEN_NAMES = Object.fromEntries(GENERATIONS.map((g) => [g.gen, g.name]));
const QUICK_ROUND_SIZE = 6;
const BEST_STREAK_KEY = 'pokemots:best-streak';
const MAX_SUGGESTIONS = 8;
const BASE_POINTS = 100;
const HINTS = [
  { label: 'First type', cost: 20 },
  { label: 'Second type', cost: 30 },
  { label: 'Silhouette', cost: 50 },
];

const $ = (id) => document.getElementById(id);

const els = {
  headerStats: $('header-stats'),
  statScore: $('stat-score'),
  statStreak: $('stat-streak'),
  streakStat: $('streak-stat'),
  endQuiz: $('end-quiz'),

  setup: $('screen-setup'),
  quiz: $('screen-quiz'),
  summary: $('screen-summary'),

  modeCards: [...document.querySelectorAll('.mode-card')],
  selectAll: $('select-all'),
  generationChips: $('generation-chips'),
  skipIdentical: $('skip-identical'),
  dataError: $('data-error'),
  bestStreak: $('best-streak'),
  startBtn: $('start-btn'),
  poolSummary: $('pool-summary'),

  roundLabel: $('round-label'),
  roundProgress: $('round-progress'),
  modeTag: $('mode-tag'),
  progressWrap: $('progress-wrap'),
  progressFill: $('progress-fill'),

  questionView: $('question-view'),
  questionName: $('question-name'),
  answerForm: $('answer-form'),
  combobox: $('combobox'),
  input: $('answer-input'),
  suggestions: $('suggestions'),
  submitBtn: $('submit-btn'),
  skipBtn: $('skip-btn'),
  hintCards: [0, 1, 2].map((index) => $(`hint-card-${index}`)),
  hintBodies: [0, 1, 2].map((index) => $(`hint-body-${index}`)),
  hintCosts: [0, 1, 2].map((index) => $(`hint-cost-${index}`)),
  pointsPill: $('points-pill'),
  pointsValue: $('points-value'),

  revealView: $('reveal-view'),
  artSkeleton: $('art-skeleton'),
  revealImg: $('reveal-img'),
  resultBadge: $('result-badge'),
  revealName: $('reveal-name'),
  revealFr: $('reveal-fr'),
  revealDex: $('reveal-dex'),
  revealGen: $('reveal-gen'),
  revealPoints: $('reveal-points'),
  revealNote: $('reveal-note'),
  nextBtn: $('next-btn'),

  summaryTitle: $('summary-title'),
  summarySub: $('summary-sub'),
  summaryPoints: $('summary-points'),
  summaryPointsTotal: $('summary-points-total'),
  summaryScore: $('summary-score'),
  summaryTotal: $('summary-total'),
  summaryAccuracy: $('summary-accuracy'),
  summaryStreak: $('summary-streak'),
  missedCount: $('missed-count'),
  missedBody: $('missed-body'),

  playAgain: $('play-again'),
  changeSettings: $('change-settings'),
  liveRegion: $('live-region'),
};

const state = {
  pokemon: [],
  dataReady: false,
  mode: 'quick',
  generations: new Set(GENERATIONS.map((g) => g.gen)),
  skipIdentical: false,
  pool: [],
  queue: [],
  quickTotal: QUICK_ROUND_SIZE,
  current: null,
  answered: 0,
  correct: 0,
  points: 0,
  streak: 0,
  bestRoundStreak: 0,
  allTimeBest: readBestStreak(),
  hintsUsed: 0,
  hintsRevealed: 0,
  missed: [],
  revealed: false,
  suggestions: [],
  activeIndex: -1,
};

/* Helpers ----------------------------------------------------------------- */

function normalize(value) {
  return value
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/♀/g, 'f')
    .replace(/♂/g, 'm')
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]/g, '');
}

const artworkUrl = (id) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;

const spriteUrl = (id) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;

const dexNumber = (id) => `#${String(id).padStart(4, '0')}`;

function pointsRemaining() {
  const penalty = HINTS.slice(0, state.hintsRevealed).reduce(
    (total, hint) => total + hint.cost,
    0,
  );
  return Math.max(0, BASE_POINTS - penalty);
}

function typeChip(type) {
  const chip = document.createElement('span');
  chip.className = `type-chip type-chip--${type.toLowerCase()}`;
  chip.textContent = type;
  return chip;
}

function hintRevealContent(index) {
  const types = state.current?.types ?? [];

  if (index === 0 && types[0]) {
    return typeChip(types[0]);
  }

  if (index === 1) {
    if (types[1]) return typeChip(types[1]);

    const none = document.createElement('span');
    none.className = 'hint-single';
    none.textContent = 'No second type';
    return none;
  }

  const wrap = document.createElement('span');
  wrap.className = 'hint-silhouette';

  const image = document.createElement('img');
  image.id = 'hint-silhouette-img';
  image.alt = 'Pokémon silhouette';
  image.decoding = 'async';
  image.src = artworkUrl(state.current.id);

  wrap.append(image);
  return wrap;
}

function shuffle(items) {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function readBestStreak() {
  try {
    return Math.max(0, Number(localStorage.getItem(BEST_STREAK_KEY)) || 0);
  } catch {
    return 0;
  }
}

function writeBestStreak(value) {
  try {
    localStorage.setItem(BEST_STREAK_KEY, String(value));
  } catch {
    /* storage may be unavailable in private mode */
  }
}

function announce(message) {
  els.liveRegion.textContent = '';
  window.setTimeout(() => {
    els.liveRegion.textContent = message;
  }, 30);
}

/* Setup ------------------------------------------------------------------- */

function getPool() {
  return state.pokemon.filter(
    (pokemon) =>
      state.generations.has(pokemon.generation) &&
      (!state.skipIdentical || pokemon.fr !== pokemon.en),
  );
}

function renderGenerations() {
  els.generationChips.replaceChildren();

  for (const generation of GENERATIONS) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip is-active';
    chip.dataset.gen = String(generation.gen);
    chip.setAttribute('aria-pressed', 'true');

    const label = document.createElement('span');
    label.className = 'chip-gen';
    label.textContent = `Gen ${generation.gen}`;

    const region = document.createElement('span');
    region.className = 'chip-region';
    region.textContent = generation.name;

    chip.append(label, region);
    chip.addEventListener('click', () => toggleGeneration(generation.gen));
    els.generationChips.append(chip);
  }
}

function toggleGeneration(gen) {
  if (state.generations.has(gen)) {
    state.generations.delete(gen);
  } else {
    state.generations.add(gen);
  }
  updateSettingsUI();
}

function updateSettingsUI() {
  let allSelected = true;

  for (const chip of els.generationChips.querySelectorAll('.chip')) {
    const selected = state.generations.has(Number(chip.dataset.gen));
    chip.classList.toggle('is-active', selected);
    chip.setAttribute('aria-pressed', String(selected));
    if (!selected) allSelected = false;
  }

  els.selectAll.disabled = allSelected;
  els.selectAll.textContent = allSelected ? 'All selected' : 'Select all';

  const poolSize = state.dataReady ? getPool().length : 0;

  if (state.dataReady) {
    els.startBtn.disabled = poolSize === 0;
    if (state.generations.size === 0) {
      els.poolSummary.textContent = 'Select at least one generation to build a pool.';
    } else if (poolSize === 0) {
      els.poolSummary.textContent = 'That combination leaves no Pokémon — try adding a generation.';
    } else {
      els.poolSummary.textContent = `${poolSize.toLocaleString('en-US')} Pokémon in this pool · official French names · hints cost points`;
    }
  }
}

function updateBestStreakUI() {
  els.bestStreak.textContent = state.allTimeBest;
}

function setMode(mode) {
  state.mode = mode;
  for (const card of els.modeCards) {
    const active = card.dataset.mode === mode;
    card.classList.toggle('is-active', active);
    card.setAttribute('aria-checked', String(active));
  }
}

/* Data -------------------------------------------------------------------- */

async function loadPokemon() {
  try {
    const response = await fetch('./data/pokemon.json', { cache: 'no-cache' });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    if (!Array.isArray(data) || data.length === 0) {
      throw new Error('Empty dataset');
    }

    state.pokemon = data.map((pokemon) => ({
      ...pokemon,
      search: normalize(pokemon.en),
    }));
    state.dataReady = true;
    els.dataError.hidden = true;
    els.startBtn.textContent = 'Start quiz';
  } catch (error) {
    console.error('Could not load Pokémon data:', error);
    els.dataError.hidden = false;
    els.startBtn.textContent = 'Data unavailable';
    els.startBtn.disabled = true;
  } finally {
    updateSettingsUI();
  }
}

/* Round flow -------------------------------------------------------------- */

function startRound() {
  if (!state.dataReady) return;

  const pool = getPool();
  if (pool.length === 0) return;

  state.pool = pool;
  state.answered = 0;
  state.correct = 0;
  state.points = 0;
  state.streak = 0;
  state.bestRoundStreak = 0;
  state.hintsUsed = 0;
  state.hintsRevealed = 0;
  state.missed = [];
  state.current = null;
  state.revealed = false;
  state.queue = shuffle([...pool]);

  if (state.mode === 'quick') {
    state.quickTotal = Math.min(QUICK_ROUND_SIZE, pool.length);
    state.queue = state.queue.slice(0, state.quickTotal);
  } else {
    state.quickTotal = 0;
  }

  closeSuggestions();
  showScreen('quiz');
  updateHeaderStats();
  updateProgress();
  nextQuestion();
}

function nextQuestion() {
  if (state.mode === 'quick' && state.answered >= state.quickTotal) {
    showSummary();
    return;
  }

  if (state.queue.length === 0) {
    state.queue = shuffle([...state.pool]);

    // In endless mode, avoid showing the same Pokémon twice in a row.
    if (
      state.current &&
      state.queue.length > 1 &&
      state.queue[0].id === state.current.id
    ) {
      const swapIndex = 1 + Math.floor(Math.random() * (state.queue.length - 1));
      [state.queue[0], state.queue[swapIndex]] = [state.queue[swapIndex], state.queue[0]];
    }
  }

  state.current = state.queue.shift();
  if (!state.current) {
    showSummary();
    return;
  }

  state.revealed = false;
  state.hintsRevealed = 0;
  state.suggestions = [];
  state.activeIndex = -1;
  closeSuggestions();

  els.input.value = '';
  els.input.disabled = false;
  els.submitBtn.disabled = false;
  els.skipBtn.disabled = false;
  els.questionName.textContent = state.current.fr;
  els.questionView.hidden = false;
  els.revealView.hidden = true;

  els.revealImg.classList.remove('is-ready');
  els.revealImg.removeAttribute('src');
  els.revealImg.alt = '';
  els.artSkeleton.hidden = false;

  updateProgress();
  updateHeaderStats();
  renderHints();
  els.input.focus({ preventScroll: true });
}

function updateProgress() {
  if (state.mode === 'quick') {
    const total = state.quickTotal;
    const questionNumber = Math.min(
      state.answered + (state.revealed ? 0 : 1),
      total,
    );

    els.roundLabel.textContent = 'Quick round';
    els.roundProgress.textContent = `Question ${Math.max(1, questionNumber)} of ${total}`;
    els.modeTag.textContent = `${total} questions`;
    els.progressWrap.hidden = false;
    els.progressFill.style.width = `${total ? (state.answered / total) * 100 : 0}%`;
  } else {
    els.roundLabel.textContent = 'Endless mode';
    els.roundProgress.textContent = `${state.answered} answered`;
    els.modeTag.textContent = 'No limit';
    els.progressWrap.hidden = true;
  }
}

function updateHeaderStats() {
  els.statScore.textContent = state.points.toLocaleString('en-US');
  els.statStreak.textContent = state.streak;
  els.streakStat.classList.toggle('is-hot', state.streak >= 3);
}

/* Answering --------------------------------------------------------------- */

function submitGuess(rawGuess) {
  if (state.revealed || !state.current) return;

  const guess = rawGuess.trim();
  if (!guess) {
    shakeInput();
    return;
  }

  const correct = normalize(guess) === normalize(state.current.en);
  revealAnswer({ correct, guess });
}

function skipQuestion() {
  if (state.revealed || !state.current) return;
  closeSuggestions();
  revealAnswer({ correct: false, guess: '' });
}

function revealAnswer({ correct, guess }) {
  if (!state.current) return;

  const earned = correct ? pointsRemaining() : 0;

  state.revealed = true;
  state.answered += 1;

  if (correct) {
    state.points += earned;
    state.correct += 1;
    state.streak += 1;
    state.bestRoundStreak = Math.max(state.bestRoundStreak, state.streak);

    if (state.streak > state.allTimeBest) {
      state.allTimeBest = state.streak;
      writeBestStreak(state.allTimeBest);
      updateBestStreakUI();
    }
  } else {
    state.streak = 0;
    state.missed.push(state.current);
  }

  closeSuggestions();
  els.input.disabled = true;
  els.submitBtn.disabled = true;
  els.skipBtn.disabled = true;

  updateHeaderStats();
  updateProgress();
  showReveal(correct, guess, earned);
}

function showReveal(correct, guess, earned = 0) {
  const pokemon = state.current;

  els.questionView.hidden = true;
  els.revealView.hidden = false;

  els.resultBadge.textContent = correct ? 'Correct!' : guess ? 'Not quite' : 'Skipped';
  els.resultBadge.className = `badge ${correct ? 'badge--good' : 'badge--bad'}`;

  els.revealName.textContent = pokemon.en;
  els.revealFr.textContent = pokemon.fr;
  els.revealDex.textContent = dexNumber(pokemon.id);
  els.revealGen.textContent = `Gen ${pokemon.generation} · ${GEN_NAMES[pokemon.generation]}`;
  els.revealPoints.textContent = correct && earned > 0 ? `+${earned} pts` : '0 pts';
  els.revealPoints.className = `meta-points${correct && earned > 0 ? ' is-earned' : ''}`;

  if (correct) {
    els.revealNote.textContent =
      state.streak >= 3
        ? `${state.streak} in a row — keep it going.`
        : 'Nice one — that is the one.';
  } else if (guess) {
    els.revealNote.textContent = `You guessed “${guess}”.`;
  } else {
    els.revealNote.textContent = 'Skipped — no guess this time.';
  }

  els.artSkeleton.hidden = false;
  els.revealImg.classList.remove('is-ready');
  els.revealImg.alt = `Official artwork of ${pokemon.en}`;

  els.revealImg.onload = () => {
    els.artSkeleton.hidden = true;
    els.revealImg.classList.add('is-ready');
  };

  els.revealImg.onerror = () => {
    els.revealImg.onerror = null;
    els.revealImg.src = spriteUrl(pokemon.id);
  };

  els.revealImg.src = artworkUrl(pokemon.id);

  const isLast = state.mode === 'quick' && state.answered >= state.quickTotal;
  els.nextBtn.innerHTML = isLast
    ? 'See results <span aria-hidden="true">→</span>'
    : 'Next Pokémon <span aria-hidden="true">→</span>';

  announce(
    `${correct ? 'Correct.' : 'Not quite.'} ${pokemon.en} is the English name for ${pokemon.fr}. ${
      earned > 0 ? `You earned ${earned} points.` : 'No points this time.'
    }`,
  );

  prefetchNext();
  window.setTimeout(() => els.nextBtn.focus({ preventScroll: true }), 80);
}

function prefetchNext() {
  const next = state.queue[0];
  if (!next) return;
  const image = new Image();
  image.src = artworkUrl(next.id);
}

function shakeInput() {
  els.combobox.classList.remove('is-invalid');
  // Force a reflow so the animation can run again on repeated empty submits.
  void els.combobox.offsetWidth;
  els.combobox.classList.add('is-invalid');
  window.setTimeout(() => els.combobox.classList.remove('is-invalid'), 500);
  els.input.focus();
}

/* Hints ------------------------------------------------------------------- */

function renderHints() {
  if (!state.current) return;

  const remaining = pointsRemaining();
  els.pointsValue.textContent = String(remaining);
  els.pointsPill.classList.toggle('is-zero', remaining === 0);

  HINTS.forEach((hint, index) => {
    const card = els.hintCards[index];
    const body = els.hintBodies[index];
    const cost = els.hintCosts[index];
    if (!card || !body) return;

    const used = index < state.hintsRevealed;
    const available = !state.revealed && index === state.hintsRevealed;
    const locked = !state.revealed && index > state.hintsRevealed;

    card.disabled = !available;
    card.classList.toggle('is-used', used);
    card.classList.toggle('is-locked', locked);
    card.classList.toggle('is-next', available);

    if (used) {
      if (cost) cost.hidden = true;
      body.replaceChildren(hintRevealContent(index));
      return;
    }

    if (cost) cost.hidden = false;
    body.replaceChildren();

    const cta = document.createElement('span');
    cta.className = 'hint-cta';
    if (available) {
      cta.textContent = 'Reveal';
    } else if (state.revealed) {
      cta.textContent = 'Not used';
      cta.classList.add('hint-locked');
    } else {
      cta.textContent = 'Locked';
      cta.classList.add('hint-locked');
    }

    body.append(cta);
  });
}

function hintResultText(index) {
  const types = state.current?.types ?? [];

  if (index === 0) return types[0] ? `First type: ${types[0]}.` : 'First type revealed.';
  if (index === 1) return types[1] ? `Second type: ${types[1]}.` : 'No second type.';
  return 'Silhouette revealed.';
}

function applyHint(index) {
  if (state.revealed || !state.current) return;
  if (index !== state.hintsRevealed || index >= HINTS.length) return;

  state.hintsRevealed += 1;
  state.hintsUsed += 1;
  renderHints();

  announce(
    `${hintResultText(index)} This question is now worth ${pointsRemaining()} points.`,
  );

  const nextCard = els.hintCards[index + 1];
  if (nextCard && !nextCard.disabled) {
    nextCard.focus({ preventScroll: true });
  } else {
    els.input.focus({ preventScroll: true });
  }
}

/* Autocomplete ------------------------------------------------------------ */

function updateSuggestions() {
  if (state.revealed) return;

  const query = els.input.value.trim();
  const normalizedQuery = normalize(query);

  state.activeIndex = -1;
  els.input.setAttribute('aria-activedescendant', '');

  if (!normalizedQuery) {
    state.suggestions = [];
    closeSuggestions();
    return;
  }

  const prefixMatches = [];
  const containsMatches = [];

  for (const pokemon of state.pokemon) {
    const index = pokemon.search.indexOf(normalizedQuery);
    if (index === 0) {
      prefixMatches.push(pokemon);
    } else if (index > 0) {
      containsMatches.push(pokemon);
    }
  }

  const byName = (a, b) => a.en.localeCompare(b.en, 'en');
  prefixMatches.sort(byName);
  containsMatches.sort(byName);

  state.suggestions = [...prefixMatches, ...containsMatches].slice(0, MAX_SUGGESTIONS);

  if (state.suggestions.length === 0) {
    closeSuggestions();
    return;
  }

  renderSuggestions();
  openSuggestions();
}

function renderSuggestions() {
  els.suggestions.replaceChildren();

  state.suggestions.forEach((pokemon, index) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'suggestion';
    option.id = `suggestion-${index}`;
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', 'false');

    const name = document.createElement('span');
    name.className = 'suggestion-name';
    name.textContent = pokemon.en;

    const dex = document.createElement('span');
    dex.className = 'suggestion-dex';
    dex.textContent = dexNumber(pokemon.id);

    option.append(name, dex);
    option.addEventListener('mousedown', (event) => event.preventDefault());
    option.addEventListener('click', () => selectSuggestion(index));
    els.suggestions.append(option);
  });
}

function openSuggestions() {
  if (state.revealed || state.suggestions.length === 0) return;

  els.suggestions.hidden = false;
  els.input.setAttribute('aria-expanded', 'true');
}

function closeSuggestions() {
  els.suggestions.hidden = true;
  els.input.setAttribute('aria-expanded', 'false');
  els.input.setAttribute('aria-activedescendant', '');
  state.activeIndex = -1;
}

function setActiveSuggestion(index) {
  state.activeIndex = index;

  const options = [...els.suggestions.querySelectorAll('.suggestion')];

  options.forEach((option, optionIndex) => {
    const active = optionIndex === index;
    option.classList.toggle('is-active', active);
    option.setAttribute('aria-selected', String(active));
  });

  if (index >= 0 && options[index]) {
    els.input.setAttribute('aria-activedescendant', options[index].id);
    options[index].scrollIntoView({ block: 'nearest' });
  } else {
    els.input.setAttribute('aria-activedescendant', '');
  }
}

function selectSuggestion(index) {
  const pokemon = state.suggestions[index];
  if (!pokemon) return;

  els.input.value = pokemon.en;
  closeSuggestions();
  els.input.focus({ preventScroll: true });
  els.input.setSelectionRange(pokemon.en.length, pokemon.en.length);
}

function handleInputKeydown(event) {
  if (state.revealed) return;

  const listVisible = !els.suggestions.hidden;
  const optionCount = state.suggestions.length;

  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    if (optionCount === 0) return;
    event.preventDefault();

    const delta = event.key === 'ArrowDown' ? 1 : -1;

    if (!listVisible) {
      openSuggestions();
      setActiveSuggestion(delta === 1 ? 0 : optionCount - 1);
      return;
    }

    const start = state.activeIndex < 0 ? (delta === 1 ? -1 : 0) : state.activeIndex;
    setActiveSuggestion((start + delta + optionCount) % optionCount);
    return;
  }

  if (event.key === 'Escape' && listVisible) {
    event.preventDefault();
    closeSuggestions();
    return;
  }

  if (event.key === 'Enter' && listVisible && state.activeIndex >= 0) {
    event.preventDefault();
    selectSuggestion(state.activeIndex);
    return;
  }

  if (event.key === 'Tab') {
    closeSuggestions();
  }
}

/* Summary ----------------------------------------------------------------- */

function showSummary() {
  showScreen('summary');

  const total = state.answered;
  const accuracy = total ? Math.round((state.correct / total) * 100) : 0;
  const maxPoints = total * BASE_POINTS;
  const hintsUsed = state.hintsUsed - (state.revealed ? 0 : state.hintsRevealed);

  let title = 'Keep training!';
  if (total === 0) title = 'No answers yet';
  else if (accuracy === 100) title = 'Parfait!';
  else if (accuracy >= 80) title = 'Très bien!';
  else if (accuracy >= 50) title = 'Pas mal!';

  const hintsNote =
    hintsUsed === 0
      ? 'without using hints'
      : `using ${hintsUsed} hint${hintsUsed === 1 ? '' : 's'}`;

  els.summaryTitle.textContent = title;
  els.summarySub.textContent =
    state.mode === 'quick'
      ? `You named ${state.correct} of ${total} Pokémon and scored ${state.points} points ${
          total === state.quickTotal ? 'in this quick round' : 'before ending the round'
        } ${hintsNote}.`
      : `You named ${state.correct} Pokémon and scored ${state.points} points across ${total} question${
          total === 1 ? '' : 's'
        } ${hintsNote}.`;

  els.summaryPoints.textContent = state.points;
  els.summaryPointsTotal.textContent =
    state.mode === 'quick'
      ? `of ${maxPoints.toLocaleString('en-US')} possible`
      : `in ${total} question${total === 1 ? '' : 's'}`;
  els.summaryScore.textContent = state.correct;
  els.summaryTotal.textContent =
    state.mode === 'quick' ? `of ${total}` : `in ${total} questions`;
  els.summaryAccuracy.textContent = `${accuracy}%`;
  els.summaryStreak.textContent = state.bestRoundStreak;

  renderMissed();
  updateBestStreakUI();
  els.summaryTitle.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function renderMissed() {
  const unique = [...new Map(state.missed.map((pokemon) => [pokemon.id, pokemon])).values()];

  els.missedBody.replaceChildren();
  els.missedCount.textContent = unique.length
    ? `${unique.length} to review`
    : '';

  if (unique.length === 0) {
    const perfect = document.createElement('div');
    perfect.className = 'perfect-round';
    perfect.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/>
        <path d="m8 12.2 2.6 2.6L16 9.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      <span>No misses — a perfect round. Every French name conquered.</span>
    `;
    els.missedBody.append(perfect);
    return;
  }

  const list = document.createElement('ul');
  list.className = 'missed-list';

  for (const pokemon of unique) {
    const item = document.createElement('li');
    item.className = 'missed-item';

    const image = document.createElement('img');
    image.src = spriteUrl(pokemon.id);
    image.alt = '';
    image.width = 42;
    image.height = 42;
    image.loading = 'lazy';

    const text = document.createElement('div');

    const name = document.createElement('strong');
    name.textContent = pokemon.en;

    const french = document.createElement('span');
    french.textContent = pokemon.fr;

    text.append(name, french);
    item.append(image, text);
    list.append(item);
  }

  els.missedBody.append(list);
}

/* Screens ----------------------------------------------------------------- */

function showScreen(name) {
  els.setup.hidden = name !== 'setup';
  els.quiz.hidden = name !== 'quiz';
  els.summary.hidden = name !== 'summary';
  els.headerStats.hidden = name !== 'quiz';

  if (name !== 'quiz') {
    closeSuggestions();
  }

  window.scrollTo(0, 0);
}

/* Events ------------------------------------------------------------------ */

function bindEvents() {
  for (const card of els.modeCards) {
    card.addEventListener('click', () => setMode(card.dataset.mode));
    card.addEventListener('keydown', (event) => {
      const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
      if (!keys.includes(event.key)) return;
      event.preventDefault();

      const currentIndex = els.modeCards.indexOf(card);
      const direction = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
      const nextIndex =
        (currentIndex + direction + els.modeCards.length) % els.modeCards.length;
      const nextCard = els.modeCards[nextIndex];

      setMode(nextCard.dataset.mode);
      nextCard.focus();
    });
  }

  els.selectAll.addEventListener('click', () => {
    state.generations = new Set(GENERATIONS.map((g) => g.gen));
    updateSettingsUI();
  });

  els.skipIdentical.addEventListener('change', () => {
    state.skipIdentical = els.skipIdentical.checked;
    updateSettingsUI();
  });

  els.startBtn.addEventListener('click', startRound);

  els.answerForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (state.revealed) return;

    if (!els.suggestions.hidden && state.activeIndex >= 0) {
      selectSuggestion(state.activeIndex);
      return;
    }

    submitGuess(els.input.value);
  });

  els.input.addEventListener('input', () => {
    updateSuggestions();
  });

  els.input.addEventListener('keydown', handleInputKeydown);

  els.input.addEventListener('blur', () => {
    window.setTimeout(() => {
      if (document.activeElement !== els.input) {
        closeSuggestions();
      }
    }, 120);
  });

  document.addEventListener('pointerdown', (event) => {
    if (!els.combobox.contains(event.target)) {
      closeSuggestions();
    }
  });

  els.skipBtn.addEventListener('click', skipQuestion);

  els.hintCards.forEach((card, index) => {
    card.addEventListener('click', () => applyHint(index));
  });

  els.nextBtn.addEventListener('click', () => {
    nextQuestion();
  });

  els.endQuiz.addEventListener('click', () => {
    if (state.answered === 0) {
      showScreen('setup');
      updateSettingsUI();
      els.startBtn.focus({ preventScroll: true });
      return;
    }
    showSummary();
  });

  els.playAgain.addEventListener('click', startRound);

  els.changeSettings.addEventListener('click', () => {
    showScreen('setup');
    updateSettingsUI();
    els.startBtn.focus({ preventScroll: true });
  });
}

/* Init -------------------------------------------------------------------- */

function init() {
  renderGenerations();
  updateBestStreakUI();
  bindEvents();
  updateSettingsUI();
  loadPokemon();
}

init();
