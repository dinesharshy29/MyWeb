/**
 * ╔═══════════════════════════════════════════════════════════════╗
 * ║          MUSIQ AI — MOOD DETECTION ENGINE v2.0               ║
 * ║                                                               ║
 * ║  A multi-signal mood classification system that analyzes      ║
 * ║  song metadata, listening patterns, skip/replay behavior,     ║
 * ║  time-of-day context, and genre distributions to detect       ║
 * ║  user mood in real-time.                                      ║
 * ╚═══════════════════════════════════════════════════════════════╝
 *
 * Architecture:
 *   1. extractSongFeatures()  — Maps raw API song data → normalized feature vector
 *   2. analyzeBehavior()       — Computes skip rate, replay rate, engagement score
 *   3. classifyMood()          — Weighted scoring across 8 mood categories
 *   4. generateRecommendationQuery() — Converts mood + features → optimal search queries
 *   5. getMoodInsights()       — Human-readable explanation of the detection
 */

// ────────────────────────────────────────────────────────────────
// 1. MOOD DEFINITIONS
// ────────────────────────────────────────────────────────────────

export const MOOD_CATEGORIES = {
  happy: {
    id: 'happy',
    label: 'Happy',
    emoji: '😊',
    color: '#FFD700',
    gradient: 'linear-gradient(135deg, #FFD700, #FF8C00)',
    description: 'You\'re vibing with upbeat, feel-good energy!',
    queries: ['happy upbeat songs hits', 'feel good bollywood hits', 'party dance songs trending'],
    improveQueries: ['energetic motivational songs', 'celebration party songs', 'sunny day happy music'],
  },
  sad: {
    id: 'sad',
    label: 'Sad',
    emoji: '😢',
    color: '#6495ED',
    gradient: 'linear-gradient(135deg, #6495ED, #4169E1)',
    description: 'Your music reflects deep emotions and introspection.',
    queries: ['sad emotional songs hindi', 'heartbreak melancholy hits', 'emotional ballads'],
    improveQueries: ['hopeful uplifting music', 'healing soothing songs', 'calm peaceful music'],
  },
  calm: {
    id: 'calm',
    label: 'Calm & Relaxed',
    emoji: '🌊',
    color: '#8A2BE2',
    gradient: 'linear-gradient(135deg, #8A2BE2, #DDA0DD)',
    description: 'You\'re in a peaceful, laid-back zone.',
    queries: ['chill relaxing music soft', 'calm ambient peaceful', 'lofi chill study beats'],
    improveQueries: ['nature sounds meditation', 'spa relaxation music', 'evening lounge chill'],
  },
  focus: {
    id: 'focus',
    label: 'Focus & Study',
    emoji: '🎯',
    color: '#00CED1',
    gradient: 'linear-gradient(135deg, #00CED1, #20B2AA)',
    description: 'You\'re in deep concentration mode.',
    queries: ['study focus music instrumental', 'concentration ambient beats', 'deep work background'],
    improveQueries: ['alpha waves focus music', 'classical study music', 'nature ambient focus'],
  },
  energetic: {
    id: 'energetic',
    label: 'Energetic',
    emoji: '⚡',
    color: '#FF4500',
    gradient: 'linear-gradient(135deg, #FF4500, #DC143C)',
    description: 'High energy! You\'re ready to conquer the world.',
    queries: ['workout pump up songs high energy', 'gym motivation music', 'energetic electronic dance'],
    improveQueries: ['power anthems motivation', 'high BPM electronic music', 'intense workout beats'],
  },
  romantic: {
    id: 'romantic',
    label: 'Romantic',
    emoji: '💕',
    color: '#FF69B4',
    gradient: 'linear-gradient(135deg, #FF69B4, #FF1493)',
    description: 'Love is in the air — your playlist says it all.',
    queries: ['romantic love songs hindi', 'love ballads duet', 'romantic evening songs'],
    improveQueries: ['new romantic songs trending', 'classic love duets', 'slow dance romantic'],
  },
  angry: {
    id: 'angry',
    label: 'Angry & Intense',
    emoji: '🔥',
    color: '#B22222',
    gradient: 'linear-gradient(135deg, #B22222, #8B0000)',
    description: 'Intense vibes — channeling raw energy through music.',
    queries: ['intense angry rock songs', 'rap aggressive music', 'rock metal high energy'],
    improveQueries: ['cathartic release music', 'punk rock anthems', 'bass heavy intense beats'],
  },
  nostalgic: {
    id: 'nostalgic',
    label: 'Nostalgic',
    emoji: '🌅',
    color: '#DEB887',
    gradient: 'linear-gradient(135deg, #DEB887, #CD853F)',
    description: 'Taking a trip down memory lane with golden classics.',
    queries: ['old classic bollywood songs', 'retro 90s 2000s hits', 'nostalgic throwback songs'],
    improveQueries: ['classic golden era songs', 'throwback nostalgia playlist', 'vintage old school hits'],
  },
};

