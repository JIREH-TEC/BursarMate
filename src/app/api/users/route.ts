import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateSession, hashPassword, createAuditLog, ROLE_PERMISSIONS, hasPermission } from '@/lib/auth';

// GET - List users
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    // Check permission
    if (!hasPermission(session.user.role.name, 'users.view')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '20');
    const search = searchParams.get('search') || '';
    const roleId = searchParams.get('roleId') || '';
    const status = searchParams.get('status') || '';
    
    const where: Record<string, unknown> = {};
    
    if (search) {
      where.OR = [
        { firstName: { contains: search } },
        { lastName: { contains: search } },
        { email: { contains: search } },
        { username: { contains: search } },
      ];
    }
    
    if (roleId) {
      where.roleId = roleId;
    }
    
    if (status === 'active') {
      where.isActive = true;
    } else if (status === 'inactive') {
      where.isActive = false;
    }
    
    const [users, total] = await Promise.all([
      db.user.findMany({
        where,
        include: { role: true },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      db.user.count({ where }),
    ]);
    
    // Remove password hashes
    const safeUsers = users.map(({ passwordHash, ...user }) => user);
    
    // Get all roles for the dropdown
    const roles = await db.role.findMany({
      orderBy: { displayName: 'asc' },
    });
    
    return NextResponse.json({
      users: safeUsers,
      roles,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Get users error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST - Create user
export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    // Check permission
    if (!hasPermission(session.user.role.name, 'users.create')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { firstName, lastName, email, username, password, roleId, isActive } = body;
    
    // Check if user exists
    const existingUser = await db.user.findFirst({
      where: {
        OR: [{ email }, { username }],
      },
    });
    
    if (existingUser) {
      return NextResponse.json(
        { error: 'User with this email or username already exists' },
        { status: 400 }
      );
    }
    
    // Validate role
    const role = await db.role.findUnique({ where: { id: roleId } });
    if (!role) {
      return NextResponse.json({ error: 'Invalid role' }, { status: 400 });
    }
    
    // Create user
    const passwordHash = await hashPassword(password);
    const user = await db.user.create({
      data: {
        email,
        username,
        passwordHash,
        firstName,
        lastName,
        roleId,
        isActive: isActive ?? true,
      },
      include: { role: true },
    });
    
    // Create audit log
    await createAuditLog({
      userId: session.user.id,
      action: 'create',
      entity: 'user',
      entityId: user.id,
      newValues: { email, username, firstName, lastName, roleId },
    });
    
    const { passwordHash: _, ...userWithoutPassword } = user;
    
    return NextResponse.json({ user: userWithoutPassword });
  } catch (error) {
    console.error('Create user error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PUT - Update user
export async function PUT(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    // Check permission
    if (!hasPermission(session.user.role.name, 'users.edit')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const body = await request.json();
    const { id, firstName, lastName, email, username, password, roleId, isActive } = body;
    
    if (!id) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }
    
    // Get existing user
    const existingUser = await db.user.findUnique({ where: { id } });
    if (!existingUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }
    
    // Check for duplicate email/username
    if ((email && email !== existingUser.email) || (username && username !== existingUser.username)) {
      const duplicate = await db.user.findFirst({
        where: {
          AND: [
            { id: { not: id } },
            {
              OR: [
                ...(email ? [{ email }] : []),
                ...(username ? [{ username }] : []),
              ],
            },
          ],
        },
      });
      
      if (duplicate) {
        return NextResponse.json(
          { error: 'Email or username already in use' },
          { status: 400 }
        );
      }
    }
    
    // Build update data - only include defined fields
    const updateData: Record<string, unknown> = {};
    
    if (firstName !== undefined) updateData.firstName = firstName;
    if (lastName !== undefined) updateData.lastName = lastName;
    if (email !== undefined) updateData.email = email;
    if (username !== undefined) updateData.username = username;
    if (roleId !== undefined) updateData.roleId = roleId;
    if (isActive !== undefined) updateData.isActive = isActive;
    
    // Only update password if a new one is provided
    if (password && password.trim() !== '') {
      updateData.passwordHash = await hashPassword(password);
    }
    
    // Update user
    const user = await db.user.update({
      where: { id },
      data: updateData,
      include: { role: true },
    });
    
    // Create audit log
    await createAuditLog({
      userId: session.user.id,
      action: 'update',
      entity: 'user',
      entityId: user.id,
      oldValues: existingUser,
      newValues: { firstName, lastName, email, username, roleId, isActive, passwordChanged: !!password },
    });
    
    const { passwordHash, ...userWithoutPassword } = user;
    
    return NextResponse.json({ user: userWithoutPassword });
  } catch (error) {
    console.error('Update user error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE - Delete user
export async function DELETE(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    
    const session = await validateSession(token || '');
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    
    // Check permission
    if (!hasPermission(session.user.role.name, 'users.delete')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    
    if (!id) {
      return NextResponse.json({ error: 'User ID required' }, { status: 400 });
    }
    
    // Prevent self-deletion
    if (id === session.user.id) {
      return NextResponse.json(
        { error: 'Cannot delete your own account' },
        { status: 400 }
      );
    }
    
    // Get existing user for audit
    const existingUser = await db.user.findUnique({ where: { id } });
    if (!existingUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }
    
    // Delete user
    await db.user.delete({ where: { id } });
    
    // Create audit log
    await createAuditLog({
      userId: session.user.id,
      action: 'delete',
      entity: 'user',
      entityId: id,
      oldValues: existingUser,
    });
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete user error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
