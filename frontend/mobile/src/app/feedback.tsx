import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useAthleteSession } from '@/lib/athlete-session';
import { usePedSession } from '@/lib/ped-session';
import { api } from '@/lib/api';
import { FEEDBACK_QUESTIONS, WOULD_USE, updatePromptState, type AppFeedback, type FeedbackRole } from '@/lib/app-feedback';
import { AppHeader, Button, Card, Icon, Muted, Screen, SectionLabel, colors } from '@/components/ui';
import { FortisContact } from '@/components/FortisContact';

const MEET_FEEDBACK_URL = 'https://acse-aura.vercel.app/feedback';

function Stars({ value, onChange, label }: { value?: number; onChange: (n: number) => void; label: string }) {
  return (
    <View style={s.stars} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable
          key={n}
          onPress={() => onChange(n)}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === n }}
          accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}
          hitSlop={4}
          style={s.star}
        >
          <Icon name="star" size={30} color={value && n <= value ? colors.gold : '#d9d2c1'} />
        </Pressable>
      ))}
    </View>
  );
}

/**
 * ACS AURA x Fortis app feedback (migration 0090). A logged-in PED answers for the college,
 * otherwise the logged-in athlete. Opened from More / the PED home, the prompt and the
 * "Give feedback" push. Sending again updates the earlier answer.
 */