// ────────────────────────────────────────────────────────────────
// 2. FEATURE EXTRACTION FROM SONG METADATA
// ────────────────────────────────────────────────────────────────

/**
 * Genre-to-mood mapping weights.
 * Each genre contributes a base probability toward each mood.
 * Values are 0-1 weights, not strict probabilities.
 */
const GENRE_MOOD_MAP = {
  // Bollywood / Hindi
  'bollywood':    { happy: 0.4, romantic: 0.3, sad: 0.1, nostalgic: 0.2 },
  'hindi':        { happy: 0.3, romantic: 0.3, sad: 0.2, nostalgic: 0.2 },
  'filmi':        { happy: 0.4, romantic: 0.3, nostalgic: 0.3 },
  // English
  'pop':          { happy: 0.5, energetic: 0.2, romantic: 0.2 },
  'rock':         { energetic: 0.5, angry: 0.3, happy: 0.1 },
  'hip-hop':      { energetic: 0.4, angry: 0.2, happy: 0.2 },
  'rap':          { energetic: 0.4, angry: 0.3, happy: 0.2 },
  'r&b':          { romantic: 0.4, calm: 0.3, sad: 0.2 },
  'rnb':          { romantic: 0.4, calm: 0.3, sad: 0.2 },
  'electronic':   { energetic: 0.5, focus: 0.3, happy: 0.2 },
  'edm':          { energetic: 0.6, happy: 0.3 },
  'dance':        { energetic: 0.5, happy: 0.4 },
  // Chill / Ambient
  'lofi':         { calm: 0.5, focus: 0.4, sad: 0.1 },
  'ambient':      { calm: 0.5, focus: 0.4 },
  'chill':        { calm: 0.5, happy: 0.2, romantic: 0.2 },
  'classical':    { calm: 0.3, focus: 0.4, nostalgic: 0.2 },
  'jazz':         { calm: 0.3, romantic: 0.3, nostalgic: 0.3 },
  // Mood-specific
  'sad':          { sad: 0.7, nostalgic: 0.2 },
  'romantic':     { romantic: 0.6, calm: 0.2, happy: 0.1 },
  'devotional':   { calm: 0.4, nostalgic: 0.3 },
  'ghazal':       { sad: 0.3, romantic: 0.3, nostalgic: 0.3 },
  'sufi':         { calm: 0.3, romantic: 0.3, nostalgic: 0.3 },
  // Regional
  'punjabi':      { energetic: 0.4, happy: 0.4 },
  'bhojpuri':     { energetic: 0.3, happy: 0.4 },
  'tamil':        { happy: 0.3, romantic: 0.3, energetic: 0.2 },
  'telugu':       { happy: 0.3, romantic: 0.3, energetic: 0.2 },
  'marathi':      { happy: 0.3, romantic: 0.2, nostalgic: 0.3 },
  // Decades
  'retro':        { nostalgic: 0.7, happy: 0.2 },
  'oldies':       { nostalgic: 0.7, romantic: 0.2 },
  '90s':          { nostalgic: 0.5, happy: 0.3 },
  '80s':          { nostalgic: 0.6, happy: 0.2 },
  '70s':          { nostalgic: 0.7 },
  // Metal / Heavy
  'metal':        { angry: 0.5, energetic: 0.4 },
  'punk':         { angry: 0.4, energetic: 0.4 },
  'grunge':       { angry: 0.3, sad: 0.3, energetic: 0.2 },
  // Workout
  'workout':      { energetic: 0.6, happy: 0.2 },
  'gym':          { energetic: 0.6, happy: 0.2 },
};

