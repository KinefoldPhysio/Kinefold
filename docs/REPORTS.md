# Reports and operations

Use My Day to act on current work and Reports for trends. Dates are local to the practice. Choose Day, Week (Monday start), Month or a custom period of up to 366 days. On a phone use Filters to change period or practitioner. Arrows step through calendar periods. The central date button returns to the current one.

## Who can see what

| Access | Activity | Clinical | Finances |
| --- | --- | --- | --- |
| Owner or administrator | Practice and practitioner | Team documentation counts and assigned case data only | Practice and practitioner collections |
| Reception | Practice and practitioner | None | No financial reports. Payments is a separate front desk function |
| Senior or junior | Own schedule | Own work with authorized cases | None |
| Independent practitioner | Own practice | Own practice | Own practice |

All requests use the actor's row-level policies. The clinical team summary is an aggregate count of completed bookings and documentation states. It contains no chart content. Selecting a practitioner restricts the appointment, visit and patient collection figures. Clinical visits remain subject to patient assignments. Additional administrative permissions never grant read access to unassigned clinical text.

## Calendar and retention

- The comparison for a custom interval is the preceding interval of equal length. An active week or month ends today. Compare with the same elapsed days of the previous calendar week or month, capped at its last day. Completed calendar months can have different lengths. Both ranges are visible.
- Volume includes cancelled visits and no-shows. All three attendance rates divide by the sum of completed, cancelled and no-show visits. Unresolved statuses remain visible separately. Hidden and unlinked external calendar overlays do not reserve a treatment slot.
- Booked time counts the scheduled duration of open or completed appointments. The denominator is current clinic hours intersected with each current practitioner's hours, less blocked minutes. No utilization figure is available if the denominator is zero or booked plus blocked minutes exceed configured time. Historical roster or hour changes can affect comparisons. This estimate is unsuitable for payroll. [Jane scheduled and booked hours](https://jane.app/guide/hours-scheduled-booked-report) informed the distinction between booked time and care delivered.
- New patients had their first completed appointment within the selected scope. Other attendees count once as returning. The prior-period return rate is the share of distinct patients attending in the previous period who also attended in this one. It is sensitive to period length and frequency of treatment. A discharged patient may have no reason to return.
- Review unresolved attendance directly in the calendar. An increase in cancellations is called out when both periods have at least five resolved appointments and the rate rises by at least ten percentage points. A low-use weekday is suggested only with five or more recorded appointments, three occurrences of the weekday, six hours of capacity and less than 35% use. These are operational prompts. There is no statistical significance claim or generative service.

## Documentation and outcomes

Completed appointments form the denominator. Linked notes have one of three states — complete, draft or missing. Standalone records are shown separately and never count against appointment coverage. The reporting and clinical views link into date-filtered work. Historical assignments may restrict which notes an individual can open.

Frequency divides authorized completed records by distinct patients seen in those records. The pain comparison averages each patient's first and latest observed values, including zero, for people with at least two different observation dates in the interval. Each contributes once. Adherence is the mean of patient-specific averages for recorded self-reports. Missing readings stay missing. The results do not establish causality, diagnosis or treatment effectiveness. My Day handles current follow-ups regardless of the selected historical period.

## Cash and costs

Record payments even if the clinician will finish the visit later. Charges keep their service dates and versioned payment changes. Split receipts count individually on each collection date. Outstanding is the current unpaid amount for services dated in the selection. An unconfirmed legacy status or an undated historical receipt is flagged separately. A new payment can reduce a prior service balance without changing an earlier cash total.

Practice income is dated patient collections plus confirmed room rent. Subtract paid expenses to obtain net cash. Margin divides net cash by income when income is positive. Taxes, inventory depreciation, accruals, payroll and bank reconciliation are outside this calculation. Recorded amounts are integer USD cents throughout. Practitioner views exclude clinic costs and rent.

Add optional purchase or service cost in Inventory. The inventory ledger keeps the before and after quantities, recording date, actor and movement order. Physical counts replace the on-hand quantity, restocks add and use or disposal subtracts. Expiring items and servicing dates prompt a reminder within 30 days. Expired lots cannot be recorded as used after expiry. A voided cost remains in history and leaves the stock movement untouched.

Recurring expenses create reminders. Recording one adds the confirmed amount, method and paid date and advances the due date. Skipping advances without posting. A January 31 monthly due date rolls to February's final day and then March 31. A monthly marketing budget is compared with paid marketing costs for an interval starting on the first of that month. Paid spending at least 25% higher than a nonzero prior period prompts a review. No expense is predicted.

Room rental is optional. A fixed amount covers a calendar month with no automatic proration. Percentage rent uses the private practitioner's dated patient receipts for the month on and after the agreement start date. Review the month before submitting. The host can infer approximate total receipts from a percentage. It receives the payment amount, date, month and method only. A confirmed entry is final, credited to the host and posted once as a protected expense in the private office. Decline or withdraw mistakes before confirmation. Agree any later adjustments separately. This application never transfers funds.

## Exports

CSV contains ISO dates and numeric daily totals for the selected view. No patient, visit or practitioner identifiers, service names or clinical free text are interpolated. This limits accidental disclosure and avoids [spreadsheet formula injection](https://community.owasp.org/attacks/CSV_Injection). The printable browser view includes the selected period, clinic, authorized practitioners and service labels. Check labels and recipients before sharing. Small groups may be identifying. Files saved by a user outside the app are subject to that user's storage and retention controls. Native CSV sharing uses temporary cache storage and requests deletion after closing the share sheet.

On a phone, **Print daily totals** prints the selected report's daily rows. The full report layout is available from the browser. **Print receipt** includes patient and provider details and dated payments. Inspect the preview and verify the recipient before printing or saving.

For a completed program, use **Print exercises** at the visit. The handout includes only the practice contact, date, program instructions, illustrated positions for library movements, doses, and a place to record activity. Custom exercises use their written instructions. No exercise access token, patient identifier field, chart history, or payment data is added. Check the free text, dose and exercise illustrations with the patient before handing over the plan. Saved or printed copies remain available after a web link expires or is revoked. The clinic controls the choice of printer, recipient and retention of any generated file or spool.

