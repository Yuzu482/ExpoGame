import { setAudioModeAsync } from 'expo-audio';
import { Platform } from 'react-native';

let modeRequest: Promise<void> | null = null;

// 音乐和音效共用一次初始化。失败就留到下次播放重试，不把状态卡死。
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
