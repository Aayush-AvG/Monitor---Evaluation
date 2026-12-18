# MEN --- Master Product, Functional & Technical Architecture

**Document type:** Canonical product and engineering reference\
**Status:** Living design specification --- decisions agreed so far;
unresolved items are explicitly marked\
**Product:** MEN (Monitoring, Evaluation and performance platform)\
**Primary operating context:** One organization, operating primarily in
Nepal\
**Current application:** Next.js App Router, TypeScript, PostgreSQL,
Prisma, Better Auth\
**Last consolidated:** 16 December 2026 (attendance, multi-Lead, cross-project staffing and funding-inheritance decisions)

> This document is the continuity source for future product design and
> implementation. It records the intended system, agreed workflows,
> technical principles, and the state visible in the supplied
> application archive. It is not a claim that every described feature
> has already been implemented.

> **Important update (16 December 2026):** This revision supersedes the
> earlier Output-level Lead/Employee assignment proposal. Operational
> responsibility is Project-scoped and supports multiple Leads, contextual
> membership across Projects, multi-staff Activity assignments, ad-hoc
> non-consecutive event sessions, session-level attendance statuses and
> hierarchical funding inheritance. See Section 22.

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
-   **Project Lead:** accountable for a specific Project and authorized
    to manage that Project, its membership and its Activities.
-   **Project Employee/Member:** participates in a specific Project and
    may be assigned to its Activities.

A person may Lead one Project and be an Employee/member of another.
Project role is contextual, not a global identity label.

A person may be: - Lead on Project A. - Employee on Project B. - A
member of several Projects with different contextual roles.

Do not store a single global `isLead` flag and use it to grant broad
access.

### Agreed project-scoped responsibility model (supersedes earlier Output-level assignment proposal)

The Admin owns organization-wide strategy configuration: creating and
managing Priorities and Outputs. Outputs describe the result the
organization intends to achieve; **an Output does not have a person in
charge and must not require a Lead/Employee assignment**.

Projects are the point where operational responsibility begins:

- Admin creates a Project under an Output.
- Every Project must have at least one designated Project Lead at
  creation; multiple Leads are allowed.
- Admin may optionally add Employees as initial Project Members.
- Project Leads may subsequently add or remove eligible Employees from
  that Project, subject to account status and organization policy.
- A person may be Lead on one Project and Employee on another, or hold
  Lead roles in several Projects.
- Admin retains organization-wide authority and can intervene in any
  Project.

Project membership is the eligibility boundary for Activity assignment.
Only active members of a Project may be assigned to its Activities.
An Activity may have multiple assigned staff members and one primary
accountable assignee. Project Leads are eligible assignees by virtue of
their membership; one may be the default primary accountable person.

The current `ProjectMember` model is therefore a relevant foundation,
but its role constraints, support for multiple Leads, membership history
and Lead-controlled membership management must be verified and refined. Do not build new operational permissions around Output-level
Lead assignments unless this product decision is explicitly changed.

## 2.6 Permission engine

Authorization must be centralized in server-side domain/service logic
and reused by every route and action.

Every protected operation should consider: - Account
active/restricted/suspended status. - Organization membership and Admin
authority. - Active Project membership and Project Lead role. - Project scope. - Role permission. - User-specific or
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
and date range. - Linked indicators and targets where relevant. -
Contributing Projects. - Created/updated actor and timestamps. - Archive
state.

An Output has no owner/in-charge assignment. Admin manages the strategy
layer; Project Leads and Members are assigned at the Project layer.

## 3.4 Projects

A Project is an organized intervention contributing to an Output.
Expected fields include: - Project name and unique project code. -
Parent Output. - Objectives and description. - Start/end dates. -
Status. - One or more mandatory Project Leads. - Optional Project
Employees (initially assigned by Admin; thereafter manageable by
authorized Project Leads and Admin). - Membership history, contextual
role and active/inactive state. - One or more covered districts (at
least one is required). - Linked activities and indicators. - Funding
source(s), funding mode and budget configuration where enabled. -
Reporting frequency and workflow settings. - Created/updated actor and
timestamps. - Archive state.

