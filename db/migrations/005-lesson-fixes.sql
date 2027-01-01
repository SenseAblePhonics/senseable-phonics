-- Fix the lesson list: alphabet in A to Z order, duplicates and old video/test items moved to review,
-- "-Ie" typo fixed to "-le", and Lesson 2 and 3 names matched to their lessons.
-- Updates rows in place, so lesson ids in saved member progress stay valid.
-- Generated from db/lessons.sql (rebuild with scripts/export_lessons.py).
-- Run once:
--   wrangler d1 execute senseable-members --remote --file db/migrations/005-lesson-fixes.sql

UPDATE lessons SET title = 'Letter A', sort = 1, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1193;
UPDATE lessons SET title = 'Letter B', sort = 2, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1195;
UPDATE lessons SET title = 'Letter C', sort = 3, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1197;
UPDATE lessons SET title = 'Letter D', sort = 4, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1199;
UPDATE lessons SET title = 'Letter E', sort = 5, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1202;
UPDATE lessons SET title = 'Letter F', sort = 6, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1204;
UPDATE lessons SET title = 'Letter G', sort = 7, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1206;
UPDATE lessons SET title = 'Letter H', sort = 8, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1263;
UPDATE lessons SET title = 'Letter I', sort = 9, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1208;
UPDATE lessons SET title = 'Letter J', sort = 10, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1211;
UPDATE lessons SET title = 'Letter K', sort = 11, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1190;
UPDATE lessons SET title = 'Letter L', sort = 12, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1214;
UPDATE lessons SET title = 'Letter M', sort = 13, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1216;
UPDATE lessons SET title = 'Letter N', sort = 14, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1218;
UPDATE lessons SET title = 'Letter O', sort = 15, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1220;
UPDATE lessons SET title = 'Letter P', sort = 16, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1222;
UPDATE lessons SET title = 'Letter Q', sort = 17, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1225;
UPDATE lessons SET title = 'Letter R', sort = 18, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1227;
UPDATE lessons SET title = 'Letter S', sort = 19, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1229;
UPDATE lessons SET title = 'Letter T', sort = 20, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1231;
UPDATE lessons SET title = 'Letter U', sort = 21, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1172;
UPDATE lessons SET title = 'Letter V', sort = 22, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1175;
UPDATE lessons SET title = 'Letter W', sort = 23, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1174;
UPDATE lessons SET title = 'Letter X', sort = 24, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1173;
UPDATE lessons SET title = 'Letter Y', sort = 25, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1257;
UPDATE lessons SET title = 'Letter Z', sort = 26, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1253;
UPDATE lessons SET title = 'Soft C', sort = 27, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1243;
UPDATE lessons SET title = 'Soft G', sort = 28, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1274;
UPDATE lessons SET title = 'Short and Long Vowels', sort = 29, section = 'Lesson 2 - Short & Long Vowels' WHERE wp_id = 1247;
UPDATE lessons SET title = 'Short Vowels With Diacritical Marks', sort = 30, section = 'Lesson 3 - Short Vowels With Diacritical Marks' WHERE wp_id = 1176;
UPDATE lessons SET title = 'Long Vowel Teams', sort = 31, section = 'Lesson 4 - Long Vowel Teams' WHERE wp_id = 1517;
UPDATE lessons SET title = 'Consonants', sort = 32, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1235;
UPDATE lessons SET title = 'Consonant Blends', sort = 33, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1572;
UPDATE lessons SET title = 'The L & W Blend Families', sort = 34, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1164;
UPDATE lessons SET title = 'The R Blend Family', sort = 35, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1165;
UPDATE lessons SET title = 'The S Blend Family', sort = 36, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1237;
UPDATE lessons SET title = 'Sc, Sk, Sl, Sm', sort = 37, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1249;
UPDATE lessons SET title = 'Final L Blends', sort = 38, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1169;
UPDATE lessons SET title = 'Final M & N Blends', sort = 39, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1171;
UPDATE lessons SET title = 'Final T Blends', sort = 40, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1239;
UPDATE lessons SET title = 'Consonant Digraphs', sort = 41, section = 'Lesson 6 - Consonant Digraphs' WHERE wp_id = 1523;
UPDATE lessons SET title = 'Ch', sort = 42, section = 'Lesson 6 - Consonant Digraphs' WHERE wp_id = 1178;
UPDATE lessons SET title = 'Ch, Sh, Th, Wh', sort = 43, section = 'Lesson 6 - Consonant Digraphs' WHERE wp_id = 1180;
UPDATE lessons SET title = 'Sh', sort = 44, section = 'Lesson 6 - Consonant Digraphs' WHERE wp_id = 1245;
UPDATE lessons SET title = 'Th', sort = 45, section = 'Lesson 6 - Consonant Digraphs' WHERE wp_id = 1241;
UPDATE lessons SET title = 'Wh', sort = 46, section = 'Lesson 6 - Consonant Digraphs' WHERE wp_id = 1255;
UPDATE lessons SET title = 'Ph', sort = 47, section = 'Lesson 6 - Consonant Digraphs' WHERE wp_id = 1251;
UPDATE lessons SET title = 'Gh', sort = 48, section = 'Lesson 6 - Consonant Digraphs' WHERE wp_id = 1182;
UPDATE lessons SET title = '3-Letter Blends', sort = 49, section = 'Lesson 7 - 3-Letter Blends' WHERE wp_id = 1578;
UPDATE lessons SET title = 'Silent Letter Groups', sort = 50, section = 'Lesson 8 - Silent Letter Groups' WHERE wp_id = 1580;
UPDATE lessons SET title = 'Vowel Combinations', sort = 51, section = 'Lesson 9 - Vowel Combinations' WHERE wp_id = 1581;
UPDATE lessons SET title = 'Consonant -le Endings', sort = 52, section = 'Lesson 10 - Consonant -le Endings' WHERE wp_id = 1583;
UPDATE lessons SET title = 'Suffixes & Word Endings', sort = 53, section = 'Lesson 11 - Suffixes & Word Endings' WHERE wp_id = 1584;
UPDATE lessons SET title = 'Ing, Ang, Ung, Ong', sort = 54, section = 'Lesson 11 - Suffixes & Word Endings' WHERE wp_id = 1233;
UPDATE lessons SET title = 'Letter C Soft', sort = 55, section = 'Lesson 12 - Review & Practice' WHERE wp_id = 1187;
UPDATE lessons SET title = 'Consonant Digraphs', sort = 56, section = 'Lesson 12 - Review & Practice' WHERE wp_id = 1522;
UPDATE lessons SET title = 'Sample Vid', sort = 57, section = 'Lesson 12 - Review & Practice' WHERE wp_id = 1185;
UPDATE lessons SET title = 'Vimeo', sort = 58, section = 'Lesson 12 - Review & Practice' WHERE wp_id = 1567;
UPDATE lessons SET title = 'Test JJ', sort = 59, section = 'Lesson 12 - Review & Practice' WHERE wp_id = 1568;
