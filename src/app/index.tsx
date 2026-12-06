// 홈: 디오라마 → 상태 한 줄(연속·오늘 목표·도토리) → '오늘' 카드(지금 할 일·오늘의 낱말·오늘의 문제)
// → 기본 게임·퍼즐 → 오답노트·꾸미기. 누를 곳을 늘리지 않고 매일 할 일을 첫 화면에 둔다.
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BarnDecorations } from '../components/BarnDecorations';
import { HeroScene, PressableScale } from '../components/art';
import { dailyProgress } from '../core/activity';
import { cardOfDay } from '../core/cards';
import { CHALLENGE_SIZE, challengeNumber, markScore, marksToEmoji, seededRng, shareText } from '../core/challenge';
import { DECORATION_IDS, newDecorations } from '../core/decorations';
import { barnFor, barnStage, currentStreak, levelFor, localDay } from '../core/growth';
import { homeTodayAction } from '../core/home-today';
import { emptyProgress } from '../core/progress';
import { pickQuickRound } from '../core/quick-play';
import { useGame } from '../state/GameProvider';
import { enterUp } from '../ui/motion';
import { C, elevation, paperCard, R, T } from '../ui/theme';

export default function Home() {
  const game = useGame();
  const { pack, save, counts } = game;
  const lv = levelFor(save.totalGrains);
  const newDecos = newDecorations(save).length;
  const today = game.today ?? localDay(new Date());
  const streak = currentStreak(save.streak, today);
  const daily = dailyProgress(save.activity, today);
  const freezes = save.streak.freezes ?? 0;
  const challengeDone = save.challenge.day === today;
  const haptic = save.settings.haptics;
  const session = save.activeSession;
  const card = cardOfDay(pack.cards, today);
  const cardDone = save.card.day === today;
  // 묶음이 바뀔 때만 계산한다: 보기로 바꿀 수 있는 문제가 3개 미만이면 가볍게 5문제를 만들 수 없다.
  const quickAvailable = useMemo(() => pickQuickRound(pack.questions, emptyProgress(), {
    now: Date.now(), rng: seededRng('availability'),
  }).length > 0, [pack.questions]);
  const todo = homeTodayAction(save, pack, today, quickAvailable);
  const startGame = () => router.push({ pathname: '/play', params: { mode: session ? 'resume' : 'normal' } });
  const openChallenge = () => {
    if (!challengeDone) router.push({ pathname: '/play', params: { mode: 'challenge' } });
    else Share.share({ message: shareText({ day: today, marks: save.challenge.marks, streak }) }).catch(() => {});
  };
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
          <Pressable accessibilityRole="button" onPress={() => router.push('/record')} hitSlop={8} style={s.link}><Text style={s.linkText}>기록</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push('/settings')} hitSlop={8} style={s.link}><Text style={s.linkText}>설정</Text></Pressable>
        </View>
      </View>

      {/* 정사각형 원본 비율을 유지한다. 폴더블에서도 화면 너비 때문에 장면 아래가 잘리지 않는다. */}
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

      <View style={s.status} accessible accessibilityLabel={statusLabel}>
        <Text style={[s.statusText, streak > 0 && { color: C.accent }]}>{streakText}</Text>
        <Text style={s.statusDot}>·</Text>
        <Text style={[s.statusText, daily.complete && { color: C.good }]}>{goalText}</Text>
        {freezes > 0 && <><Text style={s.statusDot}>·</Text><Text style={s.statusText}>🌰{freezes}</Text></>}
      </View>

      <Animated.View entering={enterUp(1)} style={s.today}>
        <PressableScale onPress={() => router.push({ pathname: '/play', params: todo.params })} haptic={haptic} style={s.primary}
          accessibilityRole="button" accessibilityLabel={`${todo.title} · ${todo.sub}`}>
          <Text style={s.primaryText}>{todo.title}</Text>
          <Text style={s.primarySub}>{todo.sub}</Text>
        </PressableScale>
        <View style={s.cells}>
          {card && <Pressable accessibilityRole="button" onPress={() => router.push('/card')} style={s.cell}
            accessibilityLabel={`오늘의 낱말 ${card.word}${cardDone ? ', 풀었어요' : ''}`}>
            <Text style={s.cellLabel}>오늘의 낱말</Text>
            <Text style={s.cellTitle}>{card.word} <Text style={[s.cellState, cardDone && { color: C.good }]}>{cardDone ? '✓' : '읽고 풀기 ›'}</Text></Text>
          </Pressable>}
          <Pressable accessibilityRole="button" onPress={openChallenge} style={s.cell}>
            <Text style={s.cellLabel}>오늘의 문제 #{challengeNumber(today)}</Text>
            <Text style={s.cellTitle}>{challengeDone
              ? `${marksToEmoji(save.challenge.marks)} ${markScore(save.challenge.marks)}/${save.challenge.marks.length} · 공유`
              : `${CHALLENGE_SIZE}문제 · 하루 한 번 ›`}</Text>
          </Pressable>
        </View>
      </Animated.View>

      <View style={s.games}>
        <PressableScale onPress={startGame} haptic={haptic} style={[s.game, s.gameDark]} accessibilityRole="button"
          accessibilityLabel={`기본 게임 · ${session ? '이어 하기' : '10문제 · 하트 3개'}`}>
          <Text style={[s.gameText, { color: C.grainLight }]} maxFontSizeMultiplier={1.4}>기본 게임</Text>
          <Text style={[s.gameSub, { color: '#D9CBB4' }]}>{session ? '이어 하기' : '10문제 · 하트 3개'}</Text>
        </PressableScale>
        {/* 주제 퍼즐이 없어도 조합 퍼즐을 만들 수 있으므로 항상 표시한다. */}
        <PressableScale onPress={() => router.push('/puzzles')} haptic={haptic} style={[s.game, s.gameLight]} accessibilityRole="button">
          <Text style={s.gameText} maxFontSizeMultiplier={1.4}>가로세로 퍼즐</Text>
          <Text style={s.gameSub}>낱말을 이어요</Text>
        </PressableScale>
      </View>

      <View style={s.moreActions}>
        <Pressable accessibilityRole="button" onPress={() => router.push('/notebook')} style={s.row}>
          <Text style={s.rowTitle}>오답노트</Text>
          <Text style={[s.rowSub, counts.due > 0 && { color: C.accent }]}>오늘 복습 {counts.due}개</Text>
          <Text style={s.chev}>›</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push('/collection')} style={s.row}
          accessibilityLabel={`곳간 꾸미기 · 낱말 도감, 장식 ${save.decorations.unlocked.length}/${DECORATION_IDS.length}${newDecos > 0 ? `, 새 장식 ${newDecos}개` : ''}`}>
          <View style={s.rowBody}>
            <Text style={s.rowTitle}>곳간 꾸미기 · 낱말 도감</Text>
            <Text style={s.rowSub}>장식 {save.decorations.unlocked.length}/{DECORATION_IDS.length}{newDecos > 0 ? ` · NEW ${newDecos}` : ''}</Text>
          </View>
          <Text style={s.chev}>›</Text>
        </Pressable>
      </View>
      {session && <Pressable accessibilityRole="button" style={s.footerLink} onPress={() => Alert.alert(
        '이 판을 끝낼까요?', '푼 문제 기록은 남고, 완료하지 않은 판의 낱알은 받지 않아요.',
        [{ text: '취소', style: 'cancel' }, { text: '이 판 끝내기', onPress: () => { void game.sessions?.discard(session.id).catch(() => {}); } }],
      )}><Text style={s.rowSub}>진행 중인 판 끝내기</Text></Pressable>}
      {!session && save.lastOutcome && <Pressable accessibilityRole="button" onPress={() => router.push('/result')} style={s.footerLink}>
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
  dioramaFrame: { width: '100%', maxWidth: 280, alignSelf: 'center' },
  diorama: { width: '100%', aspectRatio: 1, borderRadius: 28, overflow: 'hidden', backgroundColor: C.grainSoft, borderWidth: 1, borderColor: C.line, ...elevation(2) },
  badge: { position: 'absolute', left: 12, top: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 6, maxWidth: '90%', paddingVertical: 6, paddingHorizontal: 10, borderRadius: R.pill, backgroundColor: 'rgba(255,253,248,0.9)' },
  badgeLv: { ...T.num, fontSize: 18, color: C.accent },
  badgeBarn: { fontSize: 12, color: C.sub, fontWeight: '700' },
  status: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 6, paddingTop: 14, paddingBottom: 12 },
  statusText: { fontSize: 14, color: C.sub, fontWeight: '700' },
  statusDot: { fontSize: 14, color: C.faint },
  today: { ...paperCard, padding: 12, gap: 10 },
  cells: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { flexGrow: 1, flexBasis: 140, minHeight: 56, justifyContent: 'center', gap: 2, paddingVertical: 10, paddingHorizontal: 12, borderRadius: R.button, backgroundColor: C.bg, borderWidth: 1, borderColor: C.line },
  cellLabel: { fontSize: 12, color: C.sub, fontWeight: '700' },
  cellTitle: { fontSize: 15, color: C.ink, fontWeight: '700' },
  cellState: { fontSize: 12, color: C.grainDeep, fontWeight: '700' },
  games: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 12, paddingBottom: 12 },
  game: { flexGrow: 1, flexBasis: 140, borderRadius: R.card, paddingVertical: 14, paddingHorizontal: 12, alignItems: 'center', borderBottomWidth: 4 },
  gameDark: { backgroundColor: C.ink, borderBottomColor: '#120D09', ...elevation(2) },
  gameLight: { ...paperCard, backgroundColor: C.grainSoft, borderColor: C.grain, borderBottomWidth: 4 },
  gameText: { fontFamily: T.num.fontFamily, color: C.ink, fontSize: 19, textAlign: 'center' },
  gameSub: { color: C.sub, fontSize: 12, marginTop: 3, fontWeight: '600', textAlign: 'center' },
  primary: { backgroundColor: C.ink, borderRadius: R.card, paddingVertical: 16, paddingHorizontal: 16, alignItems: 'center', borderBottomWidth: 4, borderBottomColor: '#120D09', ...elevation(2) },
  primaryText: { fontFamily: T.num.fontFamily, color: C.grainLight, fontSize: 23, textAlign: 'center' },
  primarySub: { color: '#D9CBB4', fontSize: 13, marginTop: 4, fontWeight: '600', textAlign: 'center' },
  moreActions: { gap: 8 },
  row: { ...paperCard, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 14 },
  rowBody: { flex: 1, gap: 3 },
  rowTitle: { flexShrink: 1, color: C.ink, fontSize: 15, fontWeight: '700' },
  rowSub: { color: C.sub, fontSize: 12, fontWeight: '600' },
  chev: { marginLeft: 'auto', fontSize: 23, color: C.grainDeep },
  footerLink: { alignSelf: 'center', padding: 12 },
});