export default function FeedbackScreen() {
  const athlete = useAthleteSession();
  const ped = usePedSession();
  const role: FeedbackRole | null = ped.status === 'signedIn' ? 'ped' : athlete.status === 'signedIn' ? 'athlete' : null;
  const id = role === 'ped' ? ped.info?.college.id : athlete.me?.athlete.id;

  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [wouldUse, setWouldUse] = useState<AppFeedback['would_use']>(null);
  const [liked, setLiked] = useState('');
  const [improve, setImprove] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [edit, setEdit] = useState(false);

  const path = role === 'ped' ? '/ped/feedback' : '/athlete/feedback';
  const call = <T,>(method: 'GET' | 'POST', body?: unknown) =>
    role === 'ped' ? ped.call<T>(path, { method, body }) : api<T>(path, { method, body, token: athlete.token });

  useEffect(() => {
    if (!role) return;
    let live = true;
    call<{ submitted: boolean; feedback: AppFeedback | null }>('GET')
      .then((r) => {
        if (!live || !r.feedback) return;
        setRatings(r.feedback.ratings || {});
        setWouldUse(r.feedback.would_use);
        setLiked(r.feedback.liked || '');
        setImprove(r.feedback.improve || '');
        setEdit(true);
      })
      .catch(() => {})
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [role]); // eslint-disable-line react-hooks/exhaustive-deps

  if (athlete.status === 'loading' || ped.status === 'loading') return null;
  if (!role) return <Redirect href="/login" />;

  async function send() {
    setError(null);
    if (!ratings.overall) {
      setError('Please give the app an overall rating (tap the stars at the top).');
      return;
    }
    setSending(true);
    try {
      await call('POST', { ratings, wouldUse, liked, improve, platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'web' ? 'web' : 'android' });
      if (id) await updatePromptState(role!, id, { submitted: true });
      setDone(true);
    } catch (e: any) {
      setError(e?.message || 'Could not send. Please try again.');
    } finally {
      setSending(false);
    }
  }

  const header = <AppHeader back eyebrow="ACS AURA × Fortis" title="App Feedback" subtitle={role === 'ped' ? 'For the college PED' : 'Tell us how the app worked for you'} />;

  if (done) {
    return (
      <Screen edges={['bottom']} header={header}>
        <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
          <View style={s.tick}>
            <Icon name="check" size={30} color={colors.green} />
          </View>
          <Text style={s.doneTitle}>Thank you for your feedback!</Text>
          <Muted style={{ textAlign: 'center' }}>It helps the Fortis team make the app better for the next meet.</Muted>
        </Card>
        <Card style={{ gap: 10 }}>
          <Text style={s.q}>Tell us how the meet went</Text>
          <Muted>Our meet feedback form covers the track, call room, food, stay, registration and tech support.</Muted>
          <Button title="Open the meet feedback form" icon="rules" variant="gold" onPress={() => Linking.openURL(MEET_FEEDBACK_URL)} />
        </Card>
        <FortisContact />
        <Button title="Done" variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']} header={header}>
      {loading ? <ActivityIndicator color={colors.gold} style={{ marginTop: 20 }} /> : null}
      {edit ? (
        <View style={s.note}>
          <Icon name="info" size={18} color={colors.blue} />
          <Text style={s.noteText}>You already sent feedback. Change anything and send again to update it.</Text>
        </View>
      ) : null}

      <Card style={{ gap: 6, alignItems: 'center' }}>
        <Text style={[s.q, { textAlign: 'center' }]}>How would you rate the AURA Athletes app overall?</Text>
        <Stars label="Overall" value={ratings.overall} onChange={(n) => setRatings((r) => ({ ...r, overall: n }))} />
        <Muted style={{ fontSize: 12 }}>1 = Poor · 5 = Excellent</Muted>
      </Card>

      <SectionLabel>Rate each part (skip what you did not use)</SectionLabel>
      <Card style={{ gap: 14 }}>
        {FEEDBACK_QUESTIONS[role].map((q) => (
          <View key={q.key} style={{ gap: 4 }}>
            <Text style={s.label}>{q.label}</Text>
            <Stars
              label={q.label}
              value={ratings[q.key]}
              onChange={(n) =>
                setRatings((r) => {
                  const next = { ...r };
                  if (next[q.key] === n) delete next[q.key];
                  else next[q.key] = n;
                  return next;
                })
              }
            />
          </View>
        ))}
      </Card>

      <Card style={{ gap: 10 }}>
        <Text style={s.q}>Would you like to use this app at the next meet?</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {WOULD_USE.map((w) => {
            const on = wouldUse === w.key;
            return (
              <Pressable key={w.key} onPress={() => setWouldUse(on ? null : w.key)} style={[s.chip, on && s.chipOn]} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                <Text style={[s.chipText, on && { color: '#fff' }]}>{w.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card style={{ gap: 8 }}>
        <Text style={s.q}>What did you like most?</Text>
        <TextInput value={liked} onChangeText={setLiked} multiline maxLength={2000} style={s.input} placeholder="Optional" placeholderTextColor={colors.muted} />
        <Text style={[s.q, { marginTop: 6 }]}>What should we improve or add?</Text>
        <TextInput value={improve} onChangeText={setImprove} multiline maxLength={2000} style={s.input} placeholder="Optional" placeholderTextColor={colors.muted} />
      </Card>

      {error ? (
        <View style={s.error}>
          <Icon name="warning" size={18} color={colors.red} />
          <Text style={s.errorText}>{error}</Text>
        </View>
      ) : null}
      <Button title={edit ? 'Update feedback' : 'Send feedback'} icon="check" variant="gold" loading={sending} onPress={send} />
      <FortisContact />
    </Screen>
  );
}

const s = StyleSheet.create({
  stars: { flexDirection: 'row', gap: 6 },
  star: { padding: 2 },
  q: { fontSize: 15.5, fontWeight: '900', color: colors.navy },
  label: { fontSize: 14.5, fontWeight: '700', color: colors.text },
  chip: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontWeight: '800', color: colors.navy },
  input: { minHeight: 80, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, fontSize: 15, color: colors.text, textAlignVertical: 'top', backgroundColor: '#fff' },
  error: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.redSoft, borderRadius: 12, padding: 12 },
  errorText: { flex: 1, color: colors.red, fontWeight: '700', lineHeight: 20 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.blueSoft, borderRadius: 12, padding: 12 },
  noteText: { flex: 1, color: colors.blue, fontWeight: '700', lineHeight: 19 },
  tick: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { fontSize: 19, fontWeight: '900', color: colors.navy, textAlign: 'center' },
});
