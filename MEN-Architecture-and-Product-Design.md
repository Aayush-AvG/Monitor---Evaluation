# MEN --- Master Product, Functional & Technical Architecture

**Document type:** Canonical product and engineering reference\
**Status:** Living design specification --- decisions agreed so far;
unresolved items are explicitly marked\
**Product:** MEN (Monitoring, Evaluation and performance platform)\
**Primary operating context:** One organization, operating primarily in
Nepal\
**Current application:** Next.js App Router, TypeScript, PostgreSQL,
Prisma, Better Auth\
**Last consolidated:** 15 December 2026

> This document is the continuity source for future product design and
> implementation. It records the intended system, agreed workflows,
> technical principles, and the state visible in the supplied
> application archive. It is not a claim that every described feature
> has already been implemented.

------------------------------------------------------------------------

# 1. Purpose and product vision

MEN is an organizational management, monitoring, evaluation and learning
platform. It connects organizational strategy to funded projects,
delivery activities, staff contributions, measured results, evidence,
review and management decisions.

MEN must be more than a task tracker, attendance tool or collection of
CRUD screens. Its purpose is to help an organization answer:

-   What priorities and outputs are we working toward?
-   Which projects contribute to each output?
-   What activities are being delivered, where and by whom?
-   What did staff actually do and contribute?
-   What results have been measured against baselines and targets?
-   What evidence supports each reported result?
-   What has been reviewed, verified, returned or rejected?
-   Where are delays, risks, coverage gaps or performance concerns
    emerging?
-   What decisions or actions are needed next?

## 1.1 Core traceability

The central relationship is:

**Organization Priority → Output → Project → Activity → Staff
contribution → Measurement → Evidence → Review/Verification → Reporting
and decisions**

Indicators connect the strategy and delivery layers to measured results.
A project may contribute to an output and its indicators; activities
under that project deliver work that may support one or more outputs or
indicators.

This is a traceability model, not a requirement that every record must
have a simplistic one-to-one relationship. The data model must support
real organizational relationships without losing the ability to trace a
reported result back to its source.

## 1.2 Product principles

1.  **Single-organization system.** MEN is for one organization, not a
    multi-tenant SaaS product. Do not introduce tenant switching or
    multiple organization memberships as a default architecture.
2.  **Strategy-to-evidence traceability.** Delivery records,
    measurements and evidence should connect to intended results.
3.  **Contextual roles.** A person's authority depends on the scope in
    which they are assigned. A person may be a Lead for one Output and
    an Employee for another.
4.  **Server-enforced permissions.** Frontend visibility is never the
    security boundary.
5.  **Accountability without impersonation.** A senior person may make
    an authorized change on behalf of a junior colleague, but the system
    must preserve both the record owner and the actual actor.
6.  **Reported is not verified.** Submission does not equal approval,
    verification or official completion.
7.  **Offline-capable from the beginning.** Field work must remain
    usable during poor or absent connectivity.
8.  **No silent data loss.** Preserve revisions, audit history and
    conflict information.
9.  **Data minimization.** Collect personal and participant data only
    when necessary for a defined purpose.
10. **Human accountability.** AI may assist analysis and drafting, but
    must not silently change official data, approve evidence, verify
    measurements or alter permissions.
11. **Operational usefulness.** Do not force complex indicators, charts
    or approval steps where a clear status or number is enough.
12. **Build in coherent batches.** Implement complete, testable slices
    of functionality rather than disconnected files or premature
    modules.

------------------------------------------------------------------------

# 2. Organization, accounts and authority

## 2.1 Organization model

MEN supports one organization. Organization-wide administration belongs
to the Admin role. The organization may have departments, teams,
projects and multiple geographic areas, but these do not create separate
tenants.

The organization should have configurable settings such as: -
Organization name and identity. - Time zone (current project default:
`Asia/Kathmandu`). - Fiscal year and reporting calendar. - Currency. -
Attendance and work-log policy. - Default reporting periods. - Approval
workflow defaults. - Enabled modules and feature settings. - Data
retention and privacy rules.

## 2.2 Account lifecycle

New registrations are not automatically authorized to enter
organizational workspaces.

Expected lifecycle: 1. A person registers. 2. The account and onboarding
application remain pending. 3. An authorized Admin reviews the request.
4. Admin approves or declines, with a decision note where appropriate.
5. An approved and active account can access protected organizational
data. 6. Restrictions, suspension, employment status and offboarding can
limit or end access according to policy.

The system already contains onboarding application, appeal, account
restriction and employment lifecycle concepts in the supplied schema.
These are account/governance concerns and must not be confused with
project membership.

## 2.3 Initial administrator

The organization has a preloaded initial Admin account. It is the
initial authority for the local organization and is not an ordinary
registration application. Future changes must not accidentally
downgrade, decline or remove this bootstrap authority.

Bootstrap logic must be safe to rerun and must not create duplicate
organization or administrator records.

## 2.4 Roles are contextual, not global identity labels

The core working roles are:

-   **Admin:** organization-wide authority.
-   **Lead:** authority only within the Outputs to which the person is
    explicitly assigned as a Lead, including the Projects and Activities
    governed by those Outputs.
-   **Employee:** performs assigned work and submits updates within
    authorized scope.

A person may be: - Lead on Output A. - Employee on Output B. - An
ordinary employee on a project where they have no Lead assignment.

Do not store a single global `isLead` flag and use it to grant broad
access.

### Important design refinement

The current application schema includes `ProjectMember` with a
`ProjectRole` (`LEAD` / `EMPLOYEE`). The intended refined authority
model is **Output-level assignment**, with multiple Leads and Employees
assignable to an Output. Leads assigned to an Output manage the Projects
and Activities under that Output, within granted permissions.

The eventual design may retain project membership as a participation or
exception layer, but project-level role must not accidentally override
the agreed Output-scoped authority model. A person can have different
roles across Outputs. Any project-specific exception must be explicit,
scoped, auditable and subordinate to the organization-wide Admin
authority.

## 2.5 Output assignment model

An Output should support: - Multiple assigned Leads. - Multiple assigned
Employees. - Assignment start and end dates where needed. -
Active/inactive status. - Assigning Admin and timestamp. - Optional
scope-specific permission overrides. - History of assignment changes.

The same user can hold more than one assignment and role across
different Outputs. A Lead's authority is inherited only into the
Projects and Activities belonging to the Output(s) where that Lead
assignment is active.

