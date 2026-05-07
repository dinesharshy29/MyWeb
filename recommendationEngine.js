import { calculateCosineSimilarity } from './similarityScore';

export const analyzePromptToVector = (prompt) => {
  // NLP intent extraction stub mapping descriptions to objective audio vectors
  let Energy = 0.5;
  let Valence = 0.5;
  let Instrumentalness = 0.5;

  const lower = prompt.toLowerCase();
  
  if (lower.includes('coding') && lower.includes('night')) {
    Energy = 0.4;
    Valence = 0.3;
    Instrumentalness = 0.9;
  } else if (lower.includes('workout') || lower.includes('energetic')) {
    Energy = 0.9;
    Valence = 0.8;
    Instrumentalness = 0.1;
  }
  
  // Return stub 12D vector based on intent mapping
  return [Energy, 0.5, Valence, 0.5, 0.5, Instrumentalness, 0.1, 0.1, 0.5, 0.5, 0.5, 0.5];
};

export const generateSmartPlaylist = async (prompt) => {
  const targetVector = analyzePromptToVector(prompt);
  
  // MOCK: calculate similarity against fake database
  const mockDatabase = [
    { name: 'Neon Chill', artist: 'Synthboi', vector: [0.4, 0.5, 0.3, 0.5, 0.5, 0.9, 0.1, 0.1, 0.5, 0.5, 0.5, 0.5] },
    { name: 'Gym Anthem', artist: 'IronLift', vector: [0.95, 0.5, 0.8, 0.5, 0.5, 0.1, 0.1, 0.1, 0.5, 0.5, 0.5, 0.5] }
  ];

  const results = mockDatabase.map(track => {
    return {
      ...track,
      score: calculateCosineSimilarity(targetVector, track.vector).toFixed(2)
    };
  });
  
  // Sort descending by score
  return results.sort((a,b) => b.score - a.score);
};
