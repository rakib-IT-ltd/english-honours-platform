-- NU English Masters 2013-2014, Paper 311109 (Modern Novel): "The Old Man and the Sea" (E. Hemingway).
-- STUDY MATERIAL, STATUS: DRAFT - awaiting academic review. The reading section is loaded as DRAFT
-- and is NOT shown on the website until a reviewer approves it (pnpm db:publish-study).
--
-- Source: a text file about the novel, supplied by the project owner on 2026-12-30.
-- Its author is not recorded and it is not an official or verified document. Nothing was added by
-- the platform; the wording is the file's own. NOT INCLUDED: the novella's own text (the file has
-- none, so there is no Original Text), and the file's "Exam tip" line. Placement:
--  * SUMMARY: "The complete story in brief" (the file calls it an "original retelling"; that label
--    was dropped), the short summary and the detailed summary.
--  * BANGLA_EXPLANATION: the file's Bangla explanation (two parts).
--  * CRITICAL_ANALYSIS: the eight numbered analysis headings (numerals dropped), the major symbols
--    ("Symbol: meaning" lines) and the critical evaluation.
--  * QUOTATION: the two quotations, with the Bangla meaning and significance from the file's table.
--  * QUESTION_ANSWER (question bank): three broad questions with the file's English answers and ten
--    short questions that the file gives WITHOUT answers (loaded without answers). Question numbers
--    and the "Question n:" / "Answer:" labels were dropped; the file's headings set the type.
--  * VOCABULARY: the 25 words with Bangla meanings (no English explanation or example was given).
-- REVIEWER NOTES:
--  * A stray web-page heading ("1.5 billion-year-old Earth had water everywhere ... Live Science")
--    sat inside the file under "Major Symbols"; it is unrelated and was NOT loaded.
--  * The file says its quotations should be checked against the edition used for the app.
--  * The section's Bangla title is a structural label written for this file, not the file's wording.
--  * All answers and the analysis are English only; the short questions have no answers at all.
-- Loaded after nu-english-masters-2013-2014.sql. Safe to run repeatedly: text is refreshed, but a
-- section's publication status is never changed here.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "Book" b JOIN "Course" c ON c.id = b."courseId" JOIN "Syllabus" sy ON sy.id = c."syllabusId"
    JOIN "University" u ON u.id = sy."universityId" AND u.code = 'nu'
    WHERE c.code = '311109' AND b."titleEn" = 'The Old Man and the Sea'
  ) THEN
    RAISE EXCEPTION 'Load the NU Masters content first (pnpm db:load-content)';
  END IF;
END $$;

CREATE TEMP TABLE _om_book ON COMMIT DROP AS
SELECT b.id AS id FROM "Book" b JOIN "Course" c ON c.id = b."courseId" JOIN "Syllabus" sy ON sy.id = c."syllabusId"
JOIN "University" u ON u.id = sy."universityId" AND u.code = 'nu'
WHERE c.code = '311109' AND b."titleEn" = 'The Old Man and the Sea'
ORDER BY sy."isCurrent" DESC LIMIT 1;

-- The one reading section. It goes after any section the book already has (an empty question bank
-- from the earlier migration may hold sequence 1); a re-run only refreshes its titles.
INSERT INTO "BookSection" ("id","bookId","sequence","titleEn","titleBn","publicationStatus","isSample","updatedAt")
SELECT 'old-man-sea-s1', b.id,
  COALESCE((SELECT MAX(s."sequence") FROM "BookSection" s WHERE s."bookId" = b.id), 0) + 1,
  $q$The Novella: Complete Study Notes$q$, $q$সম্পূর্ণ উপন্যাস: পাঠ-সহায়িকা$q$, 'DRAFT', false, now()
FROM _om_book b
ON CONFLICT ("id") DO UPDATE SET "titleEn" = EXCLUDED."titleEn", "titleBn" = EXCLUDED."titleBn", "updatedAt" = now();

-- Questions belong to the whole book: use the book's own question bank, or create it (as DRAFT).
INSERT INTO "BookSection" ("id","bookId","sequence","titleEn","titleBn","publicationStatus","isSample","isQuestionBank","updatedAt")
SELECT 'old-man-sea-questions', b.id,
  COALESCE((SELECT MAX(s."sequence") FROM "BookSection" s WHERE s."bookId" = b.id), 0) + 1,
  'Questions & Answers', 'প্রশ্ন ও উত্তর', 'DRAFT', false, true, now()
