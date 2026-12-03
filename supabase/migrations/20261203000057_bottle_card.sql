-- =====================================================================
-- The bottle card in one request (row 102).
--
-- Opening a card used to take seven requests: the bottle, then six more at
-- once (ratings, other bottles of the wine, members, two permission checks,
-- the photo link). On a phone each request has its own delay, so the card
-- waited for the slowest. bottle_card returns all the data in one answer.
--
-- security invoker: every read inside goes through the same RLS policies as
-- before, so a friend sees what they saw before and a stranger gets null.
-- =====================================================================

create function public.bottle_card(p_bottle_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'bottle', jsonb_build_object(
      'id', b.id, 'status', b.status, 'zone_id', b.zone_id, 'slot', b.slot,
      'note', b.note, 'link_url', b.link_url,
      'price', (select jsonb_build_object('paid', p.paid, 'regular', p.regular, 'is_gift', p.is_gift)
                  from public.bottle_prices p where p.bottle_id = b.id)),
    'vintage', jsonb_build_object(
      'id', v.id, 'year', v.year, 'drink_from', v.drink_from, 'drink_to', v.drink_to,
      'peak_from', v.peak_from, 'peak_to', v.peak_to, 'alcohol', v.alcohol,
      'window_source', v.window_source, 'wine_id', v.wine_id,
      'critics', coalesce((select jsonb_agg(jsonb_build_object('critic', c.critic, 'score', c.score) order by c.created_at)
                             from public.critic_scores c where c.vintage_id = v.id), '[]'::jsonb)),
    'wine', jsonb_build_object(
      'winery', w.winery, 'name', w.name, 'type', w.type, 'grape', w.grape,
      'country', w.country, 'region', w.region, 'kosher', w.kosher, 'shape', w.shape,
      'body', w.body, 'cellar_id', w.cellar_id, 'label_image_path', w.label_image_path,
      'updated_at', w.updated_at),
    'ratings', coalesce((select jsonb_agg(jsonb_build_object(
                           'score', r.score, 'vintage_id', r.vintage_id, 'rater_id', r.rater_id,
                           'name', pr.display_name))
                           from public.ratings r
                           left join public.profiles pr on pr.id = r.rater_id
                          where r.wine_id = w.id), '[]'::jsonb),
    'years', coalesce((select jsonb_agg(ov.year)
                         from public.bottles ob
                         join public.wine_vintages ov on ov.id = ob.vintage_id
                        where ov.wine_id = w.id and ob.status <> 'consumed'), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', mp.display_name) order by m.joined_at)
                           from public.cellar_members m
                           left join public.profiles mp on mp.id = m.user_id
                          where m.cellar_id = w.cellar_id and m.role = 'member'), '[]'::jsonb),
    'can_edit', public.is_cellar_editor(w.cellar_id),
    'is_friend', public.is_friend_cellar(w.cellar_id))
  from public.bottles b
  join public.wine_vintages v on v.id = b.vintage_id
  join public.wines w on w.id = v.wine_id
  where b.id = p_bottle_id;
$$;

revoke execute on function public.bottle_card(uuid) from public, anon;
grant execute on function public.bottle_card(uuid) to authenticated;
