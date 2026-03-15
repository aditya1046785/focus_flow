import React, { useEffect, useRef } from "react";
import { Animated, Platform, Text } from "react-native";

interface Props {
  activeTaskName: string | null;
  gapInfo: { nextTaskName: string; minutesUntil: number } | null;
}

const BANNER_HEIGHT = 46;

export default function DNDBanner({ activeTaskName, gapInfo }: Props) {
  const heightAnim = useRef(new Animated.Value(0)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  const isVisible = activeTaskName !== null || gapInfo !== null;

  useEffect(() => {
    const toValue = isVisible ? 1 : 0;
    Animated.parallel([
      Animated.timing(heightAnim, {
        toValue,
        duration: 300,
        useNativeDriver: false,
      }),
      Animated.timing(opacityAnim, {
        toValue,
        duration: 300,
        useNativeDriver: Platform.OS !== "web",
      }),
    ]).start();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVisible]);

  const bannerHeight = heightAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, BANNER_HEIGHT],
  });

  const label = activeTaskName
    ? `\uD83D\uDD15 DND Active \u2014 ${activeTaskName}`
    : gapInfo
    ? `\u2615 Break \u2014 Next task in ${gapInfo.minutesUntil} min`
    : "";

  return (
    <Animated.View
      style={{
        height: bannerHeight,
        overflow: "hidden",
        backgroundColor: "#1F2937",
      }}
    >
      <Animated.View
        style={{
          opacity: opacityAnim,
          height: BANNER_HEIGHT,
          justifyContent: "center",
          alignItems: "center",
          paddingHorizontal: 16,
        }}
      >
        <Text
          style={{
            color: "#FFFFFF",
            fontWeight: "600",
            fontSize: 13,
            letterSpacing: 0.2,
          }}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}
