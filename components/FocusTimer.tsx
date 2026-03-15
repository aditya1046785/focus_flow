import { Task } from "@/types";
import React, { useEffect, useRef } from "react";
import {
    Animated,
    Platform,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

interface Props {
  task: Task;
  now: number;
  minimized: boolean;
  onComplete: () => void;
  onMinimize: () => void;
}

const TAB_BAR_HEIGHT = Platform.OS === "ios" ? 92 : 70;
const BOTTOM_OFFSET = TAB_BAR_HEIGHT + 14;

function taskEndMs(task: Task): number {
  const [y, mo, d] = task.date.split("-").map(Number);
  const [h, m] = task.endTime.split(":").map(Number);
  return new Date(y, mo - 1, d, h, m, 0, 0).getTime();
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return "0:00 remaining";
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, "0")} remaining`;
}

export default function FocusTimer({
  task,
  now,
  minimized,
  onComplete,
  onMinimize,
}: Props) {
  const slideAnim = useRef(new Animated.Value(160)).current;
  const expandAnim = useRef(new Animated.Value(minimized ? 0 : 1)).current;

  // Slide in on mount
  useEffect(() => {
    Animated.spring(slideAnim, {
      toValue: 0,
      tension: 65,
      friction: 11,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Animate between expanded and minimized
  useEffect(() => {
    Animated.timing(expandAnim, {
      toValue: minimized ? 0 : 1,
      duration: 220,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minimized]);

  const remaining = taskEndMs(task) - now;
  const countdown = formatCountdown(remaining);

  const cardOpacity = expandAnim;
  const pillOpacity = expandAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });

  return (
    <Animated.View
      style={{
        position: "absolute",
        bottom: BOTTOM_OFFSET,
        left: 16,
        right: 16,
        transform: [{ translateY: slideAnim }],
      }}
    >
      {/* Full card */}
      <Animated.View
        pointerEvents={minimized ? "none" : "auto"}
        style={{ opacity: cardOpacity, position: minimized ? "absolute" : "relative", width: "100%" }}
      >
        <View
          style={{
            backgroundColor: "#1F2937",
            borderRadius: 18,
            paddingVertical: 14,
            paddingHorizontal: 16,
            flexDirection: "row",
            alignItems: "center",
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 8 },
            shadowOpacity: 0.25,
            shadowRadius: 16,
            elevation: 14,
          }}
        >
          {/* Info */}
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontSize: 10,
                fontWeight: "700",
                color: "#9CA3AF",
                textTransform: "uppercase",
                letterSpacing: 1,
                marginBottom: 3,
              }}
            >
              Focus Mode
            </Text>
            <Text
              style={{
                fontSize: 14,
                fontWeight: "700",
                color: "#FFFFFF",
                marginBottom: 2,
              }}
              numberOfLines={1}
            >
              {task.title}
            </Text>
            <Text
              style={{
                fontSize: 13,
                color: "#A5B4FC",
                fontWeight: "600",
              }}
            >
              ⏱ {countdown}
            </Text>
          </View>

          {/* Buttons */}
          <View style={{ flexDirection: "row", gap: 8, marginLeft: 12 }}>
            <TouchableOpacity
              onPress={onComplete}
              activeOpacity={0.8}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: "#16A34A",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontSize: 18 }}>✅</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={onMinimize}
              activeOpacity={0.8}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: "#374151",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontSize: 15, color: "#9CA3AF", fontWeight: "700" }}>✕</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Animated.View>

      {/* Minimized pill */}
      <Animated.View
        pointerEvents={minimized ? "auto" : "none"}
        style={{
          opacity: pillOpacity,
          position: "absolute",
          bottom: 0,
          left: 0,
        }}
      >
        <TouchableOpacity
          onPress={onMinimize}
          activeOpacity={0.85}
          style={{
            backgroundColor: "#6366F1",
            borderRadius: 22,
            paddingHorizontal: 14,
            paddingVertical: 9,
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            shadowColor: "#6366F1",
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.35,
            shadowRadius: 8,
            elevation: 8,
          }}
        >
          <Text style={{ fontSize: 14 }}>🎯</Text>
          <Text style={{ color: "#FFFFFF", fontWeight: "600", fontSize: 12 }}>
            {countdown}
          </Text>
        </TouchableOpacity>
      </Animated.View>
    </Animated.View>
  );
}
