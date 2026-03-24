import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession, createAuditLog, hasPermission } from '@/lib/auth';

// GET - List staff
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'staff.view')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '20');
    const search = searchParams.get('search') || '';
    const departmentId = searchParams.get('departmentId') || '';
    const status = searchParams.get('status') || '';
    
    const where: Record<string, unknown> = {};
    
    if (search) {
      where.OR = [
        { firstName: { contains: search } },
        { lastName: { contains: search } },
        { staffId: { contains: search } },
      ];
    }
    
    if (departmentId) {
      where.departmentId = departmentId;
    }
    
    if (status === 'active') {
      where.isActive = true;
    } else if (status === 'inactive') {
      where.isActive = false;
    }
    
    const [staff, total] = await Promise.all([
      db.staff.findMany({
        where,
        include: {
          department: true,
          salaryGrade: true,
          deductions: { include: { deductionType: true } },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      db.staff.count({ where }),
    ]);
    
    return NextResponse.json({
      staff,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Get staff error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Create staff
export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'staff.create')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const {
      staffId,
      firstName,
      lastName,
      middleName,
      email,
      phone,
      address,
      gender,
      dateOfBirth,
      dateOfEmployment,
      departmentId,
      salaryGradeId,
      bankName,
      bankAccountNumber,
      taxId,
      pensionId,
    } = body;
    
    // Auto-generate staffId if not provided
    let finalStaffId = staffId;
    if (!finalStaffId) {
      const count = await db.staff.count();
      const year = new Date().getFullYear();
      finalStaffId = `STF${year}${String(count + 1).padStart(4, '0')}`;
    }
    
    // Check if staff ID exists
    const existing = await db.staff.findUnique({ where: { staffId: finalStaffId } });
    if (existing) {
      return NextResponse.json({ error: 'Staff ID already exists' }, { status: 400 });
    }
    
    const staff = await db.staff.create({
      data: {
        staffId: finalStaffId,
        firstName,
        lastName,
        middleName,
        email,
        phone,
        address,
        gender,
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
        dateOfEmployment: dateOfEmployment ? new Date(dateOfEmployment) : new Date(),
        departmentId: departmentId || null,
        salaryGradeId: salaryGradeId || null,
        bankName,
        bankAccountNumber,
        taxId,
        pensionId,
        isActive: true,
      },
      include: {
        department: true,
        salaryGrade: true,
      },
    });
    
    await createAuditLog({
      userId: session.user.id,
      action: 'create',
      entity: 'staff',
      entityId: staff.id,
      newValues: body,
    });
    
    return NextResponse.json({ staff });
  } catch (error) {
    console.error('Create staff error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Update staff
export async function PUT(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'staff.edit')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { id, staffId: newStaffId, ...data } = body;
    
    if (!id) {
      return NextResponse.json({ error: 'Staff ID is required' }, { status: 400 });
    }
    
    const existing = await db.staff.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Staff not found' }, { status: 404 });
    }
    
    // If staffId is being changed, check for conflicts
    if (newStaffId && newStaffId !== existing.staffId) {
      const conflict = await db.staff.findFirst({ 
        where: { 
          staffId: newStaffId,
          NOT: { id }
        } 
      });
      if (conflict) {
        return NextResponse.json(
          { error: 'Staff ID already exists' },
          { status: 400 }
        );
      }
    }
    
    // Prepare update data - only include fields that are provided
    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
    };
    
    // Only update fields that are explicitly provided
    const allowedFields = [
      'firstName', 'lastName', 'middleName', 'email', 'phone', 'address',
      'gender', 'departmentId', 'salaryGradeId', 'bankName', 'bankAccountNumber',
      'taxId', 'pensionId', 'isActive', 'basicSalary', 'housingAllowance',
      'transportAllowance', 'mealAllowance', 'otherAllowances'
    ];
    
    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        updateData[field] = data[field];
      }
    }
    
    // Handle staffId separately
    if (newStaffId !== undefined) {
      updateData.staffId = newStaffId || existing.staffId;
    }
    
    if (data.dateOfBirth) {
      updateData.dateOfBirth = new Date(data.dateOfBirth);
    }
    
    if (data.dateOfEmployment) {
      updateData.dateOfEmployment = new Date(data.dateOfEmployment);
    }
    
    // Handle numeric fields
    if (data.basicSalary !== undefined) {
      updateData.basicSalary = parseFloat(data.basicSalary) || 0;
    }
    if (data.housingAllowance !== undefined) {
      updateData.housingAllowance = parseFloat(data.housingAllowance) || 0;
    }
    if (data.transportAllowance !== undefined) {
      updateData.transportAllowance = parseFloat(data.transportAllowance) || 0;
    }
    if (data.mealAllowance !== undefined) {
      updateData.mealAllowance = parseFloat(data.mealAllowance) || 0;
    }
    if (data.otherAllowances !== undefined) {
      updateData.otherAllowances = parseFloat(data.otherAllowances) || 0;
    }
    
    const staff = await db.staff.update({
      where: { id },
      data: updateData,
      include: {
        department: true,
        salaryGrade: true,
      },
    });
    
    await createAuditLog({
      userId: session.user.id,
      action: 'update',
      entity: 'staff',
      entityId: staff.id,
      oldValues: existing,
      newValues: data,
    });
    
    return NextResponse.json({ staff });
  } catch (error) {
    console.error('Update staff error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE - Delete staff
export async function DELETE(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'staff.delete')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    
    if (!id) {
      return NextResponse.json({ error: 'Staff ID required' }, { status: 400 });
    }
    
    const existing = await db.staff.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Staff not found' }, { status: 404 });
    }
    
    // Check for salary payments
    const paymentCount = await db.salaryPaymentItem.count({ where: { staffId: id } });
    if (paymentCount > 0) {
      return NextResponse.json(
        { error: 'Cannot delete staff with salary history' },
        { status: 400 }
      );
    }
    
    await db.staff.delete({ where: { id } });
    
    await createAuditLog({
      userId: session.user.id,
      action: 'delete',
      entity: 'staff',
      entityId: id,
      oldValues: existing,
    });
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete staff error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