/**
 * Song name/title sentiment keywords → mood signal boosts.
 * These are lightweight heuristics applied on the title and artist name.
 */
const TITLE_SENTIMENT_KEYWORDS = {
  happy:     ['happy', 'dance', 'party', 'celebrate', 'fun', 'joy', 'smile', 'sunshine', 'good', 'love life', 'beautiful day', 'perfect', 'best', 'amazing', 'wonderful', 'dhoom', 'masti', 'badtameez', 'nachle'],
  sad:       ['sad', 'cry', 'tears', 'pain', 'heartbreak', 'broken', 'alone', 'lonely', 'miss you', 'sorry', 'goodbye', 'lost', 'tanha', 'judaa', 'alvida', 'bewafa', 'dard', 'aashiqui', 'teri yaad'],
  calm:      ['calm', 'peace', 'relax', 'gentle', 'soft', 'quiet', 'soothe', 'breeze', 'dream', 'sleep', 'meditate', 'sukoon', 'chain'],
  focus:     ['focus', 'study', 'concentrate', 'ambient', 'instrumental', 'lo-fi', 'lofi', 'alpha', 'deep work'],
  energetic: ['energy', 'power', 'pump', 'beast', 'fire', 'run', 'fast', 'workout', 'gym', 'hustle', 'unstoppable', 'champion', 'ziddi', 'josh'],
  romantic:  ['love', 'romance', 'kiss', 'heart', 'darling', 'sweetheart', 'valentine', 'ishq', 'pyaar', 'mohabbat', 'dil', 'sanam', 'janam', 'tere bina', 'tum hi ho', 'raanjha'],
  angry:     ['angry', 'rage', 'hate', 'destroy', 'war', 'fight', 'revenge', 'rebel', 'burn', 'kill', 'blood'],
  nostalgic: ['old', 'classic', 'retro', 'throwback', 'remember', 'memory', 'childhood', 'golden', 'purane', 'yaadein'],
};

/**
 * Extract a feature vector from a song's API metadata.
 * Returns normalized signals for mood classification.
 */