FROM _om_book b
WHERE NOT EXISTS (SELECT 1 FROM "BookSection" s WHERE s."bookId" = b.id AND s."isQuestionBank");

CREATE TEMP TABLE _om_bank ON COMMIT DROP AS
SELECT s.id AS id FROM "BookSection" s WHERE s."bookId" = (SELECT id FROM _om_book) AND s."isQuestionBank";

INSERT INTO "StudyItem" ("id","sectionId","kind","sequence","textEn","textBn","noteEn","noteBn","updatedAt")
SELECT gen_random_uuid()::text, v.sid, v.kind::"StudyResourceKind", v.seq, v.te, v.tb, v.ne, v.nb, now()
FROM (VALUES
  ('old-man-sea-s1','SUMMARY',1,$q$The Complete Story in Brief

Santiago is an ageing Cuban fisherman who has experienced a long period without catching a fish. Despite his misfortune, he refuses to abandon his profession. His young companion, Manolin, respects and loves him, although the boy's parents have instructed him to work with another fisherman.

Determined to change his fortune, Santiago sails far into the sea alone. His fishing line eventually catches an enormous marlin. The fish is exceptionally powerful and refuses to surrender. A prolonged struggle begins between the old fisherman and the great fish. Santiago experiences exhaustion and physical pain, but his patience, skill and determination keep him fighting.

As the struggle continues, Santiago develops a deep respect for the marlin. He recognises its strength and dignity and begins to regard it as a worthy opponent. Eventually, after an extraordinary test of endurance, he manages to kill the fish and secure it beside his boat.

However, his victory does not last. Sharks are attracted by the marlin's blood and begin attacking the fish. Santiago fights them with whatever means he can manage, but the attacks continue. Gradually, the sharks consume the marlin, leaving only its enormous skeleton.

Santiago finally returns to the village exhausted. Although he has lost the valuable fish, its skeleton demonstrates the extraordinary size of his achievement. The other fishermen are astonished. Manolin finds Santiago and promises to fish with him again. The old man rests, dreaming once more of the lions he remembers from his youth.

The story ends by presenting a powerful contrast between physical defeat and spiritual victory.$q$,NULL,NULL,NULL),
  ('old-man-sea-s1','SUMMARY',2,$q$Short Summary

The Old Man and the Sea tells the story of Santiago, an old Cuban fisherman who struggles to catch a fish after a long period of failure. He sails far into the sea and hooks a gigantic marlin. After a difficult struggle, he finally kills it. However, sharks attack the fish during his journey home and gradually consume its flesh. Santiago returns with only the skeleton. Although he loses the fish, he demonstrates extraordinary courage, patience and determination. The story explores the dignity of human struggle and the difference between physical defeat and spiritual victory.$q$,NULL,NULL,NULL),
  ('old-man-sea-s1','SUMMARY',3,$q$Detailed Summary

The novella follows Santiago's struggle against hardship and the natural world. His prolonged failure as a fisherman creates a difficult social and economic situation. Manolin, a young boy who has learned fishing from him, remains emotionally attached to the old man.

Santiago's decision to sail alone represents his determination to prove that he still possesses the skill and courage of an experienced fisherman. His encounter with the marlin develops into the central conflict of the story. The struggle is not simply about catching a fish; it becomes a test of endurance, intelligence and personal dignity.

Santiago admires the marlin because of its extraordinary strength. Even while trying to defeat it, he recognises its greatness. His relationship with the fish reveals his respect for nature and his understanding of the struggle shared by living creatures.

After killing the marlin, Santiago faces another challenge: the sharks. They gradually destroy the physical result of his achievement. His return with the skeleton creates an apparent contradiction: he has accomplished something extraordinary, yet he has lost the material reward.

The ending suggests that a person's worth cannot be measured only by material success. Santiago's courage and refusal to surrender remain his greatest achievements.$q$,NULL,NULL,NULL),
  ('old-man-sea-s1','BANGLA_EXPLANATION',1,NULL,$q$কাহিনির মূল বক্তব্য

The Old Man and the Sea মূলত একজন বৃদ্ধ জেলে Santiago-র জীবনসংগ্রাম, আত্মমর্যাদা, সাহস এবং অসাধারণ ধৈর্যের কাহিনি।

Santiago দীর্ঘদিন মাছ ধরতে ব্যর্থ হলেও নিজের পেশা ও আত্মবিশ্বাস হারায় না। তার জীবনে দারিদ্র্য, বয়স এবং একাকিত্ব থাকলেও সে নিজের সামর্থ্যের ওপর বিশ্বাস রাখে।

একদিন সমুদ্রে গিয়ে সে একটি বিশাল Marlin মাছের সঙ্গে দীর্ঘ সংগ্রামে জড়িয়ে পড়ে। মাছটি অত্যন্ত শক্তিশালী হওয়ায় Santiago-কে শারীরিক ও মানসিকভাবে কঠিন পরীক্ষার মুখোমুখি হতে হয়।

অবশেষে সে মাছটিকে পরাজিত করতে সক্ষম হয়। কিন্তু তীরে ফেরার পথে হাঙরগুলো মাছটির মাংস খেয়ে ফেলে। Santiago মাছটির কঙ্কাল নিয়ে ফিরে আসে।

বাহ্যিকভাবে তার অর্জন নষ্ট হয়ে গেলেও তার সাহস, দক্ষতা এবং সংগ্রামের মানসিকতা পরাজিত হয় না।$q$,NULL,NULL),
  ('old-man-sea-s1','BANGLA_EXPLANATION',2,NULL,$q$গুরুত্বপূর্ণ ঘটনাগুলোর তাৎপর্য

Santiago-র দুর্ভাগ্য: দীর্ঘদিন মাছ না পাওয়া তার জীবনের ব্যর্থতা ও সামাজিক অবহেলার প্রতীক।

Manolin-এর ভালোবাসা: ছেলেটির সঙ্গে বৃদ্ধের সম্পর্ক মানবিক ভালোবাসা, শ্রদ্ধা ও আন্তরিকতার প্রতীক।

Marlin-এর সঙ্গে সংগ্রাম: মানুষের প্রকৃত সামর্থ্য, ধৈর্য এবং আত্মমর্যাদার পরীক্ষা।

Sharks-এর আক্রমণ: মানুষের অর্জন ও স্বপ্নের ওপর ধ্বংসাত্মক শক্তির আঘাত।

শেষ প্রত্যাবর্তন: বস্তুগত ক্ষতির মধ্যেও আত্মিক বিজয়ের প্রকাশ।$q$,NULL,NULL),
  ('old-man-sea-s1','CRITICAL_ANALYSIS',1,$q$The Theme of Human Struggle

The central theme is the struggle of human beings against difficult circumstances. Santiago represents an individual who refuses to surrender even when success seems unlikely.

His struggle demonstrates that courage is not the absence of suffering; it is the ability to continue despite suffering.$q$,NULL,NULL,NULL),
  ('old-man-sea-s1','CRITICAL_ANALYSIS',2,$q$Man versus Nature

The sea represents a powerful natural environment in which human beings must survive.

Santiago fights against the marlin, but he does not simply hate or disrespect nature. He admires its beauty and strength.

Hemingway presents nature as both beautiful and dangerous.$q$,NULL,NULL,NULL),
  ('old-man-sea-s1','CRITICAL_ANALYSIS',3,$q$Pride and Dignity

Santiago's pride is closely connected with his identity as a fisherman.

He wants to demonstrate that age has not destroyed his abilities. His determination reflects the importance of personal dignity and professional identity.$q$,NULL,NULL,NULL),
  ('old-man-sea-s1','CRITICAL_ANALYSIS',4,$q$Physical Defeat and Spiritual Victory

The old man loses the flesh of the marlin, but he does not lose his courage.

This distinction forms the philosophical centre of the novella. Material success may disappear, but the dignity gained through struggle can remain.$q$,NULL,NULL,NULL),
  ('old-man-sea-s1','CRITICAL_ANALYSIS',5,$q$Friendship and Human Compassion

The relationship between Santiago and Manolin provides emotional warmth.

Manolin's concern for the old man demonstrates that affection and respect are more valuable than material achievements.$q$,NULL,NULL,NULL),
  ('old-man-sea-s1','CRITICAL_ANALYSIS',6,$q$Isolation and Loneliness

Santiago's journey into the sea reflects his physical isolation. He faces his challenges without immediate human assistance.

However, memories of Manolin, his personal beliefs and his connection with nature provide emotional strength.$q$,NULL,NULL,NULL),
  ('old-man-sea-s1','CRITICAL_ANALYSIS',7,$q$The Hemingway Hero

Santiago represents Hemingway's concept of the heroic individual: someone who faces suffering with courage, self-control and dignity.

His heroism does not depend on winning. It depends on how he responds to defeat.$q$,NULL,NULL,NULL),
  ('old-man-sea-s1','CRITICAL_ANALYSIS',8,$q$The Iceberg Theory

Hemingway's writing is famous for its restrained and economical style, often associated with the Iceberg Theory.

The narrative does not explain every emotion or philosophical idea directly. Instead, the reader discovers deeper meanings through actions, dialogue, symbols and details.$q$,NULL,NULL,NULL),
  ('old-man-sea-s1','CRITICAL_ANALYSIS',9,$q$Major Symbols

The Sea: Represents nature, life, uncertainty, opportunity and the challenges of existence.

The Marlin: Symbolises strength, beauty, dignity and a worthy challenge.

The Sharks: Represent destructive forces that threaten human achievements.

The Lions: Represent youth, vitality, hope and Santiago's inner strength.

The Mast: Can be interpreted as an image of burden, suffering and religious symbolism.$q$,NULL,NULL,NULL),
  ('old-man-sea-s1','CRITICAL_ANALYSIS',10,$q$Critical Evaluation

The novella is a powerful exploration of human dignity. Hemingway avoids excessive emotional explanation and uses a simple narrative to communicate complex philosophical ideas.

Santiago's struggle demonstrates that victory and defeat are not always determined by the final outcome. The real measure of a person lies in the courage, discipline and dignity with which that person confronts adversity.$q$,NULL,NULL,NULL),
  ('old-man-sea-s1','QUOTATION',1,$q$A man can be destroyed but not defeated.$q$,NULL,NULL,$q$মানুষ শারীরিকভাবে ধ্বংস হতে পারে, কিন্তু তার মানসিক সাহস ও আত্মমর্যাদা পরাজিত নাও হতে পারে।$q$),
  ('old-man-sea-s1','QUOTATION',2,$q$But man is not made for defeat.$q$,NULL,NULL,$q$মানুষ পরাজয়ের কাছে আত্মসমর্পণের জন্য সৃষ্টি হয়নি। এটি Santiago-র সংগ্রামী মনোভাব প্রকাশ করে।$q$),
  ('old-man-sea-s1','VOCABULARY',1,$q$Fisherman$q$,$q$জেলে$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',2,$q$Endurance$q$,$q$সহনশীলতা$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',3,$q$Perseverance$q$,$q$অধ্যবসায়$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',4,$q$Determination$q$,$q$দৃঢ় সংকল্প$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',5,$q$Dignity$q$,$q$মর্যাদা$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',6,$q$Defeat$q$,$q$পরাজয়$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',7,$q$Victory$q$,$q$বিজয়$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',8,$q$Struggle$q$,$q$সংগ্রাম$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',9,$q$Exhaustion$q$,$q$চরম ক্লান্তি$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',10,$q$Loneliness$q$,$q$একাকিত্ব$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',11,$q$Pride$q$,$q$আত্মগৌরব$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',12,$q$Courage$q$,$q$সাহস$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',13,$q$Resilience$q$,$q$প্রতিকূলতা কাটিয়ে ওঠার ক্ষমতা$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',14,$q$Adversity$q$,$q$প্রতিকূলতা$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',15,$q$Destruction$q$,$q$ধ্বংস$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',16,$q$Isolation$q$,$q$বিচ্ছিন্নতা$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',17,$q$Symbolism$q$,$q$প্রতীকবাদ$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',18,$q$Survival$q$,$q$টিকে থাকা$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',19,$q$Compassion$q$,$q$সহমর্মিতা$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',20,$q$Achievement$q$,$q$অর্জন$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',21,$q$Opponent$q$,$q$প্রতিপক্ষ$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',22,$q$Persistence$q$,$q$অবিচল প্রচেষ্টা$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',23,$q$Humility$q$,$q$বিনয়$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',24,$q$Strenuous$q$,$q$কষ্টসাধ্য$q$,NULL,NULL),
  ('old-man-sea-s1','VOCABULARY',25,$q$Noble$q$,$q$মহৎ$q$,NULL,NULL)
) AS v(sid, kind, seq, te, tb, ne, nb)
ON CONFLICT ("sectionId","kind","sequence") DO UPDATE SET "textEn" = EXCLUDED."textEn", "textBn" = EXCLUDED."textBn", "noteEn" = EXCLUDED."noteEn", "noteBn" = EXCLUDED."noteBn", "updatedAt" = now();

-- Questions: the notes sort them into broad and short ones. A type the Owner has already changed in
-- the CMS is kept on a re-run.
INSERT INTO "StudyItem" ("id","sectionId","kind","sequence","questionType","textEn","textBn","noteEn","noteBn","updatedAt")
SELECT gen_random_uuid()::text, (SELECT id FROM _om_bank), 'QUESTION_ANSWER', v.seq, v.qt::"QuestionType", v.te, NULL, v.ne, NULL, now()
FROM (VALUES
  (1,'BROAD',$q$Discuss the theme of human struggle in The Old Man and the Sea.$q$,$q$Human struggle is the central theme of Ernest Hemingway's The Old Man and the Sea. Through Santiago, Hemingway presents the courage and determination of an individual facing difficult circumstances.

Santiago experiences a prolonged period of failure as a fisherman. Nevertheless, he refuses to abandon his profession. His struggle with the marlin demonstrates his patience, skill and endurance. Even after killing the fish, he must fight against the sharks that gradually destroy his achievement.

The old man's physical suffering does not destroy his inner strength. Although he returns without the valuable flesh of the marlin, he retains his dignity.

Therefore, Hemingway suggests that the true value of human life lies not merely in success but also in the courage to struggle.$q$),
  (2,'BROAD',$q$Explain the significance of the marlin in the novella.$q$,$q$The marlin is one of the most important symbols in the novella. It represents strength, beauty, dignity and the greatness of nature.

Santiago admires the fish because of its extraordinary power. Although he wants to catch it, he also recognises it as a worthy opponent.

The struggle between Santiago and the marlin becomes a symbolic representation of human beings confronting the challenges of life. The fish is not presented simply as an enemy but as a noble creature deserving respect.

Thus, the marlin represents both the challenge and the beauty of existence.$q$),
  (3,'BROAD',$q$Is Santiago a tragic hero or a victorious hero? Discuss.$q$,$q$Santiago can be interpreted as both a tragic and a victorious hero.

He is tragic because he experiences suffering, exhaustion and material loss. His great achievement is gradually destroyed by the sharks, and he returns without the valuable fish.

However, he is also victorious because he never abandons his determination. He demonstrates courage, patience and professional skill throughout his struggle.

His victory is therefore spiritual rather than material. Hemingway presents him as a heroic figure whose dignity survives physical defeat.$q$),
  (4,'SHORT',$q$Who is Santiago?$q$,NULL),
  (5,'SHORT',$q$Who is Manolin?$q$,NULL),
  (6,'SHORT',$q$Why does Manolin stop fishing with Santiago?$q$,NULL),
  (7,'SHORT',$q$What does the marlin symbolise?$q$,NULL),
  (8,'SHORT',$q$Why does Santiago sail far into the sea?$q$,NULL),
  (9,'SHORT',$q$What is the significance of the sharks?$q$,NULL),
  (10,'SHORT',$q$What do the lions symbolise?$q$,NULL),
  (11,'SHORT',$q$How does Santiago demonstrate courage?$q$,NULL),
  (12,'SHORT',$q$What is the Iceberg Theory?$q$,NULL),
  (13,'SHORT',$q$Why is the ending significant?$q$,NULL)
) AS v(seq, qt, te, ne)
ON CONFLICT ("sectionId","kind","sequence") DO UPDATE SET "textEn" = EXCLUDED."textEn", "noteEn" = EXCLUDED."noteEn", "questionType" = COALESCE("StudyItem"."questionType", EXCLUDED."questionType"), "updatedAt" = now();
