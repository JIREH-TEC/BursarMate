import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession, createAuditLog, hasPermission } from '@/lib/auth';

// GET - List students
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
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '20');
    const search = searchParams.get('search') || '';
    const classId = searchParams.get('classId') || '';
    const status = searchParams.get('status') || '';
    const studentType = searchParams.get('studentType') || '';
    
    const where: Record<string, unknown> = {};
    
    if (search) {
      where.OR = [
        { firstName: { contains: search } },
        { lastName: { contains: search } },
        { studentId: { contains: search } },
        { parentName: { contains: search } },
      ];
    }
    
    if (classId) {
      where.classId = classId;
    }
    
    if (status === 'active') {
      where.isActive = true;
    } else if (status === 'inactive') {
      where.isActive = false;
    }
    
    if (studentType) {
      where.studentType = studentType;
    }
    
    // Get fee structures for calculating expected fees
    const feeStructures = await db.feeStructure.findMany({
      include: {
        class: true,
        items: {
          include: {
            paymentType: true,
          },
        },
      },
    });
    
    const [students, total] = await Promise.all([
      db.student.findMany({
        where,
        include: { 
          class: true,
          transactions: {
            where: { status: 'completed' },
            select: { 
              id: true,
              amount: true, 
              paymentMethod: true, 
              paymentType: { select: { name: true } },
              createdAt: true,
            },
          },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      db.student.count({ where }),
    ]);
    
    // Calculate balances with fee breakdown
    const studentsWithBalances = students.map(student => {
      const totalPaid = student.transactions.reduce((sum, t) => sum + t.amount, 0);
      
      // Group payments by type
      const paymentsByType: Record<string, number> = {};
      student.transactions.forEach(t => {
        const typeName = t.paymentType?.name || 'Other';
        paymentsByType[typeName] = (paymentsByType[typeName] || 0) + t.amount;
      });
      
      // Get expected fee structure for this student's class
      const studentFeeStructure = feeStructures.find(fs => fs.classId === student.classId);
      const expectedFees = studentFeeStructure?.totalAmount || 0;
      
      // Calculate fee items with amounts paid
      const feeItems = (studentFeeStructure?.items || []).map(item => ({
        name: item.paymentType?.name || 'Unknown',
        expected: item.amount,
        paid: paymentsByType[item.paymentType?.name || ''] || 0,
        balance: item.amount - (paymentsByType[item.paymentType?.name || ''] || 0),
      }));
      
      // Calculate transport fees separately
      const transportPaid = paymentsByType['Transport'] || paymentsByType['Bus Fees'] || paymentsByType['Bus/Transport'] || 0;
      
      return {
        ...student,
        totalPaid,
        transportFees: student.transportFees || 0,
        transportPaid,
        expectedFees,
        feeBalance: expectedFees - totalPaid,
        paymentsByType,
        feeItems,
      };
    });
    
    return NextResponse.json({
      students: studentsWithBalances,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Get students error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Create student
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
    const {
      studentId,
      firstName,
      lastName,
      middleName,
      gender,
      dateOfBirth,
      classId,
      parentName,
      parentPhone,
      parentEmail,
      address,
      studentType = 'returning',
      transportFees = 0,
    } = body;
    
    // Auto-generate studentId if not provided
    let finalStudentId = studentId;
    if (!finalStudentId) {
      const count = await db.student.count();
      const year = new Date().getFullYear();
      finalStudentId = `STU${year}${String(count + 1).padStart(4, '0')}`;
    }
    
    // Check if student ID exists
    const existing = await db.student.findFirst({ 
      where: { 
        studentId: finalStudentId 
      } 
    });
    if (existing) {
      return NextResponse.json(
        { error: 'Student ID already exists' },
        { status: 400 }
      );
    }
    
    // Verify class exists
    const classExists = await db.class.findUnique({ where: { id: classId } });
    if (!classExists) {
      return NextResponse.json({ error: 'Class not found' }, { status: 400 });
    }
    
    const student = await db.student.create({
      data: {
        studentId: finalStudentId,
        firstName,
        lastName,
        middleName,
        gender,
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
        classId,
        parentName,
        parentPhone,
        parentEmail,
        address,
        studentType,
        transportFees: parseFloat(transportFees) || 0,
        feeAccount: body.feeAccount ? parseFloat(body.feeAccount) : 0,
        isActive: true,
      },
      include: { class: true },
    });
    
    await createAuditLog({
      userId: session.user.id,
      action: 'create',
      entity: 'student',
      entityId: student.id,
      newValues: body,
    });
    
    return NextResponse.json({ student });
  } catch (error) {
    console.error('Create student error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Update student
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
    const { id, studentId: newStudentId, classId, ...data } = body;
    
    if (!id) {
      return NextResponse.json({ error: 'Student ID is required' }, { status: 400 });
    }
    
    const existing = await db.student.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 });
    }
    
    // If studentId is being changed, check for conflicts
    if (newStudentId && newStudentId !== existing.studentId) {
      const conflict = await db.student.findFirst({ 
        where: { 
          studentId: newStudentId,
          NOT: { id }
        } 
      });
      if (conflict) {
        return NextResponse.json(
          { error: 'Student ID already exists' },
          { status: 400 }
        );
      }
    }
    
    // Prepare update data - exclude relation fields from spread
    const updateData: Record<string, unknown> = {
      ...data,
      updatedAt: new Date(),
    };
    
    // Remove relation fields that should not be spread
    delete updateData.classId;
    delete updateData.class;
    delete updateData.transactions;
    delete updateData.saleItems;
    delete updateData.bookListPurchases;
    delete updateData.lunchWallet;
    delete updateData.id;
    
    // Handle class relation update
    if (classId) {
      const classExists = await db.class.findUnique({ where: { id: classId } });
      if (!classExists) {
        return NextResponse.json({ error: 'Class not found' }, { status: 400 });
      }
      updateData.class = { connect: { id: classId } };
    }
    
    if (data.dateOfBirth) {
      updateData.dateOfBirth = new Date(data.dateOfBirth);
    }
    
    if (newStudentId !== undefined) {
      updateData.studentId = newStudentId || existing.studentId;
    }
    
    if (data.transportFees !== undefined) {
      updateData.transportFees = parseFloat(data.transportFees) || 0;
    }
    
    if (data.feeAccount !== undefined) {
      updateData.feeAccount = parseFloat(data.feeAccount) || 0;
    }
    
    const student = await db.student.update({
      where: { id },
      data: updateData,
      include: { class: true },
    });
    
    await createAuditLog({
      userId: session.user.id,
      action: 'update',
      entity: 'student',
      entityId: student.id,
      oldValues: existing,
      newValues: data,
    });
    
    return NextResponse.json({ student });
  } catch (error) {
    console.error('Update student error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE - Delete student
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
      return NextResponse.json({ error: 'Student ID required' }, { status: 400 });
    }
    
    const existing = await db.student.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 });
    }
    
    await db.student.delete({ where: { id } });
    
    await createAuditLog({
      userId: session.user.id,
      action: 'delete',
      entity: 'student',
      entityId: id,
      oldValues: existing,
    });
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete student error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