When a Project is linked to an Output, the system must know which Output
governs the Project. If multi-output projects are introduced later, the
authority and reporting rules must be made explicit rather than
inferred.

## 2.6 Permission engine

Authorization must be centralized in server-side domain/service logic
and reused by every route and action.

Every protected operation should consider: - Account
active/restricted/suspended status. - Organization membership and Admin
authority. - Active Output assignment. - Project scope and any explicit
project membership. - Role permission. - User-specific or
assignment-specific overrides. - Record ownership. - Record status and
workflow stage. - Explicit denials. - Whether the requested action is
allowed on behalf of another user.

Explicit denials and account restrictions take precedence over ordinary
grants.

Example permission keys: - `strategy.view`, `strategy.manage` -
`output.view`, `output.manage`, `output.assignments.manage` -
`project.view`, `project.create`, `project.edit`, `project.archive` -
`activity.view`, `activity.create`, `activity.assign` -
`activity.update.own`, `activity.update.team`, `activity.review` -
`activity.complete.submit`, `activity.complete.approve`,
`activity.complete.finalize` - `attendance.view.own`,
`attendance.view.team`, `attendance.modify` - `worklog.submit.own`,
`worklog.edit.own`, `worklog.edit.team`, `worklog.review` -
`participant.view`, `participant.manage`, `attendance.register` -
`indicator.view`, `indicator.manage`, `measurement.submit` -
`measurement.review`, `measurement.verify` - `evidence.upload`,
`evidence.view`, `evidence.review`, `evidence.verify` - `reports.view`,
`reports.export` - `risk.manage`, `budget.view`, `budget.manage` -
`audit.view`, `permissions.manage`, `account.restrict`

Never rely on hiding a button or menu item as the security boundary.
Every API mutation, export, search result, file access and offline sync
operation must enforce the same scope rules.

------------------------------------------------------------------------

# 3. Strategy and results framework

## 3.1 Hierarchy

The core planning hierarchy is:

**Organization Priority → Output → Project → Activity**

Indicators are attached to the relevant result level and provide the
measurement definitions used to assess progress. A Project contributes
to its parent Output. Activities belong to Projects and may be linked to
relevant Outputs and Indicators.

The system must preserve links between: - Priority and Output. - Output
and Indicator. - Output and Project. - Project and Activity. - Activity
and assigned staff. - Activity and operational updates. - Activity,
Project, Output and Indicator measurements. - Measurements and
evidence. - Reviews, verification actions and final reports.

## 3.2 Priorities

An Organization Priority expresses a high-level strategic direction or
intended change.

Expected fields: - Title. - Description/context. - Status. - Start and
end dates. - Strategic owner where needed. - Created by and
timestamps. - Archive state.

A Priority contains one or more Outputs. The system should show whether
its Outputs have projects, indicators and evidence of progress.

## 3.3 Outputs

An Output describes a deliverable or result area that contributes to a
Priority.

Expected fields: - Parent Priority. - Title and description. - Status
and date range. - Assigned Leads and Employees. - Linked indicators. -
Contributing Projects. - Created/updated actor and timestamps. - Archive
state.

Output-level assignment is the central responsibility model for Leads
and Employees.

## 3.4 Projects

A Project is an organized intervention contributing to an Output.
Expected fields include: - Project name and unique project code. -
Parent Output. - Objectives and description. - Start/end dates. -
Status. - Project Lead/contact as a descriptive field if useful, without
replacing scoped assignments. - Assigned team and membership history. -
One or more covered districts (at least one is required). - Linked
activities and indicators. - Funding source(s) and budget configuration
where enabled. - Reporting frequency and workflow settings. -
Created/updated actor and timestamps. - Archive state.

A Project may cover multiple districts. Its province or provinces should
be derived from the selected districts using the authoritative Nepal
geography reference data.

## 3.5 Strategy alignment

MEN should identify structural gaps such as: - Priority with no
Outputs. - Output with no assigned Lead. - Output with no contributing
Project. - Project with no Activities. - Activity not connected to a
meaningful project/output result. - Indicator with no responsible person
or reporting frequency. - Indicator with missing measurements. -
Reported measurement with no supporting evidence where evidence is
required.

These are prompts for review, not automatic accusations or proof of poor
performance.

------------------------------------------------------------------------

# 4. Indicators and measurement philosophy

## 4.1 Two different kinds of information

MEN must distinguish:

**A. Designed performance indicators**\
Indicators with a defined title, unit, baseline, target, frequency,
owner, data source, collection method and verification requirements.

**B. Automatic operational summaries**\
System-calculated counts and statuses such as number of Projects,
Activities completed, overdue Activities, active assignments or events
held.

Do not force every operational summary to become a formal M&E indicator.

## 4.2 Where formal indicators belong

The primary locations for designed indicators are **Project and Activity
levels**, where actual targets, benchmarks and operational measurement
responsibilities are defined.

Outputs and Priorities should still show relevant performance
information. They may also have their own independent outcome/result
indicators where there is a meaningful higher-level result to measure.
Do not create artificial indicators merely to fill every level.

Automatic operational summaries should be visible at all four levels: -
Priority. - Output. - Project. - Activity.

Examples include counts, completion states, due/overdue status and
linked work volume. Clearly label these as operational summaries, not
verified outcome achievement.

## 4.3 Indicator definition

A formal indicator should support: - Name/title and clear definition. -
Result level and linked Priority/Output/Project/Activity. - Quantitative
or qualitative type. - Unit of measure. - Direction of desired change
(increase, decrease, maintain, qualitative milestone). - Baseline value
and baseline date. - Target value and target date/period. - Reporting
frequency. - Cumulative or period-based measurement. - Data source. -
Collection method. - Disaggregation dimensions where relevant. -
Responsible person. - Data-entry person. - Verifier. - Evidence
requirements. - Calculation method where automated. - Active/archive
status. - Definition and target revision history.

## 4.4 Measurement records

Store actual measurement records. Do not store only a percentage
complete.

A measurement should identify: - Indicator. - Reporting period and
date. - Actual value or qualitative result. - Whether the value is
period-based or cumulative. - Reporting person and submission time. -
Data source/method. - Narrative/context. - Linked evidence. - Review and
verification state. - Reviewer/verifier and timestamps. -
Revision/supersession history.

Never overwrite a submitted or verified measurement in place without
preserving its history.

## 4.5 Manual, automatic and hybrid indicators

Support three measurement modes:

