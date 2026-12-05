import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { defaultSave } from '../../data/save';
import type { Game } from '../../state/GameProvider';
import { BarnEditor } from '../BarnEditor';

let mockGame: Pick<Game, 'save' | 'saveBarnLayout'>;
jest.mock('../../state/GameProvider', () => ({ useGame: () => mockGame }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));
jest.mock('expo-video', () => ({ useVideoPlayer: () => ({}), VideoView: require('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));

beforeEach(() => {
  const save = defaultSave();
  save.decorations = { unlocked: ['kite', 'magpie'], equipped: ['kite', null, null], seen: [] };
  mockGame = { save, saveBarnLayout: jest.fn().mockResolvedValue(undefined) };
});

test('moving_and_adding_are_drafts_until_saved_and_cancel_does_not_write', async () => {
  const onClose = jest.fn();
  await render(<BarnEditor onClose={onClose} />);
  await fireEvent.press(screen.getByRole('button', { name: '방패연 선택' }));
  await fireEvent.press(screen.getByRole('button', { name: '오른쪽으로 이동' }));
  await fireEvent.press(screen.getByRole('button', { name: '까치 선택' }));
  expect(mockGame.saveBarnLayout).not.toHaveBeenCalled();
  expect(mockGame.save.decorations.equipped).toEqual(['kite', null, null]);
  await fireEvent.press(screen.getByRole('button', { name: '취소' }));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(mockGame.saveBarnLayout).not.toHaveBeenCalled();
});

test('measured_drag_saves_relative_coordinates_and_keeps_items_inside_canvas', async () => {
  const onClose = jest.fn();
  await render(<BarnEditor onClose={onClose} />);
  await fireEvent(screen.getByTestId('barn-canvas'), 'layout', { nativeEvent: { layout: { width: 400, height: 400 } } });
  const item = screen.getByLabelText('방패연 이동');
  let blocksNativeScroll: unknown;
  await act(async () => { blocksNativeScroll = item.props.onResponderGrant({ nativeEvent: { pageX: 40, pageY: 352 } }); });
  // Android 네이티브 ScrollView가 드래그를 가로채지 않도록 JS responder를 고정한다.
  expect(blocksNativeScroll).toBe(true);
  expect(screen.getByTestId('barn-editor-scroll').props.scrollEnabled).toBe(false);
  await fireEvent(item, 'responderMove', { nativeEvent: { pageX: 120, pageY: 272 } });
  await fireEvent(item, 'responderRelease', { nativeEvent: { pageX: 120, pageY: 272 } });
  expect(screen.getByTestId('barn-editor-scroll').props.scrollEnabled).toBe(true);
  await fireEvent.press(screen.getByRole('button', { name: '배치 저장' }));
  const layout = (mockGame.saveBarnLayout as jest.Mock).mock.calls[0][0];
  expect(layout.equipped).toEqual(['kite', null, null]);
  expect(layout.positions.kite.x).toBeCloseTo(0.3);
  expect(layout.positions.kite.y).toBeCloseTo(0.68);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('failed_save_keeps_the_draft_open_and_can_retry', async () => {
  const onClose = jest.fn();
  (mockGame.saveBarnLayout as jest.Mock).mockRejectedValueOnce(new Error('disk'));
  await render(<BarnEditor onClose={onClose} />);
  await fireEvent.press(screen.getByRole('button', { name: '까치 선택' }));
  await fireEvent.press(screen.getByRole('button', { name: '배치 저장' }));
  expect(screen.getByText(/배치를 저장하지 못했어요/)).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: '배치 저장' }));
  expect((mockGame.saveBarnLayout as jest.Mock).mock.calls[1][0].equipped).toEqual(['kite', 'magpie', null]);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('talkback_activation_selects_a_scene_decoration_for_directional_movement', async () => {
  await render(<BarnEditor onClose={jest.fn()} />);
  await fireEvent(screen.getByLabelText('방패연 이동'), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
  await fireEvent.press(screen.getByRole('button', { name: '오른쪽으로 이동' }));
  await fireEvent.press(screen.getByRole('button', { name: '배치 저장' }));
  expect((mockGame.saveBarnLayout as jest.Mock).mock.calls[0][0].positions.kite.x).toBeCloseTo(0.13);
});

test('saving_blocks_duplicate_submissions_and_cancellation', async () => {
  let finish!: () => void;
  mockGame.saveBarnLayout = jest.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  const onClose = jest.fn();
  await render(<BarnEditor onClose={onClose} />);
  await fireEvent.press(screen.getByRole('button', { name: '배치 저장' }));
  await fireEvent.press(screen.getByRole('button', { name: '취소' }));
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => finish());
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(mockGame.saveBarnLayout).toHaveBeenCalledTimes(1);
});

test('tapping_a_decoration_to_select_it_does_not_pin_its_default_spot', async () => {
  await render(<BarnEditor onClose={jest.fn()} />);
  await fireEvent(screen.getByTestId('barn-canvas'), 'layout', { nativeEvent: { layout: { width: 400, height: 400 } } });
  const item = screen.getByLabelText('방패연 이동');
  await act(async () => { item.props.onResponderGrant({ nativeEvent: { pageX: 40, pageY: 352 } }); });
  // 손가락이 1~2px 떨리는 정도는 옮긴 것으로 보지 않는다.
  await fireEvent(item, 'responderMove', { nativeEvent: { pageX: 41, pageY: 353 } });
  await fireEvent(item, 'responderRelease', { nativeEvent: { pageX: 41, pageY: 353 } });
  await fireEvent.press(screen.getByRole('button', { name: '배치 저장' }));
  expect((mockGame.saveBarnLayout as jest.Mock).mock.calls[0][0].positions).toEqual({});
});

test('a_new_decoration_avoids_a_moved_one_and_removing_forgets_the_old_spot', async () => {
  mockGame.save.decorations.positions = { kite: { x: 0.51, y: 0.88 } };
  await render(<BarnEditor onClose={jest.fn()} />);
  await fireEvent.press(screen.getByRole('button', { name: '까치 선택' }));
  await fireEvent.press(screen.getByRole('button', { name: '방패연 선택' }));
  await fireEvent.press(screen.getByText('빼기'));
  await fireEvent.press(screen.getByRole('button', { name: '배치 저장' }));
  const layout = (mockGame.saveBarnLayout as jest.Mock).mock.calls[0][0];
  expect(layout.equipped).toEqual([null, 'magpie', null]);
  expect(layout.positions).toEqual({ magpie: { x: 0.1, y: 0.88 } });
});
