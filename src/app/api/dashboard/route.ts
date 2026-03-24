import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession } from '@/lib/auth';

// GET - Dashboard stats
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    const { searchParams } = new URL(request.url);
    const range = searchParams.get('range') || 'today'; // today, week, month, year
    
    // Calculate date range
    const now = new Date();
    let startDate = new Date();
    
    switch (range) {
      case 'today':
        startDate.setHours(0, 0, 0, 0);
        break;
      case 'week':
        startDate.setDate(startDate.getDate() - 7);
        break;
      case 'month':
        startDate.setMonth(startDate.getMonth() - 1);
        break;
      case 'year':
        startDate.setFullYear(startDate.getFullYear() - 1);
        break;
    }
    
    // Get stats in parallel
    const [
      todayTransactions,
      totalStudents,
      activeStaff,
      lowStockItems,
      pendingBills,
      totalCollections,
      totalExpenses,
      recentTransactions,
      collectionsByPaymentType,
    ] = await Promise.all([
      // Today's transactions
      db.transaction.findMany({
        where: {
          createdAt: { gte: startDate },
          status: 'completed',
        },
        select: { amount: true },
      }),
      
      // Total students
      db.student.count({ where: { isActive: true } }),
      
      // Active staff
      db.staff.count({ where: { isActive: true } }),
      
      // Low stock items (we'll filter in memory)
      db.inventoryItem.findMany({
        select: { id: true, name: true, quantity: true, reorderLevel: true },
      }),
      
      // Pending bills
      db.bill.count({ where: { status: 'pending' } }),
      
      // Total collections (completed transactions)
      db.transaction.aggregate({
        where: {
          createdAt: { gte: startDate },
          status: 'completed',
        },
        _sum: { amount: true },
      }),
      
      // Total expenses
      db.pettyCash.aggregate({
        where: {
          expenseDate: { gte: startDate },
          status: 'approved',
        },
        _sum: { amount: true },
      }),
      
      // Recent transactions
      db.transaction.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          student: { select: { firstName: true, lastName: true, studentId: true } },
          paymentType: { select: { name: true } },
        },
      }),
      
      // Collections by payment type
      db.transaction.groupBy({
        by: ['paymentTypeId'],
        where: {
          createdAt: { gte: startDate },
          status: 'completed',
        },
        _sum: { amount: true },
      }),
    ]);
    
    // Calculate today's collections
    const todayTotal = todayTransactions.reduce((sum, t) => sum + t.amount, 0);
    
    // Filter low stock items
    const lowStock = lowStockItems.filter(item => item.quantity <= item.reorderLevel);
    
    // Get payment type names for the grouped data
    const paymentTypeIds = collectionsByPaymentType.map(c => c.paymentTypeId);
    const paymentTypes = await db.paymentType.findMany({
      where: { id: { in: paymentTypeIds } },
      select: { id: true, name: true },
    });
    
    const paymentTypeMap = new Map(paymentTypes.map(pt => [pt.id, pt.name]));
    
    const collectionsByType = collectionsByPaymentType.map(c => ({
      paymentType: paymentTypeMap.get(c.paymentTypeId) || 'Unknown',
      amount: c._sum.amount || 0,
    }));
    
    // Get daily collections for chart
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const dailyTransactions = await db.transaction.findMany({
      where: {
        createdAt: { gte: thirtyDaysAgo },
        status: 'completed',
      },
      select: {
        createdAt: true,
        amount: true,
      },
    });
    
    // Group by date
    const dailyCollections: Record<string, number> = {};
    for (const t of dailyTransactions) {
      const dateKey = t.createdAt.toISOString().split('T')[0];
      dailyCollections[dateKey] = (dailyCollections[dateKey] || 0) + t.amount;
    }
    
    const chartData = Object.entries(dailyCollections)
      .map(([date, amount]) => ({ date, amount }))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14); // Last 14 days
    
    // Get expense categories breakdown
    const expenseBreakdown = await db.pettyCash.groupBy({
      by: ['categoryId'],
      where: {
        expenseDate: { gte: startDate },
        status: 'approved',
      },
      _sum: { amount: true },
    });
    
    const categoryIds = expenseBreakdown.map(e => e.categoryId);
    const categories = await db.expenseCategory.findMany({
      where: { id: { in: categoryIds } },
      select: { id: true, name: true },
    });
    
    const categoryMap = new Map(categories.map(c => [c.id, c.name]));
    
    const expensesByCategory = expenseBreakdown.map(e => ({
      category: categoryMap.get(e.categoryId) || 'Unknown',
      amount: e._sum.amount || 0,
    }));
    
    return NextResponse.json({
      stats: {
        todayCollections: todayTotal,
        totalStudents,
        activeStaff,
        lowStockCount: lowStock.length,
        pendingBills,
        totalCollections: totalCollections._sum.amount || 0,
        totalExpenses: totalExpenses._sum.amount || 0,
      },
      recentTransactions,
      collectionsByType,
      chartData,
      expensesByCategory,
      lowStockItems: lowStock.slice(0, 5),
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
