import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession, createAuditLog, hasPermission } from '@/lib/auth';

// GET - List fee structures
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'students.view')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const { searchParams } = new URL(request.url);
    const classId = searchParams.get('classId') || '';
    const academicYear = searchParams.get('academicYear') || '';
    const termId = searchParams.get('termId') || '';
    
    const where: Record<string, unknown> = {};
    
    if (classId) {
      where.classId = classId;
    }
    
    if (academicYear) {
      where.academicYear = academicYear;
    }
    
    if (termId) {
      where.termId = termId;
    }
    
    const feeStructures = await db.feeStructure.findMany({
      where,
      include: {
        class: true,
        items: {
          include: {
            paymentType: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    
    // Get all classes and payment types for reference
    const [classes, paymentTypes] = await Promise.all([
      db.class.findMany({ orderBy: { name: 'asc' } }),
      db.paymentType.findMany({ orderBy: { name: 'asc' } }),
    ]);
    
    return NextResponse.json({
      feeStructures,
      classes,
      paymentTypes,
    });
  } catch (error) {
    console.error('Get fee structures error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Create fee structure
export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'students.create')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { classId, academicYear, termId, items } = body;
    
    // Verify class exists
    const classExists = await db.class.findUnique({ where: { id: classId } });
    if (!classExists) {
      return NextResponse.json({ error: 'Class not found' }, { status: 400 });
    }
    
    // Check if fee structure already exists for this class/term/year
    const existing = await db.feeStructure.findFirst({
      where: {
        classId,
        academicYear: academicYear || null,
        termId: termId || null,
      },
    });
    
    if (existing) {
      return NextResponse.json(
        { error: 'Fee structure already exists for this class, term and academic year' },
        { status: 400 }
      );
    }
    
    // Calculate total amount
    const totalAmount = items.reduce((sum: number, item: { amount: number }) => sum + item.amount, 0);
    
    const feeStructure = await db.feeStructure.create({
      data: {
        classId,
        academicYear,
        termId,
        totalAmount,
        items: {
          create: items.map((item: { paymentTypeId: string; amount: number }) => ({
            paymentTypeId: item.paymentTypeId,
            amount: item.amount,
          })),
        },
      },
      include: {
        class: true,
        items: {
          include: {
            paymentType: true,
          },
        },
      },
    });
    
    await createAuditLog({
      userId: session.user.id,
      action: 'create',
      entity: 'feeStructure',
      entityId: feeStructure.id,
      newValues: body,
    });
    
    return NextResponse.json({ feeStructure });
  } catch (error) {
    console.error('Create fee structure error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Update fee structure
export async function PUT(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'students.edit')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { id, classId, academicYear, termId, items } = body;
    
    const existing = await db.feeStructure.findUnique({
      where: { id },
      include: { items: true },
    });
    
    if (!existing) {
      return NextResponse.json({ error: 'Fee structure not found' }, { status: 404 });
    }
    
    // Calculate total amount
    const totalAmount = items.reduce((sum: number, item: { amount: number }) => sum + item.amount, 0);
    
    // Delete existing items and create new ones
    await db.feeStructureType.deleteMany({
      where: { feeStructureId: id },
    });
    
    const feeStructure = await db.feeStructure.update({
      where: { id },
      data: {
        classId,
        academicYear,
        termId,
        totalAmount,
        items: {
          create: items.map((item: { paymentTypeId: string; amount: number }) => ({
            paymentTypeId: item.paymentTypeId,
            amount: item.amount,
          })),
        },
      },
      include: {
        class: true,
        items: {
          include: {
            paymentType: true,
          },
        },
      },
    });
    
    await createAuditLog({
      userId: session.user.id,
      action: 'update',
      entity: 'feeStructure',
      entityId: feeStructure.id,
      oldValues: existing,
      newValues: body,
    });
    
    return NextResponse.json({ feeStructure });
  } catch (error) {
    console.error('Update fee structure error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE - Delete fee structure
export async function DELETE(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'students.delete')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    
    if (!id) {
      return NextResponse.json({ error: 'Fee structure ID required' }, { status: 400 });
    }
    
    const existing = await db.feeStructure.findUnique({
      where: { id },
      include: { items: true },
    });
    
    if (!existing) {
      return NextResponse.json({ error: 'Fee structure not found' }, { status: 404 });
    }
    
    // Delete items first
    await db.feeStructureType.deleteMany({
      where: { feeStructureId: id },
    });
    
    await db.feeStructure.delete({ where: { id } });
    
    await createAuditLog({
      userId: session.user.id,
      action: 'delete',
      entity: 'feeStructure',
      entityId: id,
      oldValues: existing,
    });
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete fee structure error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
