-- Remove the extra copy of Consonant Digraphs (old WordPress ID 1522). The main one (1523) stays.
-- Then renumber sort 1..58 so there is no gap. Lesson ids do not change.
-- Run once:
--   wrangler d1 execute senseable-members --remote --file db/migrations/006-drop-duplicate-digraph.sql

DELETE FROM lessons WHERE wp_id = 1522;

UPDATE lessons SET sort = 1 WHERE wp_id = 1193;
UPDATE lessons SET sort = 2 WHERE wp_id = 1195;
UPDATE lessons SET sort = 3 WHERE wp_id = 1197;
UPDATE lessons SET sort = 4 WHERE wp_id = 1199;
UPDATE lessons SET sort = 5 WHERE wp_id = 1202;
UPDATE lessons SET sort = 6 WHERE wp_id = 1204;
UPDATE lessons SET sort = 7 WHERE wp_id = 1206;
UPDATE lessons SET sort = 8 WHERE wp_id = 1263;
UPDATE lessons SET sort = 9 WHERE wp_id = 1208;
UPDATE lessons SET sort = 10 WHERE wp_id = 1211;
UPDATE lessons SET sort = 11 WHERE wp_id = 1190;
UPDATE lessons SET sort = 12 WHERE wp_id = 1214;
UPDATE lessons SET sort = 13 WHERE wp_id = 1216;
UPDATE lessons SET sort = 14 WHERE wp_id = 1218;
UPDATE lessons SET sort = 15 WHERE wp_id = 1220;
UPDATE lessons SET sort = 16 WHERE wp_id = 1222;
UPDATE lessons SET sort = 17 WHERE wp_id = 1225;
UPDATE lessons SET sort = 18 WHERE wp_id = 1227;
UPDATE lessons SET sort = 19 WHERE wp_id = 1229;
UPDATE lessons SET sort = 20 WHERE wp_id = 1231;
UPDATE lessons SET sort = 21 WHERE wp_id = 1172;
UPDATE lessons SET sort = 22 WHERE wp_id = 1175;
UPDATE lessons SET sort = 23 WHERE wp_id = 1174;
UPDATE lessons SET sort = 24 WHERE wp_id = 1173;
UPDATE lessons SET sort = 25 WHERE wp_id = 1257;
UPDATE lessons SET sort = 26 WHERE wp_id = 1253;
UPDATE lessons SET sort = 27 WHERE wp_id = 1243;
UPDATE lessons SET sort = 28 WHERE wp_id = 1274;
UPDATE lessons SET sort = 29 WHERE wp_id = 1247;
UPDATE lessons SET sort = 30 WHERE wp_id = 1176;
UPDATE lessons SET sort = 31 WHERE wp_id = 1517;
UPDATE lessons SET sort = 32 WHERE wp_id = 1235;
UPDATE lessons SET sort = 33 WHERE wp_id = 1572;
UPDATE lessons SET sort = 34 WHERE wp_id = 1164;
UPDATE lessons SET sort = 35 WHERE wp_id = 1165;
UPDATE lessons SET sort = 36 WHERE wp_id = 1237;
UPDATE lessons SET sort = 37 WHERE wp_id = 1249;
UPDATE lessons SET sort = 38 WHERE wp_id = 1169;
UPDATE lessons SET sort = 39 WHERE wp_id = 1171;
UPDATE lessons SET sort = 40 WHERE wp_id = 1239;
UPDATE lessons SET sort = 41 WHERE wp_id = 1523;
UPDATE lessons SET sort = 42 WHERE wp_id = 1178;
UPDATE lessons SET sort = 43 WHERE wp_id = 1180;
UPDATE lessons SET sort = 44 WHERE wp_id = 1245;
UPDATE lessons SET sort = 45 WHERE wp_id = 1241;
UPDATE lessons SET sort = 46 WHERE wp_id = 1255;
UPDATE lessons SET sort = 47 WHERE wp_id = 1251;
UPDATE lessons SET sort = 48 WHERE wp_id = 1182;
UPDATE lessons SET sort = 49 WHERE wp_id = 1578;
UPDATE lessons SET sort = 50 WHERE wp_id = 1580;
UPDATE lessons SET sort = 51 WHERE wp_id = 1581;
UPDATE lessons SET sort = 52 WHERE wp_id = 1583;
UPDATE lessons SET sort = 53 WHERE wp_id = 1584;
UPDATE lessons SET sort = 54 WHERE wp_id = 1233;
UPDATE lessons SET sort = 55 WHERE wp_id = 1187;
UPDATE lessons SET sort = 56 WHERE wp_id = 1185;
UPDATE lessons SET sort = 57 WHERE wp_id = 1567;
UPDATE lessons SET sort = 58 WHERE wp_id = 1568;
