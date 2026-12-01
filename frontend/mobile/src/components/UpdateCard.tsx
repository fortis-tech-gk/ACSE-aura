/**
 * "App updates" card (Settings in the athletes app, history page in the officials app).
 * JavaScript updates are published with EAS Update (scripts/ota.sh) and download in the background at start-up;
 * this card shows what is installed and lets the user fetch and apply one right now.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Updates from 'expo-updates';
import Constants from 'expo-constants';
import { Button, Card, Muted, colors } from '@/components/ui';
import { notify } from '@/lib/officials/confirm';

export function UpdateCard() {
  const [busy, setBusy] = React.useState(false);
  const [note, setNote] = React.useState('');
  const enabled = Updates.isEnabled;
  const channel = (Updates.channel as string | null) || '';
  const id = Updates.updateId ? Updates.updateId.slice(0, 8) : null;
  const version = Constants.expoConfig?.version || '';

  async function check() {
    setBusy(true);
    setNote('');
    try {
      const r = await Updates.checkForUpdateAsync();
      if (!r.isAvailable) {
        setNote('You have the latest version.');
        return;
      }
      await Updates.fetchUpdateAsync();
      notify('Update ready', 'The app will restart now to use it.');
      setTimeout(() => Updates.reloadAsync().catch(() => {}), 800);
    } catch (e: any) {
      setNote(e?.message ? `Could not check: ${e.message}` : 'Could not check for updates. Try again with internet.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={{ gap: 10 }}>
      <Text style={s.title}>App updates</Text>
      <View style={{ gap: 2 }}>
        <Text style={s.line}>Version {version}{id ? ` · update ${id}` : ' · built-in'}</Text>
        {!!channel && <Text style={s.line}>Channel: {channel}</Text>}
      </View>
      {enabled ? (
        <>
          <Muted>Updates download by themselves when the app starts and apply the next time you open it.</Muted>
          <Button title="Check for updates" icon="refresh" variant="secondary" loading={busy} onPress={check} />
          {!!note && <Muted>{note}</Muted>}
        </>
      ) : (
        <Muted>Updates are off in this build (development or web preview).</Muted>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 16, fontWeight: '900', color: colors.navy },
  line: { fontSize: 13, fontWeight: '700', color: colors.text },
});
