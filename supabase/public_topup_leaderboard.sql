CREATE OR REPLACE FUNCTION vkl.public_topup_leaderboard()
RETURNS TABLE (
  member_name text,
  total_amount bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  WITH manual_topups AS (
    SELECT
      r."userId" AS uid,
      max(nullif(btrim(r.username), '')) AS username,
      sum(greatest(coalesce(r.amount, 0), 0))::bigint AS amount
    FROM vkl.topup_requests AS r
    WHERE lower(coalesce(r.status, '')) = 'reviewed'
      AND coalesce(r."userId", '') <> ''
      AND lower(coalesce(r.username, '')) <> 'haphamngu123@gmail.com'
    GROUP BY r."userId"
  ),
  sepay_topups AS (
    SELECT
      t.uid,
      sum(greatest(coalesce(t.amount, 0), 0))::bigint AS amount
    FROM vkl.coin_transactions AS t
    WHERE lower(coalesce(t.type, '')) = 'add'
      AND lower(coalesce(t.source, '')) = 'sepay'
      AND coalesce(t.uid, '') <> ''
    GROUP BY t.uid
  ),
  admin_manual_topups AS (
    SELECT
      t.uid,
      sum(greatest(coalesce(t.amount, 0), 0))::bigint AS amount
    FROM vkl.coin_transactions AS t
    WHERE lower(coalesce(t.type, '')) = 'add'
      AND lower(coalesce(t.source, '')) = 'admin_wallet_adjustment'
      AND coalesce(t.uid, '') <> ''
    GROUP BY t.uid
  ),
  totals AS (
    SELECT uid, max(username) AS username, sum(amount)::bigint AS amount
    FROM (
      SELECT uid, username, amount FROM manual_topups
      UNION ALL
      SELECT uid, NULL::text AS username, amount FROM sepay_topups
      UNION ALL
      SELECT uid, NULL::text AS username, amount FROM admin_manual_topups
    ) AS all_topups
    GROUP BY uid
  )
  SELECT
    CASE
      WHEN coalesce(w."displayName", totals.username, 'Khách') = '' THEN 'Khách'
      WHEN length(coalesce(w."displayName", totals.username, 'Khách')) <= 2
        THEN left(coalesce(w."displayName", totals.username, 'Khách'), 1) || '***'
      ELSE left(coalesce(w."displayName", totals.username, 'Khách'), 2)
        || '***' ||
        right(coalesce(w."displayName", totals.username, 'Khách'), 1)
    END AS member_name,
    totals.amount AS total_amount
  FROM totals
  LEFT JOIN vkl.wallets AS w ON w."userId" = totals.uid
  WHERE totals.amount > 0
  ORDER BY totals.amount DESC
  LIMIT 10;
$function$;

REVOKE ALL ON FUNCTION vkl.public_topup_leaderboard() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vkl.public_topup_leaderboard() TO authenticated;
NOTIFY pgrst, 'reload schema';
