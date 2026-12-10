import React, { useMemo, useState } from 'react';
import { Alert, Linking, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useAthleteSession } from '@/lib/athlete-session';
import { usePedSession } from '@/lib/ped-session';
import { CERT_ACS_LOGO, CERT_VTU_LOGO } from '@/lib/certificate-assets';
import RESULTS from '@/lib/top3-results.json';
import { AppHeader, Button, Card, Icon, ListRow, Muted, Screen, Segmented, colors, fonts } from '@/components/ui';

/**
 * Medal winners (top 3) of every event of Dr. ACS-AURA 2026, after the meet.
 * The results are bundled with the app (lib/top3-results.json, exported from the official
 * result sheets on 10 Dec 2026), so this screen works with no internet and no server.
 * Save as PDF prints the filtered list on the phone; the version with photos is a file on
 * the public download bucket (same file as the website's "Download results" button).
 */

type Person = { name: string; bib: number | null };
type Podium = Person & { place: number; college: string; collegeCode: string; mark: string; runners?: Person[] };
type Ev = { code: string; name: string; gender: string | null; category: string; when: string | null; wind: string | null; podium: Podium[] };

const EVENTS = (RESULTS as { events: Ev[] }).events;
export const MEDAL_PDF_URL = 'https://storage.googleapis.com/aura-2026-apps/results/Dr-ACS-AURA-2026-Medal-Winners.pdf';

type G = 'all' | 'men' | 'women' | 'mixed';
type K = 'all' | 'track' | 'field' | 'relay' | 'other';
const KIND = (c: string): K =>
  c === 'relay' ? 'relay' : c.startsWith('field') ? 'field' : c.startsWith('track') ? 'track' : 'other';
