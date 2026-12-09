-- Display Walls — MARKETING'S CHECKLIST, AND ITS APPROVAL (Alex Mattos, 9 Dec 2026).
--
-- After the take-off is sent, Marketing goes through everything one last time
-- and writes it down in a spreadsheet. That spreadsheet gets a drawer of its
-- own on step 4, "Checklist", and beside it somebody records that it was seen
-- and APPROVED: by whom, who recorded it, and when.
--
--   * The approver is a NAME. The people who usually approve (Alexandra,
--     Keicyane, Alex) are not all in the module, so whoever records the
--     approval says who gave it — as the take-off's lines already work.
--   * The approval is of ONE VERSION (the row of wall_files). A new version of
--     the checklist is a new row and starts not approved; the version before
--     it keeps what it had, as a record.
--   * Whoever may add to the drawer records an approval and takes one back.
--
-- ADDITIVE: one more kind of document, three columns that are empty until an
-- approval is recorded, two functions. Nothing that exists changes.

alter table public.wall_files drop constraint wall_files_kind_check;
alter table public.wall_files add constraint wall_files_kind_check
  check (kind in ('surface_photo', 'drawing', 'rendering', 'final_rendering', 'before_photo',
                  'marketing', 'final_marketing', 'checklist', 'takeoff', 'signage_art',
                  'print_order', 'shipping', 'during_photo', 'completed_photo', 'additional'));

alter table public.wall_files
  add column approved_at   timestamptz,
  add column approved_by   uuid references public.memberships (id),
  add column approved_name text,
  -- The three say one thing together, and only a checklist carries it.
  add constraint wall_files_approval_whole
    check ((approved_at is null) = (approved_name is null)
           and (approved_at is not null or approved_by is null)),
  add constraint wall_files_approval_kind
    check (approved_at is null or kind = 'checklist');

-- ── The drawer is Marketing's ────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION private.wall_file_step_key(p_kind text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case p_kind
    when 'surface_photo'   then 'general'
    when 'before_photo'    then 'general'
    when 'drawing'         then 'renderings'
    when 'rendering'       then 'renderings'
    when 'marketing'       then 'marketing'
    when 'final_marketing' then 'marketing'
    when 'checklist'       then 'marketing'
    when 'takeoff'         then 'takeoff'
    when 'signage_art'     then 'signage'
    when 'print_order'     then 'signage'
    when 'shipping'        then 'shipping'
    when 'during_photo'    then 'installation'
    when 'completed_photo' then 'installation'
  end;
$function$
;

-- ── What the page is handed ──────────────────────────────────────────────────

