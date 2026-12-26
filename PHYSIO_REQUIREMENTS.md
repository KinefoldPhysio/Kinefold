# Physio Manager — Clinical Platform Redesign and Expansion

Act as a senior product engineer, software architect, healthcare UX specialist, and frontend designer. Take ownership of this project and implement it to a production-ready standard.

## 1. Change of Direction — Important

The requirements below come directly from the doctor's review of the **original Physio Manager application**, not the commercial platform we recently developed.

Existing projects:

- `C:\CS\PhysioManager` — Original application
- `C:\CS\physio-manager-platform` — Previously developed commercial platform
- `C:\CS\CustomerAutomation` — Existing customer-facing AI automation system

I want you to use the original Physio Manager as the foundation again.

Create a fresh copy of the original project in a separate directory, preserving the original application and its data. Do not modify or break either previous project.

You may reuse valuable components, architectural improvements, authentication mechanisms, and other implementations from the commercial platform wherever they genuinely benefit the new application.

**Preserve the original application's clinical knowledge, assessment information, patient workflows, and existing useful features.** The doctor has reviewed these features, so they should not be unnecessarily replaced or removed.

We are evolving a doctor-reviewed application into an exceptional clinic management platform, not rebuilding everything blindly.

## 2. Architecture and Technology

Inspect all three existing projects before making architectural decisions.

You have the freedom to:

- Continue with React and significantly improve the UX.
- Retain Capacitor if it remains appropriate.
- Migrate to React Native if it provides a substantial long-term advantage.
- Reuse existing backend services, database structures, and business logic.
- Improve the architecture wherever necessary.

Choose the approach that provides the best balance of performance, maintainability, native experience, development efficiency, and cross-platform compatibility.

Do not migrate technologies simply for the sake of migrating.

The doctor was not satisfied with the current user experience. Therefore, the quality of the new UX is one of the highest priorities.

## 3. Exceptional UI/UX Redesign

Use your available frontend design skills throughout the implementation.

I want a premium, professional clinical application that feels deliberately designed rather than generated from generic dashboard templates.

Focus on:

- Excellent visual hierarchy.
- Clear, efficient clinical workflows.
- Minimal unnecessary clicks.
- Responsive desktop, tablet, and mobile experiences.
- Floating bottom navigation on mobile, where appropriate.
- Professional desktop navigation.
- Smooth, purposeful animations.
- Consistent typography and spacing.
- High-quality light and dark modes.
- Accessible forms and controls.
- Intelligent search.
- Contextual quick actions.
- Excellent loading, empty, success, and error states.

Avoid excessive cards, decorative badges, gradients, clutter, and generic AI-generated visual patterns.

Research successful healthcare and clinic management applications for workflow inspiration, but establish our own distinctive visual identity.

The application should feel effortless to use during a busy working day.

## 4. My Day — Replace the Traditional Dashboard

Replace the generic dashboard with a personalized **My Day** experience.

This should become the daily operational starting point for each user.

Include relevant information such as:

- Today's appointments.
- Upcoming patients.
- Previous appointment summaries.
- Pending clinical documentation.
- Patients requiring follow-up.
- Unconfirmed appointments.
- Rescheduling requests.
- Relevant reminders.
- Quick patient registration.
- Quick session creation.
- Quick access to frequently used actions.

Adapt the experience according to the user's role.

A secretary should see scheduling and administrative priorities, while a physiotherapist should see clinical priorities and upcoming treatments.

Do not turn My Day into another overcrowded analytics dashboard.

## 5. Calendar and Google Calendar Integration

Completely improve the scheduling experience.

Use Google Calendar as inspiration for functionality, organization, interaction quality, and usability, while maintaining our own visual identity.

Support:

- Day, week, and month views.
- Multiple calendars displayed simultaneously.
- Different colors for different practitioners or calendars.
- Multiple Google account connections.
- Google Calendar permission-based sharing.
- Authorized shared calendars.
- Two-way synchronization where supported.
- Calendar visibility toggles.
- Appointment creation and modification.
- Drag-and-drop rescheduling.
- Appointment durations.
- Recurring appointments.
- Appointment status.
- Cancellation and confirmation tracking.
- Practitioner filtering.
- Conflict detection.
- Clinic availability.

