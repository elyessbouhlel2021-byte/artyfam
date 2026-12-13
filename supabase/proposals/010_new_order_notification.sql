-- PROPOSAL 010: email notification for NEW orders. NOT APPLIED: review first.
-- One cart = several rows in public.orders sharing one reference.
-- A deferred constraint trigger fires after the whole checkout transaction,
-- and writes ONE outbox row per reference. place_order_tn is not touched.

alter table public.notification_outbox
  add column if not exists body_html text;

create or replace function public.html_escape(p_text text)
returns text
language sql
immutable
as $function$
  select coalesce(
    replace(replace(replace(replace(replace(p_text, '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'), '''', '&#39;'),
    ''
  )
$function$;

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

create or replace function public.build_order_summary_html_by_reference(p_reference text)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  r public.orders;
  l record;
  v_rows text := '';
  v_total numeric := 0;
  v_phone_digits text;
  v_wa_link text;
begin
  select * into r from public.orders
   where reference = p_reference
   order by created_at, id
   limit 1;
  if not found then
    return null;
  end if;

  for l in
    select o.qty, o.unit_price, o.total_price, o.color, o.size, p.name_fr
    from public.orders o
    left join public.products p on p.id = o.product_id
    where o.reference = p_reference
    order by o.created_at, o.id
  loop
    v_total := v_total + coalesce(l.total_price, 0);
    v_rows := v_rows ||
      '<tr>' ||
      '<td style="padding:8px 0;border-bottom:1px solid #eee;">' ||
        public.html_escape(coalesce(l.name_fr, '(produit)')) ||
        case when l.color is not null or l.size is not null then
          '<br><span style="color:#777;font-size:12px;">' ||
          public.html_escape(trim(both '/' from coalesce(l.color,'') || '/' || coalesce(l.size,''))) ||
          '</span>'
        else '' end ||
      '</td>' ||
      '<td style="padding:8px 0;border-bottom:1px solid #eee;text-align:center;">x' || l.qty || '</td>' ||
      '<td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;">' || coalesce(l.total_price::text,'?') || ' DT</td>' ||
      '</tr>';
  end loop;

  v_phone_digits := regexp_replace(coalesce(r.customer_phone,''), '[^0-9]', '', 'g');
  v_wa_link := case when v_phone_digits <> '' then 'https://wa.me/216' || v_phone_digits else null end;

  return
    '<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,Helvetica,sans-serif;">' ||
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f5;padding:24px 0;"><tr><td align="center">' ||
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;">' ||
    '<tr><td style="background:#1a1a1a;padding:20px 24px;">' ||
      '<img src="https://elyessbouhlel2021-byte.github.io/artyfam/famelio-dark.png" alt="FAMELIO SHOP" height="28" style="display:block;">' ||
    '</td></tr>' ||
    '<tr><td style="padding:24px;">' ||
      '<p style="margin:0 0 4px;color:#888;font-size:13px;">Nouvelle commande</p>' ||
      '<h1 style="margin:0 0 20px;font-size:22px;color:#111;">' || public.html_escape(p_reference) || '</h1>' ||
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f9f9f9;border-radius:6px;margin-bottom:20px;">' ||
      '<tr><td style="padding:16px;font-size:14px;color:#333;line-height:1.6;">' ||
        '<strong>' || public.html_escape(coalesce(r.customer_name,'(sans nom)')) || '</strong><br>' ||
        case when v_wa_link is not null then
          '<a href="' || v_wa_link || '" style="color:#128C7E;text-decoration:none;">' || public.html_escape(r.customer_phone) || ' (WhatsApp)</a><br>'
        else coalesce(public.html_escape(r.customer_phone), '') || '<br>' end ||
        public.html_escape(coalesce(r.customer_address,'')) ||
        case when r.governorate is not null then ', ' || public.html_escape(r.governorate) else '' end ||
        case when r.delegation is not null then ', ' || public.html_escape(r.delegation) else '' end ||
      '</td></tr></table>' ||
      case when r.notes is not null and r.notes <> '' then
        '<p style="font-size:13px;color:#b45309;background:#fffbeb;border-radius:6px;padding:10px 12px;margin:0 0 20px;">Note: ' || public.html_escape(r.notes) || '</p>'
      else '' end ||
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;color:#333;">' ||
      '<tr><td style="padding-bottom:8px;border-bottom:2px solid #111;font-weight:bold;">Article</td>' ||
      '<td style="padding-bottom:8px;border-bottom:2px solid #111;text-align:center;font-weight:bold;">Qté</td>' ||
      '<td style="padding-bottom:8px;border-bottom:2px solid #111;text-align:right;font-weight:bold;">Prix</td></tr>' ||
      v_rows ||
      '<tr><td colspan="2" style="padding-top:12px;font-weight:bold;">Total</td>' ||
      '<td style="padding-top:12px;text-align:right;font-weight:bold;font-size:16px;">' || v_total::text || ' DT</td></tr>' ||
      '</table>' ||
    '</td></tr>' ||
    '<tr><td style="background:#fafafa;padding:16px 24px;font-size:12px;color:#999;">FAMELIO SHOP — notification automatique</td></tr>' ||
    '</table></td></tr></table></body></html>';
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

  insert into public.notification_outbox (event_type, order_id, to_email, subject, body, body_html)
  values (
    'order_created',
    new.id,
    v_email,
    v_subject,
    public.build_order_summary_by_reference(new.reference),
    public.build_order_summary_html_by_reference(new.reference)
  );
  return null;
end $function$;

revoke all on function public.build_order_summary_by_reference(text) from public, anon, authenticated;
revoke all on function public.build_order_summary_html_by_reference(text) from public, anon, authenticated;
revoke all on function public.trg_notify_new_order_by_reference() from public, anon, authenticated;
revoke all on function public.html_escape(text) from public, anon, authenticated;

drop trigger if exists trg_orders_notify_new on public.orders;
create constraint trigger trg_orders_notify_new
  after insert on public.orders
  deferrable initially deferred
  for each row
  execute function public.trg_notify_new_order_by_reference();