A Project may cover multiple districts. Its province or provinces should
be derived from the selected districts using the authoritative Nepal
geography reference data.

## 3.5 Strategy alignment

MEN should identify structural gaps such as: - Priority with no
Outputs. - Output with no contributing Project or no meaningful indicator/target where one is expected. - Output with no contributing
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

Used for planned work assigned to one or more staff members who are
active members of the parent Project. A staff member may participate in
multiple Projects at the same time and may have a different contextual
role in each: Project Lead in one Project and Project Employee in
another. Project roles must never be treated as global job titles.

Fields and capabilities: - Title and description. - Expected result or
deliverable. - Parent Project. - Optional Output/Indicator links. - One
or more assigned Project Members. - One primary accountable assignee,
which may default to one of the Project Leads. - Start date and due date.
- Status and progress. - Work notes and updates. - Estimated effort
where useful. - Dependencies/milestones where useful. - Evidence. -
Submission and review state. - Change history.

### Type B --- Event activity

Used for meetings, workshops, training, consultations, awareness
campaigns, rallies, community engagement and similar events.

An event is one Activity/event record. Its initiation/first occurrence
is recorded when the event is created, but future sessions do not need
to be scheduled in advance. A multi-day or recurring workshop should
normally remain one Event Activity with independently created Sessions,
not a separate Activity for every date. Sessions may be non-consecutive
and may be added whenever the next occurrence is actually arranged.

Event-level information may include: - Event title and type. - Parent
Project. - Description and intended outcome. - Organizer. -
Facilitator(s). - Venue or general location. - Start and end dates. -
Linked Outputs/Indicators. - Funding source inherited from the
Project. - External participant register. - Sessions. - Attendance by
session. - Event notes and evidence. - Review/completion status.

Funding attribution follows the hierarchy described in Section 13.2.
An Activity inherits applicable funding from its Project by default, but
may also have a specific additional or overriding funding allocation.
A funding source assigned at a lower level must not propagate upward.

## 5.3 Event sessions and ad-hoc next-date workflow

One Event Activity can contain multiple independently scheduled
Sessions. The first/initial date may be entered when the Event Activity
is created. Later dates are not assumed to be consecutive and do not
need to be known in advance.

When staff return to record attendance for another occurrence, the
workflow must let them create the next Session at that moment by entering
its actual date (and, where useful, start/end time, venue, facilitator
and topic). They then enter or update attendance for that specific
Session. The system must not force staff to pre-create a complete series
calendar or invent future dates.

Each Session may have: - Session title/topic. - Actual date and
start/end time. - Facilitator(s). - Venue/location (may differ between
sessions). - Participant roster/registration where useful. - Individual
attendance statuses. - Aggregate attendance count where names are not
needed. - Session notes and observations. - Optional photos/videos and
other evidence. - Created/updated actor and timestamps. - Attendance
correction history.

The event's first date is its initial occurrence, not a claim that all
later dates are scheduled. A workshop can recur after any gap. Each
occurrence is a distinct Session under the same Event Activity, with
its own date, venue, staff and attendance record.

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

## 5.5 Geographic data, not a map interface

The agreed requirement is reliable structured geographic reference data,
not an interactive map product. Do not add Leaflet, map tiles, a routing
engine, road directions or a paid mapping/geocoding service as a
requirement.

Use maintained Nepal administrative reference data for province,
district and (when sufficiently verified) local-government/ward lookup.
Keep source provenance, source version, import date and stable source
identifiers. Province and district reference data may be stored in MEN;
more granular reference data should be introduced only when validated
and operationally needed. Do not invent wards or localities.

Store structured activity/event venue details and optional coordinates
only where useful. Geographic reporting can use administrative IDs and
tables/exports without requiring map rendering. Preserve historical
geographic identity when names or boundaries change; do not silently
rewrite old records.

------------------------------------------------------------------------

# 6. External participants and attendance

## 6.1 Participants are not employees

