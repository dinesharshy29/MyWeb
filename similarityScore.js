export const calculateCosineSimilarity = (u, s) => {
  if (u.length !== s.length) throw new Error("Vectors must be same length");
  
  let dotProduct = 0;
  let uMagnitude = 0;
  let sMagnitude = 0;
  
  for (let i = 0; i < u.length; i++) {
    dotProduct += u[i] * s[i];
    uMagnitude += u[i] ** 2;
    sMagnitude += s[i] ** 2;
  }
  
  const magnitude = Math.sqrt(uMagnitude) * Math.sqrt(sMagnitude);
  return magnitude === 0 ? 0 : dotProduct / magnitude;
};

export const calculateFinalScore = (similarity, trendingScore, discoveryFactor) => {
  return (0.7 * similarity) + (0.2 * trendingScore) + (0.1 * discoveryFactor);
};
