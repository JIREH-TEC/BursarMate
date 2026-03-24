import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession, createAuditLog, hasPermission, generateReference, generateReceiptNumber } from '@/lib/auth';

// GET - List transactions
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'transactions.view')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '20');
    const studentId = searchParams.get('studentId') || '';
    const paymentTypeId = searchParams.get('paymentTypeId') || '';
    const status = searchParams.get('status') || '';
    const startDate = searchParams.get('startDate') || '';
    const endDate = searchParams.get('endDate') || '';
    
    const where: Record<string, unknown> = {};
    
    if (studentId) {
      where.studentId = studentId;
    }
    
    if (paymentTypeId) {
      where.paymentTypeId = paymentTypeId;
    }
    
    if (status) {
      where.status = status;
    }
    
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) {
        (where.createdAt as Record<string, Date>).gte = new Date(startDate);
      }
      if (endDate) {
        (where.createdAt as Record<string, Date>).lte = new Date(endDate);
      }
    }
    
    const [transactions, total] = await Promise.all([
      db.transaction.findMany({
        where,
        include: {
          student: { include: { class: true } },
          paymentType: true,
          processedBy: { select: { id: true, firstName: true, lastName: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      db.transaction.count({ where }),
    ]);
    
    return NextResponse.json({
      transactions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Get transactions error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Create transaction
export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'transactions.create')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const {
      studentId,
      paymentTypeId,
      amount,
      paymentMethod,
      description,
      termId,
      academicYear,
    } = body;
    
    // Verify student exists
    const student = await db.student.findUnique({ where: { id: studentId } });
    if (!student) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 });
    }
    
    // Verify payment type exists
    const paymentType = await db.paymentType.findUnique({ where: { id: paymentTypeId } });
    if (!paymentType) {
      return NextResponse.json({ error: 'Payment type not found' }, { status: 404 });
    }
    
    const reference = generateReference();
    const receiptNumber = generateReceiptNumber();
    
    const transaction = await db.transaction.create({
      data: {
        studentId,
        paymentTypeId,
        amount: parseFloat(amount),
        paymentMethod,
        reference,
        receiptNumber,
        description,
        termId,
        academicYear,
        processedById: session.user.id,
        status: 'completed',
      },
      include: {
        student: { include: { class: true } },
        paymentType: true,
        processedBy: { select: { id: true, firstName: true, lastName: true } },
      },
    });
    
    // Update student wallet if payment is for transport
    if (paymentType.name.toLowerCase().includes('transport')) {
      await db.student.update({
        where: { id: studentId },
        data: { transportFees: { increment: parseFloat(amount) } },
      });
    } else {
      await db.student.update({
        where: { id: studentId },
        data: { feeAccount: { increment: parseFloat(amount) } },
      });
    }
    
    await createAuditLog({
      userId: session.user.id,
      action: 'create',
      entity: 'transaction',
      entityId: transaction.id,
      newValues: { ...body, reference, receiptNumber },
    });
    
    return NextResponse.json({ transaction });
  } catch (error) {
    console.error('Create transaction error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Update/Refund transaction
export async function PUT(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'transactions.edit')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { id, status, description } = body;
    
    const existing = await db.transaction.findUnique({
      where: { id },
      include: { paymentType: true },
    });
    
    if (!existing) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 });
    }
    
    const transaction = await db.transaction.update({
      where: { id },
      data: { status, description },
      include: {
        student: { include: { class: true } },
        paymentType: true,
        processedBy: { select: { id: true, firstName: true, lastName: true } },
      },
    });
    
    // If refunding, reverse the student balance
    if (status === 'refunded' && existing.status === 'completed') {
      if (existing.paymentType.name.toLowerCase().includes('transport')) {
        await db.student.update({
          where: { id: existing.studentId },
          data: { transportFees: { decrement: existing.amount } },
        });
      } else {
        await db.student.update({
          where: { id: existing.studentId },
          data: { feeAccount: { decrement: existing.amount } },
        });
      }
    }
    
    await createAuditLog({
      userId: session.user.id,
      action: 'update',
      entity: 'transaction',
      entityId: transaction.id,
      oldValues: existing,
      newValues: { status, description },
    });
    
    return NextResponse.json({ transaction });
  } catch (error) {
    console.error('Update transaction error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
