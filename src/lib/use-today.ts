import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { todayKey } from './dates';

/**
 * Today's date key, kept current. A home-screen app can sit open overnight; without this, the screen you come back
 * to in the morning still thinks it's yesterday and files new entries there.
 */
export function useToday() {
  const [today, setToday] = useState(todayKey);

  useEffect(() => {
    const check = () => setToday(todayKey());
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    const timer = setInterval(check, 30_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);

  return today;
}
