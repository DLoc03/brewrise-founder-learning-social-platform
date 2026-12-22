# Data Model and Domain Contracts

## Principles

- One global identity may hold several role capabilities.
- Role status, verification, milestones, and reputation stay separate per role.
- Organization data is tenant-scoped and fail-closed.
- Learning progress and project gates stay separate, connected through evidence.
- Badges display outcomes; evidence records the basis for those outcomes.
- Trust labels attach to evidence, not to a person as a single global mark.
- Reputation derives from recorded interactions per role, not from one purchasable score.
- Domain events and notifications persist in the database. Realtime transport only signals change.

## Identity and organizations

| Entity | Purpose |
| --- | --- |
| `users` | Global login identity, locale, and account status. |
| `user_profiles` | Public profile, headline, introduction, media, and per-section visibility. |
| `role_profiles` | Learner, Mentor, Instructor, or Investor capability with status, verification, current gate, and role-specific reputation inputs. |
| `organizations` | Training tenant, public profile, slug, and approval status. |
| `organization_members` | Relationship between a person and an organization, including Organization Admin, Instructor, or Learner context. |
| `platform_admins` | Platform-level administration capability, separate from organization administration. |
| `audit_logs` | Actor, acting context, action, subject, change summary, reason, and timestamp. |

A single `role` column on `users` is not used. Authorization derives from role profiles, organization membership, project membership, and the acting context. Ambiguous scope fails closed.

Mentor and Investor capabilities are platform-wide and require platform approval. Instructor affiliation is organization-scoped; one person may hold confirmed affiliations with several organizations. Learner capability is global, while enrollment and progress belong to a specific cohort.

## Learning

| Entity | Purpose |
| --- | --- |
| `learning_paths` | Organization-owned path, goal, and attainable gate. |
| `path_modules` | Ordered sections inside a learning path. |
| `lessons` | Ordered learning units inside a module. |
| `assignments` | Required work attached to a module or lesson. |
| `cohorts` | Dated run of a learning path with responsible instructors. |
| `enrollments` | Learner participation in a cohort and overall learning status. |
| `lesson_progress` | Completion state per learner and lesson. |
| `submissions` | Versioned assignment submissions and review status. |
| `instructor_reviews` | Instructor confirmation or revision request for a submission. |

Learning completion creates evidence. Learning completion alone does not open a project gate.

## Projects and gates

| Entity | Purpose |
| --- | --- |
| `projects` | Project profile, visibility, pitch status, optional organization link, and optional Brewbase workspace link. |
| `project_members` | Founding-team membership and project role. |
| `project_mentors` | Mentor invitation or assignment, scope, and period. |
| `project_feedback` | Mentor or Instructor feedback tied to a project version or evidence item. |
| `evidence_items` | Shared evidence record with source, trust label, confirmer, status, and timestamps. |
| `gate_definitions` | Stage-gate definition and unlock. |
| `gate_criteria` | Conditions required by a gate. |
| `gate_evaluations` | Evaluation result, evaluator, evidence set, and decision history. |
| `investor_connections` | Connection request between an Investor and a project. |
| `investment_commitments` | Two-sided commitment confirmation. No money movement is stored. |

Project ownership belongs to the founding team. One person may hold several projects, and each project keeps separate visibility, journey, evidence, and gates.

## Trust, profile, and connections

| Entity | Purpose |
| --- | --- |
| `badge_definitions` | Badge kind, criteria, issuer, validity, and revocation rules. |
| `badge_awards` | Recipient, issue date, status, expiry, and revocation history. |
| `badge_evidence` | Link between a badge award and supporting evidence. |
| `external_credentials` | External certificates and achievements, separate from platform badges. |
| `verification_cases` | Mentor, Investor, organization, or credential verification workflow. |
| `reviews` | Feedback opened only after a real interaction, with the relationship disclosed. |
| `connections` | Person-to-person connection request and status. |
| `follows` | One-way following of a person, organization, or project. |
| `journey_events` | Timeline events generated from recorded platform activity. |
| `notifications` | Persistent notification, event type, related subject, and read state. |
| `moderation_reports` | Report, handling state, and platform decision. |

Sensitive verification documents stay private. Public surfaces show the verification result and evidence provenance only.

## Domain contracts

- APIs return stable enum values and error codes; display text is localized by the client.
- Every tenant-owned record carries an organization scope, directly or through a verified parent.
- Cross-tenant reads require an explicit public-visibility rule or platform-admin context.
- Gate evaluation reads evidence and criteria; manual checkbox completion does not open a gate.
- Badge award creation requires linked evidence or a recorded system event.
- Investment commitment completion requires confirmation from both sides.
- Reviews require a completed or recorded interaction between reviewer and subject.
- Journey events are system-generated from domain activity.
- Audit records preserve the acting context when one person holds platform and organization roles.
- Notifications remain readable through the API with or without realtime delivery.
