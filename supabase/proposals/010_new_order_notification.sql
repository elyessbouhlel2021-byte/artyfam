-- PROPOSAL 010: email notification for NEW orders. NOT APPLIED: review first.
-- One cart = several rows in public.orders sharing one reference.
-- A deferred constraint trigger fires after the whole checkout transaction,
-- and writes ONE outbox row per reference. place_order_tn is not touched.

create or replace function public.build_order_summary_by_reference(p_reference text)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  r public.orders;
  l record;
  v_lines text := '';
  v_total numeric := 0;
begin
  select * into r from public.orders
   where reference = p_reference
   order by created_at, id
   limit 1;
  if not found then
    return 'Order ' || p_reference || ' not found.';
  end if;

  for l in
    select o.qty, o.unit_price, o.total_price, o.color, o.size, p.name_fr
    from public.orders o
    left join public.products p on p.id = o.product_id
    where o.reference = p_reference
    order by o.created_at, o.id
  loop
    v_total := v_total + coalesce(l.total_price, 0);
    v_lines := v_lines || '- ' || coalesce(l.name_fr, '(unknown)')
      || coalesce(' (' || l.color || coalesce('/' || l.size, '') || ')', '')
      || ' x' || l.qty
      || ' @ ' || coalesce(l.unit_price::text, '?')
      || ' = ' || coalesce(l.total_price::text, '?') || E'\n';
  end loop;

  return
    'Reference: ' || p_reference || E'\n' ||
    'Created: ' || coalesce(r.created_at::text, '(none)') || E'\n' ||
    'Market: ' || coalesce(r.market, '(none)') || E'\n' ||
    'Customer name: ' || coalesce(r.customer_name, '(none)') || E'\n' ||
    'Customer phone: ' || coalesce(r.customer_phone, '(none)') || E'\n' ||
    'Address: ' || coalesce(r.customer_address, '(none)') || E'\n' ||
    'Governorate: ' || coalesce(r.governorate, '(none)') || E'\n' ||
    'Delegation: ' || coalesce(r.delegation, '(none)') || E'\n' ||
    'Notes: ' || coalesce(r.notes, '(none)') || E'\n' ||
    E'\n' || 'Articles:' || E'\n' || v_lines ||
    E'\n' || 'Total: ' || v_total::text;
end $function$;

create or replace function public.trg_notify_new_order_by_reference()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_email text;
  v_subject text;
begin
  if new.reference is null then
    return null;
  end if;

  v_subject := 'Nouvelle commande ' || new.reference;

  -- already notified for this reference (another row of the same cart)
  if exists (
    select 1 from public.notification_outbox
     where event_type = 'order_created' and subject = v_subject
  ) then
    return null;
  end if;

  select notification_email into v_email
    from public.notification_settings where id = 1;

  insert into public.notification_outbox (event_type, order_id, to_email, subject, body)
  values (
    'order_created',
    new.id,
    v_email,
    v_subject,
    public.build_order_summary_by_reference(new.reference)
  );
  return null;
end $function$;

revoke all on function public.build_order_summary_by_reference(text) from public, anon, authenticated;
revoke all on function public.trg_notify_new_order_by_reference() from public, anon, authenticated;

drop trigger if exists trg_orders_notify_new on public.orders;
create constraint trigger trg_orders_notify_new
  after insert on public.orders
  deferrable initially deferred
  for each row
  execute function public.trg_notify_new_order_by_reference();