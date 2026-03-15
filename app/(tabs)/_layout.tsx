import Colors from "@/constants/Colors";
import { useThemeSettings } from "@/contexts/ThemeSettingsContext";
import { Tabs, useRouter } from "expo-router";
import React from "react";
import { Platform, Text, View } from "react-native";

function TabBarIcon({ emoji }: { emoji: string }) {
  return <Text style={{ fontSize: 20 }}>{emoji}</Text>;
}

export default function TabLayout() {
  const { isDark } = useThemeSettings();
  const colorScheme = isDark ? "dark" : "light";
  const router = useRouter();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors[colorScheme].tint,
        tabBarInactiveTintColor: Colors[colorScheme].tabIconDefault,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "700",
          letterSpacing: 0.2,
        },
        tabBarStyle: {
          backgroundColor: Colors[colorScheme].card,
          borderTopColor: Colors[colorScheme].border,
          borderTopWidth: 1,
          height: Platform.OS === "ios" ? 92 : 70,
          paddingBottom: Platform.OS === "ios" ? 28 : 12,
          paddingTop: 10,
          shadowColor: "#0F172A",
          shadowOffset: { width: 0, height: -6 },
          shadowOpacity: 0.06,
          shadowRadius: 12,
          elevation: 10,
        },
        headerStyle: {
          backgroundColor: Colors[colorScheme].card,
        },
        headerTintColor: Colors[colorScheme].text,
        headerTitleStyle: {
          fontFamily: "SpaceMono",
          fontSize: 20,
        },
        headerShown: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Today",
          headerShown: false,
          tabBarIcon: () => <TabBarIcon emoji="🏠" />,
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: "Calendar",
          tabBarIcon: () => <TabBarIcon emoji="📅" />,
        }}
      />
      <Tabs.Screen
        name="add"
        options={{
          title: "Add",
          tabBarIcon: () => (
            <View
              style={{
                backgroundColor: Colors.primary,
                width: 50,
                height: 50,
                borderRadius: 25,
                justifyContent: "center",
                alignItems: "center",
                marginBottom: 6,
                shadowColor: Colors.primary,
                shadowOffset: { width: 0, height: 8 },
                shadowOpacity: 0.28,
                shadowRadius: 12,
                elevation: 8,
              }}
            >
              <Text style={{ fontSize: 24, color: "#FFFFFF" }}>+</Text>
            </View>
          ),
        }}
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            if (Platform.OS === "web" && typeof document !== "undefined") {
              const active = document.activeElement as HTMLElement | null;
              active?.blur();
            }
            router.push("/add-task");
          },
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: "Stats",
          tabBarIcon: () => <TabBarIcon emoji="📊" />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: () => <TabBarIcon emoji="⚙️" />,
        }}
      />
    </Tabs>
  );
}
