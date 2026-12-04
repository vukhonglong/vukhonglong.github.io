CREATE OR REPLACE FUNCTION vkl.admin_complete_all_chung_suc()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_count integer := 0;
BEGIN
  IF v_email <> 'haphamngu123@gmail.com' THEN
    RAISE EXCEPTION 'Bạn không có quyền thực hiện chức năng này.'
      USING ERRCODE = '42501';
  END IF;

  WITH target_orders AS (
    SELECT o.id
    FROM vkl.orders AS o
    WHERE o.service = ANY (ARRAY[
      'RƯƠNG SS',
      'FULL SK',
      '1.000 VÉ',
      '5.000 VÉ',
      '10.000 VÉ',
      '20.000 VÉ'
    ]::text[])
      AND lower(coalesce(o."deliveryStatus", '')) NOT IN (
        'hoàn thành',
        'hoàn tất',
        'đã hoàn thành',
        'đã hoàn tất'
      )
  ),
  updated_orders AS (
    UPDATE vkl.orders AS o
    SET "deliveryStatus" = 'Hoàn thành'
    WHERE o.id IN (SELECT id FROM target_orders)
    RETURNING o.id
  ),
  updated_tracking AS (
    UPDATE vkl.order_tracking AS t
    SET status = 'Hoàn thành',
        progress = 100,
        "updatedAt" = now()
    WHERE t.id IN (SELECT id FROM updated_orders)
    RETURNING t.id
  )
  SELECT count(*)::integer
  INTO v_count
  FROM updated_orders;

  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION vkl.admin_complete_all_chung_suc() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vkl.admin_complete_all_chung_suc() TO authenticated;
