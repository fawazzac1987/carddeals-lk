
import { NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const bank = searchParams.get('bank');
  const category = searchParams.get('category');
  const search = searchParams.get('q');

  try {
    const supabase = getSupabase();

    let query = supabase
      .from('offers')
      .select('*')
      .in('status', ['active', 'needs_review'])
      .order('source_checked_at', { ascending: false });

    if (bank) {
      query = query.ilike('bank', bank);
    }

    if (category) {
      query = query.ilike('category', category);
    }

    if (search) {
      query = query.or(
        `merchant.ilike.%${search}%,summary.ilike.%${search}%,bank.ilike.%${search}%`
      );
    }

    const { data, error } = await query;

    if (error) throw error;

    return NextResponse.json({
      offers: data ?? [],
      count: data?.length ?? 0,
      source: 'database',
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown error';

    console.error('Offers API error:', error);

    return NextResponse.json({ error: message }, { status: 503 });
  }
}
