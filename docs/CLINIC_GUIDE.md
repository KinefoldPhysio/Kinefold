# Kinefold clinic guide

Use this guide for the website and the React Native app. Open **More** on a phone for tools outside the main tabs. The menu reflects your clinic role. The website also has a guided tour in Settings and workspace search with Ctrl K or Command K.

## Open the practice

**First owner** Create a clinic account, complete email verification when requested, enter your name and practice name, then open Settings. Confirm the time zone, working hours, contact number, address and public administrative FAQ. For a clinic in Lebanon use Asia/Beirut. Check that the clinic's local day is correct before entering visits.

**Invited colleague** Sign up with the exact invited address, sign in and accept the listed invitation. If it is missing, recheck the email and ask the administrator to check its expiry. Avoid creating a second practice by mistake.

**Security** Use separate logins. Use account recovery from sign-in if needed. When verification is enabled, enter the current authenticator code. Review trusted devices and remove lost devices from security settings. Enable device protection on a supported phone. Review Appearance to choose system, light or dark mode. Sign out before handing a device to someone else.

## Team, access and rooms

- Administrators manage the clinic, staff, schedules, templates, operating costs and reports. They can see clinical notes for their assigned or covering patients.
- Secretaries register patients, manage bookings, collect charges and handle administrative conversations. They cannot read clinical charts or raw private messages.
- Senior physiotherapists document assigned care, prescribe programs and handle eligible payments.
- Junior physiotherapists document assigned care. An administrator must explicitly allow prescribing.
- Independent practitioners keep a separate practice. They share the agreed rooms and rental arrangements. Clinical records stay separate.

In **Team**, choose **Invite member**, enter a name and email, select a role and review working hours and calendar color. Copy or share the invitation instructions yourself. The invitation lasts seven days. Withdraw mistakes, edit permitted team members, suspend departing staff and check recent activity. Roles are presets. The app has no custom role builder.

A treatment room is a physical space used for scheduling. In **Settings** open **Treatment rooms**, add a room and choose whether it can be booked and shared with linked practitioners. Disable a room to stop new bookings. Review existing bookings separately.

## Morning checklist

Open **My Day** and check today's schedule and **Needs attention**. Work through proposed changes and replies, visits needing attendance updates, upcoming confirmations, overdue follow-ups, missing documentation and drafts. Where permitted, review outstanding money, stock and equipment alerts, rent confirmations and recurring expenses. Open the item to act on it. An empty list only describes the current account's visibility.

## Registration and records

1. Search **Patients** by name or phone before creating a record. Confirm identity using more than the name. Check duplicate warnings.
2. Choose **New patient**. Select the phone country and enter the local number or paste an international number. Check the +961 prefix for Lebanon. Enter age, referral, primary practitioner and any covering clinician. Record permission for appointment messages separately.
3. Authorized clinicians can record diagnosis, symptoms, medication, relevant history, imaging, pain management, goals and assessment answers. Preserve previous clinical information when editing. Leave unknown values unanswered.
4. Open the profile to read the next-session reminder, prior response, clinical information, assessment and pain trends, session history, upcoming bookings and payment reminders. Use the available Call, Messages, Appointment or Record visit actions.
5. Archive inactive patients and use the status filter to find them again. Review retention obligations with the clinic before deleting a patient or visit. Check the selected person, dependencies and warning carefully.

## Assessment templates

Open **Assessment templates** to build a questionnaire. Start blank, use the example or review an available legacy import. Name the template, organize questions into categories, choose the answer type and review required answers before publishing. Check it under a patient with a fictional record first. Review historical answers before changing an assessment. Existing snapshots preserve the questions used at the time. Only import a reviewed template without identifying details. See [original data transfer](IMPORT.md) for migration operations.

## Calendar and booking

