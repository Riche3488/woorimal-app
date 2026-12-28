const { expo } = require('../../app.json');
const { shrinkResources } = require('../with-shrink-resources');

const KEY = 'android.enableShrinkResourcesInReleaseBuilds';

test('app_uses_the_plugin', () => expect(expo.plugins).toContain('./plugins/with-shrink-resources'));

test('adds_the_properties_once_and_keeps_the_others', () => {
  const other = { type: 'property', key: 'org.gradle.parallel', value: 'true' };
  const once = shrinkResources([other]);
  expect(once).toEqual([
    other,
    { type: 'property', key: 'android.enableMinifyInReleaseBuilds', value: 'true' },
    { type: 'property', key: KEY, value: 'true' },
    { type: 'property', key: 'expo.gif.enabled', value: 'false' },
    { type: 'property', key: 'expo.webp.enabled', value: 'false' },
  ]);
  expect(shrinkResources(once)).toEqual(once);
});

test('turns_on_a_property_that_was_off', () =>
  expect(shrinkResources([{ type: 'property', key: KEY, value: 'false' }]).filter(p => p.key === KEY)).toEqual([{ type: 'property', key: KEY, value: 'true' }]));

// 리소스 축소는 코드 축소(R8)가 꺼져 있으면 빌드가 실패하므로 함께 켠다.
test('turns_on_code_shrinking_which_it_needs', () =>
  expect(shrinkResources([])).toContainEqual({ type: 'property', key: 'android.enableMinifyInReleaseBuilds', value: 'true' }));

// 모든 그림을 expo-image(Glide)로 그리므로 RN 기본 Image용 Fresco 디코더를 빼 용량을 줄인다.
test('turns_off_unused_fresco_gif_and_webp_decoders', () => {
  const props = shrinkResources([
    { type: 'property', key: 'expo.gif.enabled', value: 'true' },
    { type: 'property', key: 'expo.webp.enabled', value: 'true' },
  ]);
  expect(props).toContainEqual({ type: 'property', key: 'expo.gif.enabled', value: 'false' });
  expect(props).toContainEqual({ type: 'property', key: 'expo.webp.enabled', value: 'false' });
});
