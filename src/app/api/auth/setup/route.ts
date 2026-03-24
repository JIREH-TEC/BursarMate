import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { hashPassword, createSession, ROLE_PERMISSIONS } from '@/lib/auth';

export async function GET() {
  try {
    // Check if setup is complete
    const settings = await db.schoolSettings.findFirst();
    const userCount = await db.user.count();
    
    const needsSetup = !settings?.setupComplete || userCount === 0;
    
    return NextResponse.json({ 
      needsSetup,
      setupComplete: settings?.setupComplete || false,
      hasUsers: userCount > 0,
      settings: settings,
    });
  } catch (error) {
    console.error('Setup check error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { step, data } = body;
    
    switch (step) {
      case 'check-setup': {
        const settings = await db.schoolSettings.findFirst();
        const userCount = await db.user.count();
        
        return NextResponse.json({ 
          needsSetup: !settings?.setupComplete || userCount === 0,
        });
      }
      
      case 'create-admin': {
        const { firstName, lastName, email, password, username } = data;
        
        // Check if user already exists
        const existingUser = await db.user.findFirst({
          where: {
            OR: [{ email }, { username }],
          },
        });
        
        if (existingUser) {
          // If user exists, return their ID so setup can continue
          return NextResponse.json({ 
            success: true,
            userId: existingUser.id,
            message: 'User already exists, continuing setup',
          });
        }
        
        // Create admin role if it doesn't exist
        let adminRole = await db.role.findUnique({
          where: { name: 'system_admin' },
        });
        
        if (!adminRole) {
          adminRole = await db.role.create({
            data: {
              name: 'system_admin',
              displayName: 'System Administrator',
              permissions: JSON.stringify(ROLE_PERMISSIONS['system_admin']),
            },
          });
        }
        
        // Create other roles if they don't exist
        const rolesToCreate = [
          { name: 'bursar', displayName: 'Bursar', permissions: ROLE_PERMISSIONS['bursar'] },
          { name: 'bursary_assistant', displayName: 'Bursary Assistant', permissions: ROLE_PERMISSIONS['bursary_assistant'] },
          { name: 'proprietor', displayName: 'Proprietor', permissions: ROLE_PERMISSIONS['proprietor'] },
          { name: 'teacher', displayName: 'Teacher', permissions: ROLE_PERMISSIONS['teacher'] },
        ];
        
        for (const roleData of rolesToCreate) {
          const existing = await db.role.findUnique({ where: { name: roleData.name } });
          if (!existing) {
            await db.role.create({
              data: {
                name: roleData.name,
                displayName: roleData.displayName,
                permissions: JSON.stringify(roleData.permissions),
              },
            });
          }
        }
        
        // Create admin user
        const passwordHash = await hashPassword(password);
        const user = await db.user.create({
          data: {
            email,
            username: username || email.split('@')[0],
            passwordHash,
            firstName,
            lastName,
            roleId: adminRole.id,
            isActive: true,
          },
          include: { role: true },
        });
        
        return NextResponse.json({ 
          success: true,
          userId: user.id,
        });
      }
      
      case 'school-info': {
        const { name, address, phone, email, motto, logo } = data;
        
        // Create or update school settings
        let settings = await db.schoolSettings.findFirst();
        
        if (settings) {
          settings = await db.schoolSettings.update({
            where: { id: settings.id },
            data: { name, address, phone, email, motto, logo },
          });
        } else {
          settings = await db.schoolSettings.create({
            data: { name, address, phone, email, motto, logo },
          });
        }
        
        return NextResponse.json({ success: true, settings });
      }
      
      case 'academic-config': {
        const { terms, academicYear, currentTerm } = data;
        
        // Create terms only if dates are provided
        if (terms && terms.length > 0) {
          for (const term of terms) {
            // Only create term if at least start date is provided
            if (term.startDate && term.endDate) {
              try {
                await db.academicTerm.create({
                  data: {
                    name: term.name,
                    startDate: new Date(term.startDate),
                    endDate: new Date(term.endDate),
                    isActive: term.name === currentTerm,
                  },
                });
              } catch {
                // Term might already exist, try update
                const existing = await db.academicTerm.findFirst({
                  where: { name: term.name },
                });
                if (existing) {
                  await db.academicTerm.update({
                    where: { id: existing.id },
                    data: {
                      startDate: new Date(term.startDate),
                      endDate: new Date(term.endDate),
                      isActive: term.name === currentTerm,
                    },
                  });
                }
              }
            }
          }
        }
        
        // Update school settings
        let settings = await db.schoolSettings.findFirst();
        if (settings) {
          settings = await db.schoolSettings.update({
            where: { id: settings.id },
            data: { 
              academicYear, 
              currentTerm,
              setupComplete: true,
            },
          });
        } else {
          // Create settings if not exists
          settings = await db.schoolSettings.create({
            data: {
              name: 'School',
              academicYear, 
              currentTerm,
              setupComplete: true,
            },
          });
        }
        
        // Create default payment types
        const defaultPaymentTypes = [
          { name: 'School Fees', description: 'Termly school fees', isRecurring: true },
          { name: 'Registration Fee', description: 'One-time registration fee', isRecurring: false },
          { name: 'Uniform', description: 'School uniform payment', isRecurring: false },
          { name: 'Cardigan', description: 'School cardigan/sweater', isRecurring: false },
          { name: 'Sportswear', description: 'Physical education/sports wear', isRecurring: false },
          { name: 'Books', description: 'Textbooks and materials', isRecurring: false },
          { name: 'Bus/Transport', description: 'School bus/transport fees', isRecurring: true },
          { name: 'PTA Levy', description: 'Parent-Teacher Association levy', isRecurring: true },
          { name: 'Sports Fee', description: 'Sports and physical education fee', isRecurring: true },
          { name: 'Computer Fee', description: 'Computer laboratory fee', isRecurring: true },
          { name: 'Library Fee', description: 'Library and book rental fee', isRecurring: true },
          { name: 'Lab Fee', description: 'Science laboratory fee', isRecurring: true },
          { name: 'Development Fee', description: 'School development levy', isRecurring: true },
          { name: 'New Intake Fee', description: 'One-time fee for new students', isRecurring: false },
        ];
        
        for (const pt of defaultPaymentTypes) {
          const existing = await db.paymentType.findFirst({ where: { name: pt.name } });
          if (!existing) {
            await db.paymentType.create({ data: pt });
          }
        }
        
        // Create default expense categories
        const defaultExpenseCategories = [
          { name: 'Salaries & Wages', description: 'Staff salary payments' },
          { name: 'Utilities', description: 'Electricity, water, internet' },
          { name: 'Maintenance', description: 'Building and equipment maintenance' },
          { name: 'Office Supplies', description: 'Stationery and office materials' },
          { name: 'Teaching Materials', description: 'Educational materials and resources' },
          { name: 'Transportation', description: 'Vehicle maintenance and fuel' },
          { name: 'Events', description: 'School events and activities' },
          { name: 'Miscellaneous', description: 'Other expenses' },
        ];
        
        for (const cat of defaultExpenseCategories) {
          const existing = await db.expenseCategory.findFirst({ where: { name: cat.name } });
          if (!existing) {
            await db.expenseCategory.create({ data: cat });
          }
        }
        
        // Create default inventory categories
        const defaultInventoryCategories = [
          { name: 'Textbooks', description: 'Educational textbooks' },
          { name: 'Exercise Books', description: 'Notebooks and exercise books' },
          { name: 'Stationery', description: 'Pens, pencils, rulers, etc.' },
          { name: 'Uniforms', description: 'School uniforms' },
          { name: 'Sports Equipment', description: 'Sports and games equipment' },
          { name: 'Electronics', description: 'Electronic devices and accessories' },
        ];
        
        for (const cat of defaultInventoryCategories) {
          const existing = await db.inventoryCategory.findFirst({ where: { name: cat.name } });
          if (!existing) {
            await db.inventoryCategory.create({ data: cat });
          }
        }
        
        // Create default asset categories
        const defaultAssetCategories = [
          { name: 'Buildings', description: 'School buildings and structures', depreciationRate: 5 },
          { name: 'Furniture', description: 'Desks, chairs, tables', depreciationRate: 10 },
          { name: 'Equipment', description: 'Laboratory and teaching equipment', depreciationRate: 15 },
          { name: 'Vehicles', description: 'School buses and vehicles', depreciationRate: 20 },
          { name: 'Computers', description: 'Computers and IT equipment', depreciationRate: 25 },
          { name: 'Library Books', description: 'Library collection', depreciationRate: 10 },
        ];
        
        for (const cat of defaultAssetCategories) {
          const existing = await db.assetCategory.findFirst({ where: { name: cat.name } });
          if (!existing) {
            await db.assetCategory.create({ data: cat });
          }
        }
        
        // Create default deduction types
        const defaultDeductionTypes = [
          { name: 'PAYE Tax', description: 'Pay As You Earn tax', isPercentage: true, value: 0, isStatutory: true },
          { name: 'Pension', description: 'Contributory pension', isPercentage: true, value: 8, isStatutory: true },
          { name: 'Cooperative', description: 'Cooperative society contribution', isPercentage: false, value: 0, isStatutory: false },
          { name: 'Union Dues', description: 'Staff union dues', isPercentage: false, value: 0, isStatutory: false },
        ];
        
        for (const dt of defaultDeductionTypes) {
          const existing = await db.deductionType.findFirst({ where: { name: dt.name } });
          if (!existing) {
            await db.deductionType.create({ data: dt });
          }
        }
        
        // Create default departments
        const defaultDepartments = [
          { name: 'Administration', description: 'School administration' },
          { name: 'Teaching', description: 'Teaching staff' },
          { name: 'Support', description: 'Support staff' },
        ];
        
        for (const dept of defaultDepartments) {
          const existing = await db.department.findFirst({ where: { name: dept.name } });
          if (!existing) {
            await db.department.create({ data: dept });
          }
        }
        
        // Create default classes
        const defaultClasses = [
          'Nursery 1', 'Nursery 2', 'Nursery 3',
          'Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6',
          'JSS 1', 'JSS 2', 'JSS 3',
          'SS 1', 'SS 2', 'SS 3',
        ];
        
        for (const className of defaultClasses) {
          const existing = await db.class.findFirst({ where: { name: className } });
          if (!existing) {
            await db.class.create({ data: { name: className } });
          }
        }
        
        return NextResponse.json({ 
          success: true, 
          setupComplete: true,
          settings,
        });
      }
      
      case 'complete': {
        // Final step - login the admin user
        const { userId } = data;
        
        const user = await db.user.findUnique({
          where: { id: userId },
          include: { role: true },
        });
        
        if (!user) {
          return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }
        
        // Create session
        const token = await createSession(user.id);
        
        // Update last login
        await db.user.update({
          where: { id: user.id },
          data: { lastLogin: new Date() },
        });
        
        const { passwordHash, ...userWithoutPassword } = user;
        
        return NextResponse.json({
          success: true,
          user: userWithoutPassword,
          token,
        });
      }
      
      default:
        return NextResponse.json({ error: 'Invalid step' }, { status: 400 });
    }
  } catch (error) {
    console.error('Setup error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
