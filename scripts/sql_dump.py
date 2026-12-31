#!/usr/bin/env python3
"""Tiny streaming reader for the Hostinger WordPress SQL dump (.sql.gz).

The dump writes INSERT statements with the VALUES on the following lines, e.g.:

    INSERT INTO `wp_users` VALUES
    ('1','admin',...),
    ('2','jeff',...);

`load_tables()` parses only the tables we ask for, so a 4.5 GB dump stays out of memory.
"""

import collections
import gzip
import re

LINE_RE = re.compile(r'^INSERT INTO `([^`]+)`(?: \(([^)]*)\))? VALUES\s*(.*)$')


def parse_values(s):
    """Yield rows (lists of string values) from a MySQL VALUES blob."""
    i, n = 0, len(s)
    row, val = [], None
    in_str = False
    while i < n:
        c = s[i]
        if in_str:
            if c == '\\':
                val.append(s[i + 1])
                i += 2
                continue
            if c == "'":
                in_str = False
                i += 1
                continue
            val.append(c)
            i += 1
            continue
        if c == "'":
            in_str = True
            val = []
            i += 1
            continue
        if c == '(':
            row = []
            val = None
            i += 1
            continue
        if c == ')':
            row.append(''.join(val) if isinstance(val, list) else val)
            yield row
            row, val = [], None
            i += 1
            continue
        if c == ',':
            row.append(''.join(val) if isinstance(val, list) else val)
            val = None
            i += 1
            continue
        if c in ' \n\r\t;':
            i += 1
            continue
        j = i
        while j < n and s[j] not in ",) \n\r\t;":
            j += 1
        tok = s[i:j]
        val = None if tok.upper() == 'NULL' else tok
        i = j


def load_tables(sql_path, targets):
    """Return {table: [row_dict, ...]} for the requested tables in the dump."""
    targets = set(targets)
    rows = collections.defaultdict(list)
    cols = {}
    cur_cols = None
    cur_table = None

    def consume(table, collist, values):
        if table not in targets:
            return
        colnames = [c.strip().strip('`') for c in collist.split(',')] if collist else cols.get(table, [])
        for r in parse_values(values):
            if len(r) == len(colnames):
                rows[table].append(dict(zip(colnames, r)))

    with gzip.open(sql_path, 'rt', encoding='utf8', errors='replace') as f:
        pending = None
        buf = ''
        for line in f:
            if pending is not None:
                buf += line
                if line.rstrip().endswith(';'):
                    consume(pending[0], pending[1], buf)
                    pending, buf = None, ''
                continue
            if line.startswith('CREATE TABLE `'):
                cur_table = line.split('`')[1]
                cur_cols = []
                cols[cur_table] = cur_cols
                continue
            if cur_cols is not None:
                m = re.match(r'\s+`([^`]+)`\s+', line)
                if m:
                    cur_cols.append(m.group(1))
                    continue
                if line.startswith(')'):
                    cur_cols = None
                    cur_table = None
                continue
            m = LINE_RE.match(line)
            if not m:
                continue
            table, collist, rest = m.group(1), m.group(2), m.group(3)
            if table not in targets:
                continue
            if rest.strip() == '':
                pending, buf = (table, collist), ''
            else:
                consume(table, collist, rest)
    return rows


def sql_str(value):
    """Quote a Python value as a SQLite literal."""
    if value is None:
        return 'NULL'
    if isinstance(value, bool):
        return '1' if value else '0'
    if isinstance(value, (int, float)):
        return str(value)
    return "'" + str(value).replace("'", "''") + "'"
