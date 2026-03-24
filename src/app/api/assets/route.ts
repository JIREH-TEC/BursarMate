import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession, createAuditLog, hasPermission } from '@/lib/auth';

// GET - List assets and categories
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'assets.view')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '20');
    const search = searchParams.get('search') || '';
    const categoryId = searchParams.get('categoryId') || '';
    const status = searchParams.get('status') || '';
    
    const where: Record<string, unknown> = {};
    
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { assetCode: { contains: search } },
      ];
    }
    
    if (categoryId) {
      where.categoryId = categoryId;
    }
    
    if (status) {
      where.status = status;
    }
    
    const [assets, total, assetCategories] = await Promise.all([
      db.asset.findMany({
        where,
        include: {
          category: true,
          assignedTo: { select: { id: true, staffId: true, firstName: true, lastName: true } },
          maintenance: { orderBy: { maintenanceDate: 'desc' }, take: 1 },
          disposal: true,
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      db.asset.count({ where }),
      db.assetCategory.findMany({
        orderBy: { name: 'asc' },
      }),
    ]);
    
    return NextResponse.json({
      assets,
      assetCategories,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Get assets error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Create asset
export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'assets.create')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const {
      assetCode,
      name,
      description,
      categoryId,
      purchaseDate,
      purchasePrice,
      location,
      assignedToId,
      condition,
      usefulLifeYears,
      warrantyExpiry,
    } = body;
    
    // Auto-generate assetCode if not provided
    let finalAssetCode = assetCode;
    if (!finalAssetCode) {
      const count = await db.asset.count();
      const year = new Date().getFullYear();
      finalAssetCode = `AST${year}${String(count + 1).padStart(4, '0')}`;
    }
    
    // Check if asset code exists
    const existing = await db.asset.findUnique({ where: { assetCode: finalAssetCode } });
    if (existing) {
      return NextResponse.json({ error: 'Asset code already exists' }, { status: 400 });
    }
    
    const asset = await db.asset.create({
      data: {
        assetCode: finalAssetCode,
        name,
        description,
        categoryId,
        purchaseDate: purchaseDate ? new Date(purchaseDate) : new Date(),
        purchasePrice: parseFloat(purchasePrice),
        currentValue: parseFloat(purchasePrice),
        location,
        assignedToId: assignedToId || null,
        condition: condition || 'good',
        usefulLifeYears: usefulLifeYears || 5,
        warrantyExpiry: warrantyExpiry ? new Date(warrantyExpiry) : null,
      },
      include: { category: true, assignedTo: true },
    });
    
    await createAuditLog({
      userId: session.user.id,
      action: 'create',
      entity: 'asset',
      entityId: asset.id,
      newValues: body,
    });
    
    return NextResponse.json({ asset });
  } catch (error) {
    console.error('Create asset error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Update asset
export async function PUT(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'assets.edit')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { id, ...data } = body;
    
    const existing = await db.asset.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Asset not found' }, { status: 404 });
    }
    
    const asset = await db.asset.update({
      where: { id },
      data: {
        ...data,
        purchaseDate: data.purchaseDate ? new Date(data.purchaseDate) : undefined,
        purchasePrice: data.purchasePrice ? parseFloat(data.purchasePrice) : undefined,
        currentValue: data.currentValue ? parseFloat(data.currentValue) : undefined,
        warrantyExpiry: data.warrantyExpiry ? new Date(data.warrantyExpiry) : undefined,
      },
      include: { category: true, assignedTo: true },
    });
    
    await createAuditLog({
      userId: session.user.id,
      action: 'update',
      entity: 'asset',
      entityId: asset.id,
      oldValues: existing,
      newValues: data,
    });
    
    return NextResponse.json({ asset });
  } catch (error) {
    console.error('Update asset error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE - Delete asset
export async function DELETE(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'assets.delete')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    
    if (!id) {
      return NextResponse.json({ error: 'Asset ID required' }, { status: 400 });
    }
    
    const existing = await db.asset.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Asset not found' }, { status: 404 });
    }
    
    await db.asset.delete({ where: { id } });
    
    await createAuditLog({
      userId: session.user.id,
      action: 'delete',
      entity: 'asset',
      entityId: id,
      oldValues: existing,
    });
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete asset error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
