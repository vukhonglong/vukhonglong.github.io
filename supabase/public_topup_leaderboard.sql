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
  ),
  named_totals AS (
    SELECT
      totals.uid,
      totals.amount,
      coalesce(
        nullif(btrim(w."displayName"), ''),
        nullif(btrim(w.username), ''),
        nullif(btrim(totals.username), ''),
        'Khách'
      ) AS account_name,
      nullif(btrim(w."displayName"), '') IS NOT NULL AS has_display_name
    FROM totals
    LEFT JOIN vkl.wallets AS w ON w.id::text = totals.uid
    WHERE totals.amount > 0
  )
  SELECT
    CASE
      WHEN has_display_name THEN account_name
      WHEN account_name = 'Khách' THEN 'Khách'
      WHEN length(account_name) <= 3 THEN left(account_name, 1) || '***'
      ELSE left(account_name, CASE WHEN length(account_name) >= 6 THEN 3 ELSE 2 END)
        || '***' || right(account_name, 1)
    END AS member_name,
    amount AS total_amount
  FROM named_totals
  ORDER BY amount DESC, uid
  LIMIT 10;
$function$;

REVOKE ALL ON FUNCTION vkl.public_topup_leaderboard() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vkl.public_topup_leaderboard() TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
