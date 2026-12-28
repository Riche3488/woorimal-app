// 릴리스 빌드에서 쓰지 않는 Android 리소스(라이브러리에 딸린 그림·레이아웃)를 뺀다.
// Play Console 권장 조치 "리소스 축소가 사용 설정되지 않음"(2026-12-23) 대응.
// 앱의 그림·글꼴은 번들 때 만들어지는 res/raw/keep.xml이 지킨다.
const { withGradleProperties } = require('expo/config-plugins');

// 리소스 축소는 코드 축소(R8)가 켜져 있어야 동작한다.
// 모든 그림은 expo-image(Glide)로 그리므로 RN 기본 Image용 Fresco GIF·WebP 네이티브 디코더도 함께 끈다.
const PROPS = [
  ['android.enableMinifyInReleaseBuilds', 'true'],
  ['android.enableShrinkResourcesInReleaseBuilds', 'true'],
  ['expo.gif.enabled', 'false'],
  ['expo.webp.enabled', 'false'],
];
const KEYS = PROPS.map(([key]) => key);

function shrinkResources(properties) {
  const others = properties.filter(p => !(p.type === 'property' && KEYS.includes(p.key)));
  return [...others, ...PROPS.map(([key, value]) => ({ type: 'property', key, value }))];
}

module.exports = config => withGradleProperties(config, cfg => {
  cfg.modResults = shrinkResources(cfg.modResults);
  return cfg;
});
module.exports.shrinkResources = shrinkResources;
