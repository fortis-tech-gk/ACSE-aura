import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useAthleteSession } from '@/lib/athlete-session';
import { usePedSession } from '@/lib/ped-session';
import { api } from '@/lib/api';
import { SNOOZE_MS, readPromptState, updatePromptState, type FeedbackRole } from '@/lib/app-feedback';
import { Icon, colors } from '@/components/ui';

/**
 * "Give your feedback" pop-up (migration 0090). Mounted on the athlete tabs and the PED home.
 * Every time the app opens (start, or back from the background) it asks — unless this person
 * already sent feedback, tapped "Don't ask again", or tapped "Ask me later" less than 5 hours ago.
 */
export function FeedbackPrompt({ role }: { role: FeedbackRole }) {
  const athlete = useAthleteSession();
  const ped = usePedSession();
  const pathname = usePathname();
  const id = role === 'ped' ? ped.info?.college.id : athlete.me?.athlete.id;
  const signedIn = role === 'ped' ? ped.status === 'signedIn' : athlete.status === 'signedIn';
  const pedCall = ped.call;
  const [open, setOpen] = useState(false);
  const checking = useRef(false);
  const pathRef = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  const check = useCallback(async () => {
    if (!signedIn || !id || checking.current) return;
    checking.current = true;
    try {
      const st = await readPromptState(role, id);
      if (st.submitted || st.never || (st.snoozeUntil && st.snoozeUntil > Date.now())) return;
      const path = role === 'ped' ? '/ped/feedback' : '/athlete/feedback';
      const r =
        role === 'ped'
          ? await pedCall<{ submitted: boolean }>(path)
          : await api<{ submitted: boolean }>(path, { token: athlete.token });
      if (r.submitted) {
        await updatePromptState(role, id, { submitted: true });
        return;
      }
      // not on top of the form itself (e.g. opened from the push)
      if (pathRef.current.startsWith('/feedback')) return;
      setOpen(true);
    } catch {
      // offline or server busy: ask next time
    } finally {
      checking.current = false;
    }
  }, [signedIn, id, role, pedCall, athlete.token]);

  useEffect(() => {
    // a moment after opening, so the screen (and a tapped notification) settles first
    const t = setTimeout(check, 1500);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setTimeout(check, 1500);
    });
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [check]);

  if (!open || !id) return null;

  async function choose(choice: 'give' | 'later' | 'never') {
    setOpen(false);
    if (!id) return;
    if (choice === 'never') await updatePromptState(role, id, { never: true });
    // "Give feedback" also waits 5 hours, in case they leave the form without sending
    else await updatePromptState(role, id, { snoozeUntil: Date.now() + SNOOZE_MS });
    if (choice === 'give') router.push('/feedback' as any);
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => choose('later')}>
      <View style={s.backdrop}>
        <View style={s.card}>
          <View style={s.icon}>
            <Icon name="star" size={30} color={colors.goldBright} />
          </View>
          <Text style={s.title}>Give your feedback</Text>
          <Text style={s.body}>
            {role === 'ped'
              ? 'How did the AURA Athletes app work for you as PED? It takes one minute and helps us improve it for the next meet.'
              : 'How did the AURA Athletes app work for you at the meet? It takes one minute and helps us improve it.'}
          </Text>
          <Pressable style={[s.btn, s.primary]} onPress={() => choose('give')} accessibilityRole="button">
            <Text style={s.primaryText}>Give feedback</Text>
          </Pressable>
          <Pressable style={[s.btn, s.secondary]} onPress={() => choose('later')} accessibilityRole="button">
            <Text style={s.secondaryText}>Ask me later</Text>
          </Pressable>
          <Pressable style={s.btn} onPress={() => choose('never')} accessibilityRole="button">
            <Text style={s.ghostText}>Don&apos;t ask again</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(10,18,36,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 380, backgroundColor: colors.bg, borderRadius: 22, padding: 22, alignItems: 'center', gap: 10, borderBottomWidth: 3, borderBottomColor: colors.gold },
  icon: { width: 58, height: 58, borderRadius: 18, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '900', color: colors.navy, marginTop: 4 },
  body: { fontSize: 15, color: colors.text, textAlign: 'center', lineHeight: 21, marginBottom: 6 },
  btn: { width: '100%', paddingVertical: 13, borderRadius: 14, alignItems: 'center' },
  primary: { backgroundColor: colors.gold, borderBottomWidth: 2, borderBottomColor: colors.goldDeep },
  primaryText: { color: colors.navy, fontWeight: '900', fontSize: 16 },
  secondary: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  secondaryText: { color: colors.navy, fontWeight: '800', fontSize: 15 },
  ghostText: { color: colors.muted, fontWeight: '700', fontSize: 14 },
});
