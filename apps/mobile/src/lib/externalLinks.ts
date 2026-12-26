import { Linking } from 'react-native';

export type Coordinates = { latitude: number; longitude: number };

export function readCoordinates(lat: string | undefined, lng: string | undefined): Coordinates | null {
  if (!lat?.trim() || !lng?.trim()) return null;

  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
    return null;
  }
  return { latitude, longitude };
}

function mapsUrl({ latitude, longitude }: Coordinates) {
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}

export function openGoogleMaps(coordinates: Coordinates) {
  return Linking.openURL(mapsUrl(coordinates));
}

export function openWaze({ latitude, longitude }: Coordinates) {
  return Linking.openURL(`https://waze.com/ul?ll=${latitude},${longitude}&navigate=yes`);
}

function phoneDigits(phone: string) {
  const digits = phone.replace(/\D/g, '');
  if (!/^[1-9][0-9]{1,14}$/.test(digits)) throw new Error('Número de teléfono inválido');
  return digits;
}

export async function openWhatsApp(
  coordinates: Coordinates,
  phone?: string,
  message = 'Hola, esta es mi ubicación para el auxilio vial:',
) {
  const text = encodeURIComponent(`${message} ${mapsUrl(coordinates)}`);
  await Linking.openURL(`https://wa.me/${phone ? phoneDigits(phone) : ''}?text=${text}`);
}

export async function callPhone(phone: string) {
  await Linking.openURL(`tel:+${phoneDigits(phone)}`);
}
