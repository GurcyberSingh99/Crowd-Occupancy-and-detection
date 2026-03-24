import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity,
  RefreshControl, Animated, StatusBar, Platform,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { colors, fonts } from '../theme';
import { fetchAreas, fetchLatest, fetchDailyStats, AreaData, SnapshotData, DailyStats } from '../services/api';

type RootStackParamList = { Dashboard: undefined; AreaDetail: { area: AreaData } };
type Props = NativeStackScreenProps<RootStackParamList, 'Dashboard'>;

export default function DashboardScreen({ navigation }: Props) {
  const [areas, setAreas] = useState<AreaData[]>([]);
  const [liveData, setLiveData] = useState<Record<number, SnapshotData>>({});
  const [dailyData, setDailyData] = useState<Record<number, DailyStats>>({});
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const loadAreas = useCallback(async () => {
    try {
      const data = await fetchAreas();
      setAreas(data);
      // Pre-populate live data from latest snapshots
      const live: Record<number, SnapshotData> = {};
      data.forEach(a => { if (a.latest) live[a.id] = a.latest; });
      setLiveData(live);
    } catch (e) {
      console.warn('Failed to load areas:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  const pollLive = useCallback(async () => {
    for (const area of areas) {
      try {
        const snap = await fetchLatest(area.id);
        if (snap && snap.people_count !== undefined) {
          setLiveData(prev => ({ ...prev, [area.id]: snap }));
        }
      } catch { }
    }
  }, [areas]);

  const loadDailyAll = useCallback(async () => {
    for (const area of areas) {
      try {
        const stats = await fetchDailyStats(area.id);
        setDailyData(prev => ({ ...prev, [area.id]: stats }));
      } catch { }
    }
  }, [areas]);

  useEffect(() => {
    loadAreas();
    Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
  }, []);

  useEffect(() => {
    if (areas.length === 0) return;
    const liveInterval = setInterval(pollLive, 2000);
    const dailyInterval = setInterval(loadDailyAll, 60000);
    pollLive();
    loadDailyAll();
    return () => { clearInterval(liveInterval); clearInterval(dailyInterval); };
  }, [areas]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadAreas();
    setRefreshing(false);
  };

  const filtered = areas.filter(a =>
    a.name.toLowerCase().includes(search.toLowerCase())
  );

  // Global stats
  const totalPeople = Object.values(liveData).reduce((s, d) => s + (d?.people_count || 0), 0);
  let busiest = '--';
  let busiestCount = 0;
  Object.entries(liveData).forEach(([id, d]) => {
    if (d && d.people_count > busiestCount) {
      busiestCount = d.people_count;
      busiest = d.area_name || 'Area ' + id;
    }
  });
  const avgOccupancy = areas.length > 0 ? Math.round(totalPeople / areas.length) : 0;

  const getLevelColor = (level?: string) => {
    if (!level) return colors.tx3;
    const l = level.toLowerCase();
    if (l === 'low') return colors.green;
    if (l === 'moderate') return colors.yellow;
    if (l === 'high') return colors.red;
    return colors.tx3;
  };

  const getCapPct = (count: number, max: number) => Math.min(Math.round((count / max) * 100), 100);

  return (
    <View style={s.container}>
      <StatusBar barStyle="light-content" />

      {/* Navbar */}
      <View style={s.navbar}>
        <View style={s.navBrand}>
          <Text style={s.navBrandIcon}>🎯</Text>
          <Text style={s.navBrandText}>Crowd Monitor</Text>
        </View>
        <View style={s.navStatus}>
          <View style={s.dot} />
          <Text style={s.navStatusText}>System Active</Text>
        </View>
      </View>

      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.ac} />}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={{ opacity: fadeAnim }}>
          {/* Hero */}
          <View style={s.hero}>
            <Text style={s.heroTitle}>
              Real-Time <Text style={s.heroAccent}>Crowd Monitoring</Text>
            </Text>
            <Text style={s.heroSub}>AI-powered occupancy detection across all monitored areas.</Text>
          </View>

          {/* Global Stats */}
          <View style={s.statsRow}>
            <View style={s.statCard}>
              <Text style={[s.statVal, { color: colors.ac }]}>{areas.length}</Text>
              <Text style={s.statLbl}>Active Areas</Text>
            </View>
            <View style={s.statCard}>
              <Text style={[s.statVal, { color: colors.cyan }]}>{totalPeople}</Text>
              <Text style={s.statLbl}>Total People</Text>
            </View>
            <View style={s.statCard}>
              <Text style={[s.statVal, { color: busiestCount > 12 ? colors.red : busiestCount > 5 ? colors.yellow : colors.green, fontSize: 16 }]}>
                {busiest}
              </Text>
              <Text style={s.statLbl}>Busiest</Text>
            </View>
            <View style={s.statCard}>
              <Text style={[s.statVal, { color: colors.green }]}>{avgOccupancy}</Text>
              <Text style={s.statLbl}>Avg</Text>
            </View>
          </View>

          {/* Search */}
          <View style={s.searchWrap}>
            <Text style={s.searchIcon}>🔍</Text>
            <TextInput
              style={s.searchInput}
              placeholder="Search areas by name..."
              placeholderTextColor={colors.tx3}
              value={search}
              onChangeText={setSearch}
            />
            {search ? (
              <Text style={s.searchCount}>{filtered.length} found</Text>
            ) : null}
          </View>

          {/* Section header */}
          <View style={s.sectionHdr}>
            <Text style={s.sectionTitle}>📍 Monitored Areas</Text>
            <Text style={s.sectionSub}>{areas.length} area{areas.length !== 1 ? 's' : ''} active</Text>
          </View>

          {/* Area Cards */}
          {loading ? (
            <View style={s.noResults}>
              <Text style={s.noResultsText}>Loading areas...</Text>
            </View>
          ) : filtered.length === 0 ? (
            <View style={s.noResults}>
              <Text style={s.noResultsText}>No areas match your search.</Text>
            </View>
          ) : (
            filtered.map(area => {
              const live = liveData[area.id];
              const daily = dailyData[area.id];
              const count = live?.people_count ?? 0;
              const level = live?.occupancy_level;
              const levelColor = getLevelColor(level);
              const pct = getCapPct(count, area.max_capacity);
              const ts = live?.timestamp ? new Date(live.timestamp) : null;

              return (
                <TouchableOpacity
                  key={area.id}
                  style={[s.areaCard, { borderTopColor: levelColor }]}
                  activeOpacity={0.85}
                  onPress={() => navigation.navigate('AreaDetail', { area })}
                >
                  {/* Top row */}
                  <View style={s.areaTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.areaName}>{area.name}</Text>
                      <Text style={s.areaDesc}>{area.description || 'Monitoring active'}</Text>
                    </View>
                    <View style={[s.areaSource, area.source_type === 'webcam' ? s.sourceWebcam : s.sourceVideo]}>
                      <Text style={[s.areaSourceText, { color: area.source_type === 'webcam' ? colors.cyan : colors.pink }]}>
                        {area.source_type === 'webcam' ? '📷 Live' : '🎬 Video'}
                      </Text>
                    </View>
                  </View>

                  {/* Middle */}
                  <View style={s.areaMiddle}>
                    <Text style={s.areaCount}>{live ? count : '--'}</Text>
                    <View>
                      <Text style={[s.areaLevel, { color: levelColor }]}>
                        {level || '--'}
                      </Text>
                      <Text style={s.areaTs}>
                        {ts ? `Updated ${ts.toLocaleTimeString()}` : 'Waiting for data...'}
                      </Text>
                    </View>
                  </View>

                  {/* Capacity bar */}
                  <View style={s.capBar}>
                    <View style={[s.capFill, {
                      width: `${pct}%`,
                      backgroundColor: pct < 40 ? colors.green : pct < 70 ? colors.yellow : colors.red,
                    }]} />
                  </View>

                  {/* Mini stats */}
                  <View style={s.miniStats}>
                    <View style={s.ams}>
                      <Text style={s.amsV}>{daily?.avg ?? '--'}</Text>
                      <Text style={s.amsL}>AVG</Text>
                    </View>
                    <View style={s.ams}>
                      <Text style={[s.amsV, { color: colors.red }]}>{daily?.max ?? '--'}</Text>
                      <Text style={s.amsL}>PEAK</Text>
                    </View>
                    <View style={s.ams}>
                      <Text style={[s.amsV, { color: colors.cyan }]}>{daily?.total_readings ?? '--'}</Text>
                      <Text style={s.amsL}>READINGS</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}

          {/* Quick Tips */}
          <View style={s.tipsRow}>
            {[
              { icon: '🟢', title: 'Low Occupancy', text: 'Safe and comfortable levels.' },
              { icon: '🟡', title: 'Moderate', text: 'Approaching typical threshold.' },
              { icon: '🔴', title: 'High Occupancy', text: 'Crowd control may be needed.' },
            ].map((tip, i) => (
              <View key={i} style={s.tipCard}>
                <Text style={s.tipIcon}>{tip.icon}</Text>
                <Text style={s.tipTitle}>{tip.title}</Text>
                <Text style={s.tipText}>{tip.text}</Text>
              </View>
            ))}
          </View>

          {/* Footer */}
          <View style={s.footer}>
            <Text style={s.footerText}>Powered by YOLOv8 AI · Data refreshes every 2s</Text>
          </View>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  navbar: {
    backgroundColor: 'rgba(18,20,26,0.95)',
    paddingHorizontal: 20, paddingTop: Platform.OS === 'ios' ? 56 : 12, paddingBottom: 12,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderBottomWidth: 1, borderBottomColor: colors.bd,
  },
  navBrand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  navBrandIcon: { fontSize: 18 },
  navBrandText: { fontSize: 17, fontWeight: fonts.extrabold, color: colors.ac2 },
  navStatus: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(34,197,94,0.1)', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.green },
  navStatusText: { fontSize: 11, fontWeight: fonts.semibold, color: colors.green },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 40 },
  hero: { alignItems: 'center', paddingTop: 28, paddingBottom: 22 },
  heroTitle: { fontSize: 26, fontWeight: fonts.black, color: colors.tx, textAlign: 'center' },
  heroAccent: { color: colors.ac2 },
  heroSub: { fontSize: 13, color: colors.tx2, marginTop: 4, textAlign: 'center' },
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  statCard: {
    flex: 1, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.bd,
    borderRadius: 12, padding: 12, alignItems: 'center',
  },
  statVal: { fontSize: 22, fontWeight: fonts.extrabold },
  statLbl: { fontSize: 9, color: colors.tx2, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 2 },
  searchWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.s1, borderRadius: 12, borderWidth: 1, borderColor: colors.bd,
    paddingHorizontal: 14, marginBottom: 18,
  },
  searchIcon: { fontSize: 16, marginRight: 8 },
  searchInput: { flex: 1, color: colors.tx, fontSize: 14, paddingVertical: 12, fontFamily: undefined },
  searchCount: { fontSize: 11, color: colors.tx3 },
  sectionHdr: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 14, fontWeight: fonts.bold, color: colors.tx },
  sectionSub: { fontSize: 11, color: colors.tx3 },
  noResults: { alignItems: 'center', padding: 40 },
  noResultsText: { color: colors.tx3, fontSize: 14 },
  areaCard: {
    backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.bd,
    borderRadius: 16, padding: 18, marginBottom: 12,
    borderTopWidth: 3,
  },
  areaTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  areaName: { fontSize: 16, fontWeight: fonts.bold, color: colors.tx, marginBottom: 2 },
  areaDesc: { fontSize: 11, color: colors.tx2 },
  areaSource: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  sourceWebcam: { backgroundColor: 'rgba(6,182,212,0.12)' },
  sourceVideo: { backgroundColor: 'rgba(236,72,153,0.12)' },
  areaSourceText: { fontSize: 10, fontWeight: fonts.semibold },
  areaMiddle: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12 },
  areaCount: { fontSize: 38, fontWeight: fonts.black, color: colors.ac2 },
  areaLevel: { fontSize: 12, fontWeight: fonts.bold, textTransform: 'uppercase', letterSpacing: 1 },
  areaTs: { fontSize: 10, color: colors.tx3, marginTop: 2 },
  capBar: { height: 6, borderRadius: 3, backgroundColor: colors.s3, overflow: 'hidden', marginBottom: 10 },
  capFill: { height: '100%', borderRadius: 3 },
  miniStats: { flexDirection: 'row', gap: 10 },
  ams: { flex: 1, alignItems: 'center', backgroundColor: colors.s2, borderRadius: 6, paddingVertical: 6 },
  amsV: { fontSize: 14, fontWeight: fonts.bold, color: colors.tx },
  amsL: { fontSize: 8, color: colors.tx3, textTransform: 'uppercase', letterSpacing: 0.3 },
  tipsRow: { flexDirection: 'row', gap: 8, marginTop: 20 },
  tipCard: {
    flex: 1, backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.bd,
    borderRadius: 12, padding: 14,
  },
  tipIcon: { fontSize: 18, marginBottom: 4 },
  tipTitle: { fontSize: 11, fontWeight: fonts.bold, color: colors.tx, marginBottom: 3 },
  tipText: { fontSize: 10, color: colors.tx2, lineHeight: 14 },
  footer: { alignItems: 'center', paddingVertical: 20, marginTop: 16, borderTopWidth: 1, borderTopColor: colors.bd },
  footerText: { fontSize: 10, color: colors.tx3 },
});
