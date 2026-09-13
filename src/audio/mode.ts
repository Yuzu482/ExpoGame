import { setAudioModeAsync } from 'expo-audio';
import { Platform } from 'react-native';

let modeRequest: Promise<void> | null = null;

// Music and effects share initialization. Retry on the next playback if it fails.
export async function ensureAudioMode() {
  if (Platform.OS === 'web') return;
  if (!modeRequest) {
    modeRequest = setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: false,
      interruptionMode: 'duckOthers',
    }).catch(() => { modeRequest = null; });
  }
  await modeRequest;
}
