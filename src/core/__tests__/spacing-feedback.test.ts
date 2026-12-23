import { compareSpacing, spacingFeedback } from '../spacing-feedback';
test('accepts_every_allowed_spacing_answer', () => {
  expect(spacingFeedback([true, false], ['가 나다', '가나 다']).wrongIndices).toEqual([]);
  expect(spacingFeedback([false, true], ['가 나다', '가나 다']).wrongIndices).toEqual([]);
});
test('chooses_nearest_allowed_answer_and_preserves_punctuation_indices', () => {
  expect(spacingFeedback([false, false], ['가 나다', '가나 다'])).toEqual({
    target: [true, false],
    wrongIndices: [0]
  });
  expect(spacingFeedback([false, false, true], ['가. 나다'])).toEqual({
    target: [false, true, false],
    wrongIndices: [1, 2]
  });
});
test('compares_my_spacing_with_the_answer_and_marks_only_differing_places', () => {
  expect(compareSpacing('몇 날며칠을 쉬었다', ['몇날 며칠을 쉬었다'])).toEqual({
    text: '몇날 며칠을 쉬었다',
    mine: [{ text: '몇∨날며', differs: true }, { text: '칠을 쉬었다', differs: false }],
    answer: [{ text: '몇날∨며', differs: true }, { text: '칠을 쉬었다', differs: false }]
  });
});
test('compares_with_the_nearest_allowed_answer', () => {
  expect(compareSpacing('가나 다라', ['가 나 다 라', '가 나 다라'])?.text).toBe('가 나 다라');
});
test('has_nothing_to_compare_without_a_wrong_submission', () => {
  expect(compareSpacing('', ['가 나'])).toBeNull();
  expect(compareSpacing('가 나', ['가 나'])).toBeNull();
});
