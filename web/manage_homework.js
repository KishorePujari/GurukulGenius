(function () {
  'use strict';

  const READ_ONLY_REASON = 'View-only access. You cannot create or modify homework.';

  window.GGShell.mountPage({
    title: 'Homework',
    activeNav: 'homework',
    includeContextPanel: false,
    contentHtml:
      window.GGShell.templates.adminTableCard({
        heading: 'Homework Feed',
        addBtnId: 'hwOpenCreateBtn',
        addBtnLabel: 'Add Homework',
        filtersHtml:
          '<label class="masters-field"><span>Institution</span><select id="hwInstitution"></select></label>' +
          '<label id="hwWardField" class="masters-field hidden"><span>Ward</span><select id="hwWard"></select></label>' +
          '<label class="masters-field"><span>Campus</span><select id="hwCampus"></select></label>' +
          '<label class="masters-field"><span>Course</span><select id="hwCourse"></select></label>' +
          '<label class="masters-field"><span>Section</span><select id="hwSection"></select></label>' +
          '<label class="masters-field"><span>Subject</span><select id="hwSubject"></select></label>' +
          '<label class="masters-field"><span>Status</span><select id="hwStatus"><option value="">All</option><option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option><option value="CLOSED">Closed</option><option value="ARCHIVED">Archived</option></select></label>' +
          '<label class="masters-field"><span>Due From</span><input id="hwDueFrom" type="date" /></label>' +
          '<label class="masters-field"><span>Due To</span><input id="hwDueTo" type="date" /></label>' +
          '<label class="masters-field"><span>Search</span><input id="hwSearch" placeholder="Search title/description" /></label>' +
          '<button id="hwLoadBtn" type="button" class="pill">Load</button>' +
          '<button id="hwCalendarBtn" type="button" class="pill">Calendar</button>' +
          '<button id="hwAnalyticsBtn" type="button" class="pill">Analytics</button>' +
          '<select id="hwPageSize" class="table-page-size-select" aria-label="Page Size"><option value="10" selected>10</option><option value="20">20</option><option value="50">50</option></select>' +
          '<button id="hwPrevBtn" type="button" class="pill">Prev</button>' +
          '<button id="hwNextBtn" type="button" class="pill">Next</button>',
        pageMetaId: 'hwPageMeta',
        tableHeadHtml:
          '<tr>' +
            '<th>Due</th><th>Title</th><th>Course</th><th>Section</th><th>Subject</th><th>Type</th><th>Difficulty</th><th>Status</th><th>Submissions</th><th>Assigned By</th><th>Actions</th>' +
          '</tr>',
        tableBodyId: 'hwBody',
        statusId: 'hwStatusMsg'
      }) +
      window.GGShell.templates.adminModal({
        id: 'hwModal',
        titleId: 'hwModalTitle',
        title: 'Add Homework',
        actionsHtml:
          '<button id="hwSaveDraftBtn" type="button" class="pill">Save Draft</button>' +
          '<button id="hwSaveBtn" type="button" class="pill">Publish</button>' +
          '<button id="hwCloseBtn" type="button" class="pill">Close</button>',
        bodyHtml:
          '<input id="hwHomeworkId" type="hidden" />' +
          '<div class="hw-modal-layout">' +
            '<label id="hwPeriodRow" hidden>Today\'s lesson<select id="hwPeriod" aria-describedby="hwLessonDetail"></select></label>' +
            '<small id="hwLessonDetail" hidden></small>' +
            '<div class="admin-form-grid masters-form-grid">' +
            '<label><span>Campus *</span><select id="hwModalCampus"></select></label>' +
            '<label><span>Course *</span><select id="hwModalCourse"></select></label>' +
            '<label><span>Section *</span><select id="hwModalSection"></select></label>' +
            '<label><span>Subject</span><select id="hwModalSubject"></select></label>' +
            '<label><span>Due Date & Time *</span><input id="hwModalDueAt" type="datetime-local" /></label>' +
            '</div>' +
            '<details id="hwAdvancedDetails" class="hw-advanced-details">' +
              '<summary class="hw-advanced-summary"><span>Advanced Options</span><span id="hwAdvancedSummaryText" class="hw-advanced-summary-text"></span></summary>' +
              '<div class="admin-form-grid masters-form-grid hw-advanced-grid">' +
                '<label><span>Academic Year</span><select id="hwModalAcademicYear"></select></label>' +
                '<label><span>Type</span><select id="hwModalType"><option value="WRITTEN">Written</option><option value="WORKSHEET">Worksheet</option><option value="PROJECT">Project</option><option value="QUIZ">Quiz</option><option value="PRACTICAL">Practical</option><option value="READING">Reading</option><option value="CUSTOM">Custom</option></select></label>' +
                '<label><span>Difficulty</span><select id="hwModalDifficulty"><option value="LOW">Low</option><option value="MEDIUM" selected>Medium</option><option value="HIGH">High</option></select></label>' +
                '<label><span>Estimated Minutes</span><input id="hwModalEstimated" type="number" min="0" max="1440" value="30" /></label>' +
                '<label><span>Max Marks</span><input id="hwModalMaxMarks" type="number" min="0" max="1000" step="0.01" /></label>' +
                '<label><span>Allow Resubmission</span><select id="hwModalAllowResubmission"><option value="false" selected>false</option><option value="true">true</option></select></label>' +
              '</div>' +
            '</details>' +
            '<label class="full-width"><span>Title *</span><input id="hwModalTitleField" maxlength="200" placeholder="Homework title" /></label>' +
            '<details id="hwLanguageDetails" class="hw-advanced-details">' +
              '<summary class="hw-advanced-summary"><span>Language & Typing</span><span id="hwLanguageSummaryText" class="hw-advanced-summary-text"></span></summary>' +
              '<div id="hwLanguageTypingGroup" class="hw-advanced-grid hw-language-block">' +
                '<div class="admin-form-grid masters-form-grid">' +
                  '<label><span>Script Language *</span><select id="hwModalLanguage"><option value="en-IN">English</option><option value="kn-IN">Kannada</option><option value="hi-IN">Hindi</option><option value="te-IN">Telugu</option><option value="ta-IN">Tamil</option><option value="mr-IN">Marathi</option><option value="ml-IN">Malayalam</option><option value="ur-IN">Urdu</option></select></label>' +
                  '<label id="hwModalLanguageSecondaryWrap"><span>Secondary Language</span><select id="hwModalLanguageSecondary"><option value="">None</option><option value="en-IN">English</option><option value="kn-IN">Kannada</option><option value="hi-IN">Hindi</option><option value="te-IN">Telugu</option><option value="ta-IN">Tamil</option><option value="mr-IN">Marathi</option><option value="ml-IN">Malayalam</option><option value="ur-IN">Urdu</option></select></label>' +
                  '<label id="hwModalTypingModeWrap"><span>Input Mode</span><select id="hwModalTypingMode"><option value="NATIVE">Native Keyboard</option><option value="PHONETIC" selected>Phonetic Transliteration</option></select></label>' +
                  '<label id="hwModalTypingHelperWrap"><span>Suggestion Helper</span><select id="hwModalTypingHelper"><option value="true" selected>On</option><option value="false">Off</option></select></label>' +
                '</div>' +
                '<div id="hwTypingPanel" class="full-width hw-typing-panel hidden">' +
                  '<div id="hwTypingHint" class="msg">Phonetic helper: type in English and click a suggestion to insert.</div>' +
                  '<div id="hwTypingSuggestions" class="hw-typing-suggestions"></div>' +
                '</div>' +
              '</div>' +
            '</details>' +
            '<label class="full-width"><span>Description</span><textarea id="hwModalDescription" rows="4" maxlength="2000" placeholder="Homework description"></textarea></label>' +
            '<div class="full-width hw-modal-attachment-box">' +
              '<div class="dash-card-head"><h3>Attachments</h3></div>' +
              '<p class="msg">Upload PDF, images, MP3 or MP4 or capture from camera. Unicode text supports Kannada, Hindi and other languages directly.</p>' +
              '<div class="staff-view-switch">' +
                '<label class="pill table-action"><input id="hwModalFiles" type="file" accept=\"application/pdf,image/*,audio/mpeg,video/mp4\" multiple hidden />Choose Files</label>' +
                '<label class="pill table-action"><input id="hwModalCamera" type="file" accept=\"image/*\" capture=\"environment\" hidden />Take Photo</label>' +
              '</div>' +
              '<div id="hwModalAttachmentList" class="hw-modal-attachment-list"></div>' +
            '</div>' +
          '</div>' +
          '<p id="hwModalMsg" class="msg"></p>',
        saveBtnId: 'hwSaveBtn',
        closeBtnId: 'hwCloseBtn'
      })
  });

  document.body.classList.add('masters-page');

  const el = {
    institution: document.getElementById('hwInstitution'),
    wardField: document.getElementById('hwWardField'),
    ward: document.getElementById('hwWard'),
    campus: document.getElementById('hwCampus'),
    course: document.getElementById('hwCourse'),
    section: document.getElementById('hwSection'),
    subject: document.getElementById('hwSubject'),
    status: document.getElementById('hwStatus'),
    dueFrom: document.getElementById('hwDueFrom'),
    dueTo: document.getElementById('hwDueTo'),
    search: document.getElementById('hwSearch'),
    loadBtn: document.getElementById('hwLoadBtn'),
    pageSize: document.getElementById('hwPageSize'),
    prevBtn: document.getElementById('hwPrevBtn'),
    nextBtn: document.getElementById('hwNextBtn'),
    calendarBtn: document.getElementById('hwCalendarBtn'),
    analyticsBtn: document.getElementById('hwAnalyticsBtn'),
    addBtn: document.getElementById('hwOpenCreateBtn'),
    pageMeta: document.getElementById('hwPageMeta'),
    body: document.getElementById('hwBody'),
    statusMsg: document.getElementById('hwStatusMsg'),
    modal: document.getElementById('hwModal'),
    modalTitle: document.getElementById('hwModalTitle'),
    modalMsg: document.getElementById('hwModalMsg'),
    advancedDetails: document.getElementById('hwAdvancedDetails'),
    advancedSummaryText: document.getElementById('hwAdvancedSummaryText'),
    languageDetails: document.getElementById('hwLanguageDetails'),
    languageSummaryText: document.getElementById('hwLanguageSummaryText'),
    saveDraftBtn: document.getElementById('hwSaveDraftBtn'),
    saveBtn: document.getElementById('hwSaveBtn'),
    closeBtn: document.getElementById('hwCloseBtn'),
    homeworkId: document.getElementById('hwHomeworkId'),
    modalCampus: document.getElementById('hwModalCampus'),
    modalCourse: document.getElementById('hwModalCourse'),
    modalSection: document.getElementById('hwModalSection'),
    modalSubject: document.getElementById('hwModalSubject'),
    modalAcademicYear: document.getElementById('hwModalAcademicYear'),
    modalType: document.getElementById('hwModalType'),
    modalDifficulty: document.getElementById('hwModalDifficulty'),
    modalEstimated: document.getElementById('hwModalEstimated'),
    modalMaxMarks: document.getElementById('hwModalMaxMarks'),
    modalDueAt: document.getElementById('hwModalDueAt'),
    modalAllowResubmission: document.getElementById('hwModalAllowResubmission'),
    languageTypingGroup: document.getElementById('hwLanguageTypingGroup'),
    modalLanguage: document.getElementById('hwModalLanguage'),
    modalLanguageSecondaryWrap: document.getElementById('hwModalLanguageSecondaryWrap'),
    modalLanguageSecondary: document.getElementById('hwModalLanguageSecondary'),
    modalTypingModeWrap: document.getElementById('hwModalTypingModeWrap'),
    modalTypingMode: document.getElementById('hwModalTypingMode'),
    modalTypingHelperWrap: document.getElementById('hwModalTypingHelperWrap'),
    modalTypingHelper: document.getElementById('hwModalTypingHelper'),
    modalTitleField: document.getElementById('hwModalTitleField'),
    modalDescription: document.getElementById('hwModalDescription'),
    typingPanel: document.getElementById('hwTypingPanel'),
    typingHint: document.getElementById('hwTypingHint'),
    typingSuggestions: document.getElementById('hwTypingSuggestions'),
    modalFiles: document.getElementById('hwModalFiles'),
    modalCamera: document.getElementById('hwModalCamera'),
    modalAttachmentList: document.getElementById('hwModalAttachmentList')
  };

  const state = {
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
    rows: [],
    institutions: [],
    campuses: [],
    courses: [],
    sections: [],
    subjects: [],
    academicYears: [],
    canCreate: false,
    canEvaluate: false,
    canManage: false,
    viewerType: 'GENERAL',
    scopedToWards: false,
    wards: [],
    pendingAttachments: [],
    modalOriginalStatus: 'PUBLISHED',
    typing: {
      activeInputId: '',
      activeWord: '',
      selectedIndex: 0,
      suggestions: [],
      caretStart: 0,
      caretEnd: 0,
      tokenStart: -1,
      tokenEnd: -1,
      sourceValue: ''
    }
  };

  const LANG_HINT_TEXT = {
    'en-IN': 'English mode: helper not required.',
    'kn-IN': 'Kannada helper: type latin text and click suggestion.',
    'hi-IN': 'Hindi helper: type latin text and click suggestion.',
    'te-IN': 'Telugu helper: type latin text and click suggestion.',
    'ta-IN': 'Tamil helper: type latin text and click suggestion.',
    'mr-IN': 'Marathi helper: type latin text and click suggestion.',
    'ml-IN': 'Malayalam helper: type latin text and click suggestion.',
    'ur-IN': 'Urdu helper: type latin text and click suggestion.'
  };

  const TRANSLIT_MAP = {
    'kn-IN': {
      namaskara: ['ನಮಸ್ಕಾರ', 'ನಮಸ್ಕಾರಗಳು'],
      ganitha: ['ಗಣಿತ', 'ಗಣಿತದ'],
      kannada: ['ಕನ್ನಡ', 'ಕನ್ನಡ ಭಾಷೆ'],
      paata: ['ಪಾಠ', 'ಪಾಠದ'],
      manekelasa: ['ಮನೆಕೆಲಸ', 'ಮನೆ ಕೆಲಸ']
    },
    'hi-IN': {
      namaste: ['नमस्ते', 'नमस्कार'],
      ganit: ['गणित', 'गणितीय'],
      vidyalaya: ['विद्यालय', 'स्कूल'],
      path: ['पाठ', 'अध्याय'],
      ghar: ['घर', 'गृहकार्य']
    },
    'te-IN': {
      namaskaram: ['నమస్కారం', 'నమస్తే'],
      ganitam: ['గణితం', 'గణిత'],
      paatam: ['పాఠం', 'పాఠ్యము'],
      inti: ['ఇంటి', 'గృహ'],
      pani: ['పని', 'హోంవర్క్']
    },
    'ta-IN': {
      vanakkam: ['வணக்கம்', 'நமஸ்காரம்'],
      kanitham: ['கணிதம்', 'கணக்கு'],
      paadam: ['பாடம்', 'அத்தியாயம்'],
      veetu: ['வீட்டு', 'இல்லம்'],
      velai: ['வேலை', 'பயிற்சி']
    },
    'mr-IN': {
      namaskar: ['नमस्कार', 'नमस्ते'],
      ganit: ['गणित', 'गणितीय'],
      shala: ['शाळा', 'विद्यालय'],
      abhyas: ['अभ्यास', 'सराव'],
      ghar: ['घर', 'गृहपाठ']
    },
    'ml-IN': {
      namaskaram: ['നമസ്കാരം', 'വണക്കം'],
      kanakku: ['ഗണിതം', 'കണക്ക്'],
      paatham: ['പാഠം', 'അധ്യായം'],
      veedu: ['വീട്', 'ഗൃഹം'],
      joli: ['ജോലി', 'പാഠപ്രവർത്തനം']
    },
    'ur-IN': {
      adaab: ['آداب', 'السلام علیکم'],
      hisaab: ['حساب', 'ریاضی'],
      sabaq: ['سبق', 'باب'],
      ghar: ['گھر', 'منزل'],
      kaam: ['کام', 'ہوم ورک']
    }
  };

  const PHONETIC_UNIT_MAP = {
    'kn-IN': {
      aah: 'ಆಹ್',
      aa: 'ಆ',
      ii: 'ಈ',
      ee: 'ಈ',
      uu: 'ಊ',
      oo: 'ಊ',
      ai: 'ಐ',
      au: 'ಔ',
      am: 'ಅಂ',
      ah: 'ಅಃ',
      a: 'ಅ',
      i: 'ಇ',
      u: 'ಉ',
      e: 'ಎ',
      o: 'ಒ',
      ksh: 'ಕ್ಷ',
      jn: 'ಜ್ಞ',
      kh: 'ಖ',
      gh: 'ಘ',
      ch: 'ಛ',
      jh: 'ಝ',
      th: 'ಥ',
      dh: 'ಧ',
      ph: 'ಫ',
      bh: 'ಭ',
      sh: 'ಶ',
      ss: 'ಷ',
      ng: 'ಂಗ',
      ny: 'ಞ',
      ka: 'ಕ',
      ga: 'ಗ',
      cha: 'ಚ',
      ja: 'ಜ',
      ta: 'ತ',
      da: 'ದ',
      na: 'ನ',
      pa: 'ಪ',
      ba: 'ಬ',
      ma: 'ಮ',
      ya: 'ಯ',
      ra: 'ರ',
      la: 'ಲ',
      va: 'ವ',
      sa: 'ಸ',
      ha: 'ಹ',
      k: 'ಕ್',
      g: 'ಗ್',
      t: 'ತ್',
      d: 'ದ್',
      n: 'ನ್',
      p: 'ಪ್',
      b: 'ಬ್',
      m: 'ಮ್',
      y: 'ಯ್',
      r: 'ರ್',
      l: 'ಲ್',
      v: 'ವ್',
      s: 'ಸ್',
      h: 'ಹ್'
    },
    'hi-IN': {
      aah: 'आह',
      aa: 'आ',
      ii: 'ई',
      ee: 'ई',
      uu: 'ऊ',
      oo: 'ऊ',
      ai: 'ऐ',
      au: 'औ',
      am: 'अं',
      ah: 'अः',
      a: 'अ',
      i: 'इ',
      u: 'उ',
      e: 'ए',
      o: 'ओ',
      ksh: 'क्ष',
      gya: 'ज्ञ',
      kh: 'ख',
      gh: 'घ',
      ch: 'छ',
      jh: 'झ',
      th: 'थ',
      dh: 'ध',
      ph: 'फ',
      bh: 'भ',
      sh: 'श',
      ka: 'क',
      ga: 'ग',
      cha: 'च',
      ja: 'ज',
      ta: 'त',
      da: 'द',
      na: 'न',
      pa: 'प',
      ba: 'ब',
      ma: 'म',
      ya: 'य',
      ra: 'र',
      la: 'ल',
      va: 'व',
      sa: 'स',
      ha: 'ह'
    },
    'te-IN': {
      aa: 'ఆ',
      ii: 'ఈ',
      uu: 'ఊ',
      ai: 'ఐ',
      au: 'ఔ',
      am: 'అం',
      ah: 'అః',
      a: 'అ',
      i: 'ఇ',
      u: 'ఉ',
      e: 'ఎ',
      o: 'ఒ',
      ka: 'క',
      ga: 'గ',
      cha: 'చ',
      ja: 'జ',
      ta: 'త',
      da: 'ద',
      na: 'న',
      pa: 'ప',
      ba: 'బ',
      ma: 'మ',
      ya: 'య',
      ra: 'ర',
      la: 'ల',
      va: 'వ',
      sa: 'స',
      ha: 'హ'
    },
    'ta-IN': {
      aa: 'ஆ',
      ii: 'ஈ',
      uu: 'ஊ',
      ai: 'ஐ',
      au: 'ஔ',
      am: 'அம்',
      a: 'அ',
      i: 'இ',
      u: 'உ',
      e: 'எ',
      o: 'ஒ',
      ka: 'க',
      ca: 'ச',
      ta: 'த',
      pa: 'ப',
      ma: 'ம',
      ya: 'ய',
      ra: 'ர',
      la: 'ல',
      va: 'வ',
      sa: 'ஸ',
      ha: 'ஹ'
    },
    'mr-IN': {
      aa: 'आ',
      ii: 'ई',
      uu: 'ऊ',
      ai: 'ऐ',
      au: 'औ',
      am: 'अं',
      ah: 'अः',
      a: 'अ',
      i: 'इ',
      u: 'उ',
      e: 'ए',
      o: 'ओ',
      ka: 'क',
      ga: 'ग',
      cha: 'च',
      ja: 'ज',
      ta: 'त',
      da: 'द',
      na: 'न',
      pa: 'प',
      ba: 'ब',
      ma: 'म',
      ya: 'य',
      ra: 'र',
      la: 'ल',
      va: 'व',
      sa: 'स',
      ha: 'ह'
    },
    'ml-IN': {
      aa: 'ആ',
      ii: 'ഈ',
      uu: 'ഊ',
      ai: 'ഐ',
      au: 'ഔ',
      am: 'അം',
      ah: 'അഃ',
      a: 'അ',
      i: 'ഇ',
      u: 'ഉ',
      e: 'എ',
      o: 'ഒ',
      ka: 'ക',
      ga: 'ഗ',
      cha: 'ച',
      ja: 'ജ',
      ta: 'ത',
      da: 'ദ',
      na: 'ന',
      pa: 'പ',
      ba: 'ബ',
      ma: 'മ',
      ya: 'യ',
      ra: 'ര',
      la: 'ല',
      va: 'വ',
      sa: 'സ',
      ha: 'ഹ'
    },
    'ur-IN': {
      aa: 'آ',
      ii: 'ی',
      uu: 'و',
      ai: 'ائے',
      au: 'اؤ',
      a: 'ا',
      i: 'اِ',
      u: 'اُ',
      e: 'ے',
      o: 'او',
      ka: 'ک',
      ga: 'گ',
      ja: 'ج',
      ta: 'ت',
      da: 'د',
      na: 'ن',
      pa: 'پ',
      ba: 'ب',
      ma: 'م',
      ya: 'ی',
      ra: 'ر',
      la: 'ل',
      va: 'و',
      sa: 'س',
      ha: 'ہ'
    }
  };

  const PHONETIC_SEED_SUGGESTIONS = {
    'kn-IN': {
      a: ['ಅ', 'ಆ', 'ಅಂ', 'ಅಃ', 'ಆಹ್'],
      aa: ['ಆ', 'ಅ', 'ಅಂ'],
      i: ['ಇ', 'ಈ'],
      u: ['ಉ', 'ಊ'],
      e: ['ಎ', 'ಏ', 'ಐ'],
      o: ['ಒ', 'ಓ', 'ಔ']
    },
    'hi-IN': {
      a: ['अ', 'आ', 'अं', 'अः', 'आह'],
      aa: ['आ', 'अ', 'अं'],
      i: ['इ', 'ई'],
      u: ['उ', 'ऊ'],
      e: ['ए', 'ऐ'],
      o: ['ओ', 'औ']
    },
    'te-IN': {
      a: ['అ', 'ఆ', 'అం', 'అః', 'ఆహ్'],
      aa: ['ఆ', 'అ', 'అం'],
      i: ['ఇ', 'ఈ'],
      u: ['ఉ', 'ఊ'],
      e: ['ఎ', 'ఏ', 'ఐ'],
      o: ['ఒ', 'ఓ', 'ఔ'],
      rani: ['రాణి', 'రాని', 'రని', 'రానీ'],
      nundi: ['నుండి', 'నుంది', 'నున్డి', 'నుండీ'],
      eeroju: ['ఈరోజు', 'ఏరోజు', 'ఇరోజు', 'ఈరోజూ']
    },
    'ta-IN': {
      a: ['அ', 'ஆ', 'அம்', 'ஆஹ்'],
      aa: ['ஆ', 'அ', 'அம்'],
      i: ['இ', 'ஈ'],
      u: ['உ', 'ஊ'],
      e: ['எ', 'ஏ', 'ஐ'],
      o: ['ஒ', 'ஓ', 'ஔ']
    },
    'mr-IN': {
      a: ['अ', 'आ', 'अं', 'अः', 'आह'],
      aa: ['आ', 'अ', 'अं'],
      i: ['इ', 'ई'],
      u: ['उ', 'ऊ'],
      e: ['ए', 'ऐ'],
      o: ['ओ', 'औ']
    },
    'ml-IN': {
      a: ['അ', 'ആ', 'അം', 'അഃ', 'ആഹ്'],
      aa: ['ആ', 'അ', 'അം'],
      i: ['ഇ', 'ഈ'],
      u: ['ഉ', 'ഊ'],
      e: ['എ', 'ഏ', 'ഐ'],
      o: ['ഒ', 'ഓ', 'ഔ']
    },
    'ur-IN': {
      a: ['ا', 'آ', 'اَ', 'اُ', 'اِ'],
      aa: ['آ', 'ا'],
      i: ['اِ', 'ی'],
      u: ['اُ', 'و'],
      e: ['ے', 'ی'],
      o: ['او', 'ؤ']
    }
  };

  const TRANSLIT_PROFILES = {
    'te-IN': {
      virama: '్',
      consonants: {
        ksh: 'క్ష',
        kh: 'ఖ',
        gh: 'ఘ',
        chh: 'ఛ',
        ch: 'చ',
        jh: 'ఝ',
        th: 'థ',
        dh: 'ధ',
        ph: 'ఫ',
        bh: 'భ',
        sh: 'శ',
        rr: 'ఱ',
        gn: 'జ్ఞ',
        tr: 'త్ర',
        dr: 'ద్ర',
        kr: 'క్ర',
        gr: 'గ్ర',
        pr: 'ప్ర',
        br: 'బ్ర',
        sr: 'శ్ర',
        k: 'క',
        g: 'గ',
        c: 'క',
        j: 'జ',
        t: 'త',
        d: 'ద',
        n: 'న',
        p: 'ప',
        b: 'బ',
        m: 'మ',
        y: 'య',
        r: 'ర',
        l: 'ల',
        v: 'వ',
        w: 'వ',
        s: 'స',
        h: 'హ'
      },
      vowels: {
        aah: { independent: ['ఆహ్'], matra: ['ాహ్'] },
        aa: { independent: ['ఆ'], matra: ['ా'] },
        ee: { independent: ['ఈ', 'ఏ'], matra: ['ీ', 'ే'] },
        ii: { independent: ['ఈ'], matra: ['ీ'] },
        oo: { independent: ['ఊ', 'ఓ'], matra: ['ూ', 'ో'] },
        uu: { independent: ['ఊ'], matra: ['ూ'] },
        ai: { independent: ['ఐ'], matra: ['ై'] },
        au: { independent: ['ఔ'], matra: ['ౌ'] },
        am: { independent: ['అం'], matra: ['ం'] },
        ah: { independent: ['అః'], matra: ['ః'] },
        a: { independent: ['అ'], matra: ['', 'ా'] },
        i: { independent: ['ఇ'], matra: ['ి', 'ీ'] },
        u: { independent: ['ఉ'], matra: ['ు'] },
        e: { independent: ['ఎ', 'ఏ'], matra: ['ె', 'ే'] },
        o: { independent: ['ఒ', 'ఓ'], matra: ['ొ', 'ో'] }
      }
    },
    'kn-IN': {
      virama: '್',
      consonants: {
        ksh: 'ಕ್ಷ',
        kh: 'ಖ',
        gh: 'ಘ',
        chh: 'ಛ',
        ch: 'ಚ',
        jh: 'ಝ',
        th: 'ಥ',
        dh: 'ಧ',
        ph: 'ಫ',
        bh: 'ಭ',
        sh: 'ಶ',
        tr: 'ತ್ರ',
        kr: 'ಕ್ರ',
        gr: 'ಗ್ರ',
        pr: 'ಪ್ರ',
        br: 'ಬ್ರ',
        sr: 'ಶ್ರ',
        k: 'ಕ',
        g: 'ಗ',
        c: 'ಕ',
        j: 'ಜ',
        t: 'ತ',
        d: 'ದ',
        n: 'ನ',
        p: 'ಪ',
        b: 'ಬ',
        m: 'ಮ',
        y: 'ಯ',
        r: 'ರ',
        l: 'ಲ',
        v: 'ವ',
        w: 'ವ',
        s: 'ಸ',
        h: 'ಹ'
      },
      vowels: {
        aa: { independent: ['ಆ'], matra: ['ಾ'] },
        ee: { independent: ['ಈ', 'ಏ'], matra: ['ೀ', 'ೇ'] },
        ii: { independent: ['ಈ'], matra: ['ೀ'] },
        oo: { independent: ['ಊ', 'ಓ'], matra: ['ೂ', 'ೋ'] },
        uu: { independent: ['ಊ'], matra: ['ೂ'] },
        ai: { independent: ['ಐ'], matra: ['ೈ'] },
        au: { independent: ['ಔ'], matra: ['ೌ'] },
        am: { independent: ['ಅಂ'], matra: ['ಂ'] },
        ah: { independent: ['ಅಃ'], matra: ['ಃ'] },
        a: { independent: ['ಅ'], matra: [''] },
        i: { independent: ['ಇ'], matra: ['ಿ'] },
        u: { independent: ['ಉ'], matra: ['ು'] },
        e: { independent: ['ಎ', 'ಏ'], matra: ['ೆ', 'ೇ'] },
        o: { independent: ['ಒ', 'ಓ'], matra: ['ೊ', 'ೋ'] }
      }
    },
    'hi-IN': {
      virama: '्',
      consonants: {
        ksh: 'क्ष',
        kh: 'ख',
        gh: 'घ',
        chh: 'छ',
        ch: 'च',
        jh: 'झ',
        th: 'थ',
        dh: 'ध',
        ph: 'फ',
        bh: 'भ',
        sh: 'श',
        tr: 'त्र',
        kr: 'क्र',
        gr: 'ग्र',
        pr: 'प्र',
        br: 'ब्र',
        k: 'क',
        g: 'ग',
        c: 'क',
        j: 'ज',
        t: 'त',
        d: 'द',
        n: 'न',
        p: 'प',
        b: 'ब',
        m: 'म',
        y: 'य',
        r: 'र',
        l: 'ल',
        v: 'व',
        w: 'व',
        s: 'स',
        h: 'ह'
      },
      vowels: {
        aa: { independent: ['आ'], matra: ['ा'] },
        ee: { independent: ['ई', 'ए'], matra: ['ी', 'े'] },
        ii: { independent: ['ई'], matra: ['ी'] },
        oo: { independent: ['ऊ', 'ओ'], matra: ['ू', 'ो'] },
        uu: { independent: ['ऊ'], matra: ['ू'] },
        ai: { independent: ['ऐ'], matra: ['ै'] },
        au: { independent: ['औ'], matra: ['ौ'] },
        am: { independent: ['अं'], matra: ['ं'] },
        ah: { independent: ['अः'], matra: ['ः'] },
        a: { independent: ['अ'], matra: [''] },
        i: { independent: ['इ'], matra: ['ि'] },
        u: { independent: ['उ'], matra: ['ु'] },
        e: { independent: ['ए'], matra: ['े'] },
        o: { independent: ['ओ'], matra: ['ो'] }
      }
    }
  };

  function token() {
    return window.GGShell.getSessionToken();
  }

  function setStatus(text, isError) {
    if (!(el.statusMsg instanceof HTMLElement)) return;
    el.statusMsg.textContent = String(text || '');
    el.statusMsg.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function setModalStatus(text, isError) {
    if (!(el.modalMsg instanceof HTMLElement)) return;
    el.modalMsg.textContent = String(text || '');
    el.modalMsg.style.color = isError ? 'var(--message-error,#b42318)' : '';
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildQuery(params) {
    const out = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v === null || v === undefined || String(v).trim() === '') return;
      out.set(k, String(v));
    });
    return out.toString();
  }

  function fillSelect(select, rows, getValue, getLabel, includeAll) {
    if (!(select instanceof HTMLSelectElement)) return;
    const list = Array.isArray(rows) ? rows : [];
    const opts = [];
    if (includeAll) opts.push('<option value="">All</option>');
    list.forEach((row) => {
      const value = escapeHtml(getValue(row));
      const label = escapeHtml(getLabel(row));
      opts.push(`<option value="${value}">${label}</option>`);
    });
    select.innerHTML = opts.join('');
  }

  function institutionId() {
    return String((el.institution && el.institution.value) || '').trim();
  }

  function campusId() {
    return String((el.campus && el.campus.value) || '').trim();
  }

  function courseId() {
    return String((el.course && el.course.value) || '').trim();
  }

  function activeInstitutionId() {
    const profile = window.GGShell.getActiveProfile() || {};
    return String(profile.institutionId || profile.institution_id || profile.tenantId || profile.tenant_id || '').trim();
  }

  function sectionCampusId(row) {
    return String((row && (row.campusId || row.campus_id)) || '').trim();
  }

  function sectionCourseId(row) {
    return String((row && (row.courseId || row.course_id)) || '').trim();
  }

  function toDateTimeLocal(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    const dt = new Date(raw);
    if (Number.isNaN(dt.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  }

  function getTomorrowDateTimeLocal() {
    const dt = new Date();
    dt.setDate(dt.getDate() + 1);
    const pad = (n) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  }

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Unable to read file'));
      reader.readAsDataURL(file);
    });
  }

  function detectAttachmentType(mime) {
    const m = String(mime || '').toLowerCase();
    if (m.includes('pdf')) return 'PDF';
    if (m.startsWith('image/')) return 'IMAGE';
    return 'GENERAL';
  }

  function renderPendingAttachments() {
    if (!(el.modalAttachmentList instanceof HTMLElement)) return;
    const list = Array.isArray(state.pendingAttachments) ? state.pendingAttachments : [];
    const heading = document.querySelector('#hwAttachments summary');
    if (heading) heading.textContent = list.length ? 'Attachments (' + list.length + ')' : 'Attachments';
    if (!list.length) {
      el.modalAttachmentList.innerHTML = '<p class="msg">No files selected.</p>';
      return;
    }
    el.modalAttachmentList.innerHTML = list.map((x, index) => {
      const name = escapeHtml(x.fileName || 'file');
      const size = Number(x.sizeBytes || 0);
      const sizeLabel = size > 0 ? `${Math.round(size / 1024)} KB` : '-';
      return (
        '<article class="dash-card hw-modal-attachment-row">' +
          `<div><strong>${name}</strong><p class="msg">${escapeHtml(x.mimeType || '-') } • ${escapeHtml(sizeLabel)}</p></div>` +
          `<button type="button" class="pill table-action hw-attach-remove" data-index="${index}">Remove</button>` +
        '</article>'
      );
    }).join('');
  }

  function activeLanguageCode() {
    return String((el.modalLanguage && el.modalLanguage.value) || 'en-IN').trim();
  }

  function normalizeLanguageCode(input) {
    const raw = String(input || '').trim().toLowerCase();
    if (!raw) return '';
    const directMap = {
      en: 'en-IN',
      'en-in': 'en-IN',
      english: 'en-IN',
      kn: 'kn-IN',
      'kn-in': 'kn-IN',
      kannada: 'kn-IN',
      hi: 'hi-IN',
      'hi-in': 'hi-IN',
      hindi: 'hi-IN',
      te: 'te-IN',
      'te-in': 'te-IN',
      telugu: 'te-IN',
      ta: 'ta-IN',
      'ta-in': 'ta-IN',
      tamil: 'ta-IN',
      mr: 'mr-IN',
      'mr-in': 'mr-IN',
      marathi: 'mr-IN',
      ml: 'ml-IN',
      'ml-in': 'ml-IN',
      malayalam: 'ml-IN',
      ur: 'ur-IN',
      'ur-in': 'ur-IN',
      urdu: 'ur-IN'
    };
    return directMap[raw] || '';
  }

  function inferLanguageFromText(text) {
    const value = String(text || '').toLowerCase();
    if (!value) return '';
    if (value.includes('kannada') || value.includes('ಕನ್ನಡ')) return 'kn-IN';
    if (value.includes('hindi') || value.includes('हिंदी')) return 'hi-IN';
    if (value.includes('telugu') || value.includes('తెలుగు')) return 'te-IN';
    if (value.includes('tamil') || value.includes('தமிழ்')) return 'ta-IN';
    if (value.includes('marathi') || value.includes('मराठी')) return 'mr-IN';
    if (value.includes('malayalam') || value.includes('മലയാളം')) return 'ml-IN';
    if (value.includes('urdu') || value.includes('اردو')) return 'ur-IN';
    return '';
  }

  function getDefaultScriptLanguage() {
    const profile = window.GGShell && typeof window.GGShell.getActiveProfile === 'function'
      ? (window.GGShell.getActiveProfile() || {})
      : {};
    const fromFields = [
      profile.preferredLanguageCode,
      profile.languageCode,
      profile.locale,
      profile.language,
      profile.preferredLanguage,
      profile.contentLanguageCode,
      profile.defaultLanguageCode
    ].map(normalizeLanguageCode).find(Boolean);
    if (fromFields) return fromFields;

    const inferred = inferLanguageFromText([
      profile.subjectName,
      profile.primarySubject,
      profile.displayName,
      profile.designationName,
      profile.roleName
    ].filter(Boolean).join(' '));
    return inferred || 'en-IN';
  }

  function isEnglishScriptLanguage() {
    return activeLanguageCode() === 'en-IN';
  }

  function selectedText(selectEl, fallback) {
    if (!(selectEl instanceof HTMLSelectElement)) return String(fallback || '');
    const opt = selectEl.options[selectEl.selectedIndex];
    return String((opt && opt.textContent) || fallback || '').trim();
  }

  function refreshAdvancedSummary() {
    if (!(el.advancedSummaryText instanceof HTMLElement)) return;
    const yearText = selectedText(el.modalAcademicYear, 'Current');
    const typeText = selectedText(el.modalType, 'Written');
    const difficultyText = selectedText(el.modalDifficulty, 'Medium');
    const resubText = selectedText(el.modalAllowResubmission, 'false') === 'true' ? 'Yes' : 'No';
    const est = Number((el.modalEstimated && el.modalEstimated.value) || 0);
    const estText = Number.isFinite(est) && est > 0 ? `${Math.round(est)} min` : '-';
    const maxMarksRaw = String((el.modalMaxMarks && el.modalMaxMarks.value) || '').trim();
    const maxMarksText = maxMarksRaw ? maxMarksRaw : '-';
    el.advancedSummaryText.textContent = `${yearText} • ${typeText} • ${difficultyText} • Est: ${estText} • Max: ${maxMarksText} • Resubmission: ${resubText}`;
  }

  function refreshLanguageSummary() {
    if (!(el.languageSummaryText instanceof HTMLElement)) return;
    const languageText = selectedText(el.modalLanguage, 'English');
    if (isEnglishScriptLanguage()) {
      el.languageSummaryText.textContent = `${languageText} • Native input`;
      return;
    }
    const secondaryText = selectedText(el.modalLanguageSecondary, 'None') || 'None';
    const modeText = selectedText(el.modalTypingMode, 'Phonetic Transliteration');
    const helperText = selectedText(el.modalTypingHelper, 'On');
    el.languageSummaryText.textContent = `${languageText} • Secondary: ${secondaryText} • ${modeText} • Suggestions: ${helperText}`;
  }

  function refreshLanguageTypingVisibility() {
    const english = isEnglishScriptLanguage();
    if (el.modalLanguageSecondaryWrap instanceof HTMLElement) {
      el.modalLanguageSecondaryWrap.classList.toggle('hidden', english);
    }
    if (el.modalTypingModeWrap instanceof HTMLElement) {
      el.modalTypingModeWrap.classList.toggle('hidden', english);
    }
    if (el.modalTypingHelperWrap instanceof HTMLElement) {
      el.modalTypingHelperWrap.classList.toggle('hidden', english);
    }
    if (english && el.modalLanguageSecondary instanceof HTMLSelectElement) {
      el.modalLanguageSecondary.value = '';
    }
    refreshLanguageSummary();
  }

  function typingEnabled() {
    const mode = String((el.modalTypingMode && el.modalTypingMode.value) || 'NATIVE').toUpperCase();
    const helper = String((el.modalTypingHelper && el.modalTypingHelper.value) || 'false') === 'true';
    return mode === 'PHONETIC' && helper && !isEnglishScriptLanguage();
  }

  function detectScriptMismatch(text, langCode) {
    const value = String(text || '');
    if (!value.trim()) return false;
    const latin = (value.match(/[A-Za-z]/g) || []).length;
    const indic = (value.match(/[\u0900-\u097F\u0C80-\u0CFF\u0B80-\u0BFF\u0D00-\u0D7F\u0600-\u06FF]/g) || []).length;
    if (langCode === 'en-IN') return false;
    return latin > indic * 2 && latin >= 8;
  }

  function getRomanTokenRange(value, caretPos) {
    const text = String(value || '');
    let caret = Number(caretPos || 0);
    if (!Number.isFinite(caret)) caret = 0;
    caret = Math.max(0, Math.min(text.length, caret));
    let start = caret;
    while (start > 0 && /[A-Za-z]/.test(text[start - 1])) start -= 1;
    let end = caret;
    while (end < text.length && /[A-Za-z]/.test(text[end])) end += 1;
    const token = text.slice(start, end);
    return { start, end, token };
  }

  function suggestWords(word, langCode) {
    const normalized = String(word || '').trim().toLowerCase();
    if (!normalized) return [];

    const out = [];
    const pushUnique = (value) => {
      const v = String(value || '').trim();
      if (!v) return;
      if (!out.includes(v)) out.push(v);
    };

    const advanced = advancedPhoneticCandidates(normalized, langCode);
    advanced.forEach(pushUnique);

    const seeds = PHONETIC_SEED_SUGGESTIONS[langCode] || {};
    const seedList = seeds[normalized];
    if (Array.isArray(seedList)) seedList.forEach(pushUnique);

    const map = TRANSLIT_MAP[langCode] || {};
    const direct = map[normalized];
    if (Array.isArray(direct)) direct.forEach(pushUnique);

    Object.keys(map)
      .filter((k) => k.startsWith(normalized))
      .slice(0, 8)
      .forEach((k) => {
        const values = map[k];
        if (Array.isArray(values)) values.forEach(pushUnique);
      });

    const units = PHONETIC_UNIT_MAP[langCode] || {};
    const unitDirect = units[normalized];
    if (unitDirect) pushUnique(unitDirect);

    Object.keys(units)
      .filter((k) => k.startsWith(normalized))
      .slice(0, 8)
      .forEach((k) => pushUnique(units[k]));

    const greedy = transliterateGreedy(normalized, units);
    if (greedy) pushUnique(greedy);

    const imeCandidates = transliterateImeCandidates(normalized, langCode);
    imeCandidates.forEach(pushUnique);

    if (normalized === 'a' || normalized === 'aa' || normalized === 'aah') {
      pushUnique(units.a || '');
      pushUnique(units.aa || '');
      pushUnique(units.aah || '');
    }

    pushUnique(normalized);
    const ranked = rankCandidates(normalized, langCode, out);
    return ranked.slice(0, 8);
  }

  function rankCandidates(word, langCode, values) {
    const list = Array.isArray(values) ? values.slice() : [];
    if (langCode !== 'te-IN') return list;
    const w = String(word || '').toLowerCase();
    return list.sort((a, b) => scoreTeluguCandidate(w, b) - scoreTeluguCandidate(w, a));
  }

  function scoreTeluguCandidate(word, candidate) {
    const c = String(candidate || '');
    let score = 0;
    if (!c) return -100;
    if (/^[A-Za-z]+$/.test(c)) score -= 100;
    if (c.includes('ణ')) score -= 2;
    if (c.includes('న')) score += 1;
    if (word.includes('aa') && c.includes('ా')) score += 4;
    if (word.includes('ee') && (c.includes('ీ') || c.includes('ఏ'))) score += 3;
    if (word.includes('oo') && (c.includes('ూ') || c.includes('ో'))) score += 3;
    if (word.endsWith('ni')) {
      if (c.endsWith('ని')) score += 5;
      if (c.endsWith('ణి')) score -= 2;
      if (c.endsWith('నీ')) score += 2;
    }
    if (word.endsWith('ndi')) {
      if (c.endsWith('ండి')) score += 5;
      if (c.endsWith('ంది')) score += 4;
      if (c.endsWith('న్డి')) score += 2;
    }
    if (word === 'rani') {
      if (c === 'రాణి') score += 14;
      if (c === 'రాని') score += 10;
      if (c === 'రని') score += 8;
    }
    if (word === 'eeroju') {
      if (c === 'ఈరోజు') score += 14;
      if (c === 'ఏరోజు') score += 9;
    }
    if (word === 'nundi') {
      if (c === 'నుండి') score += 14;
      if (c === 'నుంది') score += 10;
    }
    score += Math.max(0, 20 - c.length);
    return score;
  }

  function advancedPhoneticCandidates(word, langCode) {
    if (langCode === 'te-IN') return teluguAdvancedCandidates(word);
    return [];
  }

  function teluguAdvancedCandidates(word, disableSuffixBoost) {
    const input = String(word || '').trim().toLowerCase();
    if (!input) return [];

    const consonants = {
      ksh: ['క్ష'],
      kh: ['ఖ'],
      gh: ['ఘ'],
      chh: ['ఛ'],
      ch: ['చ'],
      jh: ['ఝ'],
      th: ['థ', 'త'],
      dh: ['ధ', 'ద'],
      ph: ['ఫ'],
      bh: ['భ'],
      sh: ['శ', 'ష', 'స'],
      ng: ['ఙ', 'ంగ'],
      ny: ['ఞ'],
      k: ['క'],
      g: ['గ'],
      c: ['క', 'చ'],
      j: ['జ'],
      t: ['త', 'ట'],
      d: ['ద', 'డ'],
      n: ['న', 'ణ'],
      p: ['ప'],
      b: ['బ'],
      m: ['మ'],
      y: ['య'],
      r: ['ర'],
      l: ['ల'],
      v: ['వ'],
      w: ['వ'],
      s: ['స', 'శ'],
      h: ['హ']
    };

    const vowels = {
      aah: { indep: ['ఆహ్'], matra: ['ాహ్'] },
      aa: { indep: ['ఆ'], matra: ['ా'] },
      ee: { indep: ['ఈ', 'ఏ'], matra: ['ీ', 'ే'] },
      ii: { indep: ['ఈ'], matra: ['ీ'] },
      oo: { indep: ['ఊ', 'ఓ'], matra: ['ూ', 'ో'] },
      uu: { indep: ['ఊ'], matra: ['ూ'] },
      ai: { indep: ['ఐ'], matra: ['ై'] },
      au: { indep: ['ఔ'], matra: ['ౌ'] },
      am: { indep: ['అం'], matra: ['ం'] },
      ah: { indep: ['అః'], matra: ['ః'] },
      a: { indep: ['అ'], matra: [''] },
      i: { indep: ['ఇ'], matra: ['ి'] },
      u: { indep: ['ఉ'], matra: ['ు'] },
      e: { indep: ['ఎ', 'ఏ'], matra: ['ె', 'ే'] },
      o: { indep: ['ఒ', 'ఓ'], matra: ['ొ', 'ో'] }
    };

    const consonantKeys = Object.keys(consonants).sort((a, b) => b.length - a.length);
    const vowelKeys = Object.keys(vowels).sort((a, b) => b.length - a.length);
    const maxCandidates = 24;
    const results = [];
    const seen = new Set();

    function addResult(value) {
      const v = String(value || '').trim();
      if (!v) return;
      if (seen.has(v)) return;
      seen.add(v);
      results.push(v);
    }

    function expand(pos, text, prevWasConsonant) {
      if (results.length >= maxCandidates) return;
      if (pos >= input.length) {
        addResult(text);
        return;
      }

      const rest = input.slice(pos);

      // vowel-start syllable
      for (const vk of vowelKeys) {
        if (!rest.startsWith(vk)) continue;
        const v = vowels[vk];
        (v.indep || []).forEach((iv) => expand(pos + vk.length, `${text}${iv}`, false));
      }

      // consonant + optional vowel
      for (const ck of consonantKeys) {
        if (!rest.startsWith(ck)) continue;
        const consonantOptions = consonants[ck] || [];
        const afterCon = input.slice(pos + ck.length);

        let matchedVowel = false;
        for (const vk of vowelKeys) {
          if (!afterCon.startsWith(vk)) continue;
          matchedVowel = true;
          const v = vowels[vk];
          consonantOptions.forEach((copt) => {
            (v.matra || ['']).forEach((mv) => expand(pos + ck.length + vk.length, `${text}${copt}${mv}`, false));
          });
        }

        // consonant with inherent "a"
        consonantOptions.forEach((copt) => expand(pos + ck.length, `${text}${copt}`, true));

        // nasal before consonant cluster (e.g., n+d -> ం + ద...)
        if (ck === 'n' && afterCon.length > 0) {
          for (const nextCk of consonantKeys) {
            if (!afterCon.startsWith(nextCk)) continue;
            const nextOpts = consonants[nextCk] || [];
            const afterNext = input.slice(pos + ck.length + nextCk.length);
            let hit = false;
            for (const vk of vowelKeys) {
              if (!afterNext.startsWith(vk)) continue;
              hit = true;
              const v = vowels[vk];
              nextOpts.forEach((nopt) => {
                (v.matra || ['']).forEach((mv) => {
                  expand(pos + ck.length + nextCk.length + vk.length, `${text}ం${nopt}${mv}`, false);
                });
              });
            }
            if (!hit) {
              nextOpts.forEach((nopt) => expand(pos + ck.length + nextCk.length, `${text}ం${nopt}`, true));
            }
          }
        }
      }

      // fallback char passthrough for unknown roman chunks
      if (!prevWasConsonant) {
        expand(pos + 1, `${text}${input[pos]}`, false);
      }
    }

    expand(0, '', false);

    // target common patterns for better "nundi/eeroju" style suggestions
    const suffixBoosts = [];
    if (!disableSuffixBoost && input.endsWith('ndi')) {
      const prefix = input.slice(0, -3);
      const prefixCandidates = teluguAdvancedCandidates(prefix, true).slice(0, 6);
      prefixCandidates.forEach((p) => {
        suffixBoosts.push(`${p}ండి`);
        suffixBoosts.push(`${p}ంది`);
        suffixBoosts.push(`${p}న్డి`);
        suffixBoosts.push(`${p}ండీ`);
      });
    }
    if (!disableSuffixBoost && input.endsWith('ju')) {
      const prefix = input.slice(0, -2);
      const prefixCandidates = teluguAdvancedCandidates(prefix, true).slice(0, 6);
      prefixCandidates.forEach((p) => {
        suffixBoosts.push(`${p}జు`);
        suffixBoosts.push(`${p}జూ`);
        suffixBoosts.push(`${p}జో`);
      });
    }
    suffixBoosts.forEach(addResult);

    return results.slice(0, maxCandidates);
  }

  function transliterateImeCandidates(word, langCode) {
    const profile = TRANSLIT_PROFILES[langCode];
    const normalized = String(word || '').trim().toLowerCase();
    if (!profile || !normalized) return [];
    const tokenizations = romanTokenizations(normalized, profile, 30);
    const out = [];
    const seen = new Set();
    for (const tokens of tokenizations) {
      const candidates = renderTokensToScript(tokens, profile, 12);
      for (const c of candidates) {
        if (!c || seen.has(c)) continue;
        seen.add(c);
        out.push(c);
        if (out.length >= 16) return out;
      }
    }
    return out;
  }

  function romanTokenizations(word, profile, maxPaths) {
    const vowels = Object.keys(profile.vowels || {});
    const consonants = Object.keys(profile.consonants || {});
    const tokens = Array.from(new Set([...vowels, ...consonants])).sort((a, b) => b.length - a.length);
    const out = [];
    function walk(index, path) {
      if (out.length >= maxPaths) return;
      if (index >= word.length) {
        out.push(path.slice());
        return;
      }
      let matched = false;
      for (const token of tokens) {
        if (!token) continue;
        if (word.slice(index, index + token.length) === token) {
          matched = true;
          path.push(token);
          walk(index + token.length, path);
          path.pop();
          if (out.length >= maxPaths) return;
        }
      }
      if (!matched) {
        path.push(word[index]);
        walk(index + 1, path);
        path.pop();
      }
    }
    walk(0, []);
    return out;
  }

  function renderTokensToScript(tokens, profile, maxOut) {
    const states = [{ text: '', pendingConsonant: false }];
    const out = [];
    const vowels = profile.vowels || {};
    const consonants = profile.consonants || {};
    const virama = String(profile.virama || '');

    const pushState = (nextStates, state) => {
      if (nextStates.length >= maxOut * 3) return;
      nextStates.push(state);
    };

    for (const token of tokens) {
      const nextStates = [];
      const vowel = vowels[token];
      const consonant = consonants[token];
      if (vowel) {
        const independent = Array.isArray(vowel.independent) ? vowel.independent : [];
        const matra = Array.isArray(vowel.matra) ? vowel.matra : [];
        states.forEach((st) => {
          if (st.pendingConsonant) {
            const signs = matra.length ? matra : [''];
            signs.forEach((m) => pushState(nextStates, { text: `${st.text}${m}`, pendingConsonant: false }));
          } else {
            const signs = independent.length ? independent : [''];
            signs.forEach((ch) => pushState(nextStates, { text: `${st.text}${ch}`, pendingConsonant: false }));
          }
        });
      } else if (consonant) {
        states.forEach((st) => {
          const base = st.pendingConsonant ? `${st.text}${virama}${consonant}` : `${st.text}${consonant}`;
          pushState(nextStates, { text: base, pendingConsonant: true });
        });
      } else {
        states.forEach((st) => pushState(nextStates, { text: `${st.text}${token}`, pendingConsonant: false }));
      }
      states.splice(0, states.length, ...nextStates.slice(0, maxOut * 3));
      if (!states.length) break;
    }

    const seen = new Set();
    states.forEach((st) => {
      const text = String(st.text || '').trim();
      if (!text || seen.has(text)) return;
      seen.add(text);
      out.push(text);
    });
    return out.slice(0, maxOut);
  }

  function transliterateGreedy(input, units) {
    const value = String(input || '').trim().toLowerCase();
    if (!value || !units || !Object.keys(units).length) return '';
    const keys = Object.keys(units).sort((a, b) => b.length - a.length);
    let i = 0;
    let out = '';
    while (i < value.length) {
      let matched = false;
      for (const key of keys) {
        if (!key) continue;
        if (value.slice(i, i + key.length) === key) {
          out += String(units[key] || '');
          i += key.length;
          matched = true;
          break;
        }
      }
      if (!matched) {
        out += value[i];
        i += 1;
      }
    }
    return out;
  }

  function renderTypingSuggestions() {
    if (!(el.typingPanel instanceof HTMLElement) || !(el.typingSuggestions instanceof HTMLElement)) return;
    const enabled = typingEnabled();
    el.typingPanel.classList.toggle('hidden', !enabled);
    if (!enabled) {
      el.typingSuggestions.innerHTML = '';
      return;
    }
    const langCode = activeLanguageCode();
    if (el.typingHint instanceof HTMLElement) {
      el.typingHint.textContent = LANG_HINT_TEXT[langCode] || 'Phonetic helper active.';
    }
    const list = state.typing.suggestions;
    if (!list.length) {
      el.typingSuggestions.innerHTML = '<span class="msg">Suggestions appear while typing.</span>';
      return;
    }
    el.typingSuggestions.innerHTML = list.map((word, idx) => {
      const active = idx === state.typing.selectedIndex ? 'is-active' : '';
      return `<button type="button" class="hw-suggest-chip ${active}" data-index="${idx}">${escapeHtml(word)}</button>`;
    }).join('');
  }

  function replaceActiveWord(input, replacement, preferredStart, preferredEnd) {
    if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) return;
    const start = Number(preferredStart);
    const end = Number(preferredEnd);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end > input.value.length) return;
    const currentWord = input.value.slice(start, end);
    if (!currentWord.trim()) return;
    const insertText = String(replacement || '');
    if (!insertText) return;
    const scrollTop = input instanceof HTMLTextAreaElement ? input.scrollTop : 0;
    input.setSelectionRange(start, end);
    input.setRangeText(insertText, start, end, 'end');
    const newPos = start + insertText.length;
    input.setSelectionRange(newPos, newPos);
    if (input instanceof HTMLTextAreaElement) input.scrollTop = scrollTop;
    input.focus();
    state.typing.caretStart = newPos;
    state.typing.caretEnd = newPos;
    state.typing.tokenStart = -1;
    state.typing.tokenEnd = -1;
    state.typing.sourceValue = String(input.value || '');
    const inputEvent = new Event('input', { bubbles: true });
    input.dispatchEvent(inputEvent);
  }

  function getActiveTypingInput() {
    const active = document.activeElement;
    if (active instanceof HTMLTextAreaElement && active.id === 'hwModalDescription') return active;
    if (active instanceof HTMLInputElement && active.id === 'hwModalTitleField') return active;
    const activeId = String(state.typing.activeInputId || '');
    if (activeId === 'hwModalDescription' && el.modalDescription instanceof HTMLTextAreaElement) return el.modalDescription;
    if (el.modalTitleField instanceof HTMLInputElement) return el.modalTitleField;
    return null;
  }

  function resolveInsertionRange(input, preferredCaret) {
    const activeWord = String(state.typing.activeWord || '').toLowerCase();
    const value = String(input.value || '');
    if (!activeWord) return null;
    let start = Number(state.typing.tokenStart);
    let end = Number(state.typing.tokenEnd);

    const valid =
      Number.isInteger(start) &&
      Number.isInteger(end) &&
      start >= 0 &&
      end >= start &&
      end <= value.length &&
      state.typing.sourceValue === value &&
      /^[A-Za-z]+$/.test(String(value.slice(start, end))) &&
      String(value.slice(start, end)).toLowerCase() === activeWord;
    if (valid) return { start, end };
    return null;
  }

  function clearSuggestions() {
    state.typing.activeWord = '';
    state.typing.selectedIndex = 0;
    state.typing.suggestions = [];
    state.typing.tokenStart = -1;
    state.typing.tokenEnd = -1;
    state.typing.sourceValue = '';
    renderTypingSuggestions();
  }

  function refreshScriptHint() {
    if (!(el.typingHint instanceof HTMLElement)) return;
    if (!typingEnabled()) return;
    const langCode = activeLanguageCode();
    const value = `${String((el.modalTitleField && el.modalTitleField.value) || '')} ${String((el.modalDescription && el.modalDescription.value) || '')}`;
    if (detectScriptMismatch(value, langCode)) {
      el.typingHint.textContent = 'Warning: selected language and typed script look different. Save is still allowed.';
      el.typingHint.classList.add('is-warning');
    } else {
      el.typingHint.textContent = LANG_HINT_TEXT[langCode] || 'Phonetic helper active.';
      el.typingHint.classList.remove('is-warning');
    }
  }

  function onTypingInput(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    if (!typingEnabled()) {
      clearSuggestions();
      return;
    }
    const id = target.id || '';
    if (id !== 'hwModalTitleField' && id !== 'hwModalDescription') return;
    state.typing.activeInputId = id;
    const caret = Number(target.selectionStart || 0);
    state.typing.caretStart = caret;
    state.typing.caretEnd = Number(target.selectionEnd || caret);
    const range = getRomanTokenRange(target.value, caret);
    state.typing.tokenStart = range.start;
    state.typing.tokenEnd = range.end;
    state.typing.sourceValue = String(target.value || '');
    const word = String(range.token || '').trim().toLowerCase();
    state.typing.activeWord = word;
    state.typing.selectedIndex = 0;
    state.typing.suggestions = suggestWords(word, activeLanguageCode());
    renderTypingSuggestions();
    refreshScriptHint();
  }

  function onTypingKeydown(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    if (!typingEnabled()) return;
    const list = state.typing.suggestions;
    if (!list.length) return;
    state.typing.caretStart = Number(target.selectionStart || 0);
    state.typing.caretEnd = Number(target.selectionEnd || state.typing.caretStart);
    const range = getRomanTokenRange(target.value, state.typing.caretStart);
    state.typing.tokenStart = range.start;
    state.typing.tokenEnd = range.end;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      state.typing.selectedIndex = Math.min(list.length - 1, state.typing.selectedIndex + 1);
      renderTypingSuggestions();
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      state.typing.selectedIndex = Math.max(0, state.typing.selectedIndex - 1);
      renderTypingSuggestions();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      clearSuggestions();
      return;
    }
  }

  function bindTypingHelper() {
    if (!(el.modalTitleField instanceof HTMLInputElement) || !(el.modalDescription instanceof HTMLTextAreaElement)) return;
    [el.modalTitleField, el.modalDescription].forEach((input) => {
      input.addEventListener('input', onTypingInput);
      input.addEventListener('keydown', onTypingKeydown);
      input.addEventListener('focus', () => {
        state.typing.activeInputId = input.id || state.typing.activeInputId;
        state.typing.caretStart = Number(input.selectionStart || 0);
        state.typing.caretEnd = Number(input.selectionEnd || state.typing.caretStart);
        state.typing.sourceValue = String(input.value || '');
      });
      input.addEventListener('click', () => {
        state.typing.caretStart = Number(input.selectionStart || 0);
        state.typing.caretEnd = Number(input.selectionEnd || state.typing.caretStart);
        state.typing.activeInputId = input.id || state.typing.activeInputId;
        state.typing.sourceValue = String(input.value || '');
      });
      input.addEventListener('keyup', () => {
        state.typing.caretStart = Number(input.selectionStart || 0);
        state.typing.caretEnd = Number(input.selectionEnd || state.typing.caretStart);
        state.typing.activeInputId = input.id || state.typing.activeInputId;
        state.typing.sourceValue = String(input.value || '');
      });
      input.addEventListener('blur', refreshScriptHint);
    });
    if (el.modalTypingMode instanceof HTMLSelectElement) {
      el.modalTypingMode.addEventListener('change', () => {
        clearSuggestions();
        renderTypingSuggestions();
        refreshScriptHint();
        refreshAdvancedSummary();
        refreshLanguageSummary();
      });
    }
    if (el.modalTypingHelper instanceof HTMLSelectElement) {
      el.modalTypingHelper.addEventListener('change', () => {
        clearSuggestions();
        renderTypingSuggestions();
        refreshScriptHint();
        refreshAdvancedSummary();
        refreshLanguageSummary();
      });
    }
    if (el.modalLanguage instanceof HTMLSelectElement) {
      el.modalLanguage.addEventListener('change', () => {
        refreshLanguageTypingVisibility();
        clearSuggestions();
        renderTypingSuggestions();
        refreshScriptHint();
        refreshAdvancedSummary();
        refreshLanguageSummary();
      });
    }
    if (el.typingSuggestions instanceof HTMLElement) {
      el.typingSuggestions.addEventListener('mousedown', (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const chip = target.closest('.hw-suggest-chip');
        if (chip) event.preventDefault();
      });
      el.typingSuggestions.addEventListener('click', (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const chip = target.closest('.hw-suggest-chip');
        if (!(chip instanceof HTMLElement)) return;
        const idx = Number(chip.dataset.index || -1);
        if (!Number.isInteger(idx) || idx < 0 || idx >= state.typing.suggestions.length) return;
        const input = getActiveTypingInput();
        if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) return;
        const caret = Math.max(0, Math.min(input.value.length, Number(state.typing.caretStart || input.selectionStart || 0)));
        input.focus();
        input.setSelectionRange(caret, caret);
        const range = resolveInsertionRange(input, caret);
        if (!range) return;
        state.typing.tokenStart = range.start;
        state.typing.tokenEnd = range.end;
        replaceActiveWord(
          input,
          state.typing.suggestions[idx],
          range.start,
          range.end
        );
        clearSuggestions();
        setTimeout(() => input.focus(), 0);
      });
    }
  }

  async function appendAttachmentFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setModalStatus('Preparing attachment(s)...');
    for (const file of files) {
      const dataUrl = await fileToDataUrl(file);
      state.pendingAttachments.push({
        fileName: String(file.name || 'attachment'),
        mimeType: String(file.type || ''),
        fileType: detectAttachmentType(file.type),
        dataUrl,
        sizeBytes: Number(file.size || 0)
      });
    }
    renderPendingAttachments();
    setModalStatus(`${state.pendingAttachments.length} attachment(s) ready.`);
  }

  function updatePager() {
    if (el.prevBtn) el.prevBtn.disabled = state.page <= 1;
    if (el.nextBtn) el.nextBtn.disabled = state.page >= state.totalPages;
  }

  function updateMeta() {
    if (!(el.pageMeta instanceof HTMLElement)) return;
    if (!state.total) {
      el.pageMeta.textContent = 'No homework found';
      return;
    }
    const start = ((state.page - 1) * state.pageSize) + 1;
    const end = Math.min(state.total, start + state.rows.length - 1);
    el.pageMeta.textContent = `Showing ${start}-${end} of ${state.total} • Page ${state.page} of ${state.totalPages}`;
  }

  function refreshSectionFilters() {
    const selectedCampus = campusId();
    const selectedCourse = courseId();
    const filtered = state.sections.filter((s) => {
      const campusOk = !selectedCampus || sectionCampusId(s) === selectedCampus;
      const courseOk = !selectedCourse || sectionCourseId(s) === selectedCourse;
      return campusOk && courseOk;
    });
    fillSelect(el.section, filtered, (x) => x.id, (x) => x.name, true);
  }

  function refreshWardFieldVisibility() {
    if (!(el.wardField instanceof HTMLElement)) return;
    const show = state.scopedToWards && state.wards.length > 0;
    el.wardField.classList.toggle('hidden', !show);
    if (el.calendarBtn) el.calendarBtn.classList.toggle('hidden', show);
    if (el.analyticsBtn) el.analyticsBtn.classList.toggle('hidden', show);
  }

  function refreshTableHeader() {
    const headRow = document.querySelector('.entity-table thead tr');
    if (!(headRow instanceof HTMLElement)) return;
    const progressHeader = state.scopedToWards ? 'My Ward Progress' : 'Submissions';
    headRow.innerHTML =
      '<th>Due</th><th>Title</th><th>Course</th><th>Section</th><th>Subject</th><th>Type</th><th>Difficulty</th><th>Status</th>' +
      `<th>${progressHeader}</th><th>Assigned By</th><th>Actions</th>`;
  }

  function refreshModalSections() {
    const selectedCampus = String((el.modalCampus && el.modalCampus.value) || '').trim();
    const selectedCourse = String((el.modalCourse && el.modalCourse.value) || '').trim();
    const filtered = state.sections.filter((s) => {
      const campusOk = !selectedCampus || sectionCampusId(s) === selectedCampus;
      const courseOk = !selectedCourse || sectionCourseId(s) === selectedCourse;
      return campusOk && courseOk;
    });
    fillSelect(el.modalSection, filtered, (x) => x.id, (x) => x.name, false);
  }

  function renderRows() {
    if (!(el.body instanceof HTMLElement)) return;
    if (!state.rows.length) {
      el.body.innerHTML = '<tr><td colspan="11">No homework found for selected filters.</td></tr>';
      updateMeta();
      updatePager();
      return;
    }
    el.body.innerHTML = state.rows.map((row) => {
      const due = toDateTimeLocal(row.dueAt).replace('T', ' ') || '-';
      const sub = state.scopedToWards
        ? `${Number(row.evaluatedWards || 0)}/${Number(row.submittedWards || 0)}/${Number(row.applicableWards || 0)}`
        : `${Number(row.evaluatedCount || 0)} / ${Number(row.submissionCount || 0)}`;
      const editBtn = state.canCreate
        ? `<button type="button" class="pill table-action hw-edit" data-id="${escapeHtml(row.homeworkId)}">Modify</button>`
        : `<button type="button" class="pill table-action readonly-dither" disabled aria-disabled="true" title="${escapeHtml(READ_ONLY_REASON)}">Modify</button>`;
      const viewBtn = `<button type="button" class="pill table-action hw-view" data-id="${escapeHtml(row.homeworkId)}">View</button>`;
      return (
        '<tr>' +
          `<td>${escapeHtml(due)}</td>` +
          `<td>${escapeHtml(row.title || '-')}</td>` +
          `<td>${escapeHtml(row.courseName || '-')}</td>` +
          `<td>${escapeHtml(row.sectionName || '-')}</td>` +
          `<td>${escapeHtml(row.subjectName || '-')}</td>` +
          `<td>${escapeHtml(row.assignmentType || 'WRITTEN')}</td>` +
          `<td>${escapeHtml(row.difficultyLevel || 'MEDIUM')}</td>` +
          `<td>${escapeHtml(row.status || 'DRAFT')}</td>` +
          `<td>${escapeHtml(sub)}</td>` +
          `<td>${escapeHtml(row.assignedBy || '-')}</td>` +
          `<td>${viewBtn} ${editBtn}</td>` +
        '</tr>'
      );
    }).join('');
    updateMeta();
    updatePager();
  }

  async function saveEditorContext(out,owner,epoch){
    const sync=window.GGSync,p=window.GGShell.getActiveProfile();
    const valid=()=>owner===sync.identity() && epoch===localStorage.getItem('gg_read_epoch');
    if(!window.GGSession || !owner || !valid() || p?.roleCode!=='TEACHER' || out.institutionId!==p.tenantId)return;
    const store=await sync.vault('feed:homework-editor');
    if(!store || !valid())return;
    const campus=p.campusId || (out.campuses.length===1?out.campuses[0].id:null);
    if(!campus || !out.canCreate || !window.GGShell.canSync('manage_homework'))return store.remove();
    const roster=await sync.read('teacher-roster');
    if(!valid())return;
    const periods=(out.periods||[]).filter(x=>x.campusId===campus);
    const sections=out.sections.filter(s=>s.campusId===campus &&
      (periods.some(x=>x.sectionId===s.id) || roster?.classes?.some(c=>c.id===s.id && c.campusId===campus)));
    if(!sections.length)return store.remove();
    const syncedAt=Date.now();
    const expires=Math.min(syncedAt+window.GGWork.lifetime,roster?.expires||Infinity);
    await store.save({syncedAt,expires,canCreate:true,sections,periods,
      institutions:out.institutions.filter(i=>i.id===p.tenantId),campuses:out.campuses.filter(c=>c.id===campus),
      courses:out.courses.filter(c=>sections.some(s=>s.courseId===c.id)),
      subjects:out.subjects.filter(s=>periods.some(x=>x.subjectId===s.id)),
      academicYears:out.academicYears.filter(y=>sections.some(s=>s.academicYearId===y.id))},expires-syncedAt);
  }

  async function loadLookups() {
    const requested = institutionId() || activeInstitutionId();
    const saved=window.GGShell.savedScreen?.();
    const owner=window.GGSync?.identity(),epoch=localStorage.getItem('gg_read_epoch');
    const params=buildQuery({
      token: token(),
      institutionId: requested || undefined
    });
    const p=window.GGShell.getActiveProfile();
    const out = saved?.record || (window.GGSync?.nativeRecords && p?.roleCode==='TEACHER' && requested===p.tenantId?
      await window.GGShell.mobileRead('homework/lookups',params,'sections',(s,result)=>result.canCreate &&
        (!p.campusId || s.campusId===p.campusId) && result.periods?.some(x=>x.sectionId===s.id && x.campusId===s.campusId)):
      await window.GGShell.getJson(window.GGShell.api('/homework/lookups?'+params)));

    if (!out || out.ok === false) {
      setStatus((out && out.error) || 'Unable to load homework context', true);
      return false;
    }

    if(!saved && window.GGSession)await saveEditorContext(out,owner,epoch).catch(()=>{});
    state.canCreate = Boolean(out.canCreate ?? out.canManage);
    state.periods=out.periods||[];
    state.canEvaluate = Boolean(out.canEvaluate ?? out.canManage);
    state.canManage = Boolean(out.canManage ?? (state.canCreate || state.canEvaluate));
    state.viewerType = String(out.viewerType || 'GENERAL').toUpperCase();
    state.scopedToWards = Boolean(out.viewerType === 'PARENT' || out.viewerType === 'STUDENT');
    state.institutions = Array.isArray(out.institutions) ? out.institutions : [];
    state.campuses = Array.isArray(out.campuses) ? out.campuses : [];
    state.courses = Array.isArray(out.courses) ? out.courses : [];
    state.sections = Array.isArray(out.sections) ? out.sections : [];
    state.subjects = Array.isArray(out.subjects) ? out.subjects : [];
    state.academicYears = Array.isArray(out.academicYears) ? out.academicYears : [];
    state.wards = Array.isArray(out.wards) ? out.wards : [];

    fillSelect(el.institution, state.institutions, (x) => x.id, (x) => x.name, false);
    if (el.institution && requested && state.institutions.some((x) => String(x.id) === requested)) {
      el.institution.value = requested;
    }
    fillSelect(el.campus, state.campuses, (x) => x.id, (x) => x.name, true);
    window.GGShell.selectContext(el.institution);
    window.GGShell.selectContext(el.campus);
    fillSelect(el.course, state.courses, (x) => x.id, (x) => x.name, true);
    fillSelect(el.subject, state.subjects, (x) => x.id, (x) => x.name, true);
    fillSelect(el.ward, state.wards, (x) => x.studentId, (x) => `${x.fullName} (${x.admissionNumber || '-'})`, true);
    if (el.ward instanceof HTMLSelectElement && state.scopedToWards && state.wards.length === 1) {
      el.ward.value = String(state.wards[0].studentId || '');
    }
    refreshSectionFilters();
    refreshWardFieldVisibility();
    refreshTableHeader();

    fillSelect(el.modalCampus, state.campuses, (x) => x.id, (x) => x.name, false);
    fillSelect(el.modalCourse, state.courses, (x) => x.id, (x) => x.name, false);
    fillSelect(el.modalSection, state.sections, (x) => x.id, (x) => x.name, false);
    fillSelect(el.modalSubject, state.subjects, (x) => x.id, (x) => x.name, true);
    fillSelect(el.modalAcademicYear, state.academicYears, (x) => x.id, (x) => x.name, true);

    window.GGShell.applyReadOnlyState(el.addBtn, !state.canCreate, READ_ONLY_REASON);
    window.GGShell.applyReadOnlyState(el.saveDraftBtn, !state.canCreate, READ_ONLY_REASON);
    window.GGShell.applyReadOnlyState(el.saveBtn, !state.canCreate, READ_ONLY_REASON);
    return true;
  }

  async function loadRows() {
    setStatus('Loading...');
    state.pageSize = Number((el.pageSize && el.pageSize.value) || 10);
    const out = await window.GGShell.getJson(window.GGShell.api(`/homework?${buildQuery({
      token: token(),
      institutionId: institutionId() || undefined,
      campusId: campusId() || undefined,
      courseId: courseId() || undefined,
      sectionId: (el.section && el.section.value) || undefined,
      subjectId: (el.subject && el.subject.value) || undefined,
      studentId: (el.ward && el.ward.value) || undefined,
      status: (el.status && el.status.value) || undefined,
      dueFrom: (el.dueFrom && el.dueFrom.value) || undefined,
      dueTo: (el.dueTo && el.dueTo.value) || undefined,
      search: (el.search && el.search.value) || undefined,
      page: state.page,
      pageSize: state.pageSize
    })}`));

    if (!out || out.ok === false) {
      setStatus((out && out.error) || 'Unable to load homework', true);
      return;
    }

    state.rows = Array.isArray(out.rows) ? out.rows : [];
    state.total = Number(out.total || 0);
    state.totalPages = Math.max(1, Number(out.totalPages || 1));
    state.page = Math.max(1, Number(out.page || state.page));
    state.canCreate = Boolean(out.canCreate ?? out.canManage);
    state.canEvaluate = Boolean(out.canEvaluate ?? out.canManage);
    state.canManage = Boolean(out.canManage ?? (state.canCreate || state.canEvaluate));
    state.viewerType = String(out.viewerType || state.viewerType || 'GENERAL').toUpperCase();
    state.scopedToWards = Boolean(out.scopedToWards);

    renderRows();
    if (state.scopedToWards) {
      setStatus('Showing homework for your linked ward(s).');
      return;
    }
    setStatus(state.canCreate ? 'Ready.' : 'View-only access.');
  }

  let privateDraft;
  function preparePeriods(editing,requested){
    const row=document.getElementById('hwPeriodRow'),picker=document.getElementById('hwPeriod');
    const detail=document.getElementById('hwLessonDetail');
    detail.hidden=true;
    row.hidden=true;
    picker.onchange=null;
    if(editing)return;
    const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
    const choices=state.periods.filter(p=>p.day===day && state.sections.some(s=>s.id===p.sectionId &&
      s.academicYearId===p.yearId && s.campusId===p.campusId) && state.subjects.some(x=>x.id===p.subjectId));
    if(!choices.length)return;
    row.hidden=false;
    picker.replaceChildren(new Option('Choose manually',''));
    for(const [i,p] of choices.entries()){
      const section=state.sections.find(x=>x.id===p.sectionId);
      const course=state.courses.find(x=>x.id===section.courseId);
      const subject=state.subjects.find(x=>x.id===p.subjectId);
      picker.add(new Option(['Period '+p.period,subject.name,course?.name,section.name,p.phase].filter(Boolean).join(' / '),String(i)));
    }
    let lastTitle='';
    picker.onchange=()=>{
      const p=choices[picker.value];
      detail.textContent=p ? (phoneLayout.matches ? p.topic : [picker.selectedOptions[0].text,p.topic].filter(Boolean).join(': ')) : '';
      detail.hidden=!detail.textContent;
      if(!p)return;
      const section=state.sections.find(x=>x.id===p.sectionId);
      el.modalCampus.value=p.campusId;
      el.modalCourse.value=section.courseId;
      el.modalAcademicYear.value=p.yearId;
      refreshModalSections();
      el.modalSection.value=p.sectionId;
      el.modalSubject.value=p.subjectId;
      if(!el.modalTitleField.value || el.modalTitleField.value===lastTitle){
        lastTitle=p.topic;
        el.modalTitleField.value=lastTitle;
      }
      refreshAdvancedSummary();
    };
    const index=choices.findIndex(p=>requested?periodKey(p)===requested:
      (!el.campus.value||p.campusId===el.campus.value)&&(!el.course.value||state.sections.some(s=>s.id===p.sectionId&&s.courseId===el.course.value))&&
      (!el.section.value||p.sectionId===el.section.value)&&(!el.subject.value||p.subjectId===el.subject.value));
    if(index>=0){picker.value=String(index);picker.onchange();}
  }

  function periodKey(p){return [p.day,p.sectionId,p.subjectId,p.period].join(':');}
  const phoneLayout = matchMedia('(max-width:760px)');
  const attachments = el.modalAttachmentList.closest('.hw-modal-attachment-box');
  const attachmentDetails = document.createElement('details');
  attachmentDetails.id = 'hwAttachments';
  attachmentDetails.className = 'hw-advanced-details';
  const attachmentHeading = document.createElement('summary');
  attachmentHeading.className = 'hw-advanced-summary';
  attachmentHeading.textContent = 'Attachments';
  attachmentDetails.append(attachmentHeading);
  function arrangeEditor() {
    const title = el.modalTitleField.closest('label');
    const description = el.modalDescription.closest('label');
    if (phoneLayout.matches) {
      description.after(el.advancedDetails, el.languageDetails);
      attachments.before(attachmentDetails);
      attachmentDetails.append(attachments);
    } else if (attachmentDetails.isConnected) {
      title.before(el.advancedDetails);
      description.before(el.languageDetails);
      attachmentDetails.replaceWith(attachments);
    }
  }
  phoneLayout.addEventListener('change', arrangeEditor);
  arrangeEditor();

  function openModal(row,requested) {
    attachmentDetails.open = false;
    if (window.GGShell.denyIfReadOnly(!state.canCreate, (msg) => setStatus(msg, true), READ_ONLY_REASON)) return;
    const isEdit = Boolean(row);
    privateDraft?.dispose();
    privateDraft=isEdit?null:window.GGWork.draft('homework',el.modalMsg,institutionId(),[
      el.modalCampus,el.modalCourse,el.modalSection,el.modalSubject,el.modalAcademicYear,el.modalType,
      el.modalDifficulty,el.modalEstimated,el.modalMaxMarks,el.modalDueAt,el.modalAllowResubmission,
      el.modalLanguage,el.modalLanguageSecondary,el.modalTitleField,el.modalDescription
    ],field=>{if(field===el.modalSection) refreshModalSections();});
    state.modalOriginalStatus = String(row?.status || 'PUBLISHED').toUpperCase();
    if (el.modalTitle) el.modalTitle.textContent = isEdit ? 'Modify Homework' : 'Add Homework';
    if (el.homeworkId) el.homeworkId.value = isEdit ? String(row.homeworkId || '') : '';
    const preferredCampus = el.campus?.value || window.GGShell.getActiveProfile()?.campusId;
    const defaultCampus = state.campuses.find(c => c.id === preferredCampus) || state.campuses[0];
    if (el.modalCampus) el.modalCampus.value = isEdit ? String(row.campusId || '') : String(defaultCampus?.id || '');
    if(!isEdit)window.GGShell.selectContext(el.modalCampus);
    else el.modalCampus.closest('label').classList.remove('gg-single-context');
    if (el.modalCourse) el.modalCourse.value = isEdit ? String(row.courseId || '') : el.course.value || state.courses[0]?.id || '';
    refreshModalSections();
    if (el.modalSection && isEdit) el.modalSection.value=String(row.sectionId||'');
    else if(el.section.value&&Array.from(el.modalSection.options).some(o=>o.value===el.section.value))el.modalSection.value=el.section.value;
    if (el.modalSubject) el.modalSubject.value = isEdit ? String(row.subjectId || '') : el.subject.value;
    if(!isEdit)window.GGShell.selectContext(el.modalSubject,{hideSingle:false});
    if (el.modalAcademicYear) {
      const defaultYear = state.academicYears.find((y) => y.isCurrent);
      el.modalAcademicYear.value = isEdit ? String(row.academicYearId || '') : String((defaultYear && defaultYear.id) || '');
    }
    if (el.modalType) el.modalType.value = String(row?.assignmentType || 'WRITTEN');
    if (el.modalDifficulty) el.modalDifficulty.value = String(row?.difficultyLevel || 'MEDIUM');
    if (el.modalEstimated) el.modalEstimated.value = String(Number(row?.estimatedTimeMinutes || 30));
    if (el.modalMaxMarks) el.modalMaxMarks.value = row && row.maxMarks != null ? String(row.maxMarks) : '';
    if (el.modalDueAt) el.modalDueAt.value = isEdit ? toDateTimeLocal(row.dueAt) : getTomorrowDateTimeLocal();
    if (el.modalAllowResubmission) el.modalAllowResubmission.value = String(Boolean(row?.allowResubmission));
    if (el.modalLanguage) el.modalLanguage.value = String(row?.contentLanguageCode || (isEdit ? 'en-IN' : getDefaultScriptLanguage()));
    if (el.modalLanguageSecondary) el.modalLanguageSecondary.value = String(row?.secondaryLanguageCode || '');
    if (el.modalTypingMode) {
      const selectedLang = el.modalLanguage ? String(el.modalLanguage.value || 'en-IN') : 'en-IN';
      el.modalTypingMode.value = selectedLang === 'en-IN' ? 'NATIVE' : 'PHONETIC';
    }
    if (el.modalTypingHelper) el.modalTypingHelper.value = 'true';
    if (el.modalTitleField) el.modalTitleField.value = isEdit ? String(row.title || '') : '';
    preparePeriods(isEdit,requested);
    if (el.modalDescription) el.modalDescription.value = isEdit ? String(row.description || '') : '';
    if (el.advancedDetails instanceof HTMLDetailsElement) el.advancedDetails.open = false;
    if (el.languageDetails instanceof HTMLDetailsElement) el.languageDetails.open = false;
    if (el.modalFiles instanceof HTMLInputElement) el.modalFiles.value = '';
    if (el.modalCamera instanceof HTMLInputElement) el.modalCamera.value = '';
    state.pendingAttachments = [];
    renderPendingAttachments();
    clearSuggestions();
    refreshLanguageTypingVisibility();
    refreshAdvancedSummary();
    refreshLanguageSummary();
    renderTypingSuggestions();
    refreshScriptHint();

    if (el.modal) el.modal.classList.remove('hidden');
    if (phoneLayout.matches) el.modal.querySelector('.admin-modal-body').scrollTop = 0;
    if (window.GGShell.clearFieldErrors && el.modal instanceof HTMLElement) window.GGShell.clearFieldErrors(el.modal);
    setModalStatus('');
  }

  function closeModal() {
    if (el.modal) el.modal.classList.add('hidden');
    clearSuggestions();
    setModalStatus('');
  }

  function getRowById(homeworkId) {
    const wanted = String(homeworkId || '').trim();
    return state.rows.find((x) => String(x.homeworkId || '') === wanted) || null;
  }

  async function saveModal(saveAsDraft) {
    if(window.GGShell.savedScreen?.())return;
    if (window.GGShell.denyIfReadOnly(!state.canCreate, (msg) => setStatus(msg, true), READ_ONLY_REASON)) return;
    if (!(el.modalCampus && el.modalCourse && el.modalSection && el.modalTitleField && el.modalDueAt)) return;
    const isDraftSave = Boolean(saveAsDraft);
    if (!navigator.onLine && privateDraft) return privateDraft.save();
    const computedStatus = isDraftSave
      ? 'DRAFT'
      : ((state.modalOriginalStatus === 'CLOSED' || state.modalOriginalStatus === 'ARCHIVED')
        ? state.modalOriginalStatus
        : 'PUBLISHED');

    const payload = {
      token: token(),
      homeworkId: el.homeworkId && el.homeworkId.value ? String(el.homeworkId.value) : undefined,
      institutionId: institutionId() || undefined,
      campusId: String(el.modalCampus.value || '').trim(),
      courseId: String(el.modalCourse.value || '').trim(),
      sectionId: String(el.modalSection.value || '').trim(),
      subjectId: el.modalSubject && el.modalSubject.value ? String(el.modalSubject.value || '').trim() : undefined,
      academicYearId: el.modalAcademicYear && el.modalAcademicYear.value ? String(el.modalAcademicYear.value || '').trim() : undefined,
      title: String(el.modalTitleField.value || '').trim(),
      description: el.modalDescription ? String(el.modalDescription.value || '').trim() : '',
      contentLanguageCode: el.modalLanguage ? String(el.modalLanguage.value || 'en-IN').trim() : 'en-IN',
      secondaryLanguageCode: el.modalLanguageSecondary ? (String(el.modalLanguageSecondary.value || '').trim() || null) : null,
      assignmentType: el.modalType ? String(el.modalType.value || 'WRITTEN') : 'WRITTEN',
      difficultyLevel: el.modalDifficulty ? String(el.modalDifficulty.value || 'MEDIUM') : 'MEDIUM',
      estimatedTimeMinutes: el.modalEstimated ? Number(el.modalEstimated.value || 0) : 0,
      maxMarks: el.modalMaxMarks && String(el.modalMaxMarks.value || '').trim() !== ''
        ? Number(el.modalMaxMarks.value || 0)
        : null,
      dueAt: String(el.modalDueAt.value || '').trim(),
      allowResubmission: el.modalAllowResubmission ? String(el.modalAllowResubmission.value || 'false') === 'true' : false,
      status: computedStatus
    };

    setModalStatus(isDraftSave ? 'Saving draft...' : 'Publishing...');
    const draftAtSubmit=privateDraft;
    const out = await window.GGShell.postJson(window.GGShell.api('/homework/upsert'), payload);
    if (!out || out.ok === false) {
      if (isDraftSave && draftAtSubmit && draftAtSubmit===privateDraft && (out?.offline || out?.retryable)) {
        setModalStatus('Server save unconfirmed. Backing up the private draft only, without attachments.');
        return draftAtSubmit.save();
      }
      if (window.GGShell.applyFieldErrors && el.modal instanceof HTMLElement && out && Array.isArray(out.errors)) {
        window.GGShell.applyFieldErrors(el.modal, out.errors);
      }
      setModalStatus((out && out.error) || 'Unable to save homework', true);
      return;
    }

    const savedHomeworkId = String(out.homeworkId || '').trim();
    if (savedHomeworkId && state.pendingAttachments.length) {
      setModalStatus('Homework saved. Uploading attachments...');
      for (const item of state.pendingAttachments) {
        const attachPayload = {
          token: token(),
          institutionId: institutionId() || undefined,
          fileName: String(item.fileName || 'attachment'),
          fileType: String(item.fileType || 'GENERAL'),
          mimeType: String(item.mimeType || ''),
          fileDataUrl: String(item.dataUrl || '')
        };
        const attachOut = await window.GGShell.postJson(
          window.GGShell.api(`/homework/${encodeURIComponent(savedHomeworkId)}/attachments`),
          attachPayload
        );
        if (!attachOut || attachOut.ok === false) {
          setModalStatus((attachOut && attachOut.error) || `Attachment upload failed for ${item.fileName}`, true);
          return;
        }
      }
    }
    setStatus(isDraftSave ? 'Homework saved as draft.' : 'Homework published.');
    void privateDraft?.finish();
    closeModal();
    await loadRows();
  }

  function bind() {
    if (el.institution) {
      el.institution.addEventListener('change', async () => {
        const ok = await loadLookups();
        if (!ok) return;
        state.page = 1;
        await loadRows();
      });
    }
    if (el.campus) el.campus.addEventListener('change', refreshSectionFilters);
    if (el.course) el.course.addEventListener('change', refreshSectionFilters);
    if (el.ward) {
      el.ward.addEventListener('change', async () => {
        state.page = 1;
        await loadRows();
      });
    }
    if (el.modalCampus) el.modalCampus.addEventListener('change', refreshModalSections);
    if (el.modalCourse) el.modalCourse.addEventListener('change', refreshModalSections);
    for(const control of [el.modalCampus,el.modalCourse,el.modalSection,el.modalSubject,el.modalAcademicYear]){
      control.addEventListener('change',()=>{
        document.getElementById('hwPeriod').value='';
        document.getElementById('hwLessonDetail').hidden=true;
      });
    }
    [el.modalAcademicYear, el.modalType, el.modalDifficulty, el.modalEstimated, el.modalMaxMarks, el.modalAllowResubmission, el.modalLanguage, el.modalLanguageSecondary, el.modalTypingMode, el.modalTypingHelper]
      .forEach((field) => {
        if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) {
          const syncSummaries = () => {
            refreshAdvancedSummary();
            refreshLanguageSummary();
          };
          field.addEventListener('change', syncSummaries);
          field.addEventListener('input', syncSummaries);
        }
      });
    if (el.modalFiles instanceof HTMLInputElement) {
      el.modalFiles.addEventListener('change', async () => {
        try {
          await appendAttachmentFiles(el.modalFiles.files);
        } catch (err) {
          setModalStatus(String((err && err.message) || 'Unable to read files'), true);
        } finally {
          el.modalFiles.value = '';
        }
      });
    }
    if (el.modalCamera instanceof HTMLInputElement) {
      el.modalCamera.addEventListener('change', async () => {
        try {
          await appendAttachmentFiles(el.modalCamera.files);
        } catch (err) {
          setModalStatus(String((err && err.message) || 'Unable to read photo'), true);
        } finally {
          el.modalCamera.value = '';
        }
      });
    }
    if (el.modalAttachmentList instanceof HTMLElement) {
      el.modalAttachmentList.addEventListener('click', (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const btn = target.closest('.hw-attach-remove');
        if (!(btn instanceof HTMLElement)) return;
        const index = Number(btn.dataset.index || -1);
        if (!Number.isInteger(index) || index < 0 || index >= state.pendingAttachments.length) return;
        state.pendingAttachments.splice(index, 1);
        renderPendingAttachments();
        setModalStatus(state.pendingAttachments.length ? `${state.pendingAttachments.length} attachment(s) ready.` : '');
      });
    }
    bindTypingHelper();

    if (el.loadBtn) {
      el.loadBtn.addEventListener('click', async () => {
        state.page = 1;
        await loadRows();
      });
    }
    if (el.prevBtn) {
      el.prevBtn.addEventListener('click', async () => {
        if (state.page <= 1) return;
        state.page -= 1;
        await loadRows();
      });
    }
    if (el.nextBtn) {
      el.nextBtn.addEventListener('click', async () => {
        if (state.page >= state.totalPages) return;
        state.page += 1;
        await loadRows();
      });
    }

    if (el.addBtn) el.addBtn.addEventListener('click', () => openModal(null));
    if (el.calendarBtn) el.calendarBtn.addEventListener('click', () => {
      const params = new URLSearchParams();
      const iid = institutionId();
      const cid = campusId();
      if (iid) params.set('institutionId', iid);
      if (cid) params.set('campusId', cid);
      window.location.href = `./homework_calendar.html${params.toString() ? `?${params.toString()}` : ''}`;
    });
    if (el.analyticsBtn) el.analyticsBtn.addEventListener('click', () => {
      const params = new URLSearchParams();
      const iid = institutionId();
      const cid = campusId();
      if (iid) params.set('institutionId', iid);
      if (cid) params.set('campusId', cid);
      window.location.href = `./homework_analytics.html${params.toString() ? `?${params.toString()}` : ''}`;
    });
    if (el.saveDraftBtn) el.saveDraftBtn.addEventListener('click', () => saveModal(true));
    if (el.closeBtn) el.closeBtn.addEventListener('click', closeModal);
    if (el.saveBtn) el.saveBtn.addEventListener('click', () => saveModal(false));

    if (el.body) {
      el.body.addEventListener('click', (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const btn = target.closest('.hw-edit');
        const view = target.closest('.hw-view');
        if (view instanceof HTMLElement) {
          const id = String(view.dataset.id || '').trim();
          if (id) window.location.href = `./homework_detail.html?id=${encodeURIComponent(id)}`;
          return;
        }
        if (btn instanceof HTMLElement) {
          const row = getRowById(btn.dataset.id);
          if (row) openModal(row);
        }
      });
    }

    if (el.search) {
      el.search.addEventListener('keydown', async (event) => {
        if (event.key !== 'Enter') return;
        state.page = 1;
        await loadRows();
      });
    }
  }

  async function boot() {
    window.GGShell.setupTableControls({
      tableWrap: document.querySelector('.table-wrap'),
      pageMeta: el.pageMeta,
      pageSize: el.pageSize,
      prevBtn: el.prevBtn,
      nextBtn: el.nextBtn
    });
    bind();
    const ok = await loadLookups();
    window.GGShell.finishPreview?.();
    if (!ok) return;
    if(window.GGShell.savedScreen?.()){
      el.saveBtn.disabled=el.saveDraftBtn.disabled=true;
      for(const control of [el.saveBtn,el.saveDraftBtn,attachmentDetails,attachments,
        el.loadBtn.closest('.admin-filters'),el.body.closest('.table-wrap')])control?.classList.add('hidden');
      setStatus('Offline. Save a private draft now. Reconnect to publish or add files.');
      openModal(null);
      setModalStatus('Use Save private draft. Nothing will be published.');
      return;
    }
    const query=new URLSearchParams(location.search);
    if(query.get('new')==='1'&&state.canCreate)openModal(null,query.get('period'));
    await loadRows();
  }

  window.GGShell.boot().then(boot);
})();
