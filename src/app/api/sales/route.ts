import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession, createAuditLog, hasPermission, generateReceiptNumber } from '@/lib/auth';

// GET - List sales
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'sales.view')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '20');
    const studentId = searchParams.get('studentId') || '';
    const startDate = searchParams.get('startDate') || '';
    const endDate = searchParams.get('endDate') || '';
    
    const where: Record<string, unknown> = {};
    
    if (studentId) {
      where.items = { some: { studentId } };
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
    
    const [sales, total] = await Promise.all([
      db.sale.findMany({
        where,
        include: {
          items: {
            include: {
              item: true,
              student: true,
            },
          },
          processedBy: { select: { id: true, firstName: true, lastName: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      db.sale.count({ where }),
    ]);
    
    return NextResponse.json({
      sales,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Get sales error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Create sale
export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'sales.create')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { studentId, customerName, items, paymentMethod, discount } = body;
    
    // Validate items and calculate totals
    let totalAmount = 0;
    const saleItems: Array<{
      itemId: string;
      quantity: number;
      unitPrice: number;
      discount: number;
      total: number;
      studentId?: string;
    }> = [];
    
    for (const item of items) {
      // Parse values to ensure correct types
      const itemQuantity = parseInt(item.quantity) || 0;
      const itemDiscount = parseFloat(item.discount) || 0;
      
      const inventoryItem = await db.inventoryItem.findUnique({
        where: { id: item.itemId },
      });

      if (!inventoryItem) {
        return NextResponse.json(
          { error: `Item ${item.itemId} not found` },
          { status: 404 }
        );
      }

      if (inventoryItem.quantity < itemQuantity) {
        return NextResponse.json(
          { error: `Insufficient stock for ${inventoryItem.name}` },
          { status: 400 }
        );
      }

      const itemTotal = inventoryItem.unitPrice * itemQuantity;
      const finalTotal = itemTotal - itemDiscount;

      totalAmount += finalTotal;

      saleItems.push({
        itemId: item.itemId,
        quantity: itemQuantity,
        unitPrice: inventoryItem.unitPrice,
        discount: itemDiscount,
        total: finalTotal,
        studentId: studentId || undefined,
      });
    }
    
    const totalDiscount = parseFloat(discount) || 0;
    const finalAmount = totalAmount - totalDiscount;
    
    const receiptNumber = generateReceiptNumber();
    
    // Create sale with items
    const sale = await db.sale.create({
      data: {
        receiptNumber,
        studentId: studentId || null,
        customerName: customerName || null,
        totalAmount,
        discount: totalDiscount,
        finalAmount,
        paymentMethod,
        processedById: session.user.id,
        items: {
          create: saleItems,
        },
      },
      include: {
        items: {
          include: {
            item: true,
            student: true,
          },
        },
        processedBy: { select: { id: true, firstName: true, lastName: true } },
      },
    });
    
    // Update inventory and create stock movements
    for (const item of saleItems) {
      await db.inventoryItem.update({
        where: { id: item.itemId },
        data: { quantity: { decrement: item.quantity } },
      });
      
      await db.stockMovement.create({
        data: {
          itemId: item.itemId,
          type: 'out',
          quantity: item.quantity,
          reason: `Sale ${receiptNumber}`,
          reference: receiptNumber,
        },
      });
    }
    
    // If paying with wallet, deduct from student's transport fees
    if (paymentMethod === 'Wallet' && studentId) {
      await db.student.update({
        where: { id: studentId },
        data: { transportFees: { decrement: finalAmount } },
      });
    }
    
    await createAuditLog({
      userId: session.user.id,
      action: 'create',
      entity: 'sale',
      entityId: sale.id,
      newValues: { studentId, customerName, items, paymentMethod, discount, receiptNumber },
    });
    
    return NextResponse.json({ sale });
  } catch (error) {
    console.error('Create sale error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
