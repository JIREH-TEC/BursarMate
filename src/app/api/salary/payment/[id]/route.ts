import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession, hasPermission } from '@/lib/auth';

// GET - Get salary payment details
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'salary.view')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const { id } = await params;
    
    const payment = await db.salaryPayment.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            staff: {
              include: {
                department: true,
                salaryGrade: true,
              },
            },
          },
        },
      },
    });
    
    if (!payment) {
      return NextResponse.json({ error: 'Payment not found' }, { status: 404 });
    }
    
    // For the payslip view, we need to return a single payment item
    // with the payment month/year info
    const paymentItem = payment.items[0];
    
    if (!paymentItem) {
      return NextResponse.json({ error: 'No payment items found' }, { status: 404 });
    }
    
    return NextResponse.json({
      ...paymentItem,
      paymentMonth: payment.paymentMonth,
      paymentYear: payment.paymentYear,
      status: payment.status,
    });
  } catch (error) {
    console.error('Get salary payment error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
