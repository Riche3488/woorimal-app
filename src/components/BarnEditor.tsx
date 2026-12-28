import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ART } from '../../assets/art';
import { addToLayout, decorationPosition, normalizePosition, removeFromLayout, type BarnLayout, type DecorationPosition } from '../core/barn-layout';
import { DECORATIONS, SLOTS, type DecorationId } from '../core/decorations';
import { barnStage, levelFor } from '../core/growth';
import { useGame } from '../state/GameProvider';
import { C, pageColumn, paperCard, R, T } from '../ui/theme';
import { BarnDecorations } from './BarnDecorations';
import { HeroScene } from './art';

export function BarnEditor({ onClose }: { onClose(): void }) {
  const game = useGame();
  const { save } = game;
  const [draft, setDraft] = useState<BarnLayout>(() => ({
    equipped: [...save.decorations.equipped], positions: { ...save.decorations.positions },
  }));
  const [selected, setSelected] = useState<DecorationId | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const pending = useRef(false);
  const used = draft.equipped.filter(Boolean).length;
  const move = (id: DecorationId, position: DecorationPosition) => {
    if (pending.current) return;
    setDraft(prev => ({ ...prev, positions: { ...prev.positions, [id]: position } }));
  };
  // 빠르게 연달아 눌러도 앞선 변경 위에 쌓이도록 최신 초안(prev)에서 계산한다.
  const nudge = (dx: number, dy: number) => {
    if (!selected || pending.current) return;
    setDraft(prev => {
      const p = decorationPosition(prev.positions, selected, prev.equipped.indexOf(selected));
      return { ...prev, positions: { ...prev.positions, [selected]: normalizePosition({ x: p.x + dx, y: p.y + dy })! } };
    });
  };
  const choose = (id: DecorationId) => {
    if (pending.current) return;
    if (!draft.equipped.includes(id) && !draft.equipped.includes(null)) {
      return setHint(`장식은 ${SLOTS}개까지 놓을 수 있어요. 하나를 선택해 빼 주세요.`);
    }
    setDraft(prev => addToLayout(prev, id) ?? prev);
    setSelected(id);
    setHint(null);
  };
  const close = () => { if (!pending.current) onClose(); };
  const submit = async () => {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setHint(null);
    try {
      if (!game.saveBarnLayout) throw new Error('저장소가 준비되지 않았어요');
      await game.saveBarnLayout(draft);
      onClose();
    } catch {
      setHint('배치를 저장하지 못했어요. 배치 저장을 다시 눌러 주세요.');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return <Modal visible statusBarTranslucent animationType="slide" onRequestClose={close}>
    <SafeAreaView style={s.screen}>
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="취소" disabled={saving} onPress={close} style={s.button}><Text style={s.secondary}>취소</Text></Pressable>
        <Text style={s.title}>곳간 배치</Text>
        <Text style={s.count}>{used}/{SLOTS}</Text>
      </View>
      <ScrollView testID="barn-editor-scroll" scrollEnabled={!dragging && !saving} contentContainerStyle={s.content}>
        <Text style={s.help}>장식을 꾹 잡고 원하는 곳으로 옮겨 보세요.</Text>
        <View style={s.sceneFrame}><View style={s.scene}>
          <HeroScene stage={barnStage(levelFor(save.totalGrains).level)} style={StyleSheet.absoluteFill}>
            <BarnDecorations slots={draft.equipped} positions={draft.positions} editable selected={selected} disabled={saving}
              onSelect={id => { if (!pending.current) setSelected(id); }} onMove={move} onDraggingChange={setDragging} />
          </HeroScene>
        </View></View>
        <View style={s.controls}>
          <Text style={s.selectedName}>{selected ? DECORATIONS[selected].name : '옮길 장식을 선택하세요'}</Text>
          <View style={s.row}>
            {([
              ['왼쪽으로 이동', '←', -0.03, 0], ['위로 이동', '↑', 0, -0.03],
              ['아래로 이동', '↓', 0, 0.03], ['오른쪽으로 이동', '→', 0.03, 0],
            ] as const).map(([label, symbol, dx, dy]) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label}
              disabled={!selected || saving} onPress={() => nudge(dx, dy)} style={[s.arrow, (!selected || saving) && s.disabled]}>
              <Text style={s.arrowText}>{symbol}</Text>
            </Pressable>)}
            <Pressable accessibilityRole="button" disabled={!selected || saving} onPress={() => {
              if (selected) setDraft(prev => removeFromLayout(prev, selected));
              setSelected(null);
              setHint(null);
            }} style={[s.button, (!selected || saving) && s.disabled]}><Text style={s.secondary}>빼기</Text></Pressable>
          </View>
        </View>
        {hint && <Text accessibilityLiveRegion="polite" style={s.hint}>{hint}</Text>}
        <View style={s.row}>
          <Text style={s.selectedName}>모은 장식</Text>
          <Pressable accessibilityRole="button" disabled={saving} onPress={() => {
            setDraft(prev => ({ ...prev, positions: {} }));
            setHint(null);
          }} style={s.button}><Text style={s.secondary}>기본 위치로</Text></Pressable>
        </View>
        {save.decorations.unlocked.length === 0 && <Text style={s.help}>문제를 풀며 장식을 모아 보세요. 모은 장식은 여기에 나타나요.</Text>}
        <View style={s.palette}>
          {save.decorations.unlocked.map(id => <Pressable key={id} accessibilityRole="button" accessibilityLabel={`${DECORATIONS[id].name} 선택`}
            accessibilityState={{ selected: id === selected, disabled: saving }} disabled={saving} onPress={() => choose(id)}
            style={[s.prop, draft.equipped.includes(id) && s.placed, id === selected && s.chosen]}>
            <Image source={ART.decoration[id]} contentFit="contain" accessible={false} style={s.thumb} />
            <Text style={s.propName}>{DECORATIONS[id].name}</Text>
            <Text style={s.propStatus}>{draft.equipped.includes(id) ? '배치 중' : '눌러서 놓기'}</Text>
          </Pressable>)}
        </View>
      </ScrollView>
      <View style={s.footer}>
        <Pressable accessibilityRole="button" accessibilityLabel="배치 저장" accessibilityState={{ disabled: saving, busy: saving }}
          disabled={saving} onPress={() => { void submit(); }} style={[s.save, saving && s.disabled]}>
          <Text style={s.saveText}>{saving ? '저장 중…' : '배치 저장'}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  </Modal>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  header: { ...pageColumn, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8 },
  title: { ...T.title, fontSize: 22 },
  count: { ...T.num, fontSize: 18, minWidth: 48, textAlign: 'center' },
  content: { ...pageColumn, padding: 16, gap: 14 },
  help: { ...T.caption, lineHeight: 20, textAlign: 'center' },
  sceneFrame: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  scene: { width: '100%', aspectRatio: 1, overflow: 'hidden', borderRadius: 24, backgroundColor: C.grainSoft, borderWidth: 1, borderColor: C.line },
  controls: { ...paperCard, padding: 12, alignItems: 'center', gap: 8 },
  selectedName: { ...T.heading, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  button: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center' },
  secondary: { color: C.sub, fontWeight: '700', fontSize: 14 },
  arrow: { width: 44, height: 44, borderRadius: 12, backgroundColor: C.grainSoft, alignItems: 'center', justifyContent: 'center' },
  arrowText: { fontSize: 24, color: C.ink },
  disabled: { opacity: 0.45 },
  hint: { fontSize: 14, color: C.accent, fontWeight: '700', lineHeight: 21 },
  palette: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  prop: { ...paperCard, width: '30%', flexGrow: 1, padding: 8, alignItems: 'center', gap: 4, borderWidth: 2, borderColor: C.line },
  placed: { backgroundColor: C.grainSoft },
  chosen: { borderColor: C.accent },
  thumb: { width: 64, height: 64 },
  propName: { color: C.ink, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  propStatus: { color: C.sub, fontSize: 11 },
  footer: { ...pageColumn, paddingHorizontal: 18, paddingVertical: 12, borderTopWidth: 1, borderColor: C.line },
  save: { minHeight: 50, borderRadius: R.button, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: C.grainLight, fontSize: 17, fontWeight: '700' },
});
