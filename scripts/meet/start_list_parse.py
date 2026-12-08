"""Parse a Marudhu Athletics (Easyware) start list PDF into events / heats / entries.

Text comes from `pdftotext -layout`. One entry line looks like
    " 3     Shiv Raj Singh, .       255        B M S Institute of T        ___   _____________"
and relay lines have ".." for the name and the vendor's team number (100030) for the bib.
A long name can push the bib onto the next line, or glue it to the name (", .582").
"""
import re
import subprocess

EVENT_RE = re.compile(r'Event #\s*\d+\s+(MENS|WOMENS|MIXED)\s+(.+?)\s{2,}(FINAL|PRELIM|SEMI ?FINAL|SEMI)\s*$')
GROUP_RE = re.compile(r'^\s*(Heat|Flight)\s+(\d+)\s*$')
ENTRY_TAIL = re.compile(r'___\s+_+\s*$')

# Vendor event name -> our event code stem (gender suffix added)
EVENT_CODES = {
    '10000m Run': '10000M', '5000m Run': '5000M', '1500m Run': '1500M', '800m Run': '800M',
    '400m Run': '400M', '200m Run': '200M', '100m Run': '100M', '100m Dash': '100M',
    '110m Hurdles': '110H', '100m Hurdles': '100H', '400m Hurdles': '400H',
    '3000m Steeplechase': '3000SC', '4x100m Relay': '4X100M', '4x400m Relay': '4X400M',
    'High Jump': 'HJ', 'Pole Vault': 'PV', 'Long Jump': 'LJ', 'Triple Jump': 'TJ',
    '20Km Race Walk': '20KM-W', '21Km H.Marathon': 'HM',
    'Shot Put': 'SP', 'Discus Throw': 'DT', 'Hammer Throw': 'HT', 'Javelin Throw': 'JT',
}


def pdf_text(path):
    return subprocess.run(['pdftotext', '-layout', path, '-'], check=True, capture_output=True, text=True).stdout


def parse_entry(line):
    """'<order> <name...> <bib> <college> ___ ____' -> (order, name, bib, college) or None"""
    body = ENTRY_TAIL.sub('', line).rstrip()
    m = re.match(r'^\s*(\d+)\s+(.*)$', body)
    if not m:
        return None
    order = int(m.group(1))
    rest = m.group(2)
    # The college is the last column, after a run of 2+ spaces; the bib is the last number before it
    cm = re.match(r'^(.*?)(\d{2,6})\.?\s{2,}(\S.*)$', rest)
    if not cm:
        # No bib printed (Day 3: '6  ARVINDH C, .     RV College of Enging'): bib None, filled from the extras
        nm = re.match(r'^(.*?[A-Za-z].*?)[,\s.]*\s{2,}(\S.*)$', rest)
        if not nm:
            return None
        return order, nm.group(1).strip().rstrip('.,').strip(), None, nm.group(2).strip()
    name = cm.group(1).strip().rstrip('.,').strip()
    name = re.sub(r'[,\s.]+$', '', name)
    return order, name, int(cm.group(2)), cm.group(3).strip()


def parse(text):
    """-> list of {gender, title, code, round, groups: [{kind, number, entries: [(order, name, bib, college)]}]}"""
    events = []
    cur = None
    group = None
    pending = None  # a line that wrapped (no '___' tail yet)
    for raw in text.splitlines():
        line = raw.replace('\f', '')
        em = EVENT_RE.search(line)
        if em:
            gender, title, rnd = em.group(1), em.group(2).strip(), em.group(3)
            key = (gender, title, rnd)
            if cur is None or cur['key'] != key:
                stem = EVENT_CODES.get(title)
                code = f"{stem}-{ {'MENS': 'M', 'WOMENS': 'W', 'MIXED': 'MIX'}[gender] }" if stem else None
                cur = {'key': key, 'gender': gender, 'title': title, 'code': code, 'round': rnd, 'groups': []}
                events.append(cur)
                group = None
            pending = None
            continue
        if cur is None:
            continue
        gm = GROUP_RE.match(line)
        if gm:
            group = {'kind': gm.group(1), 'number': int(gm.group(2)), 'entries': []}
            cur['groups'].append(group)
            pending = None
            continue
        if 'continued...' in line:
            continue
        if ENTRY_TAIL.search(line):
            full = (pending + ' ' + line.strip()) if pending else line
            pending = None
            # A wrapped line: '6 MARIAM KEHKASHAN HUS,2496' + '. SJB Institute ... ___'
            full = re.sub(r'(\d{2,6})\s+\.\s+', r'\1   ', full)
            full = re.sub(r',\s*\.?(\d{2,6})', r', \1', full)
            ent = parse_entry(full)
            if ent is None:
                raise ValueError(f'Could not read start list line: {full!r}')
            if group is None:  # continued page of a heat
                raise ValueError(f'Entry outside a heat: {full!r}')
            group['entries'].append(ent)
            continue
        if re.match(r'^\s*\d+\s+\S', line) and group is not None:
            pending = line.rstrip()
    for ev in events:
        del ev['key']
    return events


if __name__ == '__main__':
    import sys, json
    evs = parse(pdf_text(sys.argv[1]))
    for e in evs:
        print(e['code'], e['title'], e['gender'], e['round'], [(g['kind'], g['number'], len(g['entries'])) for g in e['groups']])
    if len(sys.argv) > 2:
        print(json.dumps(evs, indent=1))