-- Each file with the approval its version carries (a checklist's; empty on the rest).

CREATE OR REPLACE FUNCTION public.wall_detail(p_wall_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v jsonb;
begin
  if not private.is_wall_member() then
    raise exception 'You are not in Display Walls' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'wall', jsonb_build_object(
      'id', w.id, 'code', w.code, 'legacy_label', w.legacy_label,
      'priority', w.priority, 'archived_at', w.archived_at,
      'completed_at', w.completed_at, 'completed_by', w.completed_by,
      'target_deadline', w.target_deadline, 'next_action', w.next_action,
      'display_type', w.display_type, 'created_at', w.created_at, 'created_by', w.created_by,
      'request_notes', w.request_notes,
      'owner_id', w.owner_id,
      'print_order_no', w.print_order_no, 'print_expected_on', w.print_expected_on,
      'production_notes', w.production_notes,
      'contact_name', w.contact_name, 'contact_phone', w.contact_phone,
      'contact_email', w.contact_email, 'store_street', w.store_street,
      'store_city', w.store_city, 'store_state', w.store_state, 'store_zip', w.store_zip,
      'account_id', a.id, 'account_name', a.name, 'account_address', a.address,
      'account_city', a.city, 'account_state', a.state,
      'parent_name', p.name, 'region', t.name),
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object(
               'step_no', s.step_no, 'status', s.status,
               -- Who is with the step, oldest first, and whether each was told.
               'people', coalesce((
                 select jsonb_agg(jsonb_build_object('id', sp.membership_id,
                                                     'told', sp.told_at is not null)
                                  order by sp.added_at, sp.membership_id)
                   from public.wall_step_people sp
                  where sp.wall_id = s.wall_id and sp.step_no = s.step_no
                    and sp.removed_at is null), '[]'::jsonb),
               -- Off the step now, but told when they were on it: put back, they
               -- are not told again, and the confirmation can say so.
               'told_before', coalesce((
                 select jsonb_agg(sp.membership_id order by sp.membership_id)
                   from public.wall_step_people sp
                  where sp.wall_id = s.wall_id and sp.step_no = s.step_no
                    and sp.removed_at is not null and sp.told_at is not null), '[]'::jsonb),
               'started_at', s.started_at, 'finished_at', s.finished_at,
               'finished_by', s.finished_by, 'skip_reason', s.skip_reason,
               'due_date', s.due_date)
             order by s.step_no)
      from public.wall_steps s where s.wall_id = w.id), '[]'::jsonb),
    'surfaces', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'position', s.position, 'name', s.name, 'kind', s.kind,
               'width_in', s.width_in, 'height_in', s.height_in, 'depth_in', s.depth_in,
               'notes', s.notes, 'created_by', s.created_by, 'created_at', s.created_at)
             order by s.position, s.created_at)
      from public.wall_surfaces s where s.wall_id = w.id), '[]'::jsonb),
    -- Every version; the client groups them by doc_id and shows the newest.
    'files', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', f.id, 'doc_id', f.doc_id, 'version_no', f.version_no, 'kind', f.kind,
               'surface_id', f.surface_id, 'signage_item_id', f.signage_item_id,
               'file_name', f.file_name, 'mime_type', f.mime_type,
               'size_bytes', f.size_bytes, 'storage_path', f.storage_path,
               'view_path', f.view_path, 'thumb_path', f.thumb_path,
               'width_px', f.width_px, 'height_px', f.height_px,
               'created_by', f.created_by, 'created_at', f.created_at,
               'approved_at', f.approved_at, 'approved_by', f.approved_by,
               'approved_name', f.approved_name,
               'folder_id', (select d.folder_id from public.wall_documents d where d.id = f.doc_id))
             order by f.created_at, f.id)
      from public.wall_files f where f.wall_id = w.id), '[]'::jsonb),
    -- The folders of every drawer; the page puts the tree together.
    'folders', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', fo.id, 'kind', fo.kind, 'parent_id', fo.parent_id, 'name', fo.name,
               'created_by', fo.created_by, 'created_at', fo.created_at)
             order by fo.created_at, fo.id)
      from public.wall_folders fo where fo.wall_id = w.id), '[]'::jsonb),
    -- Only the services something has been said about.
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
               'service', x.service, 'status', x.status, 'provider', x.provider,
               'provider_name', x.provider_name, 'updated_by', x.updated_by,
               'updated_at', x.updated_at)
             order by x.service)
      from public.wall_services x where x.wall_id = w.id), '[]'::jsonb),
    -- Null until somebody says a day or a crew.
    'installation', (
      select jsonb_build_object('installed_on', i.installed_on, 'installed_by', i.installed_by,
                                'notes', i.notes,
                                'updated_by', i.updated_by, 'updated_at', i.updated_at)
      from public.wall_installations i where i.wall_id = w.id),
    'takeoff', jsonb_build_object(
      'status', w.takeoff_status, 'status_at', w.takeoff_status_at,
      'status_by', w.takeoff_status_by, 'status_note', w.takeoff_status_note,
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', l.id, 'position', l.position, 'action', l.action, 'label', l.label,
                 'member_id', l.member_id, 'checked_at', l.checked_at,
                 'checked_by', l.checked_by, 'checked_name', l.checked_name)
               order by l.position, l.created_at)
        from public.wall_takeoff_lines l where l.wall_id = w.id), '[]'::jsonb)),
    -- Null until somebody writes something of the delivery.
    'delivery', (
      select (to_jsonb(d) - 'wall_id' - 'org_id' - 'created_at')
             || jsonb_build_object('distributor', private.wall_branch_label(d.distributor_branch_id))
      from public.wall_deliveries d where d.wall_id = w.id),
    -- The rounds of approval, oldest first: what was sent, what the dealer answered.
    'rounds', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', r.id, 'round_no', r.round_no, 'sent_at', r.sent_at, 'sent_by', r.sent_by,
               'files', r.files, 'answer', r.answer, 'answered_at', r.answered_at,
               'answered_by', r.answered_by, 'words', r.words, 'brought_over', r.brought_over)
             order by r.round_no)
      from public.wall_approval_rounds r where r.wall_id = w.id), '[]'::jsonb),
    'signage', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', i.id, 'position', i.position, 'store_label', i.store_label,
               'render_no', i.render_no, 'type_id', i.type_id, 'type', ty.name,
               'width_in', i.width_in, 'height_in', i.height_in, 'content', i.content,
               'arrival', i.arrival, 'quantity', i.quantity,
               'created_by', i.created_by, 'created_at', i.created_at)
             order by i.position, i.created_at)
      from public.wall_signage_items i
      left join public.wall_signage_types ty on ty.id = i.type_id
      where i.wall_id = w.id), '[]'::jsonb))
  into v
  from public.walls w
  join public.accounts a on a.id = w.account_id
  left join public.accounts p on p.id = a.parent_account_id
  left join public.territories t on t.id = a.territory_id
  where w.id = p_wall_id and w.org_id = private.jwt_org_id();
  return v;
