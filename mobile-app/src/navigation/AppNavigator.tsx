/**
 * App Navigator
 * Main navigation structure for the mobile app
 */

import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator } from '@react-navigation/stack';
import { NavigationContainer } from '@react-navigation/native';
// Bundled with Expo; react-native-vector-icons is not a dependency of this app.
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';

// Import screens
import SalesRepDashboardScreen from '../screens/SalesRepDashboardScreen';
import ManagerDashboardScreen from '../screens/ManagerDashboardScreen';
import { OrderListScreen } from '../screens/OrderListScreen';
import DeliveryListScreen from '../screens/DeliveryListScreen';
import { CustomerSelectScreen } from '../screens/CustomerSelectScreen';
import { ProductCatalogScreen } from '../screens/ProductCatalogScreen';
import { CartScreen } from '../screens/CartScreen';
import VisitCheckInScreen from '../screens/VisitCheckInScreen';
import VisitHistoryScreen from '../screens/VisitHistoryScreen';
import VisitDetailScreen from '../screens/VisitDetailScreen';
import DeliveryDetailScreen from '../screens/DeliveryDetailScreen';
import DeliveryRouteScreen from '../screens/DeliveryRouteScreen';
import ProofOfDeliveryScreen from '../screens/ProofOfDeliveryScreen';
import RouteOptimizationScreen from '../screens/RouteOptimizationScreen';

const Tab = createBottomTabNavigator();
const Stack = createStackNavigator();

// Dashboard Stack
function DashboardStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="SalesRepDashboard"
        component={SalesRepDashboardScreen}
        options={{ title: 'Sales Dashboard' }}
      />
      <Stack.Screen
        name="ManagerDashboard"
        component={ManagerDashboardScreen}
        options={{ title: 'Manager Dashboard' }}
      />
      <Stack.Screen
        name="VisitCheckIn"
        component={VisitCheckInScreen}
        options={{ title: 'Check In' }}
      />
      <Stack.Screen
        name="VisitHistory"
        component={VisitHistoryScreen}
        options={{ title: 'Visit History' }}
      />
      <Stack.Screen
        name="VisitDetail"
        component={VisitDetailScreen}
        options={{ title: 'Visit Details' }}
      />
    </Stack.Navigator>
  );
}

// Orders Stack
function OrdersStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="OrderList"
        component={OrderListScreen}
        options={{ title: 'Orders' }}
      />
      <Stack.Screen
        name="CustomerSelect"
        component={CustomerSelectScreen}
        options={{ title: 'Select Customer' }}
      />
      <Stack.Screen
        name="ProductCatalog"
        component={ProductCatalogScreen}
        options={{ title: 'Products' }}
      />
      <Stack.Screen
        name="Cart"
        component={CartScreen}
        options={{ title: 'Cart' }}
      />
    </Stack.Navigator>
  );
}

// Delivery Stack
function DeliveryStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="DeliveryList"
        component={DeliveryListScreen}
        options={{ title: 'Deliveries' }}
      />
      <Stack.Screen
        name="DeliveryDetail"
        component={DeliveryDetailScreen}
        options={{ title: 'Delivery Details' }}
      />
      <Stack.Screen
        name="DeliveryRoute"
        component={DeliveryRouteScreen}
        options={{ title: 'Route' }}
      />
      <Stack.Screen
        name="ProofOfDelivery"
        component={ProofOfDeliveryScreen}
        options={{ title: 'Proof of Delivery' }}
      />
      <Stack.Screen
        name="RouteOptimization"
        component={RouteOptimizationScreen}
        options={{ title: 'Optimize Route' }}
      />
    </Stack.Navigator>
  );
}

// Main Tab Navigator
function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: React.ComponentProps<typeof Icon>['name'];

          if (route.name === 'Dashboard') {
            iconName = focused ? 'view-dashboard' : 'view-dashboard-outline';
          } else if (route.name === 'Orders') {
            iconName = focused ? 'cart' : 'cart-outline';
          } else if (route.name === 'Deliveries') {
            iconName = focused ? 'truck-delivery' : 'truck-delivery-outline';
          } else {
            iconName = 'help-circle-outline';
          }

          return <Icon name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: '#2196F3',
        tabBarInactiveTintColor: 'gray',
        headerShown: false,
      })}
    >
      <Tab.Screen name="Dashboard" component={DashboardStack} />
      <Tab.Screen name="Orders" component={OrdersStack} />
      <Tab.Screen name="Deliveries" component={DeliveryStack} />
    </Tab.Navigator>
  );
}

// Root Navigator
export default function AppNavigator() {
  return (
    <NavigationContainer>
      <MainTabs />
    </NavigationContainer>
  );
}
