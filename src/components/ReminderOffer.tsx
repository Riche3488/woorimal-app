// 결과 화면 아래의 알림 권유. 무엇을 알리는지 먼저 말하고, 받겠다고 누를 때만 기기 권한 창을 띄운다.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { hourLabel, nearestReminderHour } from '../core/reminder';
import { requestReminderPermission } from '../data/reminder';
import type { Settings } from '../data/save';
import { C, paperCard, R, T } from '../ui/theme';
export function ReminderOffer({ updateSettings }: { updateSettings(patch: Partial<Settings>): void }) {
  const [hour] = useState(() => nearestReminderHour(new Date().getHours()));
  const [state, setState] = useState<'ask' | 'waiting' | 'on' | 'denied' | 'closed'>('ask');
  const accept = async () => {
    setState('waiting');
    const granted = await requestReminderPermission().catch(() => false);
    if (granted) updateSettings({ reminder: true, reminderHour: hour });
    setState(granted ? 'on' : 'denied');
  };
  if (state === 'closed') return null;
  if (state === 'on' || state === 'denied') return <View style={s.card}>
      <Text style={s.desc} accessibilityLiveRegion="polite">{state === 'on' ? `${hourLabel(hour)}쯤 알려 드릴게요. 설정에서 바꾸거나 끌 수 있어요.` : '알림을 켜지 않았어요. 받고 싶어지면 설정의 학습 알림에서 켤 수 있어요.'}</Text>
    </View>;
  return <View style={s.card}>
      <Text style={s.title}>내일도 이맘때 알려 드릴까요?</Text>
      <Text style={s.desc}>복습할 문제와 연속 기록을 하루 한 번, {hourLabel(hour)}쯤 알려 드려요. 공부한 날은 보내지 않아요.</Text>
      <View style={s.buttons}>
        <Pressable style={[s.button, s.no]} disabled={state === 'waiting'} onPress={() => setState('closed')} accessibilityRole="button"><Text style={s.noText}>괜찮아요</Text></Pressable>
        <Pressable style={[s.button, s.yes]} disabled={state === 'waiting'} onPress={accept} accessibilityRole="button"><Text style={s.yesText}>알림 받기</Text></Pressable>
      </View>
    </View>;
}
const s = StyleSheet.create({
  card: { ...paperCard, marginHorizontal: 20, marginBottom: 8, padding: 14, gap: 6 },
  title: { ...T.heading },
  desc: { fontSize: 13, lineHeight: 19, color: C.sub },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 4 },
  button: { flex: 1, minHeight: 44, borderRadius: R.button, alignItems: 'center', justifyContent: 'center' },
  no: { borderWidth: 1, borderColor: C.line, backgroundColor: C.bg },
  yes: { backgroundColor: C.grain },
  noText: { fontSize: 15, fontWeight: '700', color: C.sub },
  yesText: { fontSize: 15, fontWeight: '800', color: C.ink }
});
