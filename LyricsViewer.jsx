import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';

export default function LyricsViewer({ lyrics, activeIndex }) {
  const lineRefs = useRef([]);

  useEffect(() => {
    if (activeIndex >= 0 && lineRefs.current[activeIndex]) {
      lineRefs.current[activeIndex].scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeIndex]);

  if (!lyrics || lyrics.length === 0) {
    return <div className="lyrics-empty">No lyrics available for this track.</div>;
  }

  return (
    <div className="lyrics-viewer">
      {lyrics.map((line, index) => (
        <motion.div
          key={index}
          ref={(el) => (lineRefs.current[index] = el)}
          className={`lyric-line ${index === activeIndex ? 'lyric-active' : ''}`}
          animate={{
            opacity: index === activeIndex ? 1 : index > activeIndex ? 0.5 : 0.2,
            scale: index === activeIndex ? 1.05 : 1
          }}
          transition={{ duration: 0.3 }}
        >
          {line.text}
        </motion.div>
      ))}
    </div>
  );
}