- Switch Day, Week or Month. Use Today or choose the displayed date. Filter calendars or practitioners, check room bookings and show cancelled or missed visits when needed.
- In date fields swipe the calendar or use the arrows. Tap the month title to scroll through months and years, confirm the month, then choose a day. Check the selected day before saving. Yesterday, Today and Tomorrow appear when allowed. Use Clear on optional fields. On the website arrow keys move by day or week, Page Up and Page Down change months, and Escape dismisses the picker.
- Choose **Appointment** or a free time. Select patient visit or blocked time. Confirm practitioner, patient, service, date, time, duration, room and status. A suggested time is available only at the moment of the check. If a conflict appears, refresh availability and select another time.
- For recurring appointments, set the interval and total number of visits. Verify the series after saving. When changing or cancelling, check whether the action includes later appointments.
- Open the booking to confirm, check in, mark completed, record a no-show or cancel. To move it, reschedule or drag and review the proposed time on desktop. Completing attendance and completing the visit note are separate tasks.
- Connect Google Calendar only when configured. Use read-only access for an overlay. For two-way sync choose a writable calendar and link the booking explicitly. Verify similar names before linking, compare conflicting times and review sync errors. A private Google event alone does not reserve clinic resources. See [calendar operations](CALENDAR.md).

## Conduct a visit

Start from the appointment to link the note and avoid duplicate charges. For an unbooked visit open the patient and select **Record visit**. Verify patient and visit date. Review the previous plan. Use **Quick Fill** selectively to bring over applicable details into empty fields and check them against today's observations.

Record reported symptoms, pain score, MSK ultrasound findings if available, assessment, pain management, treatment, response, clinical notes, exercises and the next-session plan. Choose a follow-up date to surface a reminder when no suitable appointment exists. It does not book the patient. Enter payment only if authorized.

Save a draft to continue later. Open **Visits** to filter recorded visits, missing notes or drafts. Complete the note after review. Reopen it to verify findings, plan and payment, arrange the next appointment or review revisions. If another person updated the record, refresh and compare changes before saving again.

## Body map and recovery

1. Open **Body map**. Select Front, Back, Left or Right. Verify the patient's side using the diagram labels.
2. Pinch with two fingers or use plus and minus for up to 5× magnification. Press the percentage to reset. Use the hand to pan while drawing. With Point selected, drag empty space when zoomed to move the view.
3. Tap **Point** for a location. With **Circle**, tap for a small circle, drag from the center to set a radius or trace an area to fit an ellipse. Choose **Draw** for a freehand path. Lift your finger to finish.
4. Select the numbered finding, verify region and side, then enter symptom, intensity and any notes. A proposed label requires clinician review. Drag the number with Point to move a current mark. Use Undo to recover an accidental move or removal. Review older imported atlas findings without repositioning them.
5. On web, focus the map and use +, minus or 0 for zoom. Use arrows to reposition the active mark or Shift and arrows to pan. Check the saved visit. Printing uses the complete figure irrespective of screen zoom.
6. Add a measurement with a stable name and unit, its value and an optional target. Enter the reported exercise adherence and functional milestone if available. Reuse the same name and unit on future visits to compare results. Patient-reported adherence and plan checkmarks are different sources.

## Home exercises

Browse the exercise library by region, search and review the demonstration and instructions before prescribing. Where available, use the selected region as a starting filter. Check each exercise independently. An unavailable video needs a reviewed alternative. External videos open through the publisher.

Add exercises during the visit, reuse a program template or enter a custom exercise. Set appropriate repetitions, sets, seconds, frequency, resistance, modifications and patient instructions. Save the completed visit. Review the plan before printing or creating a private link. Verify permission, recipient and expiry. Share with the intended recipient using the available share options. A manually shared WhatsApp link is separate from automatic messaging.

**Patient instructions** Open the link or use **Open my exercise plan** in the app. No staff account is needed. Read the prescribed instructions, review demonstrations and mark completed exercises for the day. Ask the practitioner for a replacement if access has ended. Keep the link private. Anyone holding it can see that plan and check off exercises.

**Clinician review** Review recent checkmarks on the relevant version. A missing checkmark provides no proof that an exercise was missed. Revoke a lost link immediately. Creating a replacement ends access through the previous link. A downloaded or printed copy cannot be withdrawn remotely.

## Messages and calls

