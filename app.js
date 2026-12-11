(() => {
  'use strict';

  const STORAGE_KEY = 'healthsakhi.reminders.v1';
  const LANG_KEY = 'healthsakhi.language.v1';
  const HABITS_KEY = 'healthsakhi.habits.v1';
  const HYDRATION_KEY = 'healthsakhi.hydration.v1';
  const CHAT_KEY = 'healthsakhi.chat.v1';

  let currentLanguage = localStorage.getItem(LANG_KEY) || 'en';
  let dailyTipIdx = 0;
  let toastTimer = null;
  let recognition = null;
  let activeTopicModalKey = null;
  let activeLibraryFilter = 'all';
  let autoSpeakEnabled = false;
  let activeAbortController = null;
  let activeSpeakButton = null;

  // Breathing timer state
  let breathingInterval = null;
  let breathingRunning = false;
  let breathingStepIdx = 0;
  let breathingSecLeft = 4;

  // SVG icon templates (zero emojis)
  const SVG = {
    bot: '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.9 4.7L18.6 9.6l-4.7 1.9L12 16.2l-1.9-4.7L5.4 9.6l4.7-1.9L12 3z"/></svg>',
    user: '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    speaker: '<svg class="icon icon-xs" viewBox="0 0 24 24" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>',
    stopSmall: '<svg class="icon icon-xs" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
    copy: '<svg class="icon icon-xs" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    check: '<svg class="icon icon-xs" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    trash: '<svg class="icon icon-xs" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    clock: '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    phone: '<svg class="icon icon-xs" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
    arrowRight: '<svg class="icon icon-xs" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    play: '<polygon points="6 4 20 12 6 20 6 4"/>',
    pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>'
  };

  const translations = {
    en: {
      brandSubtitle: 'AI · Health companion',
      workspace: 'WORKSPACE',
      navOverview: 'Overview',
      navAssistant: 'AI Assistant',
      navLibrary: 'Health library',
      navFirstAid: 'First-aid guide',
      navReminders: 'Medicine reminders',
      navEmergency: 'Emergency help',
      sideNoteTitle: 'Small steps, healthier days.',
      sideNoteText: 'Explore reliable awareness tips and build healthy habits.',
      prototypeStatus: 'Smart AI · Awareness',
      breadcrumbHome: 'Home',
      privateOnDevice: 'Private · on this device',
      welcomeEyebrow: 'YOUR EVERYDAY HEALTH COMPANION',
      welcomeTitle: 'A healthier you, <em>one step at a time.</em>',
      welcomeLead: 'Simple health awareness, helpful reminders and first-aid basics — in the language you’re comfortable with.',
      heroKicker: 'A LITTLE CARE GOES A LONG WAY',
      heroTitle: 'Your health deserves<br>everyday attention.',
      heroText: 'Ask a general health-awareness question, explore simple habits or set a reminder for a schedule you already follow.',
      askAssistant: 'Ask HealthSakhi',
      exploreGuidesBtn: 'Explore guides',
      quickAccess: 'QUICK ACCESS',
      makeItEasy: 'What would you like to do?',
      chooseAction: 'Choose an action to get started',
      quickAskTitle: 'Ask a health question',
      quickAskDesc: 'Get simple awareness information',
      quickLearnTitle: 'Learn healthy habits',
      quickLearnDesc: 'Nutrition, hygiene and prevention',
      quickReminderTitle: 'Set a reminder',
      quickReminderDesc: 'Remember a schedule you enter',
      quickFirstAidTitle: 'First-aid basics',
      quickFirstAidDesc: 'Know some important first steps',
      dailyAwareness: 'DAILY AWARENESS',
      tinyHabits: 'Tiny habits matter',
      habitWater: 'Drink water regularly',
      habitWaterDesc: 'Keep water nearby and drink throughout the day.',
      habitHands: 'Wash your hands',
      habitHandsDesc: 'Clean hands help reduce the spread of germs.',
      habitMove: 'Make time to move',
      habitMoveDesc: 'Add comfortable movement to your routine.',
      habitsCompleteToast: 'Great job! All 3 daily awareness habits checked for today.',
      calmBreathKicker: 'MINDFUL RESET',
      calmBreathTitle: '4-4-4 Calm Breathing',
      startBreathing: 'Start',
      stopBreathing: 'Pause',
      breathReady: 'Ready',
      breathInhale: 'Inhale',
      breathHold: 'Hold',
      breathExhale: 'Exhale',
      breathHint: 'Follow the expanding pulse: inhale gently, pause, and exhale slowly to ease everyday tension.',
      important: 'IMPORTANT',
      safetyTitle: 'Know when to seek help',
      safetyText: 'This website shares general awareness only. New, severe or worsening symptoms need advice from a qualified healthcare professional.',
      emergencyInfo: 'View emergency information',
      assistantEyebrow: 'BILINGUAL HEALTH AWARENESS',
      assistantTitle: 'Ask <em>HealthSakhi.</em>',
      assistantLead: 'Ask about everyday wellness topics in English, Hindi or Hinglish and get structured educational guidance.',
      readyToHelp: 'Ready to help with health awareness',
      thinkingStatus: 'Thinking…',
      liveApiModeLabel: 'Live AI',
      localAiModeLabel: 'Smart Local AI',
      chatWelcome: '**Namaste! I am HealthSakhi AI.**\n\nI can help you explore hydration, nutrition, sleep, stress relief, fever or cold basics, seasonal prevention, first-aid steps, and medication safety.\n\nAsk in English, Hindi, or Hinglish—or connect a live API anytime from AI Settings.',
      justNow: 'Just now',
      tryAsking: 'TRY ASKING',
      promptHydration: 'Prevent dehydration',
      promptHygiene: 'Hand hygiene',
      promptStress: 'Calm stress',
      promptFever: 'Fever care',
      chatPlaceholder: 'Ask about hydration, fever, nutrition, sleep, stress or first aid…',
      chatDisclaimer: 'Educational information only — not a diagnosis or a substitute for medical care.',
      howItWorks: 'AI ENGINE',
      simpleGuidance: 'Smart now, API-ready anytime.',
      howItWorksText: 'HealthSakhi includes a built-in bilingual health-awareness engine covering 20+ topics with safety triage—and connects seamlessly when you add an OpenAI, Gemini or custom API key.',
      howStep1: 'Ask naturally in English, Hindi or Hinglish.',
      howStep2: 'Ask follow-ups like "what to avoid?" or "when to see a doctor?".',
      howStep3: 'Connect your live AI API later via AI Settings.',
      configureApi: 'Configure AI API',
      privacyTitle: 'Your questions stay private',
      privacyText: 'In Smart Local mode, chats stay inside your browser. If you add an external API key later, requests go only to your chosen provider.',
      libraryEyebrow: 'LEARN · PREVENT · FLOURISH',
      libraryTitle: 'Your health <em>library.</em>',
      libraryLead: 'Small, practical reminders for building healthier everyday routines.',
      featuredGuide: 'FEATURED GUIDE',
      featuredTitle: 'Prevention starts<br>with everyday choices.',
      featuredText: 'Healthy routines are built through simple actions repeated over time. Start with what feels manageable.',
      exploreTopics: 'EXPLORE TOPICS',
      everydayWellness: 'Everyday wellness',
      filterAll: 'All',
      searchTopics: 'Search topics…',
      tagDaily: 'DAILY HABITS',
      tagPrevention: 'PREVENTION',
      tagNutrition: 'NUTRITION',
      topicHydration: 'Hydration',
      topicHydrationDesc: 'Notice thirst, drink water regularly and pay attention to heat.',
      topicHygiene: 'Hand hygiene',
      topicHygieneDesc: 'Make handwashing part of key moments in your day.',
      topicNutrition: 'Balanced nutrition',
      topicNutritionDesc: 'Aim for variety, regular meals and a balanced plate.',
      topicVaccination: 'Vaccination',
      topicVaccinationDesc: 'Keep track of recommended vaccines with a healthcare provider.',
      topicSleep: 'Healthy sleep',
      topicSleepDesc: 'Build a consistent wind-down routine and sleep schedule.',
      topicMovement: 'Everyday movement',
      topicMovementDesc: 'Choose movement that fits your abilities and routine.',
      readGuide: 'Read guide',
      askAboutTopic: 'Ask HealthSakhi AI about this',
      libraryNotice: 'These are general wellness pointers, not individual medical recommendations. Follow advice from your healthcare professional.',
      firstAidEyebrow: 'BE PREPARED · STAY SAFE',
      firstAidTitle: 'First-aid <em>basics.</em>',
      firstAidLead: 'A few safety-first reminders for common situations. In an emergency, contact trained responders.',
      firstAidWarningTitle: 'First, make sure the scene is safe.',
      firstAidWarningText: 'Do not put yourself or others in danger. Call 112 for urgent help in India. These notes are not a first-aid certification or a replacement for professional training.',
      call112: 'Call 112',
      aidBleedingTitle: 'Minor cuts and bleeding',
      aidBleeding1: 'Protect yourself and use a clean dressing or cloth.',
      aidBleeding2: 'For bleeding, apply firm, direct pressure.',
      aidBleeding3: 'Seek urgent help for heavy, spurting or uncontrolled bleeding.',
      aidBleedingCaution: 'Do not delay emergency help for severe bleeding.',
      aidBurnTitle: 'Thermal burns',
      aidBurn1: 'Move away from the heat source if it is safe.',
      aidBurn2: 'Cool the burn under cool running water for 20 minutes.',
      aidBurn3: 'Remove nearby jewellery or clothing only if it is not stuck.',
      aidBurnCaution: 'Do not use ice, butter, creams or home pastes. Get medical help for serious burns.',
      aidUnconsciousTitle: 'Unresponsive person',
      aidUnconscious1: 'Check that the area is safe and try to get a response.',
      aidUnconscious2: 'Call 112 and follow the emergency operator\'s instructions.',
      aidUnconscious3: 'If they are not breathing normally, start CPR only if trained or guided by the operator.',
      aidUnconsciousCaution: 'Do not give food, drink or medicine to an unconscious person.',
      aidHeatTitle: 'Heat and dehydration awareness',
      aidHeat1: 'Move to a cooler or shaded place.',
      aidHeat2: 'If fully alert and able to swallow, offer small sips of water.',
      aidHeat3: 'Confusion, fainting or very high body temperature needs urgent medical help.',
      aidHeatCaution: 'Do not give drinks to someone who is confused or unconscious.',
      firstAidSources: 'Reference: NHS burn first-aid guidance. Learn practical skills from a certified first-aid course.',
      remindersEyebrow: 'A GENTLE NUDGE',
      remindersTitle: 'Medicine <em>reminders.</em>',
      remindersLead: 'Add a schedule you have already been given. HealthSakhi does not recommend medicines or doses.',
      newReminder: 'NEW REMINDER',
      addSchedule: 'Add a schedule',
      medicineNameLabel: 'Medicine / reminder name',
      medicinePlaceholder: 'e.g. Vitamin tablet',
      notesOptional: 'Note (optional)',
      notePlaceholder: 'e.g. After breakfast — as prescribed',
      reminderTimeLabel: 'Reminder time',
      repeatLabel: 'Repeat',
      dailyOption: 'Every day',
      weekdaysOption: 'Weekdays (Mon–Fri)',
      onceOption: 'One time',
      saveReminder: 'Save reminder',
      reminderHint: 'Reminders are stored on this device in this browser only.',
      yourSchedule: 'YOUR SCHEDULE',
      upcomingReminders: 'Your reminders',
      enableAlerts: 'Enable alerts',
      notificationInfo: 'Allow browser notifications for alerts while this page is open. Background delivery is not guaranteed.',
      noReminders: 'No reminders yet',
      noRemindersText: 'Your saved schedules will appear here.',
      reminderDisclaimer: 'Always follow the prescription and instructions given by your doctor or pharmacist. This tool only reminds you about information you enter; it does not verify medicines, dosage or timing.',
      emergencyEyebrow: 'URGENT HELP',
      emergencyTitle: 'In an emergency,<br><em>get help first.</em>',
      emergencyLead: 'If someone\'s life or safety may be at risk, contact emergency services immediately.',
      indiaEmergency: 'INDIA EMERGENCY NUMBER',
      callNow: 'Call now',
      whatToDo: 'WHAT TO DO',
      stayCalm: 'Stay as calm and safe as possible.',
      emStep1Title: 'Check immediate safety',
      emStep1Text: 'Do not enter an unsafe area. Move to safety if you can do so without risk.',
      emStep2Title: 'Call 112 in India',
      emStep2Text: 'Tell the operator what happened, where you are and what help is needed.',
      emStep3Title: 'Follow the operator\'s instructions',
      emStep3Text: 'Stay on the line if possible and follow the responder\'s directions.',
      urgentSigns: 'SEEK URGENT HELP',
      urgentSignsTitle: 'Do not wait for a chatbot response.',
      urgentSignsText: 'Examples of emergencies include:',
      urgent1: 'Severe difficulty breathing',
      urgent2: 'Chest pain or suspected stroke',
      urgent3: 'Unconsciousness or a seizure',
      urgent4: 'Severe bleeding or major injury',
      urgent5: 'A serious allergic reaction',
      urgentFoot: 'This is not a complete list. When in doubt about immediate danger, seek emergency help.',
      emergencySource: 'India\'s Ministry of Home Affairs describes 112 as the nationwide Emergency Response Support System number.',
      footerDisclaimer: 'Made for awareness. Not a medical service.',
      healthGuide: 'HEALTH GUIDE',
      modalMedicalNote: 'General awareness only. Consult a qualified healthcare professional for personal advice.',
      aiSettingsKicker: 'AI ENGINE & API CONNECTOR',
      aiSettingsHeading: 'Configure HealthSakhi AI',
      aiSettingsIntro: 'Use the built-in Smart Local AI offline, or connect your OpenAI, Google Gemini, or custom API endpoint when ready.',
      aiProviderLabel: 'AI Provider Mode',
      aiApiKeyLabel: 'API Key',
      aiModelLabel: 'Model Name',
      aiEndpointLabel: 'Endpoint URL',
      aiStreamLabel: 'Enable real-time streaming responses',
      testConnection: 'Test connection',
      useLocalAi: 'Use Local AI',
      saveAiSettings: 'Save settings',
      aiSecurityNote: 'Note: Keys entered here are stored in this browser\'s localStorage for convenience. For public websites, use a Custom Backend Proxy URL so secret keys remain on your server.',
      saved: 'Reminder saved.',
      deleted: 'Reminder deleted.',
      done: 'Marked as done for today.',
      undone: 'Marked as active again.',
      permissionGranted: 'Browser notifications enabled.',
      permissionDenied: 'Notifications were not enabled. You can still see reminders while this page is open.',
      voiceUnavailable: 'Voice input is not available in this browser.',
      listening: 'Listening… speak now.',
      emptyQuestion: 'Please type a question first.',
      speakUnavailable: 'Text-to-speech is not available in this browser.',
      removeReminder: 'Remove reminder',
      markDone: 'Toggle done today',
      scheduled: 'Daily reminder',
      searchNone: 'No topics found. Try another search.',
      reminderDue: 'Reminder time: ',
      listenBtn: 'Listen',
      stopVoiceBtn: 'Stop',
      copyBtn: 'Copy',
      chatCopied: 'Response copied to clipboard.',
      chatCleared: 'Started a fresh conversation.',
      ttsOn: 'Auto-read voice replies enabled.',
      ttsOff: 'Auto-read voice replies turned off.',
      dueNow: 'Due now',
      upcomingTag: 'Upcoming',
      doneTodayTag: 'Done today',
      testingConn: 'Testing connection…',
      aiSettingsSaved: 'AI settings saved.',
      aiResetLocal: 'Switched back to Smart Local AI.',
      introTagline: 'HEALTHSAKHI AI · WELLNESS COMPANION',
      introKicker: 'BILINGUAL HEALTH AWARENESS & CARE',
      introTitle: 'Your calm space for <em>everyday health.</em>',
      introLead: 'Explore trusted wellness habits, bilingual AI awareness guidance, first-aid basics and medicine reminders — all in one private space.',
      introPillarAi: 'Smart AI Guide',
      introPillarFirstAid: 'First-Aid Basics',
      introPillarReminders: 'Daily Reminders',
      introStatTopics: 'Health Topics',
      introStatAi: 'Smart AI Guide',
      introStatPrivate: 'On-Device',
      introStartBtn: 'Start HealthSakhi',
      introQuickAiBtn: 'Open AI Chat',
      introChipAi: 'Smart AI · Ready',
      introNote: 'Private on this device · Awareness & wellness only',
      overviewQuickPlaceholder: 'Ask a quick health question — e.g. hydration, fever care, better sleep…',
      overviewQuickBtn: 'Ask AI',
      popularTopics: 'POPULAR:',
      greetingMorning: 'Good morning',
      greetingAfternoon: 'Good afternoon',
      greetingEvening: 'Good evening',
      hydrationKicker: 'DAILY HYDRATION',
      hydrationTitle: 'Water check-in',
      hydrationStartHint: 'Tap + to log each glass of water you drink today.',
      hydrationProgressHint: 'Keep sipping steadily through the day.',
      hydrationDoneHint: 'Daily hydration goal reached — great care!',
      hydrationGoalToast: '8 glasses logged! Great job staying hydrated today.',
      addGlassBtn: 'Add 1 glass',
      tipKicker: "TODAY'S GENTLE TIP",
      nextTipBtn: 'Next tip',
      tipAskAi: 'Ask HealthSakhi more'
    },
    hi: {
      brandSubtitle: 'AI · स्वास्थ्य साथी',
      workspace: 'कार्य क्षेत्र',
      navOverview: 'मुख्य पृष्ठ',
      navAssistant: 'AI सहायक',
      navLibrary: 'स्वास्थ्य जानकारी',
      navFirstAid: 'प्राथमिक उपचार',
      navReminders: 'दवा रिमाइंडर',
      navEmergency: 'आपातकालीन सहायता',
      sideNoteTitle: 'छोटे कदम, बेहतर सेहत।',
      sideNoteText: 'स्वास्थ्य संबंधी जानकारी जानें और अच्छी आदतें अपनाएँ।',
      prototypeStatus: 'स्मार्ट AI · जागरूकता',
      breadcrumbHome: 'होम',
      privateOnDevice: 'निजी · इसी डिवाइस पर',
      welcomeEyebrow: 'आपका रोज़मर्रा का स्वास्थ्य साथी',
      welcomeTitle: 'बेहतर सेहत की ओर, <em>एक कदम हर दिन।</em>',
      welcomeLead: 'आसान स्वास्थ्य जानकारी, उपयोगी रिमाइंडर और प्राथमिक उपचार की बुनियादी बातें — आपकी पसंदीदा भाषा में।',
      heroKicker: 'छोटी देखभाल, बड़ा असर',
      heroTitle: 'आपकी सेहत को<br>रोज़ाना ध्यान चाहिए।',
      heroText: 'सामान्य स्वास्थ्य जानकारी पूछें, अच्छी आदतें जानें या अपने मौजूदा शेड्यूल के लिए रिमाइंडर सेट करें।',
      askAssistant: 'HealthSakhi से पूछें',
      exploreGuidesBtn: 'गाइड देखें',
      quickAccess: 'त्वरित विकल्प',
      makeItEasy: 'आप क्या करना चाहेंगे?',
      chooseAction: 'शुरू करने के लिए कोई विकल्प चुनें',
      quickAskTitle: 'स्वास्थ्य से जुड़ा सवाल पूछें',
      quickAskDesc: 'सरल स्वास्थ्य जानकारी पाएँ',
      quickLearnTitle: 'अच्छी आदतें सीखें',
      quickLearnDesc: 'पोषण, स्वच्छता और बचाव',
      quickReminderTitle: 'रिमाइंडर सेट करें',
      quickReminderDesc: 'अपना दर्ज किया शेड्यूल याद रखें',
      quickFirstAidTitle: 'प्राथमिक उपचार की बातें',
      quickFirstAidDesc: 'कुछ ज़रूरी शुरुआती कदम जानें',
      dailyAwareness: 'रोज़मर्रा की जागरूकता',
      tinyHabits: 'छोटी आदतें मायने रखती हैं',
      habitWater: 'नियमित पानी पिएँ',
      habitWaterDesc: 'पानी पास रखें और दिनभर थोड़ी-थोड़ी देर में पिएँ।',
      habitHands: 'हाथ साफ रखें',
      habitHandsDesc: 'साफ हाथ कीटाणुओं के फैलाव को कम करने में मदद करते हैं।',
      habitMove: 'शरीर को सक्रिय रखें',
      habitMoveDesc: 'अपनी दिनचर्या में आरामदायक गतिविधि जोड़ें।',
      habitsCompleteToast: 'बहुत बढ़िया! आज की तीनों स्वास्थ्य आदतें पूरी हो गईं।',
      calmBreathKicker: 'शांत श्वास अभ्यास',
      calmBreathTitle: '4-4-4 शांत श्वास',
      startBreathing: 'शुरू करें',
      stopBreathing: 'रोकें',
      breathReady: 'तैयार',
      breathInhale: 'साँस लें',
      breathHold: 'रोकें',
      breathExhale: 'छोड़ें',
      breathHint: 'बढ़ते-घटते घेरे के साथ धीरे साँस लें, रोकें और धीरे-धीरे छोड़ें ताकि रोज़ का तनाव कम हो सके।',
      important: 'ज़रूरी सूचना',
      safetyTitle: 'जानें कब मदद लेनी है',
      safetyText: 'यह वेबसाइट केवल सामान्य जागरूकता जानकारी देती है। नए, गंभीर या बढ़ते लक्षणों के लिए योग्य स्वास्थ्य विशेषज्ञ से सलाह लें।',
      emergencyInfo: 'आपातकालीन जानकारी देखें',
      assistantEyebrow: 'हिंदी और अंग्रेज़ी में स्वास्थ्य जानकारी',
      assistantTitle: 'पूछें <em>HealthSakhi से।</em>',
      assistantLead: 'हिंदी, अंग्रेज़ी या हिंग्लिश में रोज़मर्रा की सेहत से जुड़े सवाल पूछें और स्पष्ट शैक्षिक जानकारी पाएँ।',
      readyToHelp: 'स्वास्थ्य जानकारी के लिए तैयार',
      thinkingStatus: 'विचार कर रहा है…',
      liveApiModeLabel: 'लाइव AI',
      localAiModeLabel: 'स्मार्ट लोकल AI',
      chatWelcome: '**नमस्ते! मैं HealthSakhi AI हूँ।**\n\nमैं आपको पानी, पोषण, नींद, तनाव प्रबंधन, बुखार या सर्दी की सामान्य जानकारी, मानसून बचाव, प्राथमिक उपचार और दवा सुरक्षा में मदद कर सकता हूँ।\n\nआप हिंदी, अंग्रेज़ी या हिंग्लिश में पूछ सकते हैं—या AI सेटिंग्स से लाइव API जोड़ सकते हैं।',
      justNow: 'अभी',
      tryAsking: 'यह पूछकर देखें',
      promptHydration: 'पानी की कमी से बचाव',
      promptHygiene: 'हाथों की सफाई',
      promptStress: 'तनाव कम करें',
      promptFever: 'बुखार की देखभाल',
      chatPlaceholder: 'पानी, बुखार, पोषण, नींद, तनाव या प्राथमिक उपचार के बारे में पूछें…',
      chatDisclaimer: 'केवल शैक्षिक जानकारी — यह निदान या चिकित्सा का विकल्प नहीं है।',
      howItWorks: 'AI इंजन',
      simpleGuidance: 'अभी स्मार्ट, बाद में API के लिए तैयार।',
      howItWorksText: 'HealthSakhi में 20+ विषयों और सुरक्षा ट्रायज वाला बिल्ट-इन द्विभाषी इंजन है—और OpenAI, Gemini या कस्टम API जोड़ते ही यह लाइव हो जाता है।',
      howStep1: 'हिंदी, अंग्रेज़ी या हिंग्लिश में सहज रूप से पूछें।',
      howStep2: '"क्या न करें?" या "डॉक्टर से कब मिलें?" जैसे अगले सवाल पूछें।',
      howStep3: 'बाद में AI सेटिंग्स से अपना लाइव API जोड़ें।',
      configureApi: 'AI API सेट करें',
      privacyTitle: 'आपके सवाल निजी रहते हैं',
      privacyText: 'स्मार्ट लोकल मोड में चैट आपके ब्राउज़र में ही रहती है। लाइव API जोड़ने पर अनुरोध केवल आपके चुने प्रदाता तक जाते हैं।',
      libraryEyebrow: 'जानें · बचाव करें · स्वस्थ रहें',
      libraryTitle: 'आपकी स्वास्थ्य <em>लाइब्रेरी।</em>',
      libraryLead: 'रोज़मर्रा की सेहतमंद दिनचर्या के लिए छोटी और उपयोगी बातें।',
      featuredGuide: 'खास जानकारी',
      featuredTitle: 'बचाव की शुरुआत<br>रोज़मर्रा के चुनावों से।',
      featuredText: 'अच्छी दिनचर्या छोटे कामों को लगातार दोहराने से बनती है। अपनी सुविधा के अनुसार शुरुआत करें।',
      exploreTopics: 'विषय देखें',
      everydayWellness: 'रोज़मर्रा की सेहत',
      filterAll: 'सभी',
      searchTopics: 'विषय खोजें…',
      tagDaily: 'रोज़ की आदतें',
      tagPrevention: 'बचाव',
      tagNutrition: 'पोषण',
      topicHydration: 'पानी और हाइड्रेशन',
      topicHydrationDesc: 'प्यास पर ध्यान दें, नियमित पानी पिएँ और गर्मी में सावधान रहें।',
      topicHygiene: 'हाथों की स्वच्छता',
      topicHygieneDesc: 'दिन के ज़रूरी समय पर हाथ धोने की आदत बनाएँ।',
      topicNutrition: 'संतुलित पोषण',
      topicNutritionDesc: 'खाने में विविधता, नियमित भोजन और संतुलित थाली रखें।',
      topicVaccination: 'टीकाकरण',
      topicVaccinationDesc: 'स्वास्थ्य विशेषज्ञ के साथ सुझाए गए टीकों का रिकॉर्ड रखें।',
      topicSleep: 'अच्छी नींद',
      topicSleepDesc: 'सोने से पहले शांत दिनचर्या और नियमित समय अपनाएँ।',
      topicMovement: 'रोज़ाना गतिविधि',
      topicMovementDesc: 'अपनी क्षमता और दिनचर्या के अनुसार गतिविधि चुनें।',
      readGuide: 'जानकारी पढ़ें',
      askAboutTopic: 'HealthSakhi AI से इस पर पूछें',
      libraryNotice: 'ये सामान्य स्वास्थ्य सुझाव हैं, व्यक्तिगत चिकित्सा सलाह नहीं। अपने स्वास्थ्य विशेषज्ञ की सलाह मानें।',
      firstAidEyebrow: 'तैयार रहें · सुरक्षित रहें',
      firstAidTitle: 'प्राथमिक उपचार की <em>बुनियादी बातें।</em>',
      firstAidLead: 'आम स्थितियों के लिए कुछ सुरक्षा-संबंधी बातें। आपात स्थिति में प्रशिक्षित मदद लें।',
      firstAidWarningTitle: 'सबसे पहले जगह की सुरक्षा जाँचें।',
      firstAidWarningText: 'खुद को या दूसरों को खतरे में न डालें। भारत में तत्काल मदद के लिए 112 पर कॉल करें। ये नोट्स प्राथमिक उपचार का प्रमाणपत्र या प्रशिक्षण का विकल्प नहीं हैं।',
      call112: '112 पर कॉल करें',
      aidBleedingTitle: 'छोटे कट और खून बहना',
      aidBleeding1: 'अपनी सुरक्षा करें और साफ ड्रेसिंग या कपड़ा इस्तेमाल करें।',
      aidBleeding2: 'खून बहने पर घाव पर मज़बूत और सीधा दबाव डालें।',
      aidBleeding3: 'ज़्यादा, तेज़ या न रुकने वाले रक्तस्राव में तुरंत मदद लें।',
      aidBleedingCaution: 'गंभीर रक्तस्राव में आपातकालीन मदद लेने में देर न करें।',
      aidBurnTitle: 'गर्मी से जलना',
      aidBurn1: 'सुरक्षित हो तो गर्मी के स्रोत से दूर जाएँ।',
      aidBurn2: 'जले हुए हिस्से को 20 मिनट तक ठंडे बहते पानी से ठंडा करें।',
      aidBurn3: 'पास के गहने या कपड़े तभी हटाएँ जब वे त्वचा से चिपके न हों।',
      aidBurnCaution: 'बर्फ, मक्खन, क्रीम या घरेलू लेप न लगाएँ। गंभीर जलने पर चिकित्सा सहायता लें।',
      aidUnconsciousTitle: 'बेहोश या प्रतिक्रिया न देने वाला व्यक्ति',
      aidUnconscious1: 'जगह सुरक्षित है या नहीं देखें और व्यक्ति को प्रतिक्रिया देने के लिए पुकारें।',
      aidUnconscious2: '112 पर कॉल करें और आपातकालीन ऑपरेटर के निर्देश मानें।',
      aidUnconscious3: 'सामान्य साँस न हो तो CPR केवल प्रशिक्षण या ऑपरेटर के निर्देश पर करें।',
      aidUnconsciousCaution: 'बेहोश व्यक्ति को खाना, पानी या दवा न दें।',
      aidHeatTitle: 'गर्मी और पानी की कमी',
      aidHeat1: 'व्यक्ति को ठंडी या छायादार जगह पर ले जाएँ।',
      aidHeat2: 'यदि व्यक्ति पूरी तरह होश में है और निगल सकता है, तो थोड़ा-थोड़ा पानी दें।',
      aidHeat3: 'भ्रम, बेहोशी या बहुत अधिक शरीर का तापमान हो तो तुरंत चिकित्सा सहायता लें।',
      aidHeatCaution: 'भ्रमित या बेहोश व्यक्ति को कुछ भी पीने के लिए न दें।',
      firstAidSources: 'संदर्भ: NHS की जलने पर प्राथमिक उपचार संबंधी जानकारी। व्यावहारिक कौशल प्रमाणित प्राथमिक उपचार कोर्स से सीखें।',
      remindersEyebrow: 'समय पर एक छोटी याद',
      remindersTitle: 'दवा के <em>रिमाइंडर।</em>',
      remindersLead: 'वही शेड्यूल जोड़ें जो आपको पहले से दिया गया है। HealthSakhi दवा या खुराक की सलाह नहीं देता।',
      newReminder: 'नया रिमाइंडर',
      addSchedule: 'शेड्यूल जोड़ें',
      medicineNameLabel: 'दवा / रिमाइंडर का नाम',
      medicinePlaceholder: 'जैसे विटामिन टैबलेट',
      notesOptional: 'नोट (वैकल्पिक)',
      notePlaceholder: 'जैसे नाश्ते के बाद — डॉक्टर के निर्देशानुसार',
      reminderTimeLabel: 'रिमाइंडर का समय',
      repeatLabel: 'दोहराएँ',
      dailyOption: 'हर दिन',
      weekdaysOption: 'सोमवार–शुक्रवार',
      onceOption: 'केवल एक बार',
      saveReminder: 'रिमाइंडर सेव करें',
      reminderHint: 'रिमाइंडर इसी डिवाइस के इसी ब्राउज़र में सेव होते हैं।',
      yourSchedule: 'आपका शेड्यूल',
      upcomingReminders: 'आपके रिमाइंडर',
      enableAlerts: 'अलर्ट चालू करें',
      notificationInfo: 'पेज खुला रहने पर अलर्ट के लिए ब्राउज़र नोटिफिकेशन की अनुमति दें। बैकग्राउंड में अलर्ट की गारंटी नहीं है।',
      noReminders: 'अभी कोई रिमाइंडर नहीं',
      noRemindersText: 'आपके सेव किए गए शेड्यूल यहाँ दिखेंगे।',
      reminderDisclaimer: 'हमेशा डॉक्टर या फार्मासिस्ट द्वारा दिए गए निर्देशों का पालन करें। यह टूल केवल आपके दर्ज किए गए समय की याद दिलाता है; यह दवा, खुराक या समय की पुष्टि नहीं करता।',
      emergencyEyebrow: 'तत्काल सहायता',
      emergencyTitle: 'आपात स्थिति में,<br><em>पहले मदद लें।</em>',
      emergencyLead: 'यदि किसी की जान या सुरक्षा को खतरा हो सकता है, तो तुरंत आपातकालीन सेवाओं से संपर्क करें।',
      indiaEmergency: 'भारत का आपातकालीन नंबर',
      callNow: 'अभी कॉल करें',
      whatToDo: 'क्या करें',
      stayCalm: 'जितना संभव हो शांत और सुरक्षित रहें।',
      emStep1Title: 'तुरंत सुरक्षा जाँचें',
      emStep1Text: 'खतरनाक जगह में प्रवेश न करें। जोखिम न हो तो सुरक्षित जगह पर जाएँ।',
      emStep2Title: 'भारत में 112 पर कॉल करें',
      emStep2Text: 'ऑपरेटर को बताएँ कि क्या हुआ, आप कहाँ हैं और किस मदद की ज़रूरत है।',
      emStep3Title: 'ऑपरेटर के निर्देश मानें',
      emStep3Text: 'संभव हो तो कॉल पर बने रहें और मदद करने वालों के निर्देश मानें।',
      urgentSigns: 'तत्काल मदद लें',
      urgentSignsTitle: 'चैटबॉट के जवाब का इंतज़ार न करें।',
      urgentSignsText: 'आपात स्थितियों के कुछ उदाहरण:',
      urgent1: 'साँस लेने में बहुत कठिनाई',
      urgent2: 'सीने में दर्द या स्ट्रोक का संदेह',
      urgent3: 'बेहोशी या दौरा',
      urgent4: 'गंभीर रक्तस्राव या बड़ी चोट',
      urgent5: 'गंभीर एलर्जी प्रतिक्रिया',
      urgentFoot: 'यह पूरी सूची नहीं है। तत्काल खतरे का संदेह हो तो आपातकालीन मदद लें।',
      emergencySource: 'भारत के गृह मंत्रालय के अनुसार 112 देशभर की आपातकालीन प्रतिक्रिया प्रणाली का नंबर है।',
      footerDisclaimer: 'जागरूकता के लिए बनाया गया। चिकित्सा सेवा नहीं।',
      healthGuide: 'स्वास्थ्य जानकारी',
      modalMedicalNote: 'केवल सामान्य जानकारी। व्यक्तिगत सलाह के लिए योग्य स्वास्थ्य विशेषज्ञ से मिलें।',
      aiSettingsKicker: 'AI इंजन और API कनेक्टर',
      aiSettingsHeading: 'HealthSakhi AI सेटिंग्स',
      aiSettingsIntro: 'बिना API के स्मार्ट लोकल AI का उपयोग करें, या तैयार होने पर अपना OpenAI, Google Gemini या कस्टम API जोड़ें।',
      aiProviderLabel: 'AI प्रदाता मोड',
      aiApiKeyLabel: 'API कुंजी (Key)',
      aiModelLabel: 'मॉडल का नाम',
      aiEndpointLabel: 'एंडपॉइंट URL',
      aiStreamLabel: 'रियल-टाइम स्ट्रीमिंग उत्तर सक्षम करें',
      testConnection: 'कनेक्शन जाँचें',
      useLocalAi: 'लोकल AI चुनें',
      saveAiSettings: 'सेटिंग्स सेव करें',
      aiSecurityNote: 'सूचना: यहाँ दर्ज API कुंजी केवल सुविधा के लिए आपके ब्राउज़र के localStorage में सेव होती है। सार्वजनिक वेबसाइट के लिए कस्टम बैकएंड प्रॉक्सी का उपयोग करें।',
      saved: 'रिमाइंडर सेव हो गया।',
      deleted: 'रिमाइंडर हटा दिया गया।',
      done: 'आज के लिए पूरा चिह्नित किया।',
      undone: 'फिर से सक्रिय चिह्नित किया।',
      permissionGranted: 'ब्राउज़र नोटिफिकेशन चालू हो गए।',
      permissionDenied: 'नोटिफिकेशन की अनुमति नहीं मिली। पेज खुला रहने पर रिमाइंडर देख सकते हैं।',
      voiceUnavailable: 'इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है।',
      listening: 'सुन रहा हूँ… अब बोलें।',
      emptyQuestion: 'कृपया पहले अपना सवाल लिखें।',
      speakUnavailable: 'इस ब्राउज़र में टेक्स्ट-टू-स्पीच उपलब्ध नहीं है।',
      removeReminder: 'रिमाइंडर हटाएँ',
      markDone: 'आज पूरा टॉगल करें',
      scheduled: 'दैनिक रिमाइंडर',
      searchNone: 'कोई विषय नहीं मिला। दूसरी खोज करें।',
      reminderDue: 'रिमाइंडर का समय: ',
      listenBtn: 'सुनें',
      stopVoiceBtn: 'रोकें',
      copyBtn: 'कॉपी',
      chatCopied: 'उत्तर क्लिपबोर्ड पर कॉपी हो गया।',
      chatCleared: 'नई बातचीत शुरू की गई।',
      ttsOn: 'उत्तर स्वतः बोलने की सुविधा चालू।',
      ttsOff: 'उत्तर स्वतः बोलने की सुविधा बंद।',
      dueNow: 'समय हो गया',
      upcomingTag: 'आगामी',
      doneTodayTag: 'आज पूरा',
      testingConn: 'कनेक्शन की जाँच हो रही है…',
      aiSettingsSaved: 'AI सेटिंग्स सेव हो गईं।',
      aiResetLocal: 'स्मार्ट लोकल AI सक्रिय किया गया।',
      introTagline: 'HEALTHSAKHI AI · स्वास्थ्य साथी',
      introKicker: 'द्विभाषी स्वास्थ्य जागरूकता और देखभाल',
      introTitle: 'रोज़मर्रा की सेहत के लिए <em>आपका शांत स्थान।</em>',
      introLead: 'विश्वसनीय स्वास्थ्य आदतें, द्विभाषी AI मार्गदर्शन, प्राथमिक उपचार की बुनियादी बातें और दवा रिमाइंडर — सब एक निजी स्थान पर।',
      introPillarAi: 'स्मार्ट AI गाइड',
      introPillarFirstAid: 'प्राथमिक उपचार',
      introPillarReminders: 'दैनिक रिमाइंडर',
      introStatTopics: 'स्वास्थ्य विषय',
      introStatAi: 'स्मार्ट AI गाइड',
      introStatPrivate: 'डिवाइस पर सुरक्षित',
      introStartBtn: 'HealthSakhi शुरू करें',
      introQuickAiBtn: 'AI चैट खोलें',
      introChipAi: 'स्मार्ट AI · तैयार',
      introNote: 'इसी डिवाइस पर निजी · केवल स्वास्थ्य जागरूकता के लिए',
      overviewQuickPlaceholder: 'स्वास्थ्य सवाल पूछें — जैसे हाइड्रेशन, बुखार देखभाल, अच्छी नींद…',
      overviewQuickBtn: 'AI से पूछें',
      popularTopics: 'लोकप्रिय:',
      greetingMorning: 'शुभ प्रभात',
      greetingAfternoon: 'नमस्कार',
      greetingEvening: 'शुभ संध्या',
      hydrationKicker: 'दैनिक हाइड्रेशन',
      hydrationTitle: 'पानी चेक-इन',
      hydrationStartHint: 'आज पिए हर गिलास को जोड़ने के लिए + दबाएँ।',
      hydrationProgressHint: 'दिन भर थोड़ा-थोड़ा पानी पीते रहें।',
      hydrationDoneHint: 'आज का पानी लक्ष्य पूरा हुआ — बहुत बढ़िया!',
      hydrationGoalToast: '8 गिलास पूरे! आज अच्छी तरह हाइड्रेटेड रहने के लिए शाबाश।',
      addGlassBtn: '1 गिलास जोड़ें',
      tipKicker: 'आज का सरल सुझाव',
      nextTipBtn: 'अगला सुझाव',
      tipAskAi: 'HealthSakhi से और पूछें'
    }
  };

  const topicDetails = {
    hydration: {
      title: { en: 'Hydration', hi: 'पानी और हाइड्रेशन' },
      prompt: { en: 'Give me practical hydration and ORS tips', hi: 'हाइड्रेशन और ORS के व्यावहारिक टिप्स बताएं' },
      body: {
        en: '<p>Water helps the body regulate temperature and perform everyday functions. Keep safe drinking water nearby and drink regularly, especially in hot weather or during physical activity.</p><ul><li>Pay attention to thirst and your usual fluid needs.</li><li>Choose safe drinking water and keep it accessible.</li><li>People with medical conditions or fluid restrictions should follow their clinician’s advice.</li></ul><p>Confusion, fainting, inability to drink or serious illness needs urgent medical attention.</p>',
        hi: '<p>पानी शरीर का तापमान नियंत्रित करने और रोज़मर्रा के कामों में मदद करता है। सुरक्षित पीने का पानी पास रखें और नियमित रूप से पिएँ, खासकर गर्मी या शारीरिक गतिविधि के दौरान।</p><ul><li>प्यास और अपनी सामान्य तरल ज़रूरत पर ध्यान दें।</li><li>सुरक्षित पीने का पानी आसानी से उपलब्ध रखें।</li><li>जिन्हें स्वास्थ्य समस्या या तरल सीमित रखने की सलाह है, वे चिकित्सक के निर्देश मानें।</li></ul><p>भ्रम, बेहोशी, पी न पाना या गंभीर बीमारी में तुरंत चिकित्सा सहायता लें।</p>'
      }
    },
    hygiene: {
      title: { en: 'Hand hygiene', hi: 'हाथों की स्वच्छता' },
      prompt: { en: 'How should I practice proper hand hygiene?', hi: 'हाथों की सही स्वच्छता कैसे रखें?' },
      body: {
        en: '<p>Clean hands help reduce the spread of germs. Wash with soap and clean running water, especially:</p><ul><li>Before preparing or eating food.</li><li>After using the toilet.</li><li>After coughing, sneezing or blowing your nose.</li><li>When hands are visibly dirty.</li></ul><p>Rub all surfaces, including between fingers and around nails, then rinse and dry.</p>',
        hi: '<p>साफ हाथ कीटाणुओं के फैलाव को कम करने में मदद करते हैं। साबुन और साफ बहते पानी से हाथ धोएँ, खासकर:</p><ul><li>खाना बनाने या खाने से पहले।</li><li>शौचालय का उपयोग करने के बाद।</li><li>खाँसने, छींकने या नाक साफ करने के बाद।</li><li>जब हाथ साफ दिखाई न दें।</li></ul><p>उँगलियों के बीच और नाखूनों के आसपास भी साफ करें, फिर धोकर सुखाएँ।</p>'
      }
    },
    nutrition: {
      title: { en: 'Balanced nutrition', hi: 'संतुलित पोषण' },
      prompt: { en: 'How do I plan a balanced daily Indian meal plate?', hi: 'रोज़मर्रा की संतुलित भारतीय थाली कैसे बनाएँ?' },
      body: {
        en: '<p>A varied diet can support overall health. When practical, include:</p><ul><li>Vegetables and fruit in a range of colours.</li><li>Whole grains or other staple foods.</li><li>Protein sources such as pulses, beans, dairy, nuts or suitable alternatives.</li><li>Safe drinking water.</li></ul><p>Choose food that suits your health needs, culture and budget. For a medical condition, allergies or a specific diet plan, ask a qualified professional.</p>',
        hi: '<p>विविध भोजन समग्र स्वास्थ्य को सहारा दे सकता है। संभव हो तो शामिल करें:</p><ul><li>अलग-अलग रंगों की सब्ज़ियाँ और फल।</li><li>साबुत अनाज या अन्य मुख्य खाद्य पदार्थ।</li><li>दालें, फलियाँ, दूध, मेवे या उपयुक्त विकल्प जैसे प्रोटीन स्रोत।</li><li>सुरक्षित पीने का पानी।</li></ul><p>अपने स्वास्थ्य, संस्कृति और बजट के अनुसार भोजन चुनें। किसी बीमारी, एलर्जी या विशेष आहार योजना के लिए योग्य विशेषज्ञ से सलाह लें।</p>'
      }
    },
    vaccination: {
      title: { en: 'Vaccination', hi: 'टीकाकरण' },
      prompt: { en: 'Why are routine vaccinations and boosters important?', hi: 'नियमित टीकाकरण और बूस्टर क्यों ज़रूरी हैं?' },
      body: {
        en: '<p>Vaccines help protect people from specific infectious diseases. Recommended vaccines and timing can depend on age, health, pregnancy, travel and local guidance.</p><ul><li>Keep your vaccination record in a safe place.</li><li>Ask a healthcare professional or local public-health service about recommended vaccines.</li><li>Ask questions about side effects and what to expect.</li></ul><p>This guide does not determine a personal vaccine schedule.</p>',
        hi: '<p>टीके कुछ संक्रामक बीमारियों से सुरक्षा देने में मदद करते हैं। सुझाए गए टीके और उनका समय उम्र, स्वास्थ्य, गर्भावस्था, यात्रा और स्थानीय दिशानिर्देशों पर निर्भर कर सकते हैं।</p><ul><li>अपना टीकाकरण रिकॉर्ड सुरक्षित रखें।</li><li>सुझाए गए टीकों के बारे में स्वास्थ्य विशेषज्ञ या स्थानीय सार्वजनिक स्वास्थ्य सेवा से पूछें।</li><li>दुष्प्रभाव और आगे क्या उम्मीद करें, इस बारे में सवाल पूछें।</li></ul><p>यह जानकारी व्यक्तिगत टीकाकरण शेड्यूल तय नहीं करती।</p>'
      }
    },
    sleep: {
      title: { en: 'Healthy sleep', hi: 'अच्छी नींद' },
      prompt: { en: 'What habits improve sleep quality naturally?', hi: 'अच्छी नींद के लिए कौन-सी आदतें मदद करती हैं?' },
      body: {
        en: '<p>Consistent habits may support better sleep:</p><ul><li>Keep a regular sleep and wake time where possible.</li><li>Create a calm wind-down routine.</li><li>Make your sleeping area comfortable and quiet.</li><li>Limit bright screens close to bedtime if they affect your sleep.</li></ul><p>Sleep needs vary. Ongoing sleep problems or daytime impairment are worth discussing with a healthcare professional.</p>',
        hi: '<p>नियमित आदतें अच्छी नींद में मदद कर सकती हैं:</p><ul><li>संभव हो तो सोने और जागने का समय नियमित रखें।</li><li>सोने से पहले शांत दिनचर्या बनाएँ।</li><li>सोने की जगह आरामदायक और शांत रखें।</li><li>यदि असर पड़ता हो तो सोने से ठीक पहले तेज़ स्क्रीन की रोशनी कम करें।</li></ul><p>नींद की ज़रूरत हर व्यक्ति की अलग होती है। लगातार समस्या हो तो स्वास्थ्य विशेषज्ञ से बात करें।</p>'
      }
    },
    movement: {
      title: { en: 'Everyday movement', hi: 'रोज़ाना गतिविधि' },
      prompt: { en: 'How can I build safe everyday movement into my day?', hi: 'रोज़मर्रा में सुरक्षित शारीरिक गतिविधि कैसे बढ़ाएँ?' },
      body: {
        en: '<p>Choose safe movement that fits your abilities and routine:</p><ul><li>Walking, gentle stretching, cycling or household activity.</li><li>Start at a comfortable level and build gradually.</li><li>Take breaks and listen to your body.</li></ul><p>Stop and seek medical advice for concerning symptoms such as chest pain, faintness or unusual breathlessness.</p>',
        hi: '<p>अपनी क्षमता और दिनचर्या के अनुकूल सुरक्षित गतिविधि चुनें:</p><ul><li>पैदल चलना, हल्की स्ट्रेचिंग, साइकिल या घर के काम।</li><li>आरामदायक स्तर से शुरुआत करें और धीरे-धीरे बढ़ाएँ।</li><li>बीच में आराम करें और शरीर के संकेतों पर ध्यान दें।</li></ul><p>सीने में दर्द, बेहोशी जैसा महसूस होना या असामान्य साँस फूलना हो तो रुकें और चिकित्सा सलाह लें।</p>'
      }
    }
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const t = key => translations[currentLanguage]?.[key] ?? translations.en[key] ?? key;

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[char]));
  }

  function formatInlineMarkdown(escapedLine) {
    return escapedLine.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  }

  function renderRichText(rawText) {
    const safeLines = escapeHtml(rawText || '').split(/\r?\n/);
    const out = [];
    let inList = false;

    for (const line of safeLines) {
      const trimmed = line.trim();
      if (!trimmed) {
        if (inList) {
          out.push('</ul>');
          inList = false;
        }
        continue;
      }
      if (/^[-*]\s+/.test(trimmed)) {
        if (!inList) {
          out.push('<ul>');
          inList = true;
        }
        out.push(`<li>${formatInlineMarkdown(trimmed.replace(/^[-*]\s+/, ''))}</li>`);
      } else {
        if (inList) {
          out.push('</ul>');
          inList = false;
        }
        out.push(`<p>${formatInlineMarkdown(trimmed)}</p>`);
      }
    }
    if (inList) out.push('</ul>');
    return out.join('');
  }

  function dateKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function showToast(message) {
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
  }

  function setSidebarOpen(open) {
    $('#sidebar')?.classList.toggle('open', open);
    $('#sidebarBackdrop')?.classList.toggle('show', open);
  }

  function navigate(viewName) {
    const view = $(`#view-${viewName}`);
    if (!view) return;
    $$('.view').forEach(el => el.classList.toggle('active', el === view));
    $$('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.view === viewName));
    const navKey = ({
      overview: 'navOverview',
      assistant: 'navAssistant',
      library: 'navLibrary',
      firstaid: 'navFirstAid',
      reminders: 'navReminders',
      emergency: 'navEmergency'
    })[viewName];
    if (navKey) $('#breadcrumbCurrent').textContent = t(navKey);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateDate() {
    const locale = currentLanguage === 'hi' ? 'hi-IN' : 'en-IN';
    $('#todayDate').textContent = new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).format(new Date());
  }

  // ---------------------------------------------------------------------------
  // Daily Habits Tracker + Progress Ring
  // ---------------------------------------------------------------------------
  function getHabitState() {
    try {
      const saved = JSON.parse(localStorage.getItem(HABITS_KEY) || '{}');
      if (saved.date === dateKey() && Array.isArray(saved.done)) {
        return saved.done;
      }
    } catch {
      // ignore
    }
    return [];
  }

  function saveHabitState(doneList) {
    localStorage.setItem(HABITS_KEY, JSON.stringify({ date: dateKey(), done: doneList }));
  }

  function renderHabits() {
    const doneList = getHabitState();
    const rows = $$('.habit-row', $('#habitList'));
    rows.forEach(row => {
      const isDone = doneList.includes(row.dataset.habit);
      row.classList.toggle('completed', isDone);
      row.setAttribute('aria-pressed', String(isDone));
    });

    const total = rows.length || 3;
    const count = doneList.length;
    const circumference = 119.38;
    const fill = $('#habitRingFill');
    const text = $('#habitRingText');
    if (fill) fill.style.strokeDashoffset = String(circumference * (1 - count / total));
    if (text) text.textContent = `${count}/${total}`;
  }

  // ---------------------------------------------------------------------------
  // Time-of-day Greeting, Daily Hydration Glass & Rotating Tip Clipart
  // ---------------------------------------------------------------------------
  const DAILY_TIPS = [
    {
      title: { en: '20-20-20 Eye Rest', hi: '20-20-20 आँखों का आराम' },
      text: {
        en: 'Every 20 minutes on a screen, look at something 20 feet away for 20 seconds to relax your eye muscles.',
        hi: 'स्क्रीन देखते समय हर 20 मिनट में 20 सेकंड के लिए 20 फीट दूर देखें, ताकि आँखों की थकान कम हो।'
      },
      prompt: {
        en: 'How can I reduce eye strain from screens naturally?',
        hi: 'स्क्रीन से होने वाली आँखों की थकान को कम करने के आसान तरीके बताएं।'
      },
      svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="24" fill="#fff7d6"/><path d="M12 32s8-12 20-12 20 12 20 12-8 12-20 12-20-12-20-12Z" fill="#e5f4fb" stroke="#0b6690" stroke-width="2.4" stroke-linejoin="round"/><circle cx="32" cy="32" r="6" fill="#0e8bb8"/><circle cx="34" cy="30" r="2" fill="#ffffff"/></svg>'
    },
    {
      title: { en: 'Morning Sunlight Break', hi: 'सुबह की हल्की धूप' },
      text: {
        en: 'Spending 10–15 minutes in gentle morning light supports your natural body clock and daytime alertness.',
        hi: 'सुबह की हल्की धूप में 10–15 मिनट बिताना शरीर की प्राकृतिक घड़ी और दिन की स्फूर्ति में मदद करता है।'
      },
      prompt: {
        en: 'Why is morning daylight helpful for sleep and vitamin D?',
        hi: 'सुबह की धूप नींद और विटामिन D के लिए कैसे मददगार है?'
      },
      svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="13" fill="#fde68a" stroke="#d49c24" stroke-width="2.2"/><path d="M32 9v6M32 49v6M9 32h6M49 32h6M16 16l4 4M44 44l4 4M48 16l-4 4M20 44l-4 4" stroke="#d49c24" stroke-width="2.4" stroke-linecap="round"/></svg>'
    },
    {
      title: { en: '10-Minute Post-Meal Walk', hi: 'खाने के बाद 10 मिनट की सैर' },
      text: {
        en: 'A relaxed, slow walk after meals helps comfortable digestion and breaks up long periods of sitting.',
        hi: 'भोजन के बाद आराम से 10 मिनट टहलना पाचन में सहारा देता है और लंबे समय तक बैठने की आदत तोड़ता है।'
      },
      prompt: {
        en: 'What are the benefits of light walking after meals?',
        hi: 'खाने के बाद हल्की सैर करने के क्या फायदे हैं?'
      },
      svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="24" fill="#e5f4fb"/><path d="M14 36h10l5-12 6 20 5-12 4 4h6" fill="none" stroke="#0b6690" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="46" cy="20" r="4" fill="#fde68a" stroke="#d49c24" stroke-width="1.6"/></svg>'
    },
    {
      title: { en: 'Hydrate Before Thirst', hi: 'प्यास से पहले पानी पिएँ' },
      text: {
        en: 'Keep a clean bottle near your desk or bedside and take small sips regularly, especially in warm weather.',
        hi: 'मेज़ या बिस्तर के पास साफ पानी की बोतल रखें और गर्मी में नियमित रूप से छोटे घूँट पिएँ।'
      },
      prompt: {
        en: 'Give me practical hydration and ORS tips',
        hi: 'हाइड्रेशन और ORS के व्यावहारिक टिप्स बताएं'
      },
      svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 10S17 28 17 39a15 15 0 0 0 30 0C47 28 32 10 32 10Z" fill="#38bdf8" fill-opacity="0.28" stroke="#0b6690" stroke-width="2.4" stroke-linejoin="round"/><path d="M23 41c4-3 9-3 14 0" fill="none" stroke="#0b6690" stroke-width="2.2" stroke-linecap="round"/></svg>'
    },
    {
      title: { en: 'Calm Screen-Free Wind-Down', hi: 'सोने से पहले शांत समय' },
      text: {
        en: 'Dimming bright screens 30 minutes before bed helps signal your mind that it is time to rest.',
        hi: 'सोने से 30 मिनट पहले तेज़ स्क्रीन कम करना मन को आराम का संकेत देने में मदद करता है।'
      },
      prompt: {
        en: 'What habits improve sleep quality naturally?',
        hi: 'अच्छी नींद के लिए कौन-सी आदतें मदद करती हैं?'
      },
      svg: '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="24" fill="#e5f4fb"/><path d="M36 16a14 14 0 1 0 13 19A11 11 0 0 1 36 16Z" fill="#fde68a" stroke="#0b6690" stroke-width="2.2" stroke-linejoin="round"/><circle cx="44" cy="20" r="2.2" fill="#0b6690"/></svg>'
    }
  ];

  function updateGreeting() {
    const pill = $('#greetingPill');
    const icon = $('#greetingIcon');
    const text = $('#greetingText');
    if (!pill || !icon || !text) return;

    const hour = new Date().getHours();
    let key = 'greetingMorning';
    let isEvening = false;
    let svg = '<svg class="icon icon-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>';

    if (hour >= 12 && hour < 17) {
      key = 'greetingAfternoon';
    } else if (hour >= 17 || hour < 5) {
      key = 'greetingEvening';
      isEvening = true;
      svg = '<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
    }

    pill.classList.toggle('is-evening', isEvening);
    icon.innerHTML = svg;
    text.textContent = t(key);
  }

  function getHydrationCount() {
    try {
      const saved = JSON.parse(localStorage.getItem(HYDRATION_KEY) || '{}');
      if (saved.date === dateKey() && typeof saved.count === 'number') {
        return Math.max(0, Math.min(8, saved.count));
      }
    } catch {
      // ignore
    }
    return 0;
  }

  function saveHydrationCount(count) {
    localStorage.setItem(HYDRATION_KEY, JSON.stringify({ date: dateKey(), count }));
  }

  function renderHydration() {
    const count = getHydrationCount();
    const panel = $('#hydrationPanel');
    const pill = $('#hydrationCountPill');
    const fillRect = $('#hydrationFillRect');
    const waveTop = $('#hydrationWaveTop');
    const statusText = $('#hydrationStatusText');
    const dropsWrap = $('#hydrationDrops');
    const minusBtn = $('#hydrationMinusBtn');

    if (pill) pill.textContent = `${count} / 8`;
    if (panel) panel.classList.toggle('goal-reached', count >= 8);
    if (minusBtn) minusBtn.disabled = count <= 0;

    // 74px vertical travel inside glass clip
    const shiftY = -Math.round((count / 8) * 72);
    if (fillRect) fillRect.style.transform = `translateY(${shiftY}px)`;
    if (waveTop) waveTop.style.transform = `translateY(${shiftY}px)`;

    if (statusText) {
      statusText.textContent = count === 0
        ? t('hydrationStartHint')
        : count >= 8
          ? t('hydrationDoneHint')
          : t('hydrationProgressHint');
    }

    if (dropsWrap) {
      dropsWrap.innerHTML = Array.from({ length: 8 }, (_, idx) => {
        const filled = idx < count;
        return `<button class="hydration-drop-btn${filled ? ' filled' : ''}" type="button" data-glass="${idx + 1}" aria-label="Set water intake to ${idx + 1} glasses"><svg class="icon icon-xs" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg></button>`;
      }).join('');
    }
  }

  function setHydration(nextCount) {
    const clamped = Math.max(0, Math.min(8, nextCount));
    const prev = getHydrationCount();
    saveHydrationCount(clamped);
    renderHydration();
    if (prev < 8 && clamped === 8) {
      showToast(t('hydrationGoalToast'));
    }
  }

  function renderDailyTip() {
    const tip = DAILY_TIPS[dailyTipIdx % DAILY_TIPS.length];
    const titleEl = $('#dailyTipTitle');
    const textEl = $('#dailyTipText');
    const artEl = $('#dailyTipClipart');
    if (titleEl) titleEl.textContent = tip.title[currentLanguage] || tip.title.en;
    if (textEl) textEl.textContent = tip.text[currentLanguage] || tip.text.en;
    if (artEl) artEl.innerHTML = tip.svg;
  }

  // ---------------------------------------------------------------------------
  // Guided 4-4-4 Breathing Animation
  // ---------------------------------------------------------------------------
  function updateBreathingUI(phaseKey, seconds) {
    const orb = $('#breathOrbWrap');
    const phaseEl = $('#breathPhase');
    const timerEl = $('#breathTimer');
    const btnIcon = $('#breathingPlayIcon');
    const btnLabel = $('#breathingBtnLabel');
    if (!orb || !phaseEl || !timerEl) return;

    orb.classList.remove('phase-inhale', 'phase-hold', 'phase-exhale');
    if (breathingRunning && phaseKey) {
      orb.classList.add(`phase-${phaseKey}`);
      const labelKey = phaseKey === 'inhale' ? 'breathInhale' : phaseKey === 'hold' ? 'breathHold' : 'breathExhale';
      phaseEl.textContent = t(labelKey);
      timerEl.textContent = `${seconds}s`;
    } else {
      phaseEl.textContent = t('breathReady');
      timerEl.textContent = '4s';
    }

    if (btnLabel) btnLabel.textContent = breathingRunning ? t('stopBreathing') : t('startBreathing');
    if (btnIcon) btnIcon.innerHTML = breathingRunning ? SVG.pause : SVG.play;
  }

  function toggleBreathing() {
    if (breathingRunning) {
      clearInterval(breathingInterval);
      breathingInterval = null;
      breathingRunning = false;
      breathingStepIdx = 0;
      breathingSecLeft = 4;
      updateBreathingUI(null, 4);
      return;
    }

    const phases = ['inhale', 'hold', 'exhale'];
    breathingRunning = true;
    breathingStepIdx = 0;
    breathingSecLeft = 4;
    updateBreathingUI(phases[breathingStepIdx], breathingSecLeft);

    breathingInterval = setInterval(() => {
      breathingSecLeft -= 1;
      if (breathingSecLeft <= 0) {
        breathingStepIdx = (breathingStepIdx + 1) % phases.length;
        breathingSecLeft = 4;
      }
      updateBreathingUI(phases[breathingStepIdx], breathingSecLeft);
    }, 1000);
  }

  // ---------------------------------------------------------------------------
  // Reminders
  // ---------------------------------------------------------------------------
  function getReminders() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  function saveReminders(items) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }

  function formatTime(time) {
    const [hours, minutes] = time.split(':').map(Number);
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    return new Intl.DateTimeFormat(currentLanguage === 'hi' ? 'hi-IN' : 'en-IN', {
      hour: 'numeric',
      minute: '2-digit'
    }).format(date);
  }

  function isScheduledToday(item) {
    if (item.repeat === 'weekdays') {
      const day = new Date().getDay();
      return day >= 1 && day <= 5;
    }
    if (item.repeat === 'once' && item.doneOn && item.doneOn !== dateKey()) {
      return false;
    }
    return true;
  }

  function repeatLabelText(repeat) {
    if (repeat === 'weekdays') return t('weekdaysOption');
    if (repeat === 'once') return t('onceOption');
    return t('dailyOption');
  }

  function renderReminders() {
    const list = $('#reminderList');
    if (!list) return;
    const items = getReminders().sort((a, b) => a.time.localeCompare(b.time));
    const today = dateKey();
    const now = new Date();
    const currentHM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const pendingTodayCount = items.filter(item => item.doneOn !== today && isScheduledToday(item)).length;
    const badge = $('#navReminderBadge');
    if (badge) {
      badge.textContent = String(pendingTodayCount);
      badge.hidden = pendingTodayCount === 0;
    }

    if (!items.length) {
      list.innerHTML = `<div class="empty-state"><div class="empty-state-icon">${SVG.clock}</div><strong>${escapeHtml(t('noReminders'))}</strong><p>${escapeHtml(t('noRemindersText'))}</p></div>`;
      return;
    }

    list.innerHTML = items.map(item => {
      const done = item.doneOn === today || (item.repeat === 'once' && Boolean(item.doneOn));
      const due = !done && item.time <= currentHM && isScheduledToday(item);
      const safeName = escapeHtml(item.name);
      const noteParts = [item.note ? item.note : repeatLabelText(item.repeat)];
      if (item.note && item.repeat) noteParts.push(repeatLabelText(item.repeat));
      const safeNote = escapeHtml(noteParts.join(' · '));

      const statusClass = done ? 'done' : due ? 'due' : '';
      const statusText = done ? t('doneTodayTag') : due ? t('dueNow') : t('upcomingTag');

      return `
        <div class="reminder-item ${done ? 'is-done' : ''}" data-id="${escapeHtml(item.id)}">
          <div class="reminder-clock">${SVG.clock}</div>
          <div class="reminder-detail">
            <strong>${safeName}</strong>
            <small>${safeNote}</small>
          </div>
          <div class="reminder-time-col">
            <span class="reminder-time">${escapeHtml(formatTime(item.time))}</span>
            <span class="reminder-status-tag ${statusClass}">${escapeHtml(statusText)}</span>
          </div>
          <div class="reminder-actions">
            <button class="icon-action done-reminder ${done ? 'active' : ''}" type="button" title="${escapeHtml(t('markDone'))}" aria-label="${escapeHtml(t('markDone'))}">${SVG.check}</button>
            <button class="icon-action delete-reminder" type="button" title="${escapeHtml(t('removeReminder'))}" aria-label="${escapeHtml(t('removeReminder'))}">${SVG.trash}</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function checkReminders() {
    const items = getReminders();
    if (!items.length) return;
    const now = new Date();
    const current = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const today = dateKey();
    let changed = false;

    items.forEach(item => {
      if (!isScheduledToday(item)) return;
      if (item.time <= current && item.doneOn !== today && item.alertedOn !== today) {
        item.alertedOn = today;
        changed = true;
        const message = `${t('reminderDue')}${item.name} · ${formatTime(item.time)}`;
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('HealthSakhi AI', { body: message, tag: `hs-${item.id}` });
        }
        showToast(message);
      }
    });

    if (changed) {
      saveReminders(items);
      renderReminders();
    }
  }

  // ---------------------------------------------------------------------------
  // AI Assistant Chat Controller + Speech + Live API Settings
  // ---------------------------------------------------------------------------
  function getChatState() {
    try {
      const raw = JSON.parse(localStorage.getItem(CHAT_KEY) || '{}');
      if (Array.isArray(raw.messages)) {
        return {
          messages: raw.messages,
          lastTopic: raw.lastTopic || null
        };
      }
    } catch {
      // ignore
    }
    return { messages: [], lastTopic: null };
  }

  function saveChatState(state) {
    localStorage.setItem(CHAT_KEY, JSON.stringify({
      messages: state.messages.slice(-24),
      lastTopic: state.lastTopic || null
    }));
  }

  function updateAiStatusBadge() {
    if (!window.HealthSakhiAI) return;
    const cfg = window.HealthSakhiAI.getConfig();
    const isLive = window.HealthSakhiAI.isLiveConfigured(cfg);
    const badgeBtn = $('#aiEngineStatusBtn');
    const badgeText = $('#aiModeBadgeText');
    const sidebarStatus = $('#sidebarAiStatus');
    if (badgeBtn) badgeBtn.classList.toggle('is-live', isLive);
    if (badgeText) {
      badgeText.textContent = isLive
        ? `${t('liveApiModeLabel')} · ${cfg.model || cfg.provider}`
        : t('localAiModeLabel');
    }
    if (sidebarStatus) {
      sidebarStatus.textContent = isLive ? `${t('liveApiModeLabel')} · ${cfg.provider}` : t('prototypeStatus');
    }
  }

  function stopSpeaking() {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    if (activeSpeakButton) {
      activeSpeakButton.classList.remove('is-speaking');
      activeSpeakButton.innerHTML = `${SVG.speaker}<span>${escapeHtml(t('listenBtn'))}</span>`;
      activeSpeakButton = null;
    }
  }

  function speakText(text, btn = null) {
    if (!('speechSynthesis' in window)) {
      showToast(t('speakUnavailable'));
      return;
    }
    if (btn && btn === activeSpeakButton) {
      stopSpeaking();
      return;
    }
    stopSpeaking();

    const cleanSpeech = String(text || '').replace(/\*\*/g, '').replace(/[-*]\s+/g, '');
    const utterance = new SpeechSynthesisUtterance(cleanSpeech);
    const hasDevanagari = /[\u0900-\u097F]/.test(cleanSpeech);
    utterance.lang = (currentLanguage === 'hi' || hasDevanagari) ? 'hi-IN' : 'en-IN';
    utterance.rate = 0.96;

    if (btn) {
      activeSpeakButton = btn;
      btn.classList.add('is-speaking');
      btn.innerHTML = `${SVG.stopSmall}<span>${escapeHtml(t('stopVoiceBtn'))}</span>`;
    }
    utterance.onend = () => stopSpeaking();
    utterance.onerror = () => stopSpeaking();
    window.speechSynthesis.speak(utterance);
  }

  function clearFollowUpRows() {
    $$('.followup-row', $('#chatMessages')).forEach(el => el.remove());
  }

  function createMessageNode({ role, content, timeLabel, urgent = false, actionLink = null, followUps = [], isLatestBot = false }) {
    const isUser = role === 'user';
    const row = document.createElement('div');
    row.className = `message-row ${isUser ? 'user-row' : 'bot-row'}`;

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.innerHTML = isUser ? SVG.user : SVG.bot;

    const col = document.createElement('div');
    col.className = 'message-content-col';

    const bubble = document.createElement('div');
    bubble.className = `message-bubble${urgent ? ' urgent-bubble' : ''}`;

    const body = document.createElement('div');
    body.className = 'message-body';
    body.innerHTML = renderRichText(content);
    bubble.appendChild(body);

    if (!isUser && (urgent || actionLink)) {
      const inlineActions = document.createElement('div');
      inlineActions.className = 'chat-action-inline';

      if (urgent) {
        const callBtn = document.createElement('a');
        callBtn.href = 'tel:112';
        callBtn.className = 'chat-inline-link urgent-link';
        callBtn.innerHTML = `${SVG.phone}<span>${escapeHtml(t('call112'))}</span>`;
        inlineActions.appendChild(callBtn);
      }

      if (actionLink && actionLink.view) {
        const navBtn = document.createElement('button');
        navBtn.type = 'button';
        navBtn.className = 'chat-inline-link';
        navBtn.innerHTML = `<span>${escapeHtml(actionLink.label)}</span>${SVG.arrowRight}`;
        navBtn.addEventListener('click', () => {
          navigate(actionLink.view);
          if (actionLink.topic) openTopic(actionLink.topic);
        });
        inlineActions.appendChild(navBtn);
      }

      bubble.appendChild(inlineActions);
    }

    const footer = document.createElement('div');
    footer.className = 'message-footer';

    const time = document.createElement('span');
    time.className = 'message-time';
    time.textContent = timeLabel || new Intl.DateTimeFormat(currentLanguage === 'hi' ? 'hi-IN' : 'en-IN', {
      hour: 'numeric',
      minute: '2-digit'
    }).format(new Date());
    footer.appendChild(time);

    if (!isUser && content) {
      const actions = document.createElement('div');
      actions.className = 'msg-actions';

      const speakBtn = document.createElement('button');
      speakBtn.type = 'button';
      speakBtn.className = 'msg-action-btn';
      speakBtn.innerHTML = `${SVG.speaker}<span>${escapeHtml(t('listenBtn'))}</span>`;
      speakBtn.addEventListener('click', () => speakText(body.textContent, speakBtn));

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'msg-action-btn';
      copyBtn.innerHTML = `${SVG.copy}<span>${escapeHtml(t('copyBtn'))}</span>`;
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(body.textContent || content);
          copyBtn.innerHTML = `${SVG.check}<span>${escapeHtml(t('copyBtn'))}</span>`;
          showToast(t('chatCopied'));
          setTimeout(() => {
            copyBtn.innerHTML = `${SVG.copy}<span>${escapeHtml(t('copyBtn'))}</span>`;
          }, 1800);
        } catch {
          showToast(t('chatCopied'));
        }
      });

      actions.append(speakBtn, copyBtn);
      footer.appendChild(actions);
    }

    bubble.appendChild(footer);
    col.appendChild(bubble);

    if (!isUser && isLatestBot && Array.isArray(followUps) && followUps.length) {
      const followRow = document.createElement('div');
      followRow.className = 'followup-row';
      followUps.forEach(promptText => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'followup-chip';
        chip.textContent = promptText;
        chip.addEventListener('click', () => sendChatMessage(promptText));
        followRow.appendChild(chip);
      });
      col.appendChild(followRow);
    }

    row.append(avatar, col);
    return { row, body, bubble, col };
  }

  function renderChatHistory() {
    const container = $('#chatMessages');
    if (!container) return;
    container.innerHTML = '';
    const state = getChatState();

    if (!state.messages.length) {
      const welcomeNode = createMessageNode({
        role: 'bot',
        content: t('chatWelcome'),
        timeLabel: t('justNow')
      });
      container.appendChild(welcomeNode.row);
      return;
    }

    state.messages.forEach((msg, idx) => {
      const isLast = idx === state.messages.length - 1;
      const node = createMessageNode({
        role: msg.role === 'assistant' ? 'bot' : 'user',
        content: msg.content,
        timeLabel: msg.time,
        urgent: Boolean(msg.urgent),
        actionLink: msg.actionLink || null,
        followUps: isLast ? (msg.followUps || []) : [],
        isLatestBot: isLast && msg.role === 'assistant'
      });
      container.appendChild(node.row);
    });
    container.scrollTop = container.scrollHeight;
  }

  function setStreamingState(isStreaming) {
    const sendBtn = $('#sendBtn');
    const avatar = $('#botHeaderAvatar');
    const subtitle = $('#chatHeaderSubtitle');
    if (sendBtn) sendBtn.classList.toggle('streaming', isStreaming);
    if (avatar) avatar.classList.toggle('thinking', isStreaming);
    if (subtitle) subtitle.textContent = isStreaming ? t('thinkingStatus') : t('readyToHelp');
  }

  async function sendChatMessage(value) {
    const trimmed = String(value || '').trim();
    if (!trimmed) {
      showToast(t('emptyQuestion'));
      return;
    }
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }

    const container = $('#chatMessages');
    const inputEl = $('#chatInput');
    const chatState = getChatState();
    const nowLabel = new Intl.DateTimeFormat(currentLanguage === 'hi' ? 'hi-IN' : 'en-IN', {
      hour: 'numeric',
      minute: '2-digit'
    }).format(new Date());

    clearFollowUpRows();

    // Append user message
    const userNode = createMessageNode({ role: 'user', content: trimmed, timeLabel: nowLabel });
    container.appendChild(userNode.row);
    inputEl.value = '';
    inputEl.style.height = 'auto';

    // Append thinking bot message placeholder
    const botPlaceholder = createMessageNode({ role: 'bot', content: '', timeLabel: nowLabel });
    botPlaceholder.body.innerHTML = '<div class="thinking-dots" aria-label="Thinking"><span></span><span></span><span></span><span></span></div>';
    container.appendChild(botPlaceholder.row);
    container.scrollTop = container.scrollHeight;

    const historyForApi = chatState.messages.map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content
    }));

    const controller = new AbortController();
    activeAbortController = controller;
    setStreamingState(true);

    let streamedText = '';

    try {
      const result = await window.HealthSakhiAI.generateReply({
        input: trimmed,
        history: historyForApi,
        context: {
          language: currentLanguage,
          lastTopic: chatState.lastTopic
        },
        signal: controller.signal,
        onToken: partial => {
          streamedText = partial;
          botPlaceholder.body.innerHTML = renderRichText(partial);
          container.scrollTop = container.scrollHeight;
        }
      });

      const finalText = result.text || streamedText;
      const finalNode = createMessageNode({
        role: 'bot',
        content: finalText,
        timeLabel: nowLabel,
        urgent: Boolean(result.urgent),
        actionLink: result.actionLink || null,
        followUps: result.followUps || [],
        isLatestBot: true
      });
      botPlaceholder.row.replaceWith(finalNode.row);
      container.scrollTop = container.scrollHeight;

      const updatedState = {
        lastTopic: result.topic || chatState.lastTopic,
        messages: [
          ...chatState.messages,
          { role: 'user', content: trimmed, time: nowLabel },
          {
            role: 'assistant',
            content: finalText,
            time: nowLabel,
            urgent: Boolean(result.urgent),
            actionLink: result.actionLink || null,
            followUps: result.followUps || []
          }
        ]
      };
      saveChatState(updatedState);

      if (autoSpeakEnabled) {
        speakText(finalNode.body.textContent);
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        const partial = streamedText || (currentLanguage === 'hi' ? 'उत्तर रोका गया।' : 'Generation stopped.');
        botPlaceholder.body.innerHTML = renderRichText(partial);
      } else {
        const errMessage = (err && err.message) ? err.message : 'Unable to reach AI provider.';
        const fallbackNote = currentLanguage === 'hi'
          ? `**API कनेक्शन त्रुटि:** ${errMessage}\n\nआप AI सेटिंग्स में कुंजी/एंडपॉइंट जाँच सकते हैं या स्मार्ट लोकल AI का उपयोग कर सकते हैं।`
          : `**API Connection Error:** ${errMessage}\n\nCheck your key/endpoint in AI Settings or switch to **Smart Local AI**.`;
        botPlaceholder.body.innerHTML = renderRichText(fallbackNote);
      }
    } finally {
      if (activeAbortController === controller) {
        activeAbortController = null;
        setStreamingState(false);
      }
    }
  }

  function startNewChat() {
    if (activeAbortController) activeAbortController.abort();
    stopSpeaking();
    localStorage.removeItem(CHAT_KEY);
    renderChatHistory();
    showToast(t('chatCleared'));
  }

  function startVoiceInput() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showToast(t('voiceUnavailable'));
      return;
    }
    const voiceBtn = $('#voiceInputBtn');
    if (recognition) {
      recognition.stop();
      recognition = null;
      voiceBtn?.classList.remove('listening');
      return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = currentLanguage === 'hi' ? 'hi-IN' : 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    voiceBtn?.classList.add('listening');
    showToast(t('listening'));

    recognition.onresult = event => {
      const transcript = event.results[0][0].transcript;
      $('#chatInput').value = transcript;
      sendChatMessage(transcript);
    };
    recognition.onerror = () => {
      voiceBtn?.classList.remove('listening');
      showToast(t('voiceUnavailable'));
    };
    recognition.onend = () => {
      voiceBtn?.classList.remove('listening');
      recognition = null;
    };
    recognition.start();
  }

  // ---------------------------------------------------------------------------
  // AI Settings Modal Logic
  // ---------------------------------------------------------------------------
  function syncAiModalFields(provider) {
    const defaults = window.HealthSakhiAI.PROVIDER_DEFAULTS[provider] || {};
    const group = $('#apiFieldsGroup');
    if (group) group.hidden = provider === 'local';

    const modelInput = $('#aiModelInput');
    const endpointInput = $('#aiEndpointInput');
    if (modelInput && defaults.model) {
      modelInput.placeholder = defaults.model;
    }
    if (endpointInput) {
      endpointInput.placeholder = defaults.endpoint || 'https://your-backend-proxy.example/chat';
    }
  }

  function openAiSettingsModal() {
    const cfg = window.HealthSakhiAI.getConfig();
    $('#aiProviderSelect').value = cfg.provider || 'local';
    $('#aiApiKeyInput').value = cfg.apiKey || '';
    $('#aiModelInput').value = cfg.provider === 'local' ? '' : (cfg.model || '');
    $('#aiEndpointInput').value = cfg.provider === 'local' ? '' : (cfg.endpoint || '');
    $('#aiStreamCheck').checked = cfg.stream !== false;
    const statusBox = $('#aiTestStatus');
    if (statusBox) {
      statusBox.hidden = true;
      statusBox.className = 'ai-test-status';
    }
    syncAiModalFields(cfg.provider || 'local');
    $('#aiSettingsModal').hidden = false;
  }

  function closeAiSettingsModal() {
    $('#aiSettingsModal').hidden = true;
  }

  // ---------------------------------------------------------------------------
  // Health Library & Modal
  // ---------------------------------------------------------------------------
  function filterLibraryTopics() {
    const query = ($('#librarySearch')?.value || '').trim().toLowerCase();
    let shown = 0;

    $$('.topic-card').forEach(card => {
      const catMatch = activeLibraryFilter === 'all' || card.dataset.category === activeLibraryFilter;
      const haystack = `${card.textContent} ${card.dataset.topic}`.toLowerCase();
      const searchMatch = !query || haystack.includes(query);
      const match = catMatch && searchMatch;
      card.style.display = match ? '' : 'none';
      if (match) shown += 1;
    });

    let empty = $('#topicNoResults');
    if (!shown && !empty) {
      empty = document.createElement('p');
      empty.id = 'topicNoResults';
      empty.className = 'muted-caption';
      $('#topicGrid')?.after(empty);
    }
    if (empty) {
      empty.textContent = shown ? '' : t('searchNone');
      empty.style.display = shown ? 'none' : 'block';
    }
  }

  function openTopic(topic) {
    const data = topicDetails[topic];
    if (!data) return;
    activeTopicModalKey = topic;
    $('#modalTitle').textContent = data.title[currentLanguage] || data.title.en;
    $('#modalBody').innerHTML = data.body[currentLanguage] || data.body.en;
    $('#topicModal').hidden = false;
  }

  function closeTopicModal() {
    $('#topicModal').hidden = true;
    activeTopicModalKey = null;
  }

  // ---------------------------------------------------------------------------
  // Translations & Initial Setup
  // ---------------------------------------------------------------------------
  function applyTranslations() {
    document.documentElement.lang = currentLanguage;
    $$('[data-i18n]').forEach(el => {
      const value = t(el.dataset.i18n);
      if (value !== undefined) el.innerHTML = value;
    });
    $$('[data-i18n-placeholder]').forEach(el => {
      el.placeholder = t(el.dataset.i18nPlaceholder);
    });
    $('#chatLanguageLabel').textContent = currentLanguage.toUpperCase();
    $('#languageSelect').value = currentLanguage;
    const introLangSelect = $('#introLanguageSelect');
    if (introLangSelect) introLangSelect.value = currentLanguage;

    const active = $('.view.active');
    if (active) {
      const viewName = active.id.replace('view-', '');
      const navKey = ({
        overview: 'navOverview',
        assistant: 'navAssistant',
        library: 'navLibrary',
        firstaid: 'navFirstAid',
        reminders: 'navReminders',
        emergency: 'navEmergency'
      })[viewName];
      if (navKey) $('#breadcrumbCurrent').textContent = t(navKey);
    }

    updateAiStatusBadge();
    updateGreeting();
    renderHydration();
    renderDailyTip();
    renderReminders();
    renderChatHistory();
    updateBreathingUI(
      breathingRunning ? ['inhale', 'hold', 'exhale'][breathingStepIdx] : null,
      breathingSecLeft
    );
  }

  // Event bindings
  $$('.nav-item').forEach(btn => btn.addEventListener('click', () => navigate(btn.dataset.view)));
  $$('[data-go]').forEach(btn => btn.addEventListener('click', () => navigate(btn.dataset.go)));
  $('#mobileMenu')?.addEventListener('click', () => setSidebarOpen(!$('#sidebar').classList.contains('open')));
  $('#mobileCloseBtn')?.addEventListener('click', () => setSidebarOpen(false));
  $('#sidebarBackdrop')?.addEventListener('click', () => setSidebarOpen(false));

  function setLanguage(lang) {
    currentLanguage = lang === 'hi' ? 'hi' : 'en';
    localStorage.setItem(LANG_KEY, currentLanguage);
    applyTranslations();
    updateDate();
  }

  $('#languageSelect')?.addEventListener('change', event => setLanguage(event.target.value));
  $('#introLanguageSelect')?.addEventListener('change', event => setLanguage(event.target.value));

  // Pre-Launch Welcome / Start Screen transition
  function enterMainWebsite(targetView = null) {
    const intro = $('#introScreen');
    const shell = $('#appShell');
    if (targetView) navigate(targetView);
    if (!intro || intro.hidden) return;

    document.body.classList.remove('intro-active');
    if (shell) {
      shell.classList.remove('app-locked');
      shell.classList.add('app-revealed');
      shell.removeAttribute('aria-hidden');
    }

    intro.classList.add('is-leaving');
    window.setTimeout(() => {
      intro.hidden = true;
      if (targetView === 'assistant') {
        $('#chatInput')?.focus({ preventScroll: true });
      } else {
        $('.nav-item.active')?.focus({ preventScroll: true });
      }
    }, 560);
  }

  $('#startAppBtn')?.addEventListener('click', () => enterMainWebsite());
  $('#startAskAiBtn')?.addEventListener('click', () => enterMainWebsite('assistant'));

  // Hydration tracker & Daily gentle tip controls
  $('#hydrationPlusBtn')?.addEventListener('click', () => setHydration(getHydrationCount() + 1));
  $('#hydrationMinusBtn')?.addEventListener('click', () => setHydration(getHydrationCount() - 1));
  $('#hydrationDrops')?.addEventListener('click', event => {
    const btn = event.target.closest('.hydration-drop-btn');
    if (!btn) return;
    const target = Number(btn.dataset.glass);
    const current = getHydrationCount();
    setHydration(target === current ? target - 1 : target);
  });

  $('#nextTipBtn')?.addEventListener('click', () => {
    dailyTipIdx = (dailyTipIdx + 1) % DAILY_TIPS.length;
    renderDailyTip();
  });

  $('#dailyTipAskBtn')?.addEventListener('click', () => {
    const tip = DAILY_TIPS[dailyTipIdx % DAILY_TIPS.length];
    const prompt = tip.prompt[currentLanguage] || tip.prompt.en;
    if (prompt) {
      navigate('assistant');
      sendChatMessage(prompt);
    }
  });

  // Front Page Quick Ask Spotlight Bar
  $('#overviewQuickAskForm')?.addEventListener('submit', event => {
    event.preventDefault();
    const input = $('#overviewQuickInput');
    const query = (input?.value || '').trim();
    if (!query) {
      showToast(t('emptyQuestion'));
      input?.focus();
      return;
    }
    input.value = '';
    navigate('assistant');
    sendChatMessage(query);
  });

  $$('[data-quick-ask]').forEach(btn => btn.addEventListener('click', () => {
    const key = btn.dataset.quickAsk;
    const quickPrompts = {
      hydration: { en: 'How can I prevent dehydration?', hi: 'गर्मी में पानी की कमी से कैसे बचें?' },
      sleep: { en: 'What habits improve sleep quality naturally?', hi: 'अच्छी नींद के लिए कौन-सी आदतें मदद करती हैं?' },
      fever: { en: 'What are general fever care and warning signs?', hi: 'बुखार की सामान्य देखभाल और चेतावनी संकेत क्या हैं?' }
    };
    const prompt = quickPrompts[key]?.[currentLanguage] || quickPrompts[key]?.en;
    if (prompt) {
      navigate('assistant');
      sendChatMessage(prompt);
    }
  }));

  // Daily habits
  $('#habitList')?.addEventListener('click', event => {
    const row = event.target.closest('.habit-row');
    if (!row) return;
    const habit = row.dataset.habit;
    let done = getHabitState();
    if (done.includes(habit)) {
      done = done.filter(h => h !== habit);
    } else {
      done = [...done, habit];
      if (done.length === 3) showToast(t('habitsCompleteToast'));
    }
    saveHabitState(done);
    renderHabits();
  });

  // Breathing animation toggle
  $('#breathingToggle')?.addEventListener('click', toggleBreathing);

  // Chat controls
  const chatInput = $('#chatInput');
  chatInput?.addEventListener('input', () => {
    chatInput.style.height = 'auto';
    chatInput.style.height = `${Math.min(chatInput.scrollHeight, 110)}px`;
  });
  chatInput?.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendChatMessage(chatInput.value);
    }
  });

  $('#chatForm')?.addEventListener('submit', event => {
    event.preventDefault();
    if (activeAbortController) {
      activeAbortController.abort();
      return;
    }
    sendChatMessage(chatInput.value);
  });

  $('#voiceInputBtn')?.addEventListener('click', startVoiceInput);
  $('#newChatBtn')?.addEventListener('click', startNewChat);
  $('#ttsToggleBtn')?.addEventListener('click', () => {
    autoSpeakEnabled = !autoSpeakEnabled;
    $('#ttsToggleBtn').setAttribute('aria-pressed', String(autoSpeakEnabled));
    if (!autoSpeakEnabled) stopSpeaking();
    showToast(autoSpeakEnabled ? t('ttsOn') : t('ttsOff'));
  });

  $$('.suggestion').forEach(btn => btn.addEventListener('click', () => {
    const key = btn.dataset.prompt;
    const prompts = {
      dehydration: { en: 'How can I prevent dehydration?', hi: 'गर्मी में पानी की कमी से कैसे बचें?' },
      hygiene: { en: 'How should I wash my hands properly?', hi: 'हाथों को सही तरीके से कैसे धोएँ?' },
      stress: { en: 'How can I manage everyday stress calmly?', hi: 'रोज़मर्रा के तनाव को शांत तरीके से कैसे कम करें?' },
      fever: { en: 'What are general fever care and warning signs?', hi: 'बुखार की सामान्य देखभाल और चेतावनी संकेत क्या हैं?' }
    };
    if (prompts[key]) sendChatMessage(prompts[key][currentLanguage]);
  }));

  // AI Settings Modal triggers
  $('#openAiSettingsBtn')?.addEventListener('click', openAiSettingsModal);
  $('#aiEngineStatusBtn')?.addEventListener('click', openAiSettingsModal);
  $('#sideConfigureApiBtn')?.addEventListener('click', openAiSettingsModal);
  $('#closeAiSettingsModal')?.addEventListener('click', closeAiSettingsModal);
  $('#aiSettingsModal')?.addEventListener('click', event => {
    if (event.target === $('#aiSettingsModal')) closeAiSettingsModal();
  });
  $('#aiProviderSelect')?.addEventListener('change', event => {
    const provider = event.target.value;
    syncAiModalFields(provider);
    const defaults = window.HealthSakhiAI.PROVIDER_DEFAULTS[provider] || {};
    if (provider !== 'local') {
      if (!$('#aiModelInput').value) $('#aiModelInput').value = defaults.model || '';
      if (!$('#aiEndpointInput').value) $('#aiEndpointInput').value = defaults.endpoint || '';
    }
  });
  $('#toggleKeyVisBtn')?.addEventListener('click', () => {
    const input = $('#aiApiKeyInput');
    if (input) input.type = input.type === 'password' ? 'text' : 'password';
  });
  $('#testAiConnBtn')?.addEventListener('click', async () => {
    const statusBox = $('#aiTestStatus');
    if (!statusBox) return;
    statusBox.hidden = false;
    statusBox.className = 'ai-test-status';
    statusBox.textContent = t('testingConn');
    try {
      const res = await window.HealthSakhiAI.testConnection({
        provider: $('#aiProviderSelect').value,
        apiKey: $('#aiApiKeyInput').value.trim(),
        model: $('#aiModelInput').value.trim(),
        endpoint: $('#aiEndpointInput').value.trim()
      });
      statusBox.className = `ai-test-status ${res.ok ? 'ok' : 'err'}`;
      statusBox.textContent = res.message;
    } catch (err) {
      statusBox.className = 'ai-test-status err';
      statusBox.textContent = err?.message || 'Connection check failed.';
    }
  });
  $('#resetAiBtn')?.addEventListener('click', () => {
    window.HealthSakhiAI.resetConfig();
    updateAiStatusBadge();
    closeAiSettingsModal();
    showToast(t('aiResetLocal'));
  });
  $('#aiSettingsForm')?.addEventListener('submit', event => {
    event.preventDefault();
    const provider = $('#aiProviderSelect').value;
    window.HealthSakhiAI.saveConfig({
      provider,
      apiKey: provider === 'local' ? '' : $('#aiApiKeyInput').value.trim(),
      model: provider === 'local' ? '' : $('#aiModelInput').value.trim(),
      endpoint: provider === 'local' ? '' : $('#aiEndpointInput').value.trim(),
      stream: $('#aiStreamCheck').checked
    });
    updateAiStatusBadge();
    closeAiSettingsModal();
    showToast(t('aiSettingsSaved'));
  });

  // Health Library & Topic Modal
  $$('.filter-pill').forEach(pill => pill.addEventListener('click', () => {
    activeLibraryFilter = pill.dataset.filter || 'all';
    $$('.filter-pill').forEach(p => p.classList.toggle('active', p === pill));
    filterLibraryTopics();
  }));
  $('#librarySearch')?.addEventListener('input', filterLibraryTopics);
  $$('.topic-open').forEach(btn => btn.addEventListener('click', () => openTopic(btn.dataset.topic)));
  $('#closeTopicModal')?.addEventListener('click', closeTopicModal);
  $('#topicModal')?.addEventListener('click', event => {
    if (event.target === $('#topicModal')) closeTopicModal();
  });
  $('#modalAskAiBtn')?.addEventListener('click', () => {
    const topic = activeTopicModalKey;
    const data = topic ? topicDetails[topic] : null;
    closeTopicModal();
    navigate('assistant');
    if (data && data.prompt) {
      sendChatMessage(data.prompt[currentLanguage] || data.prompt.en);
    }
  });

  // Escape key closes modals / mobile drawer
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      closeTopicModal();
      closeAiSettingsModal();
      setSidebarOpen(false);
    }
  });

  // Reminders form & list
  $('#reminderForm')?.addEventListener('submit', event => {
    event.preventDefault();
    const name = $('#medicineName').value.trim();
    const note = $('#medicineNote').value.trim();
    const time = $('#reminderTime').value;
    const repeat = $('#reminderRepeat')?.value || 'daily';
    if (!name || !time) return;

    const items = getReminders();
    items.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
      name,
      note,
      time,
      repeat,
      doneOn: null,
      alertedOn: null
    });
    saveReminders(items);
    event.target.reset();
    renderReminders();
    showToast(t('saved'));
  });

  $('#reminderList')?.addEventListener('click', event => {
    const itemEl = event.target.closest('.reminder-item');
    if (!itemEl) return;
    const id = itemEl.dataset.id;
    let items = getReminders();
    const today = dateKey();

    if (event.target.closest('.delete-reminder')) {
      items = items.filter(item => item.id !== id);
      saveReminders(items);
      renderReminders();
      showToast(t('deleted'));
    } else if (event.target.closest('.done-reminder')) {
      let markedDone = false;
      items = items.map(item => {
        if (item.id !== id) return item;
        const isCurrentlyDone = item.doneOn === today || (item.repeat === 'once' && Boolean(item.doneOn));
        markedDone = !isCurrentlyDone;
        return { ...item, doneOn: isCurrentlyDone ? null : today };
      });
      saveReminders(items);
      renderReminders();
      showToast(markedDone ? t('done') : t('undone'));
    }
  });

  $('#enableNotifications')?.addEventListener('click', async () => {
    if (!('Notification' in window)) {
      showToast(t('permissionDenied'));
      return;
    }
    const result = await Notification.requestPermission();
    showToast(result === 'granted' ? t('permissionGranted') : t('permissionDenied'));
  });

  // Initial state
  if ($('#introScreen') && !$('#introScreen').hidden) {
    document.body.classList.add('intro-active');
  }
  applyTranslations();
  updateDate();
  renderHabits();
  renderReminders();
  checkReminders();
  setInterval(checkReminders, 15000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkReminders();
  });
})();
