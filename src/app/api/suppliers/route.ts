import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession, createAuditLog, hasPermission } from '@/lib/auth';

// GET - List suppliers
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    const { searchParams } = new URL(request.url);
    const includeStats = searchParams.get('includeStats') === 'true';
    const supplierId = searchParams.get('id');
    
    // Get single supplier with payment history
    if (supplierId) {
      const supplier = await db.supplier.findUnique({
        where: { id: supplierId },
        include: {
          bills: {
            include: {
              category: true,
            },
            orderBy: { createdAt: 'desc' },
          },
          inventoryItems: true,
        },
      });
      
      if (!supplier) {
        return NextResponse.json({ error: 'Supplier not found' }, { status: 404 });
      }
      
      // Calculate statistics
      const totalBills = supplier.bills.length;
      const totalAmount = supplier.bills.reduce((sum, b) => sum + b.amount, 0);
      const paidAmount = supplier.bills
        .filter(b => b.status === 'paid')
        .reduce((sum, b) => sum + b.amount, 0);
      const outstandingAmount = supplier.bills
        .filter(b => b.status === 'pending' || b.status === 'overdue')
        .reduce((sum, b) => sum + b.amount, 0);
      
      return NextResponse.json({
        supplier: {
          ...supplier,
          stats: {
            totalBills,
            totalAmount,
            paidAmount,
            outstandingAmount,
          },
        },
      });
    }
    
    // List all suppliers with optional stats
    const suppliers = await db.supplier.findMany({
      include: {
        _count: {
          select: { inventoryItems: true, bills: true },
        },
        ...(includeStats && {
          bills: {
            where: {
              OR: [
                { status: 'pending' },
                { status: 'overdue' },
              ],
            },
          },
        }),
      },
      orderBy: { name: 'asc' },
    });
    
    // Calculate outstanding payables if stats requested
    const suppliersWithStats = suppliers.map(supplier => {
      const outstandingAmount = (supplier.bills || [])
        .reduce((sum, b) => sum + b.amount, 0);
      return {
        ...supplier,
        outstandingPayables: outstandingAmount,
      };
    });
    
    return NextResponse.json({ suppliers: suppliersWithStats });
  } catch (error) {
    console.error('Get suppliers error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Create supplier
export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'inventory.create')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { name, contactPerson, phone, email, address } = body;
    
    const supplier = await db.supplier.create({
      data: { name, contactPerson, phone, email, address },
    });
    
    await createAuditLog({
      userId: session.user.id,
      action: 'create',
      entity: 'supplier',
      entityId: supplier.id,
      newValues: body,
    });
    
    return NextResponse.json({ supplier });
  } catch (error) {
    console.error('Create supplier error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Update supplier
export async function PUT(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'inventory.edit')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { id, ...data } = body;
    
    const supplier = await db.supplier.update({
      where: { id },
      data,
    });
    
    return NextResponse.json({ supplier });
  } catch (error) {
    console.error('Update supplier error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE - Delete supplier
export async function DELETE(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'inventory.delete')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    
    if (!id) {
      return NextResponse.json({ error: 'Supplier ID required' }, { status: 400 });
    }
    
    await db.supplier.delete({ where: { id } });
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete supplier error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
