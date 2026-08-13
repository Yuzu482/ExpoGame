import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Audio } from 'expo-av';

const SOURCE = require('./assets/maou_bgm_piano39.mp3');

export default function App() {
  const [status, setStatus] = useState('not started');

  useEffect(() => {
    let sound;
    let active = true;
    (async () => {
      try {
        if (Platform.OS !== 'web') {
          await Audio.setAudioModeAsync({ playsInSilentModeIOS: true });
        }
        const result = await Audio.Sound.createAsync(SOURCE, {
          shouldPlay: false,
          isLooping: false,
        });
        sound = result.sound;
        if (active) setStatus('module imported; Audio.Sound.createAsync succeeded');
      } catch (error) {
        if (active) setStatus(`runtime error: ${String(error)}`);
      }
    })();
    return () => {
      active = false;
      void sound?.unloadAsync();
    };
  }, []);

  return <View style={styles.root}>
    <Text style={styles.title}>ExpoGame MP3 repro</Text>
    <Text style={styles.body}>expo-av ~16.0.8</Text>
    <Text style={styles.body}>status: {status}</Text>
    <Text style={styles.note}>single local MP3; no PNG or other binary assets</Text>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { fontSize: 22, fontWeight: '800' },
  body: { marginTop: 12, fontSize: 16, textAlign: 'center' },
  note: { marginTop: 12, color: '#667085', textAlign: 'center' },
});
