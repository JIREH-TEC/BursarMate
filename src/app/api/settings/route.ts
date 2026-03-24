import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession, createAuditLog, hasPermission } from '@/lib/auth';

// GET - Get settings
export async function GET() {
  try {
    const settings = await db.schoolSettings.findFirst();
    const terms = await db.academicTerm.findMany({
      orderBy: { startDate: 'asc' },
    });
    const roles = await db.role.findMany();
    
    return NextResponse.json({
      settings,
      terms,
      roles,
    });
  } catch (error) {
    console.error('Get settings error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Update settings
export async function PUT(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    // Check permission
    if (!hasPermission(session.user.role.name, 'settings.edit')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { name, address, phone, email, motto, logo, currentTerm, academicYear } = body;
    
    let settings = await db.schoolSettings.findFirst();
    
    if (settings) {
      settings = await db.schoolSettings.update({
        where: { id: settings.id },
        data: { name, address, phone, email, motto, logo, currentTerm, academicYear },
      });
    } else {
      settings = await db.schoolSettings.create({
        data: { name, address, phone, email, motto, logo, currentTerm, academicYear },
      });
    }
    
    // Create audit log
    await createAuditLog({
      userId: session.user.id,
      action: 'update',
      entity: 'settings',
      entityId: settings.id,
      newValues: { name, address, phone, email, motto, currentTerm, academicYear },
    });
    
    return NextResponse.json({ settings });
  } catch (error) {
    console.error('Update settings error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
