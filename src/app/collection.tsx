// 곳간 꾸미기: 모은 장식을 보고 곳간에 놓거나 뺀다. 낱말 도감은 /words로 따로 둔다.
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DecorationAlbum } from '../components/DecorationAlbum';
import { C, pageColumn, T } from '../ui/theme';

export default function Collection() {
  return <SafeAreaView style={s.screen}>
    <View style={s.header}>
      <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button"><Text style={s.back}>‹ 뒤로</Text></Pressable>
      <Text style={s.title}>곳간 꾸미기</Text>
      <View style={{ width: 48 }} />
    </View>
    <ScrollView contentContainerStyle={s.content}>
      <DecorationAlbum />
    </ScrollView>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  header: { ...pageColumn, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12 },
  back: { fontSize: 16, color: C.sub, fontWeight: '700', minWidth: 48 },
  title: { ...T.title, fontSize: 20 },
  content: { ...pageColumn, padding: 18, gap: 14, paddingBottom: 40 },
});
