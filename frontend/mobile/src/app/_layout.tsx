import React, { useEffect, useRef } from 'react';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { useFonts } from 'expo-font';
import { Cinzel_700Bold, Cinzel_900Black } from '@expo-google-fonts/cinzel';
import { AthleteSessionProvider, useAthleteSession } from '@/lib/athlete-session';
import { PedSessionProvider, usePedSession } from '@/lib/ped-session';
import { APP_VARIANT } from '@/lib/config';
import { useAutoUpdate } from '@/lib/auto-update';

// Show reminders and pushes even while the app is open
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** A server push about the schedule (call room open, delay, re-draw) → refetch and reschedule reminders */
function PushRefresh() {
  const { status, refresh } = useAthleteSession();
  useEffect(() => {
    if (status !== 'signedIn') return;
    const sub = Notifications.addNotificationReceivedListener((n) => {
      const kind = (n.request.content.data as any)?.kind;
      if (kind && kind !== 'call-room-reminder') refresh();
    });
    return () => sub.remove();
  }, [status, refresh]);
  return null;
}

/**
 * Tapping an admin announcement opens the screen it names (`data.screen`, migration 0089).
 * Waits until the sessions have loaded so the start-up redirect (index → pass / ped / login)
 * does not land on top of it; each tap is handled once.
 */
const TAP_SCREENS: Record<string, string> = { 'order-of-events': '/order-of-events', events: '/events', feedback: '/feedback', 'medal-winners': '/medal-winners' };
function NotificationTapRoute() {
  const response = Notifications.useLastNotificationResponse();
  const { status } = useAthleteSession();
  const ped = usePedSession();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (APP_VARIANT === 'officials' || !response || status === 'loading' || ped.status === 'loading') return;
    const id = response.notification.request.identifier;
    if (handled.current === id) return;
    const screen = (response.notification.request.content.data as any)?.screen;
    const path = typeof screen === 'string' ? TAP_SCREENS[screen] : undefined;
    if (!path) return;
    handled.current = id;
    // My Events needs an athlete login; PEDs and logged-out users get Order of Events only
    if (path === '/events' && status !== 'signedIn') return;
    // App feedback needs an athlete or PED login
    if (path === '/feedback' && status !== 'signedIn' && ped.status !== 'signedIn') return;
    // not cancelled on re-render: `handled` already blocks a second run for this tap
    setTimeout(() => router.push(path as any), 400);
  }, [response, status, ped.status]);
  return null;
}

/** Download and apply OTA updates right away; officials only at safe moments (see lib/auto-update.ts) */
function AutoUpdate() {
  useAutoUpdate(APP_VARIANT);
  return null;
}

/**
 * One codebase builds both apps: keep each app on its own screens. Covers the top-level athlete
 * screens (login, scan, stay, settings); the officials and tab layouts guard themselves too.
 */
function VariantGuard() {
  const segments = useSegments();
  const top = segments[0] as string | undefined;
  useEffect(() => {
    if (!top) return; // the index screen redirects by variant itself
    const inOfficials = top === 'officials';
    if (APP_VARIANT === 'officials' && !inOfficials) router.replace('/officials');
    else if (APP_VARIANT !== 'officials' && inOfficials) router.replace('/');
  }, [top]);
  return null;
}

export default function RootLayout() {
  // Titles use Cinzel (the ID card's display face); until it loads they show in the system serif
  useFonts({ Cinzel_700Bold, Cinzel_900Black });
  return (
    <SafeAreaProvider>
      <AthleteSessionProvider>
        <PedSessionProvider>
        <PushRefresh />
        <NotificationTapRoute />
        <VariantGuard />
        <AutoUpdate />
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#f6f3ec' } }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="login" />
          <Stack.Screen name="scan" options={{ presentation: 'modal' }} />
          <Stack.Screen name="(tabs)" />
          {/* Opened from More, on top of the tabs, so Back returns to More */}
          <Stack.Screen name="stay" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="certificate" />
          {/* Rules open once after login (no swipe back past them) and again from More */}
          <Stack.Screen name="rules" options={{ gestureEnabled: false }} />
          <Stack.Screen name="help" />
          <Stack.Screen name="emergency" />
          {/* App feedback (0090): More, the PED home, the pop-up and the "Give feedback" push */}
          <Stack.Screen name="feedback" />
          {/* Order of Events + MQS / records: from More (athletes) and the PED home */}
          <Stack.Screen name="order-of-events" />
          <Stack.Screen name="march-past" />
          {/* After the meet: start screen for everyone, bundled top 3 of every event (works offline) */}
          <Stack.Screen name="medal-winners" />
          <Stack.Screen name="officials" />
          {/* College PED login (one login for the Men's and Women's squads) */}
          <Stack.Screen name="ped" />
        </Stack>
        </PedSessionProvider>
      </AthleteSessionProvider>
    </SafeAreaProvider>
  );
}
