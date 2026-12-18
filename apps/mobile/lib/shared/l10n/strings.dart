import '../models/study.dart';

/// All words shown by the app, in English and Bangla. Bangla wording that also exists on the
/// website is copied from it; the lines marked "to review" are new and need a Bangla reader's check.
class Strings {
  const Strings._(this._table);

  factory Strings.of(String language) => Strings._(language == 'bn' ? _bn : _en);

  final Map<String, String> _table;

  String operator [](String key) => _table[key] ?? _en[key] ?? key;

  String kindName(StudyKind kind) => this['kind.${kind.apiName}'];

  /// For tests: both languages must define the same keys.
  static Set<String> get englishKeys => _en.keys.toSet();
  static Set<String> get banglaKeys => _bn.keys.toSet();

  static const Map<String, String> _en = {
    'app.title': 'English Honours',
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
  };

  static const Map<String, String> _bn = {
    'app.title': 'ইংরেজি অনার্স',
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
  };
}