export function extractSongFeatures(song) {
  if (!song) return null;

  const name = (song.name || '').toLowerCase();
  const artistName = (song.artists?.primary?.[0]?.name || song.artists?.all?.[0]?.name || '').toLowerCase();
  const albumName = (song.album?.name || '').toLowerCase();
  const language = (song.language || '').toLowerCase();
  const year = parseInt(song.year) || 2024;
  const duration = parseInt(song.duration) || 240; // default ~4 min
  const playCount = parseInt(song.playCount) || 0;
  const hasLyrics = !!song.hasLyrics;

  // Genre extraction: combine explicit genre + language + heuristics
  const genres = [];
  if (song.genre) genres.push(...song.genre.toLowerCase().split(/[,/&;]+/).map(g => g.trim()));
  if (language && language !== 'unknown') genres.push(language);
  // Infer genre from name / album
  if (name.includes('lofi') || name.includes('lo-fi')) genres.push('lofi');
  if (name.includes('remix') || name.includes('edm')) genres.push('edm');
  if (name.includes('classical') || name.includes('raag')) genres.push('classical');
  if (albumName.includes('workout') || albumName.includes('gym')) genres.push('workout');

  // Estimate tempo (BPM) heuristically from duration and genre
  // Since we don't have actual BPM data from the API, we estimate
  let estimatedBPM = 120; // default mid-tempo
  if (genres.some(g => ['edm', 'electronic', 'dance', 'workout', 'gym', 'punjabi'].includes(g))) estimatedBPM = 140;
  else if (genres.some(g => ['lofi', 'ambient', 'classical', 'jazz', 'ghazal', 'sufi'].includes(g))) estimatedBPM = 80;
  else if (genres.some(g => ['rock', 'metal', 'punk', 'rap', 'hip-hop'].includes(g))) estimatedBPM = 130;
  else if (genres.some(g => ['ballad', 'romantic', 'r&b', 'rnb'].includes(g))) estimatedBPM = 90;
  // Short dance songs tend to be faster
  if (duration < 180 && !genres.some(g => ['ambient', 'classical'].includes(g))) estimatedBPM += 10;

  // Estimate energy (0-1) from genre and tempo
  let energy = (estimatedBPM - 60) / 120; // normalize 60-180 BPM → 0-1
  energy = Math.max(0, Math.min(1, energy));
  if (genres.some(g => ['metal', 'punk', 'edm'].includes(g))) energy = Math.min(1, energy + 0.2);
  if (genres.some(g => ['ambient', 'lofi', 'classical'].includes(g))) energy = Math.max(0, energy - 0.2);

  // Estimate valence (happiness, 0-1) from title sentiment
  let valence = 0.5; // neutral default
  const allText = `${name} ${artistName} ${albumName}`;
  let positiveHits = 0, negativeHits = 0;
  TITLE_SENTIMENT_KEYWORDS.happy.forEach(kw => { if (allText.includes(kw)) positiveHits++; });
  TITLE_SENTIMENT_KEYWORDS.energetic.forEach(kw => { if (allText.includes(kw)) positiveHits++; });
  TITLE_SENTIMENT_KEYWORDS.romantic.forEach(kw => { if (allText.includes(kw)) positiveHits += 0.5; });
  TITLE_SENTIMENT_KEYWORDS.sad.forEach(kw => { if (allText.includes(kw)) negativeHits++; });
  TITLE_SENTIMENT_KEYWORDS.angry.forEach(kw => { if (allText.includes(kw)) negativeHits += 0.5; });

  if (positiveHits > 0 || negativeHits > 0) {
    valence = 0.5 + (positiveHits - negativeHits) * 0.1;
    valence = Math.max(0, Math.min(1, valence));
  }

  // Title-based mood signal
  const titleMoodScores = {};
  for (const [mood, keywords] of Object.entries(TITLE_SENTIMENT_KEYWORDS)) {
    titleMoodScores[mood] = keywords.filter(kw => allText.includes(kw)).length;
  }

  // Genre-based mood signal
  const genreMoodScores = {};
  for (const genre of genres) {
    const mapping = GENRE_MOOD_MAP[genre];
    if (mapping) {
      for (const [mood, weight] of Object.entries(mapping)) {
        genreMoodScores[mood] = (genreMoodScores[mood] || 0) + weight;
      }
    }
  }

  // Year-based nostalgia signal
  const currentYear = new Date().getFullYear();
  const ageFactor = Math.max(0, Math.min(1, (currentYear - year) / 30)); // 30+ years old = max nostalgia

  return {
    id: song.id,
    name: song.name,
    artist: song.artists?.primary?.[0]?.name || '',
    genres,
    language,
    year,
    duration,
    playCount,
    hasLyrics,
    estimatedBPM,
    energy,
    valence,
    ageFactor,
    titleMoodScores,
    genreMoodScores,
  };
}


// ────────────────────────────────────────────────────────────────
// 3. BEHAVIOR ANALYSIS
// ────────────────────────────────────────────────────────────────

/**
 * Analyze listening behavior from enriched history entries.
 * Each entry: { song, timestamp, playDuration, skipped, replayed }
 */
