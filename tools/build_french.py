#!/usr/bin/env python3
"""Build data/french.json from a Tatoeba sentence-pairs export plus a French
word-frequency list.

Desktop-only build tool — never deployed, not imported by the app.

Inputs (download these yourself; this script does not fetch anything):

- Tatoeba sentence pairs TSV, via the "Sentence pairs" custom export at
  https://tatoeba.org/en/downloads (French -> Portuguese). Tab-separated:
  fr_id, fr_text, pt_id, pt_text. CC BY 2.0 FR — attribute Tatoeba in the app.
  If this pair is thin (< ~5,000 usable rows after filtering), re-export
  French -> English instead and point --pairs at that file; the id/fr fields
  stay the same shape, only the second-language column's meaning changes.

- French word frequency list: fr_50k.txt from hermitdave/FrequencyWords
  (OpenSubtitles-derived), one "word count" pair per line, already sorted
  descending by frequency — line number is the rank we use.

Usage:
    python3 tools/build_french.py --pairs /path/to/pairs.tsv --freq /path/to/fr_50k.txt

Difficulty score: for each pair, split the French sentence into tokens,
split off elision prefixes (c'/l'/j'/d'/qu'/n'/s'/m'/t'/jusqu'/lorsqu'/
puisqu'/quoiqu') since the frequency list tokenizes those separately, look
up each token's rank, and take the *worst* (rarest) rank in the sentence.
Words absent from the frequency list get a rank worse than the rarest known
word, so sentences with proper nouns / rare vocabulary naturally sort to
the hard end rather than needing to be special-cased or dropped.
"""

import argparse
import csv
import json
import os
import sys

MIN_WORDS = 4
MAX_WORDS = 12
MIN_USABLE_PAIRS = 5000
SAMPLE_SIZE = 3000

PUNCT_STRIP = '.,;:!?"«»()[]{}—–…'
ELISION_PREFIXES = {
    'c', 'l', 'j', 'd', 'qu', 'n', 's', 'm', 't',
    "jusqu", "lorsqu", "puisqu", "quoiqu",
}


def word_count(fr_text):
    return len([w for w in fr_text.split() if w.strip(PUNCT_STRIP)])


def tokenize_for_rank(fr_text):
    tokens = []
    for raw in fr_text.split():
        w = raw.strip(PUNCT_STRIP).replace('’', "'")
        if not w:
            continue
        if "'" in w:
            prefix, _, rest = w.partition("'")
            if prefix.lower() in ELISION_PREFIXES and rest:
                tokens.append(prefix.lower() + "'")
                tokens.append(rest.lower())
                continue
        tokens.append(w.lower())
    return tokens


def load_frequency_ranks(path):
    ranks = {}
    with open(path, 'r', encoding='utf-8') as f:
        for i, line in enumerate(f, start=1):
            word = line.split(' ', 1)[0].strip()
            if word and word not in ranks:
                ranks[word] = i
    return ranks


def rarest_rank(tokens, freq_ranks, unknown_rank):
    worst = 0
    for t in tokens:
        r = freq_ranks.get(t, unknown_rank)
        if r > worst:
            worst = r
    return worst


def load_pairs(path):
    # utf-8-sig strips a leading BOM if present (Tatoeba's export has one).
    pairs = {}
    with open(path, 'r', encoding='utf-8-sig', newline='') as f:
        reader = csv.reader(f, delimiter='\t')
        for row in reader:
            if len(row) != 4:
                continue
            fr_id, fr_text, pt_id, pt_text = row
            if fr_id in pairs:
                continue  # keep first translation seen per unique French sentence
            pairs[fr_id] = (fr_text.strip(), pt_text.strip())
    return pairs


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--pairs', required=True, help='Path to the Tatoeba sentence-pairs TSV')
    parser.add_argument('--freq', required=True, help='Path to fr_50k.txt')
    parser.add_argument('--output', default='data/french.json')
    parser.add_argument('--sample-size', type=int, default=SAMPLE_SIZE)
    args = parser.parse_args()

    freq_ranks = load_frequency_ranks(args.freq)
    unknown_rank = len(freq_ranks) + 1

    raw_pairs = load_pairs(args.pairs)
    print(f'Loaded {len(raw_pairs):,} unique French sentences with a Portuguese translation.')

    length_filtered = [
        (fr_id, fr_text, pt_text)
        for fr_id, (fr_text, pt_text) in raw_pairs.items()
        if MIN_WORDS <= word_count(fr_text) <= MAX_WORDS
    ]
    print(f'{len(length_filtered):,} pairs have a {MIN_WORDS}-{MAX_WORDS} word French sentence.')

    if len(length_filtered) < MIN_USABLE_PAIRS:
        print(
            f'\nOnly {len(length_filtered):,} usable pairs — below the {MIN_USABLE_PAIRS:,} '
            'threshold. Stopping without writing output. Consider re-exporting '
            'French -> English (much larger on Tatoeba) and re-running with '
            '--pairs pointed at that file.',
            file=sys.stderr,
        )
        sys.exit(1)

    scored = []
    for fr_id, fr_text, pt_text in length_filtered:
        tokens = tokenize_for_rank(fr_text)
        rank = rarest_rank(tokens, freq_ranks, unknown_rank)
        scored.append({'id': fr_id, 'fr': fr_text, 'pt': pt_text, 'rank': rank})

    scored.sort(key=lambda r: (r['rank'], r['id']))
    selected = scored[: args.sample_size]

    os.makedirs(os.path.dirname(args.output) or '.', exist_ok=True)
    with open(args.output, 'w', encoding='utf-8') as f:
        json.dump(selected, f, separators=(',', ':'), ensure_ascii=False)

    size_bytes = os.path.getsize(args.output)
    ranks = [r['rank'] for r in selected]
    print(f'\nSelected {len(selected):,} pairs, difficulty rank {min(ranks)}-{max(ranks)} (of {len(freq_ranks):,} known words).')
    print(f'Wrote {args.output} ({size_bytes:,} bytes).')
    if size_bytes > 500_000:
        print(f'WARNING: output is {size_bytes:,} bytes, over the 500 KB target.', file=sys.stderr)


if __name__ == '__main__':
    main()
