import { emptySlots, SLOTS, type DecorationId, type Slots } from './decorations';
import type { SaveData } from '../data/save';

// 장면 너비에 대한 중심 좌표. 그림 크기도 같은 비율이라 화면이 바뀌어도 배치가 유지된다.
export const DECORATION_SIZE = 0.2;
export type DecorationPosition = { x: number; y: number };
export type DecorationPositions = Partial<Record<DecorationId, DecorationPosition>>;
export type BarnLayout = { equipped: Slots; positions: DecorationPositions };

export function normalizePosition(raw: unknown): DecorationPosition | undefined {
  if (!raw || typeof raw !== 'object') return;
  const { x, y } = raw as DecorationPosition;
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const half = DECORATION_SIZE / 2;
  const clamp = (v: number) => Math.max(half, Math.min(1 - half, v));
  return { x: clamp(x), y: clamp(y) };
}

export function readDecorationPositions(raw: unknown, unlocked: DecorationId[]): DecorationPositions {
  const positions: DecorationPositions = {};
  if (!raw || typeof raw !== 'object') return positions;
  for (const id of unlocked) {
    const position = normalizePosition((raw as Record<string, unknown>)[id]);
    if (position) positions[id] = position;
  }
  return positions;
}

const DEFAULT_X = [0.1, 0.51, 0.9];
const defaultPosition = (slot: number): DecorationPosition => ({ x: DEFAULT_X[slot] ?? 0.51, y: 0.88 });

export function decorationPosition(positions: DecorationPositions, id: DecorationId, slot: number): DecorationPosition {
  return normalizePosition(positions[id]) ?? defaultPosition(slot);
}

// 빈 칸에 장식을 놓는다. 그 칸의 기본 자리를 옮겨 둔 장식이 차지했으면 비어 있는 다른 기본 자리를 쓴다.
// 꽉 찼으면 null, 이미 놓였으면 그대로 돌려준다.
export function addToLayout(layout: BarnLayout, id: DecorationId): BarnLayout | null {
  if (layout.equipped.includes(id)) return layout;
  const free = layout.equipped.indexOf(null);
  if (free < 0) return null;
  const taken = layout.equipped.flatMap((other, slot) => other ? [decorationPosition(layout.positions, other, slot)] : []);
  const isFree = (p: DecorationPosition) => taken.every(t =>
    Math.abs(t.x - p.x) >= DECORATION_SIZE / 2 || Math.abs(t.y - p.y) >= DECORATION_SIZE / 2);
  const { [id]: _stale, ...positions } = layout.positions;
  const spot = isFree(defaultPosition(free)) ? undefined : DEFAULT_X.map((_, slot) => defaultPosition(slot)).find(isFree);
  return {
    equipped: layout.equipped.map((v, slot) => slot === free ? id : v),
    positions: spot ? { ...positions, [id]: spot } : positions,
  };
}

export function removeFromLayout(layout: BarnLayout, id: DecorationId): BarnLayout {
  const { [id]: _removed, ...positions } = layout.positions;
  return { equipped: layout.equipped.map(v => v === id ? null : v), positions };
}

// 도감에서 장착할 때도 편집 화면과 같은 자리 규칙을 쓴다. 잠긴 장식이거나 꽉 찼으면 그대로 둔다.
export function equipPlaced(save: SaveData, id: DecorationId): SaveData {
  if (!save.decorations.unlocked.includes(id)) return save;
  const layout = { equipped: save.decorations.equipped, positions: save.decorations.positions ?? {} };
  const next = addToLayout(layout, id);
  if (!next || next === layout) return save;
  return { ...save, decorations: { ...save.decorations, ...next } };
}

export function applyBarnLayout(save: SaveData, layout: BarnLayout): SaveData {
  const equipped = emptySlots();
  layout.equipped.slice(0, SLOTS).forEach((id, slot) => {
    if (id && save.decorations.unlocked.includes(id) && !equipped.includes(id)) equipped[slot] = id;
  });
  // 빼낸 장식의 옛 위치는 남기지 않는다. 다시 놓으면 새 자리 규칙을 따른다.
  const positions = readDecorationPositions(layout.positions, equipped.filter((id): id is DecorationId => id !== null));
  return { ...save, decorations: { ...save.decorations, equipped, positions } };
}
