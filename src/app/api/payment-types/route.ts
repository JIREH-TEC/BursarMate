import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession, hasPermission } from '@/lib/auth';

// GET - List payment types
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    const paymentTypes = await db.paymentType.findMany({
      orderBy: { name: 'asc' },
    });
    
    return NextResponse.json({ paymentTypes });
  } catch (error) {
    console.error('Get payment types error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Create payment type
export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'settings.edit')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { name, description, isRecurring } = body;
    
    const existing = await db.paymentType.findFirst({ where: { name } });
    if (existing) {
      return NextResponse.json({ error: 'Payment type already exists' }, { status: 400 });
    }
    
    const paymentType = await db.paymentType.create({
      data: { name, description, isRecurring: isRecurring ?? false },
    });
    
    return NextResponse.json({ paymentType });
  } catch (error) {
    console.error('Create payment type error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Update payment type
export async function PUT(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'settings.edit')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { id, name, description, isRecurring } = body;
    
    const paymentType = await db.paymentType.update({
      where: { id },
      data: { name, description, isRecurring },
    });
    
    return NextResponse.json({ paymentType });
  } catch (error) {
    console.error('Update payment type error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE - Delete payment type
export async function DELETE(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'settings.edit')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    
    if (!id) {
      return NextResponse.json({ error: 'Payment type ID required' }, { status: 400 });
    }
    
    // Check if payment type is in use
    const transactionCount = await db.transaction.count({ where: { paymentTypeId: id } });
    if (transactionCount > 0) {
      return NextResponse.json(
        { error: 'Cannot delete payment type that is in use' },
        { status: 400 }
      );
    }
    
    await db.paymentType.delete({ where: { id } });
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete payment type error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
