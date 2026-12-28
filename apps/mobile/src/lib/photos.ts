import { Platform } from 'react-native';

type Purpose = 'avatar' | 'card' | 'portrait';

function release(uri: string) {
  if (Platform.OS === 'web') {
    URL.revokeObjectURL(uri);
  } else {
    const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
    if (uri.startsWith(Paths.cache.uri.replace(/\/$/, '') + '/')) new File(uri).delete();
  }
}

export async function pickJpeg(purpose: Purpose) {
  const picker = require('expo-image-picker') as typeof import('expo-image-picker');
  const result = await picker.launchImageLibraryAsync({ mediaTypes: ['images'] });
  if (result.canceled) return;
  const { uri, width, height, fileSize } = result.assets[0];
  try {
    if (!width || !height || width * height > 25000000 || (fileSize ?? 0) > 15000000) throw Error();
    const { manipulateAsync, SaveFormat } = require('expo-image-manipulator') as typeof import('expo-image-manipulator');
    const size = Math.min(Math.max(width, height), { avatar: 320, card: 1360, portrait: 900 }[purpose]);
    const image = await manipulateAsync(uri, [{ resize: width > height ? { width: size } : { height: size } }],
      { format: SaveFormat.JPEG, compress: 0.76, base64: true });
    release(image.uri);
    const data = image.base64;
    if (!data || data.length > { avatar: 133332, card: 666664, portrait: 400000 }[purpose]) throw Error();
    return data;
  } finally { release(uri); }
}

export const jpeg = (data: string) => ({ uri: `data:image/jpeg;base64,${data}` });
