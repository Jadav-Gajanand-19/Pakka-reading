import type { Lang } from '../types';

export const LANG_OPTIONS: { code: Lang; label: string; bcp47: string }[] = [
  { code: 'en', label: 'EN', bcp47: 'en-IN' },
  { code: 'hi', label: 'हिं', bcp47: 'hi-IN' },
  { code: 'te', label: 'తె', bcp47: 'te-IN' },
];

export const UI_TEXT: Record<
  Lang,
  {
    appName: string;
    tagline: string;
    tabCheck: string;
    tabBuddy: string;
    tabMonitors: string;
    tabSupervisor: string;
    resetDemo: string;
    liveMode: string;
    demoMode: string;
    selectMonitor: string;
    checklistTitle: string;
    rest5: string;
    backArm: string;
    bareArm: string;
    contextLabel: string;
    contextPlaceholder: string;
    photoTitle: string;
    uploadPhoto: string;
    takePhoto: string;
    oneTapSamples: string;
    confirmVerify: string;
    editValues: string;
    doneEditing: string;
    speakAction: string;
    stopSpeech: string;
    logRepeat: string;
    retakeOnMon01: string;
    verifiedUrgent: string;
    nextStep: string;
  }
> = {
  en: {
    appName: 'Pakka Reading',
    tagline: 'BP reading trust & device verification',
    tabCheck: 'Check Reading',
    tabBuddy: 'Buddy Check',
    tabMonitors: 'Monitors',
    tabSupervisor: 'Supervisor',
    resetDemo: 'Reset Demo',
    liveMode: 'Live Gemini',
    demoMode: 'Demo Mode',
    selectMonitor: 'Monitor Sticker',
    checklistTitle: 'Quick Guided Checklist',
    rest5: '5-min rest',
    backArm: 'Back & arm supported',
    bareArm: 'Bare upper arm',
    contextLabel: 'Quick context (optional)',
    contextPlaceholder: 'e.g., patient just walked in from the heat',
    photoTitle: 'Capture or Select Monitor Reading',
    uploadPhoto: 'Upload Photo',
    takePhoto: 'Camera',
    oneTapSamples: 'One-Tap Sample Photos',
    confirmVerify: 'Confirm & Verify',
    editValues: 'Edit',
    doneEditing: 'Done',
    speakAction: 'Speak',
    stopSpeech: 'Stop',
    logRepeat: 'Log Repeat Reading',
    retakeOnMon01: 'Retake on MON-01',
    verifiedUrgent: 'VERIFIED URGENT',
    nextStep: 'Next Step',
  },
  hi: {
    appName: 'पक्का रीडिंग',
    tagline: 'बीपी रीडिंग भरोसा और मशीन जांच',
    tabCheck: 'रीडिंग जांचें',
    tabBuddy: 'बडी चेक',
    tabMonitors: 'मॉनिटर',
    tabSupervisor: 'सुपरवाइजर',
    resetDemo: 'डेमो रीसेट',
    liveMode: 'लाइव Gemini',
    demoMode: 'डेमो मोड',
    selectMonitor: 'मॉनिटर स्टिकर चुनें',
    checklistTitle: 'त्वरित जांच सूची',
    rest5: '5 मिनट आराम',
    backArm: 'पीठ और बांह को सहारा',
    bareArm: 'खुली ऊपरी बांह',
    contextLabel: 'त्वरित जानकारी (वैकल्पिक)',
    contextPlaceholder: 'जैसे: मरीज अभी धूप से पैदल आए हैं',
    photoTitle: 'मॉनिटर की फोटो लें या चुनें',
    uploadPhoto: 'फोटो अपलोड',
    takePhoto: 'कैमरा',
    oneTapSamples: 'सैंपल फोटो चुनें',
    confirmVerify: 'पुष्टि करें और जांचें',
    editValues: 'बदलें',
    doneEditing: 'ठीक है',
    speakAction: 'सुनें',
    stopSpeech: 'रोकें',
    logRepeat: 'दोबारा रीडिंग दर्ज करें',
    retakeOnMon01: 'MON-01 पर दोबारा लें',
    verifiedUrgent: 'सत्यापित आपातकालीन',
    nextStep: 'अगला कदम',
  },
  te: {
    appName: 'పక్కా రీడింగ్',
    tagline: 'బీపీ రీడింగ్ నమ్మకం & పరికర తనిఖీ',
    tabCheck: 'రీడింగ్ తనిఖీ',
    tabBuddy: 'బడ్డీ చెక్',
    tabMonitors: 'మానిటర్లు',
    tabSupervisor: 'సూపర్వైజర్',
    resetDemo: 'డెమో రీసెట్',
    liveMode: 'లైవ్ Gemini',
    demoMode: 'డెమో మోడ్',
    selectMonitor: 'మానిటర్ స్టిక్కర్ ఎంచుకోండి',
    checklistTitle: 'త్వరిత చెక్‌లిస్ట్',
    rest5: '5 ని. విశ్రాంతి',
    backArm: 'వీపు & చేయి మద్దతు',
    bareArm: 'వస్త్రం లేని పై చేయి',
    contextLabel: 'త్వరిత వివరణ (ఐచ్ఛికం)',
    contextPlaceholder: 'ఉదా: రోగి ఇప్పుడే ఎండలో నడిచి వచ్చారు',
    photoTitle: 'మానిటర్ ఫోటో తీయండి లేదా ఎంచుకోండి',
    uploadPhoto: 'ఫోటో అప్‌లోడ్',
    takePhoto: 'కెమెరా',
    oneTapSamples: 'నమూనా ఫోటోలు',
    confirmVerify: 'నిర్ధారించి తనిఖీ చేయండి',
    editValues: 'సవరించు',
    doneEditing: 'పూర్తి',
    speakAction: 'వినండి',
    stopSpeech: 'ఆపండి',
    logRepeat: 'మళ్ళీ రీడింగ్ నమోదు చేయండి',
    retakeOnMon01: 'MON-01 పై మళ్ళీ తీసుకోండి',
    verifiedUrgent: 'నిర్ధారిత అత్యవసరం',
    nextStep: 'తదుపరి చర్య',
  },
};

export function speakText(text: string, lang: Lang, onEnd?: () => void): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  const synth = window.speechSynthesis;
  synth.cancel();

  const langConfig = LANG_OPTIONS.find((l) => l.code === lang);
  const targetBcp47 = (langConfig?.bcp47 ?? 'en-IN').toLowerCase();

  const doSpeak = () => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = langConfig?.bcp47 ?? 'en-IN';
    utterance.rate = 0.94;

    const voices = synth.getVoices();
    const matched =
      voices.find((v) => v.lang.toLowerCase().startsWith(targetBcp47)) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(lang)) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    if (matched) {
      utterance.voice = matched;
    }

    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
    synth.speak(utterance);
  };

  // Chromium loads voices asynchronously on first call
  if (synth.getVoices().length === 0) {
    const onVoices = () => {
      synth.removeEventListener('voiceschanged', onVoices);
      doSpeak();
    };
    synth.addEventListener('voiceschanged', onVoices);
    window.setTimeout(() => {
      synth.removeEventListener('voiceschanged', onVoices);
      if (!synth.speaking) doSpeak();
    }, 350);
  } else {
    doSpeak();
  }
  return true;
}

export function stopSpeaking() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