Use proper Google OAuth permissions and do not assume access to calendars that users have not authorized.

When selecting a patient appointment, provide a useful clinical preview containing, when authorized:

- Previous session summary.
- Relevant assessment findings.
- Patient progress.
- Treatment response.
- Next session plan.
- Outstanding clinical records.

This should allow the physiotherapist to prepare for an appointment without navigating through multiple screens.

## 6. Simplified Clinic Structure and Permissions

Keep clinic management practical and straightforward.

Do not build an unnecessarily complicated enterprise permission or financial system.

Support the following roles:

### Administrator / Clinic Owner

- Manage the clinic.
- Manage staff and permissions.
- Access authorized clinic financial information.
- Manage assessment templates.
- Manage clinic expenses, inventory, and reports.
- Configure clinic settings.

Allow multiple administrators where needed.

If clinic owners have a financial partnership, allow them to configure simple financial arrangements when relevant. This must remain optional.

### Secretary

- Register new patients.
- Manage appointments.
- Confirm and reschedule appointments.
- Record payments.
- Access necessary administrative patient information.
- Manage relevant customer communications.

The secretary should not have access to confidential assessments, clinical findings, treatment notes, or other unnecessary medical information.

### Senior Physiotherapist

- Manage authorized patients.
- Perform assessments.
- Create and complete treatment sessions.
- Prescribe exercises.
- Review patient progress.
- Access additional clinical permissions where required.

### Junior Physiotherapist

- Manage authorized patients.
- Perform assigned clinical activities.
- Complete clinical documentation.
- Access relevant treatment plans.

Senior and junior physiotherapists should primarily differ through clinical permissions where appropriate.

**Do not introduce mandatory revenue splits, financial commissions, or complicated financial hierarchies for employees.**

Neither role should automatically have access to the clinic's overall financial information.

### Independent Practitioner

Some practitioners may operate independently while renting space at a clinic.

Support a simple arrangement where the practitioner can:

- Link their account to a clinic.
- Use authorized clinic resources.
- Manage their own patients.
- Manage their own financial information.
- Pay either a fixed rental amount or an agreed percentage.

Maintain financial and clinical privacy between the practitioner and clinic. Only information necessary to administer their agreement should be shared.

Avoid turning this into a complicated accounting or payroll system.

All permissions must be enforced at the backend and database level, not merely through hidden frontend elements.

## 7. Centralized Assessment Question Management

Introduce centralized administration of clinical assessment questions.

An authorized administrator should be able to:

- Create assessment questions.
- Edit existing questions.
- Organize questions into categories.
- Configure question types.
- Create assessment templates.
- Publish templates for the entire clinic.
- Reorder questions.
- Enable or disable questions.

All authorized physiotherapists should be able to use the centralized assessment templates.

Physiotherapists should also be able to add patient-specific questions, observations, or supplementary information where needed.

Preserve historical assessments when templates are modified.

Most importantly, retain the original application's existing medical assessment content and clinical knowledge. Use it as the starting point for the centralized system.

Do not require the doctor to manually recreate existing questions.

## 8. Unified Clinical Session Workflow

Improve the entire patient treatment and documentation experience.

Instead of unnecessarily separating related information across different screens, create a cohesive clinical session workflow combining:

- Relevant assessment findings.
- Patient-reported symptoms.
- Clinical observations.
- Treatment performed.
- Patient progress.
- Response to treatment.
- Prescribed exercises.
- Physiotherapist notes.
- Next session plan.

Make previous findings and documentation easy to reference without duplicating records.

Introduce a **Quick Fill** workflow that allows a physiotherapist to efficiently complete patient session documentation, especially when multiple patients are scheduled throughout the day.

Where useful, automatically prepopulate information from previous sessions while ensuring the physiotherapist can review and modify it.

Identify completed appointments that do not have corresponding clinical documentation.

Provide:

- Missing record indicators.
- Incomplete session reminders.
- Quick completion actions.
- Documentation reports.
- Filters for outstanding records.

Avoid forcing physiotherapists through unnecessarily long forms for routine follow-up sessions.

## 9. Interactive Anatomical Body Map

Improve the existing body map and anatomical selection experience.

