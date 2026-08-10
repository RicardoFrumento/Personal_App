#!/usr/bin/env python3
"""Build data/lang/<lang>.json from a Tatoeba sentence-pairs export plus a
word-frequency list for that language. Generalized from build_french.py to
support any target language pivoting through Portuguese.

Desktop-only build tool — never deployed, not imported by the app.

Inputs (download these yourself; this script does not fetch anything):

- Tatoeba sentence pairs TSV, via the "Sentence pairs" custom export at
  https://tatoeba.org/en/downloads (target language -> Portuguese).
  Tab-separated: id, text, trans_id, trans_text. CC BY 2.0 FR — attribute
  Tatoeba in the app. If a pair is thin (< ~5,000 usable rows after
  filtering), pick a larger target language instead.

- Word frequency list for the target language: <lang>_50k.txt from
  hermitdave/FrequencyWords (OpenSubtitles-derived), one "word count" pair
  per line, already sorted descending by frequency — line number is rank.

Usage:
    python3 tools/build_lang.py --lang fr --pairs /path/to/fr-pt.tsv --freq /path/to/fr_50k.txt
    python3 tools/build_lang.py --lang en --pairs /path/to/en-pt.tsv --freq /path/to/en_50k.txt

Difficulty score: for each pair, tokenize the target-language sentence,
splitting off contractions the way that language's frequency list itself
tokenizes them (see LANG_CONFIG below — French splits elision *prefixes*
like c'/qu', English splits contraction *suffixes* like 's/'t), look up
each token's rank, and take the *worst* (rarest) rank in the sentence.
Words absent from the frequency list get a rank worse than the rarest known
word, so sentences with proper nouns / rare vocabulary naturally sort to
the hard end rather than needing to be special-cased or dropped.

Output schema is identical across languages: {id, <lang>, pt, rank}.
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

# elision_side: where the contraction fragment attaches in this language's
# tokenization. elision_set: the fragments (lowercase, without the
# apostrophe) that get split off when adjacent to a word.
LANG_CONFIG = {
    'fr': {
        'elision_side': 'prefix',
        'elision_set': {
            'c', 'l', 'j', 'd', 'qu', 'n', 's', 'm', 't',
            'jusqu', 'lorsqu', 'puisqu', 'quoiqu',
        },
    },
    'en': {
        'elision_side': 'suffix',
        'elision_set': {'s', 't', 'm', 're', 'll', 've', 'd'},
    },
}


def word_count(text):
    return len([w for w in text.split() if w.strip(PUNCT_STRIP)])


def tokenize_for_rank(text, lang):
    config = LANG_CONFIG.get(lang, {})
    side = config.get('elision_side')
    elision_set = config.get('elision_set', set())

    tokens = []
    for raw in text.split():
        w = raw.strip(PUNCT_STRIP).replace('’', "'")
        if not w:
            continue
        if side and "'" in w:
            if side == 'prefix':
                prefix, _, rest = w.partition("'")
                if prefix.lower() in elision_set and rest:
                    tokens.append(prefix.lower() + "'")
                    tokens.append(rest.lower())
                    continue
            elif side == 'suffix':
                base, _, suffix = w.rpartition("'")
                if suffix.lower() in elision_set and base:
                    tokens.append(base.lower())
                    tokens.append("'" + suffix.lower())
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
            target_id, target_text, _pivot_id, pivot_text = row
            if target_id in pairs:
                continue  # keep first translation seen per unique sentence
            pairs[target_id] = (target_text.strip(), pivot_text.strip())
    return pairs


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--lang', required=True, choices=sorted(LANG_CONFIG), help='Target language code')
    parser.add_argument('--pairs', required=True, help='Path to the Tatoeba sentence-pairs TSV')
    parser.add_argument('--freq', required=True, help='Path to <lang>_50k.txt')
    parser.add_argument('--output', default=None, help='Defaults to data/lang/<lang>.json')
    parser.add_argument('--sample-size', type=int, default=SAMPLE_SIZE)
    args = parser.parse_args()
    output = args.output or f'data/lang/{args.lang}.json'

    freq_ranks = load_frequency_ranks(args.freq)
    unknown_rank = len(freq_ranks) + 1

    raw_pairs = load_pairs(args.pairs)
    print(f'Loaded {len(raw_pairs):,} unique {args.lang} sentences with a Portuguese translation.')

    length_filtered = [
        (sid, text, pt_text)
        for sid, (text, pt_text) in raw_pairs.items()
        if MIN_WORDS <= word_count(text) <= MAX_WORDS
    ]
    print(f'{len(length_filtered):,} pairs have a {MIN_WORDS}-{MAX_WORDS} word {args.lang} sentence.')

    if len(length_filtered) < MIN_USABLE_PAIRS:
        print(
            f'\nOnly {len(length_filtered):,} usable pairs — below the {MIN_USABLE_PAIRS:,} '
            'threshold. Stopping without writing output. Pick a larger target language.',
            file=sys.stderr,
        )
        sys.exit(1)

    scored = []
    for sid, text, pt_text in length_filtered:
        tokens = tokenize_for_rank(text, args.lang)
        rank = rarest_rank(tokens, freq_ranks, unknown_rank)
        scored.append({'id': sid, args.lang: text, 'pt': pt_text, 'rank': rank})

    scored.sort(key=lambda r: (r['rank'], r['id']))
    selected = scored[: args.sample_size]

    os.makedirs(os.path.dirname(output) or '.', exist_ok=True)
    with open(output, 'w', encoding='utf-8') as f:
        json.dump(selected, f, separators=(',', ':'), ensure_ascii=False)

    size_bytes = os.path.getsize(output)
    ranks = [r['rank'] for r in selected]
    print(f'\nSelected {len(selected):,} pairs, difficulty rank {min(ranks)}-{max(ranks)} (of {len(freq_ranks):,} known words).')
    print(f'Wrote {output} ({size_bytes:,} bytes).')
    if size_bytes > 500_000:
        print(f'WARNING: output is {size_bytes:,} bytes, over the 500 KB target.', file=sys.stderr)


if __name__ == '__main__':
    main()
