# Slice 1 Total Acceptance Checklist

Acceptance runs on the task branch. Merge happens only after every section passes.

## Setup

```bash
docker compose up -d --build
docker compose exec api php artisan migrate --seed
```

- Platform: http://localhost:3003/vi
- Administration workspace: http://localhost:3004/vi
- Every sample account uses the password `password`.

| Role | Account |
| --- | --- |
| Platform Admin | platform@brewrise.test |
| Organization Admin | org-admin@brewrise.test |
| Instructor (two organizations) | instructor@brewrise.test |
| Learner | learner@brewrise.test |
| Second Learner | learner2@brewrise.test |
| Mentor | mentor@brewrise.test |
| Investor | investor@brewrise.test |
| Second Investor | investor2@brewrise.test |
| Founder-ready sample founder | founder-ready@brewrise.test |
| Second Organization Admin | org2-admin@brewrise.test |
| Mentor Applicant (pending) | mentor-applicant@brewrise.test |
| Investor Applicant (pending) | investor-applicant@brewrise.test |
| Pending Organization Admin | harbor-admin@brewrise.test |

## Clean-data loop first

Run this section before edge cases, on freshly seeded data.

### Learner

- [ ] Sign in as learner@brewrise.test. Where: Learning hub. Expected: Founder Cohort 01 / Founder Foundations, progress and next lesson shown, static titles paint immediately, skeleton only in data regions.
- [ ] Complete remaining lessons. Expected: progress reaches 100 percent for lessons, path completion recorded as evidence.
- [ ] Submit each assignment. Expected: submission versions recorded, status pending review.

### Instructor

- [ ] Sign in as instructor@brewrise.test, switch role. Where: avatar dropdown. Expected: Instructor shows an organization count; selecting it opens the organization picker directly with no intermediate page flash.
- [ ] Pick Anchor Learning Center. Expected: acting context is Instructor in that organization.
- [ ] Open the review queue and approve the learner submissions. Expected: assignment evidence confirmed by a related party.

### Learner project and Founder-ready gate

- [ ] Sign in as learner@brewrise.test. Where: Projects & Pitch, Cafe Queue. Expected: gate checklist shows exactly which of the five criteria are missing, each with a next action; the gate does not open on self-declared evidence alone.
- [ ] Complete the project profile: problem, target customer, solution, business model, funding need. Expected: profile criterion turns satisfied.
- [ ] Add problem evidence. Expected: trust label reads self-declared until confirmed.

### Mentor

- [ ] Sign in as mentor@brewrise.test. Where: invited projects. Expected: Cafe Queue is listed.
- [ ] Confirm the problem evidence and confirm pitch readiness, or request a specific revision. Expected: evidence label becomes confirmed by a related party; an open mandatory revision keeps the gate closed until closed.

### Founder-ready

- [ ] Sign in as learner@brewrise.test. Where: Cafe Queue. Expected: all five criteria satisfied, gate opens, project stage becomes Founder-ready, gate history records the evaluation.
- [ ] Open the public profile from the avatar menu. Expected: Founder-ready badge under Brewrise achievements, badge detail shows evidence provenance, journey timeline includes path completion and gate events, edit button visible only to the owner.

### Investor

- [ ] Sign in as investor2@brewrise.test. Where: Projects & Pitch investor discovery. Expected: Founder-ready public projects are visible; building or private projects are not.
- [ ] Request a connection to Cafe Queue. Expected: request pending; proposing commitment terms before acceptance is blocked.
- [ ] Sign in as learner@brewrise.test and accept the connection. Expected: connection accepted, both sides notified.
- [ ] As investor, propose commitment terms and confirm. Expected: commitment shows investor-confirmed, awaiting founder; project is not funded yet.
- [ ] As learner, confirm the same commitment. Expected: commitment confirmed on both sides, project stage becomes funded, funded badge and journey entry appear on the founder profile, investor portfolio lists the project.
- [ ] Note: Brewrise records the commitment and holds no money; the amount does not change badges, gates, or reputation.

### Administration workspace

- [ ] Open http://localhost:3004/vi and sign in as platform@brewrise.test. Expected: first load renders without an error-then-reload; overview shows pending counts.
- [ ] Approve one pending Mentor or Investor request with a reason; try submitting without a reason first. Expected: empty reason is blocked; the decision cannot be made twice.
- [ ] Open the audit log. Expected: the decision appears with actor, acting context, action, subject, reason, and time; commitment and gate events from the loop are also recorded.
- [ ] Sign in as org-admin@brewrise.test in the workspace. Expected: only the administered organization and its tenant-scoped audit entries; no platform approval queue, no global Mentor or Investor granting.

## Edge cases after the clean loop

- [ ] Guest profile gating: sign out and open a founder profile URL. Expected: name, headline, and avatar preview with a sign-in prompt; achievements, projects, journey, and organizations are not in the response.
- [ ] Second account: sign in as learner2@brewrise.test and open the founder profile. Expected: full profile visible, no edit controls anywhere.
- [ ] Private profile: set a profile to private as its owner, sign out, reopen. Expected: not viewable and existence is not revealed.
- [ ] Tenant isolation: sign in as org2-admin@brewrise.test. Expected: second organization data only; first-organization cohorts, members, and audit entries are unreachable, including by direct URL or API.
- [ ] Cross-tenant learning: an instructor of one organization cannot review submissions from the other organization.
- [ ] Self-investment: a founder cannot invest in a project of the founding team.
- [ ] Gate regression: open a mandatory revision on a Founder-ready project. Expected: gate closes back to building until the revision is closed and criteria hold again.
- [ ] Session persistence: hard-reload the platform and rebuild containers. Expected: avatar stays in place with no flicker, session survives the rebuild after one sign-in.
- [ ] Mobile: 375px and 320px widths. Expected: no horizontal overflow, bottom app bar visible, role picker page opens from the menu, multi-organization roles open the organization picker directly.
- [ ] Language: switch EN and VI in the avatar dropdown. Expected: interface text, gate labels, and trust labels localize; no raw enum keys anywhere.

## Sign-off

- [ ] Every clean-data step passes in order.
- [ ] Every edge case passes.
- [ ] Defects found are recorded with account, page, action, expected result, and actual result before merge.
