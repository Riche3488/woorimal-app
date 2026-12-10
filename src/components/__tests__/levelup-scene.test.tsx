// 레벨업 영상: 다른 화면에 갔다 오면(Android에서 영상 표면이 사라짐) 검은 칸 대신 정지 그림을 보인다.
import { act, render } from '@testing-library/react-native';

let mockFocus: (() => void | (() => void)) | null = null;
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void | (() => void)) => {
    const { useEffect } = require('react');
    useEffect(() => { mockFocus = cb; }, [cb]);
  },
}));
const mockListeners: Record<string, () => void> = {};
const mockPlayer = {
  play: jest.fn(),
  pause: jest.fn(),
  addListener: (name: string, fn: () => void) => { mockListeners[name] = fn; return { remove: () => { delete mockListeners[name]; } }; },
};
jest.mock('expo-video', () => {
  const { View } = require('react-native');
  return {
    useVideoPlayer: () => mockPlayer,
    VideoView: (props: object) => <View testID="video" {...props} />,
  };
});

import { LevelUpScene } from '../art';

async function focus() {
  let cleanup: void | (() => void);
  await act(async () => { cleanup = mockFocus?.(); });
  return () => act(async () => { if (typeof cleanup === 'function') cleanup(); });
}

test('끝까지 재생하면 영상을 내리고 정지 그림만 남긴다', async () => {
  const view = await render(<LevelUpScene />);
  await focus();
  expect(view.getByTestId('video')).toBeTruthy();
  await act(async () => { mockListeners.playToEnd?.(); });
  expect(view.queryByTestId('video')).toBeNull();
});

test('다른 화면에 갔다 돌아오면 영상을 다시 붙이지 않는다', async () => {
  const view = await render(<LevelUpScene />);
  const blur = await focus();
  expect(view.getByTestId('video')).toBeTruthy();
  await blur();
  await focus();
  expect(view.queryByTestId('video')).toBeNull();
});
