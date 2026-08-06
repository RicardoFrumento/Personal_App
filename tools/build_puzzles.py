#!/usr/bin/env python3
"""Build data/puzzles.json from the Lichess puzzle database.

This is a desktop-only build tool — it is never deployed with the app and
makes no promises about runtime behaviour. It is not imported by anything
else in the repo.

Source data: lichess_db_puzzle.csv.zst from https://database.lichess.org
(CC0). Download it yourself and pass its path (or a decompressed .csv) via
--input; this script does not fetch it.

Usage:
    python3 tools/build_puzzles.py --input /path/to/lichess_db_puzzle.csv.zst
    python3 tools/build_puzzles.py --input /path/to/lichess_db_puzzle.csv

CSV columns (Lichess format):
    PuzzleId, FEN, Moves, Rating, RatingDeviation, Popularity, NbPlays,
    Themes, GameUrl, OpeningTags, DailyDate

Filtering:
    - Rating 700-1900 inclusive
    - NbPlays >= 1000 (drops noisy, rarely-played puzzles)
    - Stratified sample across 100-rating buckets so every skill level in
      the band has roughly even coverage (the adaptive rating needs
      candidates everywhere, not just where the raw data is dense)
    - Additionally, up to --opening-cap puzzles whose OpeningTags match a
      fixed repertoire (Italian Game, French Defense Advance Variation,
      Anti-Sicilian systems) are folded in, tagged with an `opening` field.
      Only a minority of rows carry opening tags at all, so this set is
      allowed to come up short of the cap — it is never padded.

Both samples are drawn with reservoir sampling in a single streaming pass,
so the ~1GB decompressed CSV is never held in memory at once.
"""

import argparse
import csv
import io
import json
import os
import random
import subprocess
import sys

RATING_MIN = 700
RATING_MAX = 1900
BUCKET_SIZE = 100
NBPLAYS_MIN = 1000
N_BUCKETS = (RATING_MAX - RATING_MIN) // BUCKET_SIZE  # 12: 700-799 .. 1800-1899(+1900)

RANDOM_SEED = 42

# Repertoire matching against OpeningTags. Lichess opening tags are
# underscore-joined ECO-style names (e.g. "Sicilian_Defense_Alapin_Variation")
# and a puzzle can carry several space-separated tags. Matching is substring,
# case-insensitive.
#
# "Anti-Sicilian" is a category, not one line, so this is a curated allowlist
# of the well-known anti-Sicilian systems (avoiding 2.Nf3+3.d4 "open"
# Sicilian). It deliberately excludes open-Sicilian sub-variations like
# Najdorf, Dragon, Sveshnikov/Lasker-Pelikan, Taimanov, Kan, Scheveningen,
# Classical, Richter-Rauzer, Sozin, Velimirovic, Boleslavsky, Kalashnikov —
# those are main-line Sicilian, not anti-Sicilian. Adjust this list if your
# repertoire is narrower or wider than this reading of "anti-Sicilian".
ANTI_SICILIAN_KEYWORDS = [
    'sicilian_defense_alapin',
    'sicilian_defense_delayed_alapin',
    'sicilian_defense_closed',
    'sicilian_defense_grand_prix',
    'sicilian_defense_smith-morra',
    'sicilian_defense_wing_gambit',
    'sicilian_defense_moscow',
    'sicilian_defense_rossolimo',
    'nyezhmetdinov-rossolimo',
    'sicilian_defense_bowdler',
    'sicilian_defense_kopec',
    'sicilian_defense_chekhover',
    'sicilian_defense_mengarini',
    'sicilian_defense_mcdonnell',
]


def match_opening(opening_tags):
    if not opening_tags:
        return None
    tags = opening_tags.lower()
    if 'italian' in tags:
        return 'Italian Game'
    if 'french' in tags and 'advance' in tags:
        return 'French Defense: Advance Variation'
    for kw in ANTI_SICILIAN_KEYWORDS:
        if kw in tags:
            return 'Anti-Sicilian'
    return None


def bucket_index(rating):
    idx = (rating - RATING_MIN) // BUCKET_SIZE
    return min(idx, N_BUCKETS - 1)