Event participants are people who attend an NGO activity: community
members, villagers, beneficiaries, students, government representatives,
volunteers or representatives of other organizations. They are not MEN
users and must not need login accounts.

Participation must be open to people from outside the Project's usual
village, municipality, district or partner organization. A person must
not be rejected from attendance because they come from another village,
community or NGO. The attendance record captures where they are from and
any relevant affiliation; it is descriptive information, not an
eligibility gate unless a particular event has an explicitly documented
eligibility rule.

## 6.2 Participant information and origin

The attendance workflow is normally operated by the staff/officials
conducting the activity. They record who attended and the relevant
counts; participants are not expected to individually operate MEN or
sign a digital attendance screen.

A reusable Participant Registry may be used where continuity and
reporting justify it. Support capturing, where appropriate:

- Full name or a locally appropriate identifier.
- Village/tole/locality of origin.
- Municipality/Rural Municipality, district and province of origin.
- Organization/community affiliation, including another NGO or partner.
- Participant category (community member, government representative,
  elected representative, CSO/NGO representative, student, project
  staff, volunteer, community leader, service provider, other).
- Optional contact details.
- Optional demographic attributes only where a clear reporting purpose
  exists, including age group, gender, disability and ethnicity/caste.

Affiliation is not exclusive: a participant may be associated with a
community and an organization, and may attend an event conducted by a
different NGO. Avoid treating organization/community as a mandatory
single-choice identity.

Demographic information is voluntary, purpose-limited and access
restricted. Include "Prefer not to disclose" where a demographic field
is collected. Support aggregate or anonymous counts when individual
identity is unnecessary. Do not collect sensitive details by default.

## 6.3 Attendance register and capture method

The digital register is an operational record maintained by authorized
staff, not a signature-collection exercise. **Do not require or include
participant signature/thumbprint fields in the standard attendance
workflow or standard printable register.** The purpose is to record who
attended, how many attended, their participant category and where they
came from, with optional affiliation to another NGO/community.

The digital attendance record should retain the useful programmatic
context of the supplied HOPE Foundation form. Officials may continue to
use their existing paper register in the field and enter/transcribe the
records into MEN later. The first requirement is a complete digital
recording workflow and Excel export; recreating the supplied paper form
as a generated PDF is not a mandatory first-release requirement. The
data should still support later printable/PDF layouts if needed. Record
fields should include:

- Project/programme and project code.
- Funding partner/donor where applicable.
- Activity title and activity code.
- Activity/event type.
- Date and event/session duration.
- Venue, municipality, district and province.
- Facilitator/organizer.
- Participant serial number and full name where identified.
- Organization/community affiliation and participant category.
- Origin locality and administrative geography.
- Optional contact and voluntary demographic fields.

The form should clearly state that demographic information is
voluntary and include an appropriate data-protection notice. The
attendance record should identify the staff member who entered or
corrected it; staff attribution is not a participant signature.

## 6.4 Unique participants versus attendance instances

Distinguish: - A reusable participant record, where keeping one is
justified. - A participant's registration/invitation for a particular
Session or Event. - Their attendance at each Session. - Aggregate unique
participant counts across an Event, Project or reporting period.

Do not count the same known person multiple times as multiple unique
participants merely because they attended multiple sessions. Define
careful deduplication rules and handle uncertain identity transparently.
Do not force registration or a persistent identity record when an
aggregate count is sufficient.

## 6.5 Session attendance

Attendance is recorded per Session, not only at the overall Event level.
A workshop series may have non-consecutive sessions on unrelated dates.
The same participant roster can be reused, but attendance is captured
independently for every session. Participants may attend only selected
sessions; no assumption of consecutive attendance is allowed.

Support: - Staff-entered attendance status per participant per Session.
- A reusable Event participant roster where appropriate, without
assuming everyone attends every Session. - A clear status choice such as
Present, Partially attended/Half day, Absent, and Excused (with the
organization able to configure labels/rules). - Session-level totals by
status. - Unique participant totals using defined rules. - Corrections
with reason and audit trail. - Guests from outside the Project's usual
geography or partner network. - A manual aggregate attendance count
when names are not required.

