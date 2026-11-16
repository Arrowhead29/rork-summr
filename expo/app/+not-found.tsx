import React from "react";
import { Link, Stack } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/MonoText";
import { useColors } from "@/providers/ThemeProvider";

/** A link that leads nowhere in the app: say so, in the theme in use, with the way back. */
export default function NotFoundScreen() {
  const Colors = useColors();
  return (
    <>
      <Stack.Screen options={{ title: "Not Found" }} />
      <View style={[styles.container, { backgroundColor: Colors.background }]}>
        <Text style={[styles.title, { color: Colors.textPrimary }]}>Nothing’s here.</Text>
        <Link href="/" style={styles.link}>
          <Text style={[styles.linkText, { color: Colors.gradientTeal }]}>Back to Summr</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: "bold" as const,
  },
  link: {
    marginTop: 15,
    paddingVertical: 15,
  },
  linkText: {
    fontSize: 14,
  },
});
