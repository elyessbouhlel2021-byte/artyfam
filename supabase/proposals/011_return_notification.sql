-- PROPOSAL 011: one email per RETURNED product line. Review before running.
-- Requires 009 (return columns) and 010 (html_escape, body_html).
-- admin_return_orders is not modified. A failed notification never blocks a return.

begin;

alter table public.notification_outbox
  drop constraint if exists notification_outbox_event_type_check;
alter table public.notification_outbox
  add constraint notification_outbox_event_type_check
  check (event_type in ('order_created', 'order_deleted', 'admin_login', 'order_returned'));

create or replace function public.trg_notify_order_return()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_email text;
  v_name text;
  v_variant text;
  v_state text;
  v_body text;
  v_html text;
begin
  begin
    select notification_email into v_email
      from public.notification_settings where id = 1;

    select name_fr into v_name
      from public.products where id = new.product_id;
    v_name := coalesce(v_name, '(produit)');

    v_variant := concat_ws('/', nullif(new.color, ''), nullif(new.size, ''));

    v_state :=
      case when new.return_received then 'Reçu' else 'Pas encore reçu' end ||
      case when new.return_defective then ', défectueux' else '' end;

    v_body :=
      'Retour produit - ' || new.reference || E'\n\n' ||
      'Article: ' || v_name ||
        case when v_variant <> '' then ' (' || v_variant || ')' else '' end || E'\n' ||
      'Quantité: ' || new.qty || E'\n' ||
      'Montant: ' || coalesce(new.total_price::text, '?') || ' DT' || E'\n' ||
      'État: ' || v_state || E'\n' ||
      'Client: ' || coalesce(new.customer_name, '(none)') || E'\n' ||
      'Téléphone: ' || coalesce(new.customer_phone, '(none)') ||
      case when new.return_note is not null then E'\nNote: ' || new.return_note else '' end;

    v_html :=
      '<!DOCTYPE html><html><body style="margin:0;padding:24px 0;background:#f5f5f5;font-family:Arial,Helvetica,sans-serif;">' ||
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">' ||
      '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;">' ||
      '<tr><td style="background:#1a1a1a;padding:20px 24px;">' ||
        '<img src="https://elyessbouhlel2021-byte.github.io/artyfam/famelio-dark.png" alt="FAMELIO SHOP" height="28" style="display:block;">' ||
      '</td></tr>' ||
      '<tr><td style="padding:24px;font-size:14px;color:#333;line-height:1.6;">' ||
        '<p style="margin:0 0 4px;color:#888;font-size:13px;">Retour produit</p>' ||
        '<h1 style="margin:0 0 20px;font-size:22px;color:#111;">' || public.html_escape(new.reference) || '</h1>' ||
        '<p style="background:#f9f9f9;border-radius:6px;padding:16px;">' ||
          '<strong>' || public.html_escape(coalesce(new.customer_name, '(sans nom)')) || '</strong><br>' ||
          public.html_escape(new.customer_phone) || '</p>' ||
        '<p style="border-top:2px solid #111;border-bottom:1px solid #eee;padding:12px 0;">' ||
          '<strong>' || public.html_escape(v_name) || '</strong><br>' ||
          case when v_variant <> '' then public.html_escape(v_variant) || '<br>' else '' end ||
          'Quantité: x' || new.qty || '<br>' ||
          'Montant: <strong>' || coalesce(new.total_price::text, '?') || ' DT</strong><br>' ||
          'État: ' || v_state ||
        '</p>' ||
        case when new.return_note is not null then
          '<p>Note: ' || public.html_escape(new.return_note) || '</p>'
        else '' end ||
      '</td></tr>' ||
      '<tr><td style="background:#fafafa;padding:16px 24px;font-size:12px;color:#999;">FAMELIO SHOP — notification automatique</td></tr>' ||
      '</table></td></tr></table></body></html>';

    insert into public.notification_outbox (event_type, order_id, to_email, subject, body, body_html)
    values ('order_returned', new.id, v_email, 'Retour produit ' || new.reference, v_body, v_html);
  exception when others then
    raise warning 'return notification failed: %', sqlerrm;
  end;
  return null;
end $function$;

revoke all on function public.trg_notify_order_return() from public, anon, authenticated;

drop trigger if exists trg_orders_notify_return on public.orders;
create trigger trg_orders_notify_return
  after update of status on public.orders
  for each row
  when (new.status = 'returned' and old.status is distinct from 'returned')
  execute function public.trg_notify_order_return();

commit;