The normal workflow is: open the Event Activity, choose an existing
Session or select **Record another session**, enter the actual date for
that occurrence, load/reuse the event's participant roster if applicable,
mark each person's attendance status for that date, and save. A person
may be Present on one date, Absent on another and Partially attended on
a third. Registration for the event does not imply attendance at every
session. Attendance can be transcribed into MEN later from a paper
register by the authorized official; participant signatures are not
required in MEN's standard register.

Employee work logs and optional employee attendance remain separate
from external participant/session attendance.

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

## 9.1 Optional employee attendance meter

A generic employee attendance meter can be useful for NGOs that want
basic staff presence records, but it is **optional/configurable**, not a
mandatory core workflow for every organization. It is distinct from
participant attendance at Events/Sessions and from project time logs.

If enabled, support configurable daily statuses (for example Present,
Absent, Leave, Holiday, Field Work, Remote Work and Half Day), optional
clock-in/out only where policy requires it, correction reason/history,
and restricted manager views. Do not infer employee productivity from
presence alone. Organizations that do not need staff attendance should
be able to disable this feature without affecting project delivery,
participant attendance or reporting.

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

The Evidence/Document Vault is a useful optional capability, not a
mandatory step for every activity. Organize documents by the records
they relate to (organization, grant, project, activity, event/session,
indicator or report). Project-related documents should be accessible
only to Admins and authorized members of that Project, with narrower
permissions for sensitive material where needed. Support folders or
collections, metadata, version history and permission-aware search.

Optional photos/videos intended for communications or social-media use
may be attached to an activity/event, but media collection must not be a
condition of attendance or participation. Any future public-use or
social-media workflow must include appropriate consent and review.
Evidence verification can be introduced later as a formal workflow;
initial capture/storage must not falsely imply that an item is verified.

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

## 11.4 Hierarchical reporting and exports

Reporting is a core capability and must be detailed, descriptive and
permission-aware. The access hierarchy is:

- **Admin:** organization-wide view across all Projects, Leads,
  Employees, activities, sessions, attendance, budgets, indicators,
  evidence and performance records.
- **Project Lead:** detailed view of the Projects they Lead, including
  their Project Members' assigned work, activity progress, attendance
  records relevant to those Projects, time/work contributions where
  enabled, and project results.
- **Project Employee/Member:** personal view of their own assigned work,
  submissions, progress history and permitted personal attendance/work
  records. They do not automatically gain access to all colleagues'
  individual records.

Useful reporting dimensions include activity completion and timeliness,
work allocation, session attendance, participant reach, project/member
contributions, indicator progress, budget versus expenditure, evidence
status and reporting-period comparisons. Show definitions, time ranges,
filters and data freshness. Do not present attendance as a standalone
measure of employee efficiency or use simplistic rankings without
context. Distinguish team-level aggregates from individual-level
records.

Exports must apply the same permissions and filters as the UI. Store
enough metadata to reproduce a report: - Date range. - Reporting
period. - Filters. - Scope. - Included data/version context. - Exporting
user and timestamp. Support detailed PDF, Excel and CSV outputs where
appropriate, including configurable bilingual attendance registers.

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

Show: - Parent Priority. - Linked Indicators and targets. - Contributing Projects. - Project and Activity operational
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

## 13.2 Funding partners, grants and financial management (important core capability)

Funding partner/donor information is optional for an individual Project,
but the platform should support it as a first-class organizational
capability because NGO projects commonly rely on grants and partner
funding.

Separate these concepts:

- **Funding Partner/Donor:** organization or individual providing funds
  (bilateral/multilateral agency, INGO, local NGO, government body,
  foundation, corporate donor, individual donor or other).
- **Grant/Funding Agreement:** a specific award/agreement with its own
  reference, dates, currency, amount, restrictions, reporting
  requirements and status.
