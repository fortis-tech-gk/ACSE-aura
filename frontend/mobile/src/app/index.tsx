import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { APP_VARIANT } from '@/lib/config';
import { useAthleteSession } from '@/lib/athlete-session';
import { usePedSession } from '@/lib/ped-session';
import { colors } from '@/components/ui';

export default function Index() {
  const { status } = useAthleteSession();
  const ped = usePedSession();
  if (APP_VARIANT === 'officials') return <Redirect href="/officials" />;
  if (status === 'loading' || ped.status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.blue} size="large" />
      </View>
    );
  }
  // After the meet (10 Dec 2026) everyone lands on the bundled medal winners; it links on to the account screens
  return <Redirect href={"/medal-winners" as any} />;
}
