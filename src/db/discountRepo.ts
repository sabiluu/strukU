import type { SQLiteDatabase } from 'expo-sqlite';

import type { DiscountRule, DiscountType } from '@/domain';

interface DiscountRuleRow {
  id: string;
  product_id: string;
  min_qty: number;
  type: DiscountType;
  value: number;
  start_date: string | null;
  end_date: string | null;
  is_active: number;
}

function mapRule(row: DiscountRuleRow): DiscountRule {
  return {
    id: row.id,
    productId: row.product_id,
    minQty: row.min_qty,
    type: row.type,
    value: row.value,
    startDate: row.start_date,
    endDate: row.end_date,
    active: row.is_active === 1,
  };
}

export async function listActiveDiscountRules(db: SQLiteDatabase): Promise<DiscountRule[]> {
  const rows = await db.getAllAsync<DiscountRuleRow>(
    'SELECT * FROM discount_rules WHERE is_active = 1 ORDER BY min_qty ASC',
  );
  return rows.map(mapRule);
}