- **Project Funding:** relationship between Projects and Grants. A
  Project may be supported by multiple Grants; a Grant may support
  multiple Projects, subject to recorded allocations.
- **Budget:** approved Project budget and budget lines, potentially
  linked to one or more funding sources.
- **Expenditure:** actual spending, commitments, revisions and
  remaining balance.

Support partner profiles, grant documents, funding periods, donor
reporting deadlines, budget allocations and budget-versus-actual
reporting. Funding is optional at every level; self-funded/internal work
must be representable without inventing a donor. Multiple sources may
apply at the same level. Funding inheritance is downward-only and should
be visible as inherited versus directly assigned. Lower-level funding
may supplement inherited funding. Funding mode should distinguish
donor-funded, self-funded/internal and mixed funding. Do not double-count
an inherited donor when producing consolidated reports; preserve the
level at which the source was actually assigned and any amount allocated
at each level.

Financial data must remain distinct from performance evidence. Do not
infer that spending equals achievement. Budget and expenditure
management is an agreed priority, not merely a speculative future
module.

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

-   Optional employee attendance meter (separate from participant
    attendance and time allocation).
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

## 16.7 Geographic reference data

Maintain searchable Nepal administrative reference data independently
of any map library. Interactive maps, map tiles, routing and road
directions are not part of the agreed product requirement.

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
-   Output (no owner/assignee relation).
-   Indicator.
-   Indicator target/revision.
-   Indicator disaggregation definition.
-   Project-to-Output relationship if multi-output contribution is
    supported.

## Projects and geography

-   Project.
-   Project district coverage.
-   Nepal province/district/local-government/ward reference records.
-   Project membership (one or more Leads and optional Employees;
    contextual per-Project role, membership history and status).
-   Activity.
-   Activity assignment (one or more active Project Members, with one
    primary accountable assignee).
-   Activity update/revision.
-   Milestone and dependency.
-   Activity location(s).

## Events and participants

-   Event details for Event-type Activities.
-   Event Session created initially or ad hoc when a later occurrence is
    ready to be recorded; actual session date is required.
-   Per-session participant attendance status (Present, Partially
    attended, Absent, Excused or configured equivalent).
-   Participant (optional reusable identity record, origin geography
    and non-exclusive organization/community affiliations).
-   Participant registration/relationship.
-   Session attendance (staff-entered; no standard participant
    signature/thumbprint requirement).
-   Attendance aggregate/count record where names are not needed.
-   Attendance correction/history.

## Workforce

-   Optional/configurable employee attendance meter.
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

## Funding and finance

-   Funding partner/donor.
-   Grant/funding agreement.
-   Funding attribution/allocation at Priority, Output, Project and
    Activity levels, with multiple sources and optional/no funding.
-   Downward-only inherited funding attribution and explicit
    lower-level additions/overrides; no upward propagation.
-   Funding mode (donor-funded, self-funded/internal, or mixed).
-   Funding attribution at Priority, Output, Project and Activity levels.
-   Funding inheritance/source assignment records with source level and
    direct-versus-inherited distinction.
-   Funding mode (donor-funded, self-funded/internal, mixed).
-   Grant/funding agreement and grant allocations.
-   Budget.
-   Budget line.
-   Commitment/expenditure.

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

# 18. Existing codebase snapshot --- supplied MEN(6).zip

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
`ProjectMember` is a useful starting point but must be refined to support
one or more Project Leads, optional Project Employees, contextual roles,
Lead-managed membership and membership history. - Output-level person assignments
are not the target authority model; Outputs have no owner. - Current
Activity model is a basic operational task model; Event Sessions and
external participant attendance are not represented in the visible
schema. -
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
-   Confirm Project-scoped authority model with one or more Project Leads.
-   Define centralized permission service.
-   Establish audit conventions.
-   Define API/service patterns and validation.
-   Confirm geography data source and ID strategy.
-   Define record versioning and offline mutation contract.

## Batch 1 --- Strategy and project responsibility foundation

