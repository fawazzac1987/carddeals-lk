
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

    if (bank) query = query.ilike('bank', bank);
    if (category) query = query.ilike('category', category);

    if (search) {
      query = query.or(
        `merchant.ilike.%${search}%,summary.ilike.%${search}%,bank.ilike.%${search}%`
      );
    }

    const { data, error } = await query;

    if (error) {
      console.error('Supabase query failed:', error);
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          details: error.details,
          hint: error.hint,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      offers: data ?? [],
      count: data?.length ?? 0,
      source: 'database',
    });
  } catch (error: unknown) {
    console.error('Offers API exception:', error);

    const err = error as {
      message?: string;
      code?: string;
      details?: string;
      hint?: string;
    };

    return NextResponse.json(
      {
        error: err?.message || String(error),
        code: err?.code || null,
        details: err?.details || null,
        hint: err?.hint || null,
      },
      { status: 500 }
    );
  }
}
