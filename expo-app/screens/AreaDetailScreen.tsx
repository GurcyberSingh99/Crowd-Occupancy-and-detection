import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking,
  Platform, StatusBar, Dimensions, Animated,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LineChart } from 'react-native-chart-kit';
import { colors, fonts } from '../theme';
import {
  fetchLatest, fetchHistory, fetchDailyStats,
  getExportCsvUrl, SnapshotData, HistorySlot, DailyStats, AreaData,
} from '../services/api';

type RootStackParamList = { Dashboard: undefined; AreaDetail: { area: AreaData } };
type Props = NativeStackScreenProps<RootStackParamList, 'AreaDetail'>;

const SCREEN_WIDTH = Dimensions.get('window').width;

export default function AreaDetailScreen({ route, navigation }: Props) {
  const { area } = route.params;
  const [live, setLive] = useState<SnapshotData | null>(null);
  const [history, setHistory] = useState<HistorySlot[]>([]);
  const [daily, setDaily] = useState<DailyStats | null>(null);
  const [activeTab, setActiveTab] = useState<'graph' | 'history'>('graph');
  const [prevCount, setPrevCount] = useState<number | null>(null);
  const [trend, setTrend] = useState<{ dir: 'up' | 'down' | 'stable'; diff: number }>({ dir: 'stable', diff: 0 });
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const poll = useCallback(async () => {
    try {
      const snap = await fetchLatest(area.id);
      if (snap && snap.people_count !== undefined) {
        setLive(prev => {
          if (prev) {
            const diff = snap.people_count - prev.people_count;
            if (diff > 2) setTrend({ dir: 'up', diff });
            else if (diff < -2) setTrend({ dir: 'down', diff });
            else setTrend({ dir: 'stable', diff: 0 });
          }
          return snap;
        });
      }
    } catch { }
  }, [area.id]);

  const loadHistory = useCallback(async () => {
    try {
      const data = await fetchHistory(area.id);
      setHistory(data);
    } catch { }
  }, [area.id]);

  const loadDaily = useCallback(async () => {
    try {
      const data = await fetchDailyStats(area.id);
      setDaily(data);
    } catch { }
  }, [area.id]);

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();
    poll();
    loadHistory();
    loadDaily();
    const liveTimer = setInterval(poll, 1000);
    const histTimer = setInterval(loadHistory, 30000);
    const dailyTimer = setInterval(loadDaily, 60000);
    return () => { clearInterval(liveTimer); clearInterval(histTimer); clearInterval(dailyTimer); };
  }, []);

  const count = live?.people_count ?? 0;
  const level = live?.occupancy_level ?? '--';
  const levelLower = level.toLowerCase();
  const levelColor = levelLower === 'low' ? colors.green : levelLower === 'moderate' ? colors.yellow : levelLower === 'high' ? colors.red : colors.tx3;
  const pct = Math.min(Math.round((count / area.max_capacity) * 100), 100);
  const ts = live?.timestamp ? new Date(live.timestamp) : null;

  // Chart data
  const reversedHistory = [...history].reverse();
  const chartLabels = reversedHistory.map(h => h.minutes_ago.replace('-', '–'));
  const chartData = reversedHistory.map(h => h.avg_people || 0);
  const hasChartData = chartData.some(v => v > 0);

  // Alert
  const showDanger = count >= area.threshold_high;
  const showWarning = !showDanger && count >= area.threshold_high * 0.7;

  return (
    <View style={s.container}>
      <StatusBar barStyle="light-content" />

      {/* Navbar */}
      <View style={s.navbar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={s.navBrand}>
          <Text style={s.navBrandIcon}>🎯</Text>
          <Text style={s.navBrandText}>Crowd Monitor</Text>
        </TouchableOpacity>
        <View style={s.navStatus}>
          <View style={s.dot} />
          <Text style={s.navStatusText}>Live</Text>
        </View>
      </View>

      <ScrollView style={s.scroll} contentContainerStyle={s.scrollContent} showsVerticalScrollIndicator={false}>
        <Animated.View style={{ opacity: fadeAnim }}>
          {/* Header */}
          <View style={s.header}>
            <View style={{ flex: 1 }}>
              <TouchableOpacity onPress={() => navigation.goBack()}>
                <Text style={s.backLink}>← Back to Dashboard</Text>
              </TouchableOpacity>
              <Text style={s.areaTitle}>{area.name}</Text>
              <Text style={s.areaSub}>
                {area.description || 'Live monitoring'} · {area.source_type === 'webcam' ? '📷 Webcam' : '🎬 Video'} · Cap: {area.max_capacity}
              </Text>
            </View>
            <TouchableOpacity
              style={s.exportBtn}
              onPress={() => Linking.openURL(getExportCsvUrl(area.id))}
            >
              <Text style={s.exportText}>⬇ CSV</Text>
            </TouchableOpacity>
          </View>

          {/* Alert banner */}
          {showDanger && (
            <View style={[s.alert, s.alertDanger]}>
              <Text style={s.alertDangerText}>⚠️ ALERT — Count ({count}) exceeds threshold ({area.threshold_high})!</Text>
            </View>
          )}
          {showWarning && (
            <View style={[s.alert, s.alertWarning]}>
              <Text style={s.alertWarningText}>⚡ Approaching threshold ({count}/{area.threshold_high})</Text>
            </View>
          )}

          {/* Main stats grid */}
          <View style={s.grid2}>
            {/* Big count card */}
            <View style={[s.card, s.statCard, { borderTopColor: levelColor, borderTopWidth: 3, paddingVertical: 24 }]}>
              <Text style={s.lbl}>People Detected Now</Text>
              <Text style={s.bigNum}>{live ? count : '--'}</Text>
              <Text style={[s.levelText, { color: levelColor }]}>{level}</Text>

              {/* Trend badge */}
              <View style={[s.trendBadge,
                trend.dir === 'up' ? s.trendUp : trend.dir === 'down' ? s.trendDown : s.trendStable
              ]}>
                <Text style={[s.trendText,
                  { color: trend.dir === 'up' ? colors.red : trend.dir === 'down' ? colors.green : colors.tx2 }
                ]}>
                  {trend.dir === 'up' ? `▲ Rising (+${trend.diff})` : trend.dir === 'down' ? `▼ Falling (${trend.diff})` : '— Stable'}
                </Text>
              </View>

              {/* Capacity bar */}
              <View style={s.capBar}>
                <View style={[s.capFill, {
                  width: `${pct}%`,
                  backgroundColor: pct < 40 ? colors.green : pct < 70 ? colors.yellow : colors.red,
                }]} />
              </View>
              <View style={s.capLabel}>
                <Text style={s.capLabelText}>0</Text>
                <Text style={s.capLabelText}>{pct}%</Text>
                <Text style={s.capLabelText}>{area.max_capacity}</Text>
              </View>

              {ts && <Text style={s.timeLabel}>Updated {ts.toLocaleTimeString()}</Text>}
            </View>

            {/* Side stats */}
            <View style={{ flex: 1, gap: 10 }}>
              <View style={[s.card, { flex: 1, justifyContent: 'center' }]}>
                <Text style={s.lbl}>10 Min Average</Text>
                <Text style={s.sideVal}>{daily?.avg ?? '--'}</Text>
              </View>
              <View style={[s.card, { flex: 1, justifyContent: 'center' }]}>
                <Text style={s.lbl}>Today's Peak</Text>
                <Text style={[s.sideVal, { color: colors.red }]}>{daily?.max ?? '--'}</Text>
                <Text style={s.sideSubVal}>Busiest: {daily?.busiest_hour ?? '--'}</Text>
              </View>
              <View style={[s.card, { flex: 1, justifyContent: 'center' }]}>
                <Text style={s.lbl}>Total Readings</Text>
                <Text style={[s.sideVal, { color: colors.cyan }]}>{daily?.total_readings ?? '--'}</Text>
              </View>
            </View>
          </View>

          {/* Daily Summary */}
          <View style={[s.card, { marginBottom: 12 }]}>
            <Text style={s.lbl}>📅 Today's Summary</Text>
            <View style={s.dailyGrid}>
              <View style={s.dailyItem}>
                <Text style={[s.dv, { color: colors.green }]}>{daily?.min ?? '--'}</Text>
                <Text style={s.dl}>Min</Text>
              </View>
              <View style={s.dailyItem}>
                <Text style={[s.dv, { color: colors.cyan }]}>{daily?.avg ?? '--'}</Text>
                <Text style={s.dl}>Avg</Text>
              </View>
              <View style={s.dailyItem}>
                <Text style={[s.dv, { color: colors.red }]}>{daily?.max ?? '--'}</Text>
                <Text style={s.dl}>Max</Text>
              </View>
            </View>
          </View>

          {/* Tabs */}
          <View style={s.tabs}>
            <TouchableOpacity
              style={[s.tab, activeTab === 'graph' && s.tabActive]}
              onPress={() => setActiveTab('graph')}
            >
              <Text style={[s.tabText, activeTab === 'graph' && s.tabTextActive]}>📈 Trend Graph</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.tab, activeTab === 'history' && s.tabActive]}
              onPress={() => { setActiveTab('history'); loadHistory(); }}
            >
              <Text style={[s.tabText, activeTab === 'history' && s.tabTextActive]}>📊 History</Text>
            </TouchableOpacity>
          </View>

          {/* Graph panel */}
          {activeTab === 'graph' && (
            <View style={[s.card, { paddingVertical: 16 }]}>
              <Text style={s.panelTitle}>People Count — Last 1 Hour</Text>
              {hasChartData ? (
                <LineChart
                  data={{
                    labels: chartLabels.length > 0 ? chartLabels : ['N/A'],
                    datasets: [{ data: chartData.length > 0 ? chartData : [0], color: () => colors.ac, strokeWidth: 2.5 }],
                  }}
                  width={SCREEN_WIDTH - 72}
                  height={200}
                  withDots={true}
                  withShadow={false}
                  withInnerLines={true}
                  fromZero
                  chartConfig={{
                    backgroundColor: colors.s1,
                    backgroundGradientFrom: colors.s1,
                    backgroundGradientTo: colors.s1,
                    decimalPlaces: 0,
                    color: (opacity = 1) => `rgba(99,102,241,${opacity})`,
                    labelColor: () => colors.tx2,
                    propsForBackgroundLines: { stroke: 'rgba(42,46,58,0.5)' },
                    propsForDots: { r: '4', strokeWidth: '2', stroke: '#fff' },
                  }}
                  bezier
                  style={{ borderRadius: 12 }}
                />
              ) : (
                <View style={{ alignItems: 'center', padding: 40 }}>
                  <Text style={{ color: colors.tx3, fontSize: 13 }}>No chart data yet</Text>
                </View>
              )}
            </View>
          )}

          {/* History panel */}
          {activeTab === 'history' && (
            <View style={[s.card, { paddingVertical: 16 }]}>
              <Text style={s.panelTitle}>Average Occupancy — 10 Min Intervals</Text>
              {history.map((slot, i) => {
                const slotLevel = slot.occupancy_level?.toLowerCase() || '';
                const borderColor = slotLevel === 'low' ? colors.green : slotLevel === 'moderate' ? colors.yellow : slotLevel === 'high' ? colors.red : colors.bd;
                return (
                  <View key={i} style={[s.slot, { borderLeftColor: borderColor, opacity: slot.avg_people === null ? 0.35 : 1 }]}>
                    <Text style={s.slotTime}>{slot.minutes_ago} min ago</Text>
                    <Text style={s.slotCount}>{slot.avg_people ?? 'No data'}</Text>
                    {slot.occupancy_level && (
                      <View style={[s.tag,
                        slotLevel === 'low' ? s.tagLow : slotLevel === 'moderate' ? s.tagMod : s.tagHigh
                      ]}>
                        <Text style={[s.tagText,
                          { color: slotLevel === 'low' ? colors.green : slotLevel === 'moderate' ? colors.yellow : colors.red }
                        ]}>{slot.occupancy_level}</Text>
                      </View>
                    )}
                  </View>
                );
              })}
              {history.length === 0 && (
                <Text style={{ color: colors.tx3, fontSize: 13, textAlign: 'center', padding: 20 }}>No history data yet</Text>
              )}
            </View>
          )}

          <View style={{ height: 40 }} />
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
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingVertical: 16 },
  backLink: { fontSize: 13, color: colors.tx2, marginBottom: 6 },
  areaTitle: { fontSize: 20, fontWeight: fonts.bold, color: colors.tx },
  areaSub: { fontSize: 12, color: colors.tx2, marginTop: 3 },
  exportBtn: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8,
    backgroundColor: colors.s2, borderWidth: 1, borderColor: colors.bd,
  },
  exportText: { color: colors.tx2, fontSize: 13, fontWeight: fonts.semibold },
  alert: { borderRadius: 12, padding: 14, marginBottom: 14, borderWidth: 1 },
  alertDanger: { backgroundColor: 'rgba(239,68,68,0.12)', borderColor: 'rgba(239,68,68,0.3)' },
  alertDangerText: { color: colors.red, fontWeight: fonts.semibold, fontSize: 13 },
  alertWarning: { backgroundColor: 'rgba(234,179,8,0.12)', borderColor: 'rgba(234,179,8,0.3)' },
  alertWarningText: { color: colors.yellow, fontWeight: fonts.semibold, fontSize: 13 },
  grid2: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  card: {
    backgroundColor: colors.s1, borderWidth: 1, borderColor: colors.bd,
    borderRadius: 14, padding: 18,
  },
  statCard: { flex: 1.2, alignItems: 'center' },
  lbl: { fontSize: 11, color: colors.tx2, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 },
  bigNum: { fontSize: 52, fontWeight: fonts.extrabold, color: colors.ac2, lineHeight: 56 },
  levelText: { fontSize: 14, fontWeight: fonts.bold, textTransform: 'uppercase', letterSpacing: 1.5, marginTop: 4 },
  trendBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginTop: 8 },
  trendUp: { backgroundColor: 'rgba(239,68,68,0.12)' },
  trendDown: { backgroundColor: 'rgba(34,197,94,0.12)' },
  trendStable: { backgroundColor: 'rgba(139,143,163,0.12)' },
  trendText: { fontSize: 11, fontWeight: fonts.semibold },
  capBar: { height: 8, borderRadius: 4, backgroundColor: colors.s3, overflow: 'hidden', marginTop: 12, width: '100%' },
  capFill: { height: '100%', borderRadius: 4 },
  capLabel: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginTop: 4 },
  capLabelText: { fontSize: 10, color: colors.tx2 },
  timeLabel: { fontSize: 10, color: colors.tx3, marginTop: 10 },
  sideVal: { fontSize: 20, fontWeight: fonts.bold, color: colors.tx },
  sideSubVal: { fontSize: 10, color: colors.tx2, marginTop: 2 },
  dailyGrid: { flexDirection: 'row', gap: 10, marginTop: 10 },
  dailyItem: { flex: 1, backgroundColor: colors.s2, borderRadius: 10, padding: 14, alignItems: 'center' },
  dv: { fontSize: 22, fontWeight: fonts.bold, marginBottom: 2 },
  dl: { fontSize: 10, color: colors.tx2 },
  tabs: {
    flexDirection: 'row', gap: 3, backgroundColor: colors.s1, borderRadius: 10,
    padding: 3, borderWidth: 1, borderColor: colors.bd, marginBottom: 10, marginTop: 4,
  },
  tab: { flex: 1, paddingVertical: 9, borderRadius: 7, alignItems: 'center' },
  tabActive: { backgroundColor: colors.ac },
  tabText: { fontSize: 12, fontWeight: fonts.semibold, color: colors.tx2 },
  tabTextActive: { color: '#fff' },
  panelTitle: { fontSize: 13, fontWeight: fonts.semibold, color: colors.tx2, marginBottom: 14, paddingHorizontal: 2 },
  slot: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 11, paddingHorizontal: 14, borderRadius: 9,
    backgroundColor: colors.s2, marginBottom: 6, borderLeftWidth: 3,
  },
  slotTime: { fontSize: 12, color: colors.tx2, minWidth: 90 },
  slotCount: { fontSize: 17, fontWeight: fonts.bold, color: colors.tx },
  tag: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 14 },
  tagLow: { backgroundColor: 'rgba(34,197,94,0.12)' },
  tagMod: { backgroundColor: 'rgba(234,179,8,0.12)' },
  tagHigh: { backgroundColor: 'rgba(239,68,68,0.12)' },
  tagText: { fontSize: 10, fontWeight: fonts.semibold, textTransform: 'uppercase' },
});
