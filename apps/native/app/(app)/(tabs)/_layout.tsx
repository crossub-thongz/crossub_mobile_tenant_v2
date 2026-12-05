import Ionicons from '@expo/vector-icons/Ionicons';
import { TabRouter, createStandardRouterNavigator, type NavigatorContentProps } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Gesture, GestureDetector, type GestureType } from 'react-native-gesture-handler';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDemo } from '@/src/demo/store';
import { colors } from '@/src/theme';
import { TabSwipeContext } from '@/src/ui/ui';

const HOME_SIZE = 56;
const BAR_PADDING = 12;
const BAR_BORDER = 1;
const ORDER = ['activity', 'inbox', 'index', 'payments', 'profile'] as const;
const PAGE_SPRING = { damping: 26, stiffness: 280, mass: 0.7, overshootClamping: true } as const;

const LABEL: Record<(typeof ORDER)[number], string> = {
  activity: 'Activity',
  inbox: 'Inbox',
  index: 'Home',
  payments: 'Payments',
  profile: 'Profile',
};

function TenantTabBar({
  state,
  navigateToTab,
}: {
  state: { index: number; routes: { key: string; name: string }[] };
  navigateToTab: (routeKey: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const unread = useDemo().threads.filter((thread) => thread.unread).length;
  const routes = ORDER.map((name) => state.routes.find((route) => route.name === name)).filter((route) => route != null);

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View style={styles.bar}>
        {routes.map((route) => {
          const index = state.routes.findIndex((item) => item.key === route.key);
          const focused = state.index === index;
          const name = route.name as (typeof ORDER)[number];
          const isHome = name === 'index';
          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={{ selected: focused }}
              onPress={() => {
                if (!focused) navigateToTab(route.key);
              }}
              hitSlop={isHome ? { top: 41 } : undefined}
              style={styles.item}
            >
              {isHome ? (
                <View style={styles.homeSlot}>
                  <Image source={require('../../../assets/brand/home-tab.png')} style={styles.home} />
                </View>
              ) : (
                <View>
                  <Ionicons name={iconName(name, focused)} size={22} color={focused ? colors.green : '#9aa8a1'} />
                  {name === 'inbox' && unread > 0 ? <View style={styles.dot} /> : null}
                </View>
              )}
              <Text style={[styles.label, focused && styles.labelOn, isHome && styles.homeLabel]}>{LABEL[name]}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function iconName(name: Exclude<(typeof ORDER)[number], 'index'>, focused: boolean): keyof typeof Ionicons.glyphMap {
  if (name === 'activity') return focused ? 'list' : 'list-outline';
  if (name === 'inbox') return focused ? 'chatbubble-ellipses' : 'chatbubble-ellipses-outline';
  if (name === 'payments') return focused ? 'card' : 'card-outline';
  return focused ? 'person' : 'person-outline';
}

function PagerContent({
  state,
  descriptors,
  actions,
  preload,
}: NavigatorContentProps<{ title?: string }, Record<string, never>, object, { preload: (name: string) => void }>) {
  const focusedName = state.routes[state.index]?.name ?? 'index';
  const selected = (ORDER as readonly string[]).includes(focusedName) ? (focusedName as (typeof ORDER)[number]) : 'index';
  const visualIndex = Math.max(0, ORDER.indexOf(selected));
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const shown = useRef(visualIndex);
  const dragging = useRef(false);
  const pages = ORDER.map((name) => state.routes.find((route) => route.name === name)).filter((route) => route != null);
  const pagesRef = useRef(pages);
  const actionsRef = useRef(actions);
  pagesRef.current = pages;
  actionsRef.current = actions;
  const offset = useSharedValue(0);
  const dragStart = useSharedValue(0);
  const widthSv = useSharedValue(0);
  const countSv = useSharedValue(pages.length);
  const placed = useRef(false);
  const panRef = useRef<GestureType | undefined>(undefined);

  useEffect(() => {
    widthSv.value = frame.width;
    countSv.value = Math.max(pages.length, 1);
  }, [countSv, frame.width, pages.length, widthSv]);

  useEffect(() => {
    for (const name of ORDER) {
      const route = state.routes.find((item) => item.name === name);
      if (!route || route.key === name) preload(name);
    }
  }, [preload, state.routes]);

  useEffect(() => {
    if (!frame.width || dragging.current) return;
    const target = -visualIndex * frame.width;
    if (!placed.current) {
      offset.value = target;
      placed.current = true;
      shown.current = visualIndex;
      return;
    }
    if (visualIndex === shown.current) return;
    shown.current = visualIndex;
    offset.value = withSpring(target, PAGE_SPRING);
  }, [visualIndex, frame.width, offset]);

  const settle = useCallback((next: number) => {
    dragging.current = false;
    const route = pagesRef.current[next];
    if (!route || next === shown.current) return;
    shown.current = next;
    actionsRef.current.navigate(route.name, route.params);
  }, []);

  const markDragging = useCallback(() => {
    dragging.current = true;
  }, []);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .withRef(panRef)
        .activeOffsetX([-14, 14])
        .failOffsetY([-12, 12])
        .onStart(() => {
          dragStart.value = offset.value;
          runOnJS(markDragging)();
        })
        .onUpdate((event) => {
          const width = widthSv.value;
          const count = countSv.value;
          if (!width || count < 2) return;
          const min = -((count - 1) * width);
          offset.value = Math.min(0, Math.max(min, dragStart.value + event.translationX));
        })
        .onEnd((event) => {
          const width = widthSv.value;
          const count = countSv.value;
          if (!width || count < 2) {
            runOnJS(settle)(0);
            return;
          }
          const projected = offset.value + event.velocityX * 0.18;
          const next = Math.max(0, Math.min(count - 1, Math.round(-projected / width)));
          offset.value = withSpring(-next * width, PAGE_SPRING);
          runOnJS(settle)(next);
        }),
    [countSv, dragStart, markDragging, offset, settle, widthSv],
  );

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  return (
    <View
      style={styles.pages}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (!placed.current && width > 0) {
          offset.value = -visualIndex * width;
          placed.current = true;
          shown.current = visualIndex;
        }
        setFrame((current) => (current.width === width && current.height === height ? current : { width, height }));
      }}
    >
      {frame.width > 0 && frame.height > 0 ? (
        <TabSwipeContext.Provider value={panRef}>
        <GestureDetector gesture={pan}>
          <Animated.View style={[{ flexDirection: 'row', width: frame.width * pages.length, height: frame.height }, rowStyle]}>
            {pages.map((route) => (
              <View key={route.key} style={{ width: frame.width, height: frame.height }}>
                {descriptors[route.key]?.render()}
              </View>
            ))}
          </Animated.View>
        </GestureDetector>
        </TabSwipeContext.Provider>
      ) : null}
      <View pointerEvents="box-none" style={styles.tabBar}>
        <TenantTabBar
          state={state}
          navigateToTab={(routeKey) => {
            const route = state.routes.find((item) => item.key === routeKey);
            if (route) actions.navigate(route.name, route.params);
          }}
        />
      </View>
    </View>
  );
}

const SwipeTabs = createStandardRouterNavigator(PagerContent, TabRouter, {
  processDescriptors: (descriptors, state, describe) => {
    const missing = state.routeNames.filter((name) => !state.routes.some((route) => route.name === name));
    if (missing.length === 0) return descriptors;
    return {
      ...descriptors,
      ...Object.fromEntries(missing.map((name) => [name, describe({ key: undefined, name })])),
    };
  },
  processState: (state, descriptors) => {
    const missing = state.routeNames.some((name) => !state.routes.some((route) => route.name === name));
    if (!missing) return state;
    const focusedKey = state.routes[state.index]?.key;
    const routes = state.routeNames.map((name) => {
      const existing = state.routes.find((route) => route.name === name);
      if (existing) return existing;
      return { ...descriptors[name]?.route, key: name, name };
    });
    return { ...state, routes, index: Math.max(0, routes.findIndex((route) => route.key === focusedKey)) };
  },
  createProps: ({ dispatch }) => ({
    preload: (name: string) => dispatch({ type: 'PRELOAD', payload: { name } }),
  }),
});

export default function TabsLayout() {
  return (
    <SwipeTabs>
      <SwipeTabs.Screen name="activity" options={{ title: 'Activity' }} />
      <SwipeTabs.Screen name="inbox" options={{ title: 'Inbox' }} />
      <SwipeTabs.Screen name="index" options={{ title: 'Home' }} />
      <SwipeTabs.Screen name="payments" options={{ title: 'Payments' }} />
      <SwipeTabs.Screen name="profile" options={{ title: 'Profile' }} />
    </SwipeTabs>
  );
}

const styles = StyleSheet.create({
  pages: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  tabBar: { position: 'absolute', left: 0, right: 0, bottom: 0, overflow: 'visible', zIndex: 2 },
  wrap: { backgroundColor: 'transparent', paddingHorizontal: 16, overflow: 'visible' },
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#fff',
    borderRadius: 28,
    paddingHorizontal: 8,
    paddingTop: BAR_PADDING,
    paddingBottom: BAR_PADDING,
    borderWidth: BAR_BORDER,
    borderColor: colors.greenLine,
    overflow: 'visible',
  },
  item: { flex: 1, alignItems: 'center', gap: 4, overflow: 'visible' },
  homeSlot: { height: 22, alignItems: 'center', overflow: 'visible' },
  home: {
    position: 'absolute',
    width: HOME_SIZE,
    height: HOME_SIZE,
    borderRadius: HOME_SIZE / 2,
    top: -(HOME_SIZE / 2) - BAR_PADDING - BAR_BORDER,
  },
  label: { color: '#9aa8a1', fontSize: 11, fontWeight: '600' },
  labelOn: { color: colors.green },
  homeLabel: { color: colors.green, fontWeight: '700' },
  dot: { position: 'absolute', top: -2, right: -4, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger },
});
