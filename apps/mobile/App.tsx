import React from "react";
import { SafeAreaView, StatusBar, StyleSheet } from "react-native";
import { MessageReadyContainer } from "./src/containers/MessageReadyContainer";

export default function App() {
  // The image-preparation flow and the public reader URL are not connected yet.
  // The container therefore keeps the share action disabled until real values
  // are supplied by the future preparation flow.
  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="light-content" />
      <MessageReadyContainer />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#020b18" },
});
