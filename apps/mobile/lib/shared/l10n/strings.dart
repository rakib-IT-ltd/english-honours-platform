import '../models/study.dart';
import 'web_text.dart';

/// All words shown by the app, in English and Bangla. Bangla wording that also exists on the
/// website is copied from it; the lines marked "to review" are new and need a Bangla reader's check.
class Strings {
  const Strings._(this._table);

  factory Strings.of(String language) => Strings._(language == 'bn' ? _bn : _en);

  final Map<String, String> _table;

  String operator [](String key) => _table[key] ?? _en[key] ?? key;

  /// Whether a text exists for this key (some website texts exist only for some list entries).
  bool has(String key) => _table.containsKey(key) || _en.containsKey(key);

  String kindName(StudyKind kind) => this['kind.${kind.apiName}'];

  /// For tests: both languages must define the same keys.
  static Set<String> get englishKeys => _en.keys.toSet();
  static Set<String> get banglaKeys => _bn.keys.toSet();

  static const Map<String, String> _en = {
    ...webTextEn,
    'app.title': 'Master English',
    'app.tagline': 'Learn • Read • Understand',
    'home.choose': 'Choose your course of study',
    'home.university': 'University',
    'home.program': 'Program',
    'home.level': 'Level',
    'home.viewSyllabus': 'View syllabus and books',
    'books.title': 'Syllabus and books',
    'books.noSyllabus': 'No syllabus is published for this choice yet.',
    'books.noBooks': 'No books are published for this course yet.',
    'books.verified': 'Checked against the official syllabus',
    'books.unverified': 'Not yet checked against the official syllabus',
    'book.author': 'Author',
    'book.course': 'Listed for course',
    'book.publisher': 'Publisher',
    'book.edition': 'Edition',
    'book.year': 'Year',
    'book.studyCentre': 'Study centre',
    'book.materialsSoon': 'Notes, summaries and questions for this book are coming soon.',
    'sections.title': 'Sections',
    'sections.none': 'Study material for this book is not available yet.',
    'sample.banner': 'Sample content for testing the screens. This is not real academic material.',
    'settings.title': 'Language',
    'settings.interface': 'App language',
    'settings.content': 'Study material language',
    'settings.contentHint': 'Study material opens in this language. Each part can also be switched on its own.',
    'common.loading': 'Loading…',
    'common.loadError': 'Could not load this page.',
    'common.retry': 'Try again',
    'common.notConnected': 'You are offline. Showing what was saved on this device; it may be out of date.',
    'common.back': 'Back',
    'reader.previous': 'Previous',
    'reader.next': 'Next',
    'reader.gone': 'This section is no longer available.',
    'reader.question': 'Question',
    'questions.BRIEF': 'Brief questions',
    'questions.SHORT': 'Short questions',
    'questions.BROAD': 'Broad questions',
    'questions.OTHER': 'Other questions',
    'reader.answer': 'Answer',
    'reader.meaning': 'Meaning',
    'reader.answerNotAdded': 'No answer has been added yet.',
    'reader.banglaUnavailable': 'The Bangla version is not available yet.',
    'reader.englishUnavailable': 'The English version is not available yet.',
    'reader.banglaExplanationLabel': 'Bangla explanation (not a translation)',
    'reader.switchToEnglish': 'Show in English',
    'reader.switchToBangla': 'Show in Bangla',
    'kind.ORIGINAL_TEXT': 'Original Text',
    'kind.BANGLA_EXPLANATION': 'Bangla Explanation',
    'kind.SUMMARY': 'Summary',
    'kind.CRITICAL_ANALYSIS': 'Critical Analysis',
    'kind.CENTRAL_IDEA': 'Central ideas',
    'kind.QUOTATION': 'Important Quotations',
    'kind.QUESTION_ANSWER': 'Questions & Answers',
    'kind.VOCABULARY': 'Vocabulary',
    'kind.NOTES': 'Reading',
    'nav.home': 'Home',
    'nav.study': 'Study',
    'nav.account': 'Account',
    'study.empty': 'Choose your course on the Home tab, then your syllabus and books appear here.',
    'study.goChoose': 'Choose your course',
    'account.title': 'Account',
    'account.signedOutTitle': 'Your account',
    'account.signedOutText': 'Sign in or create a free account to keep your course on your account. You can read all published study material without signing in.',
    'account.unavailable': 'Sign-in is not set up in this version of the app yet.',
    'account.signIn': 'Sign in',
    'account.register': 'Create an account',
    'account.signOut': 'Sign out',
    'account.name': 'Name',
    'account.noName': 'No name added',
    'account.editName': 'Edit name',
    'account.save': 'Save',
    'account.cancel': 'Cancel',
    'account.saved': 'Saved.',
    'account.saveError': 'Could not save. Please try again.',
    'share.button': 'Share',
    'account.addPhoto': 'Add photo',
    'account.changePhoto': 'Change photo',
    'account.removePhoto': 'Remove photo',
    'account.photoSaved': 'Photo saved.',
    'account.photoRemoved': 'Photo removed.',
    'account.photoType': 'Please choose a JPEG, PNG or WebP picture.',
    'account.photoBig': 'That picture is too large. Please choose a smaller one.',
    'account.photoFailed': 'The photo could not be saved. Please try again.',
    'writers.link': 'Writers',
    'writers.title': 'Writers',
    'writers.intro': 'Profiles of English-language writers: their lives, works, ideas and place in literary history.',
    'writers.search': 'Search by name',
    'writers.period': 'Literary period',
    'writers.category': 'Kind of writer',
    'writers.all': 'All',
    'writers.none': 'No writers found.',
    'writers.error': 'Could not load this page. Please check your connection.',
    'writers.works': 'Works',
    'writers.timeline': 'Timeline',
    'writers.gallery': 'Gallery',
    'writers.practice': 'Practice questions',
    'writers.references': 'References',
    'writers.studyText': 'Study this text in the library',
    'writers.previousExam': 'Previous examination question',
    'writers.answerNotes': 'Answer notes',
    'search.writers': 'Writers',
    'search.writerWorks': 'Works of writers',
    'search.link': 'Search',
    'search.title': 'Search',
    'search.intro': 'Find a book, a part of a book, or any question, answer, summary or note.',
    'search.label': 'What are you looking for?',
    'search.button': 'Search',
    'search.tooShort': 'Type at least two letters.',
    'search.none': 'Nothing found. Try another word, or fewer words.',
    'search.error': 'Search could not be done now. Please try again.',
    'search.books': 'Books',
    'search.sections': 'Parts of books',
    'search.material': 'Study material',
    'search.inQuestion': 'In the question',
    'search.inAnswer': 'In the answer',
    'search.inBook': 'in',
    'continue.title': 'Continue where you left off',
    'continue.progress': '{done} of {total} parts finished',
    'continue.button': 'Continue',
    'continue.finished': 'You have finished every part of this book.',
    'continue.review': 'Read again',
    'word.title': 'Word of the day',
    'word.from': 'From',
    'account.details': 'My details',
    'account.detailsNone': 'No details added yet.',
    'account.editDetails': 'Edit details',
    'account.phone': 'Phone number',
    'account.college': 'College',
    'account.session': 'Session (for example 2023-24)',
    'account.roll': 'Roll number',
    'account.registration': 'Registration number',
    'account.phoneInvalid': 'Could not save. Check that the phone number has 7 to 15 digits.',
    'account.course': 'My course',
    'account.courseNone': 'No course saved yet. Choose your university, program and level.',
    'account.changeCourse': 'Choose or change my course',
    'account.saveCourse': 'Save my course',
    'account.language': 'Language',
    'account.staffTitle': 'Admin',
    'account.staffText': 'Editing and approving study material is done on the website, in a browser: ehp-web-hmdi.onrender.com (open Admin after signing in).',
    'account.role.STUDENT': 'Student',
    'account.role.EDITOR': 'Editor',
    'account.role.OWNER': 'Owner',
    'auth.signInTitle': 'Sign in',
    'auth.registerTitle': 'Create your account',
    'auth.email': 'Email address',
    'auth.password': 'Password',
    'auth.passwordHint': 'At least 6 characters.',
    'auth.name': 'Your name',
    'auth.submitSignIn': 'Sign in',
    'auth.submitRegister': 'Create account',
    'auth.google': 'Continue with Google',
    'auth.or': 'or',
    'auth.toRegister': 'Create an account',
    'auth.toSignIn': 'I already have an account',
    'auth.forgot': 'Forgot password?',
    'auth.resetSent': 'If an account exists for this address, a password reset e-mail has been sent.',
    'auth.fillFields': 'Please enter a valid e-mail address and your password.',
    'auth.working': 'Please wait…',
    'auth.error.invalidCredentials': 'The email or password is not correct.',
    'auth.error.emailInUse': 'This e-mail address already has an account.',
    'auth.error.weakPassword': 'Please choose a stronger password (at least 6 characters).',
    'auth.error.invalidEmail': 'This e-mail address does not look right.',
    'auth.error.network': 'Could not reach the sign-in service. Check your connection.',
    'auth.error.cancelled': 'Google sign-in was cancelled. You can try again.',
    'auth.error.accountExists': 'This e-mail address already has an account that uses a password. Please sign in with your password.',
    'auth.error.unavailable': 'Sign-in is not set up in this version of the app yet.',
    'auth.error.unknown': 'Something went wrong. Please try again.',
  };

