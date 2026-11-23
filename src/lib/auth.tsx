import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { setDayEnd } from './dates';
import { supabase } from './supabase';

type AuthState = { session: Session | null; loading: boolean };

/** Minutes after midnight the day ends (first saved as `habit_day_end`, when only habits used it). */
const dayEndFrom = (s: Session | null) => Number(s?.user.user_metadata?.day_end ?? s?.user.user_metadata?.habit_day_end ?? 0);

const AuthContext = createContext<AuthState>({ session: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, loading: true });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setState({ session: data.session, loading: false }));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setState({ session, loading: false }));
    return () => data.subscription.unsubscribe();
  }, []);

  // Kept on the account (not the database), so it follows you to any device. Set before the screens render.
  setDayEnd(dayEndFrom(state.session));

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** When your day ends (food, workouts, weigh-ins and habits), in minutes after midnight (0 = midnight, 180 = 3 AM), and a way to change it. */
export function useDayEnd() {
  const { session } = useAuth();
  const minutes = dayEndFrom(session);
  const save = async (next: number) => {
    const { error } = await supabase.auth.updateUser({ data: { day_end: next } });
    if (error) throw error;
  };
  return [minutes, save] as const;
}
