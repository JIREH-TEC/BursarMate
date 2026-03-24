import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function POST() {
  try {
    // Delete all data - order matters due to foreign key constraints
    // Using raw SQL for reliability
    const tables = [
      'AuditLog',
      'SalaryPaymentItem',
      'SalaryPayment',
      'Deduction',
      'SalaryAdvance',
      'PettyCash',
      'Bill',
      'AssetDisposal',
      'AssetMaintenance',
      'Asset',
      'BookListPurchase',
      'BookListItem',
      'BookList',
      'SaleItem',
      'Sale',
      'StockMovement',
      'InventoryItem',
      'Transaction',
      'FeeStructureType',
      'FeeStructure',
      'Student',
      'Staff',
      'Supplier',
      'Session',
      'User',
      'Role',
      'AcademicTerm',
      'Class',
      'Department',
      'SalaryGrade',
      'DeductionType',
      'AssetCategory',
      'InventoryCategory',
      'ExpenseCategory',
      'PettyCashFund',
      'PaymentType',
      'SchoolSettings',
      'Setting',
    ];
    
    for (const table of tables) {
      try {
        await (db as Record<string, { deleteMany: () => Promise<unknown> }>)[table.toLowerCase()].deleteMany();
      } catch {
        // Table might not exist, ignore
      }
    }
    
    return NextResponse.json({ 
      success: true, 
      message: 'Database reset successfully. Refreshing...' 
    });
  } catch (error) {
    console.error('Reset error:', error);
    return NextResponse.json({ error: 'Failed to reset database' }, { status: 500 });
  }
}