export function analyzeBehavior(history) {
  if (!history || history.length === 0) {
    return {
      skipRate: 0,
      replayRate: 0,
      avgSessionDuration: 0,
      engagementScore: 0.5,
      skippedSongIds: new Set(),
      replayedSongIds: new Set(),
      genreDistribution: {},
      languageDistribution: {},
      avgEnergy: 0.5,
      avgValence: 0.5,
      listeningTimeOfDay: 'evening',
    };
  }

  const recent = history.slice(0, 50); // analyze last 50
  let totalSkips = 0;
  let totalReplays = 0;
  const skippedSongIds = new Set();
  const replayedSongIds = new Set();
  const genreCount = {};
  const langCount = {};
  let totalEnergy = 0;
  let totalValence = 0;
  let totalDuration = 0;
  const hourCounts = {};

  for (const entry of recent) {
    if (entry.skipped) { totalSkips++; skippedSongIds.add(entry.song.id); }
    if (entry.replayed) { totalReplays++; replayedSongIds.add(entry.song.id); }

    const features = extractSongFeatures(entry.song);
    if (features) {
      totalEnergy += features.energy;
      totalValence += features.valence;

      features.genres.forEach(g => { genreCount[g] = (genreCount[g] || 0) + 1; });
      if (features.language) langCount[features.language] = (langCount[features.language] || 0) + 1;
    }

    totalDuration += entry.playDuration || parseInt(entry.song.duration) || 240;

    // Time of day analysis
    if (entry.timestamp) {
      const hour = new Date(entry.timestamp).getHours();
      hourCounts[hour] = (hourCounts[hour] || 0) + 1;
    }
  }

  const n = recent.length;
  const skipRate = totalSkips / n;
  const replayRate = totalReplays / n;

  // Engagement score: high replays + low skips = high engagement
  const engagementScore = Math.max(0, Math.min(1, 0.5 + (replayRate * 0.3) - (skipRate * 0.3)));

  // Dominant time of day
  let maxHour = 18; // default evening
  let maxHourCount = 0;
  for (const [hour, count] of Object.entries(hourCounts)) {
    if (count > maxHourCount) { maxHourCount = count; maxHour = parseInt(hour); }
  }
  let listeningTimeOfDay = 'evening';
  if (maxHour >= 5 && maxHour < 12) listeningTimeOfDay = 'morning';
  else if (maxHour >= 12 && maxHour < 17) listeningTimeOfDay = 'afternoon';
  else if (maxHour >= 17 && maxHour < 21) listeningTimeOfDay = 'evening';
  else listeningTimeOfDay = 'night';

  // Genre distribution (normalized)
  const totalGenreEntries = Object.values(genreCount).reduce((a, b) => a + b, 0) || 1;
  const genreDistribution = {};
  for (const [genre, count] of Object.entries(genreCount)) {
    genreDistribution[genre] = count / totalGenreEntries;
  }

  // Language distribution
  const totalLangEntries = Object.values(langCount).reduce((a, b) => a + b, 0) || 1;
  const languageDistribution = {};
  for (const [lang, count] of Object.entries(langCount)) {
    languageDistribution[lang] = count / totalLangEntries;
  }

  return {
    skipRate,
    replayRate,
    avgSessionDuration: totalDuration / n,
    engagementScore,
    skippedSongIds,
    replayedSongIds,
    genreDistribution,
    languageDistribution,
    avgEnergy: totalEnergy / n,
    avgValence: totalValence / n,
    listeningTimeOfDay,
  };
}


// ────────────────────────────────────────────────────────────────
// 4. MOOD CLASSIFICATION — WEIGHTED SCORING
// ────────────────────────────────────────────────────────────────

/**
 * Weights for different signal sources in mood classification.
 * These can be tuned for optimal accuracy.
 */
