with open('SUBMISSION.md', 'r', encoding='utf-8') as f:
    content = f.read()

# The exact old string from the file
old = '- [ ] **User-DID onboarding live** (attempted 2026-12-18 — refused: wallet-only DID is not a\n      registered user):** once a verified-email T3N user DID exists, run `onboard_user.ts --live\n      --source tenant`, add its checks, regenerate `npm run traction`, update `proof/manifest.json`,\n      `JUDGE.md`, this file and `proof/judge_page.html`; re-run `./verify.sh`. Re-record the demo\n      only if it should show live rows.'

new = '- [ ] **User-DID onboarding live** (attempted 2026-12-18 — refused: wallet-only DID is not a registered user); a fresh wallet key authenticated (`did:t3n:4910afd3…d889`, balance 0) but `addOrganisationMember` returned `user_did … does not exist — can\'t attribute a non-user` (wallet-only DIDs have no verified-email user profile). A human member needs an email-OTP/OIDC (or claim-page) T3N account first; the org balance is 0 with no self-service org top-up (the tenant is funded so `--source tenant` can fund a member once one exists). Journal 1 failed / 0 funded; 0 credits moved.'

print(f'Old found: {old in content}')
print(f'Old length: {len(old)}')
print(f'Content length: {len(content)}')

if old in content:
    content = content.replace(old, new)
    with open('SUBMISSION.md', 'w', encoding='utf-8') as f:
        f.write(content)
    print('Replacement successful')
else:
    # Try finding with different em dash
    old2 = '- [ ] **User-DID onboarding live** (attempted 2026-12-18 — refused: wallet-only DID is not a\n      registered user):** once a verified-email T3N user DID exists, run `onboard_user.ts --live\n      --source tenant`, add its checks, regenerate `npm run traction`, update `proof/manifest.json`,\n      `JUDGE.md`, this file and `proof/judge_page.html`; re-run `./verify.sh`. Re-record the demo\n      only if it should show live rows.'
    print(f'Old2 found: {old2 in content}')
    if old2 in content:
        print('Old2 matches, doing replacement')
        content = content.replace(old2, new)
        with open('SUBMISSION.md', 'w', encoding='utf-8') as f:
            f.write(content)
        print('Replacement successful via old2')