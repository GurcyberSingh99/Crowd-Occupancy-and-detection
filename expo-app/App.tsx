import React from 'react';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import DashboardScreen from './screens/DashboardScreen';
import AreaDetailScreen from './screens/AreaDetailScreen';
import { AreaData } from './services/api';

export type RootStackParamList = {
  Dashboard: undefined;
  AreaDetail: { area: AreaData };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

const DarkTheme = {
  ...DefaultTheme,
  dark: true,
  colors: {
    ...DefaultTheme.colors,
    background: '#0a0c10',
    card: '#12141a',
    text: '#e4e6ed',
    border: '#2a2e3a',
    primary: '#6366f1',
    notification: '#ef4444',
  },
};

export default function App() {
  return (
    <NavigationContainer theme={DarkTheme}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          contentStyle: { backgroundColor: '#0a0c10' },
        }}
      >
        <Stack.Screen name="Dashboard" component={DashboardScreen} />
        <Stack.Screen name="AreaDetail" component={AreaDetailScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
