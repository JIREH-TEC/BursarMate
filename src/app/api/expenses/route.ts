import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession, createAuditLog, hasPermission } from '@/lib/auth';

// GET - List expenses
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'expenses.view')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'bills'; // bills, petty-cash, funds, upcoming
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '20');
    const categoryId = searchParams.get('categoryId') || '';
    const status = searchParams.get('status') || '';
    const startDate = searchParams.get('startDate') || '';
    const endDate = searchParams.get('endDate') || '';
    const days = parseInt(searchParams.get('days') || '7');

    // Always fetch categories for the form
    const expenseCategories = await db.expenseCategory.findMany({
      orderBy: { name: 'asc' },
    });
    
    // Fetch petty cash funds
    if (type === 'funds') {
      const funds = await db.pettyCashFund.findMany({
        include: {
          _count: {
            select: { expenses: true },
          },
          expenses: {
            where: { status: 'pending' },
            select: { amount: true },
          },
        },
        orderBy: { name: 'asc' },
      });
      
      // Calculate current balance for each fund
      const fundsWithBalance = funds.map(fund => {
        const pendingAmount = fund.expenses.reduce((sum, e) => sum + e.amount, 0);
        return {
          ...fund,
          pendingAmount,
          availableBalance: fund.amount - pendingAmount,
        };
      });
      
      return NextResponse.json({
        funds: fundsWithBalance,
        categories: expenseCategories,
      });
    }
    
    // Fetch upcoming bills
    if (type === 'upcoming') {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const futureDate = new Date(today);
      futureDate.setDate(futureDate.getDate() + days);
      
      const bills = await db.bill.findMany({
        where: {
          status: { in: ['pending', 'overdue'] },
          dueDate: {
            lte: futureDate,
          },
        },
        include: {
          category: true,
          supplier: true,
        },
        orderBy: { dueDate: 'asc' },
      });
      
      // Categorize bills by urgency
      const overdue = bills.filter(b => b.dueDate && new Date(b.dueDate) < today);
      const thisWeek = bills.filter(b => {
        if (!b.dueDate) return false;
        const dueDate = new Date(b.dueDate);
        const weekFromNow = new Date(today);
        weekFromNow.setDate(weekFromNow.getDate() + 7);
        return dueDate >= today && dueDate <= weekFromNow;
      });
      const upcoming = bills.filter(b => {
        if (!b.dueDate) return false;
        const dueDate = new Date(b.dueDate);
        const weekFromNow = new Date(today);
        weekFromNow.setDate(weekFromNow.getDate() + 7);
        return dueDate > weekFromNow;
      });
      
      return NextResponse.json({
        bills,
        overdue,
        thisWeek,
        upcoming,
        categories: expenseCategories,
      });
    }
    
    if (type === 'bills') {
      const where: Record<string, unknown> = {};
      
      if (categoryId) {
        where.categoryId = categoryId;
      }
      
      if (status) {
        where.status = status;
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
      
      const [bills, total] = await Promise.all([
        db.bill.findMany({
          where,
          include: {
            category: true,
            supplier: true,
          },
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { createdAt: 'desc' },
        }),
        db.bill.count({ where }),
      ]);
      
      return NextResponse.json({
        bills,
        categories: expenseCategories,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      });
    } else {
      const where: Record<string, unknown> = {};
      
      if (categoryId) {
        where.categoryId = categoryId;
      }
      
      if (status) {
        where.status = status;
      }
      
      if (startDate || endDate) {
        where.expenseDate = {};
        if (startDate) {
          (where.expenseDate as Record<string, Date>).gte = new Date(startDate);
        }
        if (endDate) {
          (where.expenseDate as Record<string, Date>).lte = new Date(endDate);
        }
      }
      
      const [pettyCash, total] = await Promise.all([
        db.pettyCash.findMany({
          where,
          include: {
            category: true,
            fund: true,
            recordedBy: { select: { id: true, firstName: true, lastName: true } },
          },
          skip: (page - 1) * limit,
          take: limit,
          orderBy: { expenseDate: 'desc' },
        }),
        db.pettyCash.count({ where }),
      ]);
      
      return NextResponse.json({
        pettyCash,
        categories: expenseCategories,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      });
    }
  } catch (error) {
    console.error('Get expenses error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Create expense
export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'expenses.create')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { type, ...data } = body;
    
    // Create or replenish petty cash fund
    if (type === 'fund') {
      const parsedAmount = parseFloat(data.amount);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        return NextResponse.json({ error: 'Valid amount is required' }, { status: 400 });
      }

      if (data.id) {
        // Replenish existing fund
        const fund = await db.pettyCashFund.update({
          where: { id: data.id },
          data: {
            amount: { increment: parsedAmount },
          },
        });

        await createAuditLog({
          userId: session.user.id,
          action: 'update',
          entity: 'petty_cash_fund',
          entityId: fund.id,
          newValues: { action: 'replenish', amount: parsedAmount },
        });

        return NextResponse.json({ fund });
      } else {
        // Create new fund
        if (!data.name) {
          return NextResponse.json({ error: 'Fund name is required' }, { status: 400 });
        }

        const fund = await db.pettyCashFund.create({
          data: {
            name: data.name,
            amount: parsedAmount,
            keeperId: data.keeperId || null,
          },
        });

        await createAuditLog({
          userId: session.user.id,
          action: 'create',
          entity: 'petty_cash_fund',
          entityId: fund.id,
          newValues: { name: data.name, amount: parsedAmount },
        });

        return NextResponse.json({ fund });
      }
    }
    
    // Mark bill as paid
    if (type === 'pay-bill') {
      const existing = await db.bill.findUnique({ where: { id: data.id } });
      if (!existing) {
        return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
      }
      
      const bill = await db.bill.update({
        where: { id: data.id },
        data: {
          status: 'paid',
          paidDate: new Date(),
          notes: data.paymentReference 
            ? `${existing.notes || ''}\nPayment Reference: ${data.paymentReference}`.trim()
            : existing.notes,
        },
        include: { category: true, supplier: true },
      });
      
      await createAuditLog({
        userId: session.user.id,
        action: 'update',
        entity: 'bill',
        entityId: bill.id,
        oldValues: { status: existing.status },
        newValues: { status: 'paid', paymentReference: data.paymentReference },
      });
      
      return NextResponse.json({ bill });
    }
    
    // Reconcile petty cash
    if (type === 'reconcile') {
      const fund = await db.pettyCashFund.findUnique({
        where: { id: data.fundId },
        include: {
          expenses: {
            where: { status: 'pending' },
          },
        },
      });
      
      if (!fund) {
        return NextResponse.json({ error: 'Fund not found' }, { status: 404 });
      }
      
      // Approve pending expenses
      await db.pettyCash.updateMany({
        where: {
          fundId: data.fundId,
          status: 'pending',
        },
        data: {
          status: 'approved',
        },
      });
      
      // Update fund balance
      const approvedTotal = fund.expenses.reduce((sum, e) => sum + e.amount, 0);
      const updatedFund = await db.pettyCashFund.update({
        where: { id: data.fundId },
        data: {
          amount: { decrement: approvedTotal },
        },
      });
      
      await createAuditLog({
        userId: session.user.id,
        action: 'update',
        entity: 'petty_cash_fund',
        entityId: data.fundId,
        newValues: { action: 'reconcile', approvedTotal },
      });
      
      return NextResponse.json({ fund: updatedFund, approvedTotal });
    }
    
    if (type === 'bill') {
      // Validate categoryId exists or get a default one
      let categoryId = data.categoryId;
      if (!categoryId) {
        // Get or create a default category
        let defaultCategory = await db.expenseCategory.findFirst();
        if (!defaultCategory) {
          defaultCategory = await db.expenseCategory.create({
            data: { name: 'General', description: 'Default expense category' },
          });
        }
        categoryId = defaultCategory.id;
      }
      
      const bill = await db.bill.create({
        data: {
          invoiceNumber: data.invoiceNumber || null,
          supplierId: data.supplierId || null,
          categoryId: categoryId,
          description: data.description,
          amount: parseFloat(data.amount),
          dueDate: data.dueDate ? new Date(data.dueDate) : null,
          notes: data.notes || null,
          attachmentPath: data.attachmentPath || null,
          status: 'pending',
        },
        include: { category: true, supplier: true },
      });
      
      await createAuditLog({
        userId: session.user.id,
        action: 'create',
        entity: 'bill',
        entityId: bill.id,
        newValues: data,
      });
      
      return NextResponse.json({ bill });
    } else if (type === 'petty-cash') {
      // Validate categoryId or get default
      let categoryId = data.categoryId;
      if (!categoryId) {
        let defaultCategory = await db.expenseCategory.findFirst();
        if (!defaultCategory) {
          defaultCategory = await db.expenseCategory.create({
            data: { name: 'General', description: 'Default expense category' },
          });
        }
        categoryId = defaultCategory.id;
      }

      // Validate fundId or get/create default
      let fundId = data.fundId;
      if (!fundId) {
        let defaultFund = await db.pettyCashFund.findFirst();
        if (!defaultFund) {
          defaultFund = await db.pettyCashFund.create({
            data: { 
              name: 'Main Petty Cash', 
              amount: 0,
            },
          });
        }
        fundId = defaultFund.id;
      }

      const expense = await db.pettyCash.create({
        data: {
          fundId: fundId,
          categoryId: categoryId,
          description: data.description,
          amount: parseFloat(data.amount),
          expenseDate: data.expenseDate ? new Date(data.expenseDate) : new Date(),
          recordedById: session.user.id,
          receiptPath: data.receiptPath || null,
          status: 'pending',
        },
        include: {
          category: true,
          fund: true,
          recordedBy: { select: { id: true, firstName: true, lastName: true } },
        },
      });
      
      await createAuditLog({
        userId: session.user.id,
        action: 'create',
        entity: 'petty_cash',
        entityId: expense.id,
        newValues: data,
      });
      
      return NextResponse.json({ expense });
    }
    
    return NextResponse.json({ error: 'Invalid expense type' }, { status: 400 });
  } catch (error) {
    console.error('Create expense error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Update expense
export async function PUT(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'expenses.edit')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { type, id, ...data } = body;
    
    if (type === 'bill') {
      const existing = await db.bill.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
      }
      
      const bill = await db.bill.update({
        where: { id },
        data: {
          ...data,
          amount: data.amount ? parseFloat(data.amount) : undefined,
          dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
          paidDate: data.paidDate ? new Date(data.paidDate) : undefined,
        },
        include: { category: true, supplier: true },
      });
      
      await createAuditLog({
        userId: session.user.id,
        action: 'update',
        entity: 'bill',
        entityId: id,
        oldValues: existing,
        newValues: data,
      });
      
      return NextResponse.json({ bill });
    } else if (type === 'petty-cash') {
      const existing = await db.pettyCash.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json({ error: 'Petty cash record not found' }, { status: 404 });
      }
      
      const expense = await db.pettyCash.update({
        where: { id },
        data: {
          ...data,
          amount: data.amount ? parseFloat(data.amount) : undefined,
          expenseDate: data.expenseDate ? new Date(data.expenseDate) : undefined,
        },
        include: {
          category: true,
          fund: true,
          recordedBy: { select: { id: true, firstName: true, lastName: true } },
        },
      });
      
      await createAuditLog({
        userId: session.user.id,
        action: 'update',
        entity: 'petty_cash',
        entityId: id,
        oldValues: existing,
        newValues: data,
      });
      
      return NextResponse.json({ expense });
    }
    
    return NextResponse.json({ error: 'Invalid expense type' }, { status: 400 });
  } catch (error) {
    console.error('Update expense error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE - Delete expense
export async function DELETE(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    if (!hasPermission(session.user.role.name, 'expenses.delete')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type') || 'bill';
    const id = searchParams.get('id');
    
    if (!id) {
      return NextResponse.json({ error: 'ID required' }, { status: 400 });
    }
    
    if (type === 'bill') {
      const existing = await db.bill.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
      }
      
      await db.bill.delete({ where: { id } });
      
      await createAuditLog({
        userId: session.user.id,
        action: 'delete',
        entity: 'bill',
        entityId: id,
        oldValues: existing,
      });
    } else {
      const existing = await db.pettyCash.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json({ error: 'Petty cash record not found' }, { status: 404 });
      }
      
      await db.pettyCash.delete({ where: { id } });
      
      await createAuditLog({
        userId: session.user.id,
        action: 'delete',
        entity: 'petty_cash',
        entityId: id,
        oldValues: existing,
      });
    }
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete expense error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