1.  **Manual:** a person enters a measurement.
2.  **Automatic:** MEN calculates a value from validated system records.
3.  **Hybrid:** MEN calculates a suggested value, but an authorized
    person reviews and submits/confirms it.

Automatic calculation must use predefined, tested calculation types. Do
not let users select arbitrary database columns or enter unrestricted
formulas that can expose data or create unvalidated results.

Examples of safe calculation types may include: - Count of qualifying
completed records in a period. - Sum of a numeric field under defined
filters. - Average of valid values. - Percentage using an explicitly
defined numerator and denominator. - Unique participant count using a
defined identity/deduplication rule.

Each automatic indicator must document its source records, filters,
period logic, treatment of duplicates, exclusions and calculation
version. A calculation change must not silently rewrite historical
reported values.

## 4.6 Result progress versus delivery progress

These are not the same: - **Delivery progress:** whether planned tasks,
sessions, activities or milestones have been completed. - **Result
progress:** whether the intended measurable change has occurred.

Completing 100% of activities does not automatically mean the outcome
indicator has achieved 100%.

## 4.7 Performance status and traffic lights

Use a consistent status model: - Green: on track / meets defined
threshold. - Yellow: attention required / at risk. - Red: materially
behind or outside threshold. - Grey: not yet measurable, no data, not
applicable or not started.

Do not treat missing data as zero. A new Project with no reporting
history should not automatically appear as failing. Thresholds must be
defined per indicator type and direction; do not assume every indicator
is "higher is better."

Show the reporting period, data freshness, verification state and
whether the displayed value is actual, forecast or target.

------------------------------------------------------------------------

# 5. Projects and activities

## 5.1 Project scope and geography

A Project must select one or more districts in Nepal. At least one
district is mandatory.

Project district coverage defines the allowed geography for its
Activities. An Activity location must be within one of the parent
Project's selected districts unless an authorized person explicitly
changes the Project coverage first.

## 5.2 Activity types

Activities must support two distinct operational patterns:

### Type A --- Operational task/work activity

Used for planned work assigned to staff.

Fields and capabilities: - Title and description. - Expected result or
deliverable. - Parent Project. - Optional Output/Indicator links. -
Assigned employee(s). - Responsible Lead. - Start date and due date. -
Status and progress. - Work notes and updates. - Estimated effort where
useful. - Dependencies/milestones where useful. - Evidence. - Submission
and review state. - Change history.

### Type B --- Event activity

Used for meetings, workshops, training, consultations, awareness
campaigns, rallies, community engagement and similar events.

An event is one Activity with an event date range and potentially
multiple sessions. A multi-day workshop should normally be one Event
Activity with several Sessions, not a separate Activity for each day.

Event-level information may include: - Event title and type. - Parent
Project. - Description and intended outcome. - Organizer. -
Facilitator(s). - Venue or general location. - Start and end dates. -
Linked Outputs/Indicators. - Funding source inherited from the
Project. - External participant register. - Sessions. - Attendance by
session. - Event notes and evidence. - Review/completion status.

Do not add a separate activity-level funding field as the default;
funding source and budget are inherited from the Project.

## 5.3 Event sessions

One Event Activity can contain multiple sessions. Each Session may
have: - Session title/topic. - Date and start/end time. - Facilitator. -
Venue/location (may differ between sessions). - Participant
attendance. - Session notes and observations. - Evidence and
attachments. - Created/updated actor and timestamps. - Attendance
correction history.

This supports a workshop held over several days, with different topics,
facilitators, venues or participant attendance on each day.

## 5.4 Activity location hierarchy --- Nepal

Use a structured, searchable geography hierarchy:

**Province → District → Municipality/Rural Municipality → Ward →
Tole/Village/Locality → Additional venue detail**

Rules: - Province is derived from District. - District selection is
restricted to the Project's district coverage. - Municipality and Rural
Municipality are searchable/selectable within the chosen District. -
Ward is constrained by the selected local government where reference
data supports it. - Tole/Village/Locality is optional text or a managed
locality reference. - Additional venue details are optional. - Optional
latitude/longitude and map pin may be stored when useful and consented
to.

Use searchable/typeable autosuggest controls, not a giant static
dropdown. The geography data should come from a maintained,
authoritative Nepal administrative reference dataset.

Use current terms Municipality and Rural Municipality (Gaunpalika).
Support VDC as a legacy term for historical records and imports, not as
the default current administrative level.

An Activity may have multiple delivery locations where necessary. Event
Sessions may each have their own venue.

## 5.5 Mapping

Use Leaflet for interactive map rendering. Leaflet is a map display
library, not a source of authoritative administrative boundaries or a
geocoder.

Initial geographic scope is Nepal only. Do not introduce a paid/global
mapping platform or commercial geocoding API as a dependency without a
separate decision.

Useful map functions: - Project district coverage map. - Activity/event
location map. - District and local-government filters. - Geographic
reporting. - Participant reach mapping where safe and appropriate. -
Coverage gaps and activity distribution. - Exportable geographic
summaries.

A lack of recorded activity is not proof that no activity occurred.
Label it "no recorded data" or equivalent.

Preserve historical geographic identity when administrative names or
boundaries change. Do not silently rewrite old records to new geography.

------------------------------------------------------------------------

# 6. External participants and attendance

## 6.1 Participants are not employees

Event participants are often villagers, beneficiaries, community members
or representatives of external organizations. They are not necessarily
MEN users and should not need login accounts.

Maintain a separate participant model rather than creating a User
account for every attendee.

## 6.2 Participant register

Reference fields based on the supplied HOPE Foundation attendance
form: - Name. - Organization/community. - Participant category. -
Gender. - Age group. - Disability information. - Ethnicity/caste. -
Contact details.

These fields must be purpose-limited and configurable. Do not collect
every field by default if the activity/reporting purpose does not
require it. Sensitive attributes such as disability and ethnicity/caste
require stricter access, a clear purpose and an appropriate
legal/consent basis. Support anonymous or aggregate reporting when
individual identity is not necessary.

The physical signature and per-activity funding fields are not required
in the agreed design.

## 6.3 Unique participants versus attendance instances

Distinguish: - A reusable participant record, where keeping one is
justified. - A participant's attendance at a particular Session. - A
participant's attendance across multiple Sessions in one Event. -
Aggregate unique participant counts.

Do not count the same person multiple times as multiple unique
participants merely because they attended multiple sessions. Define the
deduplication rules and handle uncertain identity transparently.

