import { useEffect, useState } from 'react';

// Sunucu zamanı SQLite'ta UTC olarak "YYYY-MM-DD HH:MM:SS" biçimindedir.
export function useCountdown(createdAt, totalSeconds) {
  const end = new Date(createdAt.replace(' ', 'T') + 'Z').getTime() + totalSeconds * 1000;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  return Math.max(0, Math.ceil((end - now) / 1000));
}
