// 홈: 디오라마(오른쪽에 곳간 꾸미기·낱말 도감) → 상태 한 줄(연속·오늘 목표·도토리) → 지금 할 일
// → 기본 게임·퍼즐 → 오답노트. 누를 곳을 늘리지 않고 매일 할 일을 첫 화면에 둔다.
import { useMemo } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BarnDecorations } from '../components/BarnDecorations';
import { HeroScene, PressableScale } from '../components/art';
import { dailyProgress } from '../core/activity';
import { seededRng } from '../core/challenge';
import { formatPercent, wordProgress } from '../core/collection';
import { DECORATION_IDS, newDecorations } from '../core/decorations';
import { barnFor, barnStage, currentStreak, levelFor, localDay } from '../core/growth';
import { homeTodayAction } from '../core/home-today';
import { emptyProgress } from '../core/progress';
import { pickQuickRound } from '../core/quick-play';
import { BASIC_ROUND_SIZE } from '../core/round';
import { STAGE_LABEL, stagesPlayable } from '../core/stages';
import { useGame } from '../state/GameProvider';
import { enterUp } from '../ui/motion';
import { useOpenScreen } from '../ui/navigation';
import { C, elevation, paperCard, R, T } from '../ui/theme';

export default function Home() {
  const game = useGame();
  const open = useOpenScreen();
  const { pack, save, counts } = game;
  const lv = levelFor(save.totalGrains);
  const newDecos = newDecorations(save).length;
  const today = game.today ?? localDay(new Date());
  const streak = currentStreak(save.streak, today);
  const daily = dailyProgress(save.activity, today);
  const freezes = save.streak.freezes ?? 0;
  const haptic = save.settings.haptics;
  const session = save.activeSession;
  const words = useMemo(() => wordProgress(save.progress, pack.questions, save.discoveries), [save.progress, pack.questions, save.discoveries]);
  const wordsPercent = formatPercent(words.discovered, words.total);
  // 묶음이 바뀔 때만 계산한다: 보기로 바꿀 수 있는 문제가 3개 미만이면 가볍게 5문제를 만들 수 없다.
  const quickAvailable = useMemo(() => pickQuickRound(pack.questions, emptyProgress(), {
    now: Date.now(), rng: seededRng('availability'),
  }).length > 0, [pack.questions]);
  const todo = homeTodayAction(save, pack, today, quickAvailable);
  // 단계 겨루기는 어떤 순서로 골라도 다섯 유형을 다 채울 수 있어야 카드를 보인다.
  const stagesAvailable = useMemo(() => stagesPlayable(pack.questions), [pack.questions]);
  // 단계 겨루기 판은 단계 겨루기 카드로만 이어 한다. 다른 판은 지금처럼 기본 게임 버튼으로 이어 한다.
  const stageSession = session?.context.mode === 'stages';
  const gameSession = !!session && !stageSession;
  const startGame = () => open({ pathname: '/play', params: { mode: gameSession ? 'resume' : 'normal' } });
  const startStages = () => open({ pathname: '/play', params: { mode: stageSession ? 'resume' : 'stages' } });
  const streakText = streak > 0 ? `🔥 ${streak}일 연속` : '오늘 첫 학습을 시작해요';
  const goalText = daily.complete ? '오늘 목표 달성 ✓' : `오늘 ${Math.min(5, daily.learned)}/5 ${[0, 1, 2].map(i => i < daily.milestones ? '●' : '○').join('')}`;
  const statusLabel = [streak > 0 ? `${streak}일 연속` : '오늘 첫 학습을 시작해요',
    daily.complete ? '오늘 목표 달성' : `오늘 ${Math.min(5, daily.learned)}/5개`,
    ...(freezes > 0 ? [`도토리 ${freezes}개`] : [])].join(', ');

  return <SafeAreaView style={s.screen}>
    <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <View style={s.header}>
        <Text style={s.title}>우리말 곳간</Text>
        <View style={s.links}>
          <Pressable accessibilityRole="button" onPress={() => open('/record')} hitSlop={8} style={s.link}><Text style={s.linkText}>기록</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => open('/settings')} hitSlop={8} style={s.link}><Text style={s.linkText}>설정</Text></Pressable>
        </View>
      </View>

      {/* 정사각형 원본 비율을 유지한다. 폴더블에서도 화면 너비 때문에 장면 아래가 잘리지 않는다. */}
      <View style={s.heroRow}>
        <View style={s.dioramaFrame}>
          <Animated.View entering={enterUp(0)} style={s.diorama}>
            <HeroScene stage={barnStage(lv.level)} interactive haptic={haptic} style={StyleSheet.absoluteFill}>
              <BarnDecorations slots={save.decorations.equipped} positions={save.decorations.positions} />
            </HeroScene>
            <View style={s.badge} accessible accessibilityLabel={`다람쥐 ${lv.level}레벨 · ${barnFor(lv.level).name}`}>
              <Text style={s.badgeLv}>Lv.{lv.level}</Text>
              <Text style={s.badgeBarn}>{barnFor(lv.level).name}</Text>
            </View>
          </Animated.View>
        </View>
        <View style={s.side}>
          <Pressable accessibilityRole="button" onPress={() => open('/collection')} style={s.sideButton}
            accessibilityLabel={`곳간 꾸미기, 장식 ${save.decorations.unlocked.length}/${DECORATION_IDS.length}${newDecos > 0 ? `, 새 장식 ${newDecos}개` : ''}`}>
            <Text style={s.sideTitle} maxFontSizeMultiplier={1.3}>곳간{'\n'}꾸미기</Text>
            <Text style={s.sideSub} maxFontSizeMultiplier={1.3}>{save.decorations.unlocked.length}/{DECORATION_IDS.length}</Text>
            {newDecos > 0 && <View style={s.newBadge}><Text style={s.newBadgeText}>NEW</Text></View>}
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => open('/words')} style={s.sideButton}
            accessibilityLabel={`낱말 도감, 낱말 ${words.total}개 중 ${words.discovered}개 · ${wordsPercent}`}>
            <Text style={s.sideTitle} maxFontSizeMultiplier={1.3}>낱말{'\n'}도감</Text>
            <Text style={s.sideSub} maxFontSizeMultiplier={1.3}>{wordsPercent}</Text>
          </Pressable>
        </View>
      </View>

      <View style={s.status} accessible accessibilityLabel={statusLabel}>
        <Text style={[s.statusText, streak > 0 && { color: C.accent }]}>{streakText}</Text>
        <Text style={s.statusDot}>·</Text>
        <Text style={[s.statusText, daily.complete && { color: C.good }]}>{goalText}</Text>
        {freezes > 0 && <><Text style={s.statusDot}>·</Text><Text style={s.statusText}>🌰{freezes}</Text></>}
      </View>

      <Animated.View entering={enterUp(1)} style={s.today}>
        <PressableScale onPress={() => open({ pathname: '/play', params: todo.params })} haptic={haptic} style={s.primary}
          accessibilityRole="button" accessibilityLabel={`${todo.title} · ${todo.sub}`}>
          <Text style={s.primaryText}>{todo.title}</Text>
          <Text style={s.primarySub}>{todo.sub}</Text>
        </PressableScale>
      </Animated.View>

      <View style={s.games}>
        <PressableScale onPress={startGame} haptic={haptic} style={[s.game, s.gameDark]} accessibilityRole="button"
          accessibilityLabel={`기본 게임 · ${gameSession ? '이어 하기' : `${BASIC_ROUND_SIZE}문제 · 끝까지`}`}>
          <Text style={[s.gameText, { color: C.grainLight }]} maxFontSizeMultiplier={1.4}>기본 게임</Text>
          <Text style={[s.gameSub, { color: '#D9CBB4' }]}>{gameSession ? '이어 하기' : `${BASIC_ROUND_SIZE}문제 · 끝까지`}</Text>
        </PressableScale>
        {/* 주제 퍼즐이 없어도 조합 퍼즐을 만들 수 있으므로 항상 표시한다. */}
        <PressableScale onPress={() => open('/puzzles')} haptic={haptic} style={[s.game, s.gameLight]} accessibilityRole="button">
          <Text style={s.gameText} maxFontSizeMultiplier={1.4}>가로세로 퍼즐</Text>
          <Text style={s.gameSub}>낱말을 이어요</Text>
        </PressableScale>
        {stagesAvailable && <PressableScale onPress={startStages} haptic={haptic} style={[s.game, s.gameStage]} accessibilityRole="button"
          accessibilityLabel={`단계 겨루기 · ${stageSession ? '이어 하기' : STAGE_LABEL}`}>
          <Text style={[s.gameText, { color: C.paper }]} maxFontSizeMultiplier={1.4}>단계 겨루기</Text>
          <Text style={[s.gameSub, { color: '#F6DCCB' }]}>{stageSession ? '이어 하기' : STAGE_LABEL}</Text>
        </PressableScale>}
      </View>

      <View style={s.moreActions}>
        <Pressable accessibilityRole="button" onPress={() => open('/notebook')} style={s.row}>
          <Text style={s.rowTitle}>오답노트</Text>
          <Text style={[s.rowSub, counts.due > 0 && { color: C.accent }]}>오늘 복습 {counts.due}개</Text>
          <Text style={s.chev}>›</Text>
        </Pressable>
      </View>
      {session && <Pressable accessibilityRole="button" style={s.footerLink} onPress={() => Alert.alert(
        '이 판을 끝낼까요?', '푼 문제 기록은 남고, 완료하지 않은 판의 낱알은 받지 않아요.',
        [{ text: '취소', style: 'cancel' }, { text: '이 판 끝내기', onPress: () => { void game.sessions?.discard(session.id).catch(() => {}); } }],
      )}><Text style={s.rowSub}>진행 중인 판 끝내기</Text></Pressable>}
      {!session && save.lastOutcome && <Pressable accessibilityRole="button" onPress={() => open('/result')} style={s.footerLink}>
        <Text style={s.rowSub}>최근 결과 보기</Text>
      </Pressable>}
    </ScrollView>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  scroll: { flex: 1 },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 18, paddingBottom: 24 },
  header: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, paddingBottom: 14 },
  title: { ...T.title, fontSize: 24 },
  links: { flexDirection: 'row', gap: 8 },
  link: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: R.pill, backgroundColor: C.paper, borderWidth: 1, borderColor: C.line },
  linkText: { fontSize: 14, color: C.sub, fontWeight: '700' },
  heroRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  dioramaFrame: { flex: 1, maxWidth: 280 },
  side: { width: 76, gap: 10 },
  sideButton: { ...paperCard, alignItems: 'center', gap: 4, paddingVertical: 14, paddingHorizontal: 6 },
  sideTitle: { color: C.ink, fontSize: 14, lineHeight: 18, fontWeight: '800', textAlign: 'center' },
  sideSub: { ...T.num, fontSize: 15, color: C.grainDeep, textAlign: 'center' },
  newBadge: { position: 'absolute', top: -6, right: -6, paddingVertical: 2, paddingHorizontal: 6, borderRadius: R.pill, backgroundColor: C.accent },
  newBadgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  diorama: { width: '100%', aspectRatio: 1, borderRadius: 28, overflow: 'hidden', backgroundColor: C.grainSoft, borderWidth: 1, borderColor: C.line, ...elevation(2) },
  badge: { position: 'absolute', left: 12, top: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 6, maxWidth: '90%', paddingVertical: 6, paddingHorizontal: 10, borderRadius: R.pill, backgroundColor: 'rgba(255,253,248,0.9)' },
  badgeLv: { ...T.num, fontSize: 18, color: C.accent },
  badgeBarn: { fontSize: 12, color: C.sub, fontWeight: '700' },
  status: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 6, paddingTop: 14, paddingBottom: 12 },
  statusText: { fontSize: 14, color: C.sub, fontWeight: '700' },
  statusDot: { fontSize: 14, color: C.faint },
  today: {},
  games: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 12, paddingBottom: 12 },
  game: { flexGrow: 1, flexBasis: 140, borderRadius: R.card, paddingVertical: 14, paddingHorizontal: 12, alignItems: 'center', borderBottomWidth: 4 },
  gameDark: { backgroundColor: C.ink, borderBottomColor: '#120D09', ...elevation(2) },
  gameStage: { flexBasis: '100%', backgroundColor: C.accent, borderBottomColor: '#7E3A1B', ...elevation(2) },
  gameLight: { ...paperCard, backgroundColor: C.grainSoft, borderColor: C.grain, borderBottomWidth: 4 },
  gameText: { fontFamily: T.num.fontFamily, color: C.ink, fontSize: 19, textAlign: 'center' },
  gameSub: { color: C.sub, fontSize: 12, marginTop: 3, fontWeight: '600', textAlign: 'center' },
  primary: { backgroundColor: C.ink, borderRadius: R.card, paddingVertical: 16, paddingHorizontal: 16, alignItems: 'center', borderBottomWidth: 4, borderBottomColor: '#120D09', ...elevation(2) },
  primaryText: { fontFamily: T.num.fontFamily, color: C.grainLight, fontSize: 23, textAlign: 'center' },
  primarySub: { color: '#D9CBB4', fontSize: 13, marginTop: 4, fontWeight: '600', textAlign: 'center' },
  moreActions: { gap: 8 },
  row: { ...paperCard, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 14 },
  rowTitle: { flexShrink: 1, color: C.ink, fontSize: 15, fontWeight: '700' },
  rowSub: { color: C.sub, fontSize: 12, fontWeight: '600' },
  chev: { marginLeft: 'auto', fontSize: 23, color: C.grainDeep },
  footerLink: { alignSelf: 'center', padding: 12 },
});
