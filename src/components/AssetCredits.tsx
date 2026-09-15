import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentProps, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';

type Credit = {
  title: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  author: string;
  detail: string;
  source: string;
  license: string;
  licenseUrl: string;
};

// Keep these short credits in step with assets/THIRD_PARTY.md.
const CREDITS: Credit[] = [
  {
    title: 'Music', icon: 'musical-notes-outline',
    author: 'MaouDamashii · Koichi Morita',
    detail: 'Piano 39 · Neorock 82 · Neorock 83. MP3 copies with playback fades and looping.',
    source: 'https://maou.audio/', license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
  {
    title: 'Sound effects', icon: 'volume-medium-outline',
    author: 'Pixel Combat · Helton Yan',
    detail: 'Seven effects. Renamed and converted from WAV to mono MP3. Copyright 2025 Helton Yan.',
    source: 'https://heltonyan.itch.io/pixelcombat', license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
  {
    title: 'Textures', icon: 'layers-outline', author: 'ambientCG',
    detail: 'Rock057 · Moss002 · Bricks075B · Asphalt027C. Color maps blended in the scene.',
    source: 'https://ambientcg.com/', license: 'CC0 1.0',
    licenseUrl: 'https://docs.ambientcg.com/license/',
  },
  {
    title: 'Icons', icon: 'shapes-outline', author: 'Ionicons · Ionic',
    detail: 'Interface icons supplied through Expo Vector Icons.',
    source: 'https://github.com/ionic-team/ionicons', license: 'MIT',
    licenseUrl: 'https://github.com/ionic-team/ionicons/blob/main/LICENSE',
  },
  {
    title: 'Game symbols', icon: 'diamond-outline', author: 'Material Design Icons · Pictogrammers',
    detail: 'MaterialCommunityIcons font supplied through Expo Vector Icons.',
    source: 'https://pictogrammers.com/library/mdi/', license: 'Apache 2.0',
    licenseUrl: 'https://pictogrammers.com/docs/general/license/',
  },
];

export function AssetCredits() {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  async function openLink(url: string) {
    setFailedUrl(null);
    try {
      await Linking.openURL(url);
    } catch {
      setFailedUrl(url);
    }
  }

  return <View style={styles.list}>
    {CREDITS.map((credit) => <View key={credit.title} style={styles.credit}>
      <View style={styles.heading}>
        <Ionicons name={credit.icon} size={20} color={colors.accent} />
        <Text style={styles.title}>{credit.title}</Text>
      </View>
      <Text style={styles.author}>{credit.author}</Text>
      <Text style={styles.detail}>{credit.detail}</Text>
      <View style={styles.links}>
        <Pressable accessibilityRole="link" accessibilityLabel={`${credit.title}: source`}
          onPress={() => void openLink(credit.source)} style={styles.link}>
          <Ionicons name="open-outline" size={16} color={colors.accent} />
          <Text style={styles.linkText}>Source</Text>
        </Pressable>
        <Pressable accessibilityRole="link" accessibilityLabel={`${credit.title}: ${credit.license} license`}
          onPress={() => void openLink(credit.licenseUrl)} style={styles.link}>
          <Text style={styles.linkText}>{credit.license}</Text>
        </Pressable>
      </View>
    </View>)}
    <Text style={styles.detail}>Thank you to the creators who shared their work.</Text>
    {failedUrl ? <Text accessibilityRole="alert" selectable style={styles.detail}>
      Could not open this link. You can copy it: {failedUrl}
    </Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  list: { gap: 18 },
  credit: { gap: 6 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.ink, fontSize: 16, fontWeight: '700', flexShrink: 1 },
  author: { color: colors.ink, fontSize: 14, lineHeight: 21 },
  detail: { color: colors.inkMuted, fontSize: 13, lineHeight: 20 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  link: { minWidth: 44, minHeight: 44, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  linkText: { color: colors.accent, fontSize: 13, textDecorationLine: 'underline' },
});
