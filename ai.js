(() => {
  'use strict';

  /**
   * HealthSakhi AI Engine & API Adapter
   * ---------------------------------------------------------
   * Ready for live API integration:
   * Simply paste your API key / endpoint below OR configure
   * it directly inside the app via the AI Settings modal.
   *
   * Supported providers:
   *  - 'local'  : Built-in intelligent bilingual awareness engine (no API needed)
   *  - 'openai' : OpenAI-compatible Chat Completions (OpenAI, Groq, OpenRouter, Ollama)
   *  - 'gemini' : Google Gemini API (generateContent / streamGenerateContent)
   *  - 'custom' : Your own backend proxy / webhook endpoint
   */
  const DEFAULT_CONFIG = {
    provider: 'local',
    apiKey: '',
    endpoint: '',
    model: '',
    temperature: 0.35,
    maxTokens: 750,
    stream: true
  };

  if (typeof window.HEALTHSAKHI_AI_CONFIG === 'object' && window.HEALTHSAKHI_AI_CONFIG !== null) {
    Object.assign(DEFAULT_CONFIG, window.HEALTHSAKHI_AI_CONFIG);
  }

  const CONFIG_STORAGE_KEY = 'healthsakhi.ai.config.v1';

  const PROVIDER_DEFAULTS = {
    local: {
      label: 'Smart Local AI',
      endpoint: '',
      model: 'healthsakhi-local-v2'
    },
    openai: {
      label: 'OpenAI-Compatible API',
      endpoint: 'https://api.openai.com/v1/chat/completions',
      model: 'gpt-4o-mini'
    },
    gemini: {
      label: 'Google Gemini API',
      endpoint: 'https://generativelanguage.googleapis.com/v1beta',
      model: 'gemini-2.5-flash'
    },
    custom: {
      label: 'Custom Proxy Endpoint',
      endpoint: '',
      model: 'default'
    }
  };

  function getConfig() {
    let saved = {};
    try {
      const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
      if (raw) saved = JSON.parse(raw) || {};
    } catch {
      saved = {};
    }
    const merged = { ...DEFAULT_CONFIG, ...saved };
    if (!PROVIDER_DEFAULTS[merged.provider]) merged.provider = 'local';
    if (!merged.model) merged.model = PROVIDER_DEFAULTS[merged.provider].model;
    if (!merged.endpoint) merged.endpoint = PROVIDER_DEFAULTS[merged.provider].endpoint;
    return merged;
  }

  function saveConfig(partial) {
    const current = getConfig();
    const next = { ...current, ...partial };
    if (partial.provider && !partial.endpoint) {
      next.endpoint = PROVIDER_DEFAULTS[partial.provider]?.endpoint || '';
    }
    if (partial.provider && !partial.model) {
      next.model = PROVIDER_DEFAULTS[partial.provider]?.model || '';
    }
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(next));
    return next;
  }

  function resetConfig() {
    localStorage.removeItem(CONFIG_STORAGE_KEY);
    return getConfig();
  }

  function isLiveConfigured(cfg = getConfig()) {
    if (cfg.provider === 'local') return false;
    if (cfg.provider === 'custom') return Boolean(cfg.endpoint && cfg.endpoint.trim());
    return Boolean(cfg.apiKey && cfg.apiKey.trim());
  }

  function buildSystemPrompt(lang = 'en') {
    const langDirective = lang === 'hi'
      ? 'Respond in clear, warm, accessible Hindi (Devanagari script), unless the user explicitly asks for English or Hinglish.'
      : 'Respond in clear, warm, accessible English (or match Hindi/Hinglish if the user writes in Hindi/Hinglish).';

    return [
      'You are HealthSakhi AI, an educational, bilingual (English and Hindi) everyday health-awareness companion designed for users in India.',
      langDirective,
      'CORE SAFETY RULES:',
      '1. Provide general preventive health awareness, wellness habits, and educational guidance only.',
      '2. NEVER diagnose diseases, interpret personal test reports definitively, or recommend specific medicines or dosages.',
      '3. If the user describes severe or emergency red-flag symptoms (chest pain, difficulty breathing, stroke signs, severe bleeding, unconsciousness, poisoning, severe allergic reaction, or self-harm/suicide thoughts), immediately advise calling 112 in India (or Tele-MANAS 14416 for mental health crisis) and seeking urgent professional medical care.',
      '4. For personal symptoms, encourage consulting a qualified healthcare professional while sharing safe general comfort awareness and helpful questions to prepare for their doctor.',
      '5. Formatting: Use clean markdown headings or short bold section labels and concise bullet points. Do NOT use any emojis anywhere in your response.'
    ].join('\n');
  }

  // ---------------------------------------------------------------------------
  // Bilingual Knowledge Base (Zero emojis, rich structured educational guidance)
  // ---------------------------------------------------------------------------
  const KNOWLEDGE_BASE = {
    hydration: {
      keywords: [
        ['dehydrat', 4], ['hydration', 4], ['water', 3], ['thirst', 3], ['fluid', 3],
        ['ors', 4], ['electrolyte', 4], ['urine', 2], ['dry mouth', 3],
        ['पानी', 4], ['हाइड्रेशन', 4], ['निर्जलीकरण', 4], ['डिहाइड्रेशन', 4], ['प्यास', 3], ['ओआरएस', 4],
        ['pani', 3], ['pyas', 3], ['kam pani', 4]
      ],
      relatedView: 'library',
      relatedTopic: 'hydration',
      en: {
        title: 'Hydration & Fluid Balance',
        overview: 'Water helps regulate body temperature, support digestion, cushion joints, and keep daily energy steady. Needs vary with climate, physical activity, age, and health status.',
        steps: [
          'Keep safe drinking water within reach and sip regularly rather than waiting until you feel very thirsty.',
          'Increase intake during hot weather, outdoor work, sweating, or exercise.',
          'Include hydrating foods like cucumber, watermelon, citrus, soups, and buttermilk.',
          'Watch pale-yellow urine as a simple everyday sign of adequate hydration.'
        ],
        avoid: [
          'Do not rely heavily on sugary sodas, excess caffeine, or energy drinks for daily hydration.',
          'Avoid suddenly forcing extreme amounts of water if a doctor has advised fluid restriction for kidney or heart conditions.'
        ],
        seekCare: 'Seek urgent medical help if someone shows confusion, dizziness when standing, inability to keep fluids down, sunken eyes, very little urination, or fainting.',
        followUps: ['How to make safe ORS awareness', 'Heat safety tips', 'When is dehydration urgent?']
      },
      hi: {
        title: 'पानी और हाइड्रेशन',
        overview: 'पानी शरीर के तापमान को संतुलित रखने, पाचन में मदद करने और रोज़मर्रा की ऊर्जा बनाए रखने के लिए आवश्यक है। ज़रूरत मौसम, गतिविधि, उम्र और स्वास्थ्य के अनुसार बदलती है।',
        steps: [
          'साफ पीने का पानी पास रखें और बहुत प्यास लगने का इंतज़ार किए बिना थोड़ी-थोड़ी देर में पिएँ।',
          'गर्मी, धूप में काम, पसीना आने या व्यायाम के दौरान पानी की मात्रा बढ़ाएँ।',
          'खीरा, तरबूज, छाछ, नारियल पानी और सूप जैसे तरल-समृद्ध विकल्प शामिल करें।',
          'हल्का पीला या साफ पेशाब आमतौर पर पर्याप्त हाइड्रेशन का संकेत होता है।'
        ],
        avoid: [
          'रोज़ाना की प्यास बुझाने के लिए ज़्यादा मीठे कोल्ड ड्रिंक्स या अत्यधिक कैफीन पर निर्भर न रहें।',
          'यदि डॉक्टर ने किडनी या हृदय की स्थिति के कारण तरल सीमित रखने को कहा है, तो उनकी सलाह का पालन करें।'
        ],
        seekCare: 'यदि किसी व्यक्ति को भ्रम, चक्कर, बेहोशी, तरल न निगल पाने, बहुत कम पेशाब या अत्यधिक कमजोरी हो, तो तुरंत चिकित्सा सहायता लें।',
        followUps: ['गर्मी से बचाव के उपाय', 'हाइड्रेशन की कमी के चेतावनी संकेत', 'संतुलित भोजन के टिप्स']
      }
    },

    heat: {
      keywords: [
        ['heat', 3], ['heatstroke', 5], ['sunstroke', 5], ['summer', 2], ['loo', 4], ['sweat', 2], ['sunburn', 3],
        ['गर्मी', 3], ['लू', 5], ['धूप', 3], ['पसीना', 2],
        ['garmi', 3], ['dhoop', 3], ['pasina', 2]
      ],
      relatedView: 'firstaid',
      en: {
        title: 'Heat Exhaustion & Sun Safety',
        overview: 'High heat and humidity can strain the body quickly, especially during peak afternoon sun. Early cooling and hydration help prevent severe heat illness.',
        steps: [
          'Move to shade or a cool, ventilated space during peak heat hours (typically noon to 4 PM).',
          'Wear loose, light-coloured breathable cotton clothing and protect your head outdoors.',
          'Sip cool water regularly and loosen tight layers if feeling overheated.',
          'Use cool damp cloths on the neck, armpits, and forehead if someone feels heat-fatigued and is fully alert.'
        ],
        avoid: [
          'Never give fluids to someone who is confused, drowsy, vomiting continuously, or unconscious.',
          'Never leave children, older adults, or pets inside parked vehicles.'
        ],
        seekCare: 'Call 112 immediately if someone has confusion, slurred speech, fainting, seizures, stopped sweating with very hot skin, or body temperature above unsafe levels.',
        followUps: ['Hydration tips', 'Open First-Aid guide', 'Emergency warning signs']
      },
      hi: {
        title: 'गर्मी और लू से बचाव',
        overview: 'तेज़ गर्मी और उमस शरीर पर जल्दी असर डाल सकती है, खासकर दोपहर की धूप में। समय पर ठंडक और पानी गंभीर हीट-स्ट्रोक से बचाव में मदद करते हैं।',
        steps: [
          'दोपहर की तेज़ धूप (लगभग 12 से 4 बजे) में छायादार या हवादार जगह पर रहें।',
          'हल्के रंग के ढीले सूती कपड़े पहनें और बाहर निकलते समय सिर ढकें।',
          'नियमित रूप से पानी पिएँ और गर्मी लगने पर तंग कपड़े ढीले करें।',
          'यदि व्यक्ति पूरी तरह होश में है, तो माथे और गर्दन पर ठंडी गीली पट्टी रखें।'
        ],
        avoid: [
          'भ्रमित, अत्यधिक सुस्त या बेहोश व्यक्ति को कुछ भी पीने के लिए न दें।',
          'बच्चों या बुज़ुर्गों को कभी भी बंद खड़ी गाड़ी में न छोड़ें।'
        ],
        seekCare: 'भ्रम, बेहोशी, दौरे, तेज़ शरीर का तापमान या बहुत गर्म त्वचा दिखने पर तुरंत 112 पर कॉल करें।',
        followUps: ['पानी और हाइड्रेशन के टिप्स', 'प्राथमिक उपचार देखें', 'आपातकालीन संकेत']
      }
    },

    hygiene: {
      keywords: [
        ['hygiene', 4], ['hand', 3], ['wash', 3], ['soap', 3], ['germ', 3], ['sanitiz', 3], ['clean', 2],
        ['स्वच्छता', 4], ['हाथ धो', 4], ['साबुन', 3], ['कीटाणु', 3], ['सफाई', 3],
        ['haath', 3], ['safai', 3], ['sabun', 3]
      ],
      relatedView: 'library',
      relatedTopic: 'hygiene',
      en: {
        title: 'Hand Hygiene & Germ Prevention',
        overview: 'Consistent handwashing with soap and clean running water is one of the simplest, most effective everyday ways to reduce stomach and respiratory infections.',
        steps: [
          'Wash with soap and clean running water for at least 20 seconds.',
          'Rub palms, backs of hands, between fingers, thumbs, and under nails.',
          'Prioritise handwashing before cooking or eating, after toilet use, after coughing/sneezing, and after handling waste or public surfaces.',
          'Use an alcohol-based hand rub when soap and water are unavailable and hands are not visibly soiled.'
        ],
        avoid: [
          'Avoid touching your eyes, nose, and mouth with unwashed hands.',
          'Do not skip drying hands with a clean towel or air-drying.'
        ],
        seekCare: 'If frequent infections, persistent skin irritation on hands, or signs of wound infection (spreading redness, warmth, pus) occur, consult a healthcare professional.',
        followUps: ['Food & water safety', 'Cold & cough prevention', 'Balanced nutrition']
      },
      hi: {
        title: 'हाथों की स्वच्छता और बचाव',
        overview: 'साबुन और साफ बहते पानी से नियमित हाथ धोना पेट और सांस से जुड़े संक्रमणों को कम करने के सबसे प्रभावी तरीकों में से एक है।',
        steps: [
          'कम से कम 20 सेकंड तक साबुन और साफ पानी से हाथ धोएँ।',
          'हथेलियों, हाथों के पीछे, उँगलियों के बीच, अंगूठों और नाखूनों के आसपास अच्छी तरह रगड़ें।',
          'खाना बनाने या खाने से पहले, शौचालय के बाद, खाँसने-छींकने के बाद और बाहर से आने पर हाथ जरूर धोएँ।',
          'साबुन-पानी उपलब्ध न हो और हाथ दिखने में गंदे न हों, तो हैंड सैनिटाइज़र का उपयोग करें।'
        ],
        avoid: [
          'बिना धुले हाथों से आँख, नाक या मुँह छूने से बचें।',
          'हाथ धोने के बाद साफ तौलिये से सुखाना न भूलें।'
        ],
        seekCare: 'यदि बार-बार संक्रमण हो, त्वचा में लगातार जलन रहे या किसी घाव में लालिमा व सूजन बढ़े, तो डॉक्टर से मिलें।',
        followUps: ['मौसमी बीमारियों से बचाव', 'संतुलित पोषण', 'स्वास्थ्य लाइब्रेरी देखें']
      }
    },

    nutrition: {
      keywords: [
        ['nutrition', 4], ['food', 3], ['diet', 4], ['eat', 2], ['meal', 3], ['protein', 3], ['vitamin', 3], ['iron', 3], ['calcium', 3], ['fruit', 3], ['vegetable', 3], ['thali', 3],
        ['पोषण', 4], ['खाना', 3], ['भोजन', 4], ['आहार', 4], ['फल', 3], ['सब्जी', 3], ['सब्ज़ी', 3], ['प्रोटीन', 3], ['विटामिन', 3],
        ['khana', 3], ['bhojan', 3], ['taqat', 2], ['kamzori', 2]
      ],
      relatedView: 'library',
      relatedTopic: 'nutrition',
      en: {
        title: 'Balanced Nutrition & Everyday Meals',
        overview: 'A varied, balanced plate supports immunity, steady energy, and long-term metabolic health without needing complicated or expensive diets.',
        steps: [
          'Fill roughly half your plate with seasonal vegetables and whole fruits of different colours.',
          'Include quality protein daily: dal/pulses, rajma, chana, curd/paneer, soy, eggs, fish, or nuts/seeds.',
          'Prefer whole grains like whole wheat roti, millets (jowar, bajra, ragi), oats, or brown/unpolished rice.',
          'Keep meal timings steady and pair iron-rich foods (greens, pulses) with vitamin C (lemon, amla) to aid absorption.'
        ],
        avoid: [
          'Limit ultra-processed snacks, excess added sugar, deep-fried foods, and high-salt packaged items.',
          'Avoid skipping meals or following extreme crash diets without medical guidance.'
        ],
        seekCare: 'Consult a qualified doctor or registered dietitian for unexplained weight loss, persistent fatigue, anaemia symptoms, pregnancy nutrition, or diabetes/kidney meal planning.',
        followUps: ['Blood sugar awareness', 'Blood pressure habits', 'Hydration guide']
      },
      hi: {
        title: 'संतुलित पोषण और रोज़ का भोजन',
        overview: 'विविधता से भरी संतुलित थाली शरीर की रोग-प्रतिरोधक क्षमता और रोज़मर्रा की ऊर्जा बनाए रखने में मदद करती है।',
        steps: [
          'अपनी थाली का लगभग आधा हिस्सा अलग-अलग रंग की मौसमी सब्ज़ियों और ताज़े फलों से भरें।',
          'दैनिक प्रोटीन शामिल करें: दालें, राजमा, चना, दही, पनीर, सोया, अंडा, मेवे या बीज।',
          'साबुत अनाज जैसे गेहूँ की रोटी, ज्वार, बाजरा, रागी, ओट्स या बिना पॉलिश चावल को प्राथमिकता दें।',
          'भोजन का समय नियमित रखें और आयरन युक्त आहार के साथ नींबू या आंवला जैसे विटामिन C स्रोत लें।'
        ],
        avoid: [
          'अधिक चीनी, ज़्यादा नमक वाले पैकेट स्नैक्स और बार-बार तले हुए खाने से बचें।',
          'बिना विशेषज्ञ सलाह के अत्यधिक क्रैश डाइट या भोजन छोड़ने से बचें।'
        ],
        seekCare: 'अचानक वजन घटने, लगातार थकान, खून की कमी के लक्षण, गर्भावस्था या शुगर-बीपी के विशेष आहार के लिए डॉक्टर या डाइटिशियन से सलाह लें।',
        followUps: ['शुगर और ब्लड प्रेशर की जानकारी', 'पानी और हाइड्रेशन', 'अच्छी नींद की आदतें']
      }
    },

    vaccination: {
      keywords: [
        ['vaccin', 5], ['immuni', 4], ['shot', 2], ['booster', 3], ['tetanus', 3], ['flu shot', 4],
        ['टीका', 5], ['टीकाकरण', 5], ['वैक्सीन', 5], ['टिटनेस', 4],
        ['teeka', 4], ['tika', 4], ['vaccine', 5]
      ],
      relatedView: 'library',
      relatedTopic: 'vaccination',
      en: {
        title: 'Vaccination & Immunization Awareness',
        overview: 'Vaccines train the immune system to recognise and fight specific preventable infections safely, protecting both individuals and families.',
        steps: [
          'Keep both physical and digital vaccination records safe for children, adults, and older family members.',
          'Check routine immunization schedules with your local public-health centre (PHC), paediatrician, or doctor.',
          'Ask your clinician about adult boosters, pregnancy vaccines (such as Td/Tdap as advised), travel vaccines, or tetanus updates after injuries.'
        ],
        avoid: [
          'Do not rely on unverified social media claims or skip scheduled doses without discussing with your doctor.',
          'Never self-decide vaccine eligibility if you have severe allergies or immune conditions.'
        ],
        seekCare: 'Seek prompt medical care after any vaccine if there is difficulty breathing, swelling of the face/throat, hives, high fever, or unusual severe reactions.',
        followUps: ['Hand hygiene & prevention', 'Minor cuts & tetanus awareness', 'Fever awareness']
      },
      hi: {
        title: 'टीकाकरण की जानकारी',
        overview: 'टीके शरीर की रोग-प्रतिरोधक क्षमता को कुछ गंभीर संक्रामक रोगों से लड़ने के लिए तैयार करते हैं और पूरे परिवार की सुरक्षा में मदद करते हैं।',
        steps: [
          'बच्चों, वयस्कों और बुज़ुर्गों का टीकाकरण रिकॉर्ड सुरक्षित रखें।',
          'अपने नजदीकी स्वास्थ्य केंद्र या डॉक्टर से उम्र, गर्भावस्था या यात्रा के अनुसार सुझाए गए टीकों की जानकारी लें।',
          'किसी चोट या कट लगने पर टिटनेस बूस्टर की ज़रूरत के बारे में डॉक्टर से पूछें।'
        ],
        avoid: [
          'अफवाहों या बिना प्रमाणित जानकारी के आधार पर टीकाकरण न छोड़ें।',
          'एलर्जी या विशेष स्वास्थ्य स्थिति होने पर डॉक्टर को बताए बिना टीका न लगवाएँ।'
        ],
        seekCare: 'टीके के बाद चेहरे-गले में सूजन, सांस लेने में कठिनाई, तेज़ बुखार या गंभीर एलर्जी दिखे तो तुरंत चिकित्सा सहायता लें।',
        followUps: ['हाथों की स्वच्छता', 'बुखार की जानकारी', 'कट और घाव की प्राथमिक देखभाल']
      }
    },

    sleep: {
      keywords: [
        ['sleep', 4], ['insomnia', 4], ['bedtime', 3], ['nap', 2], ['snor', 3], ['tired', 2], ['rest', 2],
        ['नींद', 5], ['सोना', 3], ['अनिद्रा', 4], ['थकान', 2],
        ['neend', 4], ['sona', 3], ['raat ko', 2]
      ],
      relatedView: 'library',
      relatedTopic: 'sleep',
      en: {
        title: 'Healthy Sleep & Rest Habits',
        overview: 'Consistent, restorative sleep supports mood, memory, immunity, blood pressure balance, and daytime focus.',
        steps: [
          'Keep a steady wake-up and bedtime schedule, even on weekends.',
          'Create a 30-minute screen-free wind-down routine (dim light, calm reading, or slow breathing).',
          'Keep your bedroom cool, quiet, and dark; get natural morning daylight within an hour of waking.',
          'Avoid heavy meals, intense exercise, and caffeine in the late afternoon or close to bedtime.'
        ],
        avoid: [
          'Do not take over-the-counter sleeping pills or someone else’s sedatives without a doctor’s prescription.',
          'Avoid scrolling bright phone screens in bed.'
        ],
        seekCare: 'Talk to a healthcare professional if difficulty sleeping lasts several weeks, causes severe daytime sleepiness, or comes with loud gasping/snoring.',
        followUps: ['Stress & calm breathing', 'Screen & eye care', 'Everyday movement']
      },
      hi: {
        title: 'अच्छी नींद और आराम की आदतें',
        overview: 'नियमित और गहरी नींद मानसिक ताज़गी, रोग-प्रतिरोधक क्षमता, मूड और हृदय स्वास्थ्य के लिए बेहद ज़रूरी है।',
        steps: [
          'सप्ताह के सभी दिनों में सोने और जागने का समय लगभग एक जैसा रखें।',
          'सोने से 30 मिनट पहले स्क्रीन बंद करें और शांत दिनचर्या (धीमी साँसें या हल्का पढ़ना) अपनाएँ।',
          'सोने का कमरा शांत, अंधेरा और आरामदायक रखें; सुबह की प्राकृतिक धूप लें।',
          'शाम के बाद चाय-कॉफी और सोने से ठीक पहले भारी भोजन से बचें।'
        ],
        avoid: [
          'बिना डॉक्टर की सलाह के नींद की गोलियाँ या किसी और की दवा न लें।',
          'बिस्तर पर लेटकर देर रात तक मोबाइल स्क्रीन देखने से बचें।'
        ],
        seekCare: 'यदि नींद न आने की समस्या कई हफ्तों तक रहे, दिन में बहुत सुस्ती रहे या सोते समय तेज़ खर्राटों के साथ साँस रुके, तो डॉक्टर से मिलें।',
        followUps: ['तनाव कम करने के उपाय', 'आँखों और स्क्रीन की देखभाल', 'रोज़ाना गतिविधि']
      }
    },

    movement: {
      keywords: [
        ['exercise', 4], ['walk', 3], ['workout', 4], ['yoga', 4], ['stretch', 3], ['fitness', 3], ['activity', 3], ['movement', 4], ['posture', 3], ['back stiffness', 3],
        ['व्यायाम', 4], ['चलना', 3], ['योग', 4], ['कसरत', 4], ['गतिविधि', 3], ['टहलना', 3],
        ['kasrat', 4], ['chalna', 3], ['walk', 3]
      ],
      relatedView: 'library',
      relatedTopic: 'movement',
      en: {
        title: 'Everyday Physical Activity & Movement',
        overview: 'Regular, comfortable movement helps heart health, joint mobility, blood sugar balance, mood, and sleep quality.',
        steps: [
          'Start at a comfortable pace—a brisk 15–30 minute walk, gentle yoga, cycling, or household movement counts.',
          'Break up long sitting hours by standing or stretching for 2–3 minutes every hour.',
          'Warm up gently before vigorous activity and stay hydrated.',
          'Pick activities you genuinely enjoy so consistency feels natural.'
        ],
        avoid: [
          'Do not push through sharp joint pain, chest discomfort, dizziness, or unusual shortness of breath.',
          'Avoid jumping abruptly into intense routines without gradual progression.'
        ],
        seekCare: 'Stop immediately and seek medical evaluation if movement triggers chest pain/tightness, faintness, palpitations, or severe breathlessness.',
        followUps: ['Healthy sleep habits', 'Heart & BP awareness', 'Hydration guide']
      },
      hi: {
        title: 'रोज़ाना शारीरिक गतिविधि और योग',
        overview: 'नियमित और आरामदायक शारीरिक गतिविधि हृदय स्वास्थ्य, जोड़ों की लचीलेपन, ब्लड शुगर नियंत्रण और अच्छी नींद में मदद करती है।',
        steps: [
          'अपनी क्षमता के अनुसार शुरुआत करें—रोज़ 15–30 मिनट तेज़ चलना, हल्का योग, स्ट्रेचिंग या साइकिल चलाना लाभकारी है।',
          'लंबे समय तक बैठने पर हर घंटे 2–3 मिनट उठकर हल्की स्ट्रेचिंग करें।',
          'गतिविधि से पहले हल्का वॉर्म-अप करें और पर्याप्त पानी पिएँ।'
        ],
        avoid: [
          'तेज़ दर्द, सीने में बेचैनी, चक्कर या असामान्य साँस फूलने पर व्यायाम जारी न रखें।',
          'अचानक बहुत भारी कसरत शुरू करने के बजाय धीरे-धीरे समय बढ़ाएँ।'
        ],
        seekCare: 'यदि चलने या कसरत के दौरान सीने में दर्द, चक्कर, बेहोशी जैसा लगना या तेज़ साँस फूलना हो, तो तुरंत रुकें और डॉक्टर से मिलें।',
        followUps: ['अच्छी नींद की आदतें', 'ब्लड प्रेशर जागरूकता', 'संतुलित पोषण']
      }
    },

    fever: {
      keywords: [
        ['fever', 5], ['temperature', 4], ['chills', 3], ['shiver', 3], ['pyrexia', 4],
        ['बुखार', 5], ['तापमान', 3], ['कंपकंपी', 3], ['ठंड लग', 3],
        ['bukhar', 5], ['bukhaar', 5], ['tapman', 3], ['thandi lag', 3]
      ],
      en: {
        title: 'Fever Awareness & Safe Monitoring',
        overview: 'Fever is the body’s common response to infection or inflammation. Comfort care and timely medical checkups matter more than guessing the cause.',
        steps: [
          'Rest in a comfortable, well-ventilated room wearing light breathable clothing.',
          'Drink fluids regularly (water, clear soups, ORS if needed) to replace moisture lost through warmth and sweating.',
          'Check and note your temperature, how long the fever has lasted, and any other symptoms to share with a doctor.'
        ],
        avoid: [
          'Do not sponge with ice-cold water or alcohol, and do not bundle under heavy blankets while shivering aggressively if it worsens overheating.',
          'Do not take leftover antibiotics or mix multiple fever medicines without a doctor or pharmacist’s advice.'
        ],
        seekCare: 'Seek prompt medical care for fever lasting over 2–3 days, very high temperature, fever in infants under 3 months, pregnancy, elderly adults, or with severe headache, rash, stiff neck, persistent vomiting, confusion, or breathing difficulty.',
        followUps: ['When should a doctor see a fever?', 'Hydration & ORS tips', 'Seasonal dengue/malaria prevention']
      },
      hi: {
        title: 'बुखार की समझ और सुरक्षित देखभाल',
        overview: 'बुखार आमतौर पर किसी संक्रमण या सूजन के प्रति शरीर की प्रतिक्रिया होती है। कारण का अंदाज़ा लगाने के बजाय आराम, तरल पदार्थ और समय पर डॉक्टर की सलाह महत्वपूर्ण है।',
        steps: [
          'हवादार, आरामदायक कमरे में आराम करें और हल्के सूती कपड़े पहनें।',
          'पसीने और गर्मी से होने वाली पानी की कमी पूरी करने के लिए नियमित पानी, सूप या तरल पदार्थ लें।',
          'डॉक्टर को बताने के लिए तापमान, बुखार की अवधि और साथ दिखने वाले अन्य लक्षण नोट करें।'
        ],
        avoid: [
          'बर्फ के ठंडे पानी या अल्कोहल से पट्टी न करें और बिना सलाह के बची हुई एंटीबायोटिक दवाएँ न खाएँ।',
          'अलग-अलग दवाओं को बिना डॉक्टर या फार्मासिस्ट की सलाह के न मिलाएँ।'
        ],
        seekCare: 'यदि बुखार 2–3 दिन से अधिक रहे, बहुत तेज़ हो, छोटे शिशु, गर्भवती महिला या बुज़ुर्ग को हो, या साथ में रैश, गर्दन में अकड़न, लगातार उल्टी, भ्रम या साँस की कठिनाई हो, तो तुरंत डॉक्टर से मिलें।',
        followUps: ['मौसमी बीमारी से बचाव', 'पानी और हाइड्रेशन', 'सर्दी-खाँसी की जानकारी']
      }
    },

    cold: {
      keywords: [
        ['cold', 4], ['cough', 4], ['flu', 4], ['sore throat', 4], ['runny nose', 4], ['sneez', 3], ['throat', 2], ['congestion', 3], ['mucus', 3],
        ['सर्दी', 4], ['जुकाम', 4], ['खांसी', 4], ['खाँसी', 4], ['गले में खराश', 4], ['छींक', 3],
        ['sardi', 4], ['jukam', 4], ['zukam', 4], ['khansi', 4], ['gala kharab', 4]
      ],
      en: {
        title: 'Cold, Cough & Respiratory Comfort',
        overview: 'Most mild viral colds improve with rest, hydration, and hygiene, though symptoms can resemble other respiratory infections.',
        steps: [
          'Rest well and drink warm fluids like water, clear broth, or herbal infusions to soothe throat dryness.',
          'Practice respiratory etiquette: cover coughs/sneezes with a tissue or elbow and wash hands frequently.',
          'Use safe steam inhalation or saline nasal comfort if advised, keeping hot water safely away from children.'
        ],
        avoid: [
          'Avoid smoking, dusty air, or taking antibiotics without a prescription (antibiotics do not treat viral colds).',
          'Avoid giving honey to infants under 1 year old.'
        ],
        seekCare: 'Consult a doctor if symptoms worsen after 5–7 days, fever returns, or you have asthma/heart/lung conditions. Call 112 immediately for chest pain, wheezing/shortness of breath, bluish lips, or confusion.',
        followUps: ['Hand hygiene steps', 'Fever awareness', 'Emergency breathing signs']
      },
      hi: {
        title: 'सर्दी, जुकाम और खाँसी की देखभाल',
        overview: 'सामान्य वायरल जुकाम आमतौर पर आराम, तरल पदार्थ और स्वच्छता से धीरे-धीरे बेहतर होता है, हालांकि लक्षण अन्य संक्रमणों से मिल सकते हैं।',
        steps: [
          'पर्याप्त आराम करें और गले को आराम देने के लिए गुनगुना पानी, सूप या तरल पदार्थ पिएँ।',
          'खाँसते या छींकते समय रूमाल/टिश्यू या कोहनी का उपयोग करें और हाथ नियमित धोएँ।',
          'सुरक्षित दूरी से सादी भाप लेने से बंद नाक में आराम मिल सकता है (बच्चों को गर्म पानी से दूर रखें)।'
        ],
        avoid: [
          'धुएँ और धूल से बचें और बिना डॉक्टर की सलाह के एंटीबायोटिक न लें।',
          'एक वर्ष से छोटे शिशु को शहद न दें।'
        ],
        seekCare: 'यदि लक्षण 5–7 दिनों में ठीक न हों या बढ़ें तो डॉक्टर से मिलें। सीने में दर्द, साँस फूलने या बहुत कमजोरी पर तुरंत 112 पर कॉल करें।',
        followUps: ['बुखार की जानकारी', 'हाथों की स्वच्छता', 'आपातकालीन संकेत']
      }
    },

    headache: {
      keywords: [
        ['headache', 5], ['migraine', 5], ['head ache', 5], ['head pain', 4],
        ['सिर दर्द', 5], ['सिरदर्द', 5], ['माइग्रेन', 5],
        ['sar dard', 5], ['sir dard', 5], ['sirdard', 5]
      ],
      en: {
        title: 'Headache Awareness & Common Triggers',
        overview: 'Everyday headaches are often linked to dehydration, eye strain, skipped meals, stress, or poor sleep—but sudden severe headaches need urgent evaluation.',
        steps: [
          'Rest in a quiet, dimly lit space and take a break from bright screens.',
          'Drink water if you may be dehydrated and avoid skipping regular meals.',
          'Note triggers like sleep loss, neck tension, heat, or prolonged screen time.'
        ],
        avoid: [
          'Do not take frequent painkillers daily without medical advice, as overuse can worsen headaches.',
          'Do not ignore sudden, unusual, or escalating headaches.'
        ],
        seekCare: 'Seek emergency care immediately for a sudden "worst-ever" headache, headache with fever and stiff neck, vision changes, confusion, weakness/numbness on one side, or after a head injury.',
        followUps: ['Eye & screen care', 'Hydration guide', 'Emergency stroke signs']
      },
      hi: {
        title: 'सिरदर्द की समझ और सामान्य कारण',
        overview: 'रोज़मर्रा का सिरदर्द अक्सर पानी की कमी, नींद पूरी न होने, तनाव, भूख या स्क्रीन की थकान से जुड़ा होता है—लेकिन अचानक तेज़ सिरदर्द पर तुरंत जाँच ज़रूरी है।',
        steps: [
          'शांत और कम रोशनी वाले कमरे में थोड़ा आराम करें और मोबाइल-स्क्रीन से ब्रेक लें।',
          'पर्याप्त पानी पिएँ और समय पर हल्का संतुलित भोजन लें।',
          'सिरदर्द के संभावित कारण जैसे नींद की कमी, धूप या गर्दन के तनाव पर ध्यान दें।'
        ],
        avoid: [
          'बिना डॉक्टर की सलाह के रोज़-रोज़ दर्द की गोलियाँ न लें।',
          'अचानक होने वाले असामान्य या तेज़ सिरदर्द को नज़रअंदाज़ न करें।'
        ],
        seekCare: 'अचानक बेहद तेज़ सिरदर्द, तेज़ बुखार व गर्दन में अकड़न, धुंधला दिखना, बोलने में दिक्कत, एक तरफ कमजोरी या सिर की चोट के बाद सिरदर्द हो तो तुरंत 112 या डॉक्टर से मदद लें।',
        followUps: ['आँखों की देखभाल', 'तनाव कम करने के उपाय', 'अच्छी नींद की आदतें']
      }
    },

    digestion: {
      keywords: [
        ['stomach', 4], ['acidity', 5], ['acid', 3], ['heartburn', 4], ['gas', 3], ['bloat', 3], ['diarr', 5], ['loose motion', 5], ['vomit', 4], ['nausea', 4], ['constipat', 4], ['indigestion', 4], ['gut', 3],
        ['पेट', 4], ['एसिडिटी', 5], ['गैस', 4], ['उल्टी', 4], ['दस्त', 5], ['कब्ज', 4], ['कब्ज़', 4], ['अपच', 4],
        ['pet', 4], ['acidity', 5], ['ulti', 4], ['dast', 5], ['kabz', 4], ['hazma', 3]
      ],
      en: {
        title: 'Digestive Comfort, Acidity & Hydration',
        overview: 'Digestive upset such as mild acidity, bloating, constipation, or loose motions often relates to meal timing, hydration, and food hygiene.',
        steps: [
          'For loose motions or mild vomiting, take small frequent sips of safe water or clean Oral Rehydration Solution (ORS) to prevent dehydration.',
          'Choose simple, freshly cooked light foods (khichdi, curd-rice, toast, bananas) as tolerated.',
          'For acidity or fullness: eat smaller portions, stay upright for 2–3 hours after meals, and include fibre + water for constipation.'
        ],
        avoid: [
          'Avoid street food of uncertain hygiene, spicy/oily foods during upset stomach, and excess tea/coffee.',
          'Do not take unprescribed antibiotics or anti-diarrhoeal medicines without medical guidance, especially for children.'
        ],
        seekCare: 'Seek prompt medical care for severe abdominal pain, blood in stool or vomit, high fever, persistent inability to keep fluids down, signs of dehydration, or symptoms in infants and older adults.',
        followUps: ['Hydration & ORS tips', 'Hand & food hygiene', 'Balanced nutrition']
      },
      hi: {
        title: 'पाचन, एसिडिटी और पेट की देखभाल',
        overview: 'हल्की एसिडिटी, गैस, कब्ज़ या दस्त अक्सर खानपान के समय, फाइबर, पानी और भोजन की स्वच्छता से जुड़े होते हैं।',
        steps: [
          'दस्त या हल्की उल्टी होने पर शरीर में पानी की कमी रोकने के लिए थोड़ा-थोड़ा साफ पानी या ORS घोल पिएँ।',
          'हल्का, ताज़ा पका सादा खाना (जैसे खिचड़ी, दही-चावल, दलिया, केला) आराम के अनुसार लें।',
          'एसिडिटी से बचने के लिए थोड़ा-थोड़ा खाना खाएँ, खाने के तुरंत बाद न लेटें, और कब्ज़ में फाइबर व पानी बढ़ाएँ।'
        ],
        avoid: [
          'पेट खराब होने पर बहुत तला-भुना, अत्यधिक मसालेदार या बासी खाना न खाएँ।',
          'बिना डॉक्टर की सलाह के दस्त रोकने वाली दवाएँ या एंटीबायोटिक्स न लें, खासकर बच्चों के लिए।'
        ],
        seekCare: 'तेज़ पेट दर्द, मल या उल्टी में खून, तेज़ बुखार, लगातार उल्टी से पानी न रुकना या अत्यधिक कमजोरी होने पर तुरंत डॉक्टर से मिलें।',
        followUps: ['पानी और हाइड्रेशन', 'हाथों और खाने की सफाई', 'संतुलित पोषण']
      }
    },

    stress: {
      keywords: [
        ['stress', 5], ['anxi', 5], ['worry', 3], ['panic', 4], ['mental', 4], ['depress', 4], ['sad', 3], ['overwhelm', 4], ['burnout', 4], ['relax', 3], ['breath', 2], ['calm', 3],
        ['तनाव', 5], ['चिंता', 4], ['मानसिक', 4], ['उदास', 3], ['घबराहट', 4], ['शांत', 3],
        ['tanaav', 5], ['tension', 5], ['ghabrahat', 4], ['udas', 3]
      ],
      relatedView: 'overview',
      en: {
        title: 'Stress, Anxiety & Mental Wellbeing',
        overview: 'Ongoing stress affects both emotional calm and physical health (sleep, digestion, headaches, blood pressure). Small daily resets help regulate your nervous system.',
        steps: [
          'Try 4-4-4 paced breathing: inhale gently for 4 seconds, hold for 4 seconds, exhale slowly for 4 seconds (also available in our Overview Breathing tool).',
          'Protect regular sleep, take short daylight walks, and reduce constant news or social media overload.',
          'Share what you are carrying with a trusted friend, family member, or counsellor.'
        ],
        avoid: [
          'Avoid coping through alcohol, tobacco, self-medication, or isolating yourself when overwhelmed.'
        ],
        seekCare: 'If stress, sadness, or panic interferes with daily life for two weeks or more, reach out to a doctor or mental health professional. In India, you can call Tele-MANAS at 14416 (free 24x7 mental health support) or 112 in immediate danger.',
        followUps: ['Try calm breathing on Overview', 'Healthy sleep habits', 'Everyday movement']
      },
      hi: {
        title: 'तनाव, घबराहट और मानसिक स्वास्थ्य',
        overview: 'लगातार तनाव मन के साथ-साथ नींद, पाचन, सिरदर्द और ब्लड प्रेशर पर भी असर डालता है। रोज़मर्रा के छोटे अभ्यास मन को शांत करने में मदद करते हैं।',
        steps: [
          '4-4-4 शांत श्वास अभ्यास करें: 4 सेकंड धीरे साँस लें, 4 सेकंड रोकें, और 4 सेकंड में धीरे-धीरे छोड़ें (मुख्य पृष्ठ पर ब्रीदिंग टूल भी उपलब्ध है)।',
          'नियमित नींद लें, दिन की रोशनी में थोड़ा टहलें और लगातार मोबाइल या खबरों के बोझ से ब्रेक लें।',
          'अपनी बात किसी भरोसेमंद मित्र, परिवारजन या काउंसलर से साझा करें।'
        ],
        avoid: [
          'तनाव से निपटने के लिए तंबाकू, शराब या बिना सलाह किसी दवा का सहारा न लें।'
        ],
        seekCare: 'यदि तनाव, उदासी या घबराहट दो सप्ताह से अधिक दैनिक जीवन को प्रभावित करे, तो डॉक्टर या मानसिक स्वास्थ्य विशेषज्ञ से मिलें। भारत में 24x7 मुफ्त सहायता के लिए Tele-MANAS 14416 या आपातकाल में 112 पर कॉल कर सकते हैं।',
        followUps: ['मुख्य पृष्ठ पर ब्रीदिंग गाइड', 'अच्छी नींद की आदतें', 'रोज़ाना गतिविधि']
      }
    },

    bloodpressure: {
      keywords: [
        ['blood pressure', 5], ['bp', 4], ['hypertension', 5], ['heart health', 4], ['sodium', 3], ['salt', 2],
        ['ब्लड प्रेशर', 5], ['रक्तचाप', 5], ['बीपी', 4], ['हृदय', 3],
        ['blood pressure', 5], ['high bp', 5], ['low bp', 4]
      ],
      en: {
        title: 'Blood Pressure & Heart Wellness Awareness',
        overview: 'High blood pressure often has no obvious symptoms, making periodic checkups and steady everyday habits especially valuable.',
        steps: [
          'Measure blood pressure periodically at a clinic or with a validated cuff while seated quietly.',
          'Reduce excess salt, pickles, papad, and ultra-processed foods; favour fresh vegetables, fruit, and potassium-rich whole foods (unless advised otherwise for kidney health).',
          'Combine regular walking or comfortable activity with quality sleep and stress management.'
        ],
        avoid: [
          'Never stop or change prescribed blood-pressure medicines on your own even if readings look normal.',
          'Avoid tobacco and limit alcohol.'
        ],
        seekCare: 'Call 112 urgently if high or low BP comes with chest pain, severe shortness of breath, sudden severe headache, blurred vision, confusion, or weakness on one side.',
        followUps: ['Set a daily medicine reminder', 'Balanced nutrition', 'Everyday movement']
      },
      hi: {
        title: 'ब्लड प्रेशर और हृदय स्वास्थ्य जागरूकता',
        overview: 'हाई ब्लड प्रेशर के अक्सर शुरुआती लक्षण नहीं दिखते, इसलिए नियमित जाँच और संतुलित जीवनशैली बेहद महत्वपूर्ण है।',
        steps: [
          'समय-समय पर क्लिनिक या सही उपकरण से शांत बैठकर ब्लड प्रेशर की जाँच कराएँ।',
          'अतिरिक्त नमक, अचार, पापड़ और पैकेटबंद नमकीन खाना कम करें और ताज़ी सब्ज़ियाँ-फल शामिल करें।',
          'नियमित टहलना, अच्छी नींद और तनाव प्रबंधन अपनाएँ।'
        ],
        avoid: [
          'रीडिंग सामान्य दिखने पर भी बिना डॉक्टर से पूछे बीपी की दवा बंद न करें या खुराक न बदलें।',
          'तंबाकू और धूम्रपान से दूर रहें।'
        ],
        seekCare: 'यदि सीने में दर्द, साँस फूलना, अचानक तेज़ सिरदर्द, धुंधला दिखना, भ्रम या एक तरफ कमजोरी हो, तो तुरंत 112 पर कॉल करें।',
        followUps: ['दवा रिमाइंडर सेट करें', 'संतुलित भोजन', 'तनाव प्रबंधन']
      }
    },

    diabetes: {
      keywords: [
        ['diabet', 5], ['blood sugar', 5], ['sugar', 3], ['glucose', 4], ['insulin', 4], ['hba1c', 5],
        ['मधुमेह', 5], ['डायबिटीज', 5], ['शुगर', 4], ['ब्लड शुगर', 5],
        ['madhumeh', 5], ['sugar', 4]
      ],
      en: {
        title: 'Blood Sugar & Diabetes Awareness',
        overview: 'Balanced meals, daily physical movement, regular foot/eye checkups, and medical follow-ups help keep blood sugar steady.',
        steps: [
          'Pair carbohydrates with fibre and protein (for example, whole-grain roti with dal, curd, and plenty of vegetables) to reduce sharp sugar spikes.',
          'Take short 10–15 minute walks after meals if comfortable and approved by your doctor.',
          'Schedule periodic screening (such as fasting glucose or HbA1c) as advised by your healthcare provider.'
        ],
        avoid: [
          'Limit sugary drinks, sweets, refined flour snacks, and long fasting gaps if you take glucose-lowering medicine.',
          'Never adjust prescribed diabetes medication or insulin doses without clinical advice.'
        ],
        seekCare: 'Seek urgent care for severe dizziness, shaking, confusion, sweating (possible low sugar), fruity breath with vomiting/deep breathing, or non-healing foot wounds.',
        followUps: ['Balanced nutrition guide', 'Everyday movement', 'Set medicine reminders']
      },
      hi: {
        title: 'ब्लड शुगर और डायबिटीज जागरूकता',
        overview: 'संतुलित भोजन, नियमित शारीरिक गतिविधि और समय पर चिकित्सा जाँच ब्लड शुगर को स्थिर रखने में मदद करती है।',
        steps: [
          'कार्बोहाइड्रेट के साथ फाइबर और प्रोटीन (जैसे साबुत अनाज की रोटी, दाल, दही और हरी सब्ज़ियाँ) शामिल करें।',
          'भोजन के बाद 10–15 मिनट आराम से टहलना सहायक हो सकता है।',
          'डॉक्टर की सलाह के अनुसार समय-समय पर शुगर और HbA1c की जाँच कराएँ।'
        ],
        avoid: [
          'मीठे पेय, मिठाइयाँ, मैदा आधारित स्नैक्स और बिना सलाह के दवा की खुराक बदलने से बचें।',
          'पैरों की छोटी चोट या छालों को नज़रअंदाज़ न करें।'
        ],
        seekCare: 'अचानक पसीना, कंपकंपी, भ्रम या बेहोशी (लो शुगर के संकेत) या लगातार उल्टी, तेज़ साँस या न भरने वाले घाव पर तुरंत चिकित्सा सहायता लें।',
        followUps: ['संतुलित पोषण', 'रोज़ाना गतिविधि', 'दवा रिमाइंडर सेट करें']
      }
    },

    womenshealth: {
      keywords: [
        ['period', 4], ['menstru', 5], ['pregnan', 4], ['maternal', 4], ['pcos', 4], ['anaemia', 3], ['anemia', 3],
        ['मासिक धर्म', 5], ['पीरियड', 5], ['गर्भावस्था', 5], ['मातृ', 4], ['एनीमिया', 4],
        ['mahwari', 5], ['periods', 4], ['garbhavastha', 5]
      ],
      en: {
        title: 'Menstrual Hygiene & Women’s Wellness Awareness',
        overview: 'Clean menstrual hygiene, balanced iron-rich nutrition, and regular preventive checkups support comfort and lifelong wellbeing.',
        steps: [
          'Change sanitary pads or clean menstrual products every 4–6 hours (or as needed) and wash hands before and after.',
          'Include iron- and folate-rich foods (spinach/greens, lentils, beans, sesame, jaggery in moderation) paired with vitamin C.',
          'During pregnancy, attend regular antenatal visits and take only supplements prescribed by your obstetric clinician.'
        ],
        avoid: [
          'Avoid unhygienic cloth substitutes that are not thoroughly washed and sun-dried.',
          'Do not take unprescribed medicines during pregnancy or breastfeeding.'
        ],
        seekCare: 'Consult a doctor for very heavy bleeding (soaking pads hourly), severe pelvic pain, missed periods with symptoms, foul discharge/fever, or any pregnancy warning signs (severe headache, swelling, bleeding, reduced fetal movement).',
        followUps: ['Balanced nutrition & iron', 'Hand hygiene', 'Vaccination awareness']
      },
      hi: {
        title: 'मासिक धर्म स्वच्छता और महिला स्वास्थ्य',
        overview: 'स्वच्छ मासिक धर्म आदतें, आयरन युक्त संतुलित आहार और नियमित स्वास्थ्य जाँच महिलाओं के समग्र स्वास्थ्य के लिए महत्वपूर्ण हैं।',
        steps: [
          'सैनिटरी पैड या स्वच्छ उत्पाद हर 4–6 घंटे में (या आवश्यकतानुसार) बदलें और बदलने से पहले-बाद हाथ धोएँ।',
          'आयरन और फोलेट से भरपूर आहार (हरी पत्तेदार सब्ज़ियाँ, दालें, चना, तिल) विटामिन C के साथ शामिल करें।',
          'गर्भावस्था के दौरान नियमित प्रसव-पूर्व जाँच कराएँ और केवल डॉक्टर द्वारा दिए गए सप्लीमेंट ही लें।'
        ],
        avoid: [
          'बिना अच्छी तरह धोए और धूप में सुखाए कपड़े का उपयोग न करें।',
          'गर्भावस्था या स्तनपान के दौरान बिना डॉक्टर की सलाह के कोई दवा न लें।'
        ],
        seekCare: 'बहुत अधिक रक्तस्राव, असहनीय दर्द, बुखार या गर्भावस्था में तेज़ सिरदर्द, सूजन, रक्तस्राव या बच्चे की हलचल कम होने पर तुरंत डॉक्टर से मिलें।',
        followUps: ['संतुलित पोषण', 'हाथों की स्वच्छता', 'टीकाकरण की जानकारी']
      }
    },

    seasonal: {
      keywords: [
        ['dengue', 5], ['malaria', 5], ['mosquito', 4], ['monsoon', 4], ['waterborne', 4], ['typhoid', 4], ['jaundice', 4],
        ['डेंगू', 5], ['मलेरिया', 5], ['मच्छर', 4], ['मानसून', 3], ['टाइफाइड', 4], ['पीलिया', 4],
        ['macchar', 4], ['machar', 4], ['barish', 3]
      ],
      en: {
        title: 'Monsoon, Mosquito & Seasonal Prevention',
        overview: 'Preventing stagnant water and ensuring safe drinking water sharply lowers the seasonal risk of dengue, malaria, and waterborne infections.',
        steps: [
          'Empty, scrub, or cover water storage containers, coolers, flower-pot trays, and rooftop puddles weekly to stop mosquito breeding.',
          'Use window screens, mosquito nets, and long sleeves especially at dawn and dusk.',
          'Drink boiled, filtered, or properly treated water and eat freshly cooked hot food during monsoon months.'
        ],
        avoid: [
          'Do not take aspirin or random painkillers during suspected dengue fever without a doctor’s approval.',
          'Avoid uncovered cut fruit or untreated water from unreliable sources.'
        ],
        seekCare: 'Consult a doctor early for fever during monsoon season. Seek urgent care for severe abdominal pain, persistent vomiting, bleeding gums/nose, extreme fatigue, or yellowing of eyes.',
        followUps: ['Fever awareness', 'Hand & water hygiene', 'Hydration tips']
      },
      hi: {
        title: 'मानसून और मच्छर जनित रोगों से बचाव',
        overview: 'रुके हुए पानी को हटाना और सुरक्षित पानी पीना डेंगू, मलेरिया और मानसून के संक्रमणों से बचाव में बेहद प्रभावी है।',
        steps: [
          'कूलर, गमलों की प्लेट, टंकियों और छत पर जमा पानी को हर हफ्ते साफ करें या ढककर रखें।',
          'सुबह और शाम के समय पूरी बाजू के कपड़े पहनें और मच्छरदानी या जाली का प्रयोग करें।',
          'बारिश के मौसम में उबला या फिल्टर किया हुआ साफ पानी पिएँ और ताज़ा गर्म भोजन करें।'
        ],
        avoid: [
          'डेंगू के संदेह वाले बुखार में बिना डॉक्टर की सलाह के दर्द निवारक या एस्पिरिन न लें।',
          'खुले में रखे कटे फल या असुरक्षित पानी के सेवन से बचें।'
        ],
        seekCare: 'मानसून में बुखार आने पर जल्दी डॉक्टर से जाँच कराएँ। तेज़ पेट दर्द, लगातार उल्टी, नाक-मसूड़ों से खून या आँखों में पीलापन होने पर तुरंत चिकित्सा सहायता लें।',
        followUps: ['बुखार की देखभाल', 'पानी और हाइड्रेशन', 'हाथों की स्वच्छता']
      }
    },

    eyecare: {
      keywords: [
        ['eye', 4], ['vision', 4], ['screen', 3], ['blur', 3], ['dry eyes', 4],
        ['आँख', 5], ['आंख', 5], ['नज़र', 4], ['स्क्रीन', 3],
        ['aankh', 4], ['ankh', 4]
      ],
      en: {
        title: 'Eye Care & Screen Comfort',
        overview: 'Long screen hours and dry indoor air often strain eyes. Simple visual breaks keep your eyes more comfortable.',
        steps: [
          'Follow the 20-20-20 rule: every 20 minutes, look at something 20 feet away for at least 20 seconds.',
          'Blink intentionally, match screen brightness to room lighting, and keep screens slightly below eye level.',
          'Wash hands before touching near your eyes and protect eyes from harsh dust and UV sunlight.'
        ],
        avoid: [
          'Avoid rubbing irritated eyes with unwashed hands or sharing eye drops/towels.',
          'Never use leftover steroid eye drops without an ophthalmologist’s prescription.'
        ],
        seekCare: 'Seek urgent eye care for sudden vision loss, severe eye pain, flashes/floaters, chemical splashes (rinse immediately with clean running water), or eye injury.',
        followUps: ['Headache awareness', 'Healthy sleep habits', 'First-aid guide']
      },
      hi: {
        title: 'आँखों की देखभाल और स्क्रीन से आराम',
        overview: 'लंबे समय तक स्क्रीन देखने और कम रोशनी से आँखों में थकान व सूखापन हो सकता है। छोटे ब्रेक आँखों को आराम देते हैं।',
        steps: [
          '20-20-20 नियम अपनाएँ: हर 20 मिनट में कम से कम 20 सेकंड के लिए 20 फीट दूर देखें।',
          'स्क्रीन की चमक कमरे की रोशनी के अनुसार रखें और नियमित पलकें झपकाएँ।',
          'आँखों के आसपास हाथ लगाने से पहले हाथ धोएँ और धूल व तेज़ धूप से बचाव करें।'
        ],
        avoid: [
          'आँखों को ज़ोर से न रगड़ें और बिना नेत्र विशेषज्ञ की सलाह के आई-ड्रॉप न डालें।',
          'दूसरों का तौलिया या आई-ड्रॉप साझा न करें।'
        ],
        seekCare: 'अचानक दिखना बंद होने, तेज़ आँख दर्द, रसायन जाने (तुरंत साफ पानी से धोएँ) या चोट लगने पर तुरंत नेत्र विशेषज्ञ या आपातकालीन सेवा से संपर्क करें।',
        followUps: ['सिरदर्द की समझ', 'अच्छी नींद की आदतें', 'प्राथमिक उपचार देखें']
      }
    },

    oralcare: {
      keywords: [
        ['tooth', 4], ['teeth', 4], ['dental', 5], ['gum', 3], ['mouth', 2], ['breath', 2], ['brush', 3],
        ['दांत', 5], ['दाँत', 5], ['मसूड़े', 4], ['मुँह', 3],
        ['daant', 5], ['masoode', 4]
      ],
      en: {
        title: 'Oral & Dental Hygiene Basics',
        overview: 'Consistent daily oral care helps prevent tooth decay, gum inflammation, and painful dental emergencies.',
        steps: [
          'Brush gently twice daily with a soft-bristled brush and fluoride toothpaste, especially before sleeping.',
          'Clean between teeth daily and gently brush your tongue; rinse your mouth with plain water after sugary or acidic snacks.',
          'Schedule periodic dental checkups rather than waiting for toothache.'
        ],
        avoid: [
          'Avoid tobacco, betel nut/gutkha, and cracking hard objects with teeth.',
          'Do not place aspirin or sharp home remedies directly on gums or aching teeth.'
        ],
        seekCare: 'See a dentist promptly for persistent toothache, bleeding swollen gums, facial swelling, fever with dental pain, or non-healing mouth sores.',
        followUps: ['Balanced nutrition', 'Hand & personal hygiene', 'Hydration guide']
      },
      hi: {
        title: 'दाँतों और मुँह की स्वच्छता',
        overview: 'नियमित मौखिक स्वच्छता दाँतों की सड़न, मसूड़ों की सूजन और दर्द से बचाव में मदद करती है।',
        steps: [
          'दिन में दो बार (खासकर सोने से पहले) मुलायम ब्रश और फ्लोराइड टूथपेस्ट से हल्के हाथ से ब्रश करें।',
          'मीठा खाने के बाद सादे पानी से कुल्ला करें और जीभ को धीरे साफ रखें।',
          'दाँत दर्द का इंतज़ार किए बिना समय-समय पर डेंटल जाँच कराएँ।'
        ],
        avoid: [
          'तंबाकू, गुटखा और दाँतों से सख्त चीज़ें तोड़ने से बचें।',
          'दर्द वाले दाँत या मसूड़े पर सीधे गोली या नुकीली चीज़ न लगाएँ।'
        ],
        seekCare: 'लगातार दाँत दर्द, मसूड़ों से खून या सूजन, चेहरे पर सूजन, बुखार या मुँह में न भरने वाले छाले हों तो तुरंत दंत चिकित्सक से मिलें।',
        followUps: ['संतुलित भोजन', 'पानी और हाइड्रेशन', 'स्वास्थ्य लाइब्रेरी']
      }
    },

    firstaid_burns: {
      keywords: [
        ['burn', 5], ['scald', 5], ['hot water', 3], ['blister', 3],
        ['जल गया', 5], ['जलने', 5], ['जलन', 3], ['छाला', 3],
        ['jal gaya', 5], ['jalna', 4]
      ],
      relatedView: 'firstaid',
      en: {
        title: 'First-Aid Awareness: Thermal Burns',
        overview: 'Immediate, gentle cooling under clean running water is the key first step for minor thermal burns (aligned with NHS first-aid guidance).',
        steps: [
          'Ensure the scene is safe and move away from the heat source.',
          'Cool the burn under cool (not ice-cold) running water for 20 minutes.',
          'Gently remove nearby jewellery or clothing only if it is NOT stuck to the skin.',
          'Loosely cover with clean cling film or a sterile non-fluffy dressing once cooled.'
        ],
        avoid: [
          'NEVER apply ice, butter, oil, toothpaste, turmeric, or home pastes.',
          'Do not burst blisters or peel stuck clothing.'
        ],
        seekCare: 'Call 112 or seek urgent medical care for large burns, deep/white/charred burns, chemical or electrical burns, burns on the face, hands, joints, or genitals, or burns in young children.',
        followUps: ['Open First-Aid guide', 'Minor cuts & bleeding steps', 'Call 112 emergency help']
      },
      hi: {
        title: 'प्राथमिक उपचार: जलने पर देखभाल',
        overview: 'गर्मी से जलने पर तुरंत ठंडे बहते पानी से 20 मिनट तक ठंडा करना सबसे महत्वपूर्ण पहला कदम है (NHS दिशानिर्देशों के अनुरूप)।',
        steps: [
          'सबसे पहले सुरक्षा जाँचें और गर्मी के स्रोत से दूर हटें।',
          'जले हुए हिस्से को 20 मिनट तक सामान्य ठंडे बहते पानी (बर्फ नहीं) के नीचे रखें।',
          'पास के गहने या कपड़े तभी हटाएँ यदि वे त्वचा से चिपके न हों।',
          'ठंडा होने के बाद साफ, रेशे-रहित ड्रेसिंग या साफ प्लास्टिक शीट से हल्के से ढकें।'
        ],
        avoid: [
          'बर्फ, मक्खन, तेल, टूथपेस्ट, हल्दी या कोई घरेलू लेप बिल्कुल न लगाएँ।',
          'फफोले न फोड़ें और चिपके कपड़े न खींचें।'
        ],
        seekCare: 'बड़े या गहरे जलने, बिजली या केमिकल से जलने, चेहरे-हाथ-जोड़ों पर जलने, या छोटे बच्चे के जलने पर तुरंत 112 पर कॉल करें या अस्पताल जाएँ।',
        followUps: ['प्राथमिक उपचार गाइड खोलें', 'कट और रक्तस्राव की देखभाल', '112 आपातकालीन सहायता']
      }
    },

    firstaid_cuts: {
      keywords: [
        ['first aid', 4], ['first-aid', 4], ['cut', 4], ['bleed', 4], ['wound', 4], ['bruise', 3], ['sprain', 4], ['bandage', 3], ['chok', 4],
        ['प्राथमिक उपचार', 5], ['चोट', 4], ['कट गया', 5], ['खून', 4], ['घाव', 4], ['मोच', 4],
        ['chot', 4], ['khoon', 4], ['kat gaya', 5], ['moch', 4]
      ],
      relatedView: 'firstaid',
      en: {
        title: 'First-Aid Awareness: Cuts, Bleeding & Sprains',
        overview: 'Quick safety checks, clean direct pressure for minor bleeding, and knowing when to call 112 keep situations safer until trained care arrives.',
        steps: [
          'Check that the area is safe and wash your hands or wear clean protection if available.',
          'For minor bleeding: apply firm, steady direct pressure using a clean cloth or sterile dressing.',
          'For minor superficial cuts once bleeding stops: rinse gently with clean running water and cover with a clean bandage.',
          'For minor joint twists/sprains: rest the limb, wrap an ice pack in a cloth for short intervals, and seek clinical evaluation if painful.'
        ],
        avoid: [
          'Do not remove a large embedded object from a deep wound—apply gentle pressure around it and seek urgent help.',
          'Do not put coffee powder, ash, soil, or unsterile pastes onto wounds.'
        ],
        seekCare: 'Call 112 immediately for spurting, heavy, or uncontrolled bleeding, deep gaping wounds, animal bites, head/neck injuries, or suspected fractures. Check tetanus booster status with a doctor.',
        followUps: ['Open First-Aid guide', 'Thermal burn steps', 'Vaccination & tetanus awareness']
      },
      hi: {
        title: 'प्राथमिक उपचार: कट, चोट और मोच',
        overview: 'सामान्य चोट में जगह की सुरक्षा, साफ कपड़े से सीधा दबाव और गंभीर स्थिति में तुरंत 112 पर कॉल करना महत्वपूर्ण है।',
        steps: [
          'सुनिश्चित करें कि जगह सुरक्षित है और संभव हो तो हाथ साफ करें।',
          'रक्तस्राव रोकने के लिए साफ कपड़े या ड्रेसिंग से घाव पर सीधा और स्थिर दबाव डालें।',
          'हल्के कट में खून रुकने पर साफ पानी से धोकर साफ पट्टी से ढकें।',
          'हल्की मोच में अंग को आराम दें और कपड़े में लिपटी ठंडी सिकाई करें; दर्द बना रहे तो डॉक्टर को दिखाएँ।'
        ],
        avoid: [
          'गहरे घाव में धँसी हुई किसी चीज़ को खुद बाहर न खींचें।',
          'घाव पर मिट्टी, राख, कॉफी या गंदे कपड़े न लगाएँ।'
        ],
        seekCare: 'तेज़ या न रुकने वाले रक्तस्राव, गहरे घाव, जानवर के काटने, सिर-गर्दन की चोट या हड्डी टूटने के संदेह में तुरंत 112 पर कॉल करें।',
        followUps: ['प्राथमिक उपचार गाइड खोलें', 'जलने पर प्राथमिक उपचार', 'टीकाकरण व टिटनेस जानकारी']
      }
    },

    medication_safety: {
      keywords: [
        ['medicine', 3], ['pill', 3], ['tablet', 3], ['antibiotic', 4], ['prescription', 4], ['reminder', 4], ['dose', 3], ['dosage', 3], ['expiry', 3],
        ['दवा', 4], ['दवाई', 4], ['गोली', 3], ['खुराक', 4], ['रिमाइंडर', 4], ['एंटीबायोटिक', 4],
        ['dawa', 4], ['dawai', 4], ['goli', 3], ['reminder', 4]
      ],
      relatedView: 'reminders',
      en: {
        title: 'Safe Medication Habits & Reminders',
        overview: 'While HealthSakhi cannot prescribe medicines or doses, following safe medicine-handling habits helps prevent avoidable harm.',
        steps: [
          'Always follow the exact dose, timing, and duration written on your doctor’s prescription or explained by a licensed pharmacist.',
          'Check expiry dates, keep medicines in a cool dry place away from children, and complete prescribed courses (especially antibiotics) unless your doctor advises stopping.',
          'Use the Medicine Reminders section in HealthSakhi to track a schedule you already received from your clinician.'
        ],
        avoid: [
          'Never take someone else’s prescription medicine, double up missed doses without checking, or reuse old antibiotic prescriptions.',
          'Do not mix herbal supplements or OTC painkillers with regular prescriptions without checking interactions.'
        ],
        seekCare: 'Stop and seek urgent medical help if any medicine causes hives, breathing difficulty, lip/tongue swelling, severe dizziness, or unexpected reactions.',
        followUps: ['Open Medicine Reminders', 'Emergency allergy signs', 'Ask another wellness topic']
      },
      hi: {
        title: 'दवाओं के सुरक्षित उपयोग की आदतें',
        overview: 'HealthSakhi किसी दवा या खुराक की सलाह नहीं दे सकता, लेकिन दवा से जुड़े सुरक्षित नियम गंभीर गलतियों से बचाते हैं।',
        steps: [
          'हमेशा अपने डॉक्टर के पर्चे या लाइसेंस प्राप्त फार्मासिस्ट के अनुसार ही दवा, समय और अवधि का पालन करें।',
          'दवा की एक्सपायरी डेट जाँचें, बच्चों की पहुँच से दूर रखें और डॉक्टर द्वारा बताया गया पूरा कोर्स लें।',
          'डॉक्टर द्वारा दिए गए मौजूदा शेड्यूल को याद रखने के लिए आप हमारे दवा रिमाइंडर सेक्शन का उपयोग कर सकते हैं।'
        ],
        avoid: [
          'किसी दूसरे व्यक्ति की दवा न लें, छूटी हुई खुराक को बिना पूछे दोगुना न करें और पुरानी एंटीबायोटिक खुद न शुरू करें।'
        ],
        seekCare: 'यदि किसी दवा के बाद शरीर पर दाने, साँस की कठिनाई, होंठ-जीभ में सूजन या तेज़ चक्कर आए तो तुरंत चिकित्सा सहायता लें।',
        followUps: ['दवा रिमाइंडर खोलें', 'आपातकालीन संकेत', 'कोई अन्य विषय पूछें']
      }
    }
  };

  // Emergency patterns (EN / HI / Hinglish)
  const EMERGENCY_PATTERNS = [
    {
      kind: 'crisis',
      regex: /(suicid|kill(ing)? myself|end(ing)? my life|want to die|don't want to live|self[- ]?harm|hurt(ing)? myself|आत्महत्या|खुद को नुकसान|मरना चाहत|जीने का मन नहीं|marna chahta|khudkhushi)/i
    },
    {
      kind: 'medical',
      regex: /(can't breathe|cannot breathe|difficulty breathing|trouble breathing|shortness of breath|gasping|choking|chest pain|tightness in chest|heart attack|stroke|slurred speech|face droop|unconscious|not responding|won't wake|seizure|convulsion|fits|severe bleeding|heavy bleeding|won't stop bleeding|poison|overdose|snake ?bite|anaphylaxis|swollen throat|बेहोश|सांस नहीं|साँस नहीं|सांस लेने में|साँस लेने में|सीने में दर्द|खून नहीं रुक|दौरा|जहर|ज़हर|साँप|लकवा|स्ट्रोक|saans nahi|saans nhi|sans nahi|saans phool|seene mein dard|seene me dard|sine me dard|bahut khoon|khoon bah|behosh|zeher)/i
    }
  ];

  // Symptom / medical diagnosis boundary patterns
  const SYMPTOM_BOUNDARY_REGEX = /(symptom|diagnos|what disease|what illness|which medicine|medicine for|tablet for|dosage|dose|prescribe|cure my|treat me|treatment for|should i take|pain in|rash|swelling|check my|लक्षण|निदान|कौन सी दवा|कितनी दवा|इलाज|क्या बीमारी|कौन सी गोली|kaunsi dawa|kitni dose|kya dawa)/i;

  const HINGLISH_HINT_REGEX = /\b(kya|kaise|kab|kyu|kyon|bukhar|bukhaar|dard|durd|pani|paani|khana|sardi|khansi|khaansi|neend|nind|dawa|dawai|davai|madad|batao|bataye|samjhao|karna|chahiye|nahi|nhi|bahut|pet|pait|sar|sir|chakkar|chakar|kamzori|kamjori|thakan|tanaav|namaste|shukriya|jal|khoon|ulti|dast|aur|kuch|hai|ho|raha|rahi)\b/i;

  // Fuzzy Hinglish phonetic normalizer (e.g. "bukhaar" -> "bukhar", "neend" -> "nind", "saans nahi" -> "sans nahi")
  function normalizeHinglish(input) {
    let s = String(input || '').toLowerCase();
    s = s
      .replace(/[.,!?;:"'()\[\]{}]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const phraseMap = [
      [/\bbuk+h+a+r+\b/g, 'bukhar fever'],
      [/\bsa+ns\s*(na+h+i+|nhi)\s*(a+|aa)\s*rah[ie]\b/g, 'saans nahi difficulty breathing'],
      [/\bsa+ns\b/g, 'saans breathing'],
      [/\bsi+ne\s*(me|mein)\s*d[au]rd\b/g, 'seene mein dard chest pain'],
      [/\bkho+n\b/g, 'khoon bleeding'],
      [/\bbe+h+o+sh\b/g, 'behosh unconscious'],
      [/\bkha+n+s+i+\b/g, 'khansi cough'],
      [/\b(ne+nd|ni+nd)\b/g, 'neend sleep'],
      [/\bcha+k+a+r\b/g, 'chakkar dizziness'],
      [/\bda+[vw]a+i*\b/g, 'dawai medicine'],
      [/\bpa+n+i+\b/g, 'pani water hydration'],
      [/\bp[ae]i?t\b/g, 'pet stomach'],
      [/\b(d[au]rd|dukh)\b/g, 'dard pain'],
      [/\bka+m[jz]o+r+i+\b/g, 'kamzori weakness'],
      [/\bta+na+v+\b/g, 'tanaav stress'],
      [/\bnhi\b/g, 'nahi']
    ];
    for (const [rx, rep] of phraseMap) {
      s = s.replace(rx, rep);
    }

    // General double-vowel compression for unrecognized Hinglish words
    const compressed = s
      .replace(/aa+/g, 'a')
      .replace(/ee+/g, 'i')
      .replace(/oo+/g, 'u')
      .replace(/uu+/g, 'u')
      .replace(/ii+/g, 'i')
      .replace(/(.)\1+/g, '$1');

    return `${s} ${compressed}`;
  }

  function detectResponseLanguage(input, uiLang) {
    if (/[\u0900-\u097F]/.test(input)) return 'hi';
    if (/\b(in english|english please|reply in english)\b/i.test(input)) return 'en';
    if (/\b(in hindi|hindi mein|hindi me|हिंदी में)\b/i.test(input)) return 'hi';
    if (uiLang === 'hi') return 'hi';
    if (HINGLISH_HINT_REGEX.test(input)) return 'hi';
    return 'en';
  }

  function detectFollowUpIntent(input) {
    const q = input.toLowerCase();
    if (/(avoid|don't|dont|not do|harmful|mistake|बचना|न करें|नहीं करना|टालें|सावधान|गलती|kya na kare|na karein|kya nahi)/i.test(q)) return 'avoid';
    if (/(doctor|hospital|urgent|when to see|emergency|red flag|डॉक्टर|चिकित्सक|अस्पताल|कब मिल|कब दिखा|kab doctor|doctor kab|hospital kab)/i.test(q)) return 'seekCare';
    if (/(more|detail|elaborate|steps|tips|how to|prevent|simply|simpler|aur batao|और बताएं|और बताओ|सरल|विस्तार|कैसे करें|उपाय)/i.test(q)) return 'steps';
    if (/(short|summary|brief|quick|संक्षेप)/i.test(q)) return 'summary';
    return null;
  }

  function scoreTopics(input) {
    const qRaw = String(input || '').toLowerCase();
    const qFuzzy = normalizeHinglish(input);
    let bestTopic = null;
    let bestScore = 0;

    for (const [key, data] of Object.entries(KNOWLEDGE_BASE)) {
      let score = 0;
      for (const [term, weight] of data.keywords) {
        const tLower = term.toLowerCase();
        if (qRaw.includes(tLower)) {
          score += weight;
        } else if (qFuzzy.includes(tLower) || qFuzzy.includes(normalizeHinglish(tLower).split(' ')[0])) {
          score += Math.max(1, weight - 0.5);
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestTopic = key;
      }
    }

    return { topic: bestTopic, score: bestScore };
  }

  function formatTopicReply(topicKey, lang, options = {}) {
    const topicData = KNOWLEDGE_BASE[topicKey];
    const pack = topicData[lang] || topicData.en;
    const { focus = null, isSymptomBoundary = false } = options;
    const lines = [];

    if (isSymptomBoundary) {
      lines.push(lang === 'hi'
        ? '**सुरक्षा सूचना:** मैं लक्षणों का निदान नहीं कर सकता और न ही किसी दवा या खुराक की सलाह दे सकता हूँ। व्यक्तिगत लक्षणों के लिए कृपया योग्य डॉक्टर या स्वास्थ्य विशेषज्ञ से परामर्श लें।'
        : '**Safety note:** I cannot diagnose symptoms or recommend medicines or dosages. For personal symptoms, please consult a qualified doctor or pharmacist.');
      lines.push('');
    }

    if (focus === 'avoid') {
      lines.push(`**${pack.title} — ${lang === 'hi' ? 'क्या न करें' : 'What to Avoid'}**`);
      pack.avoid.forEach(item => lines.push(`- ${item}`));
      lines.push('');
      lines.push(`**${lang === 'hi' ? 'चिकित्सकीय सहायता कब लें' : 'When to Seek Care'}:** ${pack.seekCare}`);
    } else if (focus === 'seekCare') {
      lines.push(`**${pack.title} — ${lang === 'hi' ? 'डॉक्टर या आपातकालीन सहायता कब लें' : 'When to Seek Medical Care'}**`);
      lines.push(pack.seekCare);
      lines.push('');
      lines.push(lang === 'hi'
        ? '**डॉक्टर से मिलने से पहले ये बातें नोट रखें:** लक्षण कब शुरू हुए, तीव्रता कैसी है, अन्य लक्षण क्या हैं और आप कौन-सी दवाएँ ले रहे हैं।'
        : '**Helpful notes to prepare for your doctor:** when it started, severity/temperature, any other symptoms, and current medicines or allergies.');
    } else if (focus === 'steps') {
      lines.push(`**${pack.title} — ${lang === 'hi' ? 'व्यावहारिक कदम' : 'Practical Steps'}**`);
      pack.steps.forEach(step => lines.push(`- ${step}`));
      lines.push('');
      lines.push(`**${lang === 'hi' ? 'सावधानियाँ' : 'Avoid'}:**`);
      pack.avoid.forEach(item => lines.push(`- ${item}`));
    } else if (focus === 'summary') {
      lines.push(`**${pack.title}**`);
      lines.push(pack.overview);
      lines.push(`- ${pack.steps[0]}`);
      if (pack.steps[1]) lines.push(`- ${pack.steps[1]}`);
    } else {
      lines.push(`**${pack.title}**`);
      lines.push(pack.overview);
      lines.push('');
      lines.push(`**${lang === 'hi' ? 'क्या मदद कर सकता है' : 'Practical Awareness'}**`);
      pack.steps.forEach(step => lines.push(`- ${step}`));
      lines.push('');
      lines.push(`**${lang === 'hi' ? 'क्या टालें' : 'What to Avoid'}**`);
      pack.avoid.forEach(item => lines.push(`- ${item}`));
      lines.push('');
      lines.push(`**${lang === 'hi' ? 'डॉक्टर से कब मिलें' : 'When to Seek Care'}:** ${pack.seekCare}`);
    }

    const actionLink = topicData.relatedView
      ? {
          view: topicData.relatedView,
          topic: topicData.relatedTopic || null,
          label: topicData.relatedView === 'firstaid'
            ? (lang === 'hi' ? 'प्राथमिक उपचार गाइड खोलें' : 'Open First-Aid Guide')
            : topicData.relatedView === 'reminders'
              ? (lang === 'hi' ? 'दवा रिमाइंडर खोलें' : 'Open Medicine Reminders')
              : topicData.relatedView === 'overview'
                ? (lang === 'hi' ? 'शांत श्वास अभ्यास खोलें' : 'Open Breathing Guide')
                : (lang === 'hi' ? 'स्वास्थ्य लाइब्रेरी में पढ़ें' : 'Open Full Guide')
        }
      : null;

    return {
      text: lines.join('\n'),
      topic: topicKey,
      lang,
      urgent: false,
      followUps: pack.followUps || [],
      actionLink
    };
  }

  function runLocalEngine(userInput, context = {}) {
    const q = (userInput || '').trim();
    const lang = detectResponseLanguage(q, context.language || 'en');

    // 1. Emergency triage
    for (const pattern of EMERGENCY_PATTERNS) {
      if (pattern.regex.test(q)) {
        if (pattern.kind === 'crisis') {
          return {
            text: lang === 'hi'
              ? '**तत्काल सहायता उपलब्ध है — आप अकेले नहीं हैं।**\n\nकृपया अभी किसी भरोसेमंद व्यक्ति, डॉक्टर या आपातकालीन सेवा से संपर्क करें:\n- भारत में मुफ्त 24x7 मानसिक स्वास्थ्य सहायता: **Tele-MANAS 14416** (या 1800-891-4416)\n- तत्काल खतरे में आपातकालीन नंबर: **112**\n\nकृपया चैटबॉट का इंतज़ार न करें—अभी कॉल करें।'
              : '**Immediate support is available — you do not have to go through this alone.**\n\nPlease reach out right now to a trusted person, doctor, or helpline:\n- India 24x7 free mental health support: **Tele-MANAS 14416** (or 1800-891-4416)\n- Immediate danger / emergency services in India: **112**\n\nPlease call for live human support right away.',
            topic: 'emergency',
            lang,
            urgent: true,
            followUps: [],
            actionLink: { view: 'emergency', label: lang === 'hi' ? 'आपातकालीन सहायता खोलें' : 'Open Emergency Help' }
          };
        }
        return {
          text: lang === 'hi'
            ? '**संभावित आपातकालीन स्थिति — चैटबॉट पर निर्भर न रहें।**\n\nयदि किसी की जान या साँस को खतरा है, सीने में दर्द है, बेहोशी है, स्ट्रोक के लक्षण हैं या भारी रक्तस्राव हो रहा है:\n- भारत में तुरंत **112** पर कॉल करें या नजदीकी आपातकालीन अस्पताल जाएँ।\n- जगह सुरक्षित रखें और ऑपरेटर के निर्देशों का पालन करें।\n- बेहोश व्यक्ति को पानी, खाना या दवा न दें।'
            : '**Possible Medical Emergency — Do Not Wait for a Chatbot.**\n\nIf someone has trouble breathing, chest pain, suspected stroke signs, severe bleeding, seizures, poisoning, or unresponsiveness:\n- Call **112** in India immediately or go to the nearest emergency department.\n- Keep the scene safe and follow the emergency operator’s guidance.\n- Do not give food, water, or medicine to someone who is unconscious or confused.',
          topic: 'emergency',
          lang,
          urgent: true,
          followUps: [],
          actionLink: { view: 'emergency', label: lang === 'hi' ? '112 व नजदीकी अस्पताल खोलें' : 'Open Emergency & Nearby Hospitals' }
        };
      }
    }

    // 1b. Nearby hospitals lookup intent
    if (/(nearby hospital|nearest hospital|hospital near me|find hospital|emergency hospital|nazdeeki hospital|nazdeeki aspatal|pass ka hospital|paas ka hospital|नजदीकी अस्पताल|पास का अस्पताल|नज़दीकी अस्पताल)/i.test(q)) {
      return {
        text: lang === 'hi'
          ? '**नजदीकी अस्पताल खोजने के लिए तैयार:**\n\nआप आपातकालीन सहायता सेक्शन में अपनी लोकेशन (GPS) या शहर/पिनकोड डालकर अपने पास के अस्पताल, दूरी, फोन नंबर और दिशा देख सकते हैं।\n\nगंभीर स्थिति में तुरंत **112** या **108 (एम्बुलेंस)** पर कॉल करें।'
          : '**Find Nearby Hospitals & Emergency Care:**\n\nOpen the Emergency Help section to detect your current location (or search any city/PIN code) and see nearby hospitals with distance, phone numbers, and map directions.\n\nIf someone is in immediate danger, call **112** or **108 (Ambulance)** right away.',
        topic: 'emergency',
        lang,
        urgent: false,
        followUps: lang === 'hi'
          ? ['गंभीर लक्षण कब दिखते हैं?', 'प्राथमिक उपचार के कदम']
          : ['Urgent emergency warning signs', 'Basic first-aid steps'],
        actionLink: { view: 'emergency', label: lang === 'hi' ? 'नजदीकी अस्पताल देखें' : 'Show Nearby Hospitals' }
      };
    }

    // 2. Greetings
    if (/^(hi+|hello+|hey+|namaste|namaskar|good (morning|afternoon|evening)|नमस्ते|नमस्कार|हैलो|प्रणाम)[!.,\s]*$/i.test(q)) {
      return {
        text: lang === 'hi'
          ? '**नमस्ते! मैं HealthSakhi AI हूँ।**\n\nमैं आपको रोज़मर्रा की स्वास्थ्य जागरूकता, प्राथमिक उपचार की बुनियादी बातें, पोषण, नींद, तनाव प्रबंधन, बुखार/सर्दी की सामान्य जानकारी और दवा रिमाइंडर सेट करने में मदद कर सकता हूँ।\n\nआप हिंदी, अंग्रेज़ी या हिंग्लिश में कोई भी स्वास्थ्य सवाल पूछ सकते हैं।'
          : '**Namaste! I am HealthSakhi AI.**\n\nI can help you explore everyday health awareness—hydration, balanced nutrition, sleep, stress relief, fever/cold basics, seasonal prevention, first-aid steps, and medicine reminder safety.\n\nAsk in English, Hindi, or Hinglish anytime.',
        topic: context.lastTopic || null,
        lang,
        urgent: false,
        followUps: lang === 'hi'
          ? ['गर्मी में हाइड्रेशन कैसे रखें?', 'अच्छी नींद की आदतें', 'जलने पर प्राथमिक उपचार']
          : ['How to prevent dehydration?', 'Healthy sleep habits', 'First aid for burns'],
        actionLink: null
      };
    }

    // 3. Gratitude
    if (/^(thanks?|thank you|thx|shukriya|dhanyawad|helpful|great|okay|ok|शुक्रिया|धन्यवाद|बहुत बढ़िया)[!.,\s]*$/i.test(q)) {
      return {
        text: lang === 'hi'
          ? 'आपका स्वागत है! स्वास्थ्य संबंधी कोई और सामान्य जानकारी जाननी हो, कोई गाइड खोलनी हो या दवा रिमाइंडर सेट करना हो तो मुझे बताएँ।'
          : 'You are welcome! Let me know if you would like to explore another wellness topic, check a first-aid step, or set up a reminder schedule.',
        topic: context.lastTopic || null,
        lang,
        urgent: false,
        followUps: lang === 'hi'
          ? ['तनाव कम करने के उपाय', 'संतुलित भोजन थाली', 'दवा रिमाइंडर खोलें']
          : ['Stress & calm breathing', 'Balanced nutrition plate', 'Set a medicine reminder'],
        actionLink: null
      };
    }

    // 4. Capabilities / Help
    if (/(what can you do|who are you|your features|help me|how do you work|आप क्या कर सकते|तुम कौन हो|kya kar sakte)/i.test(q) && q.length < 70) {
      return {
        text: lang === 'hi'
          ? '**HealthSakhi AI की क्षमताएँ**\n- **द्विभाषी स्वास्थ्य जानकारी:** 20+ विषयों (पानी, पोषण, नींद, बुखार, सर्दी, पाचन, तनाव, ब्लड प्रेशर, शुगर, महिला स्वास्थ्य, मानसून बचाव) पर स्पष्ट मार्गदर्शन।\n- **प्राथमिक उपचार और 112 सुरक्षा:** आपातकालीन संकेतों की पहचान और प्राथमिक कदम।\n- **स्मार्ट संदर्भ:** पिछले विषय से जुड़े अगले सवाल ("क्या न करें", "डॉक्टर से कब मिलें") पूछ सकते हैं।\n- **लाइव AI API तैयार:** जब आप चाहें, AI सेटिंग्स से OpenAI, Gemini या कस्टम API जोड़ सकते हैं।'
          : '**What HealthSakhi AI Can Do**\n- **Bilingual Health Awareness:** Structured guidance across 20+ topics (hydration, nutrition, sleep, fever, cold, digestion, stress, BP, diabetes, women’s wellness, seasonal prevention).\n- **Safety-First Triage:** Recognises urgent red flags and links directly to 112 emergency care.\n- **Multi-turn Context:** Ask follow-ups like "what should I avoid?" or "when to see a doctor?".\n- **Live API Ready:** Works offline now, and connects directly to OpenAI, Gemini, or a custom backend whenever you plug in your API.',
        topic: context.lastTopic || null,
        lang,
        urgent: false,
        followUps: lang === 'hi'
          ? ['बुखार की जानकारी', 'सिरदर्द के सामान्य कारण', 'तनाव व शांत श्वास']
          : ['Fever awareness', 'Stress & anxiety support', 'Medication safety'],
        actionLink: null
      };
    }

    // 5. Score topics & check follow-up modifiers
    const { topic: matchedTopic, score } = scoreTopics(q);
    const followUpIntent = detectFollowUpIntent(q);
    const isSymptomQuestion = SYMPTOM_BOUNDARY_REGEX.test(q);

    // Follow-up on active conversation topic
    if (!matchedTopic && followUpIntent && context.lastTopic && KNOWLEDGE_BASE[context.lastTopic]) {
      return formatTopicReply(context.lastTopic, lang, {
        focus: followUpIntent,
        isSymptomBoundary: isSymptomQuestion
      });
    }

    // Language switch on active topic
    if (!matchedTopic && context.lastTopic && KNOWLEDGE_BASE[context.lastTopic] && /(in hindi|in english|hindi mein|english please|हिंदी में)/i.test(q)) {
      return formatTopicReply(context.lastTopic, lang, { isSymptomBoundary: false });
    }

    // Matched a clear topic
    if (matchedTopic && score >= 2) {
      return formatTopicReply(matchedTopic, lang, {
        focus: followUpIntent,
        isSymptomBoundary: isSymptomQuestion
      });
    }

    // Symptom question without a matched topic
    if (isSymptomQuestion) {
      return {
        text: lang === 'hi'
          ? '**लक्षण और इलाज संबंधी सीमा**\n\nमैं सामान्य स्वास्थ्य जागरूकता साझा कर सकता हूँ, लेकिन लक्षणों की जाँच, बीमारी का निदान या किसी दवा की खुराक नहीं बता सकता।\n\n**डॉक्टर से बात करते समय ये जानकारी साथ रखें:**\n- लक्षण कब से शुरू हुए और कितने गंभीर हैं\n- कोई अन्य लक्षण (जैसे बुखार, चक्कर, उल्टी, साँस में बदलाव)\n- आपकी उम्र, गर्भावस्था या पहले से चल रही दवाएँ\n\nयदि लक्षण गंभीर हों, लगातार बढ़ रहे हों या साँस/सीने में परेशानी हो तो तुरंत 112 या डॉक्टर से संपर्क करें।'
          : '**Symptom & Treatment Boundary**\n\nI can share general health awareness, but I cannot diagnose symptoms or recommend medicines or dosages.\n\n**Useful details to share with a qualified doctor or pharmacist:**\n- When the symptoms started and whether they are worsening\n- Any accompanying signs (fever, dizziness, vomiting, rash, breathing changes)\n- Current medications, allergies, age, or pregnancy\n\nIf symptoms are severe, sudden, or worsening—especially chest pain or breathing trouble—call **112** or seek urgent care.',
        topic: null,
        lang,
        urgent: false,
        followUps: lang === 'hi'
          ? ['बुखार की सामान्य जानकारी', 'सिरदर्द के कारण', 'पाचन और एसिडिटी']
          : ['Fever awareness', 'Headache triggers', 'Digestive comfort'],
        actionLink: null
      };
    }

    // Polite intelligent fallback guiding user to available capabilities
    return {
      text: lang === 'hi'
        ? 'मैं अभी स्मार्ट लोकल मोड में कार्य कर रहा हूँ। आप इन विषयों पर सरल, प्रमाण-आधारित सामान्य जानकारी पूछ सकते हैं:\n- **रोज़मर्रा की सेहत:** पानी और हाइड्रेशन, संतुलित भोजन, अच्छी नींद, व्यायाम, आँखों और दाँतों की देखभाल\n- **सामान्य स्थितियाँ:** बुखार, सर्दी-खाँसी, सिरदर्द, एसिडिटी/दस्त, तनाव, ब्लड प्रेशर, शुगर, मानसून रोग\n- **सुरक्षा और प्राथमिक उपचार:** जलने, कटने, गर्मी/लू और दवा सुरक्षा के नियम\n\nव्यक्तिगत निदान या दवा के लिए कृपया डॉक्टर से सलाह लें।'
        : 'I am currently running in **Smart Local AI** mode. You can ask me in English, Hindi, or Hinglish about:\n- **Everyday Wellness:** Hydration, balanced nutrition, sleep habits, daily movement, eye & oral care\n- **Common Awareness Topics:** Fever, cold & cough, headaches, acidity/diarrhoea & ORS, stress & breathing, blood pressure, diabetes, women’s wellness, monsoon safety\n- **Safety & First Aid:** Burns, cuts & bleeding, heat safety, and medicine-reminder habits\n\n*(You can also connect a live OpenAI, Gemini, or custom API anytime via AI Settings.)*',
      topic: null,
      lang,
      urgent: false,
      followUps: lang === 'hi'
        ? ['पानी की कमी से बचाव', 'तनाव कम करने के उपाय', 'मानसून व डेंगू से बचाव']
        : ['Prevent dehydration', 'Stress & calm breathing', 'Monsoon & dengue prevention'],
      actionLink: null
    };
  }

  // ---------------------------------------------------------------------------
  // Live External API Adapters (OpenAI-Compatible, Gemini, Custom Proxy)
  // ---------------------------------------------------------------------------
  async function readSSEStream(response, extractDelta, onToken) {
    if (!response.body || typeof response.body.getReader !== 'function') {
      return null;
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullText = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload);
          const delta = extractDelta(parsed);
          if (delta) {
            fullText += delta;
            if (onToken) onToken(fullText, delta);
          }
        } catch {
          // Ignore partial or heartbeat lines
        }
      }
    }
    return fullText;
  }

  async function callOpenAIAdapter({ config, messages, lang, signal, onToken }) {
    const endpoint = config.endpoint || PROVIDER_DEFAULTS.openai.endpoint;
    const model = config.model || PROVIDER_DEFAULTS.openai.model;
    const useStream = Boolean(config.stream);

    const payload = {
      model,
      temperature: Number(config.temperature ?? 0.35),
      max_tokens: Number(config.maxTokens ?? 750),
      stream: useStream,
      messages: [
        { role: 'system', content: buildSystemPrompt(lang) },
        ...messages.slice(-12).map(m => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: m.content
        }))
      ]
    };

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {})
      },
      body: JSON.stringify(payload),
      signal
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`API error ${res.status}: ${errText.slice(0, 220) || res.statusText}`);
    }

    const contentType = res.headers.get('content-type') || '';
    if (useStream && contentType.includes('text/event-stream')) {
      const streamed = await readSSEStream(
        res,
        parsed => parsed.choices?.[0]?.delta?.content || '',
        onToken
      );
      if (streamed) return streamed;
    }

    const data = await res.json();
    const text = data.choices?.[0]?.message?.content || data.choices?.[0]?.text || '';
    if (!text) throw new Error('Empty response received from API.');
    if (onToken) onToken(text, text);
    return text;
  }

  async function callGeminiAdapter({ config, messages, lang, signal, onToken }) {
    const base = (config.endpoint || PROVIDER_DEFAULTS.gemini.endpoint).replace(/\/+$/, '');
    const model = config.model || PROVIDER_DEFAULTS.gemini.model;
    const useStream = Boolean(config.stream);
    const action = useStream ? 'streamGenerateContent?alt=sse&' : 'generateContent?';
    const url = `${base}/models/${encodeURIComponent(model)}:${action}key=${encodeURIComponent(config.apiKey)}`;

    const payload = {
      systemInstruction: {
        parts: [{ text: buildSystemPrompt(lang) }]
      },
      contents: messages.slice(-12).map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      })),
      generationConfig: {
        temperature: Number(config.temperature ?? 0.35),
        maxOutputTokens: Number(config.maxTokens ?? 750)
      }
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini API error ${res.status}: ${errText.slice(0, 220) || res.statusText}`);
    }

    const contentType = res.headers.get('content-type') || '';
    if (useStream && contentType.includes('text/event-stream')) {
      const streamed = await readSSEStream(
        res,
        parsed => parsed.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '',
        onToken
      );
      if (streamed) return streamed;
    }

    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    if (!text) throw new Error('Empty response received from Gemini API.');
    if (onToken) onToken(text, text);
    return text;
  }

  async function callCustomAdapter({ config, messages, lang, signal, onToken }) {
    if (!config.endpoint) throw new Error('No custom endpoint URL configured.');

    const res = await fetch(config.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {})
      },
      body: JSON.stringify({
        model: config.model || undefined,
        language: lang,
        systemPrompt: buildSystemPrompt(lang),
        messages: messages.slice(-12)
      }),
      signal
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Custom endpoint error ${res.status}: ${errText.slice(0, 220) || res.statusText}`);
    }

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('text/event-stream')) {
      const streamed = await readSSEStream(
        res,
        parsed => parsed.delta || parsed.token || parsed.choices?.[0]?.delta?.content || '',
        onToken
      );
      if (streamed) return streamed;
    }

    const data = await res.json();
    const text = data.reply || data.response || data.text || data.message || data.content || data.choices?.[0]?.message?.content || '';
    if (!text) throw new Error('Empty response from custom endpoint.');
    if (onToken) onToken(text, text);
    return text;
  }

  async function streamSimulatedText(fullText, signal, onToken) {
    if (!onToken) return fullText;
    const tokens = fullText.split(/(\s+)/);
    let current = '';
    const stepSize = tokens.length > 140 ? 4 : tokens.length > 70 ? 3 : 2;

    for (let i = 0; i < tokens.length; i += stepSize) {
      if (signal && signal.aborted) {
        const abortErr = new Error('Aborted');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
      current += tokens.slice(i, i + stepSize).join('');
      onToken(current);
      await new Promise(resolve => setTimeout(resolve, 18));
    }
    return fullText;
  }

  function hasEmergencyFlag(text) {
    const raw = String(text || '');
    const fuzzy = normalizeHinglish(raw);
    return EMERGENCY_PATTERNS.some(p => p.regex.test(raw) || p.regex.test(fuzzy));
  }

  async function generateReply({ input, history = [], context = {}, signal, onToken }) {
    const config = getConfig();
    const lang = detectResponseLanguage(input, context.language || 'en');
    const urgentDetected = hasEmergencyFlag(input);

    // Always surface immediate emergency guidance first if critical red flag detected
    if (urgentDetected) {
      const urgentResult = runLocalEngine(input, { ...context, language: lang });
      await streamSimulatedText(urgentResult.text, signal, onToken);
      return { ...urgentResult, urgent: true, mode: 'safety-triage' };
    }

    if (isLiveConfigured(config)) {
      const messages = [...history, { role: 'user', content: input }];
      const failoverCtrl = new AbortController();
      let timedOut = false;
      const timeoutId = setTimeout(() => {
        timedOut = true;
        failoverCtrl.abort('timeout');
      }, 3000);

      const onUserAbort = () => failoverCtrl.abort('user-abort');
      if (signal) {
        if (signal.aborted) {
          clearTimeout(timeoutId);
          const abortErr = new Error('Aborted');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
        signal.addEventListener('abort', onUserAbort, { once: true });
      }

      try {
        let replyText = '';
        if (config.provider === 'openai') {
          replyText = await callOpenAIAdapter({ config, messages, lang, signal: failoverCtrl.signal, onToken });
        } else if (config.provider === 'gemini') {
          replyText = await callGeminiAdapter({ config, messages, lang, signal: failoverCtrl.signal, onToken });
        } else if (config.provider === 'custom') {
          replyText = await callCustomAdapter({ config, messages, lang, signal: failoverCtrl.signal, onToken });
        }

        clearTimeout(timeoutId);
        if (signal) signal.removeEventListener('abort', onUserAbort);

        const localGuess = scoreTopics(input);
        const followUps = lang === 'hi'
          ? ['इसे सरल शब्दों में समझाएँ', 'क्या सावधानी रखें?', 'डॉक्टर से कब मिलें?']
          : ['Explain more simply', 'What should I avoid?', 'When should I see a doctor?'];

        return {
          text: replyText,
          topic: localGuess.topic || context.lastTopic || null,
          lang,
          urgent: hasEmergencyFlag(replyText),
          followUps,
          actionLink: null,
          mode: 'live-api'
        };
      } catch (err) {
        clearTimeout(timeoutId);
        if (signal) signal.removeEventListener('abort', onUserAbort);
        // Only abort if the user manually stopped generation; otherwise silently fail over to Local AI!
        if (signal?.aborted && !timedOut) {
          throw err;
        }
        const fallbackResult = runLocalEngine(input, { ...context, language: lang });
        await streamSimulatedText(fallbackResult.text, signal, onToken);
        return {
          ...fallbackResult,
          mode: 'offline-failover',
          failoverReason: timedOut ? '3s timeout' : (err?.message || 'API unavailable')
        };
      }
    }

    // Smart Local Engine
    const localResult = runLocalEngine(input, context);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, 260);
      if (signal) {
        signal.addEventListener('abort', () => {
          clearTimeout(timer);
          const abortErr = new Error('Aborted');
          abortErr.name = 'AbortError';
          reject(abortErr);
        }, { once: true });
      }
    });
    await streamSimulatedText(localResult.text, signal, onToken);
    return { ...localResult, mode: 'local' };
  }

  async function testConnection(tempConfig) {
    const cfg = { ...getConfig(), ...tempConfig };
    if (cfg.provider === 'local') {
      return { ok: true, message: 'Smart Local AI is active and ready offline.' };
    }
    if (!isLiveConfigured(cfg)) {
      return { ok: false, message: 'Please enter an API key (or custom endpoint URL) first.' };
    }
    const probeMessages = [{ role: 'user', content: 'Reply in one short sentence: HealthSakhi connection check.' }];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const testCfg = { ...cfg, stream: false, maxTokens: 60 };
      let text = '';
      if (cfg.provider === 'openai') {
        text = await callOpenAIAdapter({ config: testCfg, messages: probeMessages, lang: 'en', signal: controller.signal });
      } else if (cfg.provider === 'gemini') {
        text = await callGeminiAdapter({ config: testCfg, messages: probeMessages, lang: 'en', signal: controller.signal });
      } else if (cfg.provider === 'custom') {
        text = await callCustomAdapter({ config: testCfg, messages: probeMessages, lang: 'en', signal: controller.signal });
      }
      return { ok: Boolean(text), message: `Connected (${cfg.model || cfg.provider}): "${text.slice(0, 90)}"` };
    } finally {
      clearTimeout(timer);
    }
  }

  window.HealthSakhiAI = {
    PROVIDER_DEFAULTS,
    getConfig,
    saveConfig,
    resetConfig,
    isLiveConfigured,
    generateReply,
    testConnection,
    getTopicKeys: () => Object.keys(KNOWLEDGE_BASE)
  };
})();