  static const Map<String, String> _bn = {
    ...webTextBn,
    'app.title': 'Master English',
    'app.tagline': 'শিখুন • পড়ুন • বুঝুন',
    'home.choose': 'আপনার পাঠক্রম বেছে নিন',
    'home.university': 'বিশ্ববিদ্যালয়',
    'home.program': 'প্রোগ্রাম', // to review
    'home.level': 'স্তর', // to review
    'home.viewSyllabus': 'সিলেবাস ও বইয়ের তালিকা দেখুন',
    'books.title': 'সিলেবাস ও বই', // to review
    'books.noSyllabus': 'এই নির্বাচনের জন্য এখনো কোনো সিলেবাস প্রকাশিত হয়নি।', // to review
    'books.noBooks': 'এই কোর্সের জন্য এখনো কোনো বই প্রকাশিত হয়নি।', // to review
    'books.verified': 'অফিসিয়াল সিলেবাসের সাথে মিলিয়ে দেখা হয়েছে', // to review
    'books.unverified': 'অফিসিয়াল সিলেবাসের সাথে এখনো মিলিয়ে দেখা হয়নি', // to review
    'book.author': 'লেখক', // to review
    'book.course': 'যে কোর্সের জন্য তালিকাভুক্ত',
    'book.publisher': 'প্রকাশক',
    'book.edition': 'সংস্করণ',
    'book.year': 'বছর',
    'book.studyCentre': 'স্টাডি সেন্টার',
    'book.materialsSoon': 'এই বইয়ের নোট, সারসংক্ষেপ ও প্রশ্ন শীঘ্রই আসছে।',
    'sections.title': 'অংশসমূহ', // to review
    'sections.none': 'এই বইয়ের পাঠ-উপকরণ এখনো পাওয়া যায়নি।',
    'sample.banner': 'পর্দা পরীক্ষার জন্য নমুনা বিষয়বস্তু। এটি প্রকৃত একাডেমিক উপকরণ নয়।',
    'settings.title': 'ভাষা', // to review
    'settings.interface': 'অ্যাপের ভাষা', // to review
    'settings.content': 'পাঠ-উপকরণের ভাষা',
    'settings.contentHint': 'পাঠ-উপকরণ কোন ভাষায় খুলবে তা বেছে নিন। প্রতিটি অংশ আলাদাভাবেও বদলানো যায়।',
    'common.loading': 'লোড হচ্ছে…',
    'common.loadError': 'পাতাটি লোড করা যায়নি।',
    'common.retry': 'আবার চেষ্টা করুন', // to review
    'common.notConnected': 'আপনি অফলাইনে আছেন। এই ডিভাইসে সংরক্ষিত কপি দেখানো হচ্ছে; এটি পুরোনো হতে পারে।', // to review
    'common.back': 'পিছনে',
    'reader.previous': 'আগের',
    'reader.next': 'পরের',
    'reader.gone': 'এই অংশটি আর পাওয়া যাচ্ছে না।', // to review
    'reader.question': 'প্রশ্ন',
    'questions.BRIEF': 'অতি সংক্ষিপ্ত প্রশ্ন', // to review
    'questions.SHORT': 'সংক্ষিপ্ত প্রশ্ন', // to review
    'questions.BROAD': 'রচনামূলক প্রশ্ন', // to review
    'questions.OTHER': 'অন্যান্য প্রশ্ন', // to review
    'reader.answer': 'উত্তর',
    'reader.meaning': 'অর্থ',
    'reader.answerNotAdded': 'এখনো কোনো উত্তর যোগ করা হয়নি।',
    'reader.banglaUnavailable': 'এর বাংলা সংস্করণ এখনো পাওয়া যায়নি।',
    'reader.englishUnavailable': 'এর ইংরেজি সংস্করণ এখনো পাওয়া যায়নি।',
    'reader.banglaExplanationLabel': 'বাংলা ব্যাখ্যা (অনুবাদ নয়)',
    'reader.switchToEnglish': 'ইংরেজিতে দেখুন',
    'reader.switchToBangla': 'বাংলায় দেখুন',
    'kind.ORIGINAL_TEXT': 'মূল পাঠ',
    'kind.BANGLA_EXPLANATION': 'বাংলা ব্যাখ্যা',
    'kind.SUMMARY': 'সারসংক্ষেপ',
    'kind.CRITICAL_ANALYSIS': 'সমালোচনামূলক বিশ্লেষণ',
    'kind.CENTRAL_IDEA': 'মূল ভাবনা',
    'kind.QUOTATION': 'গুরুত্বপূর্ণ উদ্ধৃতি',
    'kind.QUESTION_ANSWER': 'প্রশ্ন ও উত্তর',
    'kind.VOCABULARY': 'শব্দভান্ডার',
    'kind.NOTES': 'পাঠ', // to review
    'nav.home': 'হোম',
    'nav.study': 'পড়াশোনা', // to review
    'nav.account': 'অ্যাকাউন্ট',
    'study.empty': 'হোম ট্যাবে আপনার পাঠক্রম বেছে নিন, তারপর সিলেবাস ও বই এখানে দেখা যাবে।', // to review
    'study.goChoose': 'আপনার পাঠক্রম বেছে নিন',
    'account.title': 'অ্যাকাউন্ট',
    'account.signedOutTitle': 'আপনার অ্যাকাউন্ট', // to review
    'account.signedOutText': 'আপনার পাঠক্রম অ্যাকাউন্টে সংরক্ষণ করতে সাইন ইন করুন বা বিনামূল্যে অ্যাকাউন্ট তৈরি করুন। সাইন ইন না করেও প্রকাশিত সব পাঠ-উপকরণ পড়া যায়।', // to review
    'account.unavailable': 'অ্যাপের এই সংস্করণে এখনও সাইন ইন চালু নেই।',
    'account.signIn': 'সাইন ইন',
    'account.register': 'অ্যাকাউন্ট তৈরি করুন',
    'account.signOut': 'সাইন আউট',
    'account.name': 'নাম', // to review
    'account.noName': 'কোনো নাম যোগ করা হয়নি', // to review
    'account.editName': 'নাম বদলান', // to review
    'account.save': 'সংরক্ষণ করুন', // to review
    'account.cancel': 'বাতিল', // to review
    'account.saved': 'সংরক্ষণ করা হয়েছে।', // to review
    'account.saveError': 'সংরক্ষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
    'share.button': 'শেয়ার করুন', // to review
    'account.addPhoto': 'ছবি যোগ করুন', // to review
    'account.changePhoto': 'ছবি বদলান', // to review
    'account.removePhoto': 'ছবি সরান', // to review
    'account.photoSaved': 'ছবি সংরক্ষণ করা হয়েছে।', // to review
    'account.photoRemoved': 'ছবি সরানো হয়েছে।', // to review
    'account.photoType': 'অনুগ্রহ করে JPEG, PNG বা WebP ছবি বেছে নিন।', // to review
    'account.photoBig': 'ছবিটি অনেক বড়। অনুগ্রহ করে ছোট ছবি বেছে নিন।', // to review
    'account.photoFailed': 'ছবি সংরক্ষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।', // to review
    'writers.link': 'লেখক', // to review
    'writers.title': 'লেখক', // to review
    'writers.intro': 'ইংরেজি ভাষার লেখকদের পরিচিতি: তাঁদের জীবন, রচনা, চিন্তা ও সাহিত্যের ইতিহাসে স্থান।', // to review
    'writers.search': 'নাম দিয়ে খুঁজুন', // to review
    'writers.period': 'সাহিত্যের যুগ', // to review
    'writers.category': 'লেখকের ধরন', // to review
    'writers.all': 'সব', // to review
    'writers.none': 'কোনো লেখক পাওয়া যায়নি।', // to review
    'writers.error': 'পাতাটি খোলা যায়নি। অনুগ্রহ করে সংযোগ দেখুন।', // to review
    'writers.works': 'রচনা', // to review
    'writers.timeline': 'সময়রেখা', // to review
    'writers.gallery': 'ছবি', // to review
    'writers.practice': 'অনুশীলনের প্রশ্ন', // to review
    'writers.references': 'তথ্যসূত্র', // to review
    'writers.studyText': 'লাইব্রেরিতে এই রচনাটি পড়ুন', // to review
    'writers.previousExam': 'পূর্ববর্তী পরীক্ষার প্রশ্ন', // to review
    'writers.answerNotes': 'উত্তরের নোট', // to review
    'search.writers': 'লেখক', // to review
    'search.writerWorks': 'লেখকদের রচনা', // to review
    'search.link': 'খুঁজুন', // to review
    'search.title': 'খুঁজুন', // to review
    'search.intro': 'বই, বইয়ের অংশ, অথবা যেকোনো প্রশ্ন, উত্তর, সারাংশ বা নোট খুঁজে নিন।', // to review
    'search.label': 'কী খুঁজছেন?', // to review
    'search.button': 'খুঁজুন', // to review
    'search.tooShort': 'অন্তত দুটি অক্ষর লিখুন।', // to review
    'search.none': 'কিছু পাওয়া যায়নি। অন্য শব্দ বা কম শব্দ দিয়ে চেষ্টা করুন।', // to review
    'search.error': 'এখন খোঁজা যাচ্ছে না। অনুগ্রহ করে আবার চেষ্টা করুন।', // to review
    'search.books': 'বই', // to review
    'search.sections': 'বইয়ের অংশ', // to review
    'search.material': 'পাঠ-উপকরণ', // to review
    'search.inQuestion': 'প্রশ্নে', // to review
    'search.inAnswer': 'উত্তরে', // to review
    'search.inBook': 'বই:', // to review
    'continue.title': 'যেখানে থেমেছিলেন সেখান থেকে চালিয়ে যান', // to review
    'continue.progress': '{total}টি অংশের মধ্যে {done}টি শেষ', // to review
    'continue.button': 'চালিয়ে যান', // to review
    'continue.finished': 'আপনি এই বইয়ের সব অংশ শেষ করেছেন।', // to review
    'continue.review': 'আবার পড়ুন', // to review
    'word.title': 'আজকের শব্দ', // to review
    'word.from': 'যে বই থেকে', // to review
    'account.details': 'আমার তথ্য', // to review
    'account.detailsNone': 'এখনও কোনো তথ্য যোগ করা হয়নি।', // to review
    'account.editDetails': 'তথ্য বদলান', // to review
    'account.phone': 'ফোন নম্বর', // to review
    'account.college': 'কলেজ', // to review
    'account.session': 'সেশন (যেমন ২০২৩-২৪)', // to review
    'account.roll': 'রোল নম্বর', // to review
    'account.registration': 'রেজিস্ট্রেশন নম্বর', // to review
    'account.phoneInvalid': 'সংরক্ষণ করা যায়নি। ফোন নম্বরে ৭ থেকে ১৫টি অঙ্ক আছে কি না দেখুন।', // to review
    'account.course': 'আমার পাঠক্রম', // to review
    'account.courseNone': 'এখনও কোনো পাঠক্রম সংরক্ষণ করা হয়নি। আপনার বিশ্ববিদ্যালয়, প্রোগ্রাম ও স্তর বেছে নিন।', // to review
    'account.changeCourse': 'আমার পাঠক্রম বেছে নিন বা বদলান', // to review
    'account.saveCourse': 'আমার পাঠক্রম সংরক্ষণ করুন', // to review
    'account.language': 'ভাষা', // to review
    'account.staffTitle': 'অ্যাডমিন', // to review
    'account.staffText': 'পাঠ-উপকরণ সম্পাদনা ও অনুমোদন ওয়েবসাইটে ব্রাউজারে করা হয়: ehp-web-hmdi.onrender.com (সাইন ইন করে অ্যাডমিন খুলুন)।', // to review
    'account.role.STUDENT': 'শিক্ষার্থী', // to review
    'account.role.EDITOR': 'সম্পাদক', // to review
    'account.role.OWNER': 'মালিক', // to review
    'auth.signInTitle': 'সাইন ইন',
    'auth.registerTitle': 'আপনার অ্যাকাউন্ট তৈরি করুন',
    'auth.email': 'ইমেইল ঠিকানা',
    'auth.password': 'পাসওয়ার্ড',
    'auth.passwordHint': 'কমপক্ষে ৬টি অক্ষর।',
    'auth.name': 'আপনার নাম',
    'auth.submitSignIn': 'সাইন ইন',
    'auth.submitRegister': 'অ্যাকাউন্ট তৈরি করুন',
    'auth.google': 'গুগল দিয়ে চালিয়ে যান',
    'auth.or': 'অথবা',
    'auth.toRegister': 'অ্যাকাউন্ট তৈরি করুন',
    'auth.toSignIn': 'আমার অ্যাকাউন্ট আছে',
    'auth.forgot': 'পাসওয়ার্ড ভুলে গেছেন?', // to review
    'auth.resetSent': 'এই ঠিকানায় অ্যাকাউন্ট থাকলে পাসওয়ার্ড রিসেটের ইমেইল পাঠানো হয়েছে।', // to review
    'auth.fillFields': 'অনুগ্রহ করে সঠিক ইমেইল ঠিকানা ও পাসওয়ার্ড দিন।', // to review
    'auth.working': 'অনুগ্রহ করে অপেক্ষা করুন…',
    'auth.error.invalidCredentials': 'ইমেইল বা পাসওয়ার্ড সঠিক নয়।',
    'auth.error.emailInUse': 'এই ইমেইল দিয়ে আগেই একটি অ্যাকাউন্ট আছে।',
    'auth.error.weakPassword': 'আরও শক্তিশালী পাসওয়ার্ড দিন (কমপক্ষে ৬টি অক্ষর)।',
    'auth.error.invalidEmail': 'ইমেইল ঠিকানাটি সঠিক মনে হচ্ছে না।', // to review
    'auth.error.network': 'সাইন ইন সেবায় যোগাযোগ করা যায়নি। আপনার সংযোগ পরীক্ষা করুন।',
    'auth.error.cancelled': 'গুগল সাইন ইন বাতিল হয়েছে। আপনি আবার চেষ্টা করতে পারেন।',
    'auth.error.accountExists': 'এই ইমেইল ঠিকানায় আগে থেকেই পাসওয়ার্ড দিয়ে একটি অ্যাকাউন্ট আছে। অনুগ্রহ করে পাসওয়ার্ড দিয়ে সাইন ইন করুন।',
    'auth.error.unavailable': 'অ্যাপের এই সংস্করণে এখনও সাইন ইন চালু নেই।',
    'auth.error.unknown': 'কিছু একটা ভুল হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
  };
}