end;
$function$
;


-- ── Recording the approval, and taking it back ───────────────────────────────

create or replace function public.wall_checklist_approve(p_file_id uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w      public.walls;
  f      public.wall_files;
  v_name text := btrim(coalesce(p_name, ''));
begin
  select * into f from public.wall_files
   where id = p_file_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'File not found' using errcode = '42501';
  end if;
  w := private.wall_open_for_key(f.wall_id, 'marketing');
  -- Read again under the wall's lock: somebody may have approved or removed it.
  select * into f from public.wall_files where id = p_file_id;
  if not found then
    raise exception 'File not found' using errcode = '42501';
  end if;
  if not private.wall_can_write_key(w.org_id, 'marketing') then
    raise exception 'Only Marketing''s people or a Display Walls admin record the approval'
      using errcode = '42501';
  end if;
  if f.kind <> 'checklist' then
    raise exception 'Only a checklist is approved here' using errcode = '23514';
  end if;
  if v_name = '' then
    raise exception 'Say who approved it' using errcode = '23514';
  end if;
  if length(v_name) > 120 then
    raise exception 'A name has 120 characters at most' using errcode = '23514';
  end if;
  if f.approved_at is not null then
    raise exception 'This version is already approved' using errcode = '23514';
  end if;
  -- What is approved is what stands: not a version that was replaced since.
  if exists (select 1 from public.wall_files x where x.doc_id = f.doc_id and x.version_no > f.version_no) then
    raise exception 'A newer version of this checklist was added: approve that one' using errcode = '23514';
  end if;
  update public.wall_files
     set approved_at = now(), approved_by = private.active_membership_id(), approved_name = v_name
   where id = f.id;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'marketing'), 'checklist_approved',
    jsonb_build_object('file_id', f.id, 'name', f.file_name, 'version', f.version_no, 'by', v_name));
end;
$$;

create or replace function public.wall_checklist_unapprove(p_file_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.walls;
  f public.wall_files;
begin
  select * into f from public.wall_files
   where id = p_file_id and org_id = private.jwt_org_id();
  if not found then
    raise exception 'File not found' using errcode = '42501';
  end if;
  w := private.wall_open_for_key(f.wall_id, 'marketing');
  select * into f from public.wall_files where id = p_file_id;
  if not found then
    raise exception 'File not found' using errcode = '42501';
  end if;
  if not private.wall_can_write_key(w.org_id, 'marketing') then
    raise exception 'Only Marketing''s people or a Display Walls admin take an approval back'
      using errcode = '42501';
  end if;
  if f.approved_at is null then
    raise exception 'This version is not approved' using errcode = '23514';
  end if;
  update public.wall_files
     set approved_at = null, approved_by = null, approved_name = null
   where id = f.id;
  perform private.wall_log(w.id, private.wall_step_no(w.org_id, 'marketing'), 'checklist_approval_removed',
    jsonb_build_object('file_id', f.id, 'name', f.file_name, 'version', f.version_no, 'by', f.approved_name));
end;
$$;

revoke all on function
  public.wall_checklist_approve(uuid, text), public.wall_checklist_unapprove(uuid)
  from public, anon;
grant execute on function
  public.wall_checklist_approve(uuid, text), public.wall_checklist_unapprove(uuid)
  to authenticated;