-   Admin-managed Priorities and Outputs; no Output owner field.
-   Strategy-to-Project relationship.
-   One or more mandatory Project Leads (at least one; multiple allowed).
-   Optional Project Employees initially assigned by Admin.
-   Project Leads can manage Project membership thereafter, subject to policy.
-   Project membership history and server-side permission enforcement.
-   Strategy alignment summaries.

## Batch 2 --- Project foundation

-   Project creation and management.
-   Required one-or-more district coverage.
-   Project-to-Output relationship.
-   Project status and dates.
-   Project membership and Lead-controlled team management.
-   Project overview/dashboard.
-   Validate that only active Project Members can be assigned to Activities.
-   Support multiple Activity assignees and one primary accountable assignee.
-   Support the same staff member across multiple Projects with a separate contextual role in each Project.

## Batch 3 --- Activities and Events

-   Operational Activity type.
-   Event Activity type.
-   Meeting/event/workshop classifications with configurable behavior.
-   Initial Event date plus ad-hoc creation of later independently scheduled
    Sessions when staff record the next occurrence; no forced advance schedule.
-   Per-session attendance statuses including Present, Partially attended,
    Absent and Excused.
-   Nepal location hierarchy and project-district restriction.
-   Activity assignments restricted to Project Members; Project Lead
    is default primary accountable person.
-   Session venue, facilitator and notes.

## Batch 4 --- Workforce and participant operations

-   Employee calendar and team calendar.
-   Daily Work Log and time allocations.
-   Employee attendance and correction history.
-   External participant registry with origin village/municipality/
    district/province and non-exclusive organization/community affiliation.
-   Staff-entered attendance without participant signature/thumbprint.
-   Session attendance and unique participant counting.
-   Digital attendance capture/transcription workflow based on the
    supplied form's fields, with Excel export; generated printable/PDF
    layouts may be added later if validated as necessary.
-   Optional employee attendance meter kept separate.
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

## Batch 7 --- Evidence vault and detailed reporting

-   Optional project-scoped document/evidence vault with member-only
    access and version history.
-   Optional photos/videos for communications, with consent controls.
-   Evidence review and later verification workflow.
-   Detailed hierarchical reports: Admin organization-wide, Lead's
    Projects/team, Employee's own records.
-   Attendance, contribution, efficiency-context, indicator and
    financial reporting.
-   PDF, Excel and CSV reporting exports; attendance data export to Excel.
    Generated bilingual attendance-register PDFs are a later optional
    enhancement, not a prerequisite for the digital attendance base.

## Batch 8 --- Offline-first field operation (mandatory capability)

-   Local data store.
-   Durable mutation queue.
-   Idempotent API operations.
-   Conflict detection and resolution.
-   Offline event/session attendance, activity updates and work records.
-   Queued evidence/media uploads.
-   Sync status and user-facing recovery.

## Batch 9 --- Funding, finance and management modules

-   Funding partners and grants.
-   Project-grant allocations.
-   Budget and expenditure monitoring.
-   Risk and issue register.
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

# 22. Agreed decisions and remaining open questions

## 22.1 Agreed product decisions (do not reopen without a reason)

1. MEN is a single-organization platform, initially focused on NGO
   operations in Nepal.
2. Admin creates and manages Priorities and Outputs. Outputs have no
   assigned person-in-charge/owner.
3. Admin creates Projects under Outputs. Every Project has one mandatory
   primary Project Lead.
4. Admin may optionally assign Project Employees at creation. The
   Project Lead may subsequently manage that Project's Employee
   membership; Admin retains organization-wide authority.
5. Only active members of a Project may be assigned to its Activities.
   The Project Lead is the default primary accountable person for a new
   Activity.
6. Event activities support independently scheduled Sessions. Workshop
   sessions may be non-consecutive and attendance is captured separately
   for each session.
7. External participant attendance is entered by authorized staff.
   Standard participant signature/thumbprint collection is removed.
8. Participants may come from another village, municipality, district,
   NGO or community. Origin and affiliation are recorded; outside origin
   is not a reason to reject attendance.
