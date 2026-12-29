/// English names for the codes the writer pages use. Writer profiles are written in English only
/// (like the website's), so these are not translated.
const Map<String, String> periodLabels = {
  'OLD_ENGLISH': 'Old English',
  'MIDDLE_ENGLISH': 'Middle English',
  'RENAISSANCE': 'Renaissance',
  'SEVENTEENTH_CENTURY': 'Seventeenth century',
  'RESTORATION': 'Restoration',
  'AUGUSTAN': 'Augustan',
  'ROMANTIC': 'Romantic',
  'VICTORIAN': 'Victorian',
  'MODERN': 'Modern',
  'CONTEMPORARY': 'Contemporary',
};

const Map<String, String> categoryLabels = {
  'POET': 'Poet',
  'DRAMATIST': 'Dramatist',
  'NOVELIST': 'Novelist',
  'ESSAYIST': 'Essayist',
  'SHORT_STORY_WRITER': 'Short story writer',
  'LITERARY_CRITIC': 'Literary critic',
};

const Map<String, String> genreLabels = {
  'TRAGEDY': 'Tragedy',
  'COMEDY': 'Comedy',
  'HISTORY': 'History play',
  'ROMANCE': 'Romance',
  'POETRY': 'Poetry',
  'NOVEL': 'Novel',
  'SHORT_STORY': 'Short story',
  'ESSAY': 'Essay',
  'PLAY': 'Play',
  'CRITICISM': 'Criticism',
  'OTHER': 'Other',
};

const Map<String, String> certaintyLabels = {
  'ESTABLISHED': 'Established',
  'APPROXIMATE': 'Approximate',
  'TRADITIONAL': 'Traditional',
  'DISPUTED': 'Disputed',
};

const Map<String, String> questionTypeLabels = {
  'SHORT': 'Short',
  'DESCRIPTIVE': 'Descriptive',
  'ANALYTICAL': 'Analytical',
};

const Map<String, String> writerSectionLabels = {
  'introduction': 'Introduction',
  'early-life': 'Early life',
  'education': 'Education',
  'personal-life': 'Personal life',
  'historical-background': 'Historical and social background',
  'literary-career': 'Literary career',
  'major-works': 'Major works',
  'writing-style': 'Writing style',
  'themes': 'Themes',
  'philosophy': 'Literary philosophy',
  'contributions': 'Contributions',
  'influences': 'Influences',
  'critical-reception': 'Critical reception',
  'legacy': 'Legacy',
  'exam-notes': 'Important facts and examination notes',
};

const Map<String, String> workSectionLabels = {
  'introduction': 'Introduction',
  'background': 'Background',
  'summary': 'Summary',
  'characters': 'Characters',
  'themes': 'Themes',
  'style': 'Style and language',
  'analysis': 'Analysis',
  'significance': 'Significance',
  'related-materials': 'Related materials',
};

/// The label for a code, or the code itself when it is not known (a newer server).
String labelOf(Map<String, String> labels, String code) => labels[code] ?? code;
