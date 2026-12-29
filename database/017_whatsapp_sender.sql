-- Numbers only. Account credentials and authorized clinic bindings stay in Express.
-- A null selection uses the practice's original server-configured business number.
alter table pm.practices add column whatsapp_sender text
  check(whatsapp_sender ~ '^\+[1-9][0-9]{6,14}$');
alter table pm.messages add column business_number text
  check(business_number ~ '^\+[1-9][0-9]{6,14}$');
alter table pm.conversations add column last_sender text
  check(last_sender ~ '^\+[1-9][0-9]{6,14}$');
-- Existing own_practice and manage_practice RLS policies still apply.
grant select(whatsapp_sender),update(whatsapp_sender) on pm.practices to pm_runtime;
grant insert(business_number) on pm.messages to pm_runtime;
-- Do not let a staff reply borrow another sender's conversation window.
create policy sender_matches_window on pm.messages as restrictive for insert to pm_runtime
  with check (
    (direction='call' and business_number is null) or
    (direction='out' and business_number is not null and exists (
      select from pm.conversations c where c.org_id=pm.org() and c.patient_id=messages.patient_id
        and c.last_sender=messages.business_number and c.last_inbound>now()-interval '24 hours'
    ))
  );