## 6.4 Session attendance

Attendance is recorded per Session, not only at the overall Event level.

The system should support: - Present/absent or other configured
attendance status. - Registration and attendance timestamps where
useful. - Attendance entered by an authorized staff member. -
Corrections with reason and audit trail. - Reuse of the same participant
roster across Sessions. - Participants attending only selected
Sessions. - Session-level and Event-level totals. - Unique participant
totals using defined rules.

Employee work logs and employee attendance remain separate from external
participant attendance.

------------------------------------------------------------------------

# 7. Employee work, calendars and delegated updates

## 7.1 Employee workspace

An Employee should be able to see: - Their assigned
Outputs/Projects/Activities within authorized scope. - Their own work
calendar. - Assigned tasks and due dates. - Progress updates and work
notes. - Evidence they are allowed to view. - Daily work log and time
allocations. - Attendance and permitted leave information. - Submissions
returned for correction. - Notifications and pending actions. - History
of their own contributions and authorized edits made by others.

## 7.2 Lead workspace

A Lead should be able to see only the team and work within their active
Output authority.

Useful views: - Calendar for an individual employee. - Combined calendar
for the Output/Project team. - Activity-based calendar. - Week and month
views. - Pending updates and submissions. - Overdue work and upcoming
deadlines. - Workload and assignment distribution. - Review queue.

A Lead must not gain organization-wide visibility merely by being a Lead
somewhere.

## 7.3 Admin workspace

Admin has organization-wide authority and may: - View all organizational
employees and projects. - Review organization-wide calendars. - Manage
assignments and permissions. - Make authorized corrections. - Review
audit history. - View organization-level performance and operational
summaries.

## 7.4 Delegated editing without impersonation

Admin and authorized Leads may update junior employee records when
operationally necessary---for example, when an employee reports work but
forgets to enter it.

The system must not impersonate the employee.

Every delegated change must preserve: - Record owner / employee the
record concerns. - Actual actor who made the change. - Actor's role and
authority at the time. - Changed fields. - Previous and new values. -
Timestamp. - Reason for delegated change. - Source/device where
available. - Offline creation time and server receipt time where
relevant.

Require a reason for delegated edits. Sensitive records may require
stronger permission or a second review.

## 7.5 Visual attribution

Calendar cards and record histories should distinguish who made an
update: - Employee self-update: blue. - Lead update: green. - Admin
update: amber.

Color must always be paired with text/icon labels for accessibility.
Hover may show a concise attribution; clicking should expose full change
history, including actor, reason and changed fields.

Notify the affected Employee the next time they are online when a Lead
or Admin edits their record. Notification must not disclose records
outside their permissions.

## 7.6 Temporary acting Lead

Support temporary acting Lead authority where needed: - Assigned
person. - Exact Output/project scope. - Start and end date/time. -
Granting Admin. - Reason. - Expiry and revocation. - Full audit history.

Expiry must automatically remove the temporary authority. It must not
become permanent due to a missed manual cleanup.

## 7.7 Employee contribution history

An employee's history should show: - Projects and Outputs contributed
to. - Activities completed or updated. - Work logs and time
allocations. - Evidence submitted. - Measurements or reports contributed
to. - Items returned for correction. - Updates made by Leads/Admins on
their behalf. - Relevant review outcomes.

Do not reduce employee performance to a simplistic score based only on
hours or task counts.

------------------------------------------------------------------------

# 8. Activity progress, review and completion workflow

## 8.1 Core workflow

The agreed review sequence is:

**Employee update → Project Lead review → Admin finalization when
required**

Employee: 1. Updates progress. 2. Adds work notes. 3. Adds permitted
evidence. 4. Submits completion when ready.

Lead: 1. Receives the first review notification. 2. Reviews progress,
notes and evidence. 3. Accepts, returns for correction or makes an
authorized correction. 4. Sends approved completion onward when the
configured workflow requires Admin finalization.

Admin: 1. Receives items requiring organization-level finalization. 2.
Reviews the Lead-approved submission. 3. Finalizes official completion,
returns for clarification or makes an authorized administrative
correction.

## 8.2 Avoid an Admin bottleneck

Not every minor progress update should require Admin approval.

Use a configurable hybrid workflow: - Routine progress update: visible
to Lead; no Admin approval. - Milestone completion: Lead approval. -
Final Activity completion: Lead review followed by Admin finalization
when configured. - Sensitive/high-value activity: additional review or
verification. - Measurement submission: technical verification by the
assigned verifier where required.

Workflow settings may be defined by organization, Output, Project,
activity type or record type, with clear precedence rules.

## 8.3 Statuses

Keep operational status distinct from review status.

Possible operational statuses: - Not started. - In progress. -
Blocked. - Completed. - Cancelled.

Possible submission/review states: - Draft. - Submitted. - Under Lead
review. - Returned for correction. - Lead approved. - Awaiting Admin
finalization. - Officially completed. - Rejected. - Superseded.

Do not use one overloaded status field to represent all of these
dimensions.

## 8.4 Review history

Each review action records: - Reviewer. - Role/scope at time of
action. - Timestamp. - Decision. - Comments/reason. - Previous and
resulting state. - Relevant record version. - Any correction made.

A returned item remains traceable to its prior submission. Re-submission
creates a new revision or submission event, not an erased past.

------------------------------------------------------------------------

# 9. Work logs, employee attendance and time allocation

Employee attendance and project time allocation are separate concepts.

## 9.1 Employee attendance

Support: - Manual daily attendance. - Clock-in/clock-out if
organizational policy requires it. - Field work and remote work
statuses. - Leave and holiday statuses. - Half-day or other configured
statuses. - Notes and source. - Corrections with reason and audit
history. - Reviewer/approver where required.

Possible statuses include Present, Absent, Leave, Holiday, Field Work,
Remote Work and Half Day. The organization must configure the actual
policy.

## 9.2 Daily work log

Preferred model: one daily parent Work Log per employee/date, with
multiple project/activity time allocations.

Each daily log may contain: - Accomplishments. - Challenges. - Next
steps. - General notes. - Submission state.

Each allocation identifies: - Project. - Optional Activity. - Date. -
Minutes/hours. - Description. - Record owner. - Submission/review state.

Validate non-negative time, authorized project scope, activity
relationship and configurable daily limits. Avoid treating time
allocation as proof of results.

------------------------------------------------------------------------

# 10. Evidence and documentation

