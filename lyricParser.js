export const parseLRC = (lrcString) => {
  const lines = lrcString.split('\n');
  const parsed = [];
  
  const timeExp = /\[(\d{2}):(\d{2}\.\d{2})\]/;
  
  lines.forEach((line) => {
    const match = timeExp.exec(line);
    if (match) {
      const minutes = parseInt(match[1], 10);
      const seconds = parseFloat(match[2]);
      const timeInSeconds = minutes * 60 + seconds;
      const text = line.replace(timeExp, '').trim();
      
      parsed.push({ time: timeInSeconds, text });
    } else {
      if (line.trim()) {
        parsed.push({ time: null, text: line.trim() });
      }
    }
  });
  
  return parsed;
};
