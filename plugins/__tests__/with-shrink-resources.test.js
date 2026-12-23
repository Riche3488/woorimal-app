const { expo } = require('../../app.json');
const { shrinkResources } = require('../with-shrink-resources');

const KEY = 'android.enableShrinkResourcesInReleaseBuilds';

test('app_uses_the_plugin', () => expect(expo.plugins).toContain('./plugins/with-shrink-resources'));

test('adds_the_property_once_and_keeps_the_others', () => {
  const minify = { type: 'property', key: 'android.enableMinifyInReleaseBuilds', value: 'true' };
  const once = shrinkResources([minify]);
  expect(once).toEqual([minify, { type: 'property', key: KEY, value: 'true' }]);
  expect(shrinkResources(once)).toEqual(once);
});

test('turns_on_a_property_that_was_off', () =>
  expect(shrinkResources([{ type: 'property', key: KEY, value: 'false' }]).filter(p => p.key === KEY)).toEqual([{ type: 'property', key: KEY, value: 'true' }]));

// 리소스 축소는 코드 축소(R8)가 꺼져 있으면 빌드가 실패하므로 함께 켠다.
test('turns_on_code_shrinking_which_it_needs', () =>
  expect(shrinkResources([])).toContainEqual({ type: 'property', key: 'android.enableMinifyInReleaseBuilds', value: 'true' }));
