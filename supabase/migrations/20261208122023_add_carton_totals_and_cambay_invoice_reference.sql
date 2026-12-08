-- Optional values for Inkoop, covered by existing table policies.
-- Representative RPCs select explicit fields and do not expose these values.
alter table public.containers add column total_cartons integer,
  add constraint containers_total_cartons_nonnegative check (total_cartons >= 0);
alter table public.container_suppliers add column invoice_reference text,
  add constraint container_suppliers_invoice_reference_cambay_only check (
    invoice_reference is null or (
      coalesce(lower(btrim(supplier_name)) in ('cambay', 'cambay technopack pvt ltd'), false)
      and char_length(btrim(invoice_reference)) between 1 and 120
      and invoice_reference = btrim(invoice_reference)
    )
  );
