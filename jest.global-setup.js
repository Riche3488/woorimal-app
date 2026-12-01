// 날짜 규칙(복습 날·하루 단위 기록)은 기기 지역 시간으로 하루를 나눈다. 사용자 기준인 한국 시간으로 고정해
// Windows(한국 시간)와 CI(UTC)에서 테스트 결과가 같게 한다. 워커는 이 설정 뒤에 떠서 TZ를 물려받는다.
module.exports = () => {
  process.env.TZ = 'Asia/Seoul';
};