const CLASSIFICATION_WEIGHTS = {
  genreSignal:    0.30,   // Genre-based mood mapping
  titleSignal:    0.15,   // Song name sentiment
  energySignal:   0.15,   // Average energy level
  valenceSignal:  0.15,   // Happiness/valence estimation
  timeSignal:     0.10,   // Time-of-day context
  behaviorSignal: 0.10,   // Skip/replay/engagement patterns
  nostalgiaSignal:0.05,   // Year/age-based nostalgia
};

/**
 * Time-of-day mood biases.
 * Certain moods are more likely at certain times.
 */
const TIME_MOOD_BIAS = {
  morning:   { happy: 0.3, energetic: 0.2, focus: 0.3, calm: 0.1 },
  afternoon: { focus: 0.3, happy: 0.2, energetic: 0.2, calm: 0.1 },
  evening:   { calm: 0.3, romantic: 0.2, nostalgic: 0.2, happy: 0.1 },
  night:     { calm: 0.3, nostalgic: 0.2, romantic: 0.2, sad: 0.1 },
};

/**
 * Energy-to-mood mapping.
 * Maps energy levels (0-1) to mood probabilities.
 */
function energyToMoodScores(energy) {
  if (energy > 0.7) return { energetic: 0.5, happy: 0.3, angry: 0.2 };
  if (energy > 0.5) return { happy: 0.4, energetic: 0.3, romantic: 0.1 };
  if (energy > 0.3) return { calm: 0.3, romantic: 0.3, focus: 0.2, nostalgic: 0.1 };
  return { calm: 0.4, focus: 0.3, sad: 0.2 };
}

/**
 * Valence-to-mood mapping.
 * Maps valence/happiness (0-1) to mood probabilities.
 */
function valenceToMoodScores(valence) {
  if (valence > 0.7) return { happy: 0.5, energetic: 0.2, romantic: 0.2 };
  if (valence > 0.5) return { happy: 0.3, calm: 0.2, romantic: 0.2, nostalgic: 0.1 };
  if (valence > 0.3) return { sad: 0.3, nostalgic: 0.3, calm: 0.2 };
  return { sad: 0.5, angry: 0.2, nostalgic: 0.2 };
}

/**
 * Main mood classification function.
 * Takes the last N songs from enriched history and returns a ranked mood list.
 *
 * @param {Array} history — enriched listening history entries
 * @returns {{ dominantMood, moodScores, confidence, insights, behavior }}
 */
