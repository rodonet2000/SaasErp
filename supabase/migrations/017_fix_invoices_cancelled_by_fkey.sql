-- Migration 015: Corregir FK de invoices.cancelled_by
-- La migracion 009 referenciaba auth.users(id) (Supabase Auth), pero esta app
-- usa autenticacion propia via JWT + tablas users/profiles. session.userId
-- corresponde a profiles.id, por lo que cancelled_by debe referenciar profiles(id).

ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_cancelled_by_fkey;

ALTER TABLE invoices
  ADD CONSTRAINT invoices_cancelled_by_fkey
  FOREIGN KEY (cancelled_by) REFERENCES profiles(id) ON DELETE SET NULL;
