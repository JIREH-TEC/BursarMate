import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession, createAuditLog, hasPermission } from '@/lib/auth';

// GET - List salary advances
export async function GET(request: NextRequest) {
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
    
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') || '';
    const staffId = searchParams.get('staffId') || '';
    
    const where: Record<string, unknown> = {};
    
    if (status) {
      where.status = status;
    }
    
    if (staffId) {
      where.staffId = staffId;
    }
    
    const advances = await db.salaryAdvance.findMany({
      where,
      include: {
        staff: {
          include: {
            department: true,
            salaryGrade: true,
          },
        },
      },
      orderBy: { requestDate: 'desc' },
    });
    
    return NextResponse.json({ advances });
  } catch (error) {
    console.error('Get salary advances error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Create salary advance request
export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'salary.create')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { staffId, amount, repaymentMonths } = body;
    
    if (!staffId || !amount) {
      return NextResponse.json({ error: 'Staff ID and amount are required' }, { status: 400 });
    }
    
    // Check if staff exists and is active
    const staff = await db.staff.findUnique({ where: { id: staffId } });
    if (!staff) {
      return NextResponse.json({ error: 'Staff not found' }, { status: 404 });
    }
    
    if (!staff.isActive) {
      return NextResponse.json({ error: 'Staff is not active' }, { status: 400 });
    }
    
    // Check for pending advances
    const pendingAdvance = await db.salaryAdvance.findFirst({
      where: {
        staffId,
        status: 'approved',
      },
    });
    
    if (pendingAdvance) {
      return NextResponse.json(
        { error: 'Staff already has an active salary advance' },
        { status: 400 }
      );
    }
    
    const advance = await db.salaryAdvance.create({
      data: {
        staffId,
        amount: parseFloat(amount),
        repaymentMonths: repaymentMonths || 1,
        status: 'pending',
        requestDate: new Date(),
      },
      include: {
        staff: {
          include: {
            department: true,
          },
        },
      },
    });
    
    await createAuditLog({
      userId: session.user.id,
      action: 'create',
      entity: 'salary_advance',
      entityId: advance.id,
      newValues: { staffId, amount, repaymentMonths },
    });
    
    return NextResponse.json({ advance });
  } catch (error) {
    console.error('Create salary advance error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Approve/Reject/Repay salary advance
export async function PUT(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'salary.edit')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { id, action } = body;
    
    if (!id || !action) {
      return NextResponse.json({ error: 'ID and action are required' }, { status: 400 });
    }
    
    const advance = await db.salaryAdvance.findUnique({
      where: { id },
      include: { staff: true },
    });
    
    if (!advance) {
      return NextResponse.json({ error: 'Advance not found' }, { status: 404 });
    }
    
    // Handle different actions based on current status
    if (action === 'approve' || action === 'reject') {
      if (advance.status !== 'pending') {
        return NextResponse.json(
          { error: 'Only pending advances can be approved or rejected' },
          { status: 400 }
        );
      }
      
      const newStatus = action === 'approve' ? 'approved' : 'rejected';
      
      const updatedAdvance = await db.salaryAdvance.update({
        where: { id },
        data: {
          status: newStatus,
          approveDate: new Date(),
          approvedBy: session.user.id,
        },
        include: {
          staff: {
            include: {
              department: true,
            },
          },
        },
      });
      
      await createAuditLog({
        userId: session.user.id,
        action: 'update',
        entity: 'salary_advance',
        entityId: id,
        newValues: { status: newStatus },
      });
      
      return NextResponse.json({ advance: updatedAdvance });
    }
    
    if (action === 'repay') {
      if (advance.status !== 'approved') {
        return NextResponse.json(
          { error: `Only approved advances can be marked as repaid. Current status: ${advance.status}` },
          { status: 400 }
        );
      }
      
      const updatedAdvance = await db.salaryAdvance.update({
        where: { id },
        data: {
          status: 'repaid',
        },
        include: {
          staff: {
            include: {
              department: true,
            },
          },
        },
      });
      
      await createAuditLog({
        userId: session.user.id,
        action: 'update',
        entity: 'salary_advance',
        entityId: id,
        newValues: { status: 'repaid' },
      });
      
      return NextResponse.json({ advance: updatedAdvance });
    }
    
    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    console.error('Update salary advance error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