export function classifyMood(history) {
  if (!history || history.length === 0) {
    return {
      dominantMood: null,
      moodScores: {},
      confidence: 0,
      insights: [],
      behavior: analyzeBehavior([]),
    };
  }

  const recent = history.slice(0, 50);
  const behavior = analyzeBehavior(recent);

  // Initialize mood scores
  const moodScores = {};
  for (const moodId of Object.keys(MOOD_CATEGORIES)) {
    moodScores[moodId] = 0;
  }

  // ── Signal 1: Genre-based ──
  for (const entry of recent) {
    const features = extractSongFeatures(entry.song);
    if (!features) continue;

    for (const [mood, score] of Object.entries(features.genreMoodScores)) {
      if (moodScores[mood] !== undefined) {
        moodScores[mood] += score * CLASSIFICATION_WEIGHTS.genreSignal / recent.length;
      }
    }

    // ── Signal 2: Title sentiment ──
    for (const [mood, count] of Object.entries(features.titleMoodScores)) {
      if (count > 0 && moodScores[mood] !== undefined) {
        moodScores[mood] += (count * 0.05) * CLASSIFICATION_WEIGHTS.titleSignal;
      }
    }

    // ── Signal 6: Nostalgia ──
    if (features.ageFactor > 0.3) {
      moodScores.nostalgic += features.ageFactor * CLASSIFICATION_WEIGHTS.nostalgiaSignal / recent.length;
    }
  }

  // ── Signal 3: Energy-based ──
  const energyScores = energyToMoodScores(behavior.avgEnergy);
  for (const [mood, weight] of Object.entries(energyScores)) {
    if (moodScores[mood] !== undefined) {
      moodScores[mood] += weight * CLASSIFICATION_WEIGHTS.energySignal;
    }
  }

  // ── Signal 4: Valence-based ──
  const valenceScores = valenceToMoodScores(behavior.avgValence);
  for (const [mood, weight] of Object.entries(valenceScores)) {
    if (moodScores[mood] !== undefined) {
      moodScores[mood] += weight * CLASSIFICATION_WEIGHTS.valenceSignal;
    }
  }

  // ── Signal 5: Time-of-day ──
  const timeBias = TIME_MOOD_BIAS[behavior.listeningTimeOfDay] || TIME_MOOD_BIAS.evening;
  for (const [mood, weight] of Object.entries(timeBias)) {
    if (moodScores[mood] !== undefined) {
      moodScores[mood] += weight * CLASSIFICATION_WEIGHTS.timeSignal;
    }
  }

  // ── Signal 6: Behavior (skip = dissatisfaction, replay = strong signal) ──
  if (behavior.skipRate > 0.3) {
    // High skip rate may indicate agitation or restlessness
    moodScores.angry += 0.05 * CLASSIFICATION_WEIGHTS.behaviorSignal;
  }
  if (behavior.replayRate > 0.2) {
    // Replaying songs = strong emotional connection
    moodScores.nostalgic += 0.05 * CLASSIFICATION_WEIGHTS.behaviorSignal;
    moodScores.romantic += 0.03 * CLASSIFICATION_WEIGHTS.behaviorSignal;
  }
  if (behavior.engagementScore > 0.7) {
    // High engagement = content with mood, boost dominant
    const topMood = Object.entries(moodScores).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (topMood) moodScores[topMood] += 0.05;
  }

  // ── Normalize scores ──
  const totalScore = Object.values(moodScores).reduce((a, b) => a + b, 0) || 1;
  const normalizedScores = {};
  for (const [mood, score] of Object.entries(moodScores)) {
    normalizedScores[mood] = Math.round((score / totalScore) * 100);
  }

  // Sort and determine dominant mood
  const sorted = Object.entries(normalizedScores).sort((a, b) => b[1] - a[1]);
  const dominantMood = sorted[0]?.[0] || 'calm';
  const confidence = sorted[0]?.[1] || 0;

  // ── Generate insights ──
  const insights = getMoodInsights(dominantMood, behavior, sorted);

  return {
    dominantMood,
    moodScores: normalizedScores,
    confidence,
    insights,
    behavior,
    sortedMoods: sorted,
  };
}


// ────────────────────────────────────────────────────────────────
// 5. RECOMMENDATION QUERY GENERATION
// ────────────────────────────────────────────────────────────────

/**
 * Generate optimal search queries for recommendations based on mood + behavior.
 *
 * @param {string} moodId — the detected mood
 * @param {object} behavior — behavior analysis results
 * @param {boolean} improve — whether to suggest "improvement" songs (e.g. uplift from sadness)
 * @returns {string[]} — array of search queries
 */
export function generateRecommendationQueries(moodId, behavior, improve = false) {
  const mood = MOOD_CATEGORIES[moodId];
  if (!mood) return ['trending songs 2025'];

  const baseQueries = improve ? mood.improveQueries : mood.queries;

  // Personalize with dominant language
  const topLang = Object.entries(behavior.languageDistribution || {})
    .sort((a, b) => b[1] - a[1])[0]?.[0];

  const personalizedQueries = baseQueries.map(q => {
    if (topLang && topLang !== 'unknown' && !q.includes(topLang)) {
      return `${q} ${topLang}`;
    }
    return q;
  });

  return personalizedQueries;
}


// ────────────────────────────────────────────────────────────────
// 6. HUMAN-READABLE INSIGHTS
// ────────────────────────────────────────────────────────────────

