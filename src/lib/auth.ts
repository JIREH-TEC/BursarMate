import { db } from './db';
import { randomBytes, createHash } from 'crypto';

// Password hashing using Node.js crypto (consistent across environments)
export async function hashPassword(password: string): Promise<string> {
  return createHash('sha256').update(password).digest('hex');
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const passwordHash = await hashPassword(password);
  return passwordHash === hash;
}

// Token generation
export function generateToken(): string {
  return randomBytes(32).toString('hex');
}

export function generateReceiptNumber(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = randomBytes(4).toString('hex').toUpperCase();
  return `RCP-${timestamp}-${random}`;
}

export function generateReference(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = randomBytes(6).toString('hex').toUpperCase();
  return `TXN-${timestamp}-${random}`;
}

// Session management
export async function createSession(userId: string): Promise<string> {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
  
  await db.session.create({
    data: {
      userId,
      token,
      expiresAt,
    },
  });
  
  return token;
}

export async function validateSession(token: string) {
  const session = await db.session.findUnique({
    where: { token },
    include: {
      user: {
        include: { role: true },
      },
    },
  });
  
  if (!session) return null;
  if (session.expiresAt < new Date()) return null;
  
  // Renew session expiry on successful validation
  const newExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await db.session.update({
    where: { id: session.id },
    data: { expiresAt: newExpiresAt },
  });
  
  return session;
}

export async function deleteSession(token: string) {
  try {
    await db.session.delete({ where: { token } });
  } catch {
    // Session might not exist
  }
}

// Audit logging
export async function createAuditLog(data: {
  userId?: string;
  action: string;
  entity: string;
  entityId?: string;
  oldValues?: object;
  newValues?: object;
  ipAddress?: string;
  userAgent?: string;
}) {
  await db.auditLog.create({
    data: {
      userId: data.userId,
      action: data.action,
      entity: data.entity,
      entityId: data.entityId,
      oldValues: data.oldValues ? JSON.stringify(data.oldValues) : null,
      newValues: data.newValues ? JSON.stringify(data.newValues) : null,
      ipAddress: data.ipAddress,
      userAgent: data.userAgent,
    },
  });
}

// Permission checking
export const ROLE_PERMISSIONS: Record<string, string[]> = {
  'system_admin': [
    'users.view', 'users.create', 'users.edit', 'users.delete',
    'students.view', 'students.create', 'students.edit', 'students.delete',
    'transactions.view', 'transactions.create', 'transactions.edit', 'transactions.delete',
    'inventory.view', 'inventory.create', 'inventory.edit', 'inventory.delete',
    'sales.view', 'sales.create', 'sales.edit', 'sales.delete',
    'staff.view', 'staff.create', 'staff.edit', 'staff.delete',
    'salary.view', 'salary.create', 'salary.edit', 'salary.process',
    'expenses.view', 'expenses.create', 'expenses.edit', 'expenses.delete',
    'assets.view', 'assets.create', 'assets.edit', 'assets.delete',
    'reports.view', 'reports.export',
    'audit.view',
    'settings.view', 'settings.edit',
  ],
  'bursar': [
    'students.view', 'students.create', 'students.edit',
    'transactions.view', 'transactions.create', 'transactions.edit',
    'inventory.view', 'inventory.create', 'inventory.edit',
    'sales.view', 'sales.create', 'sales.edit',
    'staff.view', 'staff.create', 'staff.edit',
    'salary.view', 'salary.create', 'salary.edit', 'salary.process',
    'expenses.view', 'expenses.create', 'expenses.edit',
    'assets.view', 'assets.create', 'assets.edit',
    'reports.view', 'reports.export',
    'audit.view',
  ],
  'bursary_assistant': [
    'students.view', 'students.create',
    'transactions.view', 'transactions.create',
    'inventory.view', 'inventory.create',
    'sales.view', 'sales.create',
    'staff.view',
    'salary.view',
    'expenses.view', 'expenses.create',
    'assets.view',
    'reports.view',
  ],
  'proprietor': [
    'students.view',
    'transactions.view',
    'inventory.view',
    'sales.view',
    'staff.view',
    'salary.view',
    'expenses.view',
    'assets.view',
    'reports.view',
    'audit.view',
  ],
  'teacher': [
    'students.view',
    'transactions.view',
  ],
};

export function hasPermission(roleName: string, permission: string): boolean {
  const permissions = ROLE_PERMISSIONS[roleName] || [];
  return permissions.includes(permission);
}

// Nigerian PAYE Tax Calculation
export function calculatePAYE(annualGross: number): number {
  // Nigerian PAYE Tax Bands (2024)
  const taxBrackets = [
    { min: 0, max: 300000, rate: 0.07 },
    { min: 300000, max: 600000, rate: 0.11 },
    { min: 600000, max: 1100000, rate: 0.15 },
    { min: 1100000, max: 1600000, rate: 0.19 },
    { min: 1600000, max: 3200000, rate: 0.21 },
    { min: 3200000, max: Infinity, rate: 0.24 },
  ];
  
  // Consolidated Relief Allowance (CRA)
  const cra = Math.max(200000, 0.01 * annualGross) + 0.2 * annualGross;
  const taxableIncome = Math.max(0, annualGross - cra);
  
  let totalTax = 0;
  let remainingIncome = taxableIncome;
  
  for (const bracket of taxBrackets) {
    if (remainingIncome <= 0) break;
    
    const taxableInBracket = Math.min(
      remainingIncome,
      bracket.max - bracket.min
    );
    
    totalTax += taxableInBracket * bracket.rate;
    remainingIncome -= taxableInBracket;
  }
  
  // Monthly tax
  return totalTax / 12;
}

// Format currency (Nigerian Naira)
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 2,
  }).format(amount);
}

// Format date
export function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(d);
}

// Format datetime
export function formatDateTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

// Get initials from name
export function getInitials(firstName: string, lastName: string): string {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
}
