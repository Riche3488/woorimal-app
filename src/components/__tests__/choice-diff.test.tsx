import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { ChoiceAnswer, ChoiceReview } from '../answers';

const choices = ['동생도 나 만큼 먹었다.', '동생도 나만큼 먹었다.'];
const underlined = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style).textDecorationLine;

test('거의 같은 문장 보기는 고를 때와 다시 볼 때 모두 다른 부분에 밑줄을 긋는다', async () => {
  const view = await render(<ChoiceAnswer choices={choices} onPick={jest.fn()} disabled={false} />);
  expect(underlined('나 만큼')).toBe('underline');
  expect(underlined('나만큼')).toBe('underline');
  await view.unmount();
  await render(<ChoiceReview choices={choices} answer={choices[1]} picked={choices[0]} />);
  expect(underlined('나 만큼')).toBe('underline');
});