function getMoodInsights(dominantMood, behavior, sortedMoods) {
  const insights = [];

  // Genre insight
  const topGenres = Object.entries(behavior.genreDistribution || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([g]) => g);
  if (topGenres.length > 0) {
    insights.push({
      icon: '🎵',
      text: `Your recent genres: ${topGenres.join(', ')}`,
      type: 'genre',
    });
  }

  // Energy insight
  if (behavior.avgEnergy > 0.65) {
    insights.push({ icon: '⚡', text: 'High energy detected — your music has been intense!', type: 'energy' });
  } else if (behavior.avgEnergy < 0.35) {
    insights.push({ icon: '🌙', text: 'Low energy vibes — you\'re in a mellow zone.', type: 'energy' });
  }

  // Skip rate insight
  if (behavior.skipRate > 0.3) {
    insights.push({ icon: '⏭️', text: `You skipped ${Math.round(behavior.skipRate * 100)}% of songs — still searching for the right vibe.`, type: 'behavior' });
  }

  // Replay insight
  if (behavior.replayRate > 0.15) {
    insights.push({ icon: '🔁', text: `You replayed ${Math.round(behavior.replayRate * 100)}% of songs — strong emotional connection!`, type: 'behavior' });
  }

  // Time insight
  insights.push({
    icon: behavior.listeningTimeOfDay === 'morning' ? '🌅' : behavior.listeningTimeOfDay === 'night' ? '🌙' : '🕐',
    text: `Listening mostly in the ${behavior.listeningTimeOfDay}`,
    type: 'time',
  });

  // Secondary mood
  if (sortedMoods.length > 1 && sortedMoods[1][1] > 10) {
    const secondMood = MOOD_CATEGORIES[sortedMoods[1][0]];
    if (secondMood) {
      insights.push({
        icon: secondMood.emoji,
        text: `Secondary mood: ${secondMood.label} (${sortedMoods[1][1]}% match)`,
        type: 'mood',
      });
    }
  }

  return insights;
}


// ────────────────────────────────────────────────────────────────
// 7. RECOMMENDATION FILTERING & SCORING
// ────────────────────────────────────────────────────────────────

/**
 * Score and filter recommendations based on mood, behavior, and history.
 *
 * @param {Array} candidates — songs from search results
 * @param {string} moodId — target mood
 * @param {object} behavior — from analyzeBehavior()
 * @param {Array} history — listening history
 * @returns {Array} — sorted, filtered recommendations
 */
export function scoreRecommendations(candidates, moodId, behavior, history) {
  if (!candidates || candidates.length === 0) return [];

  const historyIds = new Set((history || []).slice(0, 30).map(h => h.song.id));
  const moodData = MOOD_CATEGORIES[moodId];
  if (!moodData) return [];

  return candidates
    .filter(song => {
      // Remove recently skipped songs
      if (behavior.skippedSongIds?.has(song.id)) return false;
      return true;
    })
    .map(song => {
      let score = 50; // base score
      const features = extractSongFeatures(song);
      if (!features) return { song, score };

      // Boost if matches mood genre expectations
      const moodGenreScore = features.genreMoodScores[moodId] || 0;
      score += moodGenreScore * 20;

      // Boost if title matches mood
      const titleScore = features.titleMoodScores[moodId] || 0;
      score += titleScore * 10;

      // Penalize if already in recent history (promote discovery)
      if (historyIds.has(song.id)) score -= 15;

      // Boost popular tracks slightly (but not too much)
      if (features.playCount > 100000) score += 5;

      // Boost if language matches user preference
      const topLang = Object.entries(behavior.languageDistribution || {}).sort((a, b) => b[1] - a[1])[0]?.[0];
      if (topLang && features.language === topLang) score += 8;

      // Boost replayed songs' artists
      if (behavior.replayedSongIds?.has(song.id)) score += 12;

      return { song, score };
    })
    .sort((a, b) => b.score - a.score)
    .map(item => item.song);
}
