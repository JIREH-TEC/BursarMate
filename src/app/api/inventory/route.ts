import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession, createAuditLog, hasPermission } from '@/lib/auth';

// GET - List inventory items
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
    const limit = parseInt(searchParams.get('limit') || '20');
    const search = searchParams.get('search') || '';
    const categoryId = searchParams.get('categoryId') || '';
    const lowStock = searchParams.get('lowStock') === 'true';
    
    const where: Record<string, unknown> = {};
    
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { code: { contains: search } },
      ];
    }
    
    if (categoryId) {
      where.categoryId = categoryId;
    }
    
    if (lowStock) {
      // SQLite doesn't support comparing columns directly, so we'll filter in memory
      // For now, just get all items and filter
    }
    
    const [items, total] = await Promise.all([
      db.inventoryItem.findMany({
        where,
        include: {
          category: true,
          supplier: true,
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: 'asc' },
      }),
      db.inventoryItem.count({ where }),
    ]);
    
    // Filter low stock items if requested
    let filteredItems = items;
    if (lowStock) {
      filteredItems = items.filter(item => item.quantity <= item.reorderLevel);
    }
    
    // Add stock status
    const itemsWithStatus = filteredItems.map(item => ({
      ...item,
      stockStatus: item.quantity <= 0 ? 'out_of_stock' 
        : item.quantity <= item.reorderLevel ? 'low_stock' 
        : 'in_stock',
    }));

    // Also fetch categories for the form
    const categories = await db.inventoryCategory.findMany({
      orderBy: { name: 'asc' },
    });
    
    return NextResponse.json({
      items: itemsWithStatus,
      categories,
      pagination: {
        page,
        limit,
        total: lowStock ? filteredItems.length : total,
        totalPages: Math.ceil((lowStock ? filteredItems.length : total) / limit),
      },
    });
  } catch (error) {
    console.error('Get inventory error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Create inventory item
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
    const {
      code,
      name,
      description,
      categoryId,
      supplierId,
      unitPrice,
      costPrice,
      quantity,
      reorderLevel,
      unit,
    } = body;
    
    // Auto-generate code if not provided
    let finalCode = code;
    if (!finalCode) {
      const count = await db.inventoryItem.count();
      finalCode = `ITEM${String(count + 1).padStart(5, '0')}`;
    }
    
    // Check if code exists only if code is provided
    if (code) {
      const existing = await db.inventoryItem.findUnique({ where: { code: finalCode } });
      if (existing) {
        return NextResponse.json({ error: 'Item code already exists' }, { status: 400 });
      }
    }
    
    const item = await db.inventoryItem.create({
      data: {
        code: finalCode,
        name,
        description,
        categoryId,
        supplierId: supplierId || null,
        unitPrice: parseFloat(unitPrice) || 0,
        costPrice: parseFloat(costPrice) || 0,
        quantity: parseInt(quantity) || 0,
        reorderLevel: parseInt(reorderLevel) || 10,
        unit: unit || 'piece',
      },
      include: { category: true, supplier: true },
    });
    
    // Create stock movement
    if (parseInt(quantity) > 0) {
      await db.stockMovement.create({
        data: {
          itemId: item.id,
          supplierId: supplierId || null,
          type: 'in',
          quantity: parseInt(quantity),
          unitCost: parseFloat(costPrice),
          reason: 'Initial stock',
          reference: `INIT-${Date.now()}`,
        },
      });
    }
    
    await createAuditLog({
      userId: session.user.id,
      action: 'create',
      entity: 'inventory_item',
      entityId: item.id,
      newValues: body,
    });
    
    return NextResponse.json({ item });
  } catch (error) {
    console.error('Create inventory error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Update inventory item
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
    
    const existing = await db.inventoryItem.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }
    
    const item = await db.inventoryItem.update({
      where: { id },
      data: {
        ...data,
        unitPrice: data.unitPrice ? parseFloat(data.unitPrice) : undefined,
        costPrice: data.costPrice ? parseFloat(data.costPrice) : undefined,
        quantity: data.quantity !== undefined ? parseInt(data.quantity) : undefined,
        reorderLevel: data.reorderLevel !== undefined ? parseInt(data.reorderLevel) : undefined,
      },
      include: { category: true, supplier: true },
    });
    
    await createAuditLog({
      userId: session.user.id,
      action: 'update',
      entity: 'inventory_item',
      entityId: item.id,
      oldValues: existing,
      newValues: data,
    });
    
    return NextResponse.json({ item });
  } catch (error) {
    console.error('Update inventory error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE - Delete inventory item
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
      return NextResponse.json({ error: 'Item ID required' }, { status: 400 });
    }
    
    // Check if item is in any sales
    const saleCount = await db.saleItem.count({ where: { itemId: id } });
    if (saleCount > 0) {
      return NextResponse.json(
        { error: 'Cannot delete item that has been sold' },
        { status: 400 }
      );
    }
    
    await db.inventoryItem.delete({ where: { id } });
    
    await createAuditLog({
      userId: session.user.id,
      action: 'delete',
      entity: 'inventory_item',
      entityId: id,
    });
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete inventory error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