The physiotherapist should be able to:

- Select multiple muscles simultaneously.
- Select multiple anatomical regions.
- Work with front and back body views.
- Mark specific locations.
- Draw or circle an affected area directly on the body map.
- Record pain, discomfort, or relevant findings for marked areas.
- Save and review previous markings.

Research the most appropriate interaction method and anatomical visualization.

The body map should be clinically useful, responsive, and intuitive on both desktop and touchscreen devices.

Preserve any existing anatomical information that is already useful.

## 10. Exercise Prescription and Patient Portal

Improve the existing exercise system.

Support:

- Searchable exercise library.
- Muscle and body-region filtering.
- Exercise selection.
- Sets, repetitions, duration, and frequency.
- Physiotherapist instructions.
- Patient-specific exercise programs.
- Reusable exercise templates.
- Exercise previews.

Where appropriate, support YouTube video links or embedded demonstrations instead of relying exclusively on our existing animations.

Use legitimate video sources and ensure alternative instructions remain available if a video becomes unavailable.

### Patient-Facing Exercise Page

When a physiotherapist assigns exercises, allow them to share a secure link with the patient through WhatsApp.

The patient should open a professional, mobile-friendly webpage displaying:

- Assigned exercises.
- Video previews.
- Exercise instructions.
- Sets and repetitions.
- Frequency and duration.
- Relevant physiotherapist notes.
- Exercise completion tracking, if appropriate.

The patient must not need to download an application or create a complicated account.

Use secure, revocable access links and prevent exposure of unrelated patient information.

Make this experience exceptionally simple for patients of all ages.

## 11. Customer-Facing AI Assistant

Create a dedicated AI Assistant or Customer Communications section within the platform.

Inspect the existing implementation at:

`C:\CS\CustomerAutomation`

We have already developed a similar automation system for physiotherapy-related customer interactions. Reuse its useful components and logic rather than unnecessarily rebuilding everything.

The customer-facing assistant should support:

- Appointment inquiries.
- Appointment reminders.
- Confirmation requests approximately one day before appointments, with configurable timing.
- Patient confirmations.
- Cancellation requests.
- Rescheduling requests.
- Frequently asked administrative questions.
- Clinic opening hours and location information.
- Appropriate follow-up communications.

### Human Approval

If a patient requests rescheduling, the assistant should be able to identify available alternatives and propose a change.

However, changes that require approval must enter a simple approval workflow for the doctor or secretary.

Provide:

- Pending requests.
- Approve or reject actions.
- Suggested alternative appointment times.
- Conversation history.
- Human takeover when necessary.
- Delivery and communication status.

The assistant must not independently diagnose medical conditions, modify treatment plans, or provide unauthorized medical advice.

Keep the operational experience simple and clearly integrated with the calendar.

## 12. Clinic Financial Management

Expand the existing financial functionality into a practical clinic management system.

Support:

- Patient payments.
- Outstanding payments.
- Clinic income.
- Clinic expenses.
- Recurring expenses.
- Expense categories.
- Payment methods.
- Revenue by practitioner, where authorized.
- Marketing budgets.
- Marketing expenditure.
- Equipment and maintenance expenses.
- Rent and utility expenses.
- Basic profitability analysis.

Financial information should be available only to authorized users.

Do not build a full accounting ERP, payroll engine, or unnecessarily complex financial system. Focus on what a small or medium-sized clinic actually needs.

## 13. Inventory Management

Add a practical clinic inventory system.

Support:

- Medical supplies and consumables.
- Equipment.
- Current stock quantities.
- Stock additions and usage.
- Low-stock alerts.
- Purchase costs.
- Suppliers, when useful.
- Equipment maintenance reminders.
- Relevant inventory expenses.

Integrate inventory with clinic expenses where appropriate, without duplicating information.

The workflow should be straightforward enough for staff to maintain inventory without significant administrative effort.

## 14. Professional Reports and Analytics

Significantly improve the quality of charts, statistics, and reports.

Do not simply generate generic charts because data exists.

Every visualization should answer a meaningful clinical or business question.

### Operational Analytics

