-- Fees are between the school and the parents. The screens already hide them from students, and now the database does too.

alter policy "family reads invoices" on public.fee_invoices
  using ((select app.has_role('parent')) and app.is_family_of(student_id));
alter policy "family reads receipts" on public.receipts
  using ((select app.has_role('parent')) and app.is_family_of(student_id));
alter policy "family reads payments" on public.transactions
  using ((select app.has_role('parent')) and exists (select 1 from public.fee_invoices i where i.id = invoice_id and app.is_family_of(i.student_id)));
alter policy "members read fee structures" on public.fee_structures
  using ((select app.is_member()) and not (select app.has_role('student')));
