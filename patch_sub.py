with open('SUBMISSION.md', 'r') as f:
    content = f.read()

old = """- [ ] **User-DID onboarding live** (attempted 2026-12-18 — refused: wallet-only DID is not a
      registered user):** once a verified-email T3N user DID exists, run `onboard_user.ts --live
      --source tenant`, add its checks, regenerate `npm run traction`, update `proof/manifest.json`,
      `JUDGE.md`, this file and `proof/judge_page.html`; re-run `./verify.sh`. Re-record the demo
      only if it should show live rows."""

new = """- [ ] **User-DID onboarding live** (attempted 2026-12-18 — refused: wallet-only DID is not a registered user); a fresh wallet key authenticated (`did:t3n:4910afd3…d889`, balance 0) but `addOrganisationMember` returned `user_did … does not exist — can't attribute a non-user` (wallet-only DIDs have no verified-email user profile). A human member needs an email-OTP/OIDC (or claim-page) T3N account first; the org balance is 0 with no self-service org top-up (the tenant is funded so `--source tenant` can fund a member once one exists). Journal 1 failed / 0 funded; 0 credits moved."""

if old in content:
    content = content.replace(old, new)
    with open('SUBMISSION.md', 'w') as f:
        f.write(content)
    print('Replacement successful')
else:
    print('Old string not found')
    # try to find it
    idx = content.find('User-DID onboarding live')
    if idx >= 0:
        print('Found at index', idx)
        print(content[idx-50:idx+500])