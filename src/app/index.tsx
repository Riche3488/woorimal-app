// 홈: 기본 게임과 가로세로 퍼즐을 먼저, 성장 상세는 접어서 보여 준다.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BarnDecorations } from '../components/BarnDecorations';
import { BarnEditor } from '../components/BarnEditor';
import { DailyMission } from '../components/DailyMission';
import { HeroScene, PressableScale } from '../components/art';
import { AcornIcon } from '../components/bits';
import { dailyProgress } from '../core/activity';
import { CHALLENGE_SIZE, challengeNumber, markScore, marksToEmoji, shareText } from '../core/challenge';
import { DECORATION_IDS, newDecorations } from '../core/decorations';
import { addDays, barnFor, barnStage, currentStreak, levelFor, localDay } from '../core/growth';
import { useGame } from '../state/GameProvider';
import { DUR, EASE, enterUp } from '../ui/motion';
import { C, elevation, paperCard, R, T } from '../ui/theme';

export default function Home() {
  const game = useGame();
  const { save, counts } = game;
  const [showGrowth, setShowGrowth] = useState(false);
  const [editingBarn, setEditingBarn] = useState(false);
  const lv = levelFor(save.totalGrains);
  const newDecos = newDecorations(save).length;
  const today = game.today ?? localDay(new Date());
  const streak = currentStreak(save.streak, today);
  const daily = dailyProgress(save.activity, today);
  const tomorrow = Object.values(save.progress.stats).filter(s => s.box > 0 && s.dueDay === addDays(today, 1)).length;
  const freezes = save.streak.freezes ?? 0;
  const challengeDone = save.challenge.day === today;
  const haptic = save.settings.haptics;
  const session = save.activeSession;
  const startGame = () => router.push({ pathname: '/play', params: { mode: session ? 'resume' : 'normal' } });
  const openChallenge = () => {
    if (!challengeDone) router.push({ pathname: '/play', params: { mode: 'challenge' } });
    else Share.share({ message: shareText({ day: today, marks: save.challenge.marks, streak }) }).catch(() => {});
  };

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

      <Pressable accessibilityRole="button" onPress={() => setEditingBarn(true)} style={s.editBarn}>
        <Text style={s.linkText}>배치 바꾸기</Text>
      </Pressable>

      <Animated.View entering={enterUp(1)} style={s.mainActions}>
        <PressableScale onPress={startGame} haptic={haptic} style={s.primary} accessibilityRole="button"
          accessibilityLabel={`기본 게임 · ${session ? '이어 하기' : '10문제 · 하트 3개'}`}>
          <Text style={s.primaryText}>기본 게임</Text>
          <Text style={s.primarySub}>{session ? `이어 하기 · ${session.round.index}/${session.round.questions.length}` : '10문제 · 하트 3개'}</Text>
        </PressableScale>
        {/* 주제 퍼즐이 없어도 조합 퍼즐을 만들 수 있으므로 항상 표시한다. */}
        <PressableScale onPress={() => router.push('/puzzles')} haptic={haptic} style={s.puzzle} accessibilityRole="button">
          <Text style={s.puzzleText}>가로세로 퍼즐</Text>
          <Text style={s.puzzleSub}>낱말을 이어 곳간을 채워요</Text>
        </PressableScale>
      </Animated.View>

      <View style={s.moreActions}>
        <Pressable accessibilityRole="button" onPress={() => router.push('/notebook')} style={s.row}>
          <Text style={s.rowTitle}>오답노트</Text>
          <Text style={s.rowSub}>오늘 복습 {counts.due}개</Text>
          <Text style={s.chev}>›</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={openChallenge} style={s.row}>
          <View style={s.rowBody}>
            <Text style={s.rowTitle}>오늘의 문제 #{challengeNumber(today)}</Text>
            <Text style={s.rowSub}>{challengeDone
              ? `${marksToEmoji(save.challenge.marks)} ${markScore(save.challenge.marks)}/${save.challenge.marks.length} · 공유하기`
              : `모두에게 같은 ${CHALLENGE_SIZE}문제 · 하루 한 번`}</Text>
          </View>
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

      <Pressable accessibilityRole="button" accessibilityLabel="오늘의 곳간 키우기" accessibilityState={{ expanded: showGrowth }} aria-expanded={showGrowth}
        onPress={() => setShowGrowth(v => !v)} style={s.growthToggle}>
        <Text style={s.linkText}>오늘의 곳간 키우기</Text>
        <Text style={s.linkText}>{showGrowth ? '접기 −' : '보기 +'}</Text>
      </Pressable>
      {showGrowth && <View style={s.growthDetails}>
        <View style={s.status}>
          <View style={s.levelRow}>
            <Text style={s.level}>다람쥐 Lv.{lv.level}</Text>
            <Text style={s.xpText}>다음 레벨까지 낱알 {lv.need - lv.into}개</Text>
          </View>
          <XpBar ratio={lv.into / lv.need} />
          <View style={s.chips}>
            <Text style={s.chipText}>{streak > 0 ? `🔥 ${streak}일 연속` : '오늘 첫 판을 시작해 보세요'}</Text>
            {freezes > 0 && <View style={s.acorns} accessibilityLabel={`도토리 ${freezes}개`}>
              <AcornIcon size={16} /><Text style={s.chipText}>{freezes}</Text>
            </View>}
          </View>
          <Text style={s.xpText}>모은 낱알 {save.totalGrains.toLocaleString()}개</Text>
        </View>
        <DailyMission progress={daily} due={counts.due} tomorrow={tomorrow} onStart={() => router.push({
          pathname: '/play',
          params: session ? { mode: 'resume' } : counts.due ? { mode: 'review', count: String(Math.min(3, counts.due)) } : { mode: 'normal' },
        })} />
      </View>}
      {session && <Pressable accessibilityRole="button" style={s.footerLink} onPress={() => Alert.alert(
        '이 판을 끝낼까요?', '푼 문제 기록은 남고, 완료하지 않은 판의 낱알은 받지 않아요.',
        [{ text: '취소', style: 'cancel' }, { text: '이 판 끝내기', onPress: () => { void game.sessions?.discard(session.id).catch(() => {}); } }],
      )}><Text style={s.rowSub}>진행 중인 판 끝내기</Text></Pressable>}
      {!session && save.lastOutcome && <Pressable accessibilityRole="button" onPress={() => router.push('/result')} style={s.footerLink}>
        <Text style={s.rowSub}>최근 결과 보기</Text>
      </Pressable>}
    </ScrollView>
    {editingBarn && <BarnEditor onClose={() => setEditingBarn(false)} />}
  </SafeAreaView>;
}

