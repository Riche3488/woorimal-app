// 문제 제보 창. 풀던 화면 위에 떠서 바로 보내고, 닫으면 그 문제로 돌아간다.
import { useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PRIVACY_URL } from '../core/app-info';
import { buildReport, personalInfoWarning, REPORT_DAILY_MAX, REPORT_REASONS, reportTarget, type ReportInput, type ReportReason } from '../core/report';
import type { AppQuestion } from '../core/types';
import { APP_VERSION } from '../data/build';
import { ReportError, sendReport } from '../data/report';
import { C, pageColumn, R, T } from '../ui/theme';

const DETAIL_MAX = 900; // 이유 글을 붙여도 서버 상한 1,000자를 넘지 않는다

function errorText(error: unknown): string {
  if (error instanceof ReportError) {
    if (error.code === 'offline') return '보내지 못했어요. 인터넷 연결을 확인하고 다시 보내 주세요.';
    if (error.code === 'interval') return `조금 전에 보낸 제보가 있어요. ${error.waitSeconds}초 뒤에 다시 보내 주세요.`;
    if (error.code === 'daily') return `오늘은 제보를 ${REPORT_DAILY_MAX}건 모두 보냈어요. 내일 다시 보내 주세요.`;
  }
  return '지금은 보낼 수 없어요. 잠시 뒤 다시 보내 주세요.';
}

export function ReportSheet({ question, packVersion, onClose }: { question: AppQuestion; packVersion: string; onClose(): void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [detail, setDetail] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);

  const send = async (report: ReportInput) => {
    if (pending.current) return;
    pending.current = true;
    setStatus('sending');
    setError(null);
    try {
      await sendReport(report);
      setStatus('done');
    } catch (e) {
      setStatus('idle');
      setError(errorText(e));
    } finally {
      pending.current = false;
    }
  };
  const submit = () => {
    const built = buildReport(reason, detail);
    if (!built.ok) {
      setError(built.error);
      return;
    }
    const report = { kind: built.kind, message: built.message, target: reportTarget(question, packVersion, APP_VERSION) };
    const info = personalInfoWarning(built.message);
    if (!info) {
      void send(report);
      return;
    }
    Alert.alert('연락처가 들어 있나요?', `내용에 ${info}로 보이는 글이 있어요. 제보는 운영자가 읽어요.`, [
      { text: '고치기', style: 'cancel' },
      { text: '그대로 보내기', onPress: () => { void send(report); } },
    ]);
  };
  const sending = status === 'sending';

  return <Modal visible transparent statusBarTranslucent animationType="slide" onRequestClose={onClose}>
    <KeyboardAvoidingView behavior="padding" style={s.backdrop}>
      <SafeAreaView edges={['top', 'bottom']} style={s.sheet}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
          {status === 'done' ? <>
            <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={T.title}>제보를 보냈어요</Text>
            <Text style={s.help}>알려 주셔서 고마워요. 확인하고 고칠게요.</Text>
            <Pressable accessibilityRole="button" onPress={onClose} style={s.primary}><Text style={s.primaryText}>계속 풀기</Text></Pressable>
          </> : <>
            <Text accessibilityRole="header" style={T.title}>무엇이 이상한가요?</Text>
            <Text numberOfLines={2} style={s.help}>{question.prompt}</Text>
            <View accessibilityRole="radiogroup" style={s.reasons}>
              {REPORT_REASONS.map(r => <Pressable key={r.key} accessibilityRole="radio" accessibilityState={{ checked: reason === r.key }} disabled={sending}
                onPress={() => { setReason(r.key); setError(null); }} style={[s.reason, reason === r.key && s.reasonOn]}>
                <Text style={[s.reasonText, reason === r.key && s.reasonTextOn]}>{r.label}</Text>
              </Pressable>)}
            </View>
            <TextInput accessibilityLabel="자세한 내용" value={detail} onChangeText={setDetail} editable={!sending} multiline maxLength={DETAIL_MAX}
              placeholder={reason === 'other' ? '어떤 점이 이상한지 적어 주세요' : '자세히 적어 주시면 더 빨리 고칠 수 있어요(선택)'} placeholderTextColor={C.faint} style={s.input} />
            <Text style={s.note}>고른 이유와 적은 글, 문제 번호, 앱 버전, 도배 방지용 익명 번호를 운영자에게 보내요. 이름이나 연락처는 적지 마세요.</Text>
            <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(PRIVACY_URL).catch(() => Alert.alert('개인정보처리방침을 열 수 없어요', '인터넷 연결을 확인해 주세요.')); }} hitSlop={6} style={s.privacyLink}>
              <Text style={s.privacyText}>개인정보처리방침 보기</Text>
            </Pressable>
            {error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: sending, busy: sending }} disabled={sending} onPress={submit} style={[s.primary, sending && s.disabled]}>
              <Text style={s.primaryText}>{sending ? '보내는 중…' : '보내기'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={onClose} style={s.cancel}><Text style={s.cancelText}>닫기</Text></Pressable>
          </>}
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  </Modal>;
}

const s = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(43, 33, 24, 0.45)' },
  sheet: { ...pageColumn, flexShrink: 1, backgroundColor: C.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  content: { padding: 22, gap: 14 },
  help: { fontSize: 15, lineHeight: 22, color: C.sub },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  reason: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: R.pill, borderWidth: 1, borderColor: C.line, backgroundColor: C.paper },
  reasonOn: { backgroundColor: C.accent, borderColor: C.accent },
  reasonText: { fontSize: 15, color: C.ink },
  reasonTextOn: { color: C.paper, fontWeight: '700' },
  input: { minHeight: 96, padding: 14, borderRadius: R.button, borderWidth: 1, borderColor: C.line, backgroundColor: C.paper, fontSize: 16, lineHeight: 23, color: C.ink, textAlignVertical: 'top' },
  note: { fontSize: 13, lineHeight: 19, color: C.sub },
  privacyLink: { alignSelf: 'flex-start' },
  privacyText: { fontSize: 13, color: C.accent, fontWeight: '700', textDecorationLine: 'underline' },
  error: { fontSize: 15, lineHeight: 22, color: C.bad, fontWeight: '700' },
  primary: { padding: 16, borderRadius: R.button, backgroundColor: C.ink },
  primaryText: { textAlign: 'center', fontSize: 17, fontWeight: '800', color: C.grainLight },
  disabled: { opacity: 0.5 },
  cancel: { padding: 12, alignItems: 'center' },
  cancelText: { fontSize: 16, color: C.sub },
});
