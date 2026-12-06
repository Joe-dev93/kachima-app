import React from "react";
import { SafeAreaView, StatusBar, StyleSheet } from "react-native";
import { MessageReadyScreen } from "./src/screens/MessageReadyScreen";

export default function App() {
  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#020b18" />
      <MessageReadyScreen
        readerUrl="https://reader.kachima.app"
        onShare={() => {
          // Le partage natif photo + lien sera branché au flux de préparation.
          // Aucun faux partage n'est déclenché à ce stade.
        }}
        onGoHome={() => undefined}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#020b18" },
});
