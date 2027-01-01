#!/usr/bin/env python3
"""Write db/lessons.sql (course outline) from the Hostinger WordPress dump.

Takes the 59 published MPCS lessons and puts them in course order using the
old section order and lesson order. Lessons that the old site left without a
section are placed in the right section by UNSECTIONED_HOME below.

Lesson titles are not personal data, so db/lessons.sql is committed.

Usage: python3 scripts/export_lessons.py <dump.sql.gz> [out.sql]
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sql_dump import load_tables, sql_str  # noqa: E402

DEFAULT_OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'db', 'lessons.sql')

# Course order of the sections (the 11 old WordPress sections, then the review section).
REVIEW_SECTION = 'Lesson 12 - Review & Practice'
SECTION_ORDER = [
    'Lesson 1 - Alphabet',
    'Lesson 2 - Short Vowels',
    'Lesson 3 - Short & Long Vowels',
    'Lesson 4 - Long Vowel Teams',
    'Lesson 5 - Consonant Blends',
    'Lesson 6 - Consonant Digraphs',
    'Lesson 7 - 3-Letter Blends',
    'Lesson 8 - Silent Letter Groups',
    'Lesson 9 - Vowel Combinations',
    'Lesson 10 - Consonant -Ie Endings',
    'Lesson 11 - Suffixes & Word Endings',
    REVIEW_SECTION,
]

# The old site gave these 20 lessons no section. Key = WordPress lesson ID.
# Value = (section title, order inside that section). Half numbers place a
# lesson between two old entries. Keep in sync with db/migrations/004-lesson-sections.sql.
UNSECTIONED_HOME = {
    # Alphabet: Letter C Soft sits with Soft C, before Letter G Soft.
    1187: ('Lesson 1 - Alphabet', 26.5),
    # Lesson 5 blends: blend families, S blends, then final blends.
    1164: ('Lesson 5 - Consonant Blends', 2),   # The L & W Blend Families
    1165: ('Lesson 5 - Consonant Blends', 3),   # The R Blend Family
    1237: ('Lesson 5 - Consonant Blends', 4),   # The S Blend Family
    1249: ('Lesson 5 - Consonant Blends', 5),   # Sc, Sk, Sl, Sm
    1169: ('Lesson 5 - Consonant Blends', 6),   # Final L Blends
    1171: ('Lesson 5 - Consonant Blends', 7),   # Final M & N Blends
    1239: ('Lesson 5 - Consonant Blends', 8),   # Final T Blends
    # Lesson 6 digraphs: ch, sh, th, wh, ph, gh, then the extra digraph review.
    1178: ('Lesson 6 - Consonant Digraphs', 1),  # Ch
    1180: ('Lesson 6 - Consonant Digraphs', 2),  # Ch, Sh, Th, Wh
    1245: ('Lesson 6 - Consonant Digraphs', 3),  # Sh
    1241: ('Lesson 6 - Consonant Digraphs', 4),  # Th
    1255: ('Lesson 6 - Consonant Digraphs', 5),  # Wh
    1251: ('Lesson 6 - Consonant Digraphs', 6),  # Ph
    1182: ('Lesson 6 - Consonant Digraphs', 7),  # Gh
    1522: ('Lesson 6 - Consonant Digraphs', 8),  # Consonant Digraphs (extra copy)
    # Lesson 11 word endings.
    1233: ('Lesson 11 - Suffixes & Word Endings', 1),  # Ing, Ang, Ung, Ong
    # Review section: old video and test items. The site hides these three.
    1185: (REVIEW_SECTION, 1),  # Sample Vid
    1567: (REVIEW_SECTION, 2),  # Vimeo
    1568: (REVIEW_SECTION, 3),  # Test JJ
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

    sections = {s['id']: {'title': s.get('title') or '', 'order': num(s.get('section_order'))} for s in rows['wp_mpcs_sections']}

    meta = {}
    for m in rows['wp_postmeta']:
        if m.get('meta_key') in ('_mpcs_lesson_section_id', '_mpcs_lesson_lesson_order'):
            meta.setdefault(m['post_id'], {})[m['meta_key']] = m.get('meta_value')

    lessons = [p for p in rows['wp_posts'] if p.get('post_type') == 'mpcs-lesson' and p.get('post_status') == 'publish']
    if len(lessons) != 59:
        sys.exit(f'expected 59 published lessons, found {len(lessons)}')

    placed = []
    for p in lessons:
        pid = int(p['ID'])
        m = meta.get(p['ID'], {})
        if pid in UNSECTIONED_HOME:
            title, local = UNSECTIONED_HOME[pid]
        else:
            sec = sections.get(m.get('_mpcs_lesson_section_id') or '')
            if sec is None:
                sys.exit(f'lesson {pid} {p.get("post_title")!r} has no section and no home in UNSECTIONED_HOME')
            title, local = sec['title'], num(m.get('_mpcs_lesson_lesson_order'))
        if title not in SECTION_ORDER:
            sys.exit(f'lesson {pid} has unknown section {title!r}')
        placed.append((SECTION_ORDER.index(title), local, p.get('post_date') or '', pid, title, (p.get('post_title') or '').strip()))

    placed.sort()
    missing = [pid for pid in UNSECTIONED_HOME if pid not in {x[3] for x in placed}]
    if missing:
        sys.exit(f'UNSECTIONED_HOME lists lessons that are not published: {missing}')

    lines = ['-- SenseAble course outline from the old WordPress site (MPCS lessons).',
             '-- Generated by scripts/export_lessons.py',
             '-- Re-run it to rebuild this file; do not hand edit the order.',
             '', 'DELETE FROM lessons;']
    for i, (_, _, _, pid, title, name) in enumerate(placed, start=1):
        lines.append(
            'INSERT INTO lessons (wp_id, title, sort, section) VALUES ('
            + ','.join(sql_str(v) for v in (pid, name, i, title)) + ');'
        )

    with open(out_path, 'w') as f:
        f.write('\n'.join(lines) + '\n')
    print('wrote', out_path, '-', len(placed), 'lessons,', sum(1 for x in placed if x[4] != REVIEW_SECTION), 'in a teaching section,', sum(1 for x in placed if x[4] == REVIEW_SECTION), 'in review')


if __name__ == '__main__':
    main()
