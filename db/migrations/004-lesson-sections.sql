-- Give the 20 lessons that had no section a proper home on the course path.
-- Updates rows in place, so lesson ids in saved member progress stay valid.
-- Generated from db/lessons.sql (rebuild with scripts/export_lessons.py).
-- Run once:
--   wrangler d1 execute senseable-members --remote --file db/migrations/004-lesson-sections.sql

UPDATE lessons SET sort = 1, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1193;
UPDATE lessons SET sort = 2, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1195;
UPDATE lessons SET sort = 3, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1199;
UPDATE lessons SET sort = 4, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1202;
UPDATE lessons SET sort = 5, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1204;
UPDATE lessons SET sort = 6, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1208;
UPDATE lessons SET sort = 7, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1214;
UPDATE lessons SET sort = 8, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1216;
UPDATE lessons SET sort = 9, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1218;
UPDATE lessons SET sort = 10, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1220;
UPDATE lessons SET sort = 11, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1222;
UPDATE lessons SET sort = 12, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1227;
UPDATE lessons SET sort = 13, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1229;
UPDATE lessons SET sort = 14, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1231;
UPDATE lessons SET sort = 15, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1172;
UPDATE lessons SET sort = 16, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1175;
UPDATE lessons SET sort = 17, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1253;
UPDATE lessons SET sort = 18, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1211;
UPDATE lessons SET sort = 19, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1190;
UPDATE lessons SET sort = 20, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1197;
UPDATE lessons SET sort = 21, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1206;
UPDATE lessons SET sort = 22, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1263;
UPDATE lessons SET sort = 23, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1225;
UPDATE lessons SET sort = 24, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1174;
UPDATE lessons SET sort = 25, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1173;
UPDATE lessons SET sort = 26, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1257;
UPDATE lessons SET sort = 27, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1243;
UPDATE lessons SET sort = 28, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1187;
UPDATE lessons SET sort = 29, section = 'Lesson 1 - Alphabet' WHERE wp_id = 1274;
UPDATE lessons SET sort = 30, section = 'Lesson 2 - Short Vowels' WHERE wp_id = 1247;
UPDATE lessons SET sort = 31, section = 'Lesson 3 - Short & Long Vowels' WHERE wp_id = 1176;
UPDATE lessons SET sort = 32, section = 'Lesson 4 - Long Vowel Teams' WHERE wp_id = 1517;
UPDATE lessons SET sort = 33, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1235;
UPDATE lessons SET sort = 34, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1572;
UPDATE lessons SET sort = 35, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1164;
UPDATE lessons SET sort = 36, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1165;
UPDATE lessons SET sort = 37, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1237;
UPDATE lessons SET sort = 38, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1249;
UPDATE lessons SET sort = 39, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1169;
UPDATE lessons SET sort = 40, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1171;
UPDATE lessons SET sort = 41, section = 'Lesson 5 - Consonant Blends' WHERE wp_id = 1239;
UPDATE lessons SET sort = 42, section = 'Lesson 6 - Consonant Digraphs' WHERE wp_id = 1523;
UPDATE lessons SET sort = 43, section = 'Lesson 6 - Consonant Digraphs' WHERE wp_id = 1178;
UPDATE lessons SET sort = 44, section = 'Lesson 6 - Consonant Digraphs' WHERE wp_id = 1180;
UPDATE lessons SET sort = 45, section = 'Lesson 6 - Consonant Digraphs' WHERE wp_id = 1245;
UPDATE lessons SET sort = 46, section = 'Lesson 6 - Consonant Digraphs' WHERE wp_id = 1241;
UPDATE lessons SET sort = 47, section = 'Lesson 6 - Consonant Digraphs' WHERE wp_id = 1255;
UPDATE lessons SET sort = 48, section = 'Lesson 6 - Consonant Digraphs' WHERE wp_id = 1251;
UPDATE lessons SET sort = 49, section = 'Lesson 6 - Consonant Digraphs' WHERE wp_id = 1182;
UPDATE lessons SET sort = 50, section = 'Lesson 6 - Consonant Digraphs' WHERE wp_id = 1522;
UPDATE lessons SET sort = 51, section = 'Lesson 7 - 3-Letter Blends' WHERE wp_id = 1578;
UPDATE lessons SET sort = 52, section = 'Lesson 8 - Silent Letter Groups' WHERE wp_id = 1580;
UPDATE lessons SET sort = 53, section = 'Lesson 9 - Vowel Combinations' WHERE wp_id = 1581;
UPDATE lessons SET sort = 54, section = 'Lesson 10 - Consonant -Ie Endings' WHERE wp_id = 1583;
UPDATE lessons SET sort = 55, section = 'Lesson 11 - Suffixes & Word Endings' WHERE wp_id = 1584;
UPDATE lessons SET sort = 56, section = 'Lesson 11 - Suffixes & Word Endings' WHERE wp_id = 1233;
UPDATE lessons SET sort = 57, section = 'Lesson 12 - Review & Practice' WHERE wp_id = 1185;
UPDATE lessons SET sort = 58, section = 'Lesson 12 - Review & Practice' WHERE wp_id = 1567;
UPDATE lessons SET sort = 59, section = 'Lesson 12 - Review & Practice' WHERE wp_id = 1568;