Evidence may include: - Photos. - Videos. - PDFs. - Office documents. -
Attendance sheets. - Survey exports. - Field reports. - Meeting/workshop
documentation. - Other approved file types.

Evidence metadata should include: - Uploader and actual actor. - Upload
time. - File name, MIME type and size. - Storage reference. -
Description. - Related Project/Activity/Event
Session/Indicator/Measurement/Report. - Verification status. - Version
and replacement history. - Optional location metadata only where
necessary and consented to.

Use controlled file storage; do not store large file blobs directly in
relational database rows. Enforce file type/size limits, access checks,
malware scanning where available, retention and archival policy. A URL
alone must not grant public access to restricted evidence.

Evidence review states may include submitted, under review,
accepted/verified, clarification requested and rejected. Preserve who
reviewed it and why.

------------------------------------------------------------------------

# 11. Reporting, approvals and management accountability

## 11.1 Configurable workflows

Workflow definitions should be configurable by record type and scope.
Examples: - Direct submission. - Employee → Lead. - Employee → Lead →
Admin. - Measurement submitter → technical verifier. - Evidence uploader
→ reviewer/verifier.

The system should model workflow definitions, steps, runtime instances
and action history rather than hardcoding every possible sequence into
separate UI components.

## 11.2 Reported versus verified

Reports and measurements must show their state clearly: - Draft. -
Submitted. - Under review. - Clarification requested. -
Verified/approved. - Rejected. - Superseded.

A submitted result is not a verified result. Dashboards must distinguish
reported actual from verified actual.

## 11.3 Reporting periods

Support configurable reporting periods and frequencies. Every
measurement/report must identify the period it represents. Historical
reports must remain reproducible even if an indicator target, definition
or project configuration later changes.

## 11.4 Exports

Exports must apply the same permissions and filters as the UI. Store
enough metadata to reproduce a report: - Date range. - Reporting
period. - Filters. - Scope. - Included data/version context. - Exporting
user and timestamp.

------------------------------------------------------------------------

# 12. Dashboards and action center

## 12.1 Organization command center

Possible sections: - Priority and Output performance. - Project health
and status. - Target versus actual. - Reported versus verified
achievement. - Activity delivery summaries. - Geographic coverage. -
Budget versus delivery, if financial module enabled. - Pending approvals
and verification. - Overdue actions. - High-severity risks. - Upcoming
milestones and reporting deadlines.

## 12.2 Output dashboard

Show: - Parent Priority. - Assigned Leads and Employees. - Linked
Indicators. - Contributing Projects. - Project and Activity operational
summaries. - Result measurements. - Risks and pending actions. -
Geographic coverage.

## 12.3 Project dashboard

Show: - Project summary, dates and status. - Parent Output. - Covered
districts. - Team and assignments. - Activities and milestones. -
Indicator progress. - Evidence and verification state. - Budget summary
if enabled. - Risks and pending actions.

## 12.4 Activity/Event dashboard

Show: - Activity type and status. - Project and Output context. -
Assigned staff. - Location. - Progress and review status. - Work notes
and evidence. - For Events: Sessions, participant attendance, unique
participant totals and event outcome.

## 12.5 Employee workspace

Show assigned work, calendar, daily log, time allocations, attendance,
returned submissions, deadlines and notifications.

## 12.6 Unified action center

One permission-aware inbox for: - Activity updates awaiting review. -
Completion submissions. - Returned work. - Indicator measurements. -
Evidence verification. - Attendance corrections. - Leave requests. -
Overdue updates. - Risk escalations. - Reporting deadlines. - Offline
sync conflicts requiring attention.

Every dashboard, count, drill-down and export must enforce
authorization.

------------------------------------------------------------------------

# 13. Additional modules and future capabilities

These are product extensions, not all first-release requirements. Build
them in a sensible sequence after the core traceability workflow is
stable.

## 13.1 Risk and issue register

Fields: - Risk/issue title and description. - Likelihood. - Impact. -
Severity. - Owner. - Mitigation/response plan. - Due date. - Status. -
Escalation and review history. - Links to Priority, Output, Project or
Activity.

## 13.2 Financial monitoring

Support: - Project budgets. - Funding sources. - Budget lines. -
Commitments. - Expenditure. - Budget revisions. - Budget versus actual
expenditure. - Financial delivery compared with performance progress.

Financial data must remain distinct from performance evidence. Do not
infer that spending equals achievement.

## 13.3 Leave and holidays

Support leave types, requests, approvals, organization holidays and
attendance integration. Approved leave must not silently rewrite
historical attendance.

## 13.4 Surveys and field data collection

Support configurable forms, conditional questions, validation,
versioning, enumerator assignment, offline capture, review and export.

## 13.5 Calendar

Include activities, event sessions, milestones, reporting deadlines,
field visits, meetings, leave and holidays. Visibility is
permission-aware.

## 13.6 Search and import

Global search must respect permissions. CSV/XLSX import should support
preview, field mapping, validation, duplicate detection, error reporting
and import history.

## 13.7 AI assistance

AI may: - Draft narrative reports from approved data. - Summarize trends
and variances. - Identify missing data/evidence. - Explain calculations
in plain language. - Draft management summaries.

AI must not: - Change official measurements. - Verify evidence. -
Approve submissions. - Change permissions. - Make unsupported
accusations. - Present forecasts as actual results.

Human review is mandatory.

## 13.8 Other optional modules

-   Decision register.
-   Meetings, agendas, minutes and action points.
-   Field visits.
-   Stakeholder/partner directory.
-   Resource and equipment booking.
-   Knowledge base and SOP library.
-   Workforce skills and development records.
-   Forecasting and scenario planning.
-   Anomaly flags for human review.

Beneficiary-level management should be added only if genuinely needed,
with strict purpose, access, consent/legal basis and retention
safeguards.

------------------------------------------------------------------------

# 14. Offline-first operation and synchronization

Offline support is a foundational requirement, not a late add-on. The
system must be designed so field staff can continue permitted work
during weak or absent connectivity.

## 14.1 Initial offline workflows

Prioritize: - Attendance capture. - Event participant registration and
session attendance. - Activity progress updates and work notes. - Daily
work logs and time allocations. - Survey/field forms. - Permitted
evidence capture and queued uploads. - Viewing previously synchronized
assigned work and reference data.

## 14.2 Architecture

**Client UI → Local database (IndexedDB/Dexie) → durable operation queue
→ authenticated MEN API → PostgreSQL**

