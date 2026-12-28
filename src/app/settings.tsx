import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FEEDBACK_EMAIL, feedbackMailto, PRIVACY_URL, reportDeleteMailto, STORE_REVIEW_URL } from '../core/app-info';
import { CREDIT_LINES } from '../core/labels';
import { hourLabel, REMINDER_HOURS } from '../core/reminder';
import { APP_VERSION, TEST_MODE_OK } from '../data/build';
import { requestReminderPermission } from '../data/reminder';
import { getReportUid } from '../data/report';
import { useGame } from '../state/GameProvider';
import { C, pageColumn, paperCard, T } from '../ui/theme';
import { DiagnosticsSettings } from '../components/DiagnosticsSettings';

// 묶음 정보 줄을 이만큼 연달아 누르면 테스트 모드 스위치가 나타난다(개발·preview 빌드만, src/data/build.ts).
const UNLOCK_TAPS = 7;
export default function Settings() {
  const {
    pack,
    save,
    updateSettings,
    resetRecords
  } = useGame();
  const [taps, setTaps] = useState(0);
  const showTest = TEST_MODE_OK && (save.settings.testMode || taps >= UNLOCK_TAPS);

  // 켤 때 알림 권한을 묻는다. 거절하면 켜지 않는다.
  const toggleReminder = async (on: boolean) => {
    if (on && !(await requestReminderPermission().catch(() => false))) {
      Alert.alert('알림을 켤 수 없어요', '휴대폰 설정에서 우리말 곳간의 알림을 허용해 주세요.');
      return;
    }
    updateSettings({
      reminder: on
    });
  };
  // 테스터·사용자 의견: 메일 앱을 연다(서버에 쓰지 않음). Android는 Platform.Version이 API 수준이다.
  const sendFeedback = () => Linking.openURL(feedbackMailto({
    appVersion: APP_VERSION,
    packVersion: pack.version,
    os: Platform.OS === 'android' ? `Android API ${Platform.Version}` : `${Platform.OS} ${Platform.Version}`
  })).catch(() => Alert.alert('메일 앱을 열 수 없어요', `${FEEDBACK_EMAIL}로 보내 주세요.`));
  const openPrivacy = () => Linking.openURL(PRIVACY_URL).catch(() => Alert.alert('개인정보처리방침을 열 수 없어요', '인터넷 연결을 확인해 주세요.'));
  const requestReportDelete = async () => {
    const reportUid = await getReportUid();
    if (!reportUid) {
      Alert.alert('보낸 제보가 없어요', '이 기기에서 서버로 보낸 문제 제보가 없어요.');
      return;
    }
    Linking.openURL(reportDeleteMailto({ appVersion: APP_VERSION, reportUid }))
      .catch(() => Alert.alert('메일 앱을 열 수 없어요', `${FEEDBACK_EMAIL}로 제보 익명 번호(${reportUid})를 보내 삭제를 요청해 주세요.`));
  };
  const openStoreReview = () => Linking.openURL(STORE_REVIEW_URL).catch(() => Alert.alert('Play 스토어를 열 수 없어요', '인터넷 연결을 확인해 주세요.'));
  const confirmReset = () => Alert.alert('기록 초기화', '낱알·레벨·문제 기록을 모두 지웁니다.', [{
    text: '취소',
    style: 'cancel'
  }, {
    text: '초기화',
    style: 'destructive',
    onPress: resetRecords
  }]);
  return <SafeAreaView style={s.screen}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button"><Text style={s.back}>‹ 뒤로</Text></Pressable>
        <Text style={s.title}>설정</Text>
        <View style={{
        width: 48
      }} />
      </View>
      <ScrollView contentContainerStyle={s.content}>
        <View style={s.row}>
          <Text style={s.label}>진동</Text>
          <Switch value={save.settings.haptics} onValueChange={v => updateSettings({
          haptics: v
        })} trackColor={{
          true: C.grain,
          false: C.line
        }} accessibilityLabel="진동" />
        </View>
        <View style={s.row}>
          <View style={{
          flexShrink: 1
        }}>
            <Text style={s.label}>보기로 풀기</Text>
            <Text style={s.desc}>직접 입력하는 뜻·속담 문제를 보기 4개 중에서 고릅니다(첫소리 문제는 직접 입력)</Text>
          </View>
          <Switch value={save.settings.choiceMode} onValueChange={v => updateSettings({
          choiceMode: v
        })} trackColor={{
          true: C.grain,
          false: C.line
        }} accessibilityLabel="보기로 풀기" />
        </View>
        <View style={[s.row, {
        flexDirection: 'column',
        alignItems: 'stretch'
      }]}>
          <View style={s.inline}>
            <View style={{
            flexShrink: 1
          }}>
              <Text style={s.label}>학습 알림</Text>
              <Text style={s.desc}>복습과 연속 기록을 하루 한 번까지만 알려 드려요. 오늘 공부했으면 쉬고, 오래 안 열면 뜸해져요.</Text>
            </View>
            <Switch value={save.settings.reminder} onValueChange={toggleReminder} trackColor={{
            true: C.grain,
            false: C.line
          }} accessibilityLabel="학습 알림" />
          </View>
          {save.settings.reminder ? <View><View style={s.hours}>{[{
              id: 'daily' as const,
              label: '매일'
            }, {
              id: 'three-per-week' as const,
              label: '주 3회 · 월·수·금'
            }].map(option => <Pressable key={option.id} accessibilityRole="radio" accessibilityState={{
              checked: (save.settings.reminderFrequency ?? 'daily') === option.id
            }} onPress={() => updateSettings({
              reminderFrequency: option.id
            })} style={[s.hour, (save.settings.reminderFrequency ?? 'daily') === option.id && s.hourOn]}><Text style={[s.hourText, (save.settings.reminderFrequency ?? 'daily') === option.id && s.hourTextOn]}>{option.label}</Text></Pressable>)}</View><View style={s.hours}>
              {REMINDER_HOURS.map(h => <Pressable key={h} onPress={() => updateSettings({
              reminderHour: h
            })} accessibilityRole="button" accessibilityState={{
              selected: save.settings.reminderHour === h
            }} style={[s.hour, save.settings.reminderHour === h && s.hourOn]}>
                  <Text style={[s.hourText, save.settings.reminderHour === h && s.hourTextOn]}>{hourLabel(h)}</Text>
                </Pressable>)}
            </View></View> : null}
        </View>
        <View style={s.row}><View style={{
          flexShrink: 1
        }}><Text style={s.label}>정답 자동 넘김</Text><Text style={s.desc}>정답은 3초 뒤 넘어가요. 해설을 펼치거나 별을 누르면 멈춰요.</Text></View><Switch accessibilityLabel="정답 자동 넘김" value={save.settings.autoAdvanceCorrect ?? false} onValueChange={autoAdvanceCorrect => updateSettings({
          autoAdvanceCorrect
        })} trackColor={{
          true: C.grain,
          false: C.line
        }} /></View>
        <DiagnosticsSettings />
        {TEST_MODE_OK && <View style={s.row}><View style={{
          flexShrink: 1
        }}><Text style={s.label}>개인화 출제 실험</Text><Text style={s.desc}>일반·퀵플레이의 난도를 조절해요. 입력·보기별 최근 독립 풀이를 구분해요.</Text></View><Switch accessibilityLabel="개인화 출제 실험" value={save.settings.adaptivePractice === true} onValueChange={adaptivePractice => updateSettings({
          adaptivePractice
        })} /></View>}
        {showTest ? <>
            <View style={s.row}>
              <View style={{
            flexShrink: 1
          }}>
                <Text style={s.label}>테스트 모드</Text>
                <Text style={s.desc}>게임 화면에 정답과 정답·오답·시간 초과 버튼을 보여줍니다</Text>
              </View>
              <Switch value={save.settings.testMode} onValueChange={v => updateSettings({
            testMode: v
          })} trackColor={{
            true: C.accent,
            false: C.line
          }} accessibilityLabel="테스트 모드" />
            </View>
            {save.settings.testMode ? <Pressable style={s.row} onPress={confirmReset} accessibilityRole="button">
                <Text style={[s.label, {
            color: C.bad
          }]}>기록 초기화</Text>
              </Pressable> : null}
          </> : null}
        <Pressable style={s.row} onPress={sendFeedback} accessibilityRole="link" accessibilityHint="메일 앱으로 의견을 보냅니다">
          <View style={{
          flex: 1
        }}><Text style={s.label}>의견 보내기</Text><Text style={s.desc}>불편한 점·바라는 점을 메일로 알려 주세요</Text></View>
          <Text style={s.chevron}>›</Text>
        </Pressable>
        <Pressable style={s.row} onPress={openStoreReview} accessibilityRole="link">
          <Text style={s.label}>Play 스토어에 리뷰 남기기</Text>
          <Text style={s.chevron}>›</Text>
        </Pressable>
        <Pressable style={s.row} onPress={openPrivacy} accessibilityRole="link">
          <Text style={s.label}>개인정보처리방침</Text>
          <Text style={s.chevron}>›</Text>
        </Pressable>
        <Pressable style={s.row} onPress={() => { void requestReportDelete(); }} accessibilityRole="link" accessibilityHint="메일 앱으로 제보 기록 삭제를 요청합니다">
          <View style={{
          flex: 1
        }}><Text style={s.label}>제보 기록 삭제 요청</Text><Text style={s.desc}>보낸 문제 제보와 익명 번호 삭제를 메일로 요청해요</Text></View>
          <Text style={s.chevron}>›</Text>
        </Pressable>
        <Pressable style={s.info} onPress={() => setTaps(t => t + 1)}>
          <Text style={s.infoText}>앱 {APP_VERSION} · 문제 {pack.questions.length.toLocaleString()}개 · 묶음 {pack.version}</Text>
          {CREDIT_LINES.map(line => <Text key={line} style={s.infoText}>{line}</Text>)}
        </Pressable>
      </ScrollView>
    </SafeAreaView>;
}
const s = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.bg
  },
  header: {
    ...pageColumn,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12
  },
  back: {
    fontSize: 16,
    color: C.sub,
    fontWeight: '700',
    minWidth: 48
  },
  title: {
    ...T.title,
    fontSize: 20
  },
  content: {
    ...pageColumn,
    padding: 20,
    gap: 12
  },
  row: {
    ...paperCard,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    padding: 16
  },
  label: {
    fontSize: 16,
    color: C.ink,
    fontWeight: '600'
  },
  chevron: {
    fontSize: 20,
    color: C.faint
  },
  desc: {
    fontSize: 12,
    color: C.sub,
    marginTop: 2
  },
  inline: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12
  },
  hours: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12
  },
  hour: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.bg
  },
  hourOn: {
    backgroundColor: C.grain,
    borderColor: C.grain
  },
  hourText: {
    fontSize: 13,
    color: C.sub,
    fontWeight: '700'
  },
  hourTextOn: {
    color: C.ink
  },
  info: {
    marginTop: 12,
    gap: 4
  },
  infoText: {
    fontSize: 12,
    color: C.faint
  }
});
