import { Alert, Linking } from 'react-native';

/** Digits (and a leading +) only: "90924 26883" → "9092426883" */
function clean(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

/**
 * Open the phone's dialer with the number filled in (one more tap places the call).
 * tel: links need no permission and no native module, so this also ships in an OTA update.
 */
export async function callNumber(phone: string): Promise<void> {
  try {
    await Linking.openURL(`tel:${clean(phone)}`);
  } catch {
    Alert.alert('Could not open the dialer', `Please dial ${phone} from your phone app.`);
  }
}

/** Open a WhatsApp chat with an Indian mobile number, with an optional pre-filled message */
export async function openWhatsApp(phone: string, text?: string): Promise<void> {
  let digits = clean(phone).replace(/^\+/, '');
  if (digits.length === 10) digits = `91${digits}`;
  const url = `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('Could not open WhatsApp', `Please message ${phone} on WhatsApp or call instead.`);
  }
}