- Appointment volume.
- Appointment completion rate.
- Cancellation and no-show rates.
- Patient retention.
- New versus returning patients.
- Practitioner workload.
- Appointment utilization.
- Scheduling trends.

### Clinical Analytics

- Patient progress over time.
- Relevant outcome measures.
- Treatment frequency.
- Documentation completion.
- Missing clinical records.
- Patient follow-up requirements.

### Financial Analytics

For authorized users:

- Revenue trends.
- Expense breakdowns.
- Profitability.
- Outstanding payments.
- Revenue by service.
- Marketing budget utilization.
- Month-over-month and period-over-period comparisons.

### Reports

Support weekly, monthly, and custom-date reports.

Make reports professional, readable, and exportable where appropriate.

Use accurate calculations, meaningful comparisons, clear chart labels, relevant date filters, and appropriate visualizations.

Avoid misleading statistics and distinguish incomplete data from actual results.

## 15. Intelligent Insights and AI Analysis

Add intelligent analysis where it creates genuine value.

Examples:

- Identifying unusual increases in cancellations.
- Detecting patients who may need administrative follow-up.
- Highlighting missing clinical records.
- Identifying underutilized appointment periods.
- Detecting unusual expense changes.
- Summarizing weekly or monthly clinic performance.
- Highlighting meaningful changes in recorded patient outcomes.
- Suggesting operational improvements based on actual clinic data.

Use deterministic analytics for calculations and metrics. Use AI where natural-language interpretation, summarization, or pattern explanation provides additional value.

AI-generated insights must be grounded in actual records, respect user permissions, and clearly distinguish observations from suggestions.

Do not use AI simply as a marketing gimmick. Do not make autonomous clinical decisions.

## 16. Security, Reliability, and Data Preservation

Because this application handles sensitive patient information, prioritize:

- Secure authentication.
- Proper role-based access.
- Clinic and account isolation.
- Database-level authorization.
- Secure storage.
- Protection of confidential medical information.
- Secure patient-sharing links.
- Appropriate activity logging.
- Backup and recovery.
- Reliable synchronization.
- Error handling.

Preserve existing clinical data and provide safe migrations where necessary.

Do not expose real patient data to AI services unnecessarily.

Review any existing integrations and ensure confidential information is handled appropriately.

## 17. Implementation Approach

Before implementation:

1. Inspect the original Physio Manager thoroughly.
2. Understand its clinical content, database, workflows, and existing functionality.
3. Inspect the previously developed commercial platform for reusable improvements.
4. Inspect CustomerAutomation for reusable AI components.
5. Identify existing features that must be preserved.
6. Decide on the best architecture and frontend approach.
7. Establish a coherent design system and improved information architecture.

Then proceed with implementation.

**Do not stop after producing a plan, mockups, or recommendations. Implement the actual working application.**

You have the authority to make sensible engineering and design decisions without asking about every minor detail.

Avoid unnecessary architectural complexity, speculative features, redundant screens, excessive configuration, or additional services that provide little practical value.

Do not introduce paid infrastructure or irreversible changes without approval.

Prioritize complete, reliable workflows over superficial feature counts.

## 18. Testing and Completion

Before considering the project finished:

- Test existing and newly implemented functionality.
- Verify role-based permissions and data isolation.
- Test Google Calendar integration.
- Test appointment-to-session workflows.
- Test missing clinical documentation detection.
- Test financial privacy.
- Test patient exercise-sharing links.
- Test AI appointment approval workflows.
- Verify analytics and financial calculations.
- Review responsive layouts.
- Verify that the original projects remain unchanged.
- Fix discovered issues rather than merely documenting them.

Clearly identify any external credentials, API approvals, production integrations, or configuration that still require action from me.

Do not represent mocked, simulated, or incomplete integrations as operational.

## Final Objective

Create an exceptional physiotherapy and clinic management platform that preserves the medical value of the original application while substantially improving its usability, intelligence, operational efficiency, and commercial potential.

The application should feel like a cohesive product built specifically for physiotherapists, secretaries, clinic owners, and patients — not a collection of unrelated management features.

Make the best decisions independently. Use your frontend design skills extensively. Research where necessary. Be ambitious about quality, but disciplined about complexity.

**Simple to use. Powerful underneath. Clinically practical. Commercially ready.**