// 같은 상대 좌표를 홈과 편집 화면에서 사용한다. 편집할 때만 터치를 받는다.
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { ART } from '../../assets/art';
import { DECORATION_SIZE, decorationPosition, normalizePosition, type DecorationPosition, type DecorationPositions } from '../core/barn-layout';
import { DECORATIONS, type DecorationId, type Slots } from '../core/decorations';
import { C } from '../ui/theme';

type Props = {
  slots: Slots;
  positions?: DecorationPositions;
  editable?: boolean;
  selected?: DecorationId | null;
  disabled?: boolean;
  onSelect?(id: DecorationId): void;
  onMove?(id: DecorationId, position: DecorationPosition): void;
  onDraggingChange?(dragging: boolean): void;
};

export function BarnDecorations({ slots, positions = {}, ...editing }: Props) {
  const [width, setWidth] = useState(0);
  const items = slots.flatMap((id, slot) => id ? [{ id, position: decorationPosition(positions, id, slot) }] : []);
  return <View testID="barn-canvas" pointerEvents={editing.editable ? 'box-none' : 'none'}
    onLayout={e => setWidth(e.nativeEvent.layout.width)} style={StyleSheet.absoluteFill}
    accessible={editing.editable ? undefined : items.length > 0}
    accessibilityLabel={editing.editable || !items.length ? undefined : `장착한 장식: ${items.map(({ id }) => DECORATIONS[id].name).join(', ')}`}>
    {items.map(({ id, position }) => <Decoration key={id} id={id} position={position} width={width} {...editing} />)}
  </View>;
}

const TAP_SLOP = 4; // px

function Decoration({ id, position, width, editable, selected, disabled, onSelect, onMove, onDraggingChange }:
  Omit<Props, 'slots' | 'positions'> & { id: DecorationId; position: DecorationPosition; width: number }) {
  const drag = useRef<{ x: number; y: number; origin: DecorationPosition; width: number; moved: boolean } | null>(null);
  const move = (e: GestureResponderEvent) => {
    const start = drag.current;
    if (!start || disabled || start.width <= 0) return;
    // 누르기만 한 선택은 위치를 저장하지 않는다. 그래야 기본 자리를 계속 따른다.
    if (!start.moved && Math.max(Math.abs(e.nativeEvent.pageX - start.x), Math.abs(e.nativeEvent.pageY - start.y)) < TAP_SLOP) return;
    start.moved = true;
    const next = normalizePosition({
      x: start.origin.x + (e.nativeEvent.pageX - start.x) / start.width,
      y: start.origin.y + (e.nativeEvent.pageY - start.y) / start.width,
    });
    if (next) onMove?.(id, next);
  };
  const active = selected === id;
  return <View accessible={editable} accessibilityRole={editable ? 'button' : undefined}
    accessibilityLabel={editable ? `${DECORATIONS[id].name} 이동` : undefined}
    accessibilityHint={editable ? '끌어서 옮기거나 아래 방향 버튼으로 이동하세요' : undefined}
    accessibilityState={editable ? { selected: active, disabled } : undefined}
    accessibilityActions={editable ? [{ name: 'activate', label: '장식 선택' }] : undefined}
    onAccessibilityAction={e => { if (!disabled && e.nativeEvent.actionName === 'activate') onSelect?.(id); }}
    onAccessibilityTap={() => { if (!disabled) onSelect?.(id); }}
    onStartShouldSetResponder={() => !!editable && !disabled}
    onResponderGrant={e => {
      if (disabled) return;
      onSelect?.(id);
      onDraggingChange?.(true);
      drag.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, origin: position, width, moved: false };
      // PanResponder와 같은 native responder 차단: Android ScrollView가 움직임을 가로채지 않는다.
      return true;
    }}
    onResponderMove={move}
    onResponderRelease={e => { move(e); drag.current = null; onDraggingChange?.(false); }}
    onResponderTerminate={() => { drag.current = null; onDraggingChange?.(false); }}
    onResponderTerminationRequest={() => false}
    style={[s.item, {
      left: `${(position.x - DECORATION_SIZE / 2) * 100}%`,
      top: `${(position.y - DECORATION_SIZE / 2) * 100}%`,
      zIndex: active && editable ? 100 : Math.round(position.y * 50),
    }, editable && active && s.selected]}>
    <Image source={ART.decoration[id]} contentFit="contain" accessible={false} pointerEvents="none" style={StyleSheet.absoluteFill} />
  </View>;
}

const s = StyleSheet.create({
  item: { position: 'absolute', width: `${DECORATION_SIZE * 100}%`, aspectRatio: 1 },
  selected: { borderWidth: 2, borderColor: C.accent, borderStyle: 'dashed', borderRadius: 12, backgroundColor: 'rgba(255,253,248,0.25)' },
});
