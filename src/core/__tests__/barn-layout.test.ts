import { defaultSave } from '../../data/save';
import { readLearningState } from '../../data/save-activity';
import { addToLayout, applyBarnLayout, decorationPosition, equipPlaced, normalizePosition, removeFromLayout } from '../barn-layout';
import type { Slots } from '../decorations';

test('legacy_slots_keep_their_positions_without_a_new_save_field', () => {
  expect(decorationPosition({}, 'kite', 0)).toEqual({ x: 0.1, y: 0.88 });
  expect(decorationPosition({}, 'kite', 2)).toEqual({ x: 0.9, y: 0.88 });
});

test('coordinates_keep_the_whole_decoration_inside_the_scene_and_reject_non_numbers', () => {
  expect(normalizePosition({ x: -2, y: 4 })).toEqual({ x: 0.1, y: 0.9 });
  expect(normalizePosition({ x: NaN, y: 0.5 })).toBeUndefined();
  expect(normalizePosition({ x: '0.5', y: null })).toBeUndefined();
  expect(normalizePosition(null)).toBeUndefined();
});

test('layout_saves_only_distinct_unlocked_decorations_and_valid_coordinates', () => {
  const save = defaultSave();
  save.decorations.unlocked = ['kite', 'magpie'];
  const next = applyBarnLayout(save, {
    equipped: ['kite', 'kite', 'magpie', 'scarecrow'] as Slots,
    positions: { kite: { x: 0.34, y: 0.68 }, magpie: { x: -1, y: 3 } },
  });
  expect(next.decorations.equipped).toEqual(['kite', null, 'magpie']);
  expect(next.decorations.positions).toEqual({ kite: { x: 0.34, y: 0.68 }, magpie: { x: 0.1, y: 0.9 } });
  expect(save.decorations.equipped).toEqual([null, null, null]);
});

test('saved_positions_survive_reload_but_unknown_locked_and_malformed_entries_do_not', () => {
  const decorations = {
    unlocked: ['kite', 'magpie'], equipped: ['kite', null, 'magpie'], seen: ['kite'],
    positions: { kite: { x: 0.33, y: 0.72 }, magpie: { x: 3, y: -1 }, scarecrow: { x: 0.5, y: 0.5 }, nope: { x: 0.2, y: 0.2 } },
  };
  const loaded = readLearningState(JSON.parse(JSON.stringify({ decorations })), new Date());
  expect(loaded.decorations.positions).toEqual({ kite: { x: 0.33, y: 0.72 }, magpie: { x: 0.9, y: 0.1 } });
  const broken = readLearningState({ decorations: { ...decorations, positions: { kite: { x: null, y: [] } } } }, new Date());
  expect(broken.decorations.positions).toBeUndefined();
});

test('layout_drops_positions_of_decorations_that_are_not_placed', () => {
  const save = defaultSave();
  save.decorations.unlocked = ['kite', 'magpie'];
  const next = applyBarnLayout(save, {
    equipped: ['kite', null, null],
    positions: { kite: { x: 0.34, y: 0.68 }, magpie: { x: 0.5, y: 0.5 } },
  });
  expect(next.decorations.positions).toEqual({ kite: { x: 0.34, y: 0.68 } });
});

test('removing_a_decoration_forgets_its_custom_position', () => {
  const layout = removeFromLayout({ equipped: ['kite', 'magpie', null], positions: { kite: { x: 0.3, y: 0.3 } } }, 'kite');
  expect(layout).toEqual({ equipped: [null, 'magpie', null], positions: {} });
});

test('a_new_decoration_takes_its_slot_default_when_that_spot_is_free', () => {
  const layout = addToLayout({ equipped: ['kite', null, null], positions: { magpie: { x: 0.2, y: 0.2 } } }, 'magpie');
  expect(layout).toEqual({ equipped: ['kite', 'magpie', null], positions: {} });
});

test('a_new_decoration_avoids_a_default_spot_already_taken_by_a_moved_one', () => {
  const layout = addToLayout({ equipped: ['scarecrow', null, null], positions: { scarecrow: { x: 0.51, y: 0.88 } } }, 'kite');
  expect(layout?.equipped).toEqual(['scarecrow', 'kite', null]);
  expect(layout?.positions.kite).toEqual({ x: 0.1, y: 0.88 });
});

test('adding_to_a_full_layout_returns_null_and_an_already_placed_one_is_unchanged', () => {
  const full = { equipped: ['kite', 'magpie', 'scarecrow'] as Slots, positions: {} };
  expect(addToLayout(full, 'watermill')).toBeNull();
  expect(addToLayout(full, 'kite')).toBe(full);
});

test('equip_places_only_unlocked_decorations_and_keeps_moved_ones_apart', () => {
  const save = defaultSave();
  save.decorations.unlocked = ['kite', 'scarecrow'];
  save.decorations.equipped = ['scarecrow', null, null];
  save.decorations.positions = { scarecrow: { x: 0.51, y: 0.88 } };
  expect(equipPlaced(save, 'magpie')).toBe(save);
  const next = equipPlaced(save, 'kite');
  expect(next.decorations.equipped).toEqual(['scarecrow', 'kite', null]);
  expect(next.decorations.positions).toEqual({ scarecrow: { x: 0.51, y: 0.88 }, kite: { x: 0.1, y: 0.88 } });
});
