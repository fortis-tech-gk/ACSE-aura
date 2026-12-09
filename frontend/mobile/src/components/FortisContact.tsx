import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { FORTIS_EMAIL, FORTIS_NAME, FORTIS_PEOPLE, mailtoUrl, whatsappUrl } from '@/lib/fortis-contact';
import { Card, colors } from '@/components/ui';

/** "This form belongs to Fortis" card with WhatsApp (wa.me) and email (mailto) buttons. Web copy: frontend/web/src/components/FortisContact.tsx */
export function FortisContact() {
  return (
    <Card style={{ gap: 10 }}>
      <Text style={s.title}>This feedback goes to Fortis</Text>
      <Text style={s.body}>
        This feedback form belongs to <Text style={{ fontWeight: '900' }}>{FORTIS_NAME}</Text>, the tech team behind the registration website, live
        results and the AURA apps, not to the college. For any problem, message us on WhatsApp or email us.
      </Text>
      {FORTIS_PEOPLE.map((p) => (
        <View key={p.phone} style={s.row}>
          <Text style={s.name}>
            {p.name} <Text style={s.phone}>· {p.phone}</Text>
          </Text>
          <Pressable onPress={() => Linking.openURL(whatsappUrl(p.phone))} style={[s.btn, s.wa]} accessibilityRole="link" accessibilityLabel={`WhatsApp ${p.name}`}>
            <Text style={[s.btnText, { color: '#166534' }]}>WhatsApp</Text>
          </Pressable>
        </View>
      ))}
      <View style={s.row}>
        <Text style={[s.phone, { flex: 1 }]} numberOfLines={1}>
          {FORTIS_EMAIL}
        </Text>
        <Pressable onPress={() => Linking.openURL(mailtoUrl())} style={[s.btn, s.mail]} accessibilityRole="link" accessibilityLabel="Email Fortis">
          <Text style={[s.btnText, { color: '#1e3a8a' }]}>Email</Text>
        </Pressable>
      </View>
    </Card>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 15.5, fontWeight: '900', color: colors.navy },
  body: { fontSize: 14, lineHeight: 20, color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  name: { flex: 1, fontSize: 14.5, fontWeight: '800', color: colors.text },
  phone: { fontSize: 14, fontWeight: '600', color: colors.muted },
  btn: { borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 },
  wa: { backgroundColor: '#dcfce7' },
  mail: { backgroundColor: '#e0e7ff' },
  btnText: { fontWeight: '800', fontSize: 14 },
});
