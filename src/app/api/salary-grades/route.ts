import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession, hasPermission } from '@/lib/auth';

// GET - List salary grades
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    const salaryGrades = await db.salaryGrade.findMany({
      include: {
        _count: { select: { staff: true } },
      },
      orderBy: { name: 'asc' },
    });
    
    return NextResponse.json({ salaryGrades });
  } catch (error) {
    console.error('Get salary grades error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Create salary grade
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
    const { name, basicSalary, housingAllowance, transportAllowance, mealAllowance, otherAllowances } = body;
    
    if (!name || basicSalary === undefined) {
      return NextResponse.json({ error: 'Name and basic salary are required' }, { status: 400 });
    }
    
    const existing = await db.salaryGrade.findFirst({ where: { name } });
    if (existing) {
      return NextResponse.json({ error: 'Salary grade already exists' }, { status: 400 });
    }
    
    const salaryGrade = await db.salaryGrade.create({
      data: {
        name,
        basicSalary: parseFloat(basicSalary),
        housingAllowance: parseFloat(housingAllowance) || 0,
        transportAllowance: parseFloat(transportAllowance) || 0,
        mealAllowance: parseFloat(mealAllowance) || 0,
        otherAllowances: parseFloat(otherAllowances) || 0,
      },
    });
    
    return NextResponse.json({ salaryGrade });
  } catch (error) {
    console.error('Create salary grade error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
