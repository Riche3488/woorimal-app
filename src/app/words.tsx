// 낱말 도감: 묶음의 낱말 가운데 몇 개를 배웠는지 숫자와 백분율로만 보인다(낱말 목록은 보이지 않는다).
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatPercent, wordProgress } from '../core/collection';
import { useGame } from '../state/GameProvider';
import { C, pageColumn, paperCard, R, T } from '../ui/theme';

function Meter({ label, n, total, help }: { label: string; n: number; total: number; help: string }) {
  const pct = formatPercent(n, total);
  return <View style={s.card} accessible accessibilityLabel={`${label} ${pct}, 낱말 ${total}개 중 ${n}개`}>
    <Text style={s.label}>{label}</Text>
    <Text style={s.pct}>{pct}</Text>
    <View style={s.track}><View style={[s.fill, { width: `${total > 0 ? Math.min(100, n / total * 100) : 0}%` }]} /></View>
    <Text style={s.count}>{n.toLocaleString('ko-KR')} / {total.toLocaleString('ko-KR')}개</Text>
    <Text style={s.help}>{help}</Text>
  </View>;
}

export default function Words() {
  const { pack, save } = useGame();
  const w = useMemo(() => wordProgress(save.progress, pack.questions, save.discoveries), [save.progress, pack.questions, save.discoveries]);
  return <SafeAreaView style={s.screen}>
    <View style={s.header}>
      <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button"><Text style={s.back}>‹ 뒤로</Text></Pressable>
      <Text style={s.title}>낱말 도감</Text>
      <View style={{ width: 48 }} />
    </View>
    <ScrollView contentContainerStyle={s.content}>
      <Meter label="배운 낱말" n={w.discovered} total={w.total} help="한 번이라도 맞힌 낱말이에요." />
      <Meter label="외운 낱말" n={w.mastered} total={w.total} help="날짜를 두고 복습까지 마친 낱말이에요." />
    </ScrollView>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  header: { ...pageColumn, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12 },
  back: { fontSize: 16, color: C.sub, fontWeight: '700', minWidth: 48 },
  title: { ...T.title, fontSize: 20 },
  content: { ...pageColumn, padding: 18, gap: 14, paddingBottom: 40 },
  card: { ...paperCard, alignItems: 'center', gap: 8, paddingVertical: 22, paddingHorizontal: 18 },
  label: { fontSize: 15, color: C.sub, fontWeight: '700' },
  pct: { ...T.num, fontSize: 44, color: C.grainDeep },
  track: { alignSelf: 'stretch', height: 10, borderRadius: R.pill, backgroundColor: C.grainSoft, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: R.pill, backgroundColor: C.grain },
  count: { ...T.num, fontSize: 16, color: C.ink },
  help: { fontSize: 13, color: C.faint, textAlign: 'center' },
});