The local store must be designed for secure data handling. Sensitive
local data should be minimized and protected. Logout and account
restriction behavior must define what happens to locally cached records
and pending operations.

## 14.3 Mutation and sync rules

Each queued operation should include: - Unique client
mutation/idempotency ID. - User and device identity. - Entity type and
ID. - Operation type. - Payload. - Base record version. -
Client-generated timestamp. - Server receipt/processing timestamp. -
Sync state and error details.

Possible states: - Pending. - Syncing. - Synced. - Conflict. -
Rejected/Failed.

The server must: - Re-authenticate the user. - Re-check current
permissions and account restrictions. - Validate payload and business
rules. - Enforce idempotency. - Check record versions. - Preserve actor
and client timestamp. - Record server receipt time. - Return clear
accepted/rejected/conflict results.

Never silently overwrite a newer server version. Conflicts must be
surfaced with enough context for a safe resolution. Rejected operations
must explain what needs correction.

Offline attendance corrections or completion submissions are drafts
until server validation and any required approval are complete.

------------------------------------------------------------------------

# 15. Audit, versioning and data governance

Auditability is a core product capability.

## 15.1 Audit events

Record important actions: - Create/update/archive/delete where deletion
is permitted. - Assignment and role changes. - Permission
grants/revocations. - Account approval/restriction/restoration. -
Delegated employee edits. - Activity submission and review. -
Measurement submission and verification. - Evidence upload/review. -
Attendance correction. - Offline synchronization and conflict
resolution. - Exports and sensitive access where appropriate.

## 15.2 Required attribution

Where relevant, preserve: - Record owner. - Actor. - Actor role and
scope at time of action. - Action and changed fields. - Before/after
values. - Reason. - Timestamp. - Client/device metadata where
available. - Client event time and server receipt time for offline
changes.

Do not infer an actor from the record owner. Do not impersonate another
user.

## 15.3 Retention and archival

Define retention, archival and deletion policies by data class. Legal or
organizational retention requirements must be considered before deleting
attendance, employment, participant, evidence or audit data. Prefer
archive/deactivate workflows for records that are referenced
historically.

------------------------------------------------------------------------

# 16. Technical architecture

## 16.1 Current stack visible in the supplied project

The uploaded application currently uses: - Next.js App Router. -
TypeScript. - PostgreSQL. - Prisma ORM and Prisma migrations. - Prisma
PostgreSQL adapter. - Better Auth. - Zod in API validation. - Existing
application CSS/theme and component conventions. - npm package
management.

The project includes an application workspace, API Route Handlers,
Prisma schema/migrations, scripts and static assets.

The architecture should evolve from this working codebase rather than
replacing it wholesale without a demonstrated need.

## 16.2 Recommended application architecture

Use an **API-first modular monolith** initially. Do not start with
microservices.

Keep clear domain boundaries: - Identity and onboarding. - Organization
settings. - Access control and assignments. - Strategy (Priorities,
Outputs). - Indicators and measurement. - Projects and geography. -
Activities and Events. - Workforce and employee attendance. -
Participants and session attendance. - Work logs and time allocation. -
Evidence. - Reviews and approvals. - Reporting and dashboards. - Risks
and finance. - Notifications/action center. - Offline synchronization. -
Audit and governance.

Keep domain logic out of page components. Route Handlers should validate
requests, call domain services and return consistent responses.
Centralize authorization and validation.

## 16.3 Frontend

Continue using the current Next.js App Router and existing
theme/component system. Preserve the visual design language and
established shared components. Do not introduce a second design system
or replace the fixed theme without a deliberate product decision.

Build reusable domain components and page patterns, but keep permission
checks on the server as well.

## 16.4 Database and ORM

Continue with PostgreSQL and Prisma unless a concrete limitation
justifies change.

Database principles: - Enforce relationships and uniqueness in the
database. - Use transactions for multi-record workflows. - Add indexes
for common filters and joins. - Use appropriate decimal precision for
numeric measurements and financial values. - Store timestamps
consistently and display them in the configured organization time
zone. - Preserve historical assignment, target and workflow context. -
Avoid generic untyped JSON where a relational model is needed for
querying, integrity or authorization. - Use JSON for genuinely flexible
metadata, not as a substitute for core schema design. - Use stable IDs
suitable for offline-created records; the exact ID strategy must be
consistent across the client and server. - Define
cascade/restrict/set-null behavior deliberately.

## 16.5 Validation and API

Use Zod or the established validation approach at API boundaries. Every
mutation should validate: - Shape and types. - Required relationships. -
Organization and Output/Project scope. - Permission. - Workflow state. -
Version/concurrency. - Business rules.

Use consistent error responses. Never trust client-supplied actor IDs,
role claims, organization scope or approval state.

The current project uses route handlers under `src/app/api`. A versioned
`/api/v1` structure may be introduced when justified, but do not
undertake a disruptive route migration merely for naming consistency.
Existing route conventions should be documented and followed until a
planned batch changes them.

## 16.6 Files

Store file bytes in controlled file/object storage rather than database
blobs. Store metadata and relationships in PostgreSQL. Storage provider
and deployment strategy remain a future technical decision; do not
hardcode a vendor before it is selected.

## 16.7 Mapping

Use Leaflet for the initial Nepal-only map experience. Keep the
geographic reference dataset independent of the map rendering library.

## 16.8 Desktop and mobile

Electron and Capacitor are possible future clients, not prerequisites
for the current local web application.

A Capacitor WebView does not automatically run all Next.js server
functionality locally. A mobile app will normally connect to a hosted
MEN backend/API, with an offline-capable client. Do not build mobile
packaging until the core API, permissions and sync contracts are stable.

------------------------------------------------------------------------

# 17. Domain entity catalogue

This is a planning inventory, not a final migration-ready schema.

## Identity and organization

-   User.
-   Authentication account/session/verification records.
-   Organization (single organization instance).
-   Organization membership.
-   Organization settings.
-   Onboarding application and appeal.
-   Account restriction/suspension.
-   Employment record/offboarding.
-   Permission policy and scoped permission overrides.

## Strategy and assignment

-   Priority.
-   Output.
-   Output assignment (user, role, scope, dates, assigner, status).
-   Indicator.
-   Indicator target/revision.
-   Indicator disaggregation definition.
-   Project-to-Output relationship if multi-output contribution is
    supported.

## Projects and geography