Search for the patient, verify identity and check the conversation. Log a call or submit a phone change request. Review the original and proposed time, confirm agreement if staff choose a different time and approve or decline. Only approval changes the booking. If a time was taken, offer another. A proposed time is never a reservation.

An administrator can select a provisioned WhatsApp sender in Settings and set reminder timing. The clinic phone displayed to patients is separate from an approved sender. Automatic messaging requires a configured provider, a unique matching number and consent. When the channel is unavailable, use the approved phone workflow.

- The assistant handles administrative requests. Try **HOURS**, **LOCATION**, **FAQ**, **APPOINTMENTS**, **CONFIRM**, **RESCHEDULE**, **CANCEL**, **HUMAN** or **STOP**. Examples include **وين العيادة**, **إمتى موعدي**, **تغيير الموعد** and **Mon prochain RDV**. A numbered reply picks a preference only.
- Use takeover to respond personally. Resume automation once handled. Only authorized treating staff can see private incoming text. Do not use this inbox for emergencies or clinical advice.
- Check the delivery state. Outside the reply window, when a reply is suppressed, or when delivery is uncertain, verify with staff before trying another channel. Log follow-up and mark handled. Respect opt-outs. See [messaging setup](MESSAGES.md).

## Payments and receipts

Open **Payments**, find the correct completed appointment or visit and verify the charge against its history. Enter the amount received in USD, payment method and collection date. For partial payment enter only the amount actually received. Check the remaining balance and open the receipt to print or share through an authorized channel. If payment status is unknown, reconcile the original record before collecting again. Check the history before correcting an entry.

This is a record of money collected. It does not process card payments. The app uses USD. Do not record a Lebanese pound amount in the dollar field. Agree on the clinic's conversion, accounting and receipt procedures with the responsible manager.

## Inventory and equipment

Open **Inventory** and add a consumable or equipment item. Set quantity, unit, threshold, location, supplier, lot or service details as applicable. Check the opening date and cost before confirming. A linked expense must be counted only once.

Use **Use stock** for consumption, **Restock** for a delivery and **Correct count** after a physical count. Review movement history. For equipment, record the service date, cost and next service. Check low stock, expiry and service alerts in Inventory and My Day. Review an expired item with the responsible staff member.

## Expenses, budgets and rent

Use **Expenses** to enter a paid cost with its category, vendor, date, method and amount. Check linked costs before adding a duplicate. Use the correction or void action where available and retain the reason. Set the marketing budget by month and compare spending with the limit.

For repeat costs set an expected amount, interval and first due date. Record the actual payment when paid. Skip one occurrence or stop the schedule as appropriate. A due reminder alone does not count as paid spending.

For independent rental agreements confirm the fixed monthly amount or percentage of collections before acceptance. Select the correct rental month, check the quote, report payment and verify the other party confirms receipt. Review payment history. Withdraw a mistaken pending entry or decline an incorrect request. Check the linked expense before entering anything manually.

## Reports and closing the day

Select the report type, team member if available, and day, week, month or custom interval up to 366 days. A week starts Monday. Resolve missing attendance, notes and collection dates before interpreting totals. Compare equivalent periods and check what is still in progress. Filter the source records to investigate an unusual total.

Reception has activity reports. Clinicians review their own schedule and authorized cases. Administrators also see team and finance totals. Clinical trends depend on recorded measurements and consistent units. Cash margin reflects recorded money in and out. For definitions, scope and exports see [Reports](REPORTS.md). Keep downloaded CSVs in approved storage.

## Troubleshooting

- **No connection** Check the network and retry. Wait for save confirmation. Reopen the item before repeating a payment, booking or stock movement. Unsaved edits can be lost on exit. There is no background offline submission queue.
- **Access changed** Sign in again and ask the administrator to confirm clinic membership, assignment, coverage and suspension. Never use another staff member's account.
- **No video or invalid exercise link** Verify publisher access and expiry. Contact the prescriber for a replacement. Do not forward the link to support.
- **Private information sent to the wrong person** Revoke any active link, notify the clinic's responsible contact immediately and follow its incident process. Keep identifiers, patient images and messages out of ordinary support tickets.