const PLACE = ['', '1st · Gold', '2nd · Silver', '3rd · Bronze'];
const MEDAL = ['', '#e9c768', '#c9ccd3', '#e0a46b'];
const GENDER: Record<string, string> = { men: 'Men', women: 'Women', mixed: 'Mixed' };

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function pdfHtml(list: Ev[], filterText: string): string {
  const rows = list
    .map(
      (e) => `<section><h2>${esc(e.name)}${e.gender && !new RegExp(GENDER[e.gender] || '^$', 'i').test(e.name) ? ` · ${GENDER[e.gender]}` : ''}<span>${esc(e.code)}</span></h2>
      <table><thead><tr><th style="width:16%">Position</th><th>Name</th><th style="width:34%">College</th><th style="width:14%">Performance</th></tr></thead><tbody>
      ${e.podium
        .map(
          (p) => `<tr class="p${p.place}"><td class="pos">${esc(PLACE[p.place] || p.place)}</td>
          <td><b>${esc(p.runners?.length ? `${p.collegeCode} relay team` : p.name)}</b>${p.bib ? ` <small>Bib ${p.bib}</small>` : ''}${
            p.runners?.length ? `<div class="sub">${p.runners.map((r, i) => `${i + 1}. ${esc(r.name)}`).join(' · ')}</div>` : ''
          }</td><td>${esc(p.college)}</td><td class="mk">${esc(p.mark)}</td></tr>`
        )
        .join('')}</tbody></table></section>`
    )
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  @page { size: A4; margin: 12mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 11px; margin: 0; }
  .hdr { display: flex; align-items: center; gap: 10px; border-bottom: 3px double #111; padding-bottom: 6px; }
  .hdr img { width: 54px; height: 54px; object-fit: contain; }
  .hc { flex: 1; text-align: center; line-height: 1.35; }
  .u { font-size: 14px; font-weight: 900; } .m { font-size: 12px; font-weight: 800; } .b { font-size: 12px; font-weight: 800; color: #9f1239; }
  .banner { text-align: center; font-size: 15px; font-weight: 900; letter-spacing: 1px; border: 2px solid #111; padding: 5px; background: #f3f4f6; margin: 8px 0 4px; }
  .flt { text-align: center; font-size: 10px; color: #4b5563; margin-bottom: 6px; }
  section { break-inside: avoid; margin-top: 8px; }
  h2 { font-size: 12px; background: #0f1e3d; color: #fff; padding: 4px 8px; margin: 0; display: flex; justify-content: space-between; }
  h2 span { color: #e9c768; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #9ca3af; padding: 4px 6px; text-align: left; vertical-align: top; }
  th { background: #e5e7eb; font-size: 10px; }
  td.pos { font-weight: 900; } td.mk { font-weight: 800; }
  tr.p1 td.pos { background: #fde68a; } tr.p2 td.pos { background: #e5e7eb; } tr.p3 td.pos { background: #fed7aa; }
  small, .sub { color: #4b5563; font-size: 9.5px; } .sub { margin-top: 2px; }
  .foot { margin-top: 10px; font-size: 9px; color: #6b7280; text-align: center; }
  </style></head><body>
  <div class="hdr"><img src="${CERT_VTU_LOGO}"><div class="hc"><div class="u">VISVESVARAYA TECHNOLOGICAL UNIVERSITY, BELAGAVI</div>
  <div class="m">28th VTU Inter-Collegiate State Level Athletic Meet 2026</div><div class="b">Dr. ACS-AURA 2026 · 7–10 December 2026</div>
  <div style="font-size:10px">Organised by Dr. ACS College of Engineering, Bengaluru</div></div><img src="${CERT_ACS_LOGO}"></div>
  <div class="banner">MEDAL WINNERS — TOP 3 OF EVERY EVENT</div>
  <div class="flt">${esc(filterText)} · ${list.length} event${list.length === 1 ? '' : 's'}</div>
  ${rows}
  <div class="foot">Official results of the finals as published by the organising committee · AURA Athletes app</div>
  </body></html>`;
}

export default function MedalWinnersScreen() {
  const athlete = useAthleteSession();
  const ped = usePedSession();
  const [gender, setGender] = useState<G>('all');
  const [kind, setKind] = useState<K>('all');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EVENTS.filter(
      (e) =>
        (gender === 'all' || e.gender === gender) &&
        (kind === 'all' || KIND(e.category) === kind) &&
        (!q ||
          `${e.name} ${e.code}`.toLowerCase().includes(q) ||
          e.podium.some((p) => `${p.name} ${p.college} ${p.collegeCode} ${(p.runners || []).map((r) => r.name).join(' ')}`.toLowerCase().includes(q)))
    );
  }, [gender, kind, query]);

  const filterText = [
    gender === 'all' ? 'All genders' : GENDER[gender],
    kind === 'all' ? 'all events' : { track: 'track events', field: 'field events', relay: 'relays', other: 'road & combined events' }[kind],
    query.trim() ? `matching "${query.trim()}"` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  async function savePdf() {
    if (!list.length) return;
    setBusy(true);
    try {
      const { uri } = await Print.printToFileAsync({ html: pdfHtml(list, filterText) });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Medal Winners — Dr. ACS-AURA 2026' });
      } else {
        Alert.alert('Saved', 'PDF created, but this device cannot open the share sheet.');
      }
    } catch {
      Alert.alert('Could not create the PDF', 'Please try again in a moment.');
    } finally {
      setBusy(false);
    }
  }

  const account =
    ped.status === 'signedIn'
      ? { title: 'PED home', sub: 'Your college login', go: '/ped' }
      : athlete.status === 'signedIn'
        ? { title: 'My pass & events', sub: 'Your athlete account', go: '/pass' }
        : { title: 'Athlete / PED login', sub: 'Sign in to your account', go: '/login' };

  return (
    <Screen edges={['bottom']} header={<AppHeader eyebrow="Dr. ACS-AURA 2026" title="Medal Winners" subtitle="Top 3 of every event · 7–10 Dec 2026" />}>
      <Card style={s.thanks}>
        <Icon name="trophy" size={30} color={colors.goldDeep} />
        <View style={{ flex: 1 }}>
          <Text style={s.thanksTitle}>Thank you for being part of AURA 2026!</Text>
          <Muted>The meet is over. Here are the official medal winners of all {EVENTS.length} events — they stay in the app even without internet.</Muted>
        </View>
      </Card>

      <Segmented<G>
        value={gender}
        onChange={setGender}
        options={[
          { key: 'all', label: 'All' },
          { key: 'men', label: 'Men' },
          { key: 'women', label: 'Women' },
          { key: 'mixed', label: 'Mixed' },
        ]}
      />
      <Segmented<K>
        value={kind}
        onChange={setKind}
        options={[
          { key: 'all', label: 'All' },
          { key: 'track', label: 'Track' },
          { key: 'field', label: 'Field' },
          { key: 'relay', label: 'Relay' },
          { key: 'other', label: 'Road/Comb.' },
        ]}
      />
      <View style={s.search}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search event, athlete or college"
          placeholderTextColor={colors.muted}
          style={s.searchInput}
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
      </View>

      <View style={s.actions}>
        <Button title="Save as PDF" icon="print" variant="gold" loading={busy} onPress={savePdf} style={{ flex: 1 }} />
        <Button title="With photos" icon="share" variant="secondary" onPress={() => Linking.openURL(MEDAL_PDF_URL)} style={{ flex: 1 }} />
      </View>
      <Muted style={s.small}>
        Save as PDF uses the filters above ({list.length} event{list.length === 1 ? '' : 's'}). &quot;With photos&quot; downloads the full official PDF (needs internet).
      </Muted>

      {list.length === 0 ? (
        <Card>
          <Muted style={{ textAlign: 'center' }}>No event matches these filters.</Muted>
        </Card>
      ) : (
        list.map((e) => (
          <Card key={e.code} style={{ gap: 8 }}>
            <View style={s.evHead}>
              <Text style={s.evName}>
                {e.name}
                {e.gender && !new RegExp(GENDER[e.gender] || '^$', 'i').test(e.name) ? ` · ${GENDER[e.gender]}` : ''}
              </Text>
              <Text style={s.evCode}>{e.code}</Text>
            </View>
            {e.podium.map((p) => (
              <View key={`${e.code}-${p.place}-${p.name}`} style={s.row}>
                <View style={[s.badge, { backgroundColor: MEDAL[p.place] || colors.border }]}>
                  <Text style={s.badgeText}>{p.place}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.name}>{p.runners?.length ? `${p.collegeCode} relay team` : p.name}</Text>
                  <Muted style={s.sub}>{p.college}</Muted>
                  {p.runners?.length ? <Muted style={s.sub}>{p.runners.map((r, i) => `${i + 1}. ${r.name}`).join(' · ')}</Muted> : null}
                </View>
                <Text style={s.mark}>{p.mark}</Text>
              </View>
            ))}
          </Card>
        ))
      )}

      <Card style={{ padding: 0 }}>
        <ListRow icon="person" title={account.title} subtitle={account.sub} onPress={() => router.push(account.go as any)} />
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  thanks: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', backgroundColor: colors.goldSoft, borderColor: colors.gold },
  thanksTitle: { fontFamily: fonts.displayBold, fontSize: 15, color: colors.navy, marginBottom: 4 },
  search: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12 },
  searchInput: { height: 44, color: colors.text, fontSize: 15 },
  actions: { flexDirection: 'row', gap: 10 },
  small: { fontSize: 12, textAlign: 'center' },
  evHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  evName: { fontFamily: fonts.displayBold, fontSize: 15, color: colors.navy, flex: 1 },
  evCode: { fontSize: 11, fontWeight: '800', color: colors.goldDeep },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  badge: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontWeight: '900', color: colors.navy },
  name: { fontWeight: '700', color: colors.text, fontSize: 14 },
  sub: { fontSize: 12 },
  mark: { fontWeight: '900', color: colors.navy, fontSize: 14 },
});
