import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { usePedSession } from '@/lib/ped-session';
import { confirm } from '@/lib/confirm';
import { AppHeader, Button, Card, ListRow, Muted, Screen, colors } from '@/components/ui';
import { UpdateCard } from '@/components/UpdateCard';

/** PED: app updates, help and log out (the athletes' Settings needs an athlete login) */
export default function PedSettings() {
  const { info, logout } = usePedSession();

  async function onLogout() {
    if (await confirm('Log out?', 'You will stop getting call room and result alerts on this phone.', 'Log out')) {
      await logout();
      router.replace('/login');
    }
  }

  return (
    <Screen edges={['bottom']} header={<AppHeader back eyebrow="PED · AURA Athletes" title="Settings" subtitle={info?.college.code} />}>
      <UpdateCard />

      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <ListRow icon="support" title="Technical Help" subtitle="Report any problem with this app" onPress={() => router.push('/help')} />
        <View style={{ height: 1, backgroundColor: colors.border, marginLeft: 70 }} />
        <ListRow icon="rules" title="Rules & Code of Conduct" subtitle="Meet rules, dress code, hostel and discipline" onPress={() => router.push('/rules')} />
      </Card>

      <Card style={{ gap: 10 }}>
        <Muted>Logged in as the PED of {info?.college.name || 'your college'}.</Muted>
        <Button title="Log out" icon="logout" variant="danger" onPress={onLogout} />
      </Card>
    </Screen>
  );
}