function XpBar({ ratio }: { ratio: number }) {
  const reduce = useReducedMotion();
  const w = useSharedValue(reduce ? ratio : 0);
  useEffect(() => {
    w.value = reduce ? ratio : withDelay(DUR.base, withTiming(ratio, { duration: DUR.slow * 2, easing: EASE.out }));
  }, [ratio, reduce, w]);
  const st = useAnimatedStyle(() => ({ width: `${Math.max(0.02, w.value) * 100}%` }));
  return <View style={s.xpTrack}><Animated.View style={[s.xpFill, st]} /></View>;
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
  editBarn: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  mainActions: { gap: 10, paddingTop: 16, paddingBottom: 16 },
  primary: { backgroundColor: C.ink, borderRadius: R.card, paddingVertical: 16, paddingHorizontal: 16, alignItems: 'center', borderBottomWidth: 4, borderBottomColor: '#120D09', ...elevation(2) },
  primaryText: { fontFamily: T.num.fontFamily, color: C.grainLight, fontSize: 23, textAlign: 'center' },
  primarySub: { color: '#D9CBB4', fontSize: 13, marginTop: 4, fontWeight: '600', textAlign: 'center' },
  puzzle: { ...paperCard, paddingVertical: 16, paddingHorizontal: 16, alignItems: 'center', backgroundColor: C.grainSoft, borderColor: C.grain, borderBottomWidth: 4 },
  puzzleText: { fontFamily: T.num.fontFamily, color: C.ink, fontSize: 23, textAlign: 'center' },
  puzzleSub: { color: C.sub, fontSize: 13, marginTop: 4, fontWeight: '600', textAlign: 'center' },
  moreActions: { gap: 8 },
  row: { ...paperCard, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 14 },
  rowBody: { flex: 1, gap: 3 },
  rowTitle: { flexShrink: 1, color: C.ink, fontSize: 15, fontWeight: '700' },
  rowSub: { color: C.sub, fontSize: 12, fontWeight: '600' },
  chev: { marginLeft: 'auto', fontSize: 23, color: C.grainDeep },
  growthToggle: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 16, paddingHorizontal: 4, marginTop: 4 },
  growthDetails: { gap: 12 },
  status: { gap: 8 },
  levelRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, justifyContent: 'space-between', alignItems: 'baseline' },
  level: { ...T.title, fontSize: 21 },
  xpText: { fontSize: 13, color: C.sub, fontWeight: '600' },
  xpTrack: { height: 12, borderRadius: 6, backgroundColor: C.line, overflow: 'hidden' },
  xpFill: { height: '100%', borderRadius: 6, backgroundColor: C.grain },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  chipText: { fontSize: 13, color: C.sub, fontWeight: '700' },
  acorns: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  footerLink: { alignSelf: 'center', padding: 12 },
});
