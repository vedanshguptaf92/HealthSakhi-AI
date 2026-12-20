(() => {
  'use strict';

  const STORAGE_KEY = 'healthsakhi.reminders.v1';
  const LANG_KEY = 'healthsakhi.language.v1';
  const HABITS_KEY = 'healthsakhi.habits.v1';
  const CHAT_KEY = 'healthsakhi.chat.v1';
  const NEARBY_CACHE_KEY = 'healthsakhi.nearby_hospitals.v1';

  let currentLanguage = localStorage.getItem(LANG_KEY) || 'en';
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

  // Topic Explainer Player state
  let explainerSceneIdx = 0;
  let explainerPlaying = true;
  let explainerTimer = null;
  let explainerSpeaking = false;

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
    pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>',
    playSmall: '<svg class="icon icon-xs" viewBox="0 0 24 24" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
    pauseSmall: '<svg class="icon icon-xs" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>',
    pin: '<svg class="icon icon-xs" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    directions: '<svg class="icon icon-xs" viewBox="0 0 24 24" aria-hidden="true"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>',
    map: '<svg class="icon icon-xs" viewBox="0 0 24 24" aria-hidden="true"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>'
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
      navReception: 'Reception Backend',
      navNotifier: 'WhatsApp Notifier',
      navPatientDesk: 'Care Desk & Nurse',
      backendBtnLabel: 'Backend',
      switchLoginBtn: 'Switch Login',
      authTabPatient: 'Patient Login',
      authTabAdmin: 'Administrative Login',
      patientLoginHeading: 'Patient Care Portal',
      patientLoginSub: 'Book doctor appointments, call nurse, raise inquiries & view alerts.',
      patientIdPhoneLabel: 'Patient ID or Phone Number',
      patientPinLabel: 'Access PIN',
      patientSignInBtn: 'Enter Patient Portal',
      quickDemoLabel: 'Quick demo:',
      newPatientRegister: 'New Patient? Register',
      registerPatientHeading: 'New Patient Registration',
      registerPatientSub: 'Creates your patient profile & signs you in immediately.',
      fullNameLabel: 'Full Name',
      ageLabel: 'Age',
      phoneLabel: 'Phone Number',
      whatsappLabel: 'WhatsApp Number',
      createPinLabel: 'Create PIN',
      illsReasonLabel: 'Health Concern / Symptoms',
      backToLogin: 'Back',
      registerAndEnterBtn: 'Register & Enter',
      adminLoginHeading: 'Reception & Hospital Administration',
      adminLoginSub: 'Manage patient records, illnesses, beds/rooms, doctor appointments & 1-click WhatsApp alerts.',
      staffUserLabel: 'Staff Username',
      staffPassLabel: 'Password / Access PIN',
      adminSignInBtn: 'Enter Receptionist Backend',
      demoCredentialsLabel: 'Demo access:',
      callNurseBtn: 'Call Nurse Now',
      bookAppointmentBtn: 'Book Doctor Appointment',
      raiseInquiryBtn: 'Raise Inquiry',
      callDeskDirect: 'Call Desk (+91-82995-29290)',
      adminQuickAddPatient: 'Record Patient & Ills',
      adminQuickBeds: 'Bed & Room Matrix',
      adminQuickApts: 'Doctor Appointments',
      adminQuickNotify: '1-Click WhatsApp Notifier',
      introStatRoleVal: '2 Portals',
      introStatRoleLabel: 'Patient & Admin',
      introStatNotifyVal: 'Zero-Click',
      introStatNotifyLabel: 'WhatsApp Alerts',
      recEyebrow: 'RECEPTIONIST & WARD BACKEND',
      recTitle: 'Patient, Bed & <em>Appointment Desk.</em>',
      recLead: 'Record patient details, illnesses, bed & room allocation, manage doctor appointments, and handle live patient inquiries and nurse calls.',
      openNotifierHub: 'Notifier Hub',
      recTabPatients: 'Patients & Illnesses',
      recTabBeds: 'Beds & Rooms',
      recTabAppointments: 'Doctor Appointments',
      recTabQueue: 'Inquiries & Nurse Calls',
      patientRecordKicker: 'PATIENT RECORD',
      addPatientHeading: 'Register / Update Patient',
      newEntryBtn: 'New',
      ageGenderLabel: 'Age',
      genderLabel: 'Gender',
      bloodGroupLabel: 'Blood Group',
      portalPinLabel: 'Patient Login PIN',
      admissionStatusLabel: 'Care Type',
      illsDiagnosisLabel: 'Illness / Chief Complaint',
      clinicalNotesLabel: 'Doctor / Ward Notes',
      medicinesScheduleLabel: 'Medicine Schedule / Allergies',
      assignedDoctorLabel: 'Assigned Doctor',
      assignBedRoomLabel: 'Assign Bed / Room',
      savePatientBtn: 'Save Patient Record',
      addBedBtn: '+ Add Bed',
      scheduleAppointmentKicker: 'SCHEDULE APPOINTMENT',
      bookAptAdminHeading: 'Book Doctor Appointment',
      selectPatientLabel: 'Select Patient',
      selectDoctorLabel: 'Select Doctor',
      dateLabel: 'Date',
      timeLabel: 'Time',
      reasonLabel: 'Visit Reason / Checkup Type',
      createAppointmentBtn: 'Confirm & Schedule',
      doctorsOnDutyKicker: 'DOCTORS ON DUTY',
      nurseCallQueueKicker: 'WARD ASSISTANCE',
      nurseCallQueueTitle: 'Live Nurse Call Requests',
      inquiryQueueKicker: 'PATIENT QUERIES',
      inquiryQueueTitle: 'Patient Inquiries & Replies',
      notifierEyebrow: 'ZERO-CLICK WHATSAPP DISPATCH',
      notifierTitle: 'Instant WhatsApp <em>Notifier & Scheduler.</em>',
      notifierLead: 'Select a patient and notification type to send instant background WhatsApp alerts or schedule timed reminders without external links.',
      composeAlertKicker: 'SEND INSTANT WHATSAPP ALERT',
      composeAlertTitle: 'Background WhatsApp Notifier',
      channelLabel: 'Delivery Mode',
      alertTitleLabel: 'Alert Subject',
      alertMessageLabel: 'Message (editable)',
      voiceCallOption: 'Also place automated Voice Call readout (when Twilio/Exotel backend is active)',
      notifyNowBtn: 'Send Instant WhatsApp Alert',
      bridgeCallPatientBtn: 'Call via Desk Bridge',
      oneClickMatrixKicker: 'INSTANT 1-CLICK TRIGGERS',
      oneClickMatrixTitle: 'Just Click to Notify Patients',
      notifyLogKicker: 'DISPATCH HISTORY',
      notifyLogTitle: 'Notification Log',
      patientDeskEyebrow: 'PATIENT CARE & WARD DESK',
      patientDeskTitle: 'Appointments, Nurse Call & <em>Inquiries.</em>',
      patientDeskLead: 'View your room & care plan, call a nurse to your bedside, book a doctor appointment, or send an inquiry directly to reception.',
      callNurseKicker: 'BEDSIDE & WARD HELP',
      callNurseHeading: 'Call Nurse',
      callWardDesk: 'Call Desk',
      nurseNoteLabel: 'Optional note for nurse',
      sendNurseReqBtn: 'Request',
      myNurseRequests: 'Recent Nurse Calls',
      takeAptKicker: 'CONSULTATION',
      takeAptHeading: 'Take Doctor Appointment',
      chooseDoctorLabel: 'Choose Doctor & Department',
      preferredDateLabel: 'Preferred Date',
      preferredTimeLabel: 'Preferred Time',
      symptomsReasonLabel: 'Symptoms / Reason for Visit',
      requestAppointmentBtn: 'Request Appointment',
      myAppointmentsHeading: 'My Appointments',
      raiseInquiryKicker: 'HELP DESK',
      raiseInquiryHeading: 'Raise an Inquiry',
      inquiryCategoryLabel: 'Category',
      inquirySubjectLabel: 'Subject',
      inquiryMessageLabel: 'Message to Reception',
      submitInquiryBtn: 'Submit Inquiry',
      myInquiriesHeading: 'My Inquiries & Replies',
      patientAlertsKicker: 'WHATSAPP & IN-APP ALERTS',
      patientAlertsHeading: 'Notifications Sent to You',
      quickNotifyKicker: '1-CLICK WHATSAPP NOTIFIER',
      cancelBtn: 'Cancel',
      sendNotifyNowBtn: 'Send WhatsApp Alert',
      backendModalKicker: 'SERVER & WHATSAPP CONNECTOR',
      backendModalHeading: 'Notifier & Reception Server',
      backendModalIntro: 'Connect <code>server/notifier.mjs</code> (port <code>3001</code>) for zero-click background WhatsApp alerts &amp; scheduled reminders, or run <code>server/reception-backend.mjs</code> for multi-device reception sync.',
      backendModeLabel: 'Storage & Dispatch Mode',
      backendUrlLabel: 'Backend Server URL',
      deskPhoneLabel: 'Reception Desk Phone Number',
      introGuidePatientTitle: 'Patient Portal',
      introGuidePatientDesc: 'Call nurse to bedside, book doctor appointments, raise inquiries & track alerts.',
      introGuideAdminTitle: 'Administrative Reception',
      introGuideAdminDesc: 'Record patients & illnesses, assign beds/rooms & send 1-click background WhatsApp alerts.',
      wfStep1: 'Record Patient & Illness',
      wfStep2: 'Assign Bed & Doctor',
      wfStep3: '1-Click WhatsApp Notify',
      nfStep1: 'Pick Patient',
      nfStep2: 'Choose Medicine / Checkup / Appointment / Discharge',
      nfStep3: 'Send Instant WhatsApp or Schedule Reminder',
      morePatientDetailsToggle: 'More details (WhatsApp, PIN, Medicines, Notes)',
      addBedToggle: '+ Add New Bed / Room',
      deskTabNurse: 'Call Nurse',
      deskTabAppointment: 'Doctor Appointment',
      deskTabInquiry: 'Raise Inquiry',
      deskTabAlerts: 'My Alerts',
      triageCardTitle: 'Urgent Red-Flag Alert — Seek Immediate Care',
      triageCardSub: 'Do not wait for chat guidance if someone has chest pain, trouble breathing, heavy bleeding, or is unresponsive.',
      triageCall112: 'Call 112',
      triageCallManas: 'Tele-MANAS 14416',
      offlineFailoverLabel: 'Offline Engine Active',
      fillSamplePatient: 'Fill Sample Patient',
      fillAdminDemo: 'Fill Admin Demo',
      fillReceptionDemo: 'Fill Reception Demo',
      alertsBellLabel: 'Alerts',
      inAppAlertsTitle: 'In-App Notifications',
      markAllReadBtn: 'Mark all read',
      openAllAlertsBtn: 'Open Full Alerts Tab',
      seedDemoWardBtn: 'Load Sample Hospital Data',
      resetDemoWardBtn: 'Reset',
      livePreviewKicker: 'LIVE BILINGUAL WHATSAPP PREVIEW',
      livePreviewTitle: 'WhatsApp Message Preview',
      explainerPlay: 'Play',
      explainerPause: 'Pause',
      explainerStopVoice: 'Stop',
      explainerSceneWord: 'Scene',
      introEmergencyBtn: 'Emergency & Hospitals',
      adminQuickAlexa: 'Ask Alexa (Patients)',
      alexaSetupBtnLabel: 'Alexa Echo Setup',
      alexaDeskKicker: 'Alexa Voice Desk',
      alexaDeskTitle: 'Ask Alexa how many patients you have right now',
      alexaSpeakBtn: 'Speak to Alexa',
      alexaWakeBtn: 'Say "Alexa" Wake Mode',
      alexaConnectEchoBtn: 'Connect Real Echo',
      alexaAskSubmitBtn: 'Ask Alexa',
      alexaReplayVoice: 'Speak Reply',
      alexaModalKicker: 'Amazon Alexa Custom Skill',
      alexaModalHeading: 'Connect Your Echo or Alexa App',
      alexaModalIntro: 'This browser panel already responds to voice and "Alexa" wake-word queries locally or via your backend. To link a physical Echo speaker, expose your Node server over HTTPS and import the ready JSON models.',
      triageNearbyHospitals: 'Nearby Hospitals',
      nearbyHospitalsKicker: 'NEAREST CARE FACILITIES',
      nearbyHospitalsTitle: 'Nearby Hospitals &amp; Emergency Care',
      nearbyHospitalsLead: 'Allow location access or search your city/area to see hospitals near you with distance, phone numbers, and directions.',
      call108Ambulance: '108 Ambulance',
      openGoogleMaps: 'Open Maps',
      useMyLocationBtn: 'Use My Location',
      hospitalSearchPlaceholder: 'City, area or PIN code (e.g. Lucknow, 226001)…',
      searchLocationBtn: 'Search',
      radiusLabel: 'Radius',
      hospitalFilterAll: 'All Facilities',
      hospitalFilterHospitals: 'Hospitals',
      hospitalFilterEmergency: '24x7 / Emergency',
      hospitalFilterClinics: 'Clinics',
      showMapBtn: 'Show Map',
      hideMapBtn: 'Hide Map',
      openDirectionsBtn: 'Directions',
      liveMapTitle: 'Live Hospital Map',
      liveTrackBtn: 'Live Track',
      liveTrackActive: 'Tracking Live',
      fitMapBtn: 'Fit All',
      legendYou: 'You',
      legendEmergency: 'Emergency',
      legendHospital: 'Hospital',
      legendClinic: 'Clinic',
      mapWaitingHint: 'Tap "Use My Location" or search your city to pin nearby hospitals on this live map.',
      youAreHere: 'Your Live Location',
      liveTrackingOn: 'Live GPS tracking started — map updates as you move.',
      liveTrackingOff: 'Live GPS tracking paused.',
      nearLocationPrefix: 'Showing care facilities near',
      locatingGps: 'Detecting your current location…',
      searchingArea: 'Searching nearby hospitals in this area…',
      nearbyLoadedCount: 'found within',
      nearbyAutoExpanded: 'Expanded search radius automatically to find nearest hospitals.',
      nearbyOfflineCache: 'Showing last saved hospital results (offline fallback).',
      nearbyGeoDenied: 'Location permission is off — enter your city, area or PIN code above, or open Google Maps.',
      nearbyGeoUnsupported: 'Location detection is unavailable here — please search your city or PIN code.',
      nearbyGeoUnavailable: 'Could not auto-detect GPS location — enter your city, area or PIN code above.',
      nearbyPlaceNotFound: 'Could not find that city or PIN code. Try a nearby landmark or district name.',
      nearbyLookupError: 'Could not load live map results right now. Call 112 / 108 or open Google Maps directly.',
      nearbyPromptTitle: 'Find hospitals near you right away',
      nearbyPromptText: 'Tap "Use My Location" or enter your city / PIN code above to list nearby hospitals with distance, phone numbers, and directions.',
      nearbyNoMatchFilter: 'No facilities match this filter in the current radius.',
      expandRadiusBtn: 'Expand to 20 km',
      hospitalBadgeHospital: 'Hospital',
      hospitalBadgeEmergency: 'Emergency',
      hospitalBadgeClinic: 'Clinic',
      hospitalBadgeGovt: 'Govt',
      hospitalBadge24x7: '24x7',
      hospitalCallBtn: 'Call',
      hospitalDirectionsBtn: 'Directions',
      hospitalMapBtn: 'Map',
      hospitalAddressFallback: 'Exact pin available on map',
      hospitalEnterQuery: 'Please enter a city, area, or PIN code.',
      kmUnit: 'km',
      mUnit: 'm'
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
      navReception: 'रिसेप्शन बैकएंड',
      navNotifier: 'व्हाट्सएप नोटिफ़ायर',
      navPatientDesk: 'देखभाल डेस्क और नर्स',
      backendBtnLabel: 'बैकएंड',
      switchLoginBtn: 'लॉगिन बदलें',
      authTabPatient: 'मरीज़ लॉगिन',
      authTabAdmin: 'प्रशासनिक लॉगिन',
      patientLoginHeading: 'मरीज़ देखभाल पोर्टल',
      patientLoginSub: 'डॉक्टर अपॉइंटमेंट बुक करें, नर्स को बुलाएँ, पूछताछ भेजें और अलर्ट देखें।',
      patientIdPhoneLabel: 'मरीज़ आईडी या फोन नंबर',
      patientPinLabel: 'एक्सेस पिन',
      patientSignInBtn: 'मरीज़ पोर्टल खोलें',
      quickDemoLabel: 'त्वरित डेमो:',
      newPatientRegister: 'नया मरीज़? रजिस्टर करें',
      registerPatientHeading: 'नया मरीज़ पंजीकरण',
      registerPatientSub: 'आपकी प्रोफ़ाइल बनाकर तुरंत पोर्टल में प्रवेश देता है।',
      fullNameLabel: 'पूरा नाम',
      ageLabel: 'उम्र',
      phoneLabel: 'फोन नंबर',
      whatsappLabel: 'व्हाट्सएप नंबर',
      createPinLabel: 'पिन बनाएँ',
      illsReasonLabel: 'स्वास्थ्य समस्या / लक्षण',
      backToLogin: 'वापस',
      registerAndEnterBtn: 'रजिस्टर करें और प्रवेश करें',
      adminLoginHeading: 'रिसेप्शन और अस्पताल प्रशासन',
      adminLoginSub: 'मरीज़ रिकॉर्ड, बीमारी, बेड/रूम, डॉक्टर अपॉइंटमेंट और 1-क्लिक व्हाट्सएप अलर्ट प्रबंधित करें।',
      staffUserLabel: 'स्टाफ यूज़रनेम',
      staffPassLabel: 'पासवर्ड / एक्सेस पिन',
      adminSignInBtn: 'रिसेप्शन बैकएंड खोलें',
      demoCredentialsLabel: 'डेमो लॉगिन:',
      callNurseBtn: 'अभी नर्स को बुलाएँ',
      bookAppointmentBtn: 'डॉक्टर अपॉइंटमेंट बुक करें',
      raiseInquiryBtn: 'पूछताछ दर्ज करें',
      callDeskDirect: 'डेस्क कॉल (+91-82995-29290)',
      adminQuickAddPatient: 'मरीज़ और बीमारी दर्ज करें',
      adminQuickBeds: 'बेड और रूम मैट्रिक्स',
      adminQuickApts: 'डॉक्टर अपॉइंटमेंट',
      adminQuickNotify: '1-क्लिक व्हाट्सएप अलर्ट',
      introStatRoleVal: '2 पोर्टल',
      introStatRoleLabel: 'मरीज़ व प्रशासन',
      introStatNotifyVal: 'Zero-Click',
      introStatNotifyLabel: 'व्हाट्सएप अलर्ट',
      recEyebrow: 'रिसेप्शन और वार्ड बैकएंड',
      recTitle: 'मरीज़, बेड और <em>अपॉइंटमेंट डेस्क।</em>',
      recLead: 'मरीज़ का विवरण, बीमारी, बेड व रूम आवंटन दर्ज करें, डॉक्टर अपॉइंटमेंट प्रबंधित करें और पूछताछ व नर्स कॉल संभालें।',
      openNotifierHub: 'नोटिफ़ायर हब',
      recTabPatients: 'मरीज़ और बीमारी',
      recTabBeds: 'बेड और रूम',
      recTabAppointments: 'डॉक्टर अपॉइंटमेंट',
      recTabQueue: 'पूछताछ और नर्स कॉल',
      patientRecordKicker: 'मरीज़ रिकॉर्ड',
      addPatientHeading: 'मरीज़ दर्ज / अपडेट करें',
      newEntryBtn: 'नया',
      ageGenderLabel: 'उम्र',
      genderLabel: 'लिंग',
      bloodGroupLabel: 'ब्लड ग्रुप',
      portalPinLabel: 'मरीज़ लॉगिन पिन',
      admissionStatusLabel: 'देखभाल प्रकार',
      illsDiagnosisLabel: 'बीमारी / मुख्य समस्या',
      clinicalNotesLabel: 'डॉक्टर / वार्ड नोट्स',
      medicinesScheduleLabel: 'दवा शेड्यूल / एलर्जी',
      assignedDoctorLabel: 'नियुक्त डॉक्टर',
      assignBedRoomLabel: 'बेड / रूम आवंटित करें',
      savePatientBtn: 'मरीज़ रिकॉर्ड सेव करें',
      addBedBtn: '+ बेड जोड़ें',
      scheduleAppointmentKicker: 'अपॉइंटमेंट शेड्यूल',
      bookAptAdminHeading: 'डॉक्टर अपॉइंटमेंट बुक करें',
      selectPatientLabel: 'मरीज़ चुनें',
      selectDoctorLabel: 'डॉक्टर चुनें',
      dateLabel: 'तारीख',
      timeLabel: 'समय',
      reasonLabel: 'जांच / परामर्श का कारण',
      createAppointmentBtn: 'पुष्टि करें व शेड्यूल करें',
      doctorsOnDutyKicker: 'ड्यूटी पर डॉक्टर',
      nurseCallQueueKicker: 'वार्ड सहायता',
      nurseCallQueueTitle: 'लाइव नर्स कॉल अनुरोध',
      inquiryQueueKicker: 'मरीज़ पूछताछ',
      inquiryQueueTitle: 'मरीज़ की पूछताछ और जवाब',
      notifierEyebrow: 'ज़ीरो-क्लिक व्हाट्सएप डिस्पैच',
      notifierTitle: 'तत्काल व्हाट्सएप <em>नोटिफ़ायर व शेड्यूलर।</em>',
      notifierLead: 'मरीज़ और सूचना का प्रकार चुनें और बिना किसी बाहरी लिंक के तुरंत व्हाट्सएप भेजें या रिमाइंडर शेड्यूल करें।',
      composeAlertKicker: 'तत्काल व्हाट्सएप अलर्ट भेजें',
      composeAlertTitle: 'बैकग्राउंड व्हाट्सएप नोटिफ़ायर',
      channelLabel: 'भेजने का माध्यम',
      alertTitleLabel: 'सूचना का विषय',
      alertMessageLabel: 'संदेश (संपादन योग्य)',
      voiceCallOption: 'स्वचालित वॉइस कॉल भी करें (जब Twilio/Exotel सर्वर सक्रिय हो)',
      notifyNowBtn: 'तुरंत व्हाट्सएप अलर्ट भेजें',
      bridgeCallPatientBtn: 'डेस्क ब्रिज से कॉल करें',
      oneClickMatrixKicker: 'त्वरित 1-क्लिक ट्रिगर',
      oneClickMatrixTitle: 'मरीज़ों को 1 क्लिक में सूचित करें',
      notifyLogKicker: 'भेजे गए अलर्ट',
      notifyLogTitle: 'नोटिफिकेशन लॉग',
      patientDeskEyebrow: 'मरीज़ देखभाल और वार्ड डेस्क',
      patientDeskTitle: 'अपॉइंटमेंट, नर्स कॉल और <em>पूछताछ।</em>',
      patientDeskLead: 'अपना रूम और देखभाल योजना देखें, बेड पर नर्स को बुलाएँ, डॉक्टर अपॉइंटमेंट लें या रिसेप्शन को पूछताछ भेजें।',
      callNurseKicker: 'बेडसाइड व वार्ड सहायता',
      callNurseHeading: 'नर्स को बुलाएँ',
      callWardDesk: 'डेस्क कॉल',
      nurseNoteLabel: 'नर्स के लिए संदेश (वैकल्पिक)',
      sendNurseReqBtn: 'अनुरोध भेजें',
      myNurseRequests: 'हाल की नर्स कॉल',
      takeAptKicker: 'परामर्श',
      takeAptHeading: 'डॉक्टर अपॉइंटमेंट लें',
      chooseDoctorLabel: 'डॉक्टर और विभाग चुनें',
      preferredDateLabel: 'पसंदीदा तारीख',
      preferredTimeLabel: 'पसंदीदा समय',
      symptomsReasonLabel: 'लक्षण / कारण',
      requestAppointmentBtn: 'अपॉइंटमेंट अनुरोध भेजें',
      myAppointmentsHeading: 'मेरे अपॉइंटमेंट',
      raiseInquiryKicker: 'सहायता डेस्क',
      raiseInquiryHeading: 'पूछताछ दर्ज करें',
      inquiryCategoryLabel: 'श्रेणी',
      inquirySubjectLabel: 'विषय',
      inquiryMessageLabel: 'रिसेप्शन के लिए संदेश',
      submitInquiryBtn: 'पूछताछ भेजें',
      myInquiriesHeading: 'मेरी पूछताछ और जवाब',
      patientAlertsKicker: 'व्हाट्सएप व इन-ऐप अलर्ट',
      patientAlertsHeading: 'आपको भेजी गई सूचनाएँ',
      quickNotifyKicker: '1-क्लिक व्हाट्सएप नोटिफ़ायर',
      cancelBtn: 'रद्द करें',
      sendNotifyNowBtn: 'व्हाट्सएप अलर्ट भेजें',
      backendModalKicker: 'सर्वर और व्हाट्सएप कनेक्टर',
      backendModalHeading: 'नोटिफ़ायर व रिसेप्शन सर्वर',
      backendModalIntro: 'बैकग्राउंड व्हाट्सएप अलर्ट व शेड्यूल्ड रिमाइंडर के लिए <code>server/notifier.mjs</code> (पोर्ट <code>3001</code>) चलाएँ, या रिसेप्शन सिंक के लिए <code>server/reception-backend.mjs</code> उपयोग करें।',
      backendModeLabel: 'स्टोरेज और डिस्पैच मोड',
      backendUrlLabel: 'बैकएंड सर्वर URL',
      deskPhoneLabel: 'रिसेप्शन डेस्क फोन नंबर',
      introGuidePatientTitle: 'मरीज़ पोर्टल',
      introGuidePatientDesc: 'बेड पर नर्स बुलाएँ, डॉक्टर अपॉइंटमेंट लें, पूछताछ भेजें व अलर्ट देखें।',
      introGuideAdminTitle: 'प्रशासनिक रिसेप्शन',
      introGuideAdminDesc: 'मरीज़ व बीमारी दर्ज करें, बेड/रूम दें और 1-क्लिक बैकग्राउंड व्हाट्सएप सूचना भेजें।',
      wfStep1: 'मरीज़ व बीमारी दर्ज करें',
      wfStep2: 'बेड व डॉक्टर चुनें',
      wfStep3: '1-क्लिक व्हाट्सएप अलर्ट',
      nfStep1: 'मरीज़ चुनें',
      nfStep2: 'दवा / चेकअप / अपॉइंटमेंट / डिस्चार्ज चुनें',
      nfStep3: 'तुरंत व्हाट्सएप भेजें या रिमाइंडर शेड्यूल करें',
      morePatientDetailsToggle: 'अतिरिक्त विवरण (व्हाट्सएप, पिन, दवा, नोट्स)',
      addBedToggle: '+ नया बेड / रूम जोड़ें',
      deskTabNurse: 'नर्स को बुलाएँ',
      deskTabAppointment: 'डॉक्टर अपॉइंटमेंट',
      deskTabInquiry: 'पूछताछ दर्ज करें',
      deskTabAlerts: 'मेरे अलर्ट',
      triageCardTitle: 'आपातकालीन चेतावनी — तुरंत चिकित्सा सहायता लें',
      triageCardSub: 'सीने में दर्द, साँस लेने में कठिनाई, भारी रक्तस्राव या बेहोशी होने पर चैट का इंतज़ार न करें।',
      triageCall112: '112 पर कॉल करें',
      triageCallManas: 'टेली-मानस 14416',
      offlineFailoverLabel: 'ऑफ़लाइन इंजन सक्रिय',
      fillSamplePatient: 'नमूना मरीज़ भरें',
      fillAdminDemo: 'एडमिन डेमो भरें',
      fillReceptionDemo: 'रिसेप्शन डेमो भरें',
      alertsBellLabel: 'अलर्ट',
      inAppAlertsTitle: 'इन-ऐप सूचनाएँ',
      markAllReadBtn: 'सभी पढ़ा हुआ चिह्नित करें',
      openAllAlertsBtn: 'सभी अलर्ट खोलें',
      seedDemoWardBtn: 'नमूना अस्पताल डेटा लोड करें',
      resetDemoWardBtn: 'रीसेट',
      livePreviewKicker: 'लाइव द्विभाषी व्हाट्सएप प्रीव्यू',
      livePreviewTitle: 'व्हाट्सएप संदेश प्रीव्यू',
      explainerPlay: 'चलाएँ',
      explainerPause: 'रोकें',
      explainerStopVoice: 'रोकें',
      explainerSceneWord: 'दृश्य',
      introEmergencyBtn: 'आपातकाल व नजदीकी अस्पताल',
      triageNearbyHospitals: 'नजदीकी अस्पताल',
      nearbyHospitalsKicker: 'नज़दीकी चिकित्सा केंद्र',
      nearbyHospitalsTitle: 'नजदीकी अस्पताल और आपातकालीन देखभाल',
      nearbyHospitalsLead: 'अपने पास के अस्पताल, दूरी, फोन नंबर और दिशा देखने के लिए लोकेशन अनुमति दें या अपना शहर/पिनकोड खोजें।',
      call108Ambulance: '108 एम्बुलेंस',
      openGoogleMaps: 'मैप्स खोलें',
      useMyLocationBtn: 'मेरी लोकेशन चुनें',
      hospitalSearchPlaceholder: 'शहर, क्षेत्र या पिनकोड लिखें (जैसे Lucknow, 226001)…',
      searchLocationBtn: 'खोजें',
      radiusLabel: 'दायरा',
      hospitalFilterAll: 'सभी केंद्र',
      hospitalFilterHospitals: 'अस्पताल',
      hospitalFilterEmergency: '24x7 / आपातकालीन',
      hospitalFilterClinics: 'क्लिनिक',
      showMapBtn: 'मैप देखें',
      hideMapBtn: 'मैप छुपाएँ',
      openDirectionsBtn: 'दिशा देखें',
      liveMapTitle: 'लाइव अस्पताल मैप',
      liveTrackBtn: 'लाइव ट्रैक',
      liveTrackActive: 'लाइव ट्रैकिंग चालू',
      fitMapBtn: 'सभी पिन देखें',
      legendYou: 'आप',
      legendEmergency: 'आपातकालीन',
      legendHospital: 'अस्पताल',
      legendClinic: 'क्लिनिक',
      mapWaitingHint: 'इस लाइव मैप पर नजदीकी अस्पताल देखने के लिए "मेरी लोकेशन चुनें" दबाएँ या शहर खोजें।',
      youAreHere: 'आपकी लाइव लोकेशन',
      liveTrackingOn: 'लाइव GPS ट्रैकिंग चालू हो गई — चलने पर मैप अपने-आप अपडेट होगा।',
      liveTrackingOff: 'लाइव GPS ट्रैकिंग रोक दी गई।',
      nearLocationPrefix: 'यहाँ के नज़दीकी चिकित्सा केंद्र:',
      locatingGps: 'आपकी वर्तमान लोकेशन पता लगाई जा रही है…',
      searchingArea: 'इस क्षेत्र में नज़दीकी अस्पताल खोजे जा रहे हैं…',
      nearbyLoadedCount: 'केंद्र मिले, दायरा:',
      nearbyAutoExpanded: 'नजदीकी अस्पताल खोजने के लिए दायरा स्वतः बढ़ाया गया।',
      adminQuickAlexa: 'एलेक्सा से पूछें (मरीज़)',
      alexaSetupBtnLabel: 'एलेक्सा इको सेटअप',
      alexaDeskKicker: 'एलेक्सा वॉइस डेस्क',
      alexaDeskTitle: 'एलेक्सा से पूछें अभी मेरे पास कितने पेशेंट हैं',
      alexaSpeakBtn: 'एलेक्सा से बोलें',
      alexaWakeBtn: '"Alexa" वेक मोड',
      alexaConnectEchoBtn: 'असली इको जोड़ें',
      alexaAskSubmitBtn: 'पूछें',
      alexaReplayVoice: 'जवाब सुनें',
      alexaModalKicker: 'अमेज़न एलेक्सा कस्टम स्किल',
      alexaModalHeading: 'अपना इको या एलेक्सा ऐप जोड़ें',
      alexaModalIntro: 'यह ब्राउज़र पैनल पहले से ही आपकी आवाज़ और "Alexa" वेक वर्ड पर काम करता है। अपने फिज़िकल इको स्पीकर को जोड़ने के लिए Node सर्वर को HTTPS पर चलाएं और तैयार JSON मॉडल इम्पोर्ट करें।',
      nearbyOfflineCache: 'ऑफ़लाइन उपयोग के लिए अंतिम सेव किए गए परिणाम दिख रहे हैं।',
      nearbyGeoDenied: 'लोकेशन की अनुमति बंद है — ऊपर अपना शहर/पिनकोड खोजें या सीधे गूगल मैप्स खोलें।',
      nearbyGeoUnsupported: 'इस ब्राउज़र में लोकेशन उपलब्ध नहीं है — कृपया शहर या पिनकोड से खोजें।',
      nearbyGeoUnavailable: 'GPS लोकेशन स्वतः नहीं मिल सकी — कृपया ऊपर अपना शहर, क्षेत्र या पिनकोड लिखें।',
      nearbyPlaceNotFound: 'यह शहर या पिनकोड नहीं मिला। कृपया नज़दीकी मुख्य स्थान या ज़िले का नाम लिखें।',
      nearbyLookupError: 'अभी लाइव अस्पताल सूची लोड नहीं हो सकी। आप 112 / 108 कॉल कर सकते हैं या गूगल मैप्स खोल सकते हैं।',
      nearbyPromptTitle: 'तुरंत अपने पास के अस्पताल खोजें',
      nearbyPromptText: 'दूरी, फोन नंबर और दिशा देखने के लिए "मेरी लोकेशन चुनें" दबाएँ या ऊपर शहर / पिनकोड डालें।',
      nearbyNoMatchFilter: 'इस दायरे में चुने हुए फ़िल्टर के अनुसार कोई केंद्र नहीं मिला।',
      expandRadiusBtn: '20 किमी तक खोजें',
      hospitalBadgeHospital: 'अस्पताल',
      hospitalBadgeEmergency: 'आपातकालीन',
      hospitalBadgeClinic: 'क्लिनिक',
      hospitalBadgeGovt: 'सरकारी',
      hospitalBadge24x7: '24x7',
      hospitalCallBtn: 'कॉल करें',
      hospitalDirectionsBtn: 'रास्ता',
      hospitalMapBtn: 'मैप',
      hospitalAddressFallback: 'मैप पर स्थान उपलब्ध',
      hospitalEnterQuery: 'कृपया शहर, क्षेत्र या पिनकोड दर्ज करें।',
      kmUnit: 'किमी',
      mUnit: 'मी'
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

  const TOPIC_ALIASES = {
    'hand-hygiene': 'hygiene',
    'balanced-nutrition': 'nutrition',
    'healthy-sleep': 'sleep',
    'everyday-movement': 'movement'
  };

  function resolveTopicKey(rawTopic) {
    return TOPIC_ALIASES[rawTopic] || rawTopic;
  }

  // 3-Scene Animated SVG Motion Explainers for all 6 Everyday Wellness topics (100% offline, zero external assets)
  const TOPIC_EXPLAINERS = {
    hydration: {
      bg: '#e6f3f5',
      accent: '#147688',
      scenes: [
        {
          en: 'Notice thirst early and keep clean drinking water within reach all day.',
          hi: 'प्यास को समय पर पहचानें और दिनभर साफ पीने का पानी पास रखें।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><circle class="exp-spin-slow" cx="130" cy="73" r="52" fill="none" stroke="#147688" stroke-opacity="0.24" stroke-width="2" stroke-dasharray="6 6"/><circle cx="130" cy="73" r="40" fill="#ffffff" fill-opacity="0.72"/><g class="exp-float-pulse"><path d="M130 34C130 34 102 65 102 85a28 28 0 0 0 56 0c0-20-28-51-28-51Z" fill="#147688" fill-opacity="0.22" stroke="#147688" stroke-width="3" stroke-linejoin="round"/><path d="M115 89c5-4 10-4 15 0s10 4 15 0" fill="none" stroke="#147688" stroke-width="2.6" stroke-linecap="round"/></g></svg>'
        },
        {
          en: 'Take steady sips during warm weather, travel, or physical activity.',
          hi: 'गर्मी, यात्रा या शारीरिक गतिविधि के दौरान थोड़ी-थोड़ी देर में पानी पिएँ।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><defs><clipPath id="expGlassClip"><path d="M98 32h64l-8 82a6 6 0 0 1-6 6h-36a6 6 0 0 1-6-6l-8-82Z"/></clipPath></defs><g clip-path="url(#expGlassClip)"><rect class="exp-wave-fill" x="92" y="64" width="76" height="62" fill="#147688" fill-opacity="0.28"/><path class="exp-wave-fill" d="M92 68q18-8 38 0t38 0v54H92Z" fill="#147688" fill-opacity="0.5"/></g><path d="M98 32h64l-8 82a6 6 0 0 1-6 6h-36a6 6 0 0 1-6-6l-8-82Z" fill="none" stroke="#147688" stroke-width="3" stroke-linejoin="round"/><circle class="exp-float-pulse" cx="182" cy="46" r="11" fill="#ffffff" stroke="#147688" stroke-width="2.2"/><path class="exp-float-pulse" d="M182 40v12M176 46h12" stroke="#147688" stroke-width="2.2" stroke-linecap="round"/></svg>'
        },
        {
          en: 'Seek urgent care for dizziness, fainting, or inability to keep fluids down.',
          hi: 'चक्कर, बेहोशी या पानी न पी पाने पर तुरंत चिकित्सा सहायता लें।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><g class="exp-spin-slow"><circle cx="94" cy="52" r="14" fill="#ffffff" stroke="#147688" stroke-width="2.6"/><path d="M94 28v6M94 70v6M70 52h6M112 52h6M77 35l4 4M107 65l4 4M111 35l-4 4M81 65l-4 4" stroke="#147688" stroke-width="2.2" stroke-linecap="round"/></g><g class="exp-float-pulse"><path d="M150 38l28 10v22c0 18-11 32-28 38-17-6-28-20-28-38V48l28-10Z" fill="#ffffff" stroke="#147688" stroke-width="3" stroke-linejoin="round"/><path d="M150 56v20M150 84h.01" stroke="#147688" stroke-width="3.2" stroke-linecap="round"/></g></svg>'
        }
      ]
    },
    hygiene: {
      bg: '#e9f4ea',
      accent: '#2e7d47',
      scenes: [
        {
          en: 'Wash hands before meals, after toilet use, and after coughing or sneezing.',
          hi: 'खाने से पहले, शौचालय के बाद और खाँसने-छींकने के बाद हाथ जरूर धोएँ।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><circle class="exp-spin-slow" cx="130" cy="73" r="50" fill="none" stroke="#2e7d47" stroke-opacity="0.25" stroke-width="2" stroke-dasharray="5 7"/><g class="exp-float-pulse"><path d="M130 30l30 11v23c0 21-13 37-30 44-17-7-30-23-30-44V41l30-11Z" fill="#ffffff" stroke="#2e7d47" stroke-width="3" stroke-linejoin="round"/><path d="m118 71 8 8 16-16" fill="none" stroke="#2e7d47" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></g></svg>'
        },
        {
          en: 'Lather soap across palms, backs of hands, between fingers, and around nails.',
          hi: 'साबुन से हथेलियों, उँगलियों के बीच और नाखूनों के आसपास अच्छी तरह झाग बनाएँ।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><g class="exp-float-pulse"><rect x="88" y="64" width="84" height="44" rx="20" fill="#ffffff" stroke="#2e7d47" stroke-width="3"/><path d="M106 86h48" stroke="#2e7d47" stroke-opacity="0.35" stroke-width="3" stroke-linecap="round"/></g><circle class="exp-float-pulse" cx="104" cy="46" r="12" fill="#ffffff" stroke="#2e7d47" stroke-width="2.4"/><circle class="exp-wave-fill" cx="132" cy="36" r="15" fill="#2e7d47" fill-opacity="0.18" stroke="#2e7d47" stroke-width="2.4"/><circle class="exp-float-pulse" cx="158" cy="48" r="10" fill="#ffffff" stroke="#2e7d47" stroke-width="2.4"/></svg>'
        },
        {
          en: 'Rinse thoroughly under clean running water and dry with a clean towel.',
          hi: 'साफ बहते पानी से हाथ अच्छी तरह धोएँ और स्वच्छ तौलिए से सुखाएँ।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><path d="M84 40h66a14 14 0 0 1 14 14v8" fill="none" stroke="#2e7d47" stroke-width="4" stroke-linecap="round"/><path class="exp-wave-fill" d="M164 68c0 0-12 15-12 24a12 12 0 0 0 24 0c0-9-12-24-12-24Z" fill="#2e7d47" fill-opacity="0.28" stroke="#2e7d47" stroke-width="2.8"/><path class="exp-wave-fill" d="M76 114q24-9 48 0t48 0t48 0" fill="none" stroke="#2e7d47" stroke-width="3" stroke-linecap="round"/></svg>'
        }
      ]
    },
    nutrition: {
      bg: '#fdf0e6',
      accent: '#c86d2d',
      scenes: [
        {
          en: 'Fill half your plate with colourful vegetables and seasonal fruits.',
          hi: 'अपनी थाली का आधा हिस्सा रंग-बिरंगी सब्ज़ियों और मौसमी फलों से भरें।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><circle class="exp-spin-slow" cx="130" cy="73" r="52" fill="none" stroke="#c86d2d" stroke-opacity="0.26" stroke-width="2" stroke-dasharray="6 6"/><circle cx="130" cy="73" r="42" fill="#ffffff" stroke="#c86d2d" stroke-width="3"/><path d="M130 31v84M130 73h42" stroke="#c86d2d" stroke-width="2.4" stroke-linecap="round"/><g class="exp-float-pulse"><circle cx="110" cy="72" r="12" fill="#c86d2d" fill-opacity="0.22"/><circle cx="148" cy="56" r="9" fill="#c86d2d" fill-opacity="0.34"/></g></svg>'
        },
        {
          en: 'Pair whole grains with protein sources like pulses, beans, dairy, or nuts.',
          hi: 'साबुत अनाज के साथ दाल, फलियाँ, दूध या मेवे जैसे प्रोटीन स्रोत शामिल करें।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><g class="exp-float-pulse"><path d="M84 74h92a46 46 0 0 1-92 0Z" fill="#ffffff" stroke="#c86d2d" stroke-width="3" stroke-linejoin="round"/><path d="M108 118h44" stroke="#c86d2d" stroke-width="3" stroke-linecap="round"/><circle cx="112" cy="58" r="10" fill="#c86d2d" fill-opacity="0.25" stroke="#c86d2d" stroke-width="2.4"/><circle cx="134" cy="52" r="12" fill="#c86d2d" fill-opacity="0.18" stroke="#c86d2d" stroke-width="2.4"/><circle cx="152" cy="60" r="8" fill="#c86d2d" fill-opacity="0.3" stroke="#c86d2d" stroke-width="2.4"/></g></svg>'
        },
        {
          en: 'Keep regular meal times and pair food with safe drinking water.',
          hi: 'भोजन का समय नियमित रखें और साथ में सुरक्षित पीने का पानी पिएँ।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><g class="exp-float-pulse"><circle cx="104" cy="74" r="30" fill="#ffffff" stroke="#c86d2d" stroke-width="3"/><path d="M104 58v16l11 7" fill="none" stroke="#c86d2d" stroke-width="3" stroke-linecap="round"/></g><g class="exp-wave-fill"><rect x="150" y="48" width="38" height="52" rx="8" fill="#ffffff" stroke="#c86d2d" stroke-width="3"/><rect x="155" y="72" width="28" height="23" rx="4" fill="#c86d2d" fill-opacity="0.32"/></g></svg>'
        }
      ]
    },
    vaccination: {
      bg: '#eaeff9',
      accent: '#3b66b5',
      scenes: [
        {
          en: 'Vaccines help train your body to build targeted protection against infections.',
          hi: 'टीके शरीर को विशिष्ट संक्रमणों से सुरक्षा बनाने में मदद करते हैं।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><circle class="exp-spin-slow" cx="130" cy="73" r="52" fill="none" stroke="#3b66b5" stroke-opacity="0.25" stroke-width="2.2" stroke-dasharray="7 6"/><g class="exp-float-pulse"><path d="M130 30l32 12v25c0 22-14 38-32 45-18-7-32-23-32-45V42l32-12Z" fill="#ffffff" stroke="#3b66b5" stroke-width="3" stroke-linejoin="round"/><path d="M130 56v26M117 69h26" stroke="#3b66b5" stroke-width="3.2" stroke-linecap="round"/></g></svg>'
        },
        {
          en: 'Keep your family immunization card and dates organized in one safe place.',
          hi: 'अपना और परिवार का टीकाकरण कार्ड व तारीखें एक सुरक्षित स्थान पर रखें।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><g class="exp-float-pulse"><rect x="78" y="38" width="104" height="72" rx="12" fill="#ffffff" stroke="#3b66b5" stroke-width="3"/><path d="M94 58h44M94 74h62M94 90h38" stroke="#3b66b5" stroke-width="2.8" stroke-linecap="round"/><circle cx="164" cy="90" r="12" fill="#3b66b5" fill-opacity="0.16" stroke="#3b66b5" stroke-width="2.4"/><path d="m159 90 4 4 7-8" fill="none" stroke="#3b66b5" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g></svg>'
        },
        {
          en: 'Ask a qualified clinician which vaccines or boosters match your age and needs.',
          hi: 'अपनी उम्र और ज़रूरत के अनुसार टीकों व बूस्टर की सलाह डॉक्टर से लें।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><g class="exp-float-pulse"><path d="M144 40l22 22M134 50l16 16M96 88l38-38 16 16-38 38H96V88ZM82 114l14-14" fill="none" stroke="#3b66b5" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g><circle class="exp-spin-slow" cx="176" cy="96" r="16" fill="#ffffff" stroke="#3b66b5" stroke-width="2.6" stroke-dasharray="4 4"/></svg>'
        }
      ]
    },
    sleep: {
      bg: '#f1ebfa',
      accent: '#6f42c1',
      scenes: [
        {
          en: 'Keep a consistent bedtime and wake-up hour to support your body clock.',
          hi: 'शरीर की घड़ी को संतुलित रखने के लिए सोने और जागने का समय नियमित रखें।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><circle class="exp-spin-slow" cx="130" cy="73" r="50" fill="none" stroke="#6f42c1" stroke-opacity="0.24" stroke-width="2" stroke-dasharray="5 6"/><g class="exp-float-pulse"><path d="M142 36a34 34 0 1 0 30 48 26 26 0 0 1-30-48Z" fill="#ffffff" stroke="#6f42c1" stroke-width="3" stroke-linejoin="round"/><circle cx="174" cy="44" r="4" fill="#6f42c1"/><circle cx="88" cy="50" r="3" fill="#6f42c1"/></g></svg>'
        },
        {
          en: 'Dim bright screens 30–60 minutes before bed and start a calm wind-down.',
          hi: 'सोने से 30–60 मिनट पहले तेज़ स्क्रीन कम करें और शांत दिनचर्या अपनाएँ।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><g class="exp-float-pulse"><rect x="94" y="34" width="72" height="54" rx="10" fill="#ffffff" stroke="#6f42c1" stroke-width="3"/><path d="M116 100h28M130 88v12" stroke="#6f42c1" stroke-width="3" stroke-linecap="round"/><path d="M112 52l36 20M148 52l-36 20" stroke="#6f42c1" stroke-opacity="0.45" stroke-width="2.4" stroke-linecap="round"/></g><path class="exp-wave-fill" d="M74 118q28-8 56 0t56 0" fill="none" stroke="#6f42c1" stroke-width="2.6" stroke-linecap="round"/></svg>'
        },
        {
          en: 'Make your sleeping area cool, dark, and quiet; consult a doctor for ongoing issues.',
          hi: 'सोने की जगह शांत व आरामदायक रखें; लगातार समस्या हो तो डॉक्टर से मिलें।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><g class="exp-float-pulse"><rect x="76" y="76" width="108" height="28" rx="8" fill="#ffffff" stroke="#6f42c1" stroke-width="3"/><path d="M76 62v46M184 68v40M88 76a12 12 0 0 1 24 0" fill="none" stroke="#6f42c1" stroke-width="3" stroke-linecap="round"/></g><circle class="exp-spin-slow" cx="164" cy="44" r="11" fill="#ffffff" stroke="#6f42c1" stroke-width="2.4" stroke-dasharray="3 4"/></svg>'
        }
      ]
    },
    movement: {
      bg: '#e8f5ef',
      accent: '#208368',
      scenes: [
        {
          en: 'Choose comfortable daily movement such as walking, stretching, or cycling.',
          hi: 'टहलना, हल्की स्ट्रेचिंग या साइकिल जैसी आरामदायक दैनिक गतिविधि चुनें।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><circle class="exp-spin-slow" cx="130" cy="73" r="50" fill="none" stroke="#208368" stroke-opacity="0.24" stroke-width="2" stroke-dasharray="6 6"/><g class="exp-float-pulse"><circle cx="130" cy="73" r="34" fill="#ffffff" stroke="#208368" stroke-width="3"/><path d="M96 75h16l8-18 11 36 10-22 6 4h17" fill="none" stroke="#208368" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g></svg>'
        },
        {
          en: 'Start at an easy pace and build duration gradually over weeks.',
          hi: 'आसान गति से शुरुआत करें और धीरे-धीरे समय व क्षमता बढ़ाएँ।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><g class="exp-wave-fill"><rect x="86" y="84" width="20" height="28" rx="6" fill="#ffffff" stroke="#208368" stroke-width="2.8"/><rect x="120" y="64" width="20" height="48" rx="6" fill="#ffffff" stroke="#208368" stroke-width="2.8"/><rect x="154" y="42" width="20" height="70" rx="6" fill="#208368" fill-opacity="0.25" stroke="#208368" stroke-width="2.8"/></g><path class="exp-float-pulse" d="M84 54l44-22 44-10" fill="none" stroke="#208368" stroke-width="2.8" stroke-linecap="round"/></svg>'
        },
        {
          en: 'Take breaks and stop immediately if you feel chest pain, dizziness, or breathlessness.',
          hi: 'बीच में आराम करें; सीने में दर्द, चक्कर या साँस फूलने पर तुरंत रुकें।',
          svg: '<svg class="explainer-svg" viewBox="0 0 260 146"><g class="exp-float-pulse"><path d="M130 108S82 81 82 54a24 24 0 0 1 48-9 24 24 0 0 1 48 9c0 27-48 54-48 54Z" fill="#ffffff" stroke="#208368" stroke-width="3" stroke-linejoin="round"/><path class="exp-wave-fill" d="M100 66h18l6-12 8 24 7-14 5 2h16" fill="none" stroke="#208368" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></g></svg>'
        }
      ]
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
    const isOpen = Boolean(open);
    $('#sidebar')?.classList.toggle('open', isOpen);
    $('#sidebarBackdrop')?.classList.toggle('show', isOpen);
    $('#mobileMenu')?.setAttribute('aria-expanded', String(isOpen));
    document.body.classList.toggle('sidebar-open', isOpen);
  }

  function navigate(viewName) {
    const view = $(`#view-${viewName}`);
    if (!view) return;
    $$('.view').forEach(el => el.classList.toggle('active', el === view));
    $$('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.view === viewName));
    const navKey = ({
      overview: 'navOverview',
      reception: 'navReception',
      notifier: 'navNotifier',
      'patient-desk': 'navPatientDesk',
      assistant: 'navAssistant',
      library: 'navLibrary',
      firstaid: 'navFirstAid',
      reminders: 'navReminders',
      emergency: 'navEmergency'
    })[viewName];
    if (navKey) $('#breadcrumbCurrent').textContent = t(navKey);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.dispatchEvent(new CustomEvent('healthsakhi:navigate', { detail: { viewName } }));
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

        const manasBtn = document.createElement('a');
        manasBtn.href = 'tel:14416';
        manasBtn.className = 'chat-inline-link';
        manasBtn.innerHTML = `${SVG.phone}<span>14416</span>`;
        inlineActions.appendChild(manasBtn);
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
      const triageCard = $('#chatEmergencyTriageCard');
      if (triageCard && result.urgent) {
        triageCard.hidden = false;
      }

      const badgeBtn = $('#aiEngineStatusBtn');
      const badgeText = $('#aiModeBadgeText');
      if (result.mode === 'offline-failover') {
        if (badgeBtn) {
          badgeBtn.classList.remove('is-live');
          badgeBtn.classList.add('is-failover');
        }
        if (badgeText) badgeText.textContent = t('offlineFailoverLabel');
      } else if (result.mode === 'live-api') {
        if (badgeBtn) badgeBtn.classList.remove('is-failover');
        updateAiStatusBadge();
      }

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
    const triageCard = $('#chatEmergencyTriageCard');
    if (triageCard) triageCard.hidden = true;
    renderChatHistory();
    showToast(t('chatCleared'));
  }

  $('#dismissTriageCardBtn')?.addEventListener('click', () => {
    const triageCard = $('#chatEmergencyTriageCard');
    if (triageCard) triageCard.hidden = true;
  });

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

  function updateExplainerControlLabels() {
    const playBtn = $('#explainerPlayPauseBtn');
    const playIcon = $('#explainerPlayIcon');
    const playLabel = $('#explainerPlayLabel');
    const listenBtn = $('#explainerListenBtn');
    const listenIcon = $('#explainerListenIcon');
    const listenLabel = $('#explainerListenLabel');

    if (playIcon) playIcon.innerHTML = explainerPlaying ? SVG.pauseSmall : SVG.playSmall;
    if (playLabel) playLabel.textContent = explainerPlaying ? t('explainerPause') : t('explainerPlay');
    if (playBtn) playBtn.setAttribute('aria-label', explainerPlaying ? t('explainerPause') : t('explainerPlay'));

    if (listenIcon) listenIcon.innerHTML = explainerSpeaking ? SVG.stopSmall : SVG.speaker;
    if (listenLabel) listenLabel.textContent = explainerSpeaking ? t('explainerStopVoice') : t('listenBtn');
    if (listenBtn) listenBtn.setAttribute('aria-pressed', String(explainerSpeaking));
  }

  function stopExplainerSpeech() {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    explainerSpeaking = false;
    updateExplainerControlLabels();
  }

  function toggleExplainerSpeech() {
    if (!('speechSynthesis' in window)) {
      showToast(t('speakUnavailable'));
      return;
    }
    if (explainerSpeaking) {
      stopExplainerSpeech();
      return;
    }
    const key = resolveTopicKey(activeTopicModalKey);
    const pack = TOPIC_EXPLAINERS[key];
    const scene = pack?.scenes?.[explainerSceneIdx];
    const text = scene ? (scene[currentLanguage] || scene.en) : '';
    if (!text) return;

    stopSpeaking();
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = currentLanguage === 'hi' ? 'hi-IN' : 'en-IN';
    utterance.rate = 0.96;
    explainerSpeaking = true;
    updateExplainerControlLabels();

    utterance.onend = () => {
      explainerSpeaking = false;
      updateExplainerControlLabels();
    };
    utterance.onerror = () => {
      explainerSpeaking = false;
      updateExplainerControlLabels();
    };
    window.speechSynthesis.speak(utterance);
  }

  function renderExplainerScene(sceneIdx, resetAnimation = true) {
    const box = $('#topicExplainer');
    const key = resolveTopicKey(activeTopicModalKey);
    const pack = TOPIC_EXPLAINERS[key];
    if (!box || !pack) {
      if (box) box.hidden = true;
      return;
    }

    explainerSceneIdx = ((sceneIdx % 3) + 3) % 3;
    const scene = pack.scenes[explainerSceneIdx];
    box.hidden = false;
    box.style.setProperty('--exp-bg', pack.bg);
    box.style.setProperty('--exp-accent', pack.accent);
    box.classList.toggle('is-paused', !explainerPlaying);

    const stepPill = $('#explainerStepPill');
    const canvas = $('#explainerCanvas');
    const caption = $('#explainerCaption');

    if (stepPill) stepPill.textContent = `${t('explainerSceneWord')} ${explainerSceneIdx + 1} / 3`;
    if (caption) caption.textContent = scene[currentLanguage] || scene.en;

    if (canvas) {
      if (resetAnimation) {
        canvas.style.animation = 'none';
        void canvas.offsetWidth;
        canvas.style.animation = '';
      }
      canvas.innerHTML = scene.svg;
    }

    $$('#explainerTimeline .explainer-seg').forEach((seg, idx) => {
      seg.classList.remove('active', 'is-done');
      if (idx < explainerSceneIdx) {
        seg.classList.add('is-done');
      } else if (idx === explainerSceneIdx) {
        if (resetAnimation) void seg.offsetWidth;
        seg.classList.add('active');
      }
    });

    updateExplainerControlLabels();
  }

  function stopExplainerLoop() {
    if (explainerTimer) {
      clearInterval(explainerTimer);
      explainerTimer = null;
    }
  }

  function startExplainerLoop() {
    stopExplainerLoop();
    if (!explainerPlaying) return;
    explainerTimer = setInterval(() => {
      if (!activeTopicModalKey || $('#topicModal')?.hidden) {
        stopExplainerLoop();
        return;
      }
      renderExplainerScene((explainerSceneIdx + 1) % 3, true);
    }, 3200);
  }

  function toggleExplainerPlayback() {
    explainerPlaying = !explainerPlaying;
    const box = $('#topicExplainer');
    if (box) box.classList.toggle('is-paused', !explainerPlaying);
    updateExplainerControlLabels();
    if (explainerPlaying) {
      startExplainerLoop();
    } else {
      stopExplainerLoop();
    }
  }

  function openTopic(topic) {
    const resolved = resolveTopicKey(topic);
    const data = topicDetails[resolved];
    if (!data) return;
    activeTopicModalKey = resolved;
    $('#modalTitle').textContent = data.title[currentLanguage] || data.title.en;
    $('#modalBody').innerHTML = data.body[currentLanguage] || data.body.en;

    stopExplainerLoop();
    stopExplainerSpeech();
    explainerPlaying = true;
    explainerSceneIdx = 0;
    renderExplainerScene(0, true);
    startExplainerLoop();

    $('#topicModal').hidden = false;
  }

  function closeTopicModal() {
    stopExplainerLoop();
    stopExplainerSpeech();
    $('#topicModal').hidden = true;
    activeTopicModalKey = null;
  }

  // ---------------------------------------------------------------------------
  // Nearby Hospitals Locator (Emergency Area)
  // ---------------------------------------------------------------------------
  const nearbyState = {
    items: [],
    lat: null,
    lon: null,
    areaLabel: '',
    radiusMeters: 5000,
    filter: 'all',
    loading: false,
    statusKind: '',
    statusMeta: null,
    selectedId: null,
    mapOpen: true,
    selectedCoords: null,
    lastFetchedAt: 0,
    lastQueryLat: null,
    lastQueryLon: null,
    shouldFitBounds: false,
    focusHospitalId: null,
    watchId: null,
    liveTracking: false,
    autoRequestedThisSession: false,
    activeAbort: null
  };

  const leafletMapState = {
    map: null,
    userLayer: null,
    hospitalLayer: null,
    markersById: new Map()
  };

  function haversineKm(lat1, lon1, lat2, lon2) {
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatDistance(km) {
    if (!Number.isFinite(km)) return '';
    if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 10) * 10)} ${t('mUnit')}`;
    return `${km < 10 ? km.toFixed(1) : Math.round(km)} ${t('kmUnit')}`;
  }

  function sanitizeTelHref(rawPhone) {
    const cleaned = String(rawPhone || '').trim().replace(/[^\d+]/g, '');
    return cleaned.length >= 3 ? `tel:${cleaned}` : '';
  }

  function buildGoogleMapsDirectionsUrl(lat, lon) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lon}`)}`;
  }

  function buildGoogleMapsSearchUrl(lat, lon) {
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      return `https://www.google.com/maps/search/hospitals/@${lat.toFixed(5)},${lon.toFixed(5)},14z`;
    }
    return 'https://www.google.com/maps/search/hospitals+near+me/';
  }

  function getBackendOriginIfReady() {
    if (!window.location.protocol.startsWith('http')) return null;
    if (window.location.port === '3001') return window.location.origin;
    if (window.HealthSakhiPortal?.isServerOnline?.()) {
      return window.HealthSakhiPortal.getBackendUrl?.() || null;
    }
    return null;
  }

  async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 8000, parentSignal = null) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onParentAbort = () => controller.abort();
    if (parentSignal) {
      if (parentSignal.aborted) controller.abort();
      else parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
    try {
      const resp = await fetch(url, { ...options, signal: controller.signal });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return await resp.json();
    } finally {
      clearTimeout(timer);
      if (parentSignal) parentSignal.removeEventListener('abort', onParentAbort);
    }
  }

  function normalizeOverpassElements(elements, originLat, originLon) {
    const list = [];
    for (const el of Array.isArray(elements) ? elements : []) {
      const lat = Number(el.lat ?? el.center?.lat);
      const lon = Number(el.lon ?? el.center?.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const tags = el.tags || {};
      const nameEn = String(tags['name:en'] || tags.name || '').trim();
      const nameHi = String(tags['name:hi'] || '').trim();
      const primaryName = nameEn || nameHi;
      if (!primaryName) continue;

      const kind = (tags.amenity === 'hospital' || tags.healthcare === 'hospital') ? 'hospital' : 'clinic';
      const rawPhone = String(tags['contact:phone'] || tags.phone || tags['contact:mobile'] || tags.mobile || tags['phone:emergency'] || '').trim();
      const phone = rawPhone.split(/[;,/]/)[0].trim();
      const addrParts = [
        tags['addr:housenumber'],
        tags['addr:street'],
        tags['addr:suburb'] || tags['addr:neighbourhood'] || tags['addr:locality'],
        tags['addr:city'] || tags['addr:town'] || tags['addr:district'],
        tags['addr:postcode']
      ].map(v => String(v || '').trim()).filter(Boolean);
      const address = String(tags['addr:full'] || addrParts.join(', ')).trim();
      const openingHours = String(tags.opening_hours || '').trim();
      const specialty = String(tags['healthcare:speciality'] || '').replace(/;/g, ', ').trim();
      const hasEmergency = tags.emergency === 'yes' || /emergency|trauma|casualty|24.?7/i.test(`${primaryName} ${openingHours} ${specialty}`);
      const is24x7 = openingHours === '24/7' || /24\s*\/\s*7|24\s*hours|24x7/i.test(openingHours);
      const operatorType = String(tags['operator:type'] || '').toLowerCase();

      list.push({
        id: `${el.type || 'node'}-${el.id}`,
        name: primaryName,
        nameHi,
        kind,
        lat,
        lon,
        distanceKm: haversineKm(originLat, originLon, lat, lon),
        phone,
        address,
        openingHours,
        specialty,
        hasEmergency,
        is24x7,
        operatorType,
        wheelchair: tags.wheelchair === 'yes'
      });
    }

    list.sort((a, b) => {
      const diff = a.distanceKm - b.distanceKm;
      if (Math.abs(diff) < 0.05 && a.kind !== b.kind) return a.kind === 'hospital' ? -1 : 1;
      return diff;
    });

    const deduped = [];
    for (const item of list) {
      const normName = item.name.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, '');
      const dup = deduped.find(existing => {
        const exNorm = existing.name.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/g, '');
        return exNorm && normName && exNorm === normName && haversineKm(existing.lat, existing.lon, item.lat, item.lon) < 0.25;
      });
      if (dup) {
        if (!dup.phone && item.phone) dup.phone = item.phone;
        if (!dup.address && item.address) dup.address = item.address;
        if (!dup.hasEmergency && item.hasEmergency) dup.hasEmergency = true;
        if (dup.kind !== 'hospital' && item.kind === 'hospital') dup.kind = 'hospital';
        continue;
      }
      deduped.push(item);
      if (deduped.length >= 30) break;
    }
    return deduped;
  }

  async function geocodePlaceClient(query, signal) {
    const backendOrigin = getBackendOriginIfReady();
    if (backendOrigin) {
      try {
        const res = await fetchJsonWithTimeout(
          `${backendOrigin}/api/emergency/geocode?q=${encodeURIComponent(query)}`,
          {},
          5500,
          signal
        );
        if (res?.ok && Number.isFinite(res.lat) && Number.isFinite(res.lon)) {
          return { lat: res.lat, lon: res.lon, label: res.label || query };
        }
      } catch (err) {
        if (err?.name === 'AbortError') throw err;
      }
    }

    try {
      const photon = await fetchJsonWithTimeout(
        `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=1&lat=22.5&lon=79.0`,
        {},
        6000,
        signal
      );
      const feat = photon?.features?.[0];
      if (feat?.geometry?.coordinates) {
        const [lon, lat] = feat.geometry.coordinates;
        const p = feat.properties || {};
        const label = [p.name, p.city || p.district || p.county, p.state].filter(Boolean).slice(0, 3).join(', ') || query;
        return { lat: Number(lat), lon: Number(lon), label };
      }
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
    }

    const nomList = await fetchJsonWithTimeout(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&q=${encodeURIComponent(query)}`,
      {},
      6000,
      signal
    );
    if (Array.isArray(nomList) && nomList[0]) {
      const hit = nomList[0];
      return {
        lat: Number(hit.lat),
        lon: Number(hit.lon),
        label: String(hit.display_name || query).split(',').slice(0, 3).join(', ').trim()
      };
    }
    throw new Error('Place not found');
  }

  async function reverseGeocodeClient(lat, lon, signal) {
    const backendOrigin = getBackendOriginIfReady();
    if (backendOrigin) {
      try {
        const res = await fetchJsonWithTimeout(
          `${backendOrigin}/api/emergency/geocode?lat=${lat}&lon=${lon}`,
          {},
          4500,
          signal
        );
        if (res?.ok && res.label) return res.label;
      } catch {
        // ignore reverse error
      }
    }
    try {
      const photon = await fetchJsonWithTimeout(
        `https://photon.komoot.io/reverse?lat=${lat}&lon=${lon}`,
        {},
        4500,
        signal
      );
      const p = photon?.features?.[0]?.properties;
      if (p) {
        const label = [p.locality || p.district || p.name, p.city || p.county || p.state].filter(Boolean).slice(0, 2).join(', ');
        if (label) return label;
      }
    } catch {
      // ignore
    }
    try {
      const nom = await fetchJsonWithTimeout(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=14`,
        {},
        4500,
        signal
      );
      const addr = nom?.address || {};
      const label = [addr.suburb || addr.neighbourhood || addr.town || addr.village || addr.city_district, addr.city || addr.state_district || addr.state].filter(Boolean).slice(0, 2).join(', ') || nom?.display_name || '';
      if (label) return label;
    } catch {
      // ignore
    }
    return '';
  }

  async function fetchNearbyHospitalsClient(lat, lon, radiusMeters, signal) {
    const backendOrigin = getBackendOriginIfReady();
    if (backendOrigin) {
      try {
        const res = await fetchJsonWithTimeout(
          `${backendOrigin}/api/emergency/nearby-hospitals?lat=${lat}&lon=${lon}&radius=${radiusMeters}`,
          {},
          9500,
          signal
        );
        if (res?.ok && Array.isArray(res.items)) {
          return { items: res.items, radius: res.radius || radiusMeters };
        }
      } catch (err) {
        if (err?.name === 'AbortError') throw err;
      }
    }

    const query = `[out:json][timeout:12];(node["amenity"="hospital"](around:${radiusMeters},${lat},${lon});way["amenity"="hospital"](around:${radiusMeters},${lat},${lon});relation["amenity"="hospital"](around:${radiusMeters},${lat},${lon});node["healthcare"="hospital"](around:${radiusMeters},${lat},${lon});way["healthcare"="hospital"](around:${radiusMeters},${lat},${lon});node["amenity"="clinic"](around:${radiusMeters},${lat},${lon});way["amenity"="clinic"](around:${radiusMeters},${lat},${lon}););out center tags 90;`;
    const mirrors = [
      'https://overpass-api.de/api/interpreter',
      'https://overpass.kumi.systems/api/interpreter',
      'https://maps.mail.ru/osm/tools/overpass/api/interpreter'
    ];

    let lastErr = null;
    for (const endpoint of mirrors) {
      try {
        const json = await fetchJsonWithTimeout(
          endpoint,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
            body: `data=${encodeURIComponent(query)}`
          },
          8500,
          signal
        );
        return { items: normalizeOverpassElements(json?.elements, lat, lon), radius: radiusMeters };
      } catch (err) {
        if (err?.name === 'AbortError') throw err;
        lastErr = err;
      }
    }
    throw lastErr || new Error('Overpass mirrors unavailable');
  }

  function saveNearbyCache(payload) {
    try {
      localStorage.setItem(NEARBY_CACHE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }

  function loadNearbyCache() {
    try {
      const raw = JSON.parse(localStorage.getItem(NEARBY_CACHE_KEY) || 'null');
      if (raw && Array.isArray(raw.items) && Number.isFinite(raw.lat) && Number.isFinite(raw.lon)) {
        return raw;
      }
    } catch {
      // ignore
    }
    return null;
  }

  function hydrateNearbyFromCacheIfEmpty() {
    if (nearbyState.items.length > 0 || nearbyState.loading) return;
    const cached = loadNearbyCache();
    if (!cached) return;
    nearbyState.items = cached.items;
    nearbyState.lat = cached.lat;
    nearbyState.lon = cached.lon;
    nearbyState.areaLabel = cached.areaLabel || '';
    nearbyState.radiusMeters = cached.radiusMeters || 5000;
    nearbyState.lastFetchedAt = cached.fetchedAt || 0;
    nearbyState.lastQueryLat = cached.lat;
    nearbyState.lastQueryLon = cached.lon;
    nearbyState.shouldFitBounds = true;
    nearbyState.selectedCoords = cached.items[0]
      ? { lat: cached.items[0].lat, lon: cached.items[0].lon, name: cached.items[0].name }
      : { lat: cached.lat, lon: cached.lon, name: cached.areaLabel || '' };
    const radiusEl = $('#hospitalRadiusSelect');
    if (radiusEl && [...radiusEl.options].some(o => Number(o.value) === nearbyState.radiusMeters)) {
      radiusEl.value = String(nearbyState.radiusMeters);
    }
  }

  function getFilteredHospitals() {
    return nearbyState.items.filter(item => {
      if (nearbyState.filter === 'hospital') return item.kind === 'hospital';
      if (nearbyState.filter === 'emergency') return item.hasEmergency || item.is24x7;
      if (nearbyState.filter === 'clinic') return item.kind === 'clinic';
      return true;
    });
  }

  function calculateBearingDeg(lat1, lon1, lat2, lon2) {
    const toRad = d => (d * Math.PI) / 180;
    const y = Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2));
    const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
      Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1));
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  }

  function ensureLeafletMap() {
    if (typeof window.L === 'undefined') return null;
    const container = $('#nearbyLeafletMap');
    if (!container) return null;

    if (!leafletMapState.map) {
      const startLat = Number.isFinite(nearbyState.lat) ? nearbyState.lat : 22.5937;
      const startLon = Number.isFinite(nearbyState.lon) ? nearbyState.lon : 78.9629;
      const startZoom = Number.isFinite(nearbyState.lat) ? 13 : 5;
      const map = window.L.map(container, {
        zoomControl: true,
        scrollWheelZoom: false
      }).setView([startLat, startLon], startZoom);

      window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
      }).addTo(map);

      leafletMapState.userLayer = window.L.layerGroup().addTo(map);
      leafletMapState.hospitalLayer = window.L.layerGroup().addTo(map);
      leafletMapState.map = map;
    }
    return leafletMapState.map;
  }

  function fitLiveMapBounds() {
    const map = leafletMapState.map;
    if (!map || typeof window.L === 'undefined') return;
    const points = [];
    if (Number.isFinite(nearbyState.lat) && Number.isFinite(nearbyState.lon)) {
      points.push([nearbyState.lat, nearbyState.lon]);
    }
    for (const item of getFilteredHospitals().slice(0, 20)) {
      points.push([item.lat, item.lon]);
    }
    if (points.length >= 2) {
      map.fitBounds(window.L.latLngBounds(points), { padding: [36, 36], maxZoom: 15 });
    } else if (points.length === 1) {
      map.setView(points[0], 14);
    }
  }

  function selectHospitalOnMap(id, { fly = false } = {}) {
    const item = nearbyState.items.find(h => h.id === id);
    if (!item) return;
    nearbyState.selectedId = item.id;
    nearbyState.selectedCoords = { lat: item.lat, lon: item.lon, name: item.name };
    nearbyState.focusHospitalId = fly ? item.id : null;
    renderNearbyHospitals();
  }

  function renderRadarFallback(filtered, hasOrigin) {
    const radarEl = $('#nearbyRadarFallback');
    if (!radarEl) return;
    const radiusKm = Math.max(1, Math.round((nearbyState.radiusMeters || 5000) / 1000));
    const cx = 180;
    const cy = 130;
    const maxR = 104;

    const pinsSvg = hasOrigin ? filtered.slice(0, 18).map(item => {
      const ratio = Math.min(0.92, Math.max(0.14, (item.distanceKm || 0.2) / radiusKm));
      const angle = (calculateBearingDeg(nearbyState.lat, nearbyState.lon, item.lat, item.lon) - 90) * (Math.PI / 180);
      const px = cx + Math.cos(angle) * maxR * ratio;
      const py = cy + Math.sin(angle) * maxR * ratio;
      const color = item.hasEmergency || item.is24x7 ? '#c83232' : (item.kind === 'hospital' ? '#0b6e93' : '#526f7d');
      const selectedRing = nearbyState.selectedId === item.id ? `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="10" fill="none" stroke="#f59e0b" stroke-width="2.2" />` : '';
      return `
        <g class="radar-pin-node" data-id="${escapeHtml(item.id)}" style="cursor:pointer">
          ${selectedRing}
          <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="6" fill="${color}" stroke="#ffffff" stroke-width="1.8" />
          <title>${escapeHtml(item.name)} (${escapeHtml(formatDistance(item.distanceKm))})</title>
        </g>
      `;
    }).join('') : '';

    radarEl.innerHTML = `
      <svg class="nearby-radar-svg" viewBox="0 0 360 260" role="img" aria-label="Nearby hospitals proximity radar">
        <circle cx="${cx}" cy="${cy}" r="${maxR}" fill="#ffffff" fill-opacity="0.7" stroke="#b9d9ea" stroke-width="1.2" />
        <circle cx="${cx}" cy="${cy}" r="${Math.round(maxR * 0.66)}" fill="none" stroke="#cde4f0" stroke-dasharray="4 4" />
        <circle cx="${cx}" cy="${cy}" r="${Math.round(maxR * 0.33)}" fill="none" stroke="#cde4f0" stroke-dasharray="4 4" />
        <line x1="${cx - maxR}" y1="${cy}" x2="${cx + maxR}" y2="${cy}" stroke="#d9eaf3" />
        <line x1="${cx}" y1="${cy - maxR}" x2="${cx}" y2="${cy + maxR}" stroke="#d9eaf3" />
        <text x="${cx}" y="${cy - maxR - 6}" text-anchor="middle" font-size="10" fill="#667b87" font-weight="700">N</text>
        <text x="${cx}" y="${cy + maxR + 14}" text-anchor="middle" font-size="10" fill="#667b87" font-weight="700">S</text>
        <text x="${cx + maxR + 10}" y="${cy + 3}" font-size="10" fill="#667b87" font-weight="700">E</text>
        <text x="${cx - maxR - 14}" y="${cy + 3}" font-size="10" fill="#667b87" font-weight="700">W</text>
        <text x="${cx + 4}" y="${cy - Math.round(maxR * 0.66) - 3}" font-size="9" fill="#667b87">${Math.round((radiusKm * 2) / 3)} ${escapeHtml(t('kmUnit'))}</text>
        <text x="${cx + 4}" y="${cy - maxR + 12}" font-size="9" fill="#667b87">${radiusKm} ${escapeHtml(t('kmUnit'))}</text>
        ${hasOrigin ? `<circle cx="${cx}" cy="${cy}" r="11" fill="#2563eb" fill-opacity="0.22" /><circle cx="${cx}" cy="${cy}" r="5.5" fill="#2563eb" stroke="#ffffff" stroke-width="2" />` : ''}
        ${pinsSvg}
      </svg>
      <div class="nearby-radar-caption">${escapeHtml(hasOrigin ? `${filtered.length} ${t('nearbyLoadedCount')} ${radiusKm} ${t('kmUnit')}` : t('mapWaitingHint'))}</div>
    `;
  }

  function updateNearbyMapPreview() {
    const wrap = $('#nearbyMapWrap');
    const leafletEl = $('#nearbyLeafletMap');
    const radarEl = $('#nearbyRadarFallback');
    const overlayEl = $('#nearbyMapEmptyOverlay');
    const toggleBtn = $('#toggleHospitalMapBtn');
    const fitBtn = $('#fitMapBoundsBtn');
    const trackBtn = $('#liveTrackBtn');
    const liveDot = $('#nearbyLiveDot');
    const titleEl = $('#nearbyMapTitle');
    const extLink = $('#nearbyMapExtLink');
    if (!wrap) return;

    const hasOrigin = Number.isFinite(nearbyState.lat) && Number.isFinite(nearbyState.lon);
    const selectedItem = nearbyState.selectedId
      ? nearbyState.items.find(h => h.id === nearbyState.selectedId)
      : null;
    const selectedDisplayName = selectedItem
      ? (currentLanguage === 'hi' && selectedItem.nameHi ? selectedItem.nameHi : selectedItem.name)
      : (nearbyState.selectedCoords?.name || nearbyState.areaLabel || '');
    const coords = selectedItem
      ? { lat: selectedItem.lat, lon: selectedItem.lon, name: selectedDisplayName }
      : (nearbyState.selectedCoords || (
        hasOrigin ? { lat: nearbyState.lat, lon: nearbyState.lon, name: nearbyState.areaLabel } : null
      ));

    if (toggleBtn) {
      toggleBtn.hidden = false;
      toggleBtn.setAttribute('aria-pressed', String(nearbyState.mapOpen));
      const span = toggleBtn.querySelector('span');
      if (span) span.textContent = nearbyState.mapOpen ? t('hideMapBtn') : t('showMapBtn');
    }

    if (trackBtn) {
      trackBtn.classList.toggle('is-tracking', nearbyState.liveTracking);
      trackBtn.setAttribute('aria-pressed', String(nearbyState.liveTracking));
      const trackSpan = trackBtn.querySelector('span:last-child');
      if (trackSpan) trackSpan.textContent = nearbyState.liveTracking ? t('liveTrackActive') : t('liveTrackBtn');
    }
    if (liveDot) {
      liveDot.classList.toggle('is-tracking', nearbyState.liveTracking);
    }

    if (!nearbyState.mapOpen) {
      wrap.hidden = true;
      return;
    }

    wrap.hidden = false;
    if (titleEl) {
      titleEl.textContent = coords?.name
        ? `${t('liveMapTitle')} · ${coords.name}`
        : t('liveMapTitle');
    }
    if (extLink) {
      extLink.href = coords
        ? buildGoogleMapsDirectionsUrl(coords.lat, coords.lon)
        : buildGoogleMapsSearchUrl(nearbyState.lat, nearbyState.lon);
    }
    if (overlayEl) {
      overlayEl.hidden = hasOrigin || nearbyState.loading;
    }

    const filtered = getFilteredHospitals();
    if (fitBtn) fitBtn.hidden = !hasOrigin;

    const map = ensureLeafletMap();
    if (map && typeof window.L !== 'undefined') {
      if (leafletEl) leafletEl.hidden = false;
      if (radarEl) radarEl.hidden = true;

      leafletMapState.userLayer.clearLayers();
      leafletMapState.hospitalLayer.clearLayers();
      leafletMapState.markersById.clear();

      if (hasOrigin) {
        window.L.circle([nearbyState.lat, nearbyState.lon], {
          radius: nearbyState.radiusMeters || 5000,
          color: '#0b6e93',
          fillColor: '#1aa3cc',
          fillOpacity: 0.08,
          weight: 1.5,
          dashArray: '5 5'
        }).addTo(leafletMapState.userLayer);

        const userIcon = window.L.divIcon({
          className: 'hs-leaflet-div-icon',
          html: '<div class="hs-map-user-pin"></div>',
          iconSize: [18, 18],
          iconAnchor: [9, 9]
        });
        window.L.marker([nearbyState.lat, nearbyState.lon], { icon: userIcon, zIndexOffset: 900 })
          .bindPopup(`<strong>${escapeHtml(t('youAreHere'))}</strong>${nearbyState.areaLabel ? `<br>${escapeHtml(nearbyState.areaLabel)}` : ''}`)
          .addTo(leafletMapState.userLayer);
      }

      for (const item of filtered) {
        const displayName = currentLanguage === 'hi' && item.nameHi ? item.nameHi : item.name;
        const pinClass = item.hasEmergency || item.is24x7
          ? 'pin-emergency'
          : (item.kind === 'hospital' ? 'pin-hospital' : 'pin-clinic');
        const isSelected = nearbyState.selectedId === item.id;
        const glyph = item.kind === 'clinic' ? '+' : 'H';

        const icon = window.L.divIcon({
          className: 'hs-leaflet-div-icon',
          html: `<div class="hs-map-pin ${pinClass}${isSelected ? ' is-selected' : ''}"><span>${glyph}</span></div>`,
          iconSize: [30, 30],
          iconAnchor: [15, 30],
          popupAnchor: [0, -28]
        });

        const telHref = sanitizeTelHref(item.phone);
        const popupHtml = `
          <div class="hs-popup-card">
            <div class="hs-popup-title">${escapeHtml(displayName)}</div>
            <div class="hs-popup-meta">${escapeHtml(formatDistance(item.distanceKm))}${item.hasEmergency ? ` · ${escapeHtml(t('hospitalBadgeEmergency'))}` : ''}</div>
            <div class="hs-popup-addr">${escapeHtml(item.address || t('hospitalAddressFallback'))}</div>
            <div class="hs-popup-actions">
              ${telHref ? `<a class="hs-popup-btn is-primary" href="${escapeHtml(telHref)}">${escapeHtml(t('hospitalCallBtn'))}</a>` : ''}
              <a class="hs-popup-btn" href="${buildGoogleMapsDirectionsUrl(item.lat, item.lon)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('hospitalDirectionsBtn'))}</a>
            </div>
          </div>
        `;

        const marker = window.L.marker([item.lat, item.lon], {
          icon,
          zIndexOffset: isSelected ? 700 : 300
        }).bindPopup(popupHtml);

        marker.on('click', () => {
          nearbyState.selectedId = item.id;
          nearbyState.selectedCoords = { lat: item.lat, lon: item.lon, name: displayName };
          if (titleEl) titleEl.textContent = `${t('liveMapTitle')} · ${displayName}`;
          if (extLink) extLink.href = buildGoogleMapsDirectionsUrl(item.lat, item.lon);
          $$('#nearbyHospitalsList .hospital-card').forEach(card => {
            card.classList.toggle('is-selected', card.dataset.hospitalId === item.id);
          });
        });

        marker.addTo(leafletMapState.hospitalLayer);
        leafletMapState.markersById.set(item.id, marker);
      }

      window.setTimeout(() => {
        if (!leafletMapState.map) return;
        leafletMapState.map.invalidateSize();
        if (nearbyState.focusHospitalId) {
          const targetMarker = leafletMapState.markersById.get(nearbyState.focusHospitalId);
          const item = nearbyState.items.find(h => h.id === nearbyState.focusHospitalId);
          nearbyState.focusHospitalId = null;
          if (item) {
            leafletMapState.map.flyTo([item.lat, item.lon], 16, { duration: 0.55 });
            if (targetMarker) targetMarker.openPopup();
          }
        } else if (nearbyState.shouldFitBounds) {
          nearbyState.shouldFitBounds = false;
          fitLiveMapBounds();
        }
      }, 65);
    } else {
      if (leafletEl) leafletEl.hidden = true;
      if (radarEl) radarEl.hidden = false;
      renderRadarFallback(filtered, hasOrigin);
    }
  }

  function formatNearbyStatusText(meta) {
    if (!meta) return '';
    if (meta.type === 'loaded') {
      const radiusKmLabel = `${meta.radiusKm} ${t('kmUnit')}`;
      return meta.count > 0
        ? `${meta.count} ${t('nearbyLoadedCount')} ${radiusKmLabel}${meta.autoExpanded ? ` · ${t('nearbyAutoExpanded')}` : ''}`
        : `${t('nearbyNoMatchFilter')} (${radiusKmLabel})`;
    }
    if (meta.type === 'keys' && Array.isArray(meta.keys)) {
      return meta.keys.map(k => t(k)).join(' · ');
    }
    if (meta.key) return t(meta.key);
    return meta.text || '';
  }

  function renderNearbyHospitals() {
    const listEl = $('#nearbyHospitalsList');
    const statusEl = $('#nearbyStatusBanner');
    const summaryEl = $('#nearbyLocationSummary');
    const mapsBtn = $('#nearbyGoogleMapsBtn');
    if (!listEl) return;

    if (mapsBtn) {
      mapsBtn.href = buildGoogleMapsSearchUrl(nearbyState.lat, nearbyState.lon);
    }

    if (summaryEl) {
      if (nearbyState.areaLabel) {
        summaryEl.textContent = `${t('nearLocationPrefix')} ${nearbyState.areaLabel}`;
      } else {
        summaryEl.innerHTML = t('nearbyHospitalsLead');
      }
    }

    const resolvedStatusText = formatNearbyStatusText(nearbyState.statusMeta);
    if (statusEl) {
      if (resolvedStatusText) {
        statusEl.hidden = false;
        statusEl.className = `nearby-status-banner is-${nearbyState.statusKind || 'ok'}`;
        statusEl.innerHTML = `
          <span class="nearby-status-left">
            ${nearbyState.loading ? '<span class="nearby-spinner" aria-hidden="true"></span>' : ''}
            <span>${escapeHtml(resolvedStatusText)}</span>
          </span>
        `;
      } else {
        statusEl.hidden = true;
      }
    }

    updateNearbyMapPreview();

    if (nearbyState.loading && nearbyState.items.length === 0) {
      listEl.innerHTML = '';
      return;
    }

    const filtered = getFilteredHospitals();
    if (filtered.length === 0) {
      const hasAnyItems = nearbyState.items.length > 0;
      const mapsHref = buildGoogleMapsSearchUrl(nearbyState.lat, nearbyState.lon);
      listEl.innerHTML = `
        <div class="nearby-empty-card">
          <strong>${escapeHtml(hasAnyItems ? t('nearbyNoMatchFilter') : t('nearbyPromptTitle'))}</strong>
          <p>${escapeHtml(hasAnyItems ? '' : t('nearbyPromptText'))}</p>
          <div class="nearby-empty-actions">
            ${Number.isFinite(nearbyState.lat) && nearbyState.radiusMeters < 20000 ? `
              <button type="button" class="btn btn-primary btn-small nearby-expand-radius-btn">${escapeHtml(t('expandRadiusBtn'))}</button>
            ` : ''}
            <a href="${mapsHref}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-small">
              ${SVG.pin}
              <span>${escapeHtml(t('openGoogleMaps'))}</span>
            </a>
          </div>
        </div>
      `;
      return;
    }

    listEl.innerHTML = filtered.map(item => {
      const displayName = currentLanguage === 'hi' && item.nameHi ? item.nameHi : item.name;
      const telHref = sanitizeTelHref(item.phone);
      const isSelected = nearbyState.selectedId === item.id;
      const badges = [];
      badges.push(`<span class="hospital-badge ${item.kind === 'hospital' ? 'badge-hospital' : 'badge-clinic'}">${escapeHtml(t(item.kind === 'hospital' ? 'hospitalBadgeHospital' : 'hospitalBadgeClinic'))}</span>`);
      if (item.hasEmergency) {
        badges.push(`<span class="hospital-badge badge-emergency">${escapeHtml(t('hospitalBadgeEmergency'))}</span>`);
      }
      if (item.is24x7) {
        badges.push(`<span class="hospital-badge badge-hours">${escapeHtml(t('hospitalBadge24x7'))}</span>`);
      }
      if (item.operatorType === 'government' || item.operatorType === 'public') {
        badges.push(`<span class="hospital-badge badge-govt">${escapeHtml(t('hospitalBadgeGovt'))}</span>`);
      }

      const metaParts = [];
      if (item.specialty) metaParts.push(item.specialty);
      if (item.openingHours && !item.is24x7) metaParts.push(item.openingHours);

      return `
        <article class="hospital-card${isSelected ? ' is-selected' : ''}" data-hospital-id="${escapeHtml(item.id)}">
          <div class="hospital-card-top">
            <div class="hospital-badges">${badges.join('')}</div>
            <span class="hospital-distance-pill">${escapeHtml(formatDistance(item.distanceKm))}</span>
          </div>
          <h4 class="hospital-name">${escapeHtml(displayName)}</h4>
          <p class="hospital-address">
            ${SVG.pin}
            <span>${escapeHtml(item.address || t('hospitalAddressFallback'))}</span>
          </p>
          ${metaParts.length ? `<div class="hospital-meta-line">${escapeHtml(metaParts.join(' · '))}</div>` : ''}
          <div class="hospital-card-actions">
            ${telHref ? `
              <a href="${escapeHtml(telHref)}" class="btn btn-primary btn-small">
                ${SVG.phone}
                <span>${escapeHtml(t('hospitalCallBtn'))} · ${escapeHtml(item.phone)}</span>
              </a>
            ` : ''}
            <a href="${buildGoogleMapsDirectionsUrl(item.lat, item.lon)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-small">
              ${SVG.directions}
              <span>${escapeHtml(t('hospitalDirectionsBtn'))}</span>
            </a>
            <button type="button" class="btn btn-outline btn-small hospital-map-btn" data-id="${escapeHtml(item.id)}" data-lat="${item.lat}" data-lon="${item.lon}" data-name="${escapeHtml(displayName)}">
              ${SVG.map}
              <span>${escapeHtml(t('hospitalMapBtn'))}</span>
            </button>
          </div>
        </article>
      `;
    }).join('');
  }

  async function loadHospitalsAtCoords(lat, lon, { areaLabel = '', radiusMeters = null, loadingKey = 'searchingArea' } = {}) {
    if (nearbyState.activeAbort) nearbyState.activeAbort.abort();
    const controller = new AbortController();
    nearbyState.activeAbort = controller;

    const requestedRadius = Number(radiusMeters || $('#hospitalRadiusSelect')?.value || nearbyState.radiusMeters || 5000);
    nearbyState.lat = lat;
    nearbyState.lon = lon;
    nearbyState.radiusMeters = requestedRadius;
    nearbyState.areaLabel = areaLabel || '';
    nearbyState.loading = true;
    nearbyState.statusKind = 'loading';
    nearbyState.statusMeta = { key: loadingKey || 'searchingArea' };
    renderNearbyHospitals();

    const reversePromise = areaLabel ? Promise.resolve(areaLabel) : reverseGeocodeClient(lat, lon, controller.signal);

    try {
      let result = await fetchNearbyHospitalsClient(lat, lon, requestedRadius, controller.signal);
      let usedRadius = result.radius || requestedRadius;
      let autoExpanded = false;

      if (result.items.length === 0 && usedRadius < 20000) {
        usedRadius = 20000;
        const expanded = await fetchNearbyHospitalsClient(lat, lon, usedRadius, controller.signal);
        result = expanded;
        autoExpanded = expanded.items.length > 0;
        const radiusEl = $('#hospitalRadiusSelect');
        if (radiusEl && autoExpanded) radiusEl.value = '20000';
      }

      const resolvedArea = await reversePromise;
      if (controller.signal.aborted) return;

      nearbyState.items = result.items;
      nearbyState.radiusMeters = usedRadius;
      nearbyState.areaLabel = resolvedArea || `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
      nearbyState.lastFetchedAt = Date.now();
      nearbyState.lastQueryLat = lat;
      nearbyState.lastQueryLon = lon;
      nearbyState.shouldFitBounds = true;
      nearbyState.loading = false;
      nearbyState.selectedId = result.items[0]?.id || null;
      nearbyState.selectedCoords = result.items[0]
        ? { lat: result.items[0].lat, lon: result.items[0].lon, name: result.items[0].name }
        : { lat, lon, name: nearbyState.areaLabel };

      nearbyState.statusKind = result.items.length ? 'ok' : 'warn';
      nearbyState.statusMeta = {
        type: 'loaded',
        count: result.items.length,
        radiusKm: Math.round(usedRadius / 1000),
        autoExpanded
      };

      saveNearbyCache({
        lat,
        lon,
        areaLabel: nearbyState.areaLabel,
        radiusMeters: usedRadius,
        fetchedAt: nearbyState.lastFetchedAt,
        items: result.items
      });
      renderNearbyHospitals();
    } catch (err) {
      if (err?.name === 'AbortError') return;
      nearbyState.loading = false;
      const cached = loadNearbyCache();
      if (cached && cached.items.length) {
        nearbyState.items = cached.items;
        nearbyState.areaLabel = cached.areaLabel || nearbyState.areaLabel;
        nearbyState.statusKind = 'warn';
        nearbyState.statusMeta = { key: 'nearbyOfflineCache' };
      } else {
        nearbyState.statusKind = 'error';
        nearbyState.statusMeta = { key: 'nearbyLookupError' };
      }
      renderNearbyHospitals();
    } finally {
      if (nearbyState.activeAbort === controller) nearbyState.activeAbort = null;
    }
  }

  function locateAndLoadHospitals() {
    if (!('geolocation' in navigator)) {
      nearbyState.statusKind = 'warn';
      nearbyState.statusMeta = { key: 'nearbyGeoUnsupported' };
      renderNearbyHospitals();
      return;
    }

    nearbyState.loading = true;
    nearbyState.statusKind = 'loading';
    nearbyState.statusMeta = { key: 'locatingGps' };
    renderNearbyHospitals();

    navigator.geolocation.getCurrentPosition(
      pos => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        loadHospitalsAtCoords(lat, lon, { loadingKey: 'searchingArea' });
      },
      err => {
        nearbyState.loading = false;
        const cached = loadNearbyCache();
        const errKey = err?.code === 1 ? 'nearbyGeoDenied' : 'nearbyGeoUnavailable';
        if (cached && cached.items.length && nearbyState.items.length === 0) {
          hydrateNearbyFromCacheIfEmpty();
          nearbyState.statusKind = 'warn';
          nearbyState.statusMeta = { type: 'keys', keys: [errKey, 'nearbyOfflineCache'] };
        } else {
          nearbyState.statusKind = 'warn';
          nearbyState.statusMeta = { key: errKey };
        }
        renderNearbyHospitals();
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 120000 }
    );
  }

  function stopLiveTracking({ silent = false } = {}) {
    if (nearbyState.watchId !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(nearbyState.watchId);
    }
    nearbyState.watchId = null;
    if (nearbyState.liveTracking) {
      nearbyState.liveTracking = false;
      if (!silent) showToast(t('liveTrackingOff'));
      updateNearbyMapPreview();
    }
  }

  function toggleLiveTracking() {
    if (nearbyState.liveTracking) {
      stopLiveTracking();
      return;
    }
    if (!('geolocation' in navigator)) {
      nearbyState.statusKind = 'warn';
      nearbyState.statusMeta = { key: 'nearbyGeoUnsupported' };
      renderNearbyHospitals();
      return;
    }
    nearbyState.liveTracking = true;
    nearbyState.mapOpen = true;
    showToast(t('liveTrackingOn'));
    updateNearbyMapPreview();

    nearbyState.watchId = navigator.geolocation.watchPosition(
      pos => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const movedSinceQuery = Number.isFinite(nearbyState.lastQueryLat) && Number.isFinite(nearbyState.lastQueryLon)
          ? haversineKm(nearbyState.lastQueryLat, nearbyState.lastQueryLon, lat, lon)
          : 999;

        nearbyState.lat = lat;
        nearbyState.lon = lon;
        if (nearbyState.items.length > 0) {
          nearbyState.items = nearbyState.items
            .map(item => ({ ...item, distanceKm: haversineKm(lat, lon, item.lat, item.lon) }))
            .sort((a, b) => a.distanceKm - b.distanceKm);
        }
        if (movedSinceQuery > 0.6 && !nearbyState.loading) {
          loadHospitalsAtCoords(lat, lon, { loadingKey: 'searchingArea' });
        } else {
          renderNearbyHospitals();
        }
      },
      err => {
        stopLiveTracking({ silent: true });
        nearbyState.statusKind = 'warn';
        nearbyState.statusMeta = { key: err?.code === 1 ? 'nearbyGeoDenied' : 'nearbyGeoUnavailable' };
        renderNearbyHospitals();
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }
    );
  }

  async function searchHospitalsByQuery(rawQuery) {
    const query = String(rawQuery || '').trim();
    if (!query) {
      showToast(t('hospitalEnterQuery'));
      $('#hospitalSearchInput')?.focus();
      return;
    }
    stopLiveTracking({ silent: true });

    if (nearbyState.activeAbort) nearbyState.activeAbort.abort();
    const controller = new AbortController();
    nearbyState.activeAbort = controller;

    nearbyState.loading = true;
    nearbyState.statusKind = 'loading';
    nearbyState.statusMeta = { key: 'searchingArea' };
    renderNearbyHospitals();

    try {
      const place = await geocodePlaceClient(query, controller.signal);
      if (controller.signal.aborted) return;
      if (nearbyState.activeAbort === controller) nearbyState.activeAbort = null;
      await loadHospitalsAtCoords(place.lat, place.lon, { areaLabel: place.label || query });
    } catch (err) {
      if (err?.name === 'AbortError') return;
      nearbyState.loading = false;
      nearbyState.statusKind = 'error';
      nearbyState.statusMeta = { key: 'nearbyPlaceNotFound' };
      renderNearbyHospitals();
    } finally {
      if (nearbyState.activeAbort === controller) nearbyState.activeAbort = null;
    }
  }

  async function handleEmergencyViewActivated() {
    hydrateNearbyFromCacheIfEmpty();
    renderNearbyHospitals();

    const isFresh = nearbyState.items.length > 0 && (Date.now() - nearbyState.lastFetchedAt < 180000);
    if (isFresh || nearbyState.loading || nearbyState.autoRequestedThisSession) return;

    nearbyState.autoRequestedThisSession = true;
    if (!('geolocation' in navigator)) {
      if (!nearbyState.items.length) {
        nearbyState.statusKind = 'warn';
        nearbyState.statusMeta = { key: 'nearbyGeoUnsupported' };
        renderNearbyHospitals();
      }
      return;
    }

    try {
      if (navigator.permissions?.query) {
        const perm = await navigator.permissions.query({ name: 'geolocation' });
        if (perm.state === 'denied') {
          if (!nearbyState.items.length) {
            nearbyState.statusKind = 'warn';
            nearbyState.statusMeta = { key: 'nearbyGeoDenied' };
            renderNearbyHospitals();
          }
          return;
        }
      }
    } catch {
      // ignore permissions query error and try geolocation directly
    }

    locateAndLoadHospitals();
  }

  // ---------------------------------------------------------------------------
  // Translations & Initial Setup
  // ---------------------------------------------------------------------------
  function applyTranslations() {
    document.documentElement.lang = currentLanguage;
    $$('[data-i18n]').forEach(el => {
      const key = el.dataset.i18n;
      const value = translations[currentLanguage]?.[key] ?? translations.en[key];
      if (value !== undefined) el.innerHTML = value;
    });
    $$('[data-i18n-placeholder]').forEach(el => {
      const key = el.dataset.i18nPlaceholder;
      const value = translations[currentLanguage]?.[key] ?? translations.en[key];
      if (value !== undefined) el.placeholder = value;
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
        reception: 'navReception',
        notifier: 'navNotifier',
        'patient-desk': 'navPatientDesk',
        assistant: 'navAssistant',
        library: 'navLibrary',
        firstaid: 'navFirstAid',
        reminders: 'navReminders',
        emergency: 'navEmergency'
      })[viewName];
      if (navKey) $('#breadcrumbCurrent').textContent = t(navKey);
    }

    updateAiStatusBadge();
    renderReminders();
    renderNearbyHospitals();
    renderChatHistory();
    updateBreathingUI(
      breathingRunning ? ['inhale', 'hold', 'exhale'][breathingStepIdx] : null,
      breathingSecLeft
    );
    if (activeTopicModalKey && !$('#topicModal')?.hidden) {
      const modalData = topicDetails[resolveTopicKey(activeTopicModalKey)];
      if (modalData) {
        $('#modalTitle').textContent = modalData.title[currentLanguage] || modalData.title.en;
        $('#modalBody').innerHTML = modalData.body[currentLanguage] || modalData.body.en;
      }
      stopExplainerSpeech();
      renderExplainerScene(explainerSceneIdx, false);
    }
    document.dispatchEvent(new CustomEvent('healthsakhi:langchange', { detail: { lang: currentLanguage } }));
  }

  // Event bindings
  $$('.nav-item').forEach(btn => btn.addEventListener('click', () => navigate(btn.dataset.view)));
  document.addEventListener('click', event => {
    const goEl = event.target.closest('[data-go]');
    if (goEl) navigate(goEl.dataset.go);
  });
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
      shell.removeAttribute('aria-hidden');
    }

    intro.classList.remove('is-leaving');
    intro.classList.add('is-leaving');
    window.setTimeout(() => {
      intro.hidden = true;
      intro.classList.remove('is-leaving');
      if (targetView === 'assistant') {
        $('#chatInput')?.focus({ preventScroll: true });
      } else {
        $('.nav-item.active')?.focus({ preventScroll: true });
      }
    }, 560);
  }

  function lockToIntro() {
    const intro = $('#introScreen');
    const shell = $('#appShell');
    if (!intro) return;
    intro.hidden = false;
    intro.scrollTop = 0;
    intro.classList.remove('is-leaving');
    document.body.classList.add('intro-active');
    if (shell) {
      shell.classList.add('app-locked');
      shell.setAttribute('aria-hidden', 'true');
    }
  }

  window.HealthSakhiUI = {
    navigate,
    showToast,
    getLanguage: () => currentLanguage,
    escapeHtml,
    enterMainWebsite,
    lockToIntro
  };

  $('#startAppBtn')?.addEventListener('click', () => enterMainWebsite());
  $('#startAskAiBtn')?.addEventListener('click', () => {
    if (window.HealthSakhiPortal?.loginAsGuest) {
      window.HealthSakhiPortal.loginAsGuest('assistant');
    } else {
      enterMainWebsite('assistant');
    }
  });
  $('#startEmergencyBtn')?.addEventListener('click', () => {
    if (window.HealthSakhiPortal?.loginAsGuest) {
      window.HealthSakhiPortal.loginAsGuest('emergency');
    } else {
      enterMainWebsite('emergency');
    }
  });

  // Nearby Hospitals (Emergency View)
  $('#locateHospitalsBtn')?.addEventListener('click', locateAndLoadHospitals);
  $('#liveTrackBtn')?.addEventListener('click', toggleLiveTracking);
  $('#fitMapBoundsBtn')?.addEventListener('click', () => {
    nearbyState.focusHospitalId = null;
    nearbyState.shouldFitBounds = true;
    updateNearbyMapPreview();
  });
  $('#hospitalLocationForm')?.addEventListener('submit', event => {
    event.preventDefault();
    searchHospitalsByQuery($('#hospitalSearchInput')?.value || '');
  });
  $('#hospitalRadiusSelect')?.addEventListener('change', event => {
    const nextRadius = Number(event.target.value) || 5000;
    nearbyState.radiusMeters = nextRadius;
    if (Number.isFinite(nearbyState.lat) && Number.isFinite(nearbyState.lon)) {
      loadHospitalsAtCoords(nearbyState.lat, nearbyState.lon, {
        areaLabel: nearbyState.areaLabel,
        radiusMeters: nextRadius
      });
    }
  });
  $('#nearbyFilterPills')?.addEventListener('click', event => {
    const pill = event.target.closest('[data-hospital-filter]');
    if (!pill) return;
    nearbyState.filter = pill.dataset.hospitalFilter || 'all';
    nearbyState.shouldFitBounds = true;
    $$('#nearbyFilterPills .filter-pill').forEach(p => p.classList.toggle('active', p === pill));
    renderNearbyHospitals();
  });
  $('#toggleHospitalMapBtn')?.addEventListener('click', () => {
    nearbyState.mapOpen = !nearbyState.mapOpen;
    if (nearbyState.mapOpen) nearbyState.shouldFitBounds = true;
    updateNearbyMapPreview();
  });
  $('#closeHospitalMapBtn')?.addEventListener('click', () => {
    nearbyState.mapOpen = false;
    updateNearbyMapPreview();
  });
  $('#nearbyRadarFallback')?.addEventListener('click', event => {
    const pin = event.target.closest('.radar-pin-node');
    if (pin?.dataset.id) selectHospitalOnMap(pin.dataset.id);
  });
  $('#nearbyHospitalsList')?.addEventListener('click', event => {
    const expandBtn = event.target.closest('.nearby-expand-radius-btn');
    if (expandBtn && Number.isFinite(nearbyState.lat) && Number.isFinite(nearbyState.lon)) {
      const radiusEl = $('#hospitalRadiusSelect');
      if (radiusEl) radiusEl.value = '20000';
      loadHospitalsAtCoords(nearbyState.lat, nearbyState.lon, {
        areaLabel: nearbyState.areaLabel,
        radiusMeters: 20000
      });
      return;
    }
    const mapBtn = event.target.closest('.hospital-map-btn');
    if (!mapBtn) return;
    const lat = Number(mapBtn.dataset.lat);
    const lon = Number(mapBtn.dataset.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    nearbyState.mapOpen = true;
    selectHospitalOnMap(mapBtn.dataset.id || '', { fly: true });
    $('#nearbyMapWrap')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 960 && $('#sidebar')?.classList.contains('open')) {
      setSidebarOpen(false);
    }
    if (leafletMapState.map && nearbyState.mapOpen && $('#view-emergency')?.classList.contains('active')) {
      leafletMapState.map.invalidateSize();
    }
  });
  document.addEventListener('healthsakhi:navigate', event => {
    if (event.detail?.viewName === 'emergency') {
      window.setTimeout(() => {
        if (!document.body.classList.contains('intro-active')) {
          handleEmergencyViewActivated();
          if (leafletMapState.map && nearbyState.mapOpen) {
            leafletMapState.map.invalidateSize();
          }
        }
      }, 60);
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
  $('#explainerPlayPauseBtn')?.addEventListener('click', toggleExplainerPlayback);
  $('#explainerListenBtn')?.addEventListener('click', toggleExplainerSpeech);
  $('#explainerTimeline')?.addEventListener('click', event => {
    const seg = event.target.closest('[data-scene]');
    if (!seg) return;
    const targetIdx = Number(seg.dataset.scene);
    if (Number.isNaN(targetIdx)) return;
    stopExplainerSpeech();
    renderExplainerScene(targetIdx, true);
    if (explainerPlaying) startExplainerLoop();
  });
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
