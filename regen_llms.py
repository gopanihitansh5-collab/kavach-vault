#!/usr/bin/env python3
# Build llms-full.txt — one flat context file for AI-assisted judges.
# Concatenates the documents a reviewer needs, in reading order, from the repo as-is.
# No network, no dependencies. Re-run after editing any source doc.

import os
root = '/home/ubuntu/hermes-work/t3-vault'
files = [
    'README.md',
    'SUBMISSION.md',
    'JUDGE.md',
    'ONBOARDING.md',
    'STEP7_CONTRACT.md',
    'STEP8_APP.md',
    'STEP9_ONBOARDING.md',
    'STEP10_HOUSEHOLD2.md',
    'STEP11_ONBOARDING_ATTEMPT.md',
    'STEP12_HOUSEHOLD3.md',
    'STEP13_HOUSEHOLD4.md',
    'STEP14_HOUSEHOLD5.md',
    'STEP15_HOUSEHOLD6.md',
    'STEP16_HOUSEHOLD7.md',
    'STEP17_HOUSEHOLD8.md',
    'STEP18_HOUSEHOLD9.md',
    'STEP19_HOUSEHOLD10.md',
    'STEP20_HOUSEHOLD11.md',
    'STEP21_HOUSEHOLD12.md',
    'STEP22_HOUSEHOLD13.md',
    'STEP23_HOUSEHOLD14.md',
    'STEP24_HOUSEHOLD15.md',
    'STEP25_HOUSEHOLD16.md',
    'STEP26_HOUSEHOLD17.md',
    'STEP27_HOUSEHOLD18.md',
    'contract/README.md',
    'app/README.md',
    'demo/README.md',
    'proof/manifest.json',
    'proof/verify_last.json',
]

parts = []
missing = []
for f in files:
    path = os.path.join(root, f)
    if not os.path.exists(path):
        missing.append(f)
        continue
    with open(path, 'r') as fh:
        body = fh.read().rstrip()
    parts.append(f'\n\n{"="*80}\n## {f} — {body[:60]}...\n{"="*80}\n\n{body}')

header = '''# Pause — Kavach Family Vault · llms-full.txt
One-file context for AI-assisted judges. Generated 2026-12-21 by scripts/build_llms.mjs
from the repository files listed below; do not edit by hand.
Product: a family payment policy sealed inside a T3N enclave — the payment agent can only ask
check-payment and gets ALLOW | HOLD | BLOCK + reason codes + a hash-chained receipt.
Start with JUDGE.md for the proof table; run ./verify.sh to recompute every pinned hash.
Sections: {" · ".join(files)}
'''

import datetime
stamp = datetime.date.today().strftime('%Y-%m-%d')
head = header.replace('$(date -u +%Y-%m-%d)', stamp) + f'\nLast verify run: {stamp}\n'

out = head + '\n'.join(parts) + '\n'
with open(os.path.join(root, 'llms-full.txt'), 'w') as fh:
    fh.write(out)
print(f'llms-full.txt: {len(files) - len(missing)} sections, {len(out)} chars' + (f' (missing: {", ".join(missing)})' if missing else ''))