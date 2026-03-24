import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Create default departments
  const departments = [
    { name: 'Administration', description: 'Administrative staff' },
    { name: 'Teaching', description: 'Teaching staff' },
    { name: 'Non-Teaching', description: 'Non-teaching staff' },
    { name: 'Finance', description: 'Finance and accounts' },
    { name: 'Maintenance', description: 'Maintenance and operations' },
  ];

  for (const dept of departments) {
    await prisma.department.upsert({
      where: { name: dept.name },
      update: {},
      create: dept,
    });
  }

  console.log('Departments seeded');

  // Create default salary grades
  const salaryGrades = [
    { name: 'Level 1 - Entry', basicSalary: 30000, housingAllowance: 5000, transportAllowance: 3000, mealAllowance: 2000, otherAllowances: 0 },
    { name: 'Level 2 - Junior', basicSalary: 50000, housingAllowance: 10000, transportAllowance: 5000, mealAllowance: 3000, otherAllowances: 2000 },
    { name: 'Level 3 - Mid', basicSalary: 80000, housingAllowance: 15000, transportAllowance: 8000, mealAllowance: 5000, otherAllowances: 5000 },
    { name: 'Level 4 - Senior', basicSalary: 120000, housingAllowance: 25000, transportAllowance: 12000, mealAllowance: 8000, otherAllowances: 10000 },
    { name: 'Level 5 - Management', basicSalary: 200000, housingAllowance: 50000, transportAllowance: 20000, mealAllowance: 15000, otherAllowances: 20000 },
  ];

  for (const grade of salaryGrades) {
    await prisma.salaryGrade.upsert({
      where: { name: grade.name },
      update: {},
      create: grade,
    });
  }

  console.log('Salary grades seeded');

  // Create default deduction types
  const deductionTypes = [
    { name: 'PAYE Tax', description: 'Pay As You Earn Tax', isPercentage: true, value: 0, isStatutory: true },
    { name: 'Pension', description: 'Contributory Pension', isPercentage: true, value: 8, isStatutory: true },
    { name: 'Cooperative', description: 'Cooperative Society Contribution', isPercentage: false, value: 0, isStatutory: false },
    { name: 'Union Dues', description: 'Staff Union Dues', isPercentage: false, value: 0, isStatutory: false },
    { name: 'Salary Advance', description: 'Salary Advance Repayment', isPercentage: false, value: 0, isStatutory: false },
  ];

  for (const dt of deductionTypes) {
    await prisma.deductionType.upsert({
      where: { name: dt.name },
      update: {},
      create: dt,
    });
  }

  console.log('Deduction types seeded');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
