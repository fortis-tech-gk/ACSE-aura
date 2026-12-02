import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Contact } from '@/lib/meet-info';
import { callNumber, openWhatsApp } from '@/lib/phone';
import { Icon, colors } from './ui';

/** "90924 26883" */
function pretty(phone: string): string {
  return phone.length === 10 ? `${phone.slice(0, 5)} ${phone.slice(5)}` : phone;
}

/** One person: role, name, number, and Call (+ WhatsApp) buttons. Without a number it says "coming soon". */
export function ContactRow({ contact, whatsappText, whatsapp = false }: { contact: Contact; whatsappText?: string; whatsapp?: boolean }) {
  const has = !!contact.phone;
  return (
    <View style={s.row}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.role}>{contact.role}</Text>
        <Text style={s.name}>{contact.name || 'Details coming soon'}</Text>
        {has ? <Text style={s.phone}>{pretty(contact.phone)}</Text> : null}
      </View>
      {has ? (
        <View style={s.actions}>
          {whatsapp ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`WhatsApp ${contact.name}`}
              onPress={() => openWhatsApp(contact.phone, whatsappText)}
              style={({ pressed }) => [s.action, s.chat, pressed && { opacity: 0.8 }]}
              hitSlop={6}
            >
              <Icon name="chat" size={20} color={colors.green} />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Call ${contact.name}`}
            onPress={() => callNumber(contact.phone)}
            style={({ pressed }) => [s.action, s.call, pressed && { opacity: 0.8 }]}
            hitSlop={6}
          >
            <Icon name="phone" size={20} color={colors.goldBright} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 13 },
  role: { fontSize: 11, fontWeight: '900', color: colors.goldDeep, letterSpacing: 1, textTransform: 'uppercase' },
  name: { fontSize: 16, fontWeight: '800', color: colors.text, marginTop: 2 },
  phone: { fontSize: 14, color: colors.muted, marginTop: 1, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', gap: 8 },
  action: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  call: { backgroundColor: colors.navy },
  chat: { backgroundColor: colors.greenSoft },
});