9. Participant demographic data is voluntary, purpose-limited and
   restricted. Aggregate counts are allowed when named identities are
   unnecessary.
10. A generic employee attendance meter is optional/configurable and
    separate from participant attendance and project time allocation.
11. Indicators and measurement are already a primary part of MEN, not a
    newly invented optional module. The existing indicator foundation
    must be strengthened with targets, measurement periods, reporting,
    evidence and verification.
12. Funding and finance support multiple funding partners/sources or no
    external donor at each relevant strategy/delivery level. Funding can
    be attributed to a Priority, Output, Project or Activity. Funding
    attribution inherits downward only: a higher-level source is available
    to lower levels by default, while a source added at a lower level does
    not alter its ancestors. Lower levels may add their own sources.
    Funding mode distinguishes donor-funded, self-funded/internal and
    mixed funding. Project budget/expenditure management is an important
    NGO capability.
13. Offline field operation is mandatory because some Nepal work areas
    have weak or no network connectivity.
14. A project-scoped document/evidence vault is useful but optional for
    organizations/workflows. Project documents are visible only to
    Admins and authorized members, with stricter permissions where
    appropriate.
15. Optional event/activity photos or videos may support communications
    and social-media use, with appropriate consent. Formal verification
    can be added later; captured media is not automatically verified.
16. Reporting is mandatory and detailed, with hierarchical access:
    Admin sees the organization, Project Leads see their assigned Projects
    and teams, and Employees see their own permitted records. Reports may
    include attendance, contributions, delivery timeliness, indicators
    and finance, with context rather than simplistic staff rankings.
    Digital attendance is the initial requirement and must be exportable
    to Excel; field officials may transcribe paper registers later.
17. Geography is structured reference data, not a map-interface
    requirement. Do not add Leaflet, map tiles, routing or road directions
    as part of the agreed scope.

## 22.2 Remaining design questions

1. Whether all Project Leads have identical authority or whether a
   primary/coordinating Lead role is needed for some workflows.
2. Whether Activity assignment permits an unassigned draft before
   publication, while requiring a primary accountable assignee later.
3. Organization-wide Participant Registry matching, duplicate resolution
   and privacy/retention rules. The registry means a reusable directory
   of participant identities/origin details across the organization;
   event/session registration and attendance remain separate records.
   Anonymous/aggregate attendance remains available when identities are
   unnecessary.
4. Which participant demographic fields are enabled for which activity
   purposes and which roles can view them.
5. Whether event registration/expected attendance is needed in addition
   to recording actual attendance, and whether invitation lists are needed.
6. Exact attendance status rules (for example, whether Partially attended
   is duration-based or a simple staff-selected status).
7. Organization fiscal year, reporting calendar and default currency.
8. Budget structure: budget lines, revisions, commitments, actual
   expenditure and approval rules for the first finance release.
9. Grant/funding attribution details: allocation amounts, restrictions,
   funding period validation and reporting treatment for inherited sources.
10. Exact employee attendance policies if the optional meter is enabled.
11. Which event/activity types need formal review or Admin finalization.
12. Whether a Project may contribute to more than one Output; if so,
    governance and reporting implications.
13. File storage provider, retention and backup policy.
14. Offline conflict-resolution rules for concurrent edits to attendance,
    participant details, measurements and project records.
15. Expected staff, project, participant and evidence volumes.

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
7.  Respect the agreed Project-scoped model: Admin owns strategy; each
    Project has one or more Leads and optional Employees; Project roles
    are contextual; Leads manage membership within their Project; Activity
    assignees must be active Project Members.
8.  Preserve the fixed app theme and existing working conventions.
9.  Do not reopen completed authentication work without an actual issue.
10. Do not remove or downgrade the bootstrap Admin account.
11. Keep participant records separate from employee User accounts.
    Attendance is entered by authorized staff per actual Session date;
    later non-consecutive sessions can be created ad hoc from the
    attendance workflow.
12. Keep employee attendance (optional) separate from external participant session
    attendance. Never require participant signatures/thumbprints in the standard register.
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