-   Project.
-   Project district coverage.
-   Nepal province/district/local-government/ward reference records.
-   Project team/membership where needed.
-   Activity.
-   Activity assignment.
-   Activity update/revision.
-   Milestone and dependency.
-   Activity location(s).

## Events and participants

-   Event details for Event-type Activities.
-   Event Session.
-   Participant.
-   Participant registration/relationship.
-   Session attendance.
-   Attendance correction/history.

## Workforce

-   Employee attendance.
-   Daily work log.
-   Work-log time allocation.
-   Leave type/request.
-   Holiday.

## M&E

-   Reporting period.
-   Indicator measurement/submission.
-   Measurement revision.
-   Calculation definition/version.
-   Verification/review action.
-   Evidence asset and evidence link.

## Workflow and reporting

-   Workflow definition.
-   Workflow step.
-   Workflow instance.
-   Approval/review action.
-   Report.
-   Report export/saved report/dashboard definition.

## Extensions

-   Risk.
-   Issue.
-   Budget.
-   Budget line.
-   Commitment/expenditure.
-   Survey/form definition and version.
-   Survey submission.
-   Calendar event.
-   Decision.
-   Meeting and action point.
-   Field visit.
-   Stakeholder/partner.
-   Resource and booking.
-   Knowledge document.

## Governance and synchronization

-   Audit log.
-   Permission change log.
-   Record version.
-   Sync mutation/operation.
-   Import job and import error.
-   Notification.
-   Device registration/session metadata where justified.

Do not create every entity immediately. Introduce models when a coherent
feature batch requires them and the workflows have been validated.

------------------------------------------------------------------------

# 18. Existing codebase snapshot --- supplied MEN(4).zip

This section records what was visible in the supplied archive, so future
work can distinguish current implementation from the target design.

## 18.1 Main application areas visible

The archive contains: - Workspace pages for the main workspace,
Strategy, Projects, Indicators and Activities. - Admin pages for
account/onboarding administration. - API Route Handlers for Activities,
Indicators, Strategy Outputs and Admin operations. - Better Auth route
integration. - Prisma schema and migration history. - Bootstrap Admin
script. - Shared library code for Prisma, authentication and access
logic. - Application components and CSS/theme files.

## 18.2 Existing schema concepts visible

The Prisma schema includes models/concepts for: - User, Session, Account
and Verification. - Organization and OrganizationMember. -
PermissionPolicy. - Priority and Output. - Indicator. - Project and
ProjectMember. - Team and TeamMember. - Activity. - Attendance. -
TimeEntry. - ProjectReport. - ApprovalRequest. - EvidenceAsset. -
Comment. - Notification. - AuditLog. - SyncMutation. -
OrganizationSettings. - OnboardingApplication and OnboardingAppeal. -
AccountRestriction. - EmploymentRecord.

Enums include organization/project roles and multiple account,
onboarding, workflow, attendance and record states.

## 18.3 Important current-versus-target differences

The current schema is an early working foundation, not the completed
ideal MEN domain model.

Known gaps between the visible schema and intended product: - Current
`ProjectMember` role model is project-level; intended authority is
refined to Output-level assignments. - Current Activity model is a basic
operational task model; Event Activity, Sessions and external
participant attendance are not represented in the visible schema. -
Current geography coverage and Nepal administrative reference hierarchy
need to be added. - Current Indicator model defines indicators but the
full measurement, target revision, disaggregation and verification
engine is not yet represented as a complete domain. - Current
approval/report models are foundational; the full configurable
Lead-first and conditional Admin-finalization workflow is not yet
represented. - Current EvidenceAsset is foundational; richer evidence
links, verification, versions and access rules are still needed. -
Current Attendance is employee attendance; it must remain separate from
external participant/session attendance. - Current TimeEntry supports
time allocation; a richer daily parent Work Log may be needed. - Current
SyncMutation is a foundation; durable client queue, conflict resolution,
record versioning and offline UX remain to be designed/implemented. -
Current dashboards/action center, risks, budgets, surveys, leave,
calendar and advanced reporting are not all represented as complete
modules.

Do not assume a feature is complete just because a related model or page
exists. Inspect its API, permission enforcement, validation, audit
behavior and UI before declaring it implemented.

## 18.4 Preserve working foundations

Future changes should: - Inspect the actual current files before
editing. - Preserve the existing fixed CSS theme and component
conventions. - Reuse the current stack and patterns where sound. - Avoid
unnecessary dependency changes. - Avoid rebuilding working
authentication or onboarding without a specific defect. - Keep the
bootstrap Admin account and its intended authority intact. - Make
changes in coherent batches. - Include complete file contents for files
being changed, using exact paths. - Avoid pasting unchanged files. -
Give commands only when they are necessary to run migrations, generation
or validation. - Never claim tests/builds passed unless they were
actually run.

------------------------------------------------------------------------

# 19. Security, privacy and reliability

Plan for: - Secure authentication and session handling. - Stronger
authentication for privileged users where appropriate. - Server-side
authorization on every protected action. - Rate limiting for
registration and sensitive endpoints. - Input validation and output
encoding. - Secure file upload and access control. - Encryption in
transit and appropriate encryption at rest. - Backups and tested
restoration. - Audit logging and review. - Permission-aware exports and
search. - Retention and archival policy. - Accessibility and
localization. - Safe local offline storage and logout behavior. -
Conflict-safe synchronization. - Monitoring and error logging.

Participant data and other sensitive personal information must be
collected only for a clear purpose, with appropriate notice/consent or
other lawful basis, restricted access and a defined retention period.
Avoid exposing sensitive participant attributes in broad dashboards or
exports.

------------------------------------------------------------------------

# 20. Delivery roadmap

Build the system in complete, coherent batches. The sequence below is a
product roadmap, not a requirement to implement every module
immediately.

## Batch 0 --- Architecture and foundation

-   Confirm terminology and core relationships.
-   Confirm Output-level authority model.
-   Define centralized permission service.
-   Establish audit conventions.
-   Define API/service patterns and validation.
-   Confirm geography data source and ID strategy.
-   Define record versioning and offline mutation contract.

## Batch 1 --- Strategy and assignment foundation

-   Priorities and Outputs.
-   Output-level Lead and Employee assignments.
-   Assignment history and scope.
-   Server-side permission enforcement.
-   Strategy-to-Project relationship.
-   Strategy alignment summaries.

## Batch 2 --- Project foundation

-   Project creation and management.
-   Required one-or-more district coverage.
-   Project-to-Output relationship.
-   Project status and dates.
-   Team and assignments consistent with Output authority.
-   Project overview/dashboard.

