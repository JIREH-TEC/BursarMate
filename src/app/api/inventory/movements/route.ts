import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession, hasPermission } from '@/lib/auth';

// GET - List stock movements
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'inventory.view')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');
    const itemId = searchParams.get('itemId') || '';
    const type = searchParams.get('type') || '';
    const startDate = searchParams.get('startDate') || '';
    const endDate = searchParams.get('endDate') || '';
    
    const where: Record<string, unknown> = {};
    
    if (itemId) {
      where.itemId = itemId;
    }
    
    if (type) {
      where.type = type;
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
    
    const [movements, total] = await Promise.all([
      db.stockMovement.findMany({
        where,
        include: {
          item: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
          supplier: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      db.stockMovement.count({ where }),
    ]);
    
    return NextResponse.json({
      movements,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Get stock movements error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Create stock movement (manual adjustment)
export async function POST(request: NextRequest) {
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
    const { itemId, type, quantity, unitCost, reason, reference, supplierId } = body;
    
    // Validate item exists
    const item = await db.inventoryItem.findUnique({ where: { id: itemId } });
    if (!item) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }
    
    const qty = parseInt(quantity) || 0;
    
    // Validate stock for outward movements
    if (type === 'out' && item.quantity < qty) {
      return NextResponse.json(
        { error: `Insufficient stock. Current: ${item.quantity}, Requested: ${qty}` },
        { status: 400 }
      );
    }
    
    // Create movement
    const movement = await db.stockMovement.create({
      data: {
        itemId,
        supplierId: supplierId || null,
        type,
        quantity: qty,
        unitCost: unitCost ? parseFloat(unitCost) : null,
        reason,
        reference,
        processedById: session.user.id,
      },
      include: {
        item: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
        supplier: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });
    
    // Update inventory quantity
    if (type === 'in') {
      await db.inventoryItem.update({
        where: { id: itemId },
        data: { quantity: { increment: qty } },
      });
    } else if (type === 'out') {
      await db.inventoryItem.update({
        where: { id: itemId },
        data: { quantity: { decrement: qty } },
      });
    } else if (type === 'adjustment') {
      await db.inventoryItem.update({
        where: { id: itemId },
        data: { quantity: qty },
      });
    }
    
    return NextResponse.json({ movement });
  } catch (error) {
    console.error('Create stock movement error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
