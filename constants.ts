
import type { VoiceOption } from './types';

export const DEFAULT_STORY_TEXT = `बहुत समय पहले, एक छोटे से गाँव में आरव नाम का एक प्यारा सा लड़का रहता था।
उसे रात में तारों को देखना बहुत पसंद था!
हर रात वह आसमान की ओर देखता और सोचता — उन तारों के पार क्या होगा?
एक रात, एक चमकीला तारा उसके सामने आकर रुक गया।
तारा मुस्कुराया और बोला, “आरव, क्या तुम मेरे साथ चलोगे?”
आरव ने हँसते हुए कहा, “हाँ! चलो देखते हैं आसमान के उस पार क्या है!”
और फिर वह जादुई यात्रा शुरू हुई।`;

export const DEFAULT_MULTI_SPEAKER_TEXT = `आरव: तारा, देखो! वो तारा कितना चमक रहा है!
तारा: हाँ, आरव! वह बहुत सुंदर है। चलो, उसके पास चलते हैं।
आरव: क्या हम सच में जा सकते हैं?
तारा: क्यों नहीं! मेरी जादुई दुनिया में सब कुछ संभव है।`;


export const HINDI_VOICES: VoiceOption[] = [
  { name: 'Kore (Balanced)', value: 'Kore' },
  { name: 'Puck (Deep)', value: 'Puck' },
  { name: 'Charon (Expressive)', value: 'Charon' },
  { name: 'Fenrir (Strong)', value: 'Fenrir' },
  { name: 'Zephyr (Calm)', value: 'Zephyr' },
];