def bucket_targets(sample_size):
    base, remainder = divmod(sample_size, N_BUCKETS)
    return [base + (1 if i < remainder else 0) for i in range(N_BUCKETS)]


def open_input(path):
    if path.endswith('.zst'):
        proc = subprocess.Popen(['zstd', '-dc', path], stdout=subprocess.PIPE)
        return io.TextIOWrapper(proc.stdout, encoding='utf-8', newline='')
    return open(path, 'r', encoding='utf-8', newline='')


def make_record(row):
    return {
        'id': row['PuzzleId'],
        'fen': row['FEN'],
        'moves': row['Moves'].strip(),
        'rating': int(row['Rating']),
        'themes': row['Themes'].split() if row['Themes'] else [],
        'opening': match_opening(row.get('OpeningTags', '')),
    }


def reservoir_add(reservoir, seen_count, target, record):
    """Algorithm R reservoir sampling. Returns the updated seen_count."""
    seen_count += 1
    if len(reservoir) < target:
        reservoir.append(record)
    else:
        j = random.randint(0, seen_count - 1)
        if j < target:
            reservoir[j] = record
    return seen_count


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--input', required=True, help='Path to lichess_db_puzzle.csv or .csv.zst')
    parser.add_argument('--output', default='data/puzzles.json')
    parser.add_argument('--sample-size', type=int, default=3000, help='Target size of the stratified base sample')
    parser.add_argument('--opening-cap', type=int, default=500, help='Max puzzles in the repertoire-tagged subset')
    args = parser.parse_args()

    random.seed(RANDOM_SEED)

    targets = bucket_targets(args.sample_size)
    buckets = [[] for _ in range(N_BUCKETS)]
    bucket_seen = [0] * N_BUCKETS
    opening_pool = []
    opening_seen = 0

    total_rows = 0
    qualifying_rows = 0

    with open_input(args.input) as f:
        reader = csv.DictReader(f)
        for row in reader:
            total_rows += 1
            try:
                rating = int(row['Rating'])
                nbplays = int(row['NbPlays'])
            except (KeyError, ValueError):
                continue
            if rating < RATING_MIN or rating > RATING_MAX:
                continue
            if nbplays < NBPLAYS_MIN:
                continue

            qualifying_rows += 1
            record = make_record(row)

            b = bucket_index(rating)
            bucket_seen[b] = reservoir_add(buckets[b], bucket_seen[b], targets[b], record)

            if record['opening'] is not None:
                opening_seen = reservoir_add(opening_pool, opening_seen, args.opening_cap, record)

    merged = {}
    for reservoir in buckets:
        for record in reservoir:
            merged[record['id']] = record
    for record in opening_pool:
        merged.setdefault(record['id'], record)

    puzzles = sorted(merged.values(), key=lambda r: (r['rating'], r['id']))

    os.makedirs(os.path.dirname(args.output) or '.', exist_ok=True)
    with open(args.output, 'w', encoding='utf-8') as f:
        json.dump(puzzles, f, separators=(',', ':'), ensure_ascii=False)

    size_bytes = os.path.getsize(args.output)

    print(f'Scanned {total_rows:,} rows, {qualifying_rows:,} qualified (rating {RATING_MIN}-{RATING_MAX}, NbPlays>={NBPLAYS_MIN}).')
    print('Bucket coverage (rating range: count/target):')
    for i in range(N_BUCKETS):
        lo = RATING_MIN + i * BUCKET_SIZE
        hi = RATING_MAX if i == N_BUCKETS - 1 else lo + BUCKET_SIZE - 1
        print(f'  {lo}-{hi}: {len(buckets[i])}/{targets[i]}')
    opening_counts = {}
    for record in puzzles:
        if record['opening']:
            opening_counts[record['opening']] = opening_counts.get(record['opening'], 0) + 1
    print(f'Opening-tagged puzzles included: {sum(opening_counts.values())} ({opening_counts})')
    print(f'Wrote {len(puzzles):,} puzzles to {args.output} ({size_bytes:,} bytes).')

    if size_bytes > 500_000:
        print(f'WARNING: output is {size_bytes:,} bytes, over the 500 KB target.', file=sys.stderr)


if __name__ == '__main__':
    main()
