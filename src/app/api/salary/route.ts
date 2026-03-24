import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession, createAuditLog, hasPermission, calculatePAYE } from '@/lib/auth';

// GET - List salary payments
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
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '20');
    const month = searchParams.get('month');
    const year = searchParams.get('year');
    const status = searchParams.get('status') || '';
    
    const where: Record<string, unknown> = {};
    
    if (month) {
      where.paymentMonth = parseInt(month);
    }
    
    if (year) {
      where.paymentYear = parseInt(year);
    }
    
    if (status) {
      where.status = status;
    }
    
    const [payments, total] = await Promise.all([
      db.salaryPayment.findMany({
        where,
        include: {
          items: {
            include: {
              staff: {
                include: {
                  department: true,
                  salaryGrade: true,
                },
              },
            },
          },
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ paymentYear: 'desc' }, { paymentMonth: 'desc' }],
      }),
      db.salaryPayment.count({ where }),
    ]);
    
    return NextResponse.json({
      payments,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Get salary payments error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Process salary
export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'salary.process')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { month, year, termId, academicYear, action } = body;
    
    if (action === 'preview') {
      // Preview salary calculation
      const activeStaff = await db.staff.findMany({
        where: { isActive: true },
        include: {
          department: true,
          salaryGrade: true,
          deductions: {
            include: { deductionType: true },
            where: { isRecurring: true },
          },
          salaryAdvances: {
            where: { status: 'approved' },
          },
        },
      });
      
      const items = activeStaff.map(staff => {
        const grade = staff.salaryGrade;
        const basicSalary = grade?.basicSalary || 0;
        const housingAllowance = grade?.housingAllowance || 0;
        const transportAllowance = grade?.transportAllowance || 0;
        const mealAllowance = grade?.mealAllowance || 0;
        const otherAllowances = grade?.otherAllowances || 0;
        const grossSalary = basicSalary + housingAllowance + transportAllowance + mealAllowance + otherAllowances;
        
        // Calculate PAYE
        const annualGross = grossSalary * 12;
        const paye = calculatePAYE(annualGross);
        
        // Calculate pension (8% employee contribution)
        const pension = grossSalary * 0.08;
        
        // Other deductions
        let cooperative = 0;
        let unionDues = 0;
        let otherDeductions = 0;
        
        for (const deduction of staff.deductions) {
          const amount = deduction.deductionType.isPercentage 
            ? grossSalary * (deduction.deductionType.value / 100)
            : deduction.amount;
          
          if (deduction.deductionType.name === 'Cooperative') {
            cooperative = amount;
          } else if (deduction.deductionType.name === 'Union Dues') {
            unionDues = amount;
          } else {
            otherDeductions += amount;
          }
        }
        
        // Calculate salary advance deduction
        let advanceDeduction = 0;
        for (const advance of staff.salaryAdvances) {
          // Calculate monthly repayment
          advanceDeduction += advance.amount / advance.repaymentMonths;
        }
        
        const totalDeductions = paye + pension + cooperative + unionDues + otherDeductions + advanceDeduction;
        const netSalary = grossSalary - totalDeductions;
        
        return {
          staffId: staff.id,
          staff: {
            id: staff.id,
            staffId: staff.staffId,
            firstName: staff.firstName,
            lastName: staff.lastName,
            department: staff.department,
            bankName: staff.bankName,
            bankAccountNumber: staff.bankAccountNumber,
          },
          basicSalary,
          housingAllowance,
          transportAllowance,
          mealAllowance,
          otherAllowances,
          grossSalary,
          paye,
          pension,
          cooperative,
          unionDues,
          otherDeductions,
          advanceDeduction,
          totalDeductions,
          netSalary,
        };
      });
      
      const totalGross = items.reduce((sum, item) => sum + item.grossSalary, 0);
      const totalDeductions = items.reduce((sum, item) => sum + item.totalDeductions, 0);
      const totalNet = items.reduce((sum, item) => sum + item.netSalary, 0);
      
      return NextResponse.json({
        preview: true,
        month,
        year,
        items,
        summary: {
          totalGross,
          totalDeductions,
          totalNet,
          staffCount: items.length,
        },
      });
    }
    
    if (action === 'process') {
      // Create salary payment
      const { items } = body;
      
      let totalGross = 0;
      let totalDeductions = 0;
      let totalNet = 0;
      
      const payment = await db.salaryPayment.create({
        data: {
          paymentMonth: month,
          paymentYear: year,
          termId,
          academicYear,
          totalGross: 0,
          totalDeductions: 0,
          totalNet: 0,
          status: 'draft',
          processedAt: new Date(),
        },
      });
      
      for (const item of items) {
        totalGross += item.grossSalary;
        totalDeductions += item.totalDeductions;
        totalNet += item.netSalary;
        
        await db.salaryPaymentItem.create({
          data: {
            salaryPaymentId: payment.id,
            staffId: item.staffId,
            basicSalary: item.basicSalary,
            housingAllowance: item.housingAllowance,
            transportAllowance: item.transportAllowance,
            mealAllowance: item.mealAllowance,
            otherAllowances: item.otherAllowances,
            grossSalary: item.grossSalary,
            paye: item.paye,
            pension: item.pension,
            cooperative: item.cooperative,
            unionDues: item.unionDues,
            otherDeductions: item.otherDeductions,
            totalDeductions: item.totalDeductions,
            netSalary: item.netSalary,
            advanceDeduction: item.advanceDeduction || 0,
          },
        });
      }
      
      // Update totals
      const updatedPayment = await db.salaryPayment.update({
        where: { id: payment.id },
        data: {
          totalGross,
          totalDeductions,
          totalNet,
          status: 'processed',
        },
        include: {
          items: {
            include: {
              staff: { include: { department: true } },
            },
          },
        },
      });
      
      await createAuditLog({
        userId: session.user.id,
        action: 'create',
        entity: 'salary_payment',
        entityId: payment.id,
        newValues: { month, year, totalGross, totalDeductions, totalNet },
      });
      
      return NextResponse.json({ payment: updatedPayment });
    }
    
    if (action === 'pay') {
      // Mark salary as paid
      const { paymentId } = body;
      
      const payment = await db.salaryPayment.findUnique({
        where: { id: paymentId },
      });
      
      if (!payment) {
        return NextResponse.json({ error: 'Payment not found' }, { status: 404 });
      }
      
      const updatedPayment = await db.salaryPayment.update({
        where: { id: paymentId },
        data: {
          status: 'paid',
          paidAt: new Date(),
        },
      });
      
      await createAuditLog({
        userId: session.user.id,
        action: 'update',
        entity: 'salary_payment',
        entityId: paymentId,
        newValues: { status: 'paid' },
      });
      
      return NextResponse.json({ payment: updatedPayment });
    }
    
    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    console.error('Process salary error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