## Batch 3 --- Activities and Events

-   Operational Activity type.
-   Event Activity type.
-   Multiple Event Sessions.
-   Nepal location hierarchy and project-district restriction.
-   Activity assignments and progress updates.
-   Session venue and notes.

## Batch 4 --- Workforce and participant operations

-   Employee calendar and team calendar.
-   Daily Work Log and time allocations.
-   Employee attendance and correction history.
-   External participant register.
-   Session attendance and unique participant counting.
-   Delegated updates with actor attribution and notification.

## Batch 5 --- Review and accountability

-   Employee submission.
-   Lead-first review.
-   Configurable Admin finalization.
-   Returns and re-submissions.
-   Audit/version history.
-   Unified action center foundation.

## Batch 6 --- M&E measurement engine

-   Indicator definitions and ownership.
-   Project/Activity formal indicators.
-   Output/Priority indicators where meaningful.
-   Automatic operational summaries at all four levels.
-   Measurement periods and target revisions.
-   Manual, automatic and hybrid calculation modes.
-   Verification and evidence links.
-   Reported versus verified dashboards.

## Batch 7 --- Evidence and reporting

-   Evidence upload and access controls.
-   Evidence review and verification.
-   Standard reports and exports.
-   Project, Output and organization reporting.
-   Geographic reporting.

## Batch 8 --- Offline-first field operation

-   Local data store.
-   Durable mutation queue.
-   Idempotent API operations.
-   Conflict detection and resolution.
-   Offline attendance, event attendance and activity updates.
-   Queued evidence uploads.
-   Sync status and user-facing recovery.

## Batch 9 --- Management modules

-   Risk and issue register.
-   Budget and expenditure monitoring.
-   Leave and holidays.
-   Organizational calendar.
-   Search and import.
-   Custom dashboards/report builder.

## Batch 10 --- Advanced capabilities

-   Survey/field form builder.
-   AI-assisted reporting with human review.
-   Decisions, meetings and field visits.
-   Stakeholder/resource modules if validated.
-   Forecasting and scenario analysis.
-   Mobile/desktop packaging when architecture is ready.

------------------------------------------------------------------------

# 21. Product acceptance principles

A feature is not complete merely because its page renders or its
database model exists.

A feature batch should be considered complete only when: 1. The workflow
matches the agreed product behavior. 2. The data model preserves
required relationships and history. 3. Server-side authorization is
enforced for every relevant operation. 4. Validation covers expected and
invalid cases. 5. Audit attribution is correct. 6. UI states cover
loading, empty, error, success and permission-denied cases. 7. Relevant
filters and exports enforce scope. 8. Offline behavior is defined where
the workflow is expected to work offline. 9. Existing functionality and
theme are preserved. 10. Relevant tests or manual verification are
performed and results reported honestly.

## 21.1 Definition of product success

An authorized manager can trace an organizational Priority through
Outputs, Projects, Activities, staff contributions, measured results,
evidence, review and verification, and then produce a reliable
management report.

A Lead can manage only the Outputs and work they are assigned to manage.

An Employee can understand their responsibilities, record work, submit
evidence and see the history of their contributions---including
authorized changes made on their behalf.

Field teams can continue essential work offline and synchronize safely
later.

External participants can be registered and counted appropriately
without being forced into employee accounts or unnecessary personal-data
collection.

Leadership can distinguish delivery progress from actual results,
reported values from verified values, and missing data from zero.

The platform improves decisions and accountability without creating
unnecessary administrative work.

------------------------------------------------------------------------

# 22. Decisions still requiring explicit confirmation

Do not silently invent answers to these questions. Keep them open until
the organization confirms them:

1.  Exact fiscal year and reporting calendar.
2.  Organization currency and budget policy.
3.  Formal indicator threshold rules by indicator direction/type.
4.  Which Output/Project/Activity indicator calculations are needed
    first.
5.  Exact unique-participant deduplication policy and retention of
    participant identity.
6.  Which participant demographic fields are genuinely required and who
    may access them.
7.  Attendance policy, work schedules, grace periods and overtime.
8.  Which Activity types require Admin finalization.
9.  Whether a Project may contribute to more than one Output; if yes,
    the resulting Lead authority and reporting rules.
10. The authoritative Nepal geography dataset and its update process.
11. File storage provider and retention policy.
12. Essential offline workflows for the first field deployment.
13. Expected number of staff, projects, participants and records.
14. Backup, recovery and hosting choices when the project moves beyond
    local development.
15. Whether departments/teams need formal organization-wide structure or
    only project/output teams.

------------------------------------------------------------------------

# 23. Continuity instructions for future ChatGPT sessions

When continuing MEN development:

1.  Treat this document as the canonical product and architecture
    reference.
2.  Inspect the latest uploaded project archive or current files before
    proposing code changes.
3.  Treat the current codebase as the source of truth for what is
    implemented; treat this document as the source of truth for intended
    behavior.
4.  Clearly identify whether a statement is an existing implementation,
    an agreed requirement, a recommendation or an unresolved decision.
5.  Do not turn planned features into claims of existing functionality.
6.  Do not change the single-organization model into multi-tenant SaaS.
7.  Respect Output-level Lead/Employee assignments as the intended
    authority model.
8.  Preserve the fixed app theme and existing working conventions.
9.  Do not reopen completed authentication work without an actual issue.
10. Do not remove or downgrade the bootstrap Admin account.
11. Keep participant records separate from employee User accounts.
12. Keep employee attendance separate from external participant session
    attendance.
13. Keep operational delivery progress separate from result measurement.
14. Keep reported values separate from verified values.
15. Keep the system offline-capable by design; never assume permanent
    connectivity.
16. Preserve actor attribution and audit history; never impersonate
    employees.
17. Implement in coherent batches, with exact file paths and complete
    replacement contents only for files that need changes.
18. Avoid unnecessary dependencies, architecture rewrites and
    speculative abstractions.
19. Do not claim tests, builds, migrations or validation succeeded
    unless they were actually executed.
20. Before each new batch, state the intended outcome, files/domains
    likely affected, and important risks; then inspect the relevant code
    and proceed.

**Canonical product statement:** MEN is a single-organization,
offline-capable, auditable strategy-to-results platform that connects
organizational priorities and outputs to projects, activities, staff
contributions, external participant engagement, measurements, evidence,
verification and management decisions---with scoped authority and clear
accountability at every step.
