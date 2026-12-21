/**
 * The message Today writes for each reason, in the customer's language (English, Hindi, Telugu,
 * Tamil, Kannada -- Inventory's Help languages). Staff change anything before sending; nothing is
 * sent from here: WhatsApp opens on their phone with the words in it.
 *
 * {name} their first name, {shop} the shop's name, {item} the piece ("maroon Kanchi silk saree").
 * A native speaker should read these before a shop uses them (written 28 Oct 2026).
 */
export const LANGUAGES = [
  ['en', 'English'], ['hi', 'हिन्दी'], ['te', 'తెలుగు'], ['ta', 'தமிழ்'], ['kn', 'ಕನ್ನಡ']
];

const OUR_SHOP = { en: 'our shop', hi: 'हमारी दुकान', te: 'మా షాప్', ta: 'எங்கள் கடை', kn: 'ನಮ್ಮ ಅಂಗಡಿ' };

const T = {
  // A birthday or anniversary whose wish does not go by itself (21 Dec).
  wishBirthday: {
    en: 'Happy birthday, {name}! Wishing you a wonderful year from all of us at {shop}.',
    hi: '{name} जी, जन्मदिन की हार्दिक शुभकामनाएँ! {shop} के हम सबकी ओर से आपका साल बहुत अच्छा रहे।',
    te: '{name} గారు, పుట్టినరోజు శుభాకాంక్షలు! ఈ సంవత్సరం మీకు ఎంతో బాగుండాలని {shop}లోని మా అందరి కోరిక.',
    ta: 'இனிய பிறந்தநாள் வாழ்த்துகள், {name}! இந்த ஆண்டு உங்களுக்கு மிகச் சிறப்பாக அமைய {shop}-இல் உள்ள எங்கள் அனைவரின் வாழ்த்துகள்.',
    kn: '{name} ಅವರೇ, ಹುಟ್ಟುಹಬ್ಬದ ಹಾರ್ದಿಕ ಶುಭಾಶಯಗಳು! ಈ ವರ್ಷ ನಿಮಗೆ ತುಂಬಾ ಚೆನ್ನಾಗಿರಲಿ ಎಂದು {shop}ನ ನಮ್ಮೆಲ್ಲರ ಹಾರೈಕೆ.'
  },
  wishAnniversary: {
    en: 'Happy anniversary, {name}! Warm wishes from all of us at {shop}.',
    hi: '{name} जी, सालगिरह की हार्दिक शुभकामनाएँ! {shop} के हम सबकी ओर से।',
    te: '{name} గారు, పెళ్లిరోజు శుభాకాంక్షలు! {shop}లోని మా అందరి తరఫున.',
    ta: 'இனிய திருமண நாள் வாழ்த்துகள், {name}! {shop}-இல் உள்ள எங்கள் அனைவரிடமிருந்தும்.',
    kn: '{name} ಅವರೇ, ವಿವಾಹ ವಾರ್ಷಿಕೋತ್ಸವದ ಹಾರ್ದಿಕ ಶುಭಾಶಯಗಳು! {shop}ನ ನಮ್ಮೆಲ್ಲರಿಂದ.'
  },
  promise: {
    en: 'Hello {name}, this is {shop}. Following up as promised. When is a good time to talk, or would you like to drop in?',
    hi: 'नमस्ते {name} जी, {shop} से बात कर रहे हैं। वादे के मुताबिक़ आपसे संपर्क कर रहे हैं — बात करने का सही समय बताइए, या दुकान पर आइए।',
    te: 'నమస్తే {name} గారు, {shop} నుండి. మాట ఇచ్చినట్టు మిమ్మల్ని సంప్రదిస్తున్నాం — మాట్లాడటానికి మీకు వీలైన సమయం చెప్పండి, లేదా షాప్‌కి రండి.',
    ta: 'வணக்கம் {name}, {shop}-லிருந்து. சொன்னபடி உங்களைத் தொடர்பு கொள்கிறோம் — பேச வசதியான நேரத்தைச் சொல்லுங்கள், அல்லது கடைக்கு வாருங்கள்.',
    kn: 'ನಮಸ್ಕಾರ {name} ಅವರೇ, {shop} ಇಂದ. ಮಾತು ಕೊಟ್ಟಂತೆ ನಿಮ್ಮನ್ನು ಸಂಪರ್ಕಿಸುತ್ತಿದ್ದೇವೆ — ಮಾತನಾಡಲು ಅನುಕೂಲವಾದ ಸಮಯ ತಿಳಿಸಿ, ಅಥವಾ ಅಂಗಡಿಗೆ ಬನ್ನಿ.'
  },
  // A lead to follow up (18 Dec: every follow-up on To do today).
  lead: {
    en: 'Hello {name}, this is {shop}. Getting back to you about what you asked us. When is a good time to talk, or would you like to drop in?',
    hi: 'नमस्ते {name} जी, {shop} से। आपने जो पूछा था, उसके बारे में आपसे फिर बात करना चाहते हैं। बात करने का अच्छा समय कब है, या आप दुकान आना चाहेंगे?',
    te: 'నమస్తే {name} గారు, {shop} నుండి. మీరు అడిగిన దాని గురించి మళ్ళీ మాట్లాడాలనుకుంటున్నాం. మాట్లాడటానికి ఎప్పుడు వీలవుతుంది, లేదా షాప్‌కి రావాలనుకుంటున్నారా?',
    ta: 'வணக்கம் {name}, {shop}-லிருந்து. நீங்கள் கேட்டதைப் பற்றி மீண்டும் பேச விரும்புகிறோம். பேச எப்போது வசதி, அல்லது கடைக்கு வர விரும்புகிறீர்களா?',
    kn: 'ನಮಸ್ಕಾರ {name} ಅವರೇ, {shop} ಇಂದ. ನೀವು ಕೇಳಿದ್ದರ ಬಗ್ಗೆ ಮತ್ತೆ ಮಾತನಾಡಲು ಬಯಸುತ್ತೇವೆ. ಮಾತನಾಡಲು ಯಾವಾಗ ಅನುಕೂಲ, ಅಥವಾ ಅಂಗಡಿಗೆ ಬರುತ್ತೀರಾ?'
  },
  // Back in stock (18 Dec): they asked to be told about it.
  stock: {
    en: 'Hello {name}, this is {shop}. The {item} you asked about is back in stock. Shall we keep it aside for you?',
    hi: 'नमस्ते {name} जी, {shop} से। आपने जो {item} पूछा था, वह फिर से स्टॉक में आ गया है। क्या आपके लिए अलग रख दें?',
    te: 'నమస్తే {name} గారు, {shop} నుండి. మీరు అడిగిన {item} మళ్ళీ స్టాక్‌లోకి వచ్చింది. మీ కోసం పక్కన పెట్టమంటారా?',
    ta: 'வணக்கம் {name}, {shop}-லிருந்து. நீங்கள் கேட்ட {item} மீண்டும் ஸ்டாக்கில் வந்துவிட்டது. உங்களுக்காக எடுத்து வைக்கவா?',
    kn: 'ನಮಸ್ಕಾರ {name} ಅವರೇ, {shop} ಇಂದ. ನೀವು ಕೇಳಿದ {item} ಮತ್ತೆ ಸ್ಟಾಕ್‌ಗೆ ಬಂದಿದೆ. ನಿಮಗಾಗಿ ತೆಗೆದಿಡಲೇ?'
  },
  // Back in stock: they saved it (a heart, in the shop or online).
  stockSaved: {
    en: 'Hello {name}, this is {shop}. The {item} you saved is back in stock. Shall we keep it aside for you?',
    hi: 'नमस्ते {name} जी, {shop} से। आपने जो {item} सेव किया था, वह फिर से स्टॉक में आ गया है। क्या आपके लिए अलग रख दें?',
    te: 'నమస్తే {name} గారు, {shop} నుండి. మీరు సేవ్ చేసుకున్న {item} మళ్ళీ స్టాక్‌లోకి వచ్చింది. మీ కోసం పక్కన పెట్టమంటారా?',
    ta: 'வணக்கம் {name}, {shop}-லிருந்து. நீங்கள் சேமித்து வைத்த {item} மீண்டும் ஸ்டாக்கில் வந்துவிட்டது. உங்களுக்காக எடுத்து வைக்கவா?',
    kn: 'ನಮಸ್ಕಾರ {name} ಅವರೇ, {shop} ಇಂದ. ನೀವು ಉಳಿಸಿಕೊಂಡಿದ್ದ {item} ಮತ್ತೆ ಸ್ಟಾಕ್‌ಗೆ ಬಂದಿದೆ. ನಿಮಗಾಗಿ ತೆಗೆದಿಡಲೇ?'
  },

  notseen: {
    en: 'Hello {name}, it has been a while! This is {shop}. New festive stock is in. Do drop in when you can.',
    hi: 'नमस्ते {name} जी, बहुत दिन हो गए! {shop} में नया त्योहारी स्टॉक आया है — समय मिले तो ज़रूर आइए।',
    te: 'నమస్తే {name} గారు, చాలా రోజులైంది! {shop}కి కొత్త పండుగ స్టాక్ వచ్చింది — వీలైనప్పుడు తప్పకుండా రండి.',
    ta: 'வணக்கம் {name}, நீண்ட நாட்களாகிவிட்டது! {shop}-க்கு புதிய பண்டிகை ஸ்டாக் வந்துள்ளது — நேரம் கிடைக்கும்போது வாருங்கள்.',
    kn: 'ನಮಸ್ಕಾರ {name} ಅವರೇ, ತುಂಬಾ ದಿನಗಳಾದವು! {shop} ಗೆ ಹೊಸ ಹಬ್ಬದ ಸ್ಟಾಕ್ ಬಂದಿದೆ — ಸಮಯವಿದ್ದಾಗ ಬನ್ನಿ.'
  }
};

/** The message for one row of Today, in one language. */
/** A piece in words: "maroon Kanchi silk saree" (its colour first, as people say it). */
export const pieceWords = (f) => [f.colour ? f.colour.toLowerCase() : null, f.title].filter(Boolean).join(' ');

export function messageFor(item, language, shopName) {
  const key = item.kind === 'wish' ? (item.facts.what === 'anniversary' ? 'wishAnniversary' : 'wishBirthday') : item.kind === 'stock' && item.facts.how && item.facts.how !== 'asked' ? 'stockSaved' : item.kind;
  const lang = T[key]?.[language] ? language : 'en';
  return (T[key]?.[lang] ?? T.promise[lang])
    .replaceAll('{name}', item.customer.firstName)
    .replaceAll('{shop}', shopName || OUR_SHOP[lang])
    .replaceAll('{item}', item.facts.item ?? (item.facts.title ? pieceWords(item.facts) : ''));
}

/** wa.me wants the number as digits with the country code, no plus. */
export const whatsappLink = (phone, text) => `https://wa.me/${String(phone).replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
