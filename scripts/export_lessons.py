#!/usr/bin/env python3
"""Write db/lessons.sql (course outline) from the Hostinger WordPress dump.

Takes the 59 published MPCS lessons and puts them in course order. The old
WordPress data has a few mistakes that are fixed here:

- The alphabet was in scrambled order (Z before J, C near the end). It is now
  A to Z, then Soft C and Soft G.
- A second "Consonant Digraphs" (WordPress ID 1522) was a duplicate and is
  left out of the table. The main one (ID 1523) stays.
- An old "Letter C Soft" (the course already has Soft C and Soft G) sits in
  the review section, which the site hides from learners.
- The word-ending lesson was titled "Consonant -Ie Endings" (capital I). It is
  "Consonant -le Endings".
- Sections 2 and 3 had names that did not match their lessons.
- 20 lessons had no section; each now sits in the right place.

Lesson titles are not personal data, so db/lessons.sql is committed.

Usage: python3 scripts/export_lessons.py <dump.sql.gz> [out.sql]
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sql_dump import load_tables, sql_str  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'db', 'lessons.sql')

# Course order of the sections (the 11 teaching sections, then the review section).
REVIEW_SECTION = 'Lesson 12 - Review & Practice'
SECTION_ORDER = [
    'Lesson 1 - Alphabet',
    'Lesson 2 - Short & Long Vowels',
    'Lesson 3 - Short Vowels With Diacritical Marks',
    'Lesson 4 - Long Vowel Teams',
    'Lesson 5 - Consonant Blends',
    'Lesson 6 - Consonant Digraphs',
    'Lesson 7 - 3-Letter Blends',
    'Lesson 8 - Silent Letter Groups',
    'Lesson 9 - Vowel Combinations',
    'Lesson 10 - Consonant -le Endings',
    'Lesson 11 - Suffixes & Word Endings',
    REVIEW_SECTION,
]

# Old WordPress section titles -> fixed titles.
SECTION_FIX = {
    'Lesson 2 - Short Vowels': 'Lesson 2 - Short & Long Vowels',
    'Lesson 3 - Short & Long Vowels': 'Lesson 3 - Short Vowels With Diacritical Marks',
    'Lesson 10 - Consonant -Ie Endings': 'Lesson 10 - Consonant -le Endings',
}

# Old lesson titles -> fixed titles (typo and name made to match Soft C).
TITLE_FIX = {
    1274: 'Soft G',
    1583: 'Consonant -le Endings',
}

# Lessons placed by hand. Key = WordPress lesson ID.
# Value = (section title, order inside that section).
PLACEMENT = {
    # Alphabet in A to Z order, then Soft C and Soft G.
    1193: ('Lesson 1 - Alphabet', 0),   # Letter A
    1195: ('Lesson 1 - Alphabet', 1),   # Letter B
    1197: ('Lesson 1 - Alphabet', 2),   # Letter C
    1199: ('Lesson 1 - Alphabet', 3),   # Letter D
    1202: ('Lesson 1 - Alphabet', 4),   # Letter E
    1204: ('Lesson 1 - Alphabet', 5),   # Letter F
    1206: ('Lesson 1 - Alphabet', 6),   # Letter G
    1263: ('Lesson 1 - Alphabet', 7),   # Letter H
    1208: ('Lesson 1 - Alphabet', 8),   # Letter I
    1211: ('Lesson 1 - Alphabet', 9),   # Letter J
    1190: ('Lesson 1 - Alphabet', 10),  # Letter K
    1214: ('Lesson 1 - Alphabet', 11),  # Letter L
    1216: ('Lesson 1 - Alphabet', 12),  # Letter M
    1218: ('Lesson 1 - Alphabet', 13),  # Letter N
    1220: ('Lesson 1 - Alphabet', 14),  # Letter O
    1222: ('Lesson 1 - Alphabet', 15),  # Letter P
    1225: ('Lesson 1 - Alphabet', 16),  # Letter Q
    1227: ('Lesson 1 - Alphabet', 17),  # Letter R
    1229: ('Lesson 1 - Alphabet', 18),  # Letter S
    1231: ('Lesson 1 - Alphabet', 19),  # Letter T
    1172: ('Lesson 1 - Alphabet', 20),  # Letter U
    1175: ('Lesson 1 - Alphabet', 21),  # Letter V
    1174: ('Lesson 1 - Alphabet', 22),  # Letter W
    1173: ('Lesson 1 - Alphabet', 23),  # Letter X
    1257: ('Lesson 1 - Alphabet', 24),  # Letter Y
    1253: ('Lesson 1 - Alphabet', 25),  # Letter Z
    1243: ('Lesson 1 - Alphabet', 26),  # Soft C
    1274: ('Lesson 1 - Alphabet', 27),  # Soft G
    # Lesson 5 blends: blend families, S blends, then final blends.
    1164: ('Lesson 5 - Consonant Blends', 2),   # The L & W Blend Families
    1165: ('Lesson 5 - Consonant Blends', 3),   # The R Blend Family
    1237: ('Lesson 5 - Consonant Blends', 4),   # The S Blend Family
    1249: ('Lesson 5 - Consonant Blends', 5),   # Sc, Sk, Sl, Sm
    1169: ('Lesson 5 - Consonant Blends', 6),   # Final L Blends
    1171: ('Lesson 5 - Consonant Blends', 7),   # Final M & N Blends
    1239: ('Lesson 5 - Consonant Blends', 8),   # Final T Blends
    # Lesson 6 digraphs: ch, sh, th, wh, ph, gh.
    1178: ('Lesson 6 - Consonant Digraphs', 1),  # Ch
    1180: ('Lesson 6 - Consonant Digraphs', 2),  # Ch, Sh, Th, Wh
    1245: ('Lesson 6 - Consonant Digraphs', 3),  # Sh
    1241: ('Lesson 6 - Consonant Digraphs', 4),  # Th
    1255: ('Lesson 6 - Consonant Digraphs', 5),  # Wh
    1251: ('Lesson 6 - Consonant Digraphs', 6),  # Ph
    1182: ('Lesson 6 - Consonant Digraphs', 7),  # Gh
    # Lesson 11 word endings.
    1233: ('Lesson 11 - Suffixes & Word Endings', 1),  # Ing, Ang, Ung, Ong
    # Review section: duplicate and old video/test items. The site hides these four.
    1187: (REVIEW_SECTION, 1),  # Letter C Soft (duplicate of Soft C)
    1185: (REVIEW_SECTION, 2),  # Sample Vid
    1567: (REVIEW_SECTION, 3),  # Vimeo
    1568: (REVIEW_SECTION, 4),  # Test JJ
}

# Published in WordPress but not a real lesson: an extra copy of Consonant Digraphs
# (the main one is 1523). It is left out of the lessons table.
DROPPED = {
    1522: 'Consonant Digraphs (extra copy)',
}


def num(v, default=0):
    try:
        return float(v)
    except (TypeError, ValueError):
        return default


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    sql_path = sys.argv[1]
    out_path = sys.argv[2] if len(sys.argv) > 2 else DEFAULT_OUT

    rows = load_tables(sql_path, ['wp_posts', 'wp_postmeta', 'wp_mpcs_sections'])

    sections = {s['id']: (s.get('title') or '') for s in rows['wp_mpcs_sections']}

    meta = {}
    for m in rows['wp_postmeta']:
        if m.get('meta_key') in ('_mpcs_lesson_section_id', '_mpcs_lesson_lesson_order'):
            meta.setdefault(m['post_id'], {})[m['meta_key']] = m.get('meta_value')

    lessons = [p for p in rows['wp_posts'] if p.get('post_type') == 'mpcs-lesson' and p.get('post_status') == 'publish']
    if len(lessons) != 59:
        sys.exit(f'expected 59 published lessons, found {len(lessons)}')
    found_dropped = {int(p['ID']) for p in lessons} & set(DROPPED)
    if found_dropped != set(DROPPED):
        sys.exit(f'DROPPED lists lessons that are not published: {sorted(set(DROPPED) - found_dropped)}')
    lessons = [p for p in lessons if int(p['ID']) not in DROPPED]

    placed = []
    for p in lessons:
        pid = int(p['ID'])
        m = meta.get(p['ID'], {})
        if pid in PLACEMENT:
            title, local = PLACEMENT[pid]
        else:
            sec_title = sections.get(m.get('_mpcs_lesson_section_id') or '')
            if not sec_title:
                sys.exit(f'lesson {pid} {p.get("post_title")!r} has no section and no placement')
            title, local = SECTION_FIX.get(sec_title, sec_title), num(m.get('_mpcs_lesson_lesson_order'))
        if title not in SECTION_ORDER:
            sys.exit(f'lesson {pid} has unknown section {title!r}')
        name = TITLE_FIX.get(pid, (p.get('post_title') or '').strip())
        placed.append((SECTION_ORDER.index(title), local, pid, title, name))

    placed.sort()
    seen = {x[2] for x in placed}
    missing = [pid for pid in PLACEMENT if pid not in seen]
    if missing:
        sys.exit(f'PLACEMENT lists lessons that are not published: {missing}')
    dups = [pid for pid in seen if sum(1 for x in placed if x[2] == pid) > 1]
    if dups:
        sys.exit(f'duplicate lesson ids: {dups}')

    lines = ['-- SenseAble course outline from the old WordPress site (MPCS lessons).',
             '-- Generated by scripts/export_lessons.py',
             '-- Re-run it to rebuild this file; do not hand edit the order.',
             '', 'DELETE FROM lessons;']
    for i, (_, _, pid, title, name) in enumerate(placed, start=1):
        lines.append(
            'INSERT INTO lessons (wp_id, title, sort, section) VALUES ('
            + ','.join(sql_str(v) for v in (pid, name, i, title)) + ');'
        )

    with open(out_path, 'w') as f:
        f.write('\n'.join(lines) + '\n')
    print('wrote', out_path, '-', len(placed), 'lessons,', sum(1 for x in placed if x[3] != REVIEW_SECTION), 'in a teaching section,', sum(1 for x in placed if x[3] == REVIEW_SECTION), 'in review')


if __name__ == '__main__':
    main()
