'use client';

import { useState, useEffect, createContext, useContext, ReactNode, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  LayoutDashboard, GraduationCap, BookOpen, Users, Receipt, Package, 
  BarChart3, ClipboardList, UserCog, Settings, Menu, X, LogOut, 
  ChevronLeft, ChevronRight, Bell, Search, Plus, Edit, Trash2, 
  Eye, Download, Upload, Filter, Calendar, DollarSign, TrendingUp,
  TrendingDown, AlertTriangle, CheckCircle, Clock, User, Building,
  Phone, Mail, MapPin, Save, RefreshCw, Printer, FileText, CreditCard,
  Wallet, Banknote, ArrowUpRight, ArrowDownRight, Activity, Loader2,
  ShoppingCart, Calculator, FileSpreadsheet, Key
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { Toaster } from '@/components/ui/toaster';
import { format } from 'date-fns';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, Legend } from 'recharts';

// Types
interface User {
  id: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  role: {
    id: string;
    name: string;
    displayName: string;
    permissions: string;
  };
  isActive: boolean;
  lastLogin: string | null;
  createdAt: string;
}

interface SchoolSettings {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  logo: string | null;
  motto: string | null;
  currentTerm: string | null;
  academicYear: string | null;
  setupComplete: boolean;
}

// API Helper
const api = async (endpoint: string, options: RequestInit = {}, token?: string) => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  
  const response = await fetch(`/api${endpoint}`, {
    ...options,
    headers,
  });
  
  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(error.error || 'Request failed');
  }
  
  return response.json();
};

// App Context
interface AppContextType {
  user: User | null;
  token: string | null;
  schoolSettings: SchoolSettings | null;
  login: (user: User, token: string, settings?: SchoolSettings) => void;
  logout: () => void;
  setSchoolSettings: (settings: SchoolSettings) => void;
}

const AppContext = createContext<AppContextType | null>(null);

const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
};

// Format currency
const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 2,
  }).format(amount);
};

// Get initials
const getInitials = (firstName: string, lastName: string) => {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
};

// Permission check
const hasPermission = (roleName: string, permission: string): boolean => {
  const permissions: Record<string, string[]> = {
    'system_admin': ['*'],
    'bursar': ['students.*', 'transactions.*', 'inventory.*', 'sales.*', 'staff.*', 'salary.*', 'expenses.*', 'assets.*', 'reports.*'],
    'bursary_assistant': ['students.view', 'students.create', 'transactions.view', 'transactions.create', 'inventory.view', 'inventory.create', 'sales.view', 'sales.create', 'staff.view', 'salary.view', 'expenses.view', 'expenses.create', 'assets.view', 'reports.view'],
    'proprietor': ['students.view', 'transactions.view', 'inventory.view', 'sales.view', 'staff.view', 'salary.view', 'expenses.view', 'assets.view', 'reports.view'],
    'teacher': ['students.view', 'transactions.view'],
  };
  
  const rolePerms = permissions[roleName] || [];
  return rolePerms.includes('*') || rolePerms.some(p => p === permission || p.endsWith('.*') && permission.startsWith(p.replace('*', '')));
};

// Navigation items
const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'students', label: 'Student Financials', icon: GraduationCap },
  { id: 'bookshop', label: 'Bookshop & Stock', icon: BookOpen },
  { id: 'salary', label: 'Staff Salaries', icon: Users },
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'assets', label: 'Asset Register', icon: Package },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'audit', label: 'Audit Trail', icon: ClipboardList },
  { id: 'users', label: 'User Management', icon: UserCog, adminOnly: true },
  { id: 'settings', label: 'Settings', icon: Settings },
];

// Printable Receipt Component
interface ReceiptItem {
  name: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
}

interface ReceiptData {
  receiptNumber: string;
  date: string;
  customerName?: string;
  studentName?: string;
  studentId?: string;
  items: ReceiptItem[];
  totalAmount: number;
  discount: number;
  finalAmount: number;
  paymentMethod: string;
  schoolName: string;
  schoolAddress?: string;
  schoolPhone?: string;
  schoolEmail?: string;
  schoolMotto?: string;
  schoolLogo?: string;
  processedBy: string;
  type: 'sale' | 'fee';
  paymentType?: string;
}

function PrintableReceipt({ data, onClose }: { data: ReceiptData; onClose: () => void }) {
  const receiptRef = useRef<HTMLDivElement>(null);
  
  const handlePrint = () => {
    try {
      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        alert('Unable to open print window. Please check your popup blocker settings and try again.');
        return;
      }
      
      if (receiptRef.current) {
        const printContent = `
          <!DOCTYPE html>
          <html>
          <head>
            <title>Receipt - ${data.receiptNumber}</title>
            <style>
              * { margin: 0; padding: 0; box-sizing: border-box; }
              body { 
                font-family: 'Segoe UI', Arial, sans-serif; 
                padding: 20px; 
                max-width: 300px; 
                margin: 0 auto;
                background: white;
                color: #000;
              }
              .header { text-align: center; border-bottom: 2px dashed #333; padding-bottom: 15px; margin-bottom: 15px; }
              .logo { max-width: 80px; max-height: 80px; margin: 0 auto 10px auto; display: block; }
              .school-name { font-size: 18px; font-weight: bold; color: #000; margin-bottom: 5px; }
              .school-info { font-size: 11px; color: #444; }
              .motto { font-style: italic; font-size: 10px; color: #666; margin-top: 5px; }
              .receipt-title { 
                text-align: center; 
                font-size: 14px; 
                font-weight: bold; 
                background: #f0f0f0; 
                padding: 8px; 
                margin: 15px 0;
                border-radius: 4px;
              }
              .info-row { display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 5px; }
              .info-label { color: #666; }
              .info-value { font-weight: 500; }
              .items-table { width: 100%; border-collapse: collapse; margin: 15px 0; font-size: 11px; }
              .items-table th { text-align: left; padding: 8px 4px; border-bottom: 1px solid #ddd; }
              .items-table td { padding: 6px 4px; border-bottom: 1px solid #eee; }
              .items-table .text-right { text-align: right; }
              .totals { margin-top: 15px; border-top: 2px dashed #333; padding-top: 10px; }
              .total-row { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 5px; }
              .grand-total { font-size: 16px; font-weight: bold; background: #f0f0f0; padding: 10px; margin-top: 10px; border-radius: 4px; }
              .footer { text-align: center; margin-top: 20px; padding-top: 15px; border-top: 1px dashed #ddd; font-size: 10px; color: #666; }
              .thank-you { font-size: 12px; font-weight: bold; margin-bottom: 5px; }
              @media print { body { padding: 0; } }
              @page { margin: 0; }
            </style>
          </head>
          <body>
            <div class="header">
              ${data.schoolLogo ? `<img src="${data.schoolLogo}" alt="School Logo" class="logo" onerror="this.style.display='none'" />` : ''}
              <div class="school-name">${data.schoolName}</div>
              ${data.schoolAddress ? `<div class="school-info">${data.schoolAddress}</div>` : ''}
              ${data.schoolPhone ? `<div class="school-info">Tel: ${data.schoolPhone}</div>` : ''}
              ${data.schoolEmail ? `<div class="school-info">${data.schoolEmail}</div>` : ''}
              ${data.schoolMotto ? `<div class="motto">${data.schoolMotto}</div>` : ''}
            </div>
            
            <div class="receipt-title">
              ${data.type === 'sale' ? 'BOOKSHOP RECEIPT' : 'FEE PAYMENT RECEIPT'}
            </div>
            
            <div class="info-row">
              <span class="info-label">Receipt No:</span>
              <span class="info-value">${data.receiptNumber}</span>
            </div>
            <div class="info-row">
              <span class="info-label">Date:</span>
              <span class="info-value">${data.date}</span>
            </div>
            ${data.studentName ? `
              <div class="info-row">
                <span class="info-label">Student:</span>
                <span class="info-value">${data.studentName}</span>
              </div>
              <div class="info-row">
                <span class="info-label">Student ID:</span>
                <span class="info-value">${data.studentId}</span>
              </div>
            ` : ''}
            ${data.customerName ? `
              <div class="info-row">
                <span class="info-label">Customer:</span>
                <span class="info-value">${data.customerName}</span>
              </div>
            ` : ''}
            ${data.paymentType ? `
              <div class="info-row">
                <span class="info-label">Payment Type:</span>
                <span class="info-value">${data.paymentType}</span>
              </div>
            ` : ''}
            
            <table class="items-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th class="text-right">Qty</th>
                  <th class="text-right">Price</th>
                  <th class="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                ${data.items.map(item => `
                  <tr>
                    <td>${item.name}</td>
                    <td class="text-right">${item.quantity}</td>
                    <td class="text-right">₦${item.unitPrice.toLocaleString()}</td>
                    <td class="text-right">₦${item.total.toLocaleString()}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
            
            <div class="totals">
              <div class="total-row">
                <span>Subtotal:</span>
                <span>₦${data.totalAmount.toLocaleString()}</span>
              </div>
              ${data.discount > 0 ? `
                <div class="total-row">
                  <span>Discount:</span>
                  <span>-₦${data.discount.toLocaleString()}</span>
                </div>
              ` : ''}
              <div class="grand-total">
                <div class="total-row">
                  <span>TOTAL:</span>
                  <span>₦${data.finalAmount.toLocaleString()}</span>
                </div>
              </div>
              <div class="info-row" style="margin-top: 10px;">
                <span class="info-label">Payment Method:</span>
                <span class="info-value">${data.paymentMethod}</span>
              </div>
            </div>
            
            <div class="footer">
              <div class="thank-you">Thank you for your payment!</div>
              <div>Processed by: ${data.processedBy}</div>
              <div style="margin-top: 5px;">This is a computer generated receipt</div>
            </div>
          </body>
          </html>
        `;
        
        printWindow.document.write(printContent);
        printWindow.document.close();
        
        // Wait for images to load before printing
        setTimeout(() => {
          printWindow.focus();
          printWindow.print();
          // Don't auto-close - let user close it manually after printing
        }, 250);
      }
    } catch (error) {
      console.error('Print error:', error);
      alert('An error occurred while trying to print. Please try again.');
    }
  };
  
  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-w-md max-h-[90vh] overflow-hidden !flex !flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-teal-400" />
            Receipt - {data.receiptNumber}
          </DialogTitle>
        </DialogHeader>
        
        <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
        {/* Receipt Preview */}
        <div ref={receiptRef} className="bg-white text-black p-4 rounded-lg text-sm">
          <div className="text-center border-b-2 border-dashed border-gray-300 pb-3 mb-3">
            {data.schoolLogo && (
              <img src={data.schoolLogo} alt="School Logo" className="w-16 h-16 object-contain mx-auto mb-2" />
            )}
            <h3 className="font-bold text-lg">{data.schoolName}</h3>
            {data.schoolAddress && <p className="text-xs text-gray-600">{data.schoolAddress}</p>}
            {data.schoolPhone && <p className="text-xs text-gray-600">Tel: {data.schoolPhone}</p>}
            {data.schoolMotto && <p className="text-xs italic text-gray-500 mt-1">{data.schoolMotto}</p>}
          </div>
          
          <div className="text-center font-bold bg-gray-100 py-2 mb-3 rounded">
            {data.type === 'sale' ? 'BOOKSHOP RECEIPT' : 'FEE PAYMENT RECEIPT'}
          </div>
          
          <div className="space-y-1 text-xs mb-3">
            <div className="flex justify-between"><span className="text-gray-500">Receipt No:</span><span className="font-medium">{data.receiptNumber}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Date:</span><span className="font-medium">{data.date}</span></div>
            {data.studentName && <div className="flex justify-between"><span className="text-gray-500">Student:</span><span className="font-medium">{data.studentName}</span></div>}
            {data.studentId && <div className="flex justify-between"><span className="text-gray-500">Student ID:</span><span className="font-medium">{data.studentId}</span></div>}
            {data.customerName && <div className="flex justify-between"><span className="text-gray-500">Customer:</span><span className="font-medium">{data.customerName}</span></div>}
            {data.paymentType && <div className="flex justify-between"><span className="text-gray-500">Payment Type:</span><span className="font-medium">{data.paymentType}</span></div>}
          </div>
          
          <table className="w-full text-xs mb-3">
            <thead>
              <tr className="border-b border-gray-300">
                <th className="text-left py-1">Item</th>
                <th className="text-right py-1">Qty</th>
                <th className="text-right py-1">Price</th>
                <th className="text-right py-1">Total</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((item, i) => (
                <tr key={i} className="border-b border-gray-100">
                  <td className="py-1">{item.name}</td>
                  <td className="text-right py-1">{item.quantity}</td>
                  <td className="text-right py-1">₦{item.unitPrice.toLocaleString()}</td>
                  <td className="text-right py-1">₦{item.total.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          
          <div className="border-t-2 border-dashed border-gray-300 pt-2 space-y-1 text-xs">
            <div className="flex justify-between"><span>Subtotal:</span><span>₦{data.totalAmount.toLocaleString()}</span></div>
            {data.discount > 0 && <div className="flex justify-between"><span>Discount:</span><span>-₦{data.discount.toLocaleString()}</span></div>}
            <div className="flex justify-between font-bold text-base bg-gray-100 p-2 rounded mt-2">
              <span>TOTAL:</span><span>₦{data.finalAmount.toLocaleString()}</span>
            </div>
            <div className="flex justify-between mt-1"><span className="text-gray-500">Payment Method:</span><span>{data.paymentMethod}</span></div>
          </div>
          
          <div className="text-center mt-4 pt-3 border-t border-gray-200 text-xs text-gray-500">
            <p className="font-bold">Thank you for your payment!</p>
            <p>Processed by: {data.processedBy}</p>
          </div>
        </div>
        </ScrollArea>
        
        <DialogFooter className="flex gap-2">
          <Button onClick={onClose} variant="outline" className="flex-1 border-white/10">Close</Button>
          <Button onClick={handlePrint} className="flex-1 gradient-btn">
            <Printer className="w-4 h-4 mr-2" /> Print Receipt
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Setup Wizard Component
function SetupWizard({ onComplete }: { onComplete: (user: User, token: string, settings: SchoolSettings) => void }) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { toast } = useToast();
  
  const [adminData, setAdminData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    username: '',
    password: '',
    confirmPassword: '',
  });
  
  const [schoolData, setSchoolData] = useState({
    name: '',
    address: '',
    phone: '',
    email: '',
    motto: '',
    logo: '',
  });
  
  const [academicData, setAcademicData] = useState({
    academicYear: '',
    currentTerm: 'First Term',
    terms: [
      { name: 'First Term', startDate: '', endDate: '' },
      { name: 'Second Term', startDate: '', endDate: '' },
      { name: 'Third Term', startDate: '', endDate: '' },
    ],
  });
  
  const [createdUserId, setCreatedUserId] = useState<string | null>(null);
  
  const handleCreateAdmin = async () => {
    if (adminData.password !== adminData.confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    
    if (adminData.password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    
    setLoading(true);
    setError('');
    
    try {
      const result = await api('/auth/setup', {
        method: 'POST',
        body: JSON.stringify({ step: 'create-admin', data: adminData }),
      });
      
      setCreatedUserId(result.userId);
      setStep(2);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to create admin';
      // If user already exists, we might be able to proceed anyway
      if (errorMsg.includes('already exists')) {
        // Try to get the existing user ID
        setError('An admin user already exists. Please try logging in instead, or use a different email.');
      } else {
        setError(errorMsg);
      }
    } finally {
      setLoading(false);
    }
  };
  
  const handleSchoolInfo = async () => {
    if (!schoolData.name) {
      setError('School name is required');
      return;
    }
    
    setLoading(true);
    setError('');
    
    try {
      await api('/auth/setup', {
        method: 'POST',
        body: JSON.stringify({ step: 'school-info', data: schoolData }),
      });
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save school info');
    } finally {
      setLoading(false);
    }
  };
  
  const handleAcademicConfig = async () => {
    if (!academicData.academicYear) {
      setError('Academic year is required');
      return;
    }
    
    setLoading(true);
    setError('');
    
    try {
      await api('/auth/setup', {
        method: 'POST',
        body: JSON.stringify({ step: 'academic-config', data: academicData }),
      });
      
      // Complete setup and login
      const result = await api('/auth/setup', {
        method: 'POST',
        body: JSON.stringify({ step: 'complete', data: { userId: createdUserId } }),
      });
      
      toast({ title: 'Setup Complete!', description: 'Welcome to BursarMate Cloud' });
      onComplete(result.user, result.token, result.schoolSettings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to complete setup');
    } finally {
      setLoading(false);
    }
  };
  
  return (
    <div className="min-h-screen animated-gradient-bg flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-2xl"
      >
        <div className="bg-[#141B2D] border border-[#2A3548] rounded-2xl p-8">
          {/* Header */}
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold bg-gradient-to-r from-teal-400 to-purple-400 bg-clip-text text-transparent">
              BursarMate Cloud
            </h1>
            <p className="text-gray-400 mt-2">Setup Wizard - Step {step} of 3</p>
            <Progress value={(step / 3) * 100} className="mt-4 h-2" />
          </div>
          
          {error && (
            <Alert variant="destructive" className="mb-6 shake-error">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
              >
                <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
                  <User className="text-teal-400" />
                  Create Administrator Account
                </h2>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>First Name *</Label>
                    <Input
                      value={adminData.firstName}
                      onChange={e => setAdminData({ ...adminData, firstName: e.target.value })}
                      placeholder="John"
                      className="bg-white/5 border-white/10"
                    />
                  </div>
                  <div>
                    <Label>Last Name *</Label>
                    <Input
                      value={adminData.lastName}
                      onChange={e => setAdminData({ ...adminData, lastName: e.target.value })}
                      placeholder="Doe"
                      className="bg-white/5 border-white/10"
                    />
                  </div>
                  <div>
                    <Label>Email *</Label>
                    <Input
                      type="email"
                      value={adminData.email}
                      onChange={e => setAdminData({ ...adminData, email: e.target.value })}
                      placeholder="admin@school.com"
                      className="bg-white/5 border-white/10"
                    />
                  </div>
                  <div>
                    <Label>Username</Label>
                    <Input
                      value={adminData.username}
                      onChange={e => setAdminData({ ...adminData, username: e.target.value })}
                      placeholder="admin"
                      className="bg-white/5 border-white/10"
                    />
                  </div>
                  <div>
                    <Label>Password *</Label>
                    <Input
                      type="password"
                      value={adminData.password}
                      onChange={e => setAdminData({ ...adminData, password: e.target.value })}
                      placeholder="Min 8 characters"
                      className="bg-white/5 border-white/10"
                    />
                  </div>
                  <div>
                    <Label>Confirm Password *</Label>
                    <Input
                      type="password"
                      value={adminData.confirmPassword}
                      onChange={e => setAdminData({ ...adminData, confirmPassword: e.target.value })}
                      placeholder="Confirm password"
                      className="bg-white/5 border-white/10"
                    />
                  </div>
                </div>
                
                <Button
                  onClick={handleCreateAdmin}
                  disabled={loading || !adminData.firstName || !adminData.lastName || !adminData.email || !adminData.password}
                  className="w-full mt-6 gradient-btn"
                >
                  {loading ? <Loader2 className="animate-spin mr-2" /> : null}
                  Continue
                </Button>
              </motion.div>
            )}
            
            {step === 2 && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
              >
                <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
                  <Building className="text-teal-400" />
                  School Information
                </h2>
                
                <div className="space-y-4">
                  <div>
                    <Label>School Name *</Label>
                    <Input
                      value={schoolData.name}
                      onChange={e => setSchoolData({ ...schoolData, name: e.target.value })}
                      placeholder="Excellent Academy"
                      className="bg-white/5 border-white/10"
                    />
                  </div>
                  <div>
                    <Label>Address</Label>
                    <Input
                      value={schoolData.address}
                      onChange={e => setSchoolData({ ...schoolData, address: e.target.value })}
                      placeholder="123 Education Street, Lagos"
                      className="bg-white/5 border-white/10"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Phone</Label>
                      <Input
                        value={schoolData.phone}
                        onChange={e => setSchoolData({ ...schoolData, phone: e.target.value })}
                        placeholder="+234 801 234 5678"
                        className="bg-white/5 border-white/10"
                      />
                    </div>
                    <div>
                      <Label>Email</Label>
                      <Input
                        type="email"
                        value={schoolData.email}
                        onChange={e => setSchoolData({ ...schoolData, email: e.target.value })}
                        placeholder="info@school.com"
                        className="bg-white/5 border-white/10"
                      />
                    </div>
                  </div>
                  <div>
                    <Label>Motto</Label>
                    <Input
                      value={schoolData.motto}
                      onChange={e => setSchoolData({ ...schoolData, motto: e.target.value })}
                      placeholder="Excellence in Education"
                      className="bg-white/5 border-white/10"
                    />
                  </div>
                  <div>
                    <Label>School Logo</Label>
                    <div className="flex items-center gap-4">
                      {schoolData.logo ? (
                        <div className="relative">
                          <img 
                            src={schoolData.logo} 
                            alt="School Logo" 
                            className="w-20 h-20 object-contain rounded-lg border border-white/10"
                          />
                          <Button
                            size="sm"
                            variant="ghost"
                            className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-red-500/80 hover:bg-red-500 p-0"
                            onClick={() => setSchoolData({ ...schoolData, logo: '' })}
                          >
                            <X className="w-3 h-3" />
                          </Button>
                        </div>
                      ) : null}
                      <label className="flex-1">
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              // Convert to base64 for storage
                              const reader = new FileReader();
                              reader.onload = () => {
                                setSchoolData({ ...schoolData, logo: reader.result as string });
                              };
                              reader.readAsDataURL(file);
                            }
                          }}
                        />
                        <div className="flex items-center justify-center gap-2 py-4 px-4 border-2 border-dashed border-white/20 rounded-lg cursor-pointer hover:border-teal-500/50 hover:bg-white/5 transition-colors">
                          <Upload className="w-5 h-5 text-gray-400" />
                          <span className="text-sm text-gray-400">
                            {schoolData.logo ? 'Change Logo' : 'Upload School Logo'}
                          </span>
                        </div>
                      </label>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">This logo will appear on receipts and reports</p>
                  </div>
                </div>
                
                <div className="flex gap-4 mt-6">
                  <Button
                    onClick={() => setStep(1)}
                    variant="outline"
                    className="flex-1 border-white/10"
                  >
                    Back
                  </Button>
                  <Button
                    onClick={handleSchoolInfo}
                    disabled={loading || !schoolData.name}
                    className="flex-1 gradient-btn"
                  >
                    {loading ? <Loader2 className="animate-spin mr-2" /> : null}
                    Continue
                  </Button>
                </div>
              </motion.div>
            )}
            
            {step === 3 && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
              >
                <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
                  <Calendar className="text-teal-400" />
                  Academic Configuration
                </h2>
                
                <div className="space-y-4">
                  <div>
                    <Label>Academic Year *</Label>
                    <Input
                      value={academicData.academicYear}
                      onChange={e => setAcademicData({ ...academicData, academicYear: e.target.value })}
                      placeholder="2024/2025"
                      className="bg-white/5 border-white/10"
                    />
                  </div>
                  
                  <div>
                    <Label>Current Term</Label>
                    <Select
                      value={academicData.currentTerm}
                      onValueChange={v => setAcademicData({ ...academicData, currentTerm: v })}
                    >
                      <SelectTrigger className="bg-white/5 border-white/10">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="First Term">First Term</SelectItem>
                        <SelectItem value="Second Term">Second Term</SelectItem>
                        <SelectItem value="Third Term">Third Term</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div className="space-y-3">
                    <Label>Term Dates (Optional)</Label>
                    {academicData.terms.map((term, i) => (
                      <div key={i} className="grid grid-cols-3 gap-2 items-center">
                        <span className="text-sm text-gray-400">{term.name}</span>
                        <Input
                          type="date"
                          value={term.startDate}
                          onChange={e => {
                            const newTerms = [...academicData.terms];
                            newTerms[i].startDate = e.target.value;
                            setAcademicData({ ...academicData, terms: newTerms });
                          }}
                          className="bg-white/5 border-white/10 text-sm"
                        />
                        <Input
                          type="date"
                          value={term.endDate}
                          onChange={e => {
                            const newTerms = [...academicData.terms];
                            newTerms[i].endDate = e.target.value;
                            setAcademicData({ ...academicData, terms: newTerms });
                          }}
                          className="bg-white/5 border-white/10 text-sm"
                        />
                      </div>
                    ))}
                  </div>
                </div>
                
                <div className="flex gap-4 mt-6">
                  <Button
                    onClick={() => setStep(2)}
                    variant="outline"
                    className="flex-1 border-white/10"
                  >
                    Back
                  </Button>
                  <Button
                    onClick={handleAcademicConfig}
                    disabled={loading || !academicData.academicYear}
                    className="flex-1 gradient-btn"
                  >
                    {loading ? <Loader2 className="animate-spin mr-2" /> : null}
                    Complete Setup
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}

// Login Component
function LoginPage({ onLogin, onSetupNeeded }: { onLogin: (user: User, token: string, settings?: SchoolSettings) => void; onSetupNeeded: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    
    try {
      const result = await api('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      
      onLogin(result.user, result.token, result.schoolSettings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };
  
  return (
    <div className="min-h-screen animated-gradient-bg flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md"
      >
        <div className="bg-[#141B2D] border border-[#2A3548] rounded-2xl p-8">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold bg-gradient-to-r from-teal-400 to-purple-400 bg-clip-text text-transparent">
              BursarMate Cloud
            </h1>
            <p className="text-gray-400 mt-2">Sign in to your account</p>
          </div>
          
          {error && (
            <Alert variant="destructive" className="mb-6 shake-error">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <Label>Email or Username</Label>
              <Input
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="Enter email or username"
                className="bg-white/5 border-white/10"
                required
              />
            </div>
            <div>
              <Label>Password</Label>
              <Input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="bg-white/5 border-white/10"
                required
              />
            </div>
            
            <Button
              type="submit"
              disabled={loading || !email || !password}
              className="w-full gradient-btn"
            >
              {loading ? <Loader2 className="animate-spin mr-2" /> : null}
              Sign In
            </Button>
          </form>
          
          <div className="mt-6 text-center space-y-2">
            <button
              type="button"
              onClick={onSetupNeeded}
              className="text-sm text-teal-400 hover:underline block"
            >
              First time? Run Setup Wizard
            </button>
            <button
              type="button"
              onClick={async () => {
                if (confirm('This will delete all data and allow you to start fresh. Continue?')) {
                  try {
                    await api('/auth/reset', { method: 'POST' });
                    window.location.reload();
                  } catch (err) {
                    console.error('Reset failed:', err);
                  }
                }
              }}
              className="text-xs text-red-400 hover:underline block"
            >
              Reset Database (Start Over)
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

// Dashboard Component
function Dashboard({ token }: { token: string }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState('month');
  
  useEffect(() => {
    loadDashboard();
  }, [token, range]);
  
  const loadDashboard = async () => {
    setLoading(true);
    try {
      const result = await api(`/dashboard?range=${range}`, {}, token);
      setData(result);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    } finally {
      setLoading(false);
    }
  };
  
  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="gradient-spinner" />
      </div>
    );
  }
  
  const stats = [
    { label: 'Today\'s Collections', value: formatCurrency(data?.stats?.todayCollections || 0), icon: DollarSign, color: 'text-teal-400', trend: 'up' },
    { label: 'Total Students', value: data?.stats?.totalStudents || 0, icon: GraduationCap, color: 'text-purple-400' },
    { label: 'Active Staff', value: data?.stats?.activeStaff || 0, icon: Users, color: 'text-blue-400' },
    { label: 'Low Stock Items', value: data?.stats?.lowStockCount || 0, icon: AlertTriangle, color: 'text-yellow-400' },
  ];
  
  return (
    <div className="space-y-6 fade-in">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <Select value={range} onValueChange={setRange}>
          <SelectTrigger className="w-40 bg-white/5 border-white/10">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="today">Today</SelectItem>
            <SelectItem value="week">This Week</SelectItem>
            <SelectItem value="month">This Month</SelectItem>
            <SelectItem value="year">This Year</SelectItem>
          </SelectContent>
        </Select>
      </div>
      
      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
          >
            <Card className="bg-[#141B2D] border border-[#2A3548] hover:border-teal-500/30 transition-all module-students">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-400">{stat.label}</p>
                    <p className={`text-2xl font-bold mt-1 ${stat.color}`}>{stat.value}</p>
                  </div>
                  <stat.icon className={`w-10 h-10 ${stat.color} opacity-50`} />
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>
      
      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Collections Chart */}
        <Card className="bg-[#141B2D] border border-[#2A3548]">
          <CardHeader>
            <CardTitle className="text-lg">Collections Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data?.chartData || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                  <XAxis dataKey="date" tick={{ fill: '#9ca3af', fontSize: 12 }} />
                  <YAxis tick={{ fill: '#9ca3af', fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{
                      background: 'rgba(10, 15, 30, 0.95)',
                      border: '1px solid rgba(255,255,255,0.1)',
                      borderRadius: '8px',
                    }}
                    formatter={(value: number) => formatCurrency(value)}
                  />
                  <Line type="monotone" dataKey="amount" stroke="#2DD4BF" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
        
        {/* Expense Breakdown */}
        <Card className="bg-[#141B2D] border border-[#2A3548]">
          <CardHeader>
            <CardTitle className="text-lg">Expense Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data?.expensesByCategory || []}
                    dataKey="amount"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                    labelLine={false}
                  >
                    {['#2DD4BF', '#A78BFA', '#3B82F6', '#F59E0B', '#EF4444', '#22C55E'].map((color, i) => (
                      <Cell key={i} fill={color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: 'rgba(10, 15, 30, 0.95)',
                      border: '1px solid rgba(255,255,255,0.1)',
                      borderRadius: '8px',
                    }}
                    formatter={(value: number) => formatCurrency(value)}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
      
      {/* Recent Transactions */}
      <Card className="bg-[#141B2D] border border-[#2A3548]">
        <CardHeader>
          <CardTitle className="text-lg">Recent Transactions</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data?.recentTransactions || []).slice(0, 5).map((t: any) => (
                <TableRow key={t.id}>
                  <TableCell>
                    {t.student?.firstName} {t.student?.lastName}
                    <span className="text-xs text-gray-400 ml-2">({t.student?.studentId})</span>
                  </TableCell>
                  <TableCell>{t.paymentType?.name}</TableCell>
                  <TableCell className="text-teal-400">{formatCurrency(t.amount)}</TableCell>
                  <TableCell className="text-gray-400">{format(new Date(t.createdAt), 'dd MMM yyyy')}</TableCell>
                </TableRow>
              ))}
              {(data?.recentTransactions || []).length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-gray-400 py-8">
                    No transactions yet
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

// Helper function to get balance color
const getBalanceColor = (balance: number) => {
  if (balance < 0) return 'text-red-400';
  if (balance < 500) return 'text-yellow-400';
  return 'text-teal-400';
};

// Helper function to get balance background
const getBalanceBg = (balance: number) => {
  if (balance < 0) return 'bg-red-500/20';
  if (balance < 500) return 'bg-yellow-500/20';
  return 'bg-transparent';
};

// Student Financials Module
function StudentFinancials({ token }: { token: string }) {
  const { schoolSettings, user } = useApp();
  const [students, setStudents] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [paymentTypes, setPaymentTypes] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [feeStructures, setFeeStructures] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showPaymentDialog, setShowPaymentDialog] = useState(false);
  const [showStudentDialog, setShowStudentDialog] = useState(false);
  const [showTransactionHistory, setShowTransactionHistory] = useState(false);
  const [showFeeStructureDialog, setShowFeeStructureDialog] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [selectedFeeStructure, setSelectedFeeStructure] = useState<any>(null);
  const [studentTransactions, setStudentTransactions] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState('students');
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);
  const [enableSplitPayment, setEnableSplitPayment] = useState(false);
  const { toast } = useToast();
  
  const [paymentForm, setPaymentForm] = useState({
    studentId: '',
    paymentTypeId: '',
    amount: '',
    paymentMethod: 'Cash',
    description: '',
  });
  
  const [splitPayments, setSplitPayments] = useState<{paymentTypeId: string; amount: string}[]>([]);
  
  const [studentForm, setStudentForm] = useState({
    studentId: '',
    firstName: '',
    lastName: '',
    middleName: '',
    gender: '',
    classId: '',
    parentName: '',
    parentPhone: '',
    parentEmail: '',
    address: '',
    lunchWallet: '',
    feeAccount: '',
  });
  
  const [feeStructureForm, setFeeStructureForm] = useState({
    classId: '',
    academicYear: '',
    termId: '',
    items: [{ paymentTypeId: '', amount: '' }],
  });
  
  useEffect(() => {
    loadData();
  }, [token]);
  
  const loadData = async () => {
    setLoading(true);
    try {
      const [studentsRes, classesRes, paymentTypesRes, transactionsRes, feeStructuresRes] = await Promise.all([
        api('/students', {}, token),
        api('/classes', {}, token),
        api('/payment-types', {}, token),
        api('/transactions', {}, token),
        api('/fee-structures', {}, token),
      ]);
      
      setStudents(studentsRes.students || []);
      setClasses(classesRes.classes || []);
      setPaymentTypes(paymentTypesRes.paymentTypes || []);
      setTransactions(transactionsRes.transactions || []);
      setFeeStructures(feeStructuresRes.feeStructures || []);
    } catch (err) {
      console.error('Failed to load data:', err);
    } finally {
      setLoading(false);
    }
  };
  
  const loadStudentTransactions = async (studentId: string) => {
    try {
      const result = await api(`/transactions?studentId=${studentId}&limit=100`, {}, token);
      setStudentTransactions(result.transactions || []);
    } catch (err) {
      console.error('Failed to load student transactions:', err);
      setStudentTransactions([]);
    }
  };
  
  const handleViewStudentHistory = (student: any) => {
    setSelectedStudent(student);
    loadStudentTransactions(student.id);
    setShowTransactionHistory(true);
  };
  
  const handleAddStudent = async () => {
    try {
      if (selectedStudent?.id) {
        // Edit existing student
        await api('/students', {
          method: 'PUT',
          body: JSON.stringify({ id: selectedStudent.id, ...studentForm }),
        }, token);
        toast({ title: 'Success', description: 'Student updated successfully' });
      } else {
        // Add new student
        await api('/students', {
          method: 'POST',
          body: JSON.stringify(studentForm),
        }, token);
        toast({ title: 'Success', description: 'Student added successfully' });
      }
      
      setShowStudentDialog(false);
      setSelectedStudent(null);
      setStudentForm({
        studentId: '', firstName: '', lastName: '', middleName: '', gender: '',
        classId: '', parentName: '', parentPhone: '', parentEmail: '', address: '',
        lunchWallet: '', feeAccount: '',
      });
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to save student' });
    }
  };
  
  const handleRecordPayment = async () => {
    try {
      const student = students.find(s => s.id === paymentForm.studentId);
      
      if (enableSplitPayment && splitPayments.length > 0) {
        // Process split payments
        const receiptItems: ReceiptItem[] = [];
        let totalAmount = 0;
        let lastReceiptNumber = `RCP-${Date.now()}`;
        
        for (const split of splitPayments) {
          if (split.paymentTypeId && parseFloat(split.amount) > 0) {
            const result = await api('/transactions', {
              method: 'POST',
              body: JSON.stringify({
                studentId: paymentForm.studentId,
                paymentTypeId: split.paymentTypeId,
                amount: split.amount,
                paymentMethod: paymentForm.paymentMethod,
                description: paymentForm.description,
              }),
            }, token);
            
            const paymentType = paymentTypes.find(p => p.id === split.paymentTypeId);
            const amount = parseFloat(split.amount) || 0;
            
            receiptItems.push({
              name: paymentType?.name || 'Fee Payment',
              quantity: 1,
              unitPrice: amount,
              discount: 0,
              total: amount,
            });
            totalAmount += amount;
            
            if (result.transaction?.receiptNumber) {
              lastReceiptNumber = result.transaction.receiptNumber;
            }
          }
        }
        
        // Show combined receipt for split payments
        setReceiptData({
          receiptNumber: lastReceiptNumber,
          date: format(new Date(), 'dd MMM yyyy HH:mm'),
          studentName: student ? `${student.firstName} ${student.lastName}` : undefined,
          studentId: student?.studentId || undefined,
          items: receiptItems,
          totalAmount: totalAmount,
          discount: 0,
          finalAmount: totalAmount,
          paymentMethod: paymentForm.paymentMethod,
          schoolName: schoolSettings?.name || 'School',
          schoolAddress: schoolSettings?.address || undefined,
          schoolPhone: schoolSettings?.phone || undefined,
          schoolEmail: schoolSettings?.email || undefined,
          schoolMotto: schoolSettings?.motto || undefined,
          schoolLogo: schoolSettings?.logo || undefined,
          processedBy: `${user?.firstName} ${user?.lastName}`,
          type: 'fee',
          paymentType: 'Split Payment',
        });
        
        toast({ title: 'Success', description: 'Split payments recorded successfully' });
      } else {
        // Single payment
        const result = await api('/transactions', {
          method: 'POST',
          body: JSON.stringify(paymentForm),
        }, token);
        
        const paymentType = paymentTypes.find(p => p.id === paymentForm.paymentTypeId);
        const amount = parseFloat(paymentForm.amount) || 0;
        
        // Build receipt data
        setReceiptData({
          receiptNumber: result.transaction?.receiptNumber || `RCP-${Date.now()}`,
          date: format(new Date(), 'dd MMM yyyy HH:mm'),
          studentName: student ? `${student.firstName} ${student.lastName}` : undefined,
          studentId: student?.studentId || undefined,
          items: [{
            name: paymentType?.name || 'Fee Payment',
            quantity: 1,
            unitPrice: amount,
            discount: 0,
            total: amount,
          }],
          totalAmount: amount,
          discount: 0,
          finalAmount: amount,
          paymentMethod: paymentForm.paymentMethod,
          schoolName: schoolSettings?.name || 'School',
          schoolAddress: schoolSettings?.address || undefined,
          schoolPhone: schoolSettings?.phone || undefined,
          schoolEmail: schoolSettings?.email || undefined,
          schoolMotto: schoolSettings?.motto || undefined,
          schoolLogo: schoolSettings?.logo || undefined,
          processedBy: `${user?.firstName} ${user?.lastName}`,
          type: 'fee',
          paymentType: paymentType?.name || undefined,
        });
        
        toast({ title: 'Success', description: 'Payment recorded successfully' });
      }
      
      setShowPaymentDialog(false);
      setPaymentForm({ studentId: '', paymentTypeId: '', amount: '', paymentMethod: 'Cash', description: '' });
      setEnableSplitPayment(false);
      setSplitPayments([]);
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to record payment' });
    }
  };
  
  // Handle printing receipt for a transaction
  const handlePrintTransactionReceipt = (transaction: any) => {
    const student = transaction.student;
    const paymentType = transaction.paymentType;
    const amount = transaction.amount || 0;
    
    setReceiptData({
      receiptNumber: transaction.receiptNumber || `RCP-${Date.now()}`,
      date: format(new Date(transaction.createdAt), 'dd MMM yyyy HH:mm'),
      studentName: student ? `${student.firstName} ${student.lastName}` : undefined,
      studentId: student?.studentId || undefined,
      items: [{
        name: paymentType?.name || 'Fee Payment',
        quantity: 1,
        unitPrice: amount,
        discount: 0,
        total: amount,
      }],
      totalAmount: amount,
      discount: 0,
      finalAmount: amount,
      paymentMethod: transaction.paymentMethod || 'Cash',
      schoolName: schoolSettings?.name || 'School',
      schoolAddress: schoolSettings?.address || undefined,
      schoolPhone: schoolSettings?.phone || undefined,
      schoolEmail: schoolSettings?.email || undefined,
      schoolMotto: schoolSettings?.motto || undefined,
      schoolLogo: schoolSettings?.logo || undefined,
      processedBy: transaction.processedBy ? `${transaction.processedBy.firstName} ${transaction.processedBy.lastName}` : 'System',
      type: 'fee',
      paymentType: paymentType?.name || undefined,
    });
  };
  
  const handleSaveFeeStructure = async () => {
    try {
      const items = feeStructureForm.items.filter(i => i.paymentTypeId && i.amount);
      if (items.length === 0) {
        toast({ variant: 'destructive', title: 'Error', description: 'Add at least one fee item' });
        return;
      }
      
      if (selectedFeeStructure?.id) {
        await api('/fee-structures', {
          method: 'PUT',
          body: JSON.stringify({
            id: selectedFeeStructure.id,
            ...feeStructureForm,
            items: items.map(i => ({ paymentTypeId: i.paymentTypeId, amount: parseFloat(i.amount) })),
          }),
        }, token);
        toast({ title: 'Success', description: 'Fee structure updated successfully' });
      } else {
        await api('/fee-structures', {
          method: 'POST',
          body: JSON.stringify({
            ...feeStructureForm,
            items: items.map(i => ({ paymentTypeId: i.paymentTypeId, amount: parseFloat(i.amount) })),
          }),
        }, token);
        toast({ title: 'Success', description: 'Fee structure created successfully' });
      }
      
      setShowFeeStructureDialog(false);
      setSelectedFeeStructure(null);
      setFeeStructureForm({ classId: '', academicYear: '', termId: '', items: [{ paymentTypeId: '', amount: '' }] });
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to save fee structure' });
    }
  };
  
  const handleDeleteFeeStructure = async (id: string) => {
    if (!confirm('Are you sure you want to delete this fee structure?')) return;
    
    try {
      await api(`/fee-structures?id=${id}`, { method: 'DELETE' }, token);
      toast({ title: 'Success', description: 'Fee structure deleted successfully' });
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to delete fee structure' });
    }
  };
  
  // Get selected student for payment preview
  const selectedStudentForPayment = students.find(s => s.id === paymentForm.studentId);
  const totalSplitAmount = splitPayments.reduce((sum, s) => sum + (parseFloat(s.amount) || 0), 0);
  
  const filteredStudents = students.filter(s =>
    `${s.firstName} ${s.lastName} ${s.studentId}`.toLowerCase().includes(search.toLowerCase())
  );
  
  if (loading) {
    return <div className="flex items-center justify-center h-64"><div className="gradient-spinner" /></div>;
  }
  
  return (
    <div className="space-y-6 fade-in">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Student Financials</h1>
        <div className="flex gap-2">
          <Button onClick={() => {
            setSelectedStudent(null);
            setStudentForm({
              studentId: '', firstName: '', lastName: '', middleName: '', gender: '',
              classId: '', parentName: '', parentPhone: '', parentEmail: '', address: '',
              lunchWallet: '', feeAccount: '',
            });
            setShowStudentDialog(true);
          }} className="gradient-btn">
            <Plus className="w-4 h-4 mr-2" /> Add Student
          </Button>
          <Button onClick={() => {
            setPaymentForm({ studentId: '', paymentTypeId: '', amount: '', paymentMethod: 'Cash', description: '' });
            setEnableSplitPayment(false);
            setSplitPayments([]);
            setShowPaymentDialog(true);
          }} variant="outline" className="border-[#2A3548]">
            <DollarSign className="w-4 h-4 mr-2" /> Record Payment
          </Button>
        </div>
      </div>
      
      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="bg-[#1A2634]">
          <TabsTrigger value="students">Students</TabsTrigger>
          <TabsTrigger value="payments">Payment Records</TabsTrigger>
          <TabsTrigger value="fee-structures">Fee Structures</TabsTrigger>
        </TabsList>
        
        <TabsContent value="students" className="mt-4">
          {/* Search */}
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search students..."
              className="pl-10 bg-[#1E293B] border-[#2A3548]"
            />
          </div>
          
          {/* Students Table */}
          <Card className="bg-[#141B2D] border border-[#2A3548]">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="bg-[#1A2634] text-teal-400">Student ID</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Name</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Class</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Lunch Balance</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Fee Balance</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Total Paid</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Status</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredStudents.map((student) => (
                    <TableRow 
                      key={student.id} 
                      className="hover:bg-[#1A2634] cursor-pointer"
                      onClick={() => handleViewStudentHistory(student)}
                    >
                      <TableCell className="font-mono">{student.studentId}</TableCell>
                      <TableCell>
                        {student.firstName} {student.lastName}
                        {student.middleName && <span className="text-gray-400"> {student.middleName}</span>}
                      </TableCell>
                      <TableCell>{student.class?.name || '-'}</TableCell>
                      <TableCell className={`${getBalanceColor(student.lunchBalance || 0)} ${getBalanceBg(student.lunchBalance || 0)} px-2 py-1 rounded`}>
                        {formatCurrency(student.lunchBalance || 0)}
                      </TableCell>
                      <TableCell className={`${getBalanceColor(student.feeBalance || 0)} ${getBalanceBg(student.feeBalance || 0)} px-2 py-1 rounded`}>
                        {formatCurrency(student.feeBalance || 0)}
                      </TableCell>
                      <TableCell className="text-teal-400">{formatCurrency(student.totalPaid || 0)}</TableCell>
                      <TableCell>
                        <Badge variant={student.isActive ? 'default' : 'secondary'}>
                          {student.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setSelectedStudent(student);
                              setPaymentForm({ ...paymentForm, studentId: student.id });
                              setShowPaymentDialog(true);
                            }}
                            className="text-teal-400 hover:text-teal-300 hover:bg-[#1A2634]"
                            title="Record Payment"
                          >
                            <DollarSign className="w-4 h-4" />
                          </Button>
                          <Button 
                            size="sm" 
                            variant="ghost"
                            onClick={() => {
                              setSelectedStudent(student);
                              setStudentForm({
                                studentId: student.studentId,
                                firstName: student.firstName,
                                lastName: student.lastName,
                                middleName: student.middleName || '',
                                gender: student.gender || '',
                                classId: student.classId || '',
                                parentName: student.parentName || '',
                                parentPhone: student.parentPhone || '',
                                parentEmail: student.parentEmail || '',
                                address: student.address || '',
                                lunchWallet: String(student.lunchWallet || 0),
                                feeAccount: String(student.feeAccount || 0),
                              });
                              setShowStudentDialog(true);
                            }}
                            className="text-purple-400 hover:text-purple-300 hover:bg-[#1A2634]"
                            title="Edit Student"
                          >
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button 
                            size="sm" 
                            variant="ghost"
                            onClick={async () => {
                              if (confirm('Are you sure you want to delete this student?')) {
                                try {
                                  await api(`/students?id=${student.id}`, { method: 'DELETE' }, token);
                                  toast({ title: 'Success', description: 'Student deleted successfully' });
                                  loadData();
                                } catch (err) {
                                  toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to delete student' });
                                }
                              }
                            }}
                            className="text-red-400 hover:text-red-300 hover:bg-[#1A2634]"
                            title="Delete Student"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredStudents.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-gray-400 py-8">
                        No students found. Add your first student to get started.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="payments" className="mt-4">
          {/* Payment Records */}
          <Card className="bg-[#141B2D] border border-[#2A3548]">
            <CardHeader>
              <CardTitle className="text-lg">Payment History</CardTitle>
              <CardDescription>All incoming payments from students</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="bg-[#1A2634] text-teal-400">Date</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Receipt No.</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Student</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Payment Type</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Method</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Amount</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Status</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transactions.map((t) => (
                    <TableRow key={t.id} className="hover:bg-[#1A2634]">
                      <TableCell>{format(new Date(t.createdAt), 'dd MMM yyyy')}</TableCell>
                      <TableCell className="font-mono">{t.receiptNumber || '-'}</TableCell>
                      <TableCell>
                        {t.student?.firstName} {t.student?.lastName}
                        {t.student?.studentId && <span className="text-xs text-gray-400 ml-1">({t.student.studentId})</span>}
                      </TableCell>
                      <TableCell>{t.paymentType?.name || '-'}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="border-[#2A3548]">{t.paymentMethod}</Badge>
                      </TableCell>
                      <TableCell className="text-teal-400 font-semibold">{formatCurrency(t.amount)}</TableCell>
                      <TableCell>
                        <Badge variant={t.status === 'completed' ? 'default' : t.status === 'pending' ? 'secondary' : 'destructive'}>
                          {t.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handlePrintTransactionReceipt(t)}
                          className="text-teal-400 hover:text-teal-300 hover:bg-[#1A2634]"
                          title="Print Receipt"
                        >
                          <Printer className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {transactions.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-gray-400 py-8">
                        No payment records yet
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="fee-structures" className="mt-4">
          <div className="flex justify-end mb-4">
            <Button onClick={() => {
              setSelectedFeeStructure(null);
              setFeeStructureForm({ classId: '', academicYear: '', termId: '', items: [{ paymentTypeId: '', amount: '' }] });
              setShowFeeStructureDialog(true);
            }} className="gradient-btn">
              <Plus className="w-4 h-4 mr-2" /> Add Fee Structure
            </Button>
          </div>
          
          <Card className="bg-[#141B2D] border border-[#2A3548]">
            <CardHeader>
              <CardTitle className="text-lg">Fee Structures</CardTitle>
              <CardDescription>Manage fees per class per term</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="bg-[#1A2634] text-teal-400">Class</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Academic Year</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Term</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Fee Items</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Total Amount</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {feeStructures.map((fs) => (
                    <TableRow key={fs.id} className="hover:bg-[#1A2634]">
                      <TableCell>{fs.class?.name || '-'}</TableCell>
                      <TableCell>{fs.academicYear || '-'}</TableCell>
                      <TableCell>{fs.termId || '-'}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {fs.items?.map((item: any) => (
                            <Badge key={item.id} variant="outline" className="border-[#2A3548] text-xs">
                              {item.paymentType?.name}: {formatCurrency(item.amount)}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-teal-400 font-semibold">{formatCurrency(fs.totalAmount || 0)}</TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button 
                            size="sm" 
                            variant="ghost"
                            onClick={() => {
                              setSelectedFeeStructure(fs);
                              setFeeStructureForm({
                                classId: fs.classId,
                                academicYear: fs.academicYear || '',
                                termId: fs.termId || '',
                                items: fs.items?.map((i: any) => ({ paymentTypeId: i.paymentTypeId, amount: String(i.amount) })) || [{ paymentTypeId: '', amount: '' }],
                              });
                              setShowFeeStructureDialog(true);
                            }}
                            className="text-purple-400 hover:text-purple-300 hover:bg-[#1A2634]"
                            title="Edit Fee Structure"
                          >
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button 
                            size="sm" 
                            variant="ghost"
                            onClick={() => handleDeleteFeeStructure(fs.id)}
                            className="text-red-400 hover:text-red-300 hover:bg-[#1A2634]"
                            title="Delete Fee Structure"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {feeStructures.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-gray-400 py-8">
                        No fee structures found. Create your first fee structure.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      
      {/* Add Student Dialog */}
      <Dialog open={showStudentDialog} onOpenChange={setShowStudentDialog}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-w-lg max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>Add New Student</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
          <div className="grid grid-cols-2 gap-4 py-4">
            <div>
              <Label>Student ID</Label>
              <Input
                value={studentForm.studentId}
                onChange={e => setStudentForm({ ...studentForm, studentId: e.target.value })}
                className="bg-white/5 border-white/10"
                placeholder="Auto-generated if empty"
              />
            </div>
            <div>
              <Label>Class *</Label>
              <Select value={studentForm.classId} onValueChange={v => setStudentForm({ ...studentForm, classId: v })}>
                <SelectTrigger className="bg-white/5 border-white/10">
                  <SelectValue placeholder="Select class" />
                </SelectTrigger>
                <SelectContent>
                  {classes.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>First Name *</Label>
              <Input
                value={studentForm.firstName}
                onChange={e => setStudentForm({ ...studentForm, firstName: e.target.value })}
                className="bg-white/5 border-white/10"
              />
            </div>
            <div>
              <Label>Last Name *</Label>
              <Input
                value={studentForm.lastName}
                onChange={e => setStudentForm({ ...studentForm, lastName: e.target.value })}
                className="bg-white/5 border-white/10"
              />
            </div>
            <div>
              <Label>Middle Name</Label>
              <Input
                value={studentForm.middleName}
                onChange={e => setStudentForm({ ...studentForm, middleName: e.target.value })}
                className="bg-white/5 border-white/10"
              />
            </div>
            <div>
              <Label>Gender</Label>
              <Select value={studentForm.gender} onValueChange={v => setStudentForm({ ...studentForm, gender: v })}>
                <SelectTrigger className="bg-white/5 border-white/10">
                  <SelectValue placeholder="Select gender" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Male">Male</SelectItem>
                  <SelectItem value="Female">Female</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <Label>Parent/Guardian Name</Label>
              <Input
                value={studentForm.parentName}
                onChange={e => setStudentForm({ ...studentForm, parentName: e.target.value })}
                className="bg-white/5 border-white/10"
              />
            </div>
            <div>
              <Label>Parent Phone</Label>
              <Input
                value={studentForm.parentPhone}
                onChange={e => setStudentForm({ ...studentForm, parentPhone: e.target.value })}
                className="bg-white/5 border-white/10"
              />
            </div>
            <div>
              <Label>Parent Email</Label>
              <Input
                type="email"
                value={studentForm.parentEmail}
                onChange={e => setStudentForm({ ...studentForm, parentEmail: e.target.value })}
                className="bg-white/5 border-white/10"
              />
            </div>
            <div>
              <Label>Initial Lunch Balance (₦)</Label>
              <Input
                type="number"
                value={studentForm.lunchWallet}
                onChange={e => setStudentForm({ ...studentForm, lunchWallet: e.target.value })}
                className="bg-white/5 border-white/10"
                placeholder="0"
              />
            </div>
            <div>
              <Label>Initial Fee Balance (₦)</Label>
              <Input
                type="number"
                value={studentForm.feeAccount}
                onChange={e => setStudentForm({ ...studentForm, feeAccount: e.target.value })}
                className="bg-white/5 border-white/10"
                placeholder="0"
              />
            </div>
          </div>
          </ScrollArea>
          <DialogFooter>
            <Button onClick={handleAddStudent} className="gradient-btn">{selectedStudent?.id ? 'Update Student' : 'Add Student'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Record Payment Dialog */}
      <Dialog open={showPaymentDialog} onOpenChange={setShowPaymentDialog}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-w-lg max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
          <div className="space-y-4 py-4">
            {/* Current Student Balances */}
            {selectedStudentForPayment && (
              <div className="bg-[#1A2634] rounded-lg p-4 mb-4">
                <p className="text-sm text-gray-400 mb-2">Current Balances for {selectedStudentForPayment.firstName} {selectedStudentForPayment.lastName}</p>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-xs text-gray-500">Lunch Balance</span>
                    <p className={`font-semibold ${getBalanceColor(selectedStudentForPayment.lunchBalance || 0)}`}>
                      {formatCurrency(selectedStudentForPayment.lunchBalance || 0)}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-gray-500">Fee Balance</span>
                    <p className={`font-semibold ${getBalanceColor(selectedStudentForPayment.feeBalance || 0)}`}>
                      {formatCurrency(selectedStudentForPayment.feeBalance || 0)}
                    </p>
                  </div>
                </div>
              </div>
            )}
            
            <div>
              <Label>Student</Label>
              <Select value={paymentForm.studentId} onValueChange={v => setPaymentForm({ ...paymentForm, studentId: v })}>
                <SelectTrigger className="bg-white/5 border-white/10">
                  <SelectValue placeholder="Select student" />
                </SelectTrigger>
                <SelectContent>
                  {students.map(s => (
                    <SelectItem key={s.id} value={s.id}>{s.firstName} {s.lastName} ({s.studentId})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            {/* Split Payment Toggle */}
            <div className="flex items-center justify-between p-3 bg-[#1A2634] rounded-lg">
              <div>
                <Label className="cursor-pointer">Enable Split Payment</Label>
                <p className="text-xs text-gray-400">Distribute payment across multiple purposes</p>
              </div>
              <input
                type="checkbox"
                checked={enableSplitPayment}
                onChange={(e) => {
                  setEnableSplitPayment(e.target.checked);
                  if (e.target.checked && splitPayments.length === 0) {
                    setSplitPayments([{ paymentTypeId: '', amount: '' }]);
                  }
                }}
                className="w-5 h-5 accent-teal-500"
              />
            </div>
            
            {enableSplitPayment ? (
              <div className="space-y-3">
                <Label>Split Payments</Label>
                {splitPayments.map((split, index) => (
                  <div key={index} className="flex gap-2 items-start">
                    <div className="flex-1">
                      <Select value={split.paymentTypeId} onValueChange={v => {
                        const newSplits = [...splitPayments];
                        newSplits[index].paymentTypeId = v;
                        setSplitPayments(newSplits);
                      }}>
                        <SelectTrigger className="bg-white/5 border-white/10">
                          <SelectValue placeholder="Select type" />
                        </SelectTrigger>
                        <SelectContent>
                          {paymentTypes.map(pt => (
                            <SelectItem key={pt.id} value={pt.id}>{pt.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="w-32">
                      <Input
                        type="number"
                        value={split.amount}
                        onChange={e => {
                          const newSplits = [...splitPayments];
                          newSplits[index].amount = e.target.value;
                          setSplitPayments(newSplits);
                        }}
                        placeholder="Amount"
                        className="bg-white/5 border-white/10"
                      />
                    </div>
                    {splitPayments.length > 1 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          const newSplits = splitPayments.filter((_, i) => i !== index);
                          setSplitPayments(newSplits);
                        }}
                        className="text-red-400 hover:text-red-300"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                ))}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSplitPayments([...splitPayments, { paymentTypeId: '', amount: '' }])}
                  className="border-[#2A3548]"
                >
                  <Plus className="w-4 h-4 mr-2" /> Add Split
                </Button>
                
                {totalSplitAmount > 0 && selectedStudentForPayment && (
                  <div className="bg-[#1A2634] rounded-lg p-3 mt-2">
                    <p className="text-sm text-gray-400">Total Split Amount</p>
                    <p className="text-xl font-bold text-teal-400">{formatCurrency(totalSplitAmount)}</p>
                  </div>
                )}
              </div>
            ) : (
              <>
                <div>
                  <Label>Payment Type</Label>
                  <Select value={paymentForm.paymentTypeId} onValueChange={v => setPaymentForm({ ...paymentForm, paymentTypeId: v })}>
                    <SelectTrigger className="bg-white/5 border-white/10">
                      <SelectValue placeholder="Select payment type" />
                    </SelectTrigger>
                    <SelectContent>
                      {paymentTypes.map(pt => (
                        <SelectItem key={pt.id} value={pt.id}>{pt.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Amount (₦)</Label>
                  <Input
                    type="number"
                    value={paymentForm.amount}
                    onChange={e => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                    className="bg-white/5 border-white/10"
                  />
                </div>
                
                {/* Balance Preview */}
                {paymentForm.amount && selectedStudentForPayment && (
                  <div className="bg-[#1A2634] rounded-lg p-3">
                    <p className="text-sm text-gray-400 mb-2">Balance Preview After Payment</p>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <span className="text-xs text-gray-500">New Lunch Balance</span>
                        <p className={`font-semibold ${getBalanceColor((selectedStudentForPayment.lunchBalance || 0) + (paymentTypes.find(p => p.id === paymentForm.paymentTypeId)?.name?.toLowerCase().includes('lunch') ? parseFloat(paymentForm.amount) || 0 : 0))}`}>
                          {formatCurrency((selectedStudentForPayment.lunchBalance || 0) + (paymentTypes.find(p => p.id === paymentForm.paymentTypeId)?.name?.toLowerCase().includes('lunch') ? parseFloat(paymentForm.amount) || 0 : 0))}
                        </p>
                      </div>
                      <div>
                        <span className="text-xs text-gray-500">New Fee Balance</span>
                        <p className={`font-semibold ${getBalanceColor((selectedStudentForPayment.feeBalance || 0) + (paymentTypes.find(p => p.id === paymentForm.paymentTypeId)?.name?.toLowerCase().includes('lunch') ? 0 : parseFloat(paymentForm.amount) || 0))}`}>
                          {formatCurrency((selectedStudentForPayment.feeBalance || 0) + (paymentTypes.find(p => p.id === paymentForm.paymentTypeId)?.name?.toLowerCase().includes('lunch') ? 0 : parseFloat(paymentForm.amount) || 0))}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
            
            <div>
              <Label>Payment Method</Label>
              <Select value={paymentForm.paymentMethod} onValueChange={v => setPaymentForm({ ...paymentForm, paymentMethod: v })}>
                <SelectTrigger className="bg-white/5 border-white/10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Cash">Cash</SelectItem>
                  <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                  <SelectItem value="POS">POS</SelectItem>
                  <SelectItem value="Wallet">Wallet</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Description</Label>
              <Input
                value={paymentForm.description}
                onChange={e => setPaymentForm({ ...paymentForm, description: e.target.value })}
                className="bg-white/5 border-white/10"
              />
            </div>
          </div>
          </ScrollArea>
          <DialogFooter>
            <Button onClick={handleRecordPayment} className="gradient-btn">Record Payment</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Fee Structure Dialog */}
      <Dialog open={showFeeStructureDialog} onOpenChange={setShowFeeStructureDialog}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-w-lg max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>{selectedFeeStructure?.id ? 'Edit Fee Structure' : 'Add Fee Structure'}</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Class *</Label>
                <Select value={feeStructureForm.classId} onValueChange={v => setFeeStructureForm({ ...feeStructureForm, classId: v })}>
                  <SelectTrigger className="bg-white/5 border-white/10">
                    <SelectValue placeholder="Select class" />
                  </SelectTrigger>
                  <SelectContent>
                    {classes.map(c => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Academic Year *</Label>
                <Input
                  value={feeStructureForm.academicYear}
                  onChange={e => setFeeStructureForm({ ...feeStructureForm, academicYear: e.target.value })}
                  className="bg-white/5 border-white/10"
                  placeholder="e.g., 2024/2025"
                />
              </div>
            </div>
            <div>
              <Label>Term</Label>
              <Select value={feeStructureForm.termId} onValueChange={v => setFeeStructureForm({ ...feeStructureForm, termId: v })}>
                <SelectTrigger className="bg-white/5 border-white/10">
                  <SelectValue placeholder="Select term (optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="first">First Term</SelectItem>
                  <SelectItem value="second">Second Term</SelectItem>
                  <SelectItem value="third">Third Term</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>Fee Items *</Label>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setFeeStructureForm({
                    ...feeStructureForm,
                    items: [...feeStructureForm.items, { paymentTypeId: '', amount: '' }]
                  })}
                  className="border-white/10"
                >
                  <Plus className="w-4 h-4 mr-1" /> Add Item
                </Button>
              </div>
              <div className="space-y-2">
                {feeStructureForm.items.map((item, index) => (
                  <div key={index} className="flex gap-2 items-center">
                    <Select 
                      value={item.paymentTypeId} 
                      onValueChange={v => {
                        const newItems = [...feeStructureForm.items];
                        newItems[index].paymentTypeId = v;
                        setFeeStructureForm({ ...feeStructureForm, items: newItems });
                      }}
                    >
                      <SelectTrigger className="bg-white/5 border-white/10 flex-1">
                        <SelectValue placeholder="Select fee type" />
                      </SelectTrigger>
                      <SelectContent>
                        {paymentTypes.map(pt => (
                          <SelectItem key={pt.id} value={pt.id}>{pt.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      type="number"
                      placeholder="Amount"
                      value={item.amount}
                      onChange={e => {
                        const newItems = [...feeStructureForm.items];
                        newItems[index].amount = e.target.value;
                        setFeeStructureForm({ ...feeStructureForm, items: newItems });
                      }}
                      className="bg-white/5 border-white/10 w-32"
                    />
                    {feeStructureForm.items.length > 1 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-400"
                        onClick={() => {
                          const newItems = feeStructureForm.items.filter((_, i) => i !== index);
                          setFeeStructureForm({ ...feeStructureForm, items: newItems });
                        }}
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
          </ScrollArea>
          <DialogFooter>
            <Button 
              onClick={handleSaveFeeStructure} 
              className="gradient-btn"
              disabled={!feeStructureForm.classId || !feeStructureForm.academicYear}
            >
              {selectedFeeStructure?.id ? 'Update Structure' : 'Create Structure'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Receipt Dialog */}
      {receiptData && (
        <PrintableReceipt data={receiptData} onClose={() => setReceiptData(null)} />
      )}
    </div>
  );
}

// Bookshop Module
function BookshopModule({ token }: { token: string }) {
  const { schoolSettings, user } = useApp();
  const [items, setItems] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [salesHistory, setSalesHistory] = useState<any[]>([]);
  const [stockMovements, setStockMovements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showItemDialog, setShowItemDialog] = useState(false);
  const [showSaleDialog, setShowSaleDialog] = useState(false);
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);
  const [selectedSaleReceipt, setSelectedSaleReceipt] = useState<ReceiptData | null>(null);
  const [search, setSearch] = useState('');
  const [stockMovementSearch, setStockMovementSearch] = useState('');
  const [activeTab, setActiveTab] = useState('inventory');
  const { toast } = useToast();
  
  const [itemForm, setItemForm] = useState({
    code: '',
    name: '',
    description: '',
    categoryId: '',
    unitPrice: '',
    costPrice: '',
    quantity: '0',
    reorderLevel: '10',
  });
  
  const [saleForm, setSaleForm] = useState({
    studentId: '',
    customerName: '',
    paymentMethod: 'Cash',
    items: [{ itemId: '', quantity: '1', discount: '0' }],
  });
  
  useEffect(() => {
    loadData();
  }, [token]);
  
  const loadData = async () => {
    setLoading(true);
    try {
      const [itemsRes, salesRes, movementsRes] = await Promise.all([
        api('/inventory', {}, token),
        api('/sales', {}, token),
        api('/inventory/movements', {}, token).catch(() => ({ movements: [] })),
      ]);
      
      setItems(itemsRes.items || []);
      setCategories(itemsRes.categories || []);
      setSalesHistory(salesRes.sales || []);
      setStockMovements(movementsRes.movements || []);
    } catch (err) {
      console.error('Failed to load data:', err);
    } finally {
      setLoading(false);
    }
  };
  
  const handleAddItem = async () => {
    try {
      await api('/inventory', {
        method: 'POST',
        body: JSON.stringify({
          code: itemForm.code,
          name: itemForm.name,
          description: itemForm.description,
          categoryId: itemForm.categoryId || undefined,
          unitPrice: parseFloat(itemForm.unitPrice) || 0,
          costPrice: parseFloat(itemForm.costPrice) || 0,
          quantity: parseInt(itemForm.quantity) || 0,
          reorderLevel: parseInt(itemForm.reorderLevel) || 10,
        }),
      }, token);
      
      toast({ title: 'Success', description: 'Item added successfully' });
      setShowItemDialog(false);
      setItemForm({ code: '', name: '', description: '', categoryId: '', unitPrice: '', costPrice: '', quantity: '0', reorderLevel: '10' });
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to add item' });
    }
  };
  
  const handleCreateSale = async () => {
    try {
      const result = await api('/sales', {
        method: 'POST',
        body: JSON.stringify(saleForm),
      }, token);
      
      toast({ title: 'Success', description: 'Sale recorded successfully' });
      setShowSaleDialog(false);
      
      // Build receipt data
      const saleItems = saleForm.items.map((saleItem: any) => {
        const item = items.find(i => i.id === saleItem.itemId);
        const qty = parseInt(saleItem.quantity) || 1;
        const discount = parseFloat(saleItem.discount) || 0;
        const unitPrice = item?.unitPrice || 0;
        return {
          name: item?.name || 'Unknown Item',
          quantity: qty,
          unitPrice: unitPrice,
          discount: discount,
          total: (unitPrice * qty) - discount,
        };
      });
      
      const totalAmount = saleItems.reduce((sum: number, i: any) => sum + (i.unitPrice * i.quantity), 0);
      const totalDiscount = saleItems.reduce((sum: number, i: any) => sum + i.discount, 0);
      
      setReceiptData({
        receiptNumber: result.sale?.receiptNumber || `RCP-${Date.now()}`,
        date: format(new Date(), 'dd MMM yyyy HH:mm'),
        customerName: saleForm.customerName || undefined,
        items: saleItems,
        totalAmount: totalAmount,
        discount: totalDiscount,
        finalAmount: totalAmount - totalDiscount,
        paymentMethod: saleForm.paymentMethod,
        schoolName: schoolSettings?.name || 'School',
        schoolAddress: schoolSettings?.address || undefined,
        schoolPhone: schoolSettings?.phone || undefined,
        schoolEmail: schoolSettings?.email || undefined,
        schoolMotto: schoolSettings?.motto || undefined,
        schoolLogo: schoolSettings?.logo || undefined,
        processedBy: `${user?.firstName} ${user?.lastName}`,
        type: 'sale',
      });
      
      setSaleForm({ studentId: '', customerName: '', paymentMethod: 'Cash', items: [{ itemId: '', quantity: '1', discount: '0' }] });
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to create sale' });
    }
  };
  
  const filteredItems = items.filter(i =>
    `${i.name} ${i.code}`.toLowerCase().includes(search.toLowerCase())
  );
  
  const filteredStockMovements = stockMovements.filter(m =>
    `${m.item?.name || ''} ${m.reason || ''} ${m.reference || ''} ${m.movementType || ''}`.toLowerCase().includes(stockMovementSearch.toLowerCase())
  );
  
  const handlePrintSaleReceipt = (sale: any) => {
    const saleItems = (sale.items || []).map((saleItem: any) => ({
      name: saleItem.item?.name || 'Unknown Item',
      quantity: saleItem.quantity || 1,
      unitPrice: saleItem.unitPrice || 0,
      discount: saleItem.discount || 0,
      total: (saleItem.unitPrice * saleItem.quantity) - (saleItem.discount || 0),
    }));
    
    const totalAmount = saleItems.reduce((sum: number, i: any) => sum + (i.unitPrice * i.quantity), 0);
    const totalDiscount = saleItems.reduce((sum: number, i: any) => sum + i.discount, 0);
    
    setSelectedSaleReceipt({
      receiptNumber: sale.receiptNumber || `RCP-${Date.now()}`,
      date: format(new Date(sale.createdAt), 'dd MMM yyyy HH:mm'),
      customerName: sale.customerName || undefined,
      items: saleItems,
      totalAmount: totalAmount,
      discount: totalDiscount,
      finalAmount: sale.finalAmount || (totalAmount - totalDiscount),
      paymentMethod: sale.paymentMethod || 'Cash',
      schoolName: schoolSettings?.name || 'School',
      schoolAddress: schoolSettings?.address || undefined,
      schoolPhone: schoolSettings?.phone || undefined,
      schoolEmail: schoolSettings?.email || undefined,
      schoolMotto: schoolSettings?.motto || undefined,
      schoolLogo: schoolSettings?.logo || undefined,
      processedBy: sale.processedBy ? `${sale.processedBy.firstName} ${sale.processedBy.lastName}` : 'System',
      type: 'sale',
    });
  };
  
  if (loading) {
    return <div className="flex items-center justify-center h-64"><div className="gradient-spinner" /></div>;
  }
  
  return (
    <div className="space-y-6 fade-in">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Bookshop & Stock</h1>
        <div className="flex gap-2">
          <Button onClick={() => setShowItemDialog(true)} className="gradient-btn">
            <Plus className="w-4 h-4 mr-2" /> Add Item
          </Button>
          <Button onClick={() => setShowSaleDialog(true)} variant="outline" className="border-white/10">
            <ShoppingCart className="w-4 h-4 mr-2" /> New Sale
          </Button>
        </div>
      </div>
      
      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="bg-[#1A2634]">
          <TabsTrigger value="inventory">Inventory</TabsTrigger>
          <TabsTrigger value="sales-history">Sales History</TabsTrigger>
          <TabsTrigger value="stock-movements">Stock Movements</TabsTrigger>
        </TabsList>
        
        <TabsContent value="inventory" className="mt-4">
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search items..."
              className="pl-10 bg-white/5 border-white/10"
            />
          </div>
          
          {/* Stock Alerts */}
          {items.filter(i => i.quantity <= i.reorderLevel).length > 0 && (
            <Alert className="border-yellow-500/50 bg-yellow-500/10 mb-4">
              <AlertTriangle className="h-4 w-4 text-yellow-500" />
              <AlertDescription>
                {items.filter(i => i.quantity <= i.reorderLevel).length} items are low on stock
              </AlertDescription>
            </Alert>
          )}
          
          {/* Items Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredItems.map((item) => (
              <Card key={item.id} className="bg-[#141B2D] border border-[#2A3548] hover:border-teal-500/30 transition-all">
                <CardContent className="p-4">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <p className="font-semibold">{item.name}</p>
                      <p className="text-xs text-gray-400 font-mono">{item.code}</p>
                    </div>
                    <Badge variant={item.stockStatus === 'in_stock' ? 'default' : item.stockStatus === 'low_stock' ? 'secondary' : 'destructive'}>
                      {item.quantity} in stock
                    </Badge>
                  </div>
                  <p className="text-lg font-bold text-teal-400">{formatCurrency(item.unitPrice)}</p>
                  <p className="text-xs text-gray-400 mt-1">{item.category?.name}</p>
                </CardContent>
              </Card>
            ))}
            {filteredItems.length === 0 && (
              <div className="col-span-3 text-center text-gray-400 py-8">
                No inventory items. Add your first item to get started.
              </div>
            )}
          </div>
        </TabsContent>
        
        <TabsContent value="sales-history" className="mt-4">
          <Card className="bg-[#141B2D] border border-[#2A3548]">
            <CardHeader>
              <CardTitle className="text-lg">Sales History</CardTitle>
              <CardDescription>View past sales and reprint receipts</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="bg-[#1A2634] text-teal-400">Date</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Receipt No.</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Customer</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Items</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Method</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Amount</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {salesHistory.map((sale) => (
                    <TableRow key={sale.id} className="hover:bg-[#1A2634]">
                      <TableCell>{format(new Date(sale.createdAt), 'dd MMM yyyy HH:mm')}</TableCell>
                      <TableCell className="font-mono">{sale.receiptNumber || '-'}</TableCell>
                      <TableCell>{sale.customerName || sale.student?.firstName || '-'}</TableCell>
                      <TableCell>{(sale.items || []).length} items</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="border-[#2A3548]">{sale.paymentMethod}</Badge>
                      </TableCell>
                      <TableCell className="text-teal-400 font-semibold">{formatCurrency(sale.finalAmount || 0)}</TableCell>
                      <TableCell>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handlePrintSaleReceipt(sale)}
                          className="text-teal-400 hover:text-teal-300 hover:bg-[#1A2634]"
                          title="Reprint Receipt"
                        >
                          <Printer className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {salesHistory.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-gray-400 py-8">
                        No sales history yet
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="stock-movements" className="mt-4">
          <Card className="bg-[#141B2D] border border-[#2A3548]">
            <CardHeader>
              <CardTitle className="text-lg">Stock Movements</CardTitle>
              <CardDescription>Track all stock in/out and adjustments</CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              <div className="relative mb-4">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  value={stockMovementSearch}
                  onChange={e => setStockMovementSearch(e.target.value)}
                  placeholder="Search by item name, reason, reference..."
                  className="pl-10 bg-white/5 border-white/10"
                />
              </div>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="bg-[#1A2634] text-teal-400">Date</TableHead>
                      <TableHead className="bg-[#1A2634] text-teal-400">Item</TableHead>
                      <TableHead className="bg-[#1A2634] text-teal-400">Type</TableHead>
                      <TableHead className="bg-[#1A2634] text-teal-400">Quantity</TableHead>
                      <TableHead className="bg-[#1A2634] text-teal-400">Reason</TableHead>
                      <TableHead className="bg-[#1A2634] text-teal-400">Reference</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredStockMovements.map((movement) => (
                      <TableRow key={movement.id} className="hover:bg-[#1A2634]">
                        <TableCell>{format(new Date(movement.createdAt), 'dd MMM yyyy HH:mm')}</TableCell>
                        <TableCell>{movement.item?.name || '-'}</TableCell>
                        <TableCell>
                          <Badge variant={
                            movement.movementType === 'in' ? 'default' :
                            movement.movementType === 'out' ? 'destructive' : 'secondary'
                          }>
                            {movement.movementType?.toUpperCase() || 'ADJUSTMENT'}
                          </Badge>
                        </TableCell>
                        <TableCell className={movement.movementType === 'in' ? 'text-green-400' : movement.movementType === 'out' ? 'text-red-400' : 'text-yellow-400'}>
                          {movement.movementType === 'in' ? '+' : '-'}{Math.abs(movement.quantity)}
                        </TableCell>
                        <TableCell>{movement.reason || '-'}</TableCell>
                        <TableCell className="font-mono text-xs">{movement.reference || '-'}</TableCell>
                      </TableRow>
                    ))}
                    {filteredStockMovements.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center text-gray-400 py-8">
                          {stockMovementSearch ? 'No movements match your search' : 'No stock movements recorded'}
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      
      {/* Add Item Dialog */}
      <Dialog open={showItemDialog} onOpenChange={setShowItemDialog}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-w-lg max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>Add Inventory Item</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
          <div className="grid grid-cols-2 gap-4 py-4">
            <div>
              <Label>Item Code</Label>
              <Input value={itemForm.code} onChange={e => setItemForm({ ...itemForm, code: e.target.value })} className="bg-[#1E293B] border-[#2A3548]" placeholder="Auto-generated if empty" />
            </div>
            <div>
              <Label>Item Name *</Label>
              <Input value={itemForm.name} onChange={e => setItemForm({ ...itemForm, name: e.target.value })} className="bg-[#1E293B] border-[#2A3548]" placeholder="Exercise Book" />
            </div>
            <div className="col-span-2">
              <Label>Description</Label>
              <Input value={itemForm.description} onChange={e => setItemForm({ ...itemForm, description: e.target.value })} className="bg-[#1E293B] border-[#2A3548]" placeholder="Item description" />
            </div>
            <div>
              <Label>Category</Label>
              <Select value={itemForm.categoryId} onValueChange={v => setItemForm({ ...itemForm, categoryId: v })}>
                <SelectTrigger className="bg-[#1E293B] border-[#2A3548]">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent className="bg-[#1A2236] border-[#2A3548]">
                  {categories.map((cat: any) => (
                    <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Initial Quantity</Label>
              <Input type="number" value={itemForm.quantity} onChange={e => setItemForm({ ...itemForm, quantity: e.target.value })} className="bg-[#1E293B] border-[#2A3548]" placeholder="0" />
            </div>
            <div>
              <Label>Selling Price (₦) *</Label>
              <Input type="number" value={itemForm.unitPrice} onChange={e => setItemForm({ ...itemForm, unitPrice: e.target.value })} className="bg-[#1E293B] border-[#2A3548]" placeholder="500" />
            </div>
            <div>
              <Label>Cost Price (₦)</Label>
              <Input type="number" value={itemForm.costPrice} onChange={e => setItemForm({ ...itemForm, costPrice: e.target.value })} className="bg-[#1E293B] border-[#2A3548]" placeholder="300" />
            </div>
            <div>
              <Label>Reorder Level</Label>
              <Input type="number" value={itemForm.reorderLevel} onChange={e => setItemForm({ ...itemForm, reorderLevel: e.target.value })} className="bg-[#1E293B] border-[#2A3548]" placeholder="10" />
            </div>
          </div>
          </ScrollArea>
          <DialogFooter>
            <Button onClick={handleAddItem} className="gradient-btn" disabled={!itemForm.code || !itemForm.name || !itemForm.unitPrice}>Add Item</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Sale Dialog */}
      <Dialog open={showSaleDialog} onOpenChange={setShowSaleDialog}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>New Sale</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
          <div className="space-y-4 py-4">
            <div>
              <Label>Customer Name</Label>
              <Input value={saleForm.customerName} onChange={e => setSaleForm({ ...saleForm, customerName: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Payment Method</Label>
              <Select value={saleForm.paymentMethod} onValueChange={v => setSaleForm({ ...saleForm, paymentMethod: v })}>
                <SelectTrigger className="bg-white/5 border-white/10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Cash">Cash</SelectItem>
                  <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                  <SelectItem value="POS">POS</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Items</Label>
              {saleForm.items.map((item, i) => (
                <div key={i} className="grid grid-cols-3 gap-2 mb-2">
                  <Select value={item.itemId} onValueChange={v => {
                    const newItems = [...saleForm.items];
                    newItems[i].itemId = v;
                    setSaleForm({ ...saleForm, items: newItems });
                  }}>
                    <SelectTrigger className="bg-white/5 border-white/10">
                      <SelectValue placeholder="Select item" />
                    </SelectTrigger>
                    <SelectContent>
                      {items.filter(it => it.quantity > 0).map(it => (
                        <SelectItem key={it.id} value={it.id}>{it.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input type="number" placeholder="Qty" value={item.quantity} onChange={e => {
                    const newItems = [...saleForm.items];
                    newItems[i].quantity = e.target.value;
                    setSaleForm({ ...saleForm, items: newItems });
                  }} className="bg-white/5 border-white/10" />
                  <Input type="number" placeholder="Discount" value={item.discount} onChange={e => {
                    const newItems = [...saleForm.items];
                    newItems[i].discount = e.target.value;
                    setSaleForm({ ...saleForm, items: newItems });
                  }} className="bg-white/5 border-white/10" />
                </div>
              ))}
              <Button
                size="sm"
                variant="outline"
                onClick={() => setSaleForm({ ...saleForm, items: [...saleForm.items, { itemId: '', quantity: '1', discount: '0' }] })}
                className="mt-2"
              >
                <Plus className="w-4 h-4 mr-1" /> Add Item
              </Button>
            </div>
          </div>
          </ScrollArea>
          <DialogFooter>
            <Button onClick={handleCreateSale} className="gradient-btn">Complete Sale</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Receipt Dialog */}
      {receiptData && (
        <PrintableReceipt data={receiptData} onClose={() => setReceiptData(null)} />
      )}
      
      {/* Sales History Receipt Dialog */}
      {selectedSaleReceipt && (
        <PrintableReceipt data={selectedSaleReceipt} onClose={() => setSelectedSaleReceipt(null)} />
      )}
    </div>
  );
}

// Nigerian PAYE Tax Calculation Function
const calculatePAYEDetailed = (annualGross: number): { monthlyPAYE: number; breakdown: { bracket: string; amount: number }[] } => {
  // Nigerian PAYE Tax Bands (2024)
  const taxBrackets = [
    { min: 0, max: 300000, rate: 0.07, label: 'First ₦300,000' },
    { min: 300000, max: 600000, rate: 0.11, label: 'Next ₦300,000' },
    { min: 600000, max: 1100000, rate: 0.15, label: 'Next ₦500,000' },
    { min: 1100000, max: 1600000, rate: 0.19, label: 'Next ₦500,000' },
    { min: 1600000, max: 3200000, rate: 0.21, label: 'Next ₦1,600,000' },
    { min: 3200000, max: Infinity, rate: 0.24, label: 'Above ₦3,200,000' },
  ];
  
  // Consolidated Relief Allowance (CRA)
  const cra = Math.max(200000, 0.01 * annualGross) + 0.2 * annualGross;
  const taxableIncome = Math.max(0, annualGross - cra);
  
  const breakdown: { bracket: string; amount: number }[] = [];
  let totalTax = 0;
  let remainingIncome = taxableIncome;
  
  for (const bracket of taxBrackets) {
    if (remainingIncome <= 0) {
      breakdown.push({ bracket: bracket.label, amount: 0 });
      continue;
    }
    
    const taxableInBracket = Math.min(remainingIncome, bracket.max - bracket.min);
    const taxInBracket = taxableInBracket * bracket.rate;
    
    if (taxableInBracket > 0) {
      breakdown.push({ bracket: `${bracket.label} @ ${(bracket.rate * 100)}%`, amount: taxInBracket });
    }
    
    totalTax += taxInBracket;
    remainingIncome -= taxableInBracket;
  }
  
  return { monthlyPAYE: totalTax / 12, breakdown };
};

// Convert number to words (for Nigerian Naira)
const numberToWords = (num: number): string => {
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  
  const convertHundreds = (n: number): string => {
    if (n === 0) return '';
    if (n < 10) return ones[n];
    if (n < 20) return teens[n - 10];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? '-' + ones[n % 10] : '');
    return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + convertHundreds(n % 100) : '');
  };
  
  const convert = (n: number): string => {
    if (n === 0) return 'Zero';
    
    const billion = Math.floor(n / 1000000000);
    const million = Math.floor((n % 1000000000) / 1000000);
    const thousand = Math.floor((n % 1000000) / 1000);
    const remainder = Math.floor(n % 1000);
    
    let result = '';
    if (billion > 0) result += convertHundreds(billion) + ' Billion ';
    if (million > 0) result += convertHundreds(million) + ' Million ';
    if (thousand > 0) result += convertHundreds(thousand) + ' Thousand ';
    if (remainder > 0) result += convertHundreds(remainder);
    
    return result.trim() || 'Zero';
  };
  
  const naira = Math.floor(num);
  const kobo = Math.round((num - naira) * 100);
  
  let result = convert(naira) + ' Naira';
  if (kobo > 0) {
    result += ' and ' + convert(kobo) + ' Kobo';
  }
  
  return result;
};

// Staff Salary Module
function StaffSalaryModule({ token }: { token: string }) {
  const { schoolSettings } = useApp();
  const [staff, setStaff] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [salaryGrades, setSalaryGrades] = useState<any[]>([]);
  const [deductionTypes, setDeductionTypes] = useState<any[]>([]);
  const [salaryPayments, setSalaryPayments] = useState<any[]>([]);
  const [salaryAdvances, setSalaryAdvances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showStaffDialog, setShowStaffDialog] = useState(false);
  const [showSalaryDialog, setShowSalaryDialog] = useState(false);
  const [showAdvanceDialog, setShowAdvanceDialog] = useState(false);
  const [showPayslipDialog, setShowPayslipDialog] = useState(false);
  const [showBreakdownDialog, setShowBreakdownDialog] = useState(false);
  const [showStaffDetailDialog, setShowStaffDetailDialog] = useState(false);
  const [previewData, setPreviewData] = useState<any>(null);
  const [selectedPaymentItem, setSelectedPaymentItem] = useState<any>(null);
  const [selectedStaffBreakdown, setSelectedStaffBreakdown] = useState<any>(null);
  const [selectedStaff, setSelectedStaff] = useState<any>(null);
  const [activeTab, setActiveTab] = useState('staff');
  const [search, setSearch] = useState('');
  const [processing, setProcessing] = useState(false);
  const { toast } = useToast();
  
  const [staffForm, setStaffForm] = useState({
    staffId: '',
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    departmentId: '',
    salaryGradeId: '',
    // Earnings
    basicSalary: '',
    housingAllowance: '',
    transportAllowance: '',
    mealAllowance: '',
    otherAllowances: '',
    annualBonus: '',
    // Deductions
    cooperativeDeduction: '',
    unionDues: '',
    otherDeductions: '',
    // Account Details
    bankName: '',
    bankAccountNumber: '',
    taxId: '',
    pensionId: '',
  });
  
  const [salaryForm, setSalaryForm] = useState({
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
  });
  
  const [advanceForm, setAdvanceForm] = useState({
    staffId: '',
    amount: '',
    repaymentMonths: 1,
  });
  
  useEffect(() => {
    loadData();
  }, [token]);
  
  const loadData = async () => {
    setLoading(true);
    try {
      const [staffRes, salaryRes, advancesRes, deptsRes, gradesRes, deductionsRes] = await Promise.all([
        api('/staff', {}, token),
        api('/salary', {}, token),
        api('/salary/advances', {}, token),
        api('/departments', {}, token).catch(() => ({ departments: [] })),
        api('/salary-grades', {}, token).catch(() => ({ salaryGrades: [] })),
        api('/deduction-types', {}, token).catch(() => ({ deductionTypes: [] })),
      ]);
      
      setStaff(staffRes.staff || []);
      setSalaryPayments(salaryRes.payments || []);
      setSalaryAdvances(advancesRes.advances || []);
      setDepartments(deptsRes.departments || []);
      setSalaryGrades(gradesRes.salaryGrades || []);
      setDeductionTypes(deductionsRes.deductionTypes || []);
    } catch (err) {
      console.error('Failed to load data:', err);
    } finally {
      setLoading(false);
    }
  };
  
  const handleAddStaff = async () => {
    try {
      if (selectedStaff?.id) {
        // Update existing staff
        await api('/staff', {
          method: 'PUT',
          body: JSON.stringify({ id: selectedStaff.id, ...staffForm }),
        }, token);
        toast({ title: 'Success', description: 'Staff updated successfully' });
      } else {
        // Create new staff
        await api('/staff', {
          method: 'POST',
          body: JSON.stringify(staffForm),
        }, token);
        toast({ title: 'Success', description: 'Staff added successfully' });
      }
      
      setShowStaffDialog(false);
      setSelectedStaff(null);
      setStaffForm({
        staffId: '',
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        departmentId: '',
        salaryGradeId: '',
        basicSalary: '',
        housingAllowance: '',
        transportAllowance: '',
        mealAllowance: '',
        otherAllowances: '',
        annualBonus: '',
        cooperativeDeduction: '',
        unionDues: '',
        otherDeductions: '',
        bankName: '',
        bankAccountNumber: '',
        taxId: '',
        pensionId: '',
      });
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to save staff' });
    }
  };
  
  const handlePreviewSalary = async () => {
    try {
      const result = await api('/salary', {
        method: 'POST',
        body: JSON.stringify({ ...salaryForm, action: 'preview' }),
      }, token);
      
      setPreviewData(result);
      setShowSalaryDialog(true);
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to preview salary' });
    }
  };
  
  const handleProcessSalary = async () => {
    setProcessing(true);
    try {
      await api('/salary', {
        method: 'POST',
        body: JSON.stringify({ ...salaryForm, action: 'process', items: previewData?.items || [] }),
      }, token);
      
      toast({ title: 'Success', description: 'Salary processed successfully' });
      setShowSalaryDialog(false);
      setPreviewData(null);
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to process salary' });
    } finally {
      setProcessing(false);
    }
  };
  
  const handleProcessAllStaff = async () => {
    setProcessing(true);
    try {
      // First preview
      const previewResult = await api('/salary', {
        method: 'POST',
        body: JSON.stringify({ ...salaryForm, action: 'preview' }),
      }, token);
      
      // Then process
      await api('/salary', {
        method: 'POST',
        body: JSON.stringify({ ...salaryForm, action: 'process', items: previewResult.items || [] }),
      }, token);
      
      toast({ title: 'Success', description: 'All staff salaries processed successfully' });
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to process salaries' });
    } finally {
      setProcessing(false);
    }
  };
  
  const handleExportBankFile = () => {
    if (!previewData?.items?.length) {
      toast({ variant: 'destructive', title: 'Error', description: 'No salary data to export' });
      return;
    }
    
    // Generate CSV for Nigerian bank payment file
    const headers = ['Account Number', 'Account Name', 'Bank Name', 'Amount', 'Narration', 'Reference'];
    const rows = previewData.items.map((item: any, index: number) => [
      item.staff?.bankAccountNumber || '',
      `${item.staff?.firstName || ''} ${item.staff?.lastName || ''}`.trim(),
      item.staff?.bankName || '',
      item.netSalary.toFixed(2),
      `Salary ${salaryForm.month}/${salaryForm.year}`,
      `SAL-${salaryForm.month}-${salaryForm.year}-${String(index + 1).padStart(4, '0')}`
    ]);
    
    const csvContent = [headers, ...rows].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Bank_Payment_File_${salaryForm.month}_${salaryForm.year}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    
    toast({ title: 'Success', description: 'Bank payment file exported successfully' });
  };
  
  const handleViewBreakdown = (item: any) => {
    const annualGross = item.grossSalary * 12;
    const payeDetails = calculatePAYEDetailed(annualGross);
    
    setSelectedStaffBreakdown({
      ...item,
      payeBreakdown: payeDetails.breakdown,
      annualGross,
      cra: Math.max(200000, 0.01 * annualGross) + 0.2 * annualGross,
      taxableIncome: Math.max(0, annualGross - (Math.max(200000, 0.01 * annualGross) + 0.2 * annualGross)),
    });
    setShowBreakdownDialog(true);
  };
  
  const handleViewPayslip = async (paymentId: string) => {
    try {
      const result = await api(`/salary/payment/${paymentId}`, {}, token);
      setSelectedPaymentItem(result);
      setShowPayslipDialog(true);
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to load payslip' });
    }
  };
  
  const handlePrintPayslip = () => {
    try {
      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        alert('Unable to open print window. Please check your popup blocker settings and try again.');
        return;
      }
      
      if (!selectedPaymentItem) {
        alert('No payslip data available.');
        printWindow.close();
        return;
      }
      
      const item = selectedPaymentItem;
      const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Payslip - ${item.staff?.firstName} ${item.staff?.lastName}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: Arial, sans-serif; padding: 20px; color: #000; background: #fff; }
          .payslip { max-width: 800px; margin: 0 auto; border: 2px solid #333; }
          .header { text-align: center; padding: 20px; border-bottom: 2px solid #333; background: #f5f5f5; }
          .logo { max-width: 100px; max-height: 100px; margin: 0 auto 10px auto; display: block; }
          .school-name { font-size: 24px; font-weight: bold; color: #1a365d; }
          .school-motto { font-size: 12px; color: #666; margin-top: 5px; }
          .school-info { font-size: 11px; color: #666; margin-top: 3px; }
          .payslip-title { font-size: 18px; font-weight: bold; margin-top: 15px; color: #2d3748; }
          .staff-info { display: grid; grid-template-columns: 1fr 1fr; padding: 15px; border-bottom: 1px solid #ddd; }
          .info-item { margin: 5px 0; }
          .info-label { font-weight: bold; color: #4a5568; }
          .earnings-deductions { display: grid; grid-template-columns: 1fr 1fr; }
          .section { padding: 15px; }
          .section-title { font-weight: bold; padding: 8px; background: #edf2f7; margin-bottom: 10px; }
          .item-row { display: flex; justify-content: space-between; padding: 5px 0; border-bottom: 1px dotted #ddd; }
          .section-total { font-weight: bold; border-top: 2px solid #333; margin-top: 10px; padding-top: 10px; }
          .net-pay { padding: 20px; background: #1a365d; color: white; text-align: center; }
          .net-pay-amount { font-size: 28px; font-weight: bold; }
          .net-pay-words { font-size: 12px; margin-top: 5px; font-style: italic; }
          .bank-details { padding: 15px; border-top: 1px solid #ddd; background: #f7fafc; }
          .footer { text-align: center; padding: 15px; font-size: 12px; color: #666; border-top: 1px solid #ddd; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        <div class="payslip">
          <div class="header">
            ${schoolSettings?.logo ? `<img src="${schoolSettings.logo}" alt="School Logo" class="logo" />` : ''}
            <div class="school-name">${schoolSettings?.name || 'School Name'}</div>
            ${schoolSettings?.motto ? `<div class="school-motto">${schoolSettings.motto}</div>` : ''}
            ${schoolSettings?.address ? `<div class="school-info">${schoolSettings.address}</div>` : ''}
            ${schoolSettings?.phone ? `<div class="school-info">Tel: ${schoolSettings.phone}</div>` : ''}
            ${schoolSettings?.email ? `<div class="school-info">Email: ${schoolSettings.email}</div>` : ''}
            <div class="payslip-title">PAYSLIP - ${monthNames[item.paymentMonth - 1]} ${item.paymentYear}</div>
          </div>
          
          <div class="staff-info">
            <div>
              <div class="info-item"><span class="info-label">Staff ID:</span> ${item.staff?.staffId || '-'}</div>
              <div class="info-item"><span class="info-label">Name:</span> ${item.staff?.firstName} ${item.staff?.lastName}</div>
              <div class="info-item"><span class="info-label">Department:</span> ${item.staff?.department?.name || '-'}</div>
            </div>
            <div>
              <div class="info-item"><span class="info-label">Tax ID:</span> ${item.staff?.taxId || '-'}</div>
              <div class="info-item"><span class="info-label">Pension ID:</span> ${item.staff?.pensionId || '-'}</div>
              <div class="info-item"><span class="info-label">Pay Date:</span> ${format(new Date(), 'dd MMM yyyy')}</div>
            </div>
          </div>
          
          <div class="earnings-deductions">
            <div class="section">
              <div class="section-title">EARNINGS</div>
              <div class="item-row"><span>Basic Salary</span><span>₦${(item.basicSalary || 0).toLocaleString()}</span></div>
              <div class="item-row"><span>Housing Allowance</span><span>₦${(item.housingAllowance || 0).toLocaleString()}</span></div>
              <div class="item-row"><span>Transport Allowance</span><span>₦${(item.transportAllowance || 0).toLocaleString()}</span></div>
              <div class="item-row"><span>Meal Allowance</span><span>₦${(item.mealAllowance || 0).toLocaleString()}</span></div>
              <div class="item-row"><span>Other Allowances</span><span>₦${(item.otherAllowances || 0).toLocaleString()}</span></div>
              <div class="item-row section-total"><span>GROSS PAY</span><span>₦${(item.grossSalary || 0).toLocaleString()}</span></div>
            </div>
            
            <div class="section">
              <div class="section-title">DEDUCTIONS</div>
              <div class="item-row"><span>PAYE Tax</span><span>₦${(item.paye || 0).toLocaleString()}</span></div>
              <div class="item-row"><span>Pension (8%)</span><span>₦${(item.pension || 0).toLocaleString()}</span></div>
              <div class="item-row"><span>Cooperative</span><span>₦${(item.cooperative || 0).toLocaleString()}</span></div>
              <div class="item-row"><span>Union Dues</span><span>₦${(item.unionDues || 0).toLocaleString()}</span></div>
              <div class="item-row"><span>Salary Advance</span><span>₦${(item.advanceDeduction || 0).toLocaleString()}</span></div>
              <div class="item-row"><span>Other Deductions</span><span>₦${(item.otherDeductions || 0).toLocaleString()}</span></div>
              <div class="item-row section-total"><span>TOTAL DEDUCTIONS</span><span>₦${(item.totalDeductions || 0).toLocaleString()}</span></div>
            </div>
          </div>
          
          <div class="net-pay">
            <div>NET PAY</div>
            <div class="net-pay-amount">₦${(item.netSalary || 0).toLocaleString()}</div>
            <div class="net-pay-words">${numberToWords(item.netSalary || 0)} Only</div>
          </div>
          
          <div class="bank-details">
            <div style="font-weight: bold; margin-bottom: 10px;">Bank Details</div>
            <div class="item-row"><span>Bank Name:</span><span>${item.staff?.bankName || '-'}</span></div>
            <div class="item-row"><span>Account Number:</span><span>${item.staff?.bankAccountNumber || '-'}</span></div>
          </div>
          
          <div class="footer">
            <p>This is a computer generated payslip and does not require signature.</p>
            <p>Generated on ${format(new Date(), 'dd MMM yyyy HH:mm')}</p>
          </div>
        </div>
      </body>
      </html>
    `);
      printWindow.document.close();
      
      // Wait for images to load before printing
      setTimeout(() => {
        printWindow.focus();
        printWindow.print();
        // Don't auto-close - let user close it manually after printing
      }, 250);
    } catch (error) {
      console.error('Print error:', error);
      alert('An error occurred while trying to print. Please try again.');
    }
  };
  
  const handleRequestAdvance = async () => {
    try {
      await api('/salary/advances', {
        method: 'POST',
        body: JSON.stringify(advanceForm),
      }, token);
      
      toast({ title: 'Success', description: 'Salary advance request submitted' });
      setShowAdvanceDialog(false);
      setAdvanceForm({ staffId: '', amount: '', repaymentMonths: 1 });
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to request advance' });
    }
  };
  
  const handleApproveAdvance = async (advanceId: string, approve: boolean) => {
    try {
      await api('/salary/advances', {
        method: 'PUT',
        body: JSON.stringify({ id: advanceId, action: approve ? 'approve' : 'reject' }),
      }, token);
      
      toast({ title: 'Success', description: `Advance ${approve ? 'approved' : 'rejected'} successfully` });
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to update advance' });
    }
  };
  
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  
  if (loading) {
    return <div className="flex items-center justify-center h-64"><div className="gradient-spinner" /></div>;
  }
  
  return (
    <div className="space-y-6 fade-in">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Staff Salaries</h1>
        <div className="flex gap-2 flex-wrap">
          <Button onClick={() => setShowStaffDialog(true)} className="gradient-btn">
            <Plus className="w-4 h-4 mr-2" /> Add Staff
          </Button>
          <Button onClick={handlePreviewSalary} variant="outline" className="border-[#2A3548]">
            <Calculator className="w-4 h-4 mr-2" /> Preview Salary
          </Button>
          <Button onClick={handleProcessAllStaff} variant="outline" className="border-[#2A3548] bg-teal-900/20 hover:bg-teal-800/30 text-teal-400" disabled={processing}>
            {processing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle className="w-4 h-4 mr-2" />} 
            Process All
          </Button>
        </div>
      </div>
      
      {/* Salary Period Selector */}
      <Card className="bg-[#141B2D] border border-[#2A3548]">
        <CardContent className="p-4">
          <div className="flex items-center gap-4">
            <Label className="text-gray-400">Salary Period:</Label>
            <Select value={String(salaryForm.month)} onValueChange={(v) => setSalaryForm({ ...salaryForm, month: parseInt(v) })}>
              <SelectTrigger className="w-40 bg-[#1E293B] border-[#2A3548]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {monthNames.map((m, i) => (
                  <SelectItem key={i} value={String(i + 1)}>{m}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={String(salaryForm.year)} onValueChange={(v) => setSalaryForm({ ...salaryForm, year: parseInt(v) })}>
              <SelectTrigger className="w-28 bg-[#1E293B] border-[#2A3548]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[2023, 2024, 2025, 2026].map((y) => (
                  <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>
      
      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="bg-[#1A2634]">
          <TabsTrigger value="staff">Staff List</TabsTrigger>
          <TabsTrigger value="payments">Salary Payments</TabsTrigger>
          <TabsTrigger value="advances">Salary Advances</TabsTrigger>
        </TabsList>
        
        <TabsContent value="staff" className="mt-4">
          {/* Search */}
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search staff..."
              className="pl-10 bg-[#1E293B] border-[#2A3548]"
            />
          </div>
          
          {/* Staff Table */}
          <Card className="bg-[#141B2D] border border-[#2A3548]">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="bg-[#1A2634] text-teal-400">Staff ID</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Name</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Department</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Salary Grade</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Bank</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Status</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {staff.filter(s => `${s.firstName} ${s.lastName} ${s.staffId}`.toLowerCase().includes(search.toLowerCase())).map((s) => (
                    <TableRow key={s.id} className="hover:bg-[#1A2634]">
                      <TableCell className="font-mono">{s.staffId}</TableCell>
                      <TableCell>{s.firstName} {s.lastName}</TableCell>
                      <TableCell>{s.department?.name || '-'}</TableCell>
                      <TableCell>{s.salaryGrade?.name || '-'}</TableCell>
                      <TableCell className="text-xs">{s.bankName || '-'}</TableCell>
                      <TableCell>
                        <Badge variant={s.isActive ? 'default' : 'secondary'}>
                          {s.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button size="sm" variant="ghost" onClick={() => {
                            setSelectedStaff(s);
                            setShowStaffDetailDialog(true);
                          }} className="text-teal-400 hover:text-teal-300 hover:bg-[#1A2634]" title="View Details"><Eye className="w-4 h-4" /></Button>
                          <Button size="sm" variant="ghost" onClick={() => {
                            setSelectedStaff(s);
                            setStaffForm({
                              staffId: s.staffId,
                              firstName: s.firstName,
                              lastName: s.lastName,
                              email: s.email || '',
                              phone: s.phone || '',
                              departmentId: s.departmentId || '',
                              salaryGradeId: s.salaryGradeId || '',
                              basicSalary: String(s.basicSalary || ''),
                              housingAllowance: String(s.housingAllowance || ''),
                              transportAllowance: String(s.transportAllowance || ''),
                              mealAllowance: String(s.mealAllowance || ''),
                              otherAllowances: String(s.otherAllowances || ''),
                              annualBonus: String(s.annualBonus || ''),
                              cooperativeDeduction: String(s.cooperativeDeduction || ''),
                              unionDues: String(s.unionDues || ''),
                              otherDeductions: String(s.otherDeductions || ''),
                              bankName: s.bankName || '',
                              bankAccountNumber: s.bankAccountNumber || '',
                              taxId: s.taxId || '',
                              pensionId: s.pensionId || '',
                            });
                            setShowStaffDialog(true);
                          }} className="text-purple-400 hover:text-purple-300 hover:bg-[#1A2634]" title="Edit"><Edit className="w-4 h-4" /></Button>
                          <Button size="sm" variant="ghost" onClick={async () => {
                            if (confirm('Are you sure you want to delete this staff member?')) {
                              try {
                                await api(`/staff?id=${s.id}`, { method: 'DELETE' }, token);
                                toast({ title: 'Success', description: 'Staff deleted successfully' });
                                loadData();
                              } catch (err) {
                                toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to delete staff' });
                              }
                            }
                          }} className="text-red-400 hover:text-red-300 hover:bg-[#1A2634]" title="Delete"><Trash2 className="w-4 h-4" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {staff.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-gray-400 py-8">
                        No staff records. Add your first staff member to get started.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="payments" className="mt-4">
          {/* Salary Payment Records */}
          <Card className="bg-[#141B2D] border border-[#2A3548]">
            <CardHeader>
              <CardTitle className="text-lg">Salary Payment History</CardTitle>
              <CardDescription>All processed salary payments to staff</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="bg-[#1A2634] text-teal-400">Period</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Staff</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Gross</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">PAYE</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Pension</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Other Ded.</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Net Pay</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Status</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {salaryPayments.flatMap((p: any) => 
                    (p.items || []).map((item: any) => (
                      <TableRow key={item.id} className="hover:bg-[#1A2634]">
                        <TableCell>{monthNames[p.paymentMonth - 1]} {p.paymentYear}</TableCell>
                        <TableCell>{item.staff?.firstName} {item.staff?.lastName}</TableCell>
                        <TableCell>{formatCurrency(item.grossSalary)}</TableCell>
                        <TableCell className="text-orange-400">{formatCurrency(item.paye)}</TableCell>
                        <TableCell className="text-blue-400">{formatCurrency(item.pension)}</TableCell>
                        <TableCell className="text-red-400">{formatCurrency(item.cooperative + item.unionDues + item.otherDeductions)}</TableCell>
                        <TableCell className="text-teal-400 font-semibold">{formatCurrency(item.netSalary)}</TableCell>
                        <TableCell>
                          <Badge variant={p.status === 'paid' ? 'default' : p.status === 'processed' ? 'secondary' : 'destructive'}>
                            {p.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button size="sm" variant="ghost" onClick={() => handleViewBreakdown(item)} className="text-orange-400 hover:text-orange-300 hover:bg-[#1A2634]" title="View Breakdown">
                              <Calculator className="w-4 h-4" />
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => handleViewPayslip(p.id)} className="text-teal-400 hover:text-teal-300 hover:bg-[#1A2634]" title="Print Payslip">
                              <Printer className="w-4 h-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                  {salaryPayments.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center text-gray-400 py-8">
                        No salary payments yet. Process your first salary to get started.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="advances" className="mt-4">
          {/* Salary Advances */}
          <div className="flex justify-end mb-4">
            <Button onClick={() => setShowAdvanceDialog(true)} className="gradient-btn">
              <Plus className="w-4 h-4 mr-2" /> Request Advance
            </Button>
          </div>
          
          <Card className="bg-[#141B2D] border border-[#2A3548]">
            <CardHeader>
              <CardTitle className="text-lg">Salary Advance Requests</CardTitle>
              <CardDescription>Manage staff salary advance requests</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="bg-[#1A2634] text-teal-400">Staff</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Amount</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Request Date</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Repayment (Months)</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Status</TableHead>
                    <TableHead className="bg-[#1A2634] text-teal-400">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {salaryAdvances.map((adv) => (
                    <TableRow key={adv.id} className="hover:bg-[#1A2634]">
                      <TableCell>{adv.staff?.firstName} {adv.staff?.lastName}</TableCell>
                      <TableCell className="text-teal-400 font-semibold">{formatCurrency(adv.amount)}</TableCell>
                      <TableCell>{format(new Date(adv.requestDate), 'dd MMM yyyy')}</TableCell>
                      <TableCell>{adv.repaymentMonths}</TableCell>
                      <TableCell>
                        <Badge variant={adv.status === 'approved' ? 'default' : adv.status === 'pending' ? 'secondary' : adv.status === 'rejected' ? 'destructive' : 'outline'}>
                          {adv.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {adv.status === 'pending' && (
                          <div className="flex gap-1">
                            <Button size="sm" variant="ghost" onClick={() => handleApproveAdvance(adv.id, true)} className="text-green-400 hover:text-green-300 hover:bg-[#1A2634]" title="Approve">
                              <CheckCircle className="w-4 h-4" />
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => handleApproveAdvance(adv.id, false)} className="text-red-400 hover:text-red-300 hover:bg-[#1A2634]" title="Reject">
                              <X className="w-4 h-4" />
                            </Button>
                          </div>
                        )}
                        {adv.status === 'approved' && (
                          <Button size="sm" variant="ghost" onClick={async () => {
                            if (confirm('Mark this advance as repaid?')) {
                              try {
                                await api('/salary/advances', {
                                  method: 'PUT',
                                  body: JSON.stringify({ id: adv.id, action: 'repay' }),
                                }, token);
                                toast({ title: 'Success', description: 'Advance marked as repaid' });
                                loadData();
                              } catch (err) {
                                toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to mark advance as repaid' });
                              }
                            }
                          }} className="text-teal-400 hover:text-teal-300 hover:bg-[#1A2634]" title="Mark as Repaid">
                            <CheckCircle className="w-4 h-4 mr-1" /> Repay
                          </Button>
                        )}
                        {adv.status === 'rejected' && <span className="text-gray-500 text-sm">-</span>}
                        {adv.status === 'repaid' && <span className="text-green-400 text-sm">Repaid</span>}
                      </TableCell>
                    </TableRow>
                  ))}
                  {salaryAdvances.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-gray-400 py-8">
                        No salary advance requests.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      
      {/* Add Staff Dialog */}
      <Dialog open={showStaffDialog} onOpenChange={setShowStaffDialog}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-w-2xl max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>{selectedStaff?.id ? 'Edit Staff Member' : 'Add Staff Member'}</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
          <div className="grid grid-cols-2 gap-4 py-4">
            {/* Basic Info */}
            <div className="col-span-2">
              <h4 className="text-sm font-semibold text-teal-400 mb-2">Basic Information</h4>
            </div>
            <div>
              <Label>Staff ID</Label>
              <Input value={staffForm.staffId} onChange={e => setStaffForm({ ...staffForm, staffId: e.target.value })} className="bg-white/5 border-white/10" placeholder="Auto-generated if empty" />
            </div>
            <div>
              <Label>First Name *</Label>
              <Input value={staffForm.firstName} onChange={e => setStaffForm({ ...staffForm, firstName: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Last Name *</Label>
              <Input value={staffForm.lastName} onChange={e => setStaffForm({ ...staffForm, lastName: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Email</Label>
              <Input type="email" value={staffForm.email} onChange={e => setStaffForm({ ...staffForm, email: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Phone</Label>
              <Input value={staffForm.phone} onChange={e => setStaffForm({ ...staffForm, phone: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Department</Label>
              <Select value={staffForm.departmentId} onValueChange={v => setStaffForm({ ...staffForm, departmentId: v })}>
                <SelectTrigger className="bg-white/5 border-white/10">
                  <SelectValue placeholder="Select department" />
                </SelectTrigger>
                <SelectContent>
                  {departments.map((d: any) => (
                    <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Salary Grade</Label>
              <Select value={staffForm.salaryGradeId} onValueChange={v => setStaffForm({ ...staffForm, salaryGradeId: v })}>
                <SelectTrigger className="bg-white/5 border-white/10">
                  <SelectValue placeholder="Select grade" />
                </SelectTrigger>
                <SelectContent>
                  {salaryGrades.map((g: any) => (
                    <SelectItem key={g.id} value={g.id}>{g.name} - {formatCurrency(g.basicSalary)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            {/* Earnings */}
            <div className="col-span-2 mt-4">
              <h4 className="text-sm font-semibold text-teal-400 mb-2">Earnings</h4>
            </div>
            <div>
              <Label>Basic Salary (₦)</Label>
              <Input type="number" value={staffForm.basicSalary} onChange={e => setStaffForm({ ...staffForm, basicSalary: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Housing Allowance (₦)</Label>
              <Input type="number" value={staffForm.housingAllowance} onChange={e => setStaffForm({ ...staffForm, housingAllowance: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Transport Allowance (₦)</Label>
              <Input type="number" value={staffForm.transportAllowance} onChange={e => setStaffForm({ ...staffForm, transportAllowance: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Meal Allowance (₦)</Label>
              <Input type="number" value={staffForm.mealAllowance} onChange={e => setStaffForm({ ...staffForm, mealAllowance: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Other Allowances (₦)</Label>
              <Input type="number" value={staffForm.otherAllowances} onChange={e => setStaffForm({ ...staffForm, otherAllowances: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Annual Bonus (₦)</Label>
              <Input type="number" value={staffForm.annualBonus} onChange={e => setStaffForm({ ...staffForm, annualBonus: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            
            {/* Deductions */}
            <div className="col-span-2 mt-4">
              <h4 className="text-sm font-semibold text-teal-400 mb-2">Deductions</h4>
            </div>
            <div>
              <Label>Cooperative Deduction (₦)</Label>
              <Input type="number" value={staffForm.cooperativeDeduction} onChange={e => setStaffForm({ ...staffForm, cooperativeDeduction: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Union Dues (₦)</Label>
              <Input type="number" value={staffForm.unionDues} onChange={e => setStaffForm({ ...staffForm, unionDues: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Other Deductions (₦)</Label>
              <Input type="number" value={staffForm.otherDeductions} onChange={e => setStaffForm({ ...staffForm, otherDeductions: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            
            {/* Bank Details */}
            <div className="col-span-2 mt-4">
              <h4 className="text-sm font-semibold text-teal-400 mb-2">Bank & Tax Details</h4>
            </div>
            <div>
              <Label>Bank Name</Label>
              <Input value={staffForm.bankName} onChange={e => setStaffForm({ ...staffForm, bankName: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Bank Account Number</Label>
              <Input value={staffForm.bankAccountNumber} onChange={e => setStaffForm({ ...staffForm, bankAccountNumber: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Tax ID</Label>
              <Input value={staffForm.taxId} onChange={e => setStaffForm({ ...staffForm, taxId: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Pension ID</Label>
              <Input value={staffForm.pensionId} onChange={e => setStaffForm({ ...staffForm, pensionId: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
          </div>
          </ScrollArea>
          <DialogFooter>
            <Button onClick={handleAddStaff} className="gradient-btn">{selectedStaff?.id ? 'Update Staff' : 'Add Staff'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Salary Preview Dialog with Detailed Breakdown */}
      <Dialog open={showSalaryDialog} onOpenChange={setShowSalaryDialog}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-w-5xl max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              Salary Preview - {monthNames[salaryForm.month - 1]} {salaryForm.year}
              <Badge variant="outline" className="ml-2">{previewData?.items?.length || 0} Staff</Badge>
            </DialogTitle>
          </DialogHeader>
          {previewData && (
            <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
            <div className="py-4">
              {/* Summary Cards */}
              <div className="grid grid-cols-4 gap-4 mb-6">
                <Card className="bg-[#141B2D] border border-[#2A3548]">
                  <CardContent className="p-4">
                    <p className="text-sm text-gray-400">Total Gross</p>
                    <p className="text-xl font-bold text-teal-400">{formatCurrency(previewData.summary?.totalGross || 0)}</p>
                  </CardContent>
                </Card>
                <Card className="bg-[#141B2D] border border-[#2A3548]">
                  <CardContent className="p-4">
                    <p className="text-sm text-gray-400">Total PAYE</p>
                    <p className="text-xl font-bold text-orange-400">{formatCurrency(previewData.items?.reduce((sum: number, i: any) => sum + (i.paye || 0), 0) || 0)}</p>
                  </CardContent>
                </Card>
                <Card className="bg-[#141B2D] border border-[#2A3548]">
                  <CardContent className="p-4">
                    <p className="text-sm text-gray-400">Total Pension (8%)</p>
                    <p className="text-xl font-bold text-blue-400">{formatCurrency(previewData.items?.reduce((sum: number, i: any) => sum + (i.pension || 0), 0) || 0)}</p>
                  </CardContent>
                </Card>
                <Card className="bg-[#141B2D] border border-[#2A3548]">
                  <CardContent className="p-4">
                    <p className="text-sm text-gray-400">Total Net</p>
                    <p className="text-xl font-bold text-purple-400">{formatCurrency(previewData.summary?.totalNet || 0)}</p>
                  </CardContent>
                </Card>
              </div>
              
              {/* Detailed Table */}
              <ScrollArea className="h-72">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-[#1A2634]">
                      <TableHead className="text-teal-400">Staff</TableHead>
                      <TableHead className="text-teal-400 text-right">Basic</TableHead>
                      <TableHead className="text-teal-400 text-right">Allowances</TableHead>
                      <TableHead className="text-teal-400 text-right">Gross</TableHead>
                      <TableHead className="text-orange-400 text-right">PAYE</TableHead>
                      <TableHead className="text-blue-400 text-right">Pension</TableHead>
                      <TableHead className="text-red-400 text-right">Other Ded.</TableHead>
                      <TableHead className="text-purple-400 text-right">Net Pay</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(previewData.items || []).map((item: any) => (
                      <TableRow key={item.staffId} className="hover:bg-[#1A2634]">
                        <TableCell>
                          <div>
                            <p className="font-medium">{item.staff?.firstName} {item.staff?.lastName}</p>
                            <p className="text-xs text-gray-400">{item.staff?.staffId}</p>
                          </div>
                        </TableCell>
                        <TableCell className="text-right">{formatCurrency(item.basicSalary)}</TableCell>
                        <TableCell className="text-right">{formatCurrency(item.housingAllowance + item.transportAllowance + item.mealAllowance + item.otherAllowances)}</TableCell>
                        <TableCell className="text-right font-medium text-teal-400">{formatCurrency(item.grossSalary)}</TableCell>
                        <TableCell className="text-right text-orange-400">{formatCurrency(item.paye)}</TableCell>
                        <TableCell className="text-right text-blue-400">{formatCurrency(item.pension)}</TableCell>
                        <TableCell className="text-right text-red-400">{formatCurrency(item.cooperative + item.unionDues + item.otherDeductions)}</TableCell>
                        <TableCell className="text-right font-bold text-purple-400">{formatCurrency(item.netSalary)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </div>
            </ScrollArea>
          )}
          <DialogFooter className="flex gap-2">
            <Button onClick={handleExportBankFile} variant="outline" className="border-[#2A3548]">
              <FileSpreadsheet className="w-4 h-4 mr-2" /> Export Bank File
            </Button>
            <Button onClick={handleProcessSalary} className="gradient-btn" disabled={processing}>
              {processing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Process Salary
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Tax Breakdown Dialog */}
      <Dialog open={showBreakdownDialog} onOpenChange={setShowBreakdownDialog}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-w-2xl max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>PAYE Tax Breakdown - {selectedStaffBreakdown?.staff?.firstName} {selectedStaffBreakdown?.staff?.lastName}</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
          {selectedStaffBreakdown && (
            <div className="space-y-4 py-4">
              {/* Annual Summary */}
              <div className="grid grid-cols-3 gap-4">
                <Card className="bg-[#141B2D] border border-[#2A3548]">
                  <CardContent className="p-3">
                    <p className="text-xs text-gray-400">Annual Gross</p>
                    <p className="text-lg font-bold text-teal-400">{formatCurrency(selectedStaffBreakdown.annualGross)}</p>
                  </CardContent>
                </Card>
                <Card className="bg-[#141B2D] border border-[#2A3548]">
                  <CardContent className="p-3">
                    <p className="text-xs text-gray-400">CRA (Relief)</p>
                    <p className="text-lg font-bold text-blue-400">{formatCurrency(selectedStaffBreakdown.cra)}</p>
                  </CardContent>
                </Card>
                <Card className="bg-[#141B2D] border border-[#2A3548]">
                  <CardContent className="p-3">
                    <p className="text-xs text-gray-400">Taxable Income</p>
                    <p className="text-lg font-bold text-orange-400">{formatCurrency(selectedStaffBreakdown.taxableIncome)}</p>
                  </CardContent>
                </Card>
              </div>
              
              {/* Tax Brackets */}
              <div className="bg-[#141B2D] rounded-lg p-4">
                <h4 className="font-semibold mb-3 text-gray-200">Nigerian PAYE Tax Brackets</h4>
                <div className="space-y-2">
                  {selectedStaffBreakdown.payeBreakdown?.map((bracket: any, i: number) => (
                    <div key={i} className="flex justify-between items-center py-2 border-b border-[#2A3548]">
                      <span className="text-gray-400 text-sm">{bracket.bracket}</span>
                      <span className={`font-medium ${bracket.amount > 0 ? 'text-orange-400' : 'text-gray-600'}`}>
                        {formatCurrency(bracket.amount)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between items-center pt-3 mt-3 border-t-2 border-teal-500">
                  <span className="font-semibold">Monthly PAYE</span>
                  <span className="font-bold text-orange-400">{formatCurrency(selectedStaffBreakdown.paye)}</span>
                </div>
              </div>
            </div>
          )}
          </ScrollArea>
          <DialogFooter>
            <Button onClick={() => setShowBreakdownDialog(false)} variant="outline" className="border-[#2A3548]">Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Salary Advance Request Dialog */}
      <Dialog open={showAdvanceDialog} onOpenChange={setShowAdvanceDialog}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>Request Salary Advance</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
          <div className="space-y-4 py-4">
            <div>
              <Label>Staff Member *</Label>
              <Select value={advanceForm.staffId} onValueChange={(v) => setAdvanceForm({ ...advanceForm, staffId: v })}>
                <SelectTrigger className="bg-white/5 border-white/10">
                  <SelectValue placeholder="Select staff" />
                </SelectTrigger>
                <SelectContent>
                  {staff.filter(s => s.isActive).map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.firstName} {s.lastName} ({s.staffId})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Amount (₦) *</Label>
              <Input type="number" value={advanceForm.amount} onChange={e => setAdvanceForm({ ...advanceForm, amount: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Repayment Period (Months)</Label>
              <Select value={String(advanceForm.repaymentMonths)} onValueChange={(v) => setAdvanceForm({ ...advanceForm, repaymentMonths: parseInt(v) })}>
                <SelectTrigger className="bg-white/5 border-white/10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5, 6].map((m) => (
                    <SelectItem key={m} value={String(m)}>{m} month{m > 1 ? 's' : ''}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          </ScrollArea>
          <DialogFooter>
            <Button onClick={handleRequestAdvance} className="gradient-btn">Submit Request</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Payslip Dialog */}
      <Dialog open={showPayslipDialog} onOpenChange={setShowPayslipDialog}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-w-3xl max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>Payslip</DialogTitle>
          </DialogHeader>
          {selectedPaymentItem && (
            <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
              <div className="bg-white text-black rounded-lg p-6">
                {/* Header */}
                <div className="text-center border-b-2 border-gray-300 pb-4 mb-4">
                  {schoolSettings?.logo && (
                    <img src={schoolSettings.logo} alt="School Logo" className="w-20 h-20 object-contain mx-auto mb-2" />
                  )}
                  <h2 className="text-xl font-bold text-gray-800">{schoolSettings?.name || 'School Name'}</h2>
                  {schoolSettings?.motto && <p className="text-sm text-gray-600">{schoolSettings.motto}</p>}
                  {schoolSettings?.address && <p className="text-sm text-gray-600">{schoolSettings.address}</p>}
                  {schoolSettings?.phone && <p className="text-sm text-gray-600">Tel: {schoolSettings.phone}</p>}
                  <h3 className="text-lg font-semibold mt-3 text-gray-700">PAYSLIP - {monthNames[selectedPaymentItem.paymentMonth - 1]} {selectedPaymentItem.paymentYear}</h3>
                </div>
                
                {/* Staff Info */}
                <div className="grid grid-cols-2 gap-4 mb-4 text-sm">
                  <div><span className="font-semibold">Staff ID:</span> {selectedPaymentItem.staff?.staffId}</div>
                  <div><span className="font-semibold">Name:</span> {selectedPaymentItem.staff?.firstName} {selectedPaymentItem.staff?.lastName}</div>
                  <div><span className="font-semibold">Department:</span> {selectedPaymentItem.staff?.department?.name || '-'}</div>
                  <div><span className="font-semibold">Tax ID:</span> {selectedPaymentItem.staff?.taxId || '-'}</div>
                </div>
                
                {/* Earnings & Deductions */}
                <div className="grid grid-cols-2 gap-6 mb-4">
                  <div>
                    <h4 className="font-semibold bg-gray-100 p-2 mb-2">EARNINGS</h4>
                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between"><span>Basic Salary</span><span>₦{(selectedPaymentItem.basicSalary || 0).toLocaleString()}</span></div>
                      <div className="flex justify-between"><span>Housing Allowance</span><span>₦{(selectedPaymentItem.housingAllowance || 0).toLocaleString()}</span></div>
                      <div className="flex justify-between"><span>Transport Allowance</span><span>₦{(selectedPaymentItem.transportAllowance || 0).toLocaleString()}</span></div>
                      <div className="flex justify-between"><span>Meal Allowance</span><span>₦{(selectedPaymentItem.mealAllowance || 0).toLocaleString()}</span></div>
                      <div className="flex justify-between font-semibold border-t pt-1 mt-1"><span>GROSS PAY</span><span>₦{(selectedPaymentItem.grossSalary || 0).toLocaleString()}</span></div>
                    </div>
                  </div>
                  <div>
                    <h4 className="font-semibold bg-gray-100 p-2 mb-2">DEDUCTIONS</h4>
                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between"><span>PAYE Tax</span><span>₦{(selectedPaymentItem.paye || 0).toLocaleString()}</span></div>
                      <div className="flex justify-between"><span>Pension (8%)</span><span>₦{(selectedPaymentItem.pension || 0).toLocaleString()}</span></div>
                      <div className="flex justify-between"><span>Cooperative</span><span>₦{(selectedPaymentItem.cooperative || 0).toLocaleString()}</span></div>
                      <div className="flex justify-between"><span>Union Dues</span><span>₦{(selectedPaymentItem.unionDues || 0).toLocaleString()}</span></div>
                      <div className="flex justify-between"><span>Advance Deduction</span><span>₦{(selectedPaymentItem.advanceDeduction || 0).toLocaleString()}</span></div>
                      <div className="flex justify-between font-semibold border-t pt-1 mt-1"><span>TOTAL DEDUCTIONS</span><span>₦{(selectedPaymentItem.totalDeductions || 0).toLocaleString()}</span></div>
                    </div>
                  </div>
                </div>
                
                {/* Net Pay */}
                <div className="bg-gray-800 text-white p-4 rounded text-center mb-4">
                  <p className="text-sm">NET PAY</p>
                  <p className="text-2xl font-bold">₦{(selectedPaymentItem.netSalary || 0).toLocaleString()}</p>
                  <p className="text-xs italic mt-1">{numberToWords(selectedPaymentItem.netSalary || 0)} Only</p>
                </div>
                
                {/* Bank Details */}
                <div className="text-sm border-t pt-4">
                  <h4 className="font-semibold mb-2">Bank Details</h4>
                  <div className="grid grid-cols-2 gap-2">
                    <div><span className="text-gray-600">Bank:</span> {selectedPaymentItem.staff?.bankName || '-'}</div>
                    <div><span className="text-gray-600">Account:</span> {selectedPaymentItem.staff?.bankAccountNumber || '-'}</div>
                  </div>
                </div>
              </div>
            </ScrollArea>
          )}
          <DialogFooter>
            <Button onClick={() => setShowPayslipDialog(false)} variant="outline" className="border-[#2A3548]">Close</Button>
            <Button onClick={handlePrintPayslip} className="gradient-btn">
              <Printer className="w-4 h-4 mr-2" /> Print Payslip
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Expenses Module
function ExpensesModule({ token }: { token: string }) {
  const [bills, setBills] = useState<any[]>([]);
  const [pettyCash, setPettyCash] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [funds, setFunds] = useState<any[]>([]);
  const [upcomingBills, setUpcomingBills] = useState<{overdue: any[], thisWeek: any[], upcoming: any[]}>({overdue: [], thisWeek: [], upcoming: []});
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('bills');
  const [showExpenseDialog, setShowExpenseDialog] = useState(false);
  const [showBillDialog, setShowBillDialog] = useState(false);
  const [showSupplierDialog, setShowSupplierDialog] = useState(false);
  const [showFundDialog, setShowFundDialog] = useState(false);
  const [showReplenishDialog, setShowReplenishDialog] = useState(false);
  const [showPayDialog, setShowPayDialog] = useState(false);
  const [showSupplierDetail, setShowSupplierDetail] = useState<any>(null);
  const [selectedFund, setSelectedFund] = useState<any>(null);
  const [selectedBill, setSelectedBill] = useState<any>(null);
  const { toast } = useToast();
  
  const [expenseForm, setExpenseForm] = useState({
    type: 'petty-cash',
    categoryId: '',
    description: '',
    amount: '',
    fundId: '',
  });
  
  const [billForm, setBillForm] = useState({
    description: '',
    amount: '',
    dueDate: '',
    categoryId: '',
    supplierId: '',
    invoiceNumber: '',
    notes: '',
    attachmentPath: '',
    isRecurring: false,
    recurringFrequency: 'monthly',
  });
  
  const [supplierForm, setSupplierForm] = useState({
    name: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
  });
  
  const [fundForm, setFundForm] = useState({
    name: '',
    amount: '',
  });
  
  const [replenishAmount, setReplenishAmount] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  
  useEffect(() => {
    loadData();
  }, [token]);
  
  const loadData = async () => {
    setLoading(true);
    try {
      const [billsRes, pettyRes, suppliersRes, fundsRes, upcomingRes] = await Promise.all([
        api('/expenses?type=bills', {}, token),
        api('/expenses?type=petty-cash', {}, token),
        api('/suppliers?includeStats=true', {}, token),
        api('/expenses?type=funds', {}, token),
        api('/expenses?type=upcoming&days=30', {}, token),
      ]);

      setBills(billsRes.bills || []);
      setPettyCash(pettyRes.pettyCash || []);
      setCategories(billsRes.categories || pettyRes.categories || []);
      setSuppliers(suppliersRes.suppliers || []);
      setFunds(fundsRes.funds || []);
      setUpcomingBills({
        overdue: upcomingRes.overdue || [],
        thisWeek: upcomingRes.thisWeek || [],
        upcoming: upcomingRes.upcoming || [],
      });
    } catch (err) {
      console.error('Failed to load data:', err);
    } finally {
      setLoading(false);
    }
  };
  
  const handleAddExpense = async () => {
    try {
      await api('/expenses', {
        method: 'POST',
        body: JSON.stringify(expenseForm),
      }, token);
      
      toast({ title: 'Success', description: 'Expense recorded successfully' });
      setShowExpenseDialog(false);
      setExpenseForm({ type: 'petty-cash', categoryId: '', description: '', amount: '', fundId: '' });
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to record expense' });
    }
  };
  
  const handleAddBill = async () => {
    try {
      await api('/expenses', {
        method: 'POST',
        body: JSON.stringify({ type: 'bill', ...billForm }),
      }, token);
      
      toast({ title: 'Success', description: 'Bill added successfully' });
      setShowBillDialog(false);
      setBillForm({ description: '', amount: '', dueDate: '', categoryId: '', supplierId: '', invoiceNumber: '', notes: '', attachmentPath: '', isRecurring: false, recurringFrequency: 'monthly' });
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to add bill' });
    }
  };
  
  const handleAddSupplier = async () => {
    try {
      await api('/suppliers', {
        method: 'POST',
        body: JSON.stringify(supplierForm),
      }, token);
      
      toast({ title: 'Success', description: 'Supplier added successfully' });
      setShowSupplierDialog(false);
      setSupplierForm({ name: '', contactPerson: '', phone: '', email: '', address: '' });
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to add supplier' });
    }
  };
  
  const handleDeleteSupplier = async (id: string) => {
    try {
      await api(`/suppliers?id=${id}`, { method: 'DELETE' }, token);
      toast({ title: 'Success', description: 'Supplier deleted' });
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to delete supplier' });
    }
  };
  
  const handleCreateFund = async () => {
    try {
      await api('/expenses', {
        method: 'POST',
        body: JSON.stringify({ type: 'fund', ...fundForm }),
      }, token);
      
      toast({ title: 'Success', description: 'Petty cash fund created' });
      setShowFundDialog(false);
      setFundForm({ name: '', amount: '' });
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to create fund' });
    }
  };
  
  const handleReplenishFund = async () => {
    try {
      await api('/expenses', {
        method: 'POST',
        body: JSON.stringify({ type: 'fund', id: selectedFund.id, amount: replenishAmount }),
      }, token);
      
      toast({ title: 'Success', description: 'Fund replenished successfully' });
      setShowReplenishDialog(false);
      setSelectedFund(null);
      setReplenishAmount('');
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to replenish fund' });
    }
  };
  
  const handleReconcileFund = async (fundId: string) => {
    try {
      const result = await api('/expenses', {
        method: 'POST',
        body: JSON.stringify({ type: 'reconcile', fundId }),
      }, token);
      
      toast({ title: 'Success', description: `Reconciled ₦${result.approvedTotal?.toLocaleString() || 0} in expenses` });
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to reconcile fund' });
    }
  };
  
  const handlePayBill = async () => {
    try {
      await api('/expenses', {
        method: 'POST',
        body: JSON.stringify({ type: 'pay-bill', id: selectedBill.id, paymentReference }),
      }, token);
      
      toast({ title: 'Success', description: 'Bill marked as paid' });
      setShowPayDialog(false);
      setSelectedBill(null);
      setPaymentReference('');
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to mark bill as paid' });
    }
  };
  
  const getDueDateColor = (dueDate: string | Date | null) => {
    if (!dueDate) return '';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(dueDate);
    due.setHours(0, 0, 0, 0);
    
    if (due < today) return 'text-red-500';
    const weekFromNow = new Date(today);
    weekFromNow.setDate(weekFromNow.getDate() + 7);
    if (due <= weekFromNow) return 'text-yellow-500';
    return '';
  };
  
  if (loading) {
    return <div className="flex items-center justify-center h-64"><div className="gradient-spinner" /></div>;
  }
  
  const totalOutstanding = bills.filter(b => b.status !== 'paid').reduce((sum, b) => sum + b.amount, 0);
  const totalPettyCashFloat = funds.reduce((sum, f) => sum + (f.amount || 0), 0);
  const totalPayables = suppliers.reduce((sum, s) => sum + (s.outstandingPayables || 0), 0);
  
  return (
    <div className="space-y-6 fade-in">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Expenses & Supplier Management</h1>
        <div className="flex gap-2">
          <Button onClick={() => setShowBillDialog(true)} className="gradient-btn">
            <Plus className="w-4 h-4 mr-2" /> Add Bill
          </Button>
          <Button onClick={() => setShowExpenseDialog(true)} variant="outline" className="border-white/20">
            <Receipt className="w-4 h-4 mr-2" /> Record Expense
          </Button>
        </div>
      </div>
      
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-[#141B2D] border border-[#2A3548]">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-400">Outstanding Bills</p>
                <p className="text-2xl font-bold text-red-400">{formatCurrency(totalOutstanding)}</p>
              </div>
              <AlertTriangle className="w-8 h-8 text-red-400 opacity-50" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-[#141B2D] border border-[#2A3548]">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-400">Petty Cash Float</p>
                <p className="text-2xl font-bold text-teal-400">{formatCurrency(totalPettyCashFloat)}</p>
              </div>
              <Wallet className="w-8 h-8 text-teal-400 opacity-50" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-[#141B2D] border border-[#2A3548]">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-400">Supplier Payables</p>
                <p className="text-2xl font-bold text-yellow-400">{formatCurrency(totalPayables)}</p>
              </div>
              <Building className="w-8 h-8 text-yellow-400 opacity-50" />
            </div>
          </CardContent>
        </Card>
        <Card className="bg-[#141B2D] border border-[#2A3548]">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-400">Overdue Bills</p>
                <p className="text-2xl font-bold text-red-500">{upcomingBills.overdue.length}</p>
              </div>
              <Clock className="w-8 h-8 text-red-500 opacity-50" />
            </div>
          </CardContent>
        </Card>
      </div>
      
      {/* Upcoming Bills Alert Widget */}
      {(upcomingBills.overdue.length > 0 || upcomingBills.thisWeek.length > 0) && (
        <Card className="bg-[#141B2D] border border-red-500/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-400" />
              Upcoming Bills Alert
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {upcomingBills.overdue.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-red-400">Overdue ({upcomingBills.overdue.length})</p>
                  <ScrollArea className="h-32">
                    {upcomingBills.overdue.map((bill: any) => (
                      <div key={bill.id} className="flex items-center justify-between p-2 bg-red-500/10 rounded mb-1">
                        <div>
                          <p className="text-sm font-medium">{bill.description}</p>
                          <p className="text-xs text-gray-400">Due: {bill.dueDate ? format(new Date(bill.dueDate), 'dd MMM yyyy') : 'N/A'}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold text-red-400">{formatCurrency(bill.amount)}</p>
                          <Button size="sm" variant="ghost" className="h-6 text-xs" onClick={() => { setSelectedBill(bill); setShowPayDialog(true); }}>
                            Pay Now
                          </Button>
                        </div>
                      </div>
                    ))}
                  </ScrollArea>
                </div>
              )}
              {upcomingBills.thisWeek.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-yellow-400">Due This Week ({upcomingBills.thisWeek.length})</p>
                  <ScrollArea className="h-32">
                    {upcomingBills.thisWeek.map((bill: any) => (
                      <div key={bill.id} className="flex items-center justify-between p-2 bg-yellow-500/10 rounded mb-1">
                        <div>
                          <p className="text-sm font-medium">{bill.description}</p>
                          <p className="text-xs text-gray-400">Due: {bill.dueDate ? format(new Date(bill.dueDate), 'dd MMM yyyy') : 'N/A'}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold text-yellow-400">{formatCurrency(bill.amount)}</p>
                          <Button size="sm" variant="ghost" className="h-6 text-xs" onClick={() => { setSelectedBill(bill); setShowPayDialog(true); }}>
                            Pay
                          </Button>
                        </div>
                      </div>
                    ))}
                  </ScrollArea>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}
      
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="bg-white/5">
          <TabsTrigger value="bills">Bills & Invoices</TabsTrigger>
          <TabsTrigger value="petty-cash">Petty Cash</TabsTrigger>
          <TabsTrigger value="suppliers">Suppliers</TabsTrigger>
        </TabsList>
        
        <TabsContent value="bills" className="mt-4 space-y-4">
          {/* Payment Schedule Filters */}
          <div className="flex gap-2 flex-wrap">
            <Badge variant="outline" className="cursor-pointer hover:bg-white/10">All Bills ({bills.length})</Badge>
            <Badge variant="outline" className="cursor-pointer hover:bg-red-500/20 text-red-400">Overdue ({upcomingBills.overdue.length})</Badge>
            <Badge variant="outline" className="cursor-pointer hover:bg-yellow-500/20 text-yellow-400">Due This Week ({upcomingBills.thisWeek.length})</Badge>
            <Badge variant="outline" className="cursor-pointer hover:bg-teal-500/20 text-teal-400">Upcoming ({upcomingBills.upcoming.length})</Badge>
          </div>
          
          <Card className="bg-[#141B2D] border border-[#2A3548]">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Description</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bills.map((bill) => (
                    <TableRow key={bill.id} className={bill.status === 'overdue' ? 'bg-red-500/5' : ''}>
                      <TableCell>
                        <div>
                          <p>{bill.description}</p>
                          {bill.invoiceNumber && <p className="text-xs text-gray-400">INV: {bill.invoiceNumber}</p>}
                          {bill.attachmentPath && (
                            <p className="text-xs text-teal-400 flex items-center gap-1">
                              <FileText className="w-3 h-3" /> Attachment
                            </p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>{bill.supplier?.name || '-'}</TableCell>
                      <TableCell>{bill.category?.name}</TableCell>
                      <TableCell className="text-red-400">{formatCurrency(bill.amount)}</TableCell>
                      <TableCell className={getDueDateColor(bill.dueDate)}>
                        {bill.dueDate ? format(new Date(bill.dueDate), 'dd MMM yyyy') : '-'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={bill.status === 'paid' ? 'default' : bill.status === 'overdue' ? 'destructive' : 'secondary'}>
                          {bill.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {bill.status !== 'paid' && (
                          <Button size="sm" variant="ghost" onClick={() => { setSelectedBill(bill); setShowPayDialog(true); }}>
                            <CreditCard className="w-4 h-4 mr-1" /> Pay
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {bills.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-gray-400 py-8">
                        No bills recorded
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="petty-cash" className="mt-4 space-y-4">
          {/* Petty Cash Funds */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {funds.map((fund) => (
              <Card key={fund.id} className="bg-[#141B2D] border border-[#2A3548]">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg flex items-center justify-between">
                    {fund.name}
                    <Badge variant={fund.availableBalance < 5000 ? 'destructive' : 'default'}>
                      {fund.availableBalance < 5000 ? 'Low' : 'Active'}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-400">Current Float</span>
                    <span className="font-bold text-teal-400">{formatCurrency(fund.amount)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-400">Pending Expenses</span>
                    <span className="text-yellow-400">{formatCurrency(fund.pendingAmount || 0)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-400">Available Balance</span>
                    <span className="font-bold">{formatCurrency(fund.availableBalance || fund.amount)}</span>
                  </div>
                  <Progress value={fund.amount > 0 ? ((fund.availableBalance || fund.amount) / fund.amount) * 100 : 0} className="h-2" />
                  <div className="flex gap-2 pt-2">
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => { setSelectedFund(fund); setShowReplenishDialog(true); }}>
                      <Plus className="w-4 h-4 mr-1" /> Replenish
                    </Button>
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => handleReconcileFund(fund.id)}>
                      <RefreshCw className="w-4 h-4 mr-1" /> Reconcile
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
            <Card className="bg-[#141B2D] border border-dashed border-[#2A3548] flex items-center justify-center cursor-pointer hover:border-teal-500/50" onClick={() => setShowFundDialog(true)}>
              <div className="text-center p-6">
                <Plus className="w-8 h-8 mx-auto mb-2 text-gray-400" />
                <p className="text-gray-400">Add New Fund</p>
              </div>
            </Card>
          </div>
          
          {/* Petty Cash Transactions */}
          <Card className="bg-[#141B2D] border border-[#2A3548]">
            <CardHeader>
              <CardTitle className="text-lg">Petty Cash Transactions</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Description</TableHead>
                    <TableHead>Fund</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pettyCash.map((exp) => (
                    <TableRow key={exp.id}>
                      <TableCell>
                        <div>
                          <p>{exp.description}</p>
                          {exp.receiptPath && (
                            <p className="text-xs text-teal-400 flex items-center gap-1">
                              <FileText className="w-3 h-3" /> Receipt
                            </p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>{exp.fund?.name || '-'}</TableCell>
                      <TableCell>{exp.category?.name}</TableCell>
                      <TableCell className="text-red-400">{formatCurrency(exp.amount)}</TableCell>
                      <TableCell>{format(new Date(exp.expenseDate), 'dd MMM yyyy')}</TableCell>
                      <TableCell>
                        <Badge variant={exp.status === 'approved' ? 'default' : 'secondary'}>
                          {exp.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                  {pettyCash.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-gray-400 py-8">
                        No petty cash expenses recorded
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="suppliers" className="mt-4 space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => setShowSupplierDialog(true)} className="gradient-btn">
              <Plus className="w-4 h-4 mr-2" /> Add Supplier
            </Button>
          </div>
          
          <Card className="bg-[#141B2D] border border-[#2A3548]">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Supplier Name</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Products</TableHead>
                    <TableHead>Total Bills</TableHead>
                    <TableHead>Outstanding Payables</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {suppliers.map((supplier) => (
                    <TableRow key={supplier.id}>
                      <TableCell>
                        <div>
                          <p className="font-medium">{supplier.name}</p>
                          {supplier.contactPerson && <p className="text-xs text-gray-400">{supplier.contactPerson}</p>}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div>
                          {supplier.phone && <p className="text-sm">{supplier.phone}</p>}
                          {supplier.email && <p className="text-xs text-gray-400">{supplier.email}</p>}
                        </div>
                      </TableCell>
                      <TableCell>{supplier._count?.inventoryItems || 0}</TableCell>
                      <TableCell>{supplier._count?.bills || 0}</TableCell>
                      <TableCell className={supplier.outstandingPayables > 0 ? 'text-yellow-400 font-bold' : ''}>
                        {formatCurrency(supplier.outstandingPayables || 0)}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button size="sm" variant="ghost" onClick={async () => {
                            const res = await api(`/suppliers?id=${supplier.id}`, {}, token);
                            setShowSupplierDetail(res.supplier);
                          }}>
                            <Eye className="w-4 h-4" />
                          </Button>
                          <Button size="sm" variant="ghost" className="text-red-400" onClick={() => handleDeleteSupplier(supplier.id)}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {suppliers.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-gray-400 py-8">
                        No suppliers recorded
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      
      {/* Add Expense Dialog */}
      <Dialog open={showExpenseDialog} onOpenChange={setShowExpenseDialog}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>Record Expense</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
          <div className="space-y-4 py-4">
            <div>
              <Label>Type</Label>
              <Select value={expenseForm.type} onValueChange={v => setExpenseForm({ ...expenseForm, type: v })}>
                <SelectTrigger className="bg-white/5 border-white/10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="petty-cash">Petty Cash</SelectItem>
                  <SelectItem value="bill">Bill/Invoice</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {expenseForm.type === 'petty-cash' && (
              <div>
                <Label>Petty Cash Fund</Label>
                <Select value={expenseForm.fundId} onValueChange={v => setExpenseForm({ ...expenseForm, fundId: v })}>
                  <SelectTrigger className="bg-white/5 border-white/10">
                    <SelectValue placeholder="Select fund" />
                  </SelectTrigger>
                  <SelectContent>
                    {funds.map((fund: any) => (
                      <SelectItem key={fund.id} value={fund.id}>{fund.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div>
              <Label>Category</Label>
              <Select value={expenseForm.categoryId} onValueChange={v => setExpenseForm({ ...expenseForm, categoryId: v })}>
                <SelectTrigger className="bg-white/5 border-white/10">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((cat: any) => (
                    <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Description *</Label>
              <Input value={expenseForm.description} onChange={e => setExpenseForm({ ...expenseForm, description: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Amount (₦) *</Label>
              <Input type="number" value={expenseForm.amount} onChange={e => setExpenseForm({ ...expenseForm, amount: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
          </div>
          </ScrollArea>
          <DialogFooter>
            <Button onClick={handleAddExpense} className="gradient-btn">Record Expense</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Add Bill Dialog */}
      <Dialog open={showBillDialog} onOpenChange={setShowBillDialog}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-w-lg max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>Add Bill/Invoice</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Invoice Number</Label>
                <Input value={billForm.invoiceNumber} onChange={e => setBillForm({ ...billForm, invoiceNumber: e.target.value })} className="bg-white/5 border-white/10" />
              </div>
              <div>
                <Label>Amount (₦) *</Label>
                <Input type="number" value={billForm.amount} onChange={e => setBillForm({ ...billForm, amount: e.target.value })} className="bg-white/5 border-white/10" />
              </div>
            </div>
            <div>
              <Label>Description *</Label>
              <Input value={billForm.description} onChange={e => setBillForm({ ...billForm, description: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Supplier</Label>
                <Select value={billForm.supplierId} onValueChange={v => setBillForm({ ...billForm, supplierId: v })}>
                  <SelectTrigger className="bg-white/5 border-white/10">
                    <SelectValue placeholder="Select supplier" />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliers.map((sup: any) => (
                      <SelectItem key={sup.id} value={sup.id}>{sup.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Category</Label>
                <Select value={billForm.categoryId} onValueChange={v => setBillForm({ ...billForm, categoryId: v })}>
                  <SelectTrigger className="bg-white/5 border-white/10">
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((cat: any) => (
                      <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Due Date</Label>
                <Input type="date" value={billForm.dueDate} onChange={e => setBillForm({ ...billForm, dueDate: e.target.value })} className="bg-white/5 border-white/10" />
              </div>
              <div>
                <Label>Attachment</Label>
                <div className="flex gap-2">
                  <Input 
                    type="file" 
                    id="billAttachment"
                    accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                    onChange={e => {
                      const file = e.target.files?.[0];
                      if (file) {
                        // Store file info for display
                        setBillForm({ ...billForm, attachmentPath: file.name });
                      }
                    }}
                    className="bg-white/5 border-white/10 hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => document.getElementById('billAttachment')?.click()}
                    className="border-white/10 flex-1"
                  >
                    <Upload className="w-4 h-4 mr-2" /> Choose File
                  </Button>
                </div>
                {billForm.attachmentPath && (
                  <p className="text-xs text-teal-400 mt-1 flex items-center gap-1">
                    <FileText className="w-3 h-3" /> {billForm.attachmentPath}
                  </p>
                )}
              </div>
            </div>
            <div>
              <Label>Notes</Label>
              <Input value={billForm.notes} onChange={e => setBillForm({ ...billForm, notes: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div className="flex items-center gap-4 pt-2 border-t border-white/10">
              <div className="flex items-center gap-2">
                <input type="checkbox" id="recurring" checked={billForm.isRecurring} onChange={e => setBillForm({ ...billForm, isRecurring: e.target.checked })} className="rounded" />
                <Label htmlFor="recurring" className="text-sm">Recurring Bill</Label>
              </div>
              {billForm.isRecurring && (
                <Select value={billForm.recurringFrequency} onValueChange={v => setBillForm({ ...billForm, recurringFrequency: v })}>
                  <SelectTrigger className="bg-white/5 border-white/10 w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="quarterly">Quarterly</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>
          </ScrollArea>
          <DialogFooter>
            <Button onClick={handleAddBill} className="gradient-btn">Add Bill</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Add Supplier Dialog */}
      <Dialog open={showSupplierDialog} onOpenChange={setShowSupplierDialog}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>Add Supplier</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
          <div className="space-y-4 py-4">
            <div>
              <Label>Supplier Name *</Label>
              <Input value={supplierForm.name} onChange={e => setSupplierForm({ ...supplierForm, name: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Contact Person</Label>
                <Input value={supplierForm.contactPerson} onChange={e => setSupplierForm({ ...supplierForm, contactPerson: e.target.value })} className="bg-white/5 border-white/10" />
              </div>
              <div>
                <Label>Phone</Label>
                <Input value={supplierForm.phone} onChange={e => setSupplierForm({ ...supplierForm, phone: e.target.value })} className="bg-white/5 border-white/10" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Email</Label>
                <Input type="email" value={supplierForm.email} onChange={e => setSupplierForm({ ...supplierForm, email: e.target.value })} className="bg-white/5 border-white/10" />
              </div>
              <div>
                <Label>Address</Label>
                <Input value={supplierForm.address} onChange={e => setSupplierForm({ ...supplierForm, address: e.target.value })} className="bg-white/5 border-white/10" />
              </div>
            </div>
          </div>
          </ScrollArea>
          <DialogFooter>
            <Button onClick={handleAddSupplier} className="gradient-btn">Add Supplier</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Create Fund Dialog */}
      <Dialog open={showFundDialog} onOpenChange={setShowFundDialog}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>Create Petty Cash Fund</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
          <div className="space-y-4 py-4">
            <div>
              <Label>Fund Name *</Label>
              <Input value={fundForm.name} onChange={e => setFundForm({ ...fundForm, name: e.target.value })} className="bg-white/5 border-white/10" placeholder="e.g., Main Office Float" />
            </div>
            <div>
              <Label>Initial Amount (₦)</Label>
              <Input type="number" value={fundForm.amount} onChange={e => setFundForm({ ...fundForm, amount: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
          </div>
          </ScrollArea>
          <DialogFooter>
            <Button onClick={handleCreateFund} className="gradient-btn">Create Fund</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Replenish Fund Dialog */}
      <Dialog open={showReplenishDialog} onOpenChange={setShowReplenishDialog}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>Replenish Petty Cash Fund</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
          <div className="space-y-4 py-4">
            <div className="p-4 bg-white/5 rounded-lg">
              <p className="text-sm text-gray-400">Fund</p>
              <p className="font-medium">{selectedFund?.name}</p>
              <p className="text-sm text-gray-400 mt-2">Current Balance</p>
              <p className="text-xl font-bold text-teal-400">{formatCurrency(selectedFund?.amount || 0)}</p>
            </div>
            <div>
              <Label>Replenishment Amount (₦) *</Label>
              <Input type="number" value={replenishAmount} onChange={e => setReplenishAmount(e.target.value)} className="bg-white/5 border-white/10" />
            </div>
          </div>
          </ScrollArea>
          <DialogFooter>
            <Button onClick={handleReplenishFund} className="gradient-btn">Replenish Fund</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Pay Bill Dialog */}
      <Dialog open={showPayDialog} onOpenChange={setShowPayDialog}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>Mark Bill as Paid</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
          <div className="space-y-4 py-4">
            <div className="p-4 bg-white/5 rounded-lg">
              <p className="text-sm text-gray-400">Description</p>
              <p className="font-medium">{selectedBill?.description}</p>
              <p className="text-sm text-gray-400 mt-2">Amount</p>
              <p className="text-xl font-bold text-red-400">{formatCurrency(selectedBill?.amount || 0)}</p>
            </div>
            <div>
              <Label>Payment Reference</Label>
              <Input value={paymentReference} onChange={e => setPaymentReference(e.target.value)} className="bg-white/5 border-white/10" placeholder="e.g., Transfer ref, Check number" />
            </div>
          </div>
          </ScrollArea>
          <DialogFooter>
            <Button onClick={handlePayBill} className="gradient-btn">Confirm Payment</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Supplier Detail Dialog */}
      <Dialog open={!!showSupplierDetail} onOpenChange={() => setShowSupplierDetail(null)}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-w-2xl max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>{showSupplierDetail?.name}</DialogTitle>
            <DialogDescription>Supplier Details & Payment History</DialogDescription>
          </DialogHeader>
          {showSupplierDetail && (
            <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
            <div className="space-y-4 py-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-3 bg-white/5 rounded-lg">
                  <p className="text-xs text-gray-400">Total Bills</p>
                  <p className="text-xl font-bold">{showSupplierDetail.stats?.totalBills || 0}</p>
                </div>
                <div className="p-3 bg-white/5 rounded-lg">
                  <p className="text-xs text-gray-400">Total Amount</p>
                  <p className="text-xl font-bold text-teal-400">{formatCurrency(showSupplierDetail.stats?.totalAmount || 0)}</p>
                </div>
                <div className="p-3 bg-white/5 rounded-lg">
                  <p className="text-xs text-gray-400">Paid</p>
                  <p className="text-xl font-bold text-green-400">{formatCurrency(showSupplierDetail.stats?.paidAmount || 0)}</p>
                </div>
                <div className="p-3 bg-white/5 rounded-lg">
                  <p className="text-xs text-gray-400">Outstanding</p>
                  <p className="text-xl font-bold text-yellow-400">{formatCurrency(showSupplierDetail.stats?.outstandingAmount || 0)}</p>
                </div>
              </div>
              
              <div className="space-y-2">
                <p className="text-sm font-medium">Contact Information</p>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  {showSupplierDetail.contactPerson && <p><span className="text-gray-400">Contact:</span> {showSupplierDetail.contactPerson}</p>}
                  {showSupplierDetail.phone && <p><span className="text-gray-400">Phone:</span> {showSupplierDetail.phone}</p>}
                  {showSupplierDetail.email && <p><span className="text-gray-400">Email:</span> {showSupplierDetail.email}</p>}
                  {showSupplierDetail.address && <p><span className="text-gray-400">Address:</span> {showSupplierDetail.address}</p>}
                </div>
              </div>
              
              <div>
                <p className="text-sm font-medium mb-2">Payment History</p>
                <ScrollArea className="h-48">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Description</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Due Date</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(showSupplierDetail.bills || []).map((bill: any) => (
                        <TableRow key={bill.id}>
                          <TableCell>{bill.description}</TableCell>
                          <TableCell className="text-red-400">{formatCurrency(bill.amount)}</TableCell>
                          <TableCell>{bill.dueDate ? format(new Date(bill.dueDate), 'dd MMM yyyy') : '-'}</TableCell>
                          <TableCell>
                            <Badge variant={bill.status === 'paid' ? 'default' : bill.status === 'overdue' ? 'destructive' : 'secondary'}>
                              {bill.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </div>
            </div>
            </ScrollArea>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Assets Module
function AssetsModule({ token }: { token: string }) {
  const [assets, setAssets] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAssetDialog, setShowAssetDialog] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const { toast } = useToast();
  
  const [assetForm, setAssetForm] = useState({
    assetCode: '',
    name: '',
    description: '',
    categoryId: '',
    purchasePrice: '',
    location: '',
    condition: 'good',
  });
  
  useEffect(() => {
    loadData();
  }, [token]);
  
  const loadData = async () => {
    setLoading(true);
    try {
      const result = await api('/assets', {}, token);
      setAssets(result.assets || []);
      setCategories(result.assetCategories || []);
    } catch (err) {
      console.error('Failed to load assets:', err);
    } finally {
      setLoading(false);
    }
  };
  
  const handleAddAsset = async () => {
    try {
      await api('/assets', {
        method: 'POST',
        body: JSON.stringify(assetForm),
      }, token);
      
      toast({ title: 'Success', description: 'Asset added successfully' });
      setShowAssetDialog(false);
      setAssetForm({ assetCode: '', name: '', description: '', categoryId: '', purchasePrice: '', location: '', condition: 'good' });
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to add asset' });
    }
  };
  
  // Filter assets based on search query
  const filteredAssets = assets.filter(asset => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      asset.assetCode?.toLowerCase().includes(query) ||
      asset.name?.toLowerCase().includes(query) ||
      asset.description?.toLowerCase().includes(query) ||
      asset.location?.toLowerCase().includes(query) ||
      asset.category?.name?.toLowerCase().includes(query) ||
      asset.status?.toLowerCase().includes(query)
    );
  });
  
  if (loading) {
    return <div className="flex items-center justify-center h-64"><div className="gradient-spinner" /></div>;
  }
  
  const totalValue = filteredAssets.reduce((sum, a) => sum + (a.currentValue || a.purchasePrice), 0);
  
  return (
    <div className="space-y-6 fade-in">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Asset Register</h1>
        <Button onClick={() => setShowAssetDialog(true)} className="gradient-btn">
          <Plus className="w-4 h-4 mr-2" /> Add Asset
        </Button>
      </div>
      
      {/* Search Bar */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
        <Input
          placeholder="Search assets by code, name, location, category..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="bg-[#141B2D] border-[#2A3548] pl-10"
        />
      </div>
      
      {/* Summary Card */}
      <Card className="bg-[#141B2D] border border-[#2A3548]">
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-400">Total Asset Value</p>
              <p className="text-3xl font-bold text-teal-400">{formatCurrency(totalValue)}</p>
            </div>
            <div className="text-right">
              <p className="text-sm text-gray-400">Total Assets</p>
              <p className="text-3xl font-bold">{assets.length}</p>
            </div>
          </div>
        </CardContent>
      </Card>
      
      {/* Assets Table */}
      <Card className="bg-[#141B2D] border border-[#2A3548]">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Asset Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Value</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredAssets.map((asset) => (
                <TableRow key={asset.id}>
                  <TableCell className="font-mono">{asset.assetCode}</TableCell>
                  <TableCell>{asset.name}</TableCell>
                  <TableCell>{asset.category?.name}</TableCell>
                  <TableCell>{asset.location || '-'}</TableCell>
                  <TableCell className="text-teal-400">{formatCurrency(asset.currentValue || asset.purchasePrice)}</TableCell>
                  <TableCell>
                    <Badge variant={asset.status === 'active' ? 'default' : 'secondary'}>
                      {asset.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
              {filteredAssets.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-gray-400 py-8">
                    {searchQuery ? 'No assets match your search.' : 'No assets registered. Add your first asset to get started.'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      
      {/* Add Asset Dialog */}
      <Dialog open={showAssetDialog} onOpenChange={setShowAssetDialog}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>Add Asset</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[calc(90vh-180px)] px-1">
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Asset Code</Label>
                <Input value={assetForm.assetCode} onChange={e => setAssetForm({ ...assetForm, assetCode: e.target.value })} className="bg-white/5 border-white/10" placeholder="Auto-generated if empty" />
              </div>
              <div>
                <Label>Asset Name *</Label>
                <Input value={assetForm.name} onChange={e => setAssetForm({ ...assetForm, name: e.target.value })} className="bg-white/5 border-white/10" />
              </div>
            </div>
            <div>
              <Label>Description</Label>
              <Input value={assetForm.description} onChange={e => setAssetForm({ ...assetForm, description: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Category</Label>
              <Select value={assetForm.categoryId} onValueChange={v => setAssetForm({ ...assetForm, categoryId: v })}>
                <SelectTrigger className="bg-white/5 border-white/10">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((cat: any) => (
                    <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Purchase Price (₦)</Label>
                <Input type="number" value={assetForm.purchasePrice} onChange={e => setAssetForm({ ...assetForm, purchasePrice: e.target.value })} className="bg-white/5 border-white/10" />
              </div>
              <div>
                <Label>Location</Label>
                <Input value={assetForm.location} onChange={e => setAssetForm({ ...assetForm, location: e.target.value })} className="bg-white/5 border-white/10" />
              </div>
            </div>
            <div>
              <Label>Condition</Label>
              <Select value={assetForm.condition} onValueChange={v => setAssetForm({ ...assetForm, condition: v })}>
                <SelectTrigger className="bg-white/5 border-white/10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="excellent">Excellent</SelectItem>
                  <SelectItem value="good">Good</SelectItem>
                  <SelectItem value="fair">Fair</SelectItem>
                  <SelectItem value="poor">Poor</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          </ScrollArea>
          <DialogFooter>
            <Button onClick={handleAddAsset} className="gradient-btn">Add Asset</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Reports Module
function ReportsModule({ token }: { token: string }) {
  const { schoolSettings } = useApp();
  const [reportType, setReportType] = useState('collections');
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'termly' | 'yearly'>('monthly');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(false);
  const [reportData, setReportData] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [sales, setSales] = useState<any[]>([]);
  const [pettyCashExpenses, setPettyCashExpenses] = useState<any[]>([]);
  const [bills, setBills] = useState<any[]>([]);
  const [salaryPayments, setSalaryPayments] = useState<any[]>([]);
  const { toast } = useToast();
  
  // Set default dates based on period
  useEffect(() => {
    const today = new Date();
    let start = new Date();
    
    switch (period) {
      case 'daily':
        start = today;
        break;
      case 'weekly':
        start = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'monthly':
        start = new Date(today.getFullYear(), today.getMonth(), 1);
        break;
      case 'termly':
        start = new Date(today.getFullYear(), 0, 1); // Start of year
        break;
      case 'yearly':
        start = new Date(today.getFullYear(), 0, 1); // Start of year
        break;
    }
    
    setStartDate(format(start, 'yyyy-MM-dd'));
    setEndDate(format(today, 'yyyy-MM-dd'));
  }, [period]);
  
  // Load all data
  useEffect(() => {
    loadAllData();
  }, [token]);
  
  const loadAllData = async () => {
    try {
      // Load ALL data without pagination limits for accurate reports
      const [studentsRes, transactionsRes, salesRes, pettyCashRes, billsRes, salaryRes] = await Promise.allSettled([
        api('/students?limit=9999', {}, token).catch(e => ({ students: [], error: e })),
        api('/transactions?limit=9999', {}, token).catch(e => ({ transactions: [], error: e })),
        api('/sales?limit=9999', {}, token).catch(e => ({ sales: [], error: e })),
        api('/expenses?type=petty-cash&limit=9999', {}, token).catch(e => ({ pettyCash: [], error: e })),
        api('/expenses?type=bills&limit=9999', {}, token).catch(e => ({ bills: [], error: e })),
        api('/salary?limit=9999', {}, token).catch(e => ({ payments: [], error: e })),
      ]);
      
      // Extract data safely
      const studentsData = studentsRes.status === 'fulfilled' ? studentsRes.value : { students: [] };
      const transactionsData = transactionsRes.status === 'fulfilled' ? transactionsRes.value : { transactions: [] };
      const salesData = salesRes.status === 'fulfilled' ? salesRes.value : { sales: [] };
      const pettyCashData = pettyCashRes.status === 'fulfilled' ? pettyCashRes.value : { pettyCash: [] };
      const billsData = billsRes.status === 'fulfilled' ? billsRes.value : { bills: [] };
      const salaryData = salaryRes.status === 'fulfilled' ? salaryRes.value : { payments: [] };
      
      setStudents(studentsData.students || []);
      setTransactions(transactionsData.transactions || []);
      setSales(salesData.sales || []);
      setPettyCashExpenses(pettyCashData.pettyCash || []);
      setBills(billsData.bills || []);
      setSalaryPayments(salaryData.payments || []);
    } catch (err) {
      console.error('Failed to load report data:', err);
    }
  };
  
  const generateReport = async () => {
    setLoading(true);
    try {
      const start = new Date(startDate);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      
      let data: any = {
        period: { start: startDate, end: endDate, type: period },
        generatedAt: new Date().toISOString(),
        schoolName: schoolSettings?.name || 'School',
      };
      
      // Filter data by date range
      const filteredTransactions = transactions.filter((t: any) => {
        const date = new Date(t.createdAt);
        return date >= start && date <= end && t.status === 'completed';
      });
      
      const filteredSales = sales.filter((s: any) => {
        const date = new Date(s.createdAt);
        return date >= start && date <= end;
      });
      
      // Filter petty cash expenses by expenseDate (only include approved/reconciled expenses)
      const filteredPettyCash = pettyCashExpenses.filter((e: any) => {
        // Only include approved expenses (not pending or rejected)
        if (e.status === 'pending' || e.status === 'rejected') return false;
        const date = new Date(e.expenseDate || e.createdAt);
        return date >= start && date <= end;
      });
      
      // Filter paid bills by paidDate (only include paid bills)
      const filteredBills = bills.filter((b: any) => {
        if (b.status !== 'paid' || !b.paidDate) return false;
        const date = new Date(b.paidDate);
        return date >= start && date <= end;
      });
      
      // Filter salary payments - include items from both PAID and PROCESSED salary payments
      // Use paidAt for paid records, processedAt/createdAt for processed records
      const filteredSalaryPayments = salaryPayments
        .filter((p: any) => p.status === 'paid' || p.status === 'processed')
        .flatMap((p: any) => 
          (p.items || []).map((item: any) => ({
            ...item,
            paymentDate: p.paidAt || p.processedAt || p.createdAt,
            paymentMonth: p.paymentMonth,
            paymentYear: p.paymentYear,
            paymentStatus: p.status,
          }))
        ).filter((p: any) => {
          const date = new Date(p.paymentDate);
          return date >= start && date <= end;
        });
      
      // Combine all expenses
      const allExpenses = [
        ...filteredPettyCash.map((e: any) => ({
          ...e,
          expenseType: 'Petty Cash',
          date: e.expenseDate || e.createdAt,
        })),
        ...filteredBills.map((b: any) => ({
          ...b,
          expenseType: 'Bill Payment',
          date: b.paidDate,
          description: b.description || b.invoiceNumber || 'Bill Payment',
        })),
        ...filteredSalaryPayments.map((p: any) => ({
          ...p,
          expenseType: 'Salary Payment',
          date: p.paymentDate,
          description: `Salary - ${p.staff?.firstName || ''} ${p.staff?.lastName || ''}`,
          category: { name: 'Salary' },
          amount: p.netSalary || p.grossSalary || 0,
        })),
      ];
      
      switch (reportType) {
        case 'collections':
          // Calculate totals from completed transactions only
          const completedTransactions = filteredTransactions.filter((t: any) => t.status === 'completed');
          const totalCollections = completedTransactions.reduce((sum: number, t: any) => sum + (t.amount || 0), 0);
          
          // Group by payment type
          const byPaymentType: Record<string, number> = {};
          completedTransactions.forEach((t: any) => {
            const typeName = t.paymentType?.name || 'Other';
            byPaymentType[typeName] = (byPaymentType[typeName] || 0) + (t.amount || 0);
          });
          
          // Group by payment method
          const byPaymentMethod: Record<string, number> = {};
          completedTransactions.forEach((t: any) => {
            byPaymentMethod[t.paymentMethod] = (byPaymentMethod[t.paymentMethod] || 0) + (t.amount || 0);
          });
          
          data.collections = {
            total: totalCollections,
            count: completedTransactions.length,
            byPaymentType,
            byPaymentMethod,
            transactions: completedTransactions,
          };
          break;
          
        case 'students':
          // Use actual student data with fee calculations from the API
          // Students already come with totalPaid, expectedFees, feeBalance calculated
          let totalExpectedFees = 0;
          let totalPaidFees = 0;
          let totalOutstanding = 0;
          
          const studentFeeStatus = students.map((s: any) => {
            // Calculate payments within the date range for this student
            const studentPayments = filteredTransactions
              .filter((t: any) => t.studentId === s.id)
              .reduce((sum: number, t: any) => sum + (t.amount || 0), 0);
            
            // Use expectedFees from student data (calculated from fee structures)
            const expectedFees = s.expectedFees || 0;
            const totalStudentPaid = s.totalPaid || 0;
            const balance = s.feeBalance || (expectedFees - totalStudentPaid);
            
            totalExpectedFees += expectedFees;
            totalPaidFees += totalStudentPaid;
            totalOutstanding += balance > 0 ? balance : 0;
            
            return {
              ...s,
              paymentsInPeriod: studentPayments,
              feeBalance: balance,
            };
          });
          
          // Get students with outstanding balances (debtors)
          const debtors = studentFeeStatus.filter((s: any) => s.feeBalance > 0);
          
          data.students = {
            total: students.length,
            active: students.filter((s: any) => s.isActive).length,
            totalExpectedFees,
            totalPaid: totalPaidFees,
            totalOutstanding,
            debtors,
            studentFeeStatus,
          };
          break;
          
        case 'sales':
          // Calculate sales totals
          const totalRevenue = filteredSales.reduce((sum: number, s: any) => sum + (s.finalAmount || 0), 0);
          const totalDiscount = filteredSales.reduce((sum: number, s: any) => sum + (s.discount || 0), 0);
          
          // Group sales by payment method
          const salesByMethod: Record<string, { count: number; total: number }> = {};
          filteredSales.forEach((s: any) => {
            if (!salesByMethod[s.paymentMethod]) {
              salesByMethod[s.paymentMethod] = { count: 0, total: 0 };
            }
            salesByMethod[s.paymentMethod].count++;
            salesByMethod[s.paymentMethod].total += s.finalAmount || 0;
          });
          
          data.sales = {
            totalRevenue,
            totalDiscount,
            count: filteredSales.length,
            byPaymentMethod: salesByMethod,
            items: filteredSales,
          };
          break;
          
        case 'salary':
          const totalGrossSalary = filteredSalaryPayments.reduce((sum: number, p: any) => sum + (p.grossSalary || 0), 0);
          const totalNetSalary = filteredSalaryPayments.reduce((sum: number, p: any) => sum + (p.netSalary || p.grossSalary || 0), 0);
          const totalDeductions = totalGrossSalary - totalNetSalary;
          
          data.salary = {
            totalGross: totalGrossSalary,
            totalNet: totalNetSalary,
            totalDeductions,
            count: filteredSalaryPayments.length,
            items: filteredSalaryPayments,
          };
          break;
          
        case 'expenses':
          const pettyCashTotal = filteredPettyCash.reduce((sum: number, e: any) => sum + (e.amount || 0), 0);
          const billsTotal = filteredBills.reduce((sum: number, b: any) => sum + (b.amount || 0), 0);
          const salaryTotal = filteredSalaryPayments.reduce((sum: number, p: any) => sum + (p.netSalary || p.grossSalary || 0), 0);
          
          data.expenses = {
            total: pettyCashTotal + billsTotal + salaryTotal,
            count: allExpenses.length,
            pettyCashTotal,
            billsTotal,
            salaryTotal,
            items: allExpenses,
            pettyCash: filteredPettyCash,
            bills: filteredBills,
            salaryPayments: filteredSalaryPayments,
          };
          break;
      }
      
      setReportData(data);
      toast({ title: 'Success', description: 'Report generated successfully' });
    } catch (err) {
      console.error('Report generation error:', err);
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to generate report' });
    } finally {
      setLoading(false);
    }
  };
  
  const exportToPDF = () => {
    if (!reportData) {
      toast({ variant: 'destructive', title: 'Error', description: 'No report data to export' });
      return;
    }
    
    try {
      // Create a printable report
      const printWindow = window.open('', '_blank');
      
      if (!printWindow) {
        toast({ variant: 'destructive', title: 'Popup Blocked', description: 'Please allow popups for this site to print reports' });
        return;
      }
      
      const periodLabel = period.charAt(0).toUpperCase() + period.slice(1);
      const reportLabel = reportType.charAt(0).toUpperCase() + reportType.slice(1);
      
      // Helper function to safely format dates
      const safeFormatDate = (dateValue: any) => {
        try {
          if (!dateValue) return '-';
          const date = new Date(dateValue);
          if (isNaN(date.getTime())) return '-';
          return format(date, 'dd MMM yyyy');
        } catch {
          return '-';
        }
      };
      
      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>${reportLabel} Report - ${schoolSettings?.name || 'School'}</title>
          <style>
            * { margin: 0; padding: 0; box-sizing: border-box; }
            body { font-family: Arial, sans-serif; padding: 20px; color: #000; }
            .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 20px; }
            .logo { max-width: 80px; max-height: 80px; margin: 0 auto 10px auto; display: block; }
            .school-name { font-size: 24px; font-weight: bold; }
            .school-motto { font-size: 12px; color: #666; font-style: italic; margin-top: 5px; }
            .report-title { font-size: 18px; margin-top: 10px; }
            .period { color: #666; margin-top: 5px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
            th { background: #f5f5f5; font-weight: bold; }
            .summary { margin-top: 20px; padding: 15px; background: #f9f9f9; border-radius: 5px; }
            .summary h3 { margin-bottom: 10px; }
            .summary-row { display: flex; justify-content: space-between; margin: 5px 0; }
            .footer { margin-top: 30px; text-align: center; color: #666; font-size: 12px; }
            @media print { body { padding: 0; } }
          </style>
        </head>
        <body>
          <div class="header">
            ${schoolSettings?.logo ? `<img src="${schoolSettings.logo}" alt="School Logo" class="logo" />` : ''}
            <div class="school-name">${reportData.schoolName}</div>
            ${schoolSettings?.motto ? `<div class="school-motto">${schoolSettings.motto}</div>` : ''}
            ${schoolSettings?.address ? `<div class="period">${schoolSettings.address}</div>` : ''}
            <div class="report-title">${reportLabel} Report (${periodLabel})</div>
            <div class="period">Period: ${startDate} to ${endDate}</div>
            <div class="period">Generated: ${format(new Date(), 'dd MMM yyyy HH:mm')}</div>
          </div>
          
          ${reportData.collections ? `
            <div class="summary">
              <h3>Summary</h3>
              <div class="summary-row"><span>Total Collections:</span><span>₦${reportData.collections.total.toLocaleString()}</span></div>
              <div class="summary-row"><span>Number of Transactions:</span><span>${reportData.collections.count}</span></div>
            </div>
            <table>
              <thead>
                <tr><th>Date</th><th>Student</th><th>Type</th><th>Method</th><th>Amount</th></tr>
              </thead>
              <tbody>
                ${(reportData.collections.transactions || []).slice(0, 50).map((t: any) => `
                  <tr>
                    <td>${safeFormatDate(t.createdAt)}</td>
                    <td>${t.student?.firstName || ''} ${t.student?.lastName || ''}</td>
                    <td>${t.paymentType?.name || '-'}</td>
                    <td>${t.paymentMethod || '-'}</td>
                    <td>₦${(t.amount || 0).toLocaleString()}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          ` : ''}
          
          ${reportData.students ? `
            <div class="summary">
              <h3>Summary</h3>
              <div class="summary-row"><span>Total Students:</span><span>${reportData.students.total}</span></div>
              <div class="summary-row"><span>Active Students:</span><span>${reportData.students.active}</span></div>
              <div class="summary-row"><span>Expected Fees:</span><span>₦${(reportData.students.totalExpectedFees || 0).toLocaleString()}</span></div>
              <div class="summary-row"><span>Total Collected:</span><span>₦${(reportData.students.totalPaid || 0).toLocaleString()}</span></div>
              <div class="summary-row"><span>Outstanding Balance:</span><span>₦${(reportData.students.totalOutstanding || 0).toLocaleString()}</span></div>
            </div>
            <h4>Students with Outstanding Balances</h4>
            <table>
              <thead>
                <tr><th>Student ID</th><th>Name</th><th>Class</th><th>Total Paid</th><th>Balance</th></tr>
              </thead>
              <tbody>
                ${(reportData.students.debtors || []).slice(0, 50).map((s: any) => `
                  <tr>
                    <td>${s.studentId || '-'}</td>
                    <td>${s.firstName || ''} ${s.lastName || ''}</td>
                    <td>${s.class?.name || '-'}</td>
                    <td>₦${(s.totalPaid || 0).toLocaleString()}</td>
                    <td>₦${(s.feeBalance || 0).toLocaleString()}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          ` : ''}
          
          ${reportData.sales ? `
            <div class="summary">
              <h3>Summary</h3>
              <div class="summary-row"><span>Total Revenue:</span><span>₦${(reportData.sales.totalRevenue || 0).toLocaleString()}</span></div>
              <div class="summary-row"><span>Total Discount:</span><span>₦${(reportData.sales.totalDiscount || 0).toLocaleString()}</span></div>
              <div class="summary-row"><span>Number of Sales:</span><span>${reportData.sales.count || 0}</span></div>
            </div>
            <table>
              <thead>
                <tr><th>Date</th><th>Receipt No</th><th>Customer</th><th>Method</th><th>Amount</th></tr>
              </thead>
              <tbody>
                ${(reportData.sales.items || []).slice(0, 50).map((s: any) => `
                  <tr>
                    <td>${safeFormatDate(s.createdAt)}</td>
                    <td>${s.receiptNumber || '-'}</td>
                    <td>${s.customerName || s.student?.firstName || '-'}</td>
                    <td>${s.paymentMethod || '-'}</td>
                    <td>₦${(s.finalAmount || 0).toLocaleString()}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          ` : ''}
          
          ${reportData.salary ? `
            <div class="summary">
              <h3>Summary</h3>
              <div class="summary-row"><span>Gross Salary:</span><span>₦${(reportData.salary.totalGross || 0).toLocaleString()}</span></div>
              <div class="summary-row"><span>Total Deductions:</span><span>₦${(reportData.salary.totalDeductions || 0).toLocaleString()}</span></div>
              <div class="summary-row"><span>Net Salary:</span><span>₦${(reportData.salary.totalNet || 0).toLocaleString()}</span></div>
              <div class="summary-row"><span>Number of Records:</span><span>${reportData.salary.count || 0}</span></div>
            </div>
            <table>
              <thead>
                <tr><th>Period</th><th>Staff</th><th>Gross</th><th>Deductions</th><th>Net</th><th>Status</th></tr>
              </thead>
              <tbody>
                ${(reportData.salary.items || []).slice(0, 50).map((p: any) => `
                  <tr>
                    <td>${p.paymentMonth && p.paymentYear ? `${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][p.paymentMonth - 1]} ${p.paymentYear}` : safeFormatDate(p.paymentDate || p.createdAt)}</td>
                    <td>${p.staff?.firstName || ''} ${p.staff?.lastName || ''}</td>
                    <td>₦${(p.grossSalary || 0).toLocaleString()}</td>
                    <td>₦${((p.grossSalary || 0) - (p.netSalary || p.grossSalary || 0)).toLocaleString()}</td>
                    <td>₦${(p.netSalary || p.grossSalary || 0).toLocaleString()}</td>
                    <td>${p.paymentStatus || 'processed'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          ` : ''}
          
          ${reportData.expenses ? `
            <div class="summary">
              <h3>Summary</h3>
              <div class="summary-row"><span>Total Expenses:</span><span>₦${reportData.expenses.total.toLocaleString()}</span></div>
              <div class="summary-row"><span>Petty Cash:</span><span>₦${(reportData.expenses.pettyCashTotal || 0).toLocaleString()}</span></div>
              <div class="summary-row"><span>Bills Paid:</span><span>₦${(reportData.expenses.billsTotal || 0).toLocaleString()}</span></div>
              <div class="summary-row"><span>Salary Payments:</span><span>₦${(reportData.expenses.salaryTotal || 0).toLocaleString()}</span></div>
              <div class="summary-row"><span>Number of Items:</span><span>${reportData.expenses.count}</span></div>
            </div>
            <table>
              <thead>
                <tr><th>Date</th><th>Description</th><th>Type</th><th>Category</th><th>Amount</th></tr>
              </thead>
              <tbody>
                ${(reportData.expenses.items || []).slice(0, 50).map((e: any) => `
                  <tr>
                    <td>${safeFormatDate(e.date || e.expenseDate || e.createdAt)}</td>
                    <td>${e.description || '-'}</td>
                    <td>${e.expenseType || '-'}</td>
                    <td>${e.category?.name || '-'}</td>
                    <td>₦${(e.amount || 0).toLocaleString()}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          ` : ''}
          
          <div class="footer">
            <p>Generated by BursarMate Cloud</p>
            <p>This is a computer generated report</p>
          </div>
        </body>
        </html>
      `);
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => {
        printWindow.print();
      }, 250);
    } catch (error) {
      console.error('PDF export error:', error);
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to generate PDF. Please try again.' });
    }
  };
  
  const exportToExcel = () => {
    if (!reportData) return;
    
    // Create CSV content for Excel
    let csvContent = 'data:text/csv;charset=utf-8,';
    
    // Header
    csvContent += `${reportData.schoolName}\n`;
    csvContent += `${reportType.toUpperCase()} REPORT (${period.toUpperCase()})\n`;
    csvContent += `Period: ${startDate} to ${endDate}\n`;
    csvContent += `Generated: ${format(new Date(), 'dd MMM yyyy HH:mm')}\n\n`;
    
    // Data based on report type
    if (reportData.collections?.transactions) {
      csvContent += 'Date,Student,Payment Type,Method,Amount\n';
      reportData.collections.transactions.forEach((t: any) => {
        csvContent += `"${format(new Date(t.createdAt), 'dd MMM yyyy')}","${t.student?.firstName || ''} ${t.student?.lastName || ''}","${t.paymentType?.name || ''}","${t.paymentMethod}",${t.amount || 0}\n`;
      });
    }
    
    if (reportData.students?.debtors) {
      csvContent += 'Student ID,Name,Class,Total Paid,Balance\n';
      reportData.students.debtors.forEach((s: any) => {
        csvContent += `"${s.studentId}","${s.firstName} ${s.lastName}","${s.class?.name || ''}",${s.totalPaid || 0},${s.feeBalance || 0}\n`;
      });
    }
    
    if (reportData.sales?.items) {
      csvContent += 'Date,Receipt No,Customer,Method,Amount\n';
      reportData.sales.items.forEach((s: any) => {
        csvContent += `"${format(new Date(s.createdAt), 'dd MMM yyyy')}","${s.receiptNumber}","${s.customerName || ''}","${s.paymentMethod}",${s.finalAmount || 0}\n`;
      });
    }
    
    if (reportData.salary?.items) {
      csvContent += 'Period,Staff,Gross Salary,Deductions,Net Salary,Status\n';
      reportData.salary.items.forEach((p: any) => {
        const period = p.paymentMonth && p.paymentYear 
          ? `${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][p.paymentMonth - 1]} ${p.paymentYear}`
          : format(new Date(p.paymentDate || p.createdAt), 'dd MMM yyyy');
        csvContent += `"${period}","${p.staff?.firstName || ''} ${p.staff?.lastName || ''}",${p.grossSalary || 0},${(p.grossSalary || 0) - (p.netSalary || p.grossSalary || 0)},${p.netSalary || p.grossSalary || 0},"${p.paymentStatus || 'processed'}"\n`;
      });
    }
    
    if (reportData.expenses?.items) {
      csvContent += 'Date,Description,Type,Category,Amount\n';
      reportData.expenses.items.forEach((e: any) => {
        csvContent += `"${format(new Date(e.date || e.expenseDate || e.createdAt), 'dd MMM yyyy')}","${e.description || ''}","${e.expenseType || ''}","${e.category?.name || ''}",${e.amount || 0}\n`;
      });
    }
    
    // Download
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `${reportType}_report_${startDate}_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast({ title: 'Success', description: 'Excel file downloaded' });
  };
  
  const reportTypes = [
    { id: 'collections', label: 'Collections', icon: DollarSign, color: 'text-teal-400' },
    { id: 'students', label: 'Fee Status', icon: GraduationCap, color: 'text-purple-400' },
    { id: 'sales', label: 'Bookshop', icon: BookOpen, color: 'text-blue-400' },
    { id: 'salary', label: 'Salary', icon: Users, color: 'text-green-400' },
    { id: 'expenses', label: 'Expenses', icon: Receipt, color: 'text-red-400' },
  ];
  
  const periods = [
    { id: 'daily', label: 'Daily' },
    { id: 'weekly', label: 'Weekly' },
    { id: 'monthly', label: 'Monthly' },
    { id: 'termly', label: 'Termly' },
    { id: 'yearly', label: 'Yearly' },
  ];
  
  return (
    <div className="space-y-6 fade-in">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Reports</h1>
        {reportData && (
          <div className="flex gap-2">
            <Button onClick={exportToPDF} variant="outline" size="sm" className="border-white/10">
              <Printer className="w-4 h-4 mr-2" /> Print PDF
            </Button>
            <Button onClick={exportToExcel} variant="outline" size="sm" className="border-white/10">
              <FileSpreadsheet className="w-4 h-4 mr-2" /> Export Excel
            </Button>
          </div>
        )}
      </div>
      
      {/* Period Selection */}
      <div className="flex flex-wrap gap-2">
        {periods.map((p) => (
          <Button
            key={p.id}
            onClick={() => setPeriod(p.id as typeof period)}
            variant={period === p.id ? 'default' : 'outline'}
            size="sm"
            className={period === p.id ? 'gradient-btn' : 'border-white/10'}
          >
            {p.label}
          </Button>
        ))}
      </div>
      
      {/* Report Type Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {reportTypes.map((type) => (
          <Card
            key={type.id}
            className={`bg-[#141B2D] border cursor-pointer transition-all ${
              reportType === type.id ? 'border-teal-500' : 'border-[#2A3548] hover:border-teal-500/30'
            }`}
            onClick={() => setReportType(type.id)}
          >
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <type.icon className={`w-8 h-8 ${type.color}`} />
                <div>
                  <p className="font-semibold">{type.label}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      
      {/* Date Range & Generate */}
      <Card className="bg-[#141B2D] border border-[#2A3548]">
        <CardContent className="p-4">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <Label className="text-gray-400 text-sm">Start Date</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-[#1E293B] border-[#2A3548] w-40"
              />
            </div>
            <div>
              <Label className="text-gray-400 text-sm">End Date</Label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-[#1E293B] border-[#2A3548] w-40"
              />
            </div>
            <Button onClick={generateReport} disabled={loading} className="gradient-btn">
              {loading ? <Loader2 className="animate-spin mr-2" /> : <BarChart3 className="w-4 h-4 mr-2" />}
              Generate Report
            </Button>
          </div>
        </CardContent>
      </Card>
      
      {/* Report Results */}
      {reportData && (
        <Card className="bg-[#141B2D] border border-[#2A3548]">
          <CardHeader>
            <CardTitle className="text-lg capitalize">{reportType} Report</CardTitle>
            <CardDescription>
              {period.charAt(0).toUpperCase() + period.slice(1)} report from {startDate} to {endDate}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* Collections Summary */}
            {reportData.collections && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm">Total Collections</p>
                    <p className="text-2xl font-bold text-teal-400">{formatCurrency(reportData.collections.total)}</p>
                  </div>
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm">Transactions</p>
                    <p className="text-2xl font-bold">{reportData.collections.count}</p>
                  </div>
                </div>
                
                {/* Payment Type Breakdown */}
                {reportData.collections.byPaymentType && Object.keys(reportData.collections.byPaymentType).length > 0 && (
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm mb-2">Collections by Payment Type</p>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      {Object.entries(reportData.collections.byPaymentType).map(([type, amount]) => (
                        <div key={type} className="flex justify-between items-center bg-[#0F172A] p-2 rounded">
                          <span className="text-sm">{type}</span>
                          <span className="font-semibold text-teal-400">{formatCurrency(amount as number)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                
                {/* Payment Method Breakdown */}
                {reportData.collections.byPaymentMethod && Object.keys(reportData.collections.byPaymentMethod).length > 0 && (
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm mb-2">Collections by Payment Method</p>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      {Object.entries(reportData.collections.byPaymentMethod).map(([method, amount]) => (
                        <div key={method} className="flex justify-between items-center bg-[#0F172A] p-2 rounded">
                          <span className="text-sm capitalize">{method}</span>
                          <span className="font-semibold text-blue-400">{formatCurrency(amount as number)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                
                {reportData.collections.transactions.length > 0 && (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Student</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Method</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {reportData.collections.transactions.slice(0, 10).map((t: any) => (
                        <TableRow key={t.id}>
                          <TableCell>{format(new Date(t.createdAt), 'dd MMM yyyy')}</TableCell>
                          <TableCell>{t.student?.firstName} {t.student?.lastName}</TableCell>
                          <TableCell>{t.paymentType?.name || '-'}</TableCell>
                          <TableCell className="capitalize">{t.paymentMethod}</TableCell>
                          <TableCell className="text-right text-teal-400">{formatCurrency(t.amount)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
            )}
            
            {/* Students Summary */}
            {reportData.students && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm">Total Students</p>
                    <p className="text-2xl font-bold">{reportData.students.total}</p>
                  </div>
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm">Expected Fees</p>
                    <p className="text-2xl font-bold">{formatCurrency(reportData.students.totalExpectedFees)}</p>
                  </div>
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm">Total Collected</p>
                    <p className="text-2xl font-bold text-teal-400">{formatCurrency(reportData.students.totalPaid)}</p>
                  </div>
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm">Outstanding</p>
                    <p className="text-2xl font-bold text-red-400">{formatCurrency(reportData.students.totalOutstanding)}</p>
                  </div>
                </div>
                {reportData.students.debtors.length > 0 && (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Student ID</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Class</TableHead>
                        <TableHead>Total Paid</TableHead>
                        <TableHead className="text-right">Balance</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {reportData.students.debtors.slice(0, 10).map((s: any) => (
                        <TableRow key={s.id}>
                          <TableCell>{s.studentId}</TableCell>
                          <TableCell>{s.firstName} {s.lastName}</TableCell>
                          <TableCell>{s.class?.name || '-'}</TableCell>
                          <TableCell>{formatCurrency(s.totalPaid || 0)}</TableCell>
                          <TableCell className="text-right text-red-400">{formatCurrency(s.feeBalance)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
            )}
            
            {/* Sales Summary */}
            {reportData.sales && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm">Total Revenue</p>
                    <p className="text-2xl font-bold text-teal-400">{formatCurrency(reportData.sales.totalRevenue)}</p>
                  </div>
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm">Total Discount</p>
                    <p className="text-2xl font-bold text-orange-400">{formatCurrency(reportData.sales.totalDiscount)}</p>
                  </div>
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm">Sales Count</p>
                    <p className="text-2xl font-bold">{reportData.sales.count}</p>
                  </div>
                </div>
                {reportData.sales.items.length > 0 && (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Receipt No</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead>Method</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {reportData.sales.items.slice(0, 10).map((s: any) => (
                        <TableRow key={s.id}>
                          <TableCell>{format(new Date(s.createdAt), 'dd MMM yyyy')}</TableCell>
                          <TableCell>{s.receiptNumber}</TableCell>
                          <TableCell>{s.customerName || s.student?.firstName || '-'}</TableCell>
                          <TableCell>{s.paymentMethod}</TableCell>
                          <TableCell className="text-right text-teal-400">{formatCurrency(s.finalAmount)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
            )}
            
            {/* Salary Summary */}
            {reportData.salary && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm">Gross Salary</p>
                    <p className="text-2xl font-bold text-blue-400">{formatCurrency(reportData.salary.totalGross)}</p>
                  </div>
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm">Total Deductions</p>
                    <p className="text-2xl font-bold text-red-400">{formatCurrency(reportData.salary.totalDeductions)}</p>
                  </div>
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm">Net Salary</p>
                    <p className="text-2xl font-bold text-green-400">{formatCurrency(reportData.salary.totalNet)}</p>
                  </div>
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm">Payments Count</p>
                    <p className="text-2xl font-bold">{reportData.salary.count}</p>
                  </div>
                </div>
                {reportData.salary.items.length > 0 && (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Period</TableHead>
                        <TableHead>Staff</TableHead>
                        <TableHead>Gross Salary</TableHead>
                        <TableHead>Deductions</TableHead>
                        <TableHead className="text-right">Net Salary</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {reportData.salary.items.slice(0, 10).map((p: any, i: number) => (
                        <TableRow key={p.id || i}>
                          <TableCell>
                            {p.paymentMonth && p.paymentYear 
                              ? `${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][p.paymentMonth - 1]} ${p.paymentYear}`
                              : (p.paymentDate ? format(new Date(p.paymentDate), 'dd MMM yyyy') : '-')}
                          </TableCell>
                          <TableCell>{p.staff?.firstName || ''} {p.staff?.lastName || ''}</TableCell>
                          <TableCell>{formatCurrency(p.grossSalary || 0)}</TableCell>
                          <TableCell className="text-red-400">{formatCurrency((p.grossSalary || 0) - (p.netSalary || p.grossSalary || 0))}</TableCell>
                          <TableCell className="text-right text-green-400">{formatCurrency(p.netSalary || p.grossSalary || 0)}</TableCell>
                          <TableCell>
                            <Badge variant={p.paymentStatus === 'paid' ? 'default' : 'secondary'}>
                              {p.paymentStatus || 'processed'}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
            )}
            
            {/* Expenses Summary */}
            {reportData.expenses && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm">Total Expenses</p>
                    <p className="text-2xl font-bold text-red-400">{formatCurrency(reportData.expenses.total)}</p>
                  </div>
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm">Petty Cash</p>
                    <p className="text-2xl font-bold text-orange-400">{formatCurrency(reportData.expenses.pettyCashTotal || 0)}</p>
                  </div>
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm">Bills Paid</p>
                    <p className="text-2xl font-bold text-yellow-400">{formatCurrency(reportData.expenses.billsTotal || 0)}</p>
                  </div>
                  <div className="bg-[#1A2634] p-4 rounded-lg">
                    <p className="text-gray-400 text-sm">Salary Payments</p>
                    <p className="text-2xl font-bold text-purple-400">{formatCurrency(reportData.expenses.salaryTotal || 0)}</p>
                  </div>
                </div>
                
                {reportData.expenses.items.length > 0 && (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {reportData.expenses.items.slice(0, 15).map((e: any, i: number) => (
                        <TableRow key={e.id || i}>
                          <TableCell>{format(new Date(e.date), 'dd MMM yyyy')}</TableCell>
                          <TableCell>{e.description || '-'}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className={
                              e.expenseType === 'Petty Cash' ? 'border-orange-400 text-orange-400' :
                              e.expenseType === 'Bill Payment' ? 'border-yellow-400 text-yellow-400' :
                              'border-purple-400 text-purple-400'
                            }>
                              {e.expenseType}
                            </Badge>
                          </TableCell>
                          <TableCell>{e.category?.name || '-'}</TableCell>
                          <TableCell className="text-right text-red-400">{formatCurrency(e.amount)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// Audit Trail Module
function AuditTrailModule({ token }: { token: string }) {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'termly' | 'yearly'>('monthly');
  const { schoolSettings } = useApp();
  const { toast } = useToast();
  
  useEffect(() => {
    loadLogs();
  }, [token, page]);
  
  const loadLogs = async () => {
    setLoading(true);
    try {
      const result = await api(`/audit?page=${page}&limit=50`, {}, token);
      setLogs(result.logs || []);
    } catch (err) {
      console.error('Failed to load audit logs:', err);
    } finally {
      setLoading(false);
    }
  };
  
  // Filter logs based on period
  const getFilteredLogs = () => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    return logs.filter(log => {
      const logDate = new Date(log.createdAt);
      
      switch (period) {
        case 'daily':
          return logDate >= today;
        case 'weekly':
          const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
          return logDate >= weekAgo;
        case 'monthly':
          const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
          return logDate >= monthStart;
        case 'termly':
          const termStart = new Date(now.getFullYear(), 0, 1);
          return logDate >= termStart;
        case 'yearly':
          const yearStart = new Date(now.getFullYear(), 0, 1);
          return logDate >= yearStart;
        default:
          return true;
      }
    });
  };
  
  const filteredLogs = getFilteredLogs();
  
  // Export to PDF
  const exportToPDF = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast({ variant: 'destructive', title: 'Error', description: 'Unable to open print window' });
      return;
    }
    
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Audit Trail Report</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; }
          h1 { color: #333; margin-bottom: 10px; }
          .header { text-align: center; margin-bottom: 20px; }
          .period { color: #666; margin-bottom: 20px; }
          table { width: 100%; border-collapse: collapse; }
          th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
          th { background-color: #f4f4f4; }
          .create { color: green; }
          .update { color: blue; }
          .delete { color: red; }
          .login { color: purple; }
          .summary { margin-top: 20px; padding: 10px; background: #f9f9f9; border-radius: 5px; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>${schoolSettings?.name || 'School'}</h1>
          <p>Audit Trail Report</p>
          <p class="period">Period: ${period.charAt(0).toUpperCase() + period.slice(1)}</p>
        </div>
        <table>
          <thead>
            <tr>
              <th>Date/Time</th>
              <th>User</th>
              <th>Action</th>
              <th>Entity</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            ${filteredLogs.map(log => `
              <tr>
                <td>${format(new Date(log.createdAt), 'dd MMM yyyy HH:mm')}</td>
                <td>${log.user?.firstName || 'System'} ${log.user?.lastName || ''}</td>
                <td class="${log.action}">${log.action.toUpperCase()}</td>
                <td>${log.entity}</td>
                <td>${log.newValues ? JSON.stringify(log.newValues).substring(0, 100) : '-'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        <div class="summary">
          <p><strong>Total Logs:</strong> ${filteredLogs.length}</p>
          <p><strong>Generated:</strong> ${format(new Date(), 'dd MMM yyyy HH:mm')}</p>
        </div>
      </body>
      </html>
    `;
    
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.print();
  };
  
  // Export to CSV
  const exportToCSV = () => {
    const headers = ['Date/Time', 'User', 'Action', 'Entity', 'Entity ID', 'IP Address', 'Details'];
    const rows = filteredLogs.map(log => [
      format(new Date(log.createdAt), 'dd MMM yyyy HH:mm'),
      `${log.user?.firstName || 'System'} ${log.user?.lastName || ''}`,
      log.action,
      log.entity,
      log.entityId || '',
      log.ipAddress || '',
      log.newValues ? JSON.stringify(log.newValues).replace(/"/g, '""') : ''
    ]);
    
    const csv = [headers, ...rows].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-trail-${period}-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  
  const actionColors: Record<string, string> = {
    create: 'text-green-400',
    update: 'text-blue-400',
    delete: 'text-red-400',
    login: 'text-purple-400',
  };
  
  const periods = [
    { id: 'daily', label: 'Daily' },
    { id: 'weekly', label: 'Weekly' },
    { id: 'monthly', label: 'Monthly' },
    { id: 'termly', label: 'Termly' },
    { id: 'yearly', label: 'Yearly' },
  ];
  
  return (
    <div className="space-y-6 fade-in">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Audit Trail</h1>
        <div className="flex gap-2">
          <Button onClick={exportToPDF} variant="outline" size="sm" className="border-white/10">
            <Printer className="w-4 h-4 mr-2" /> Print PDF
          </Button>
          <Button onClick={exportToCSV} variant="outline" size="sm" className="border-white/10">
            <FileSpreadsheet className="w-4 h-4 mr-2" /> Export CSV
          </Button>
        </div>
      </div>
      
      {/* Period Selection */}
      <div className="flex flex-wrap gap-2">
        {periods.map((p) => (
          <Button
            key={p.id}
            onClick={() => setPeriod(p.id as typeof period)}
            variant={period === p.id ? 'default' : 'outline'}
            size="sm"
            className={period === p.id ? 'gradient-btn' : 'border-white/10'}
          >
            {p.label}
          </Button>
        ))}
      </div>
      
      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-[#141B2D] border border-[#2A3548]">
          <CardContent className="p-4">
            <p className="text-xs text-gray-400">Total Logs</p>
            <p className="text-2xl font-bold">{filteredLogs.length}</p>
          </CardContent>
        </Card>
        <Card className="bg-[#141B2D] border border-[#2A3548]">
          <CardContent className="p-4">
            <p className="text-xs text-gray-400">Create Actions</p>
            <p className="text-2xl font-bold text-green-400">{filteredLogs.filter(l => l.action === 'create').length}</p>
          </CardContent>
        </Card>
        <Card className="bg-[#141B2D] border border-[#2A3548]">
          <CardContent className="p-4">
            <p className="text-xs text-gray-400">Update Actions</p>
            <p className="text-2xl font-bold text-blue-400">{filteredLogs.filter(l => l.action === 'update').length}</p>
          </CardContent>
        </Card>
        <Card className="bg-[#141B2D] border border-[#2A3548]">
          <CardContent className="p-4">
            <p className="text-xs text-gray-400">Delete Actions</p>
            <p className="text-2xl font-bold text-red-400">{filteredLogs.filter(l => l.action === 'delete').length}</p>
          </CardContent>
        </Card>
      </div>
      
      <Card className="bg-[#141B2D] border border-[#2A3548]">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Timestamp</TableHead>
                <TableHead>User</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Entity</TableHead>
                <TableHead>Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredLogs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="text-gray-400">
                    {format(new Date(log.createdAt), 'dd MMM yyyy HH:mm')}
                  </TableCell>
                  <TableCell>
                    {log.user ? `${log.user.firstName} ${log.user.lastName}` : 'System'}
                  </TableCell>
                  <TableCell>
                    <span className={`font-semibold ${actionColors[log.action] || 'text-gray-400'}`}>
                      {log.action.toUpperCase()}
                    </span>
                  </TableCell>
                  <TableCell>{log.entity}</TableCell>
                  <TableCell className="max-w-xs truncate">
                    {log.newValues ? JSON.stringify(log.newValues).substring(0, 50) : '-'}
                  </TableCell>
                </TableRow>
              ))}
              {logs.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-gray-400 py-8">
                    No audit logs yet
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

// User Management Module
function UserManagementModule({ token }: { token: string }) {
  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showUserDialog, setShowUserDialog] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const { toast } = useToast();
  
  const [userForm, setUserForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    username: '',
    password: '',
    roleId: '',
    isActive: true,
  });
  
  useEffect(() => {
    loadData();
  }, [token]);
  
  const loadData = async () => {
    setLoading(true);
    try {
      const [usersRes, settingsRes] = await Promise.all([
        api('/users', {}, token),
        api('/settings', {}, token),
      ]);
      
      setUsers(usersRes.users || []);
      setRoles(settingsRes.roles || []);
    } catch (err) {
      console.error('Failed to load users:', err);
    } finally {
      setLoading(false);
    }
  };
  
  const handleOpenEditDialog = (user: any) => {
    setSelectedUser(user);
    setUserForm({
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      username: user.username || '',
      password: '', // Don't prefill password
      roleId: user.roleId,
      isActive: user.isActive,
    });
    setShowUserDialog(true);
  };
  
  const handleCloseDialog = () => {
    setShowUserDialog(false);
    setSelectedUser(null);
    setUserForm({ firstName: '', lastName: '', email: '', username: '', password: '', roleId: '', isActive: true });
  };
  
  const handleSaveUser = async () => {
    try {
      if (selectedUser) {
        // Update existing user
        const updateData: any = {
          id: selectedUser.id,
          firstName: userForm.firstName,
          lastName: userForm.lastName,
          email: userForm.email,
          username: userForm.username,
          roleId: userForm.roleId,
          isActive: userForm.isActive,
        };
        if (userForm.password) {
          updateData.password = userForm.password;
        }
        await api('/users', {
          method: 'PUT',
          body: JSON.stringify(updateData),
        }, token);
        toast({ title: 'Success', description: 'User updated successfully' });
      } else {
        // Create new user
        await api('/users', {
          method: 'POST',
          body: JSON.stringify(userForm),
        }, token);
        toast({ title: 'Success', description: 'User created successfully' });
      }
      
      handleCloseDialog();
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to save user' });
    }
  };
  
  const handleToggleUserStatus = async (userId: string, currentStatus: boolean) => {
    try {
      await api('/users', {
        method: 'PUT',
        body: JSON.stringify({ id: userId, isActive: !currentStatus }),
      }, token);
      
      toast({ title: 'Success', description: `User ${!currentStatus ? 'activated' : 'deactivated'}` });
      loadData();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to update user' });
    }
  };
  
  if (loading) {
    return <div className="flex items-center justify-center h-64"><div className="gradient-spinner" /></div>;
  }
  
  return (
    <div className="space-y-6 fade-in">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">User Management</h1>
        <Button onClick={() => { setSelectedUser(null); setUserForm({ firstName: '', lastName: '', email: '', username: '', password: '', roleId: '', isActive: true }); setShowUserDialog(true); }} className="gradient-btn">
          <Plus className="w-4 h-4 mr-2" /> Add User
        </Button>
      </div>
      
      <Card className="bg-[#141B2D] border border-[#2A3548]">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Last Login</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Avatar className="w-8 h-8">
                        <AvatarFallback className="bg-teal-500/20 text-teal-400">
                          {getInitials(user.firstName, user.lastName)}
                        </AvatarFallback>
                      </Avatar>
                      {user.firstName} {user.lastName}
                    </div>
                  </TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{user.role?.displayName}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={user.isActive ? 'default' : 'destructive'}>
                      {user.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-gray-400">
                    {user.lastLogin ? format(new Date(user.lastLogin), 'dd MMM yyyy') : 'Never'}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleOpenEditDialog(user)}
                        className="hover:text-teal-400"
                      >
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleToggleUserStatus(user.id, user.isActive)}
                        className={user.isActive ? 'hover:text-red-400' : 'hover:text-green-400'}
                      >
                        {user.isActive ? <X className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {users.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-gray-400 py-8">
                    No users found
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      
      {/* Add/Edit User Dialog */}
      <Dialog open={showUserDialog} onOpenChange={(open) => { if (!open) handleCloseDialog(); }}>
        <DialogContent className="bg-[#1A2236] border border-[#2A3548] max-h-[90vh] overflow-hidden !flex !flex-col">
          <DialogHeader>
            <DialogTitle>{selectedUser ? 'Edit User' : 'Add New User'}</DialogTitle>
          </DialogHeader>
          <ScrollArea className="flex-1 px-1">
          <div className="space-y-4 py-4 pr-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>First Name *</Label>
                <Input value={userForm.firstName} onChange={e => setUserForm({ ...userForm, firstName: e.target.value })} className="bg-white/5 border-white/10" />
              </div>
              <div>
                <Label>Last Name *</Label>
                <Input value={userForm.lastName} onChange={e => setUserForm({ ...userForm, lastName: e.target.value })} className="bg-white/5 border-white/10" />
              </div>
            </div>
            <div>
              <Label>Email *</Label>
              <Input type="email" value={userForm.email} onChange={e => setUserForm({ ...userForm, email: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>Username</Label>
              <Input value={userForm.username} onChange={e => setUserForm({ ...userForm, username: e.target.value })} className="bg-white/5 border-white/10" />
            </div>
            <div>
              <Label>{selectedUser ? 'New Password (leave blank to keep current)' : 'Password *'}</Label>
              <Input type="password" value={userForm.password} onChange={e => setUserForm({ ...userForm, password: e.target.value })} className="bg-white/5 border-white/10" placeholder={selectedUser ? 'Enter new password to change' : ''} />
            </div>
            <div>
              <Label>Role *</Label>
              <Select value={userForm.roleId} onValueChange={v => setUserForm({ ...userForm, roleId: v })}>
                <SelectTrigger className="bg-white/5 border-white/10">
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  {roles.map(r => (
                    <SelectItem key={r.id} value={r.id}>{r.displayName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <Label>Active Status</Label>
                <p className="text-xs text-gray-400">User can login when active</p>
              </div>
              <Switch
                checked={userForm.isActive}
                onCheckedChange={(checked) => setUserForm({ ...userForm, isActive: checked })}
              />
            </div>
          </div>
          </ScrollArea>
          <DialogFooter>
            <Button variant="outline" onClick={handleCloseDialog} className="border-white/10">Cancel</Button>
            <Button onClick={handleSaveUser} className="gradient-btn">{selectedUser ? 'Update User' : 'Create User'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Settings Module
function SettingsModule({ token, schoolSettings }: { token: string; schoolSettings: SchoolSettings | null }) {
  const [settings, setSettings] = useState(schoolSettings);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();
  const { setSchoolSettings } = useApp();
  const { user } = useApp();
  
  // Password change state
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordLoading, setPasswordLoading] = useState(false);
  
  const handleSaveSettings = async () => {
    setLoading(true);
    try {
      const result = await api('/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      }, token);
      
      // Update global settings state to reflect across the app
      if (result.settings) {
        setSchoolSettings(result.settings);
      }
      
      toast({ title: 'Success', description: 'Settings saved successfully' });
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to save settings' });
    } finally {
      setLoading(false);
    }
  };
  
  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file size (max 2MB)
      if (file.size > 2 * 1024 * 1024) {
        toast({ variant: 'destructive', title: 'Error', description: 'Logo file size must be less than 2MB' });
        return;
      }
      
      // Convert to base64 for storage
      const reader = new FileReader();
      reader.onload = () => {
        setSettings({ ...settings!, logo: reader.result as string });
      };
      reader.readAsDataURL(file);
    }
  };
  
  const handleRemoveLogo = () => {
    setSettings({ ...settings!, logo: '' });
  };
  
  // Handle password change
  const handleChangePassword = async () => {
    // Validation
    if (!passwordForm.currentPassword || !passwordForm.newPassword || !passwordForm.confirmPassword) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please fill in all password fields' });
      return;
    }
    
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast({ variant: 'destructive', title: 'Error', description: 'New passwords do not match' });
      return;
    }
    
    if (passwordForm.newPassword.length < 8) {
      toast({ variant: 'destructive', title: 'Error', description: 'Password must be at least 8 characters' });
      return;
    }
    
    setPasswordLoading(true);
    try {
      // First verify current password by attempting login
      await api('/auth/verify-password', {
        method: 'POST',
        body: JSON.stringify({ password: passwordForm.currentPassword }),
      }, token);
      
      // Update password
      await api('/users', {
        method: 'PUT',
        body: JSON.stringify({
          id: user?.id,
          password: passwordForm.newPassword,
        }),
      }, token);
      
      toast({ title: 'Success', description: 'Password changed successfully' });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: err instanceof Error ? err.message : 'Failed to change password' });
    } finally {
      setPasswordLoading(false);
    }
  };
  
  return (
    <div className="space-y-6 fade-in">
      <h1 className="text-2xl font-bold">Settings</h1>
      
      <Card className="bg-[#141B2D] border border-[#2A3548]">
        <CardHeader>
          <CardTitle className="text-lg">School Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>School Name</Label>
            <Input
              value={settings?.name || ''}
              onChange={e => setSettings({ ...settings!, name: e.target.value })}
              className="bg-white/5 border-white/10"
            />
          </div>
          <div>
            <Label>Address</Label>
            <Input
              value={settings?.address || ''}
              onChange={e => setSettings({ ...settings!, address: e.target.value })}
              className="bg-white/5 border-white/10"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Phone</Label>
              <Input
                value={settings?.phone || ''}
                onChange={e => setSettings({ ...settings!, phone: e.target.value })}
                className="bg-white/5 border-white/10"
              />
            </div>
            <div>
              <Label>Email</Label>
              <Input
                value={settings?.email || ''}
                onChange={e => setSettings({ ...settings!, email: e.target.value })}
                className="bg-white/5 border-white/10"
              />
            </div>
          </div>
          <div>
            <Label>Motto</Label>
            <Input
              value={settings?.motto || ''}
              onChange={e => setSettings({ ...settings!, motto: e.target.value })}
              className="bg-white/5 border-white/10"
            />
          </div>
          
          {/* Logo Upload Section */}
          <div>
            <Label>School Logo</Label>
            <div className="flex items-center gap-4 mt-2">
              {settings?.logo ? (
                <div className="relative">
                  <img 
                    src={settings.logo} 
                    alt="School Logo" 
                    className="w-20 h-20 object-contain rounded-lg border border-[#2A3548] bg-white/5"
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-red-500/80 hover:bg-red-500 p-0"
                    onClick={handleRemoveLogo}
                  >
                    <X className="w-3 h-3" />
                  </Button>
                </div>
              ) : null}
              <label className="flex-1">
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleLogoUpload}
                />
                <div className="flex items-center justify-center gap-2 py-4 px-4 border-2 border-dashed border-[#2A3548] rounded-lg cursor-pointer hover:border-teal-500/50 hover:bg-white/5 transition-colors">
                  <Upload className="w-5 h-5 text-gray-400" />
                  <span className="text-sm text-gray-400">
                    {settings?.logo ? 'Change Logo' : 'Upload School Logo'}
                  </span>
                </div>
              </label>
            </div>
            <p className="text-xs text-gray-500 mt-2">This logo will appear on receipts, invoices, and reports. Max file size: 2MB</p>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Current Term</Label>
              <Input
                value={settings?.currentTerm || ''}
                onChange={e => setSettings({ ...settings!, currentTerm: e.target.value })}
                className="bg-white/5 border-white/10"
              />
            </div>
            <div>
              <Label>Academic Year</Label>
              <Input
                value={settings?.academicYear || ''}
                onChange={e => setSettings({ ...settings!, academicYear: e.target.value })}
                className="bg-white/5 border-white/10"
              />
            </div>
          </div>
          
          <Button onClick={handleSaveSettings} disabled={loading} className="gradient-btn">
            {loading ? <Loader2 className="animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
            Save Settings
          </Button>
        </CardContent>
      </Card>
      
      {/* Change Password Card */}
      <Card className="bg-[#141B2D] border border-[#2A3548]">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Key className="w-5 h-5 text-teal-400" />
            Change Password
          </CardTitle>
          <CardDescription>Update your account password</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Current Password</Label>
            <Input
              type="password"
              value={passwordForm.currentPassword}
              onChange={e => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
              className="bg-white/5 border-white/10"
              placeholder="Enter your current password"
            />
          </div>
          <div>
            <Label>New Password</Label>
            <Input
              type="password"
              value={passwordForm.newPassword}
              onChange={e => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
              className="bg-white/5 border-white/10"
              placeholder="Enter new password (min 8 characters)"
            />
          </div>
          <div>
            <Label>Confirm New Password</Label>
            <Input
              type="password"
              value={passwordForm.confirmPassword}
              onChange={e => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
              className="bg-white/5 border-white/10"
              placeholder="Confirm your new password"
            />
          </div>
          <Button 
            onClick={handleChangePassword} 
            disabled={passwordLoading || !passwordForm.currentPassword || !passwordForm.newPassword || !passwordForm.confirmPassword}
            className="gradient-btn"
          >
            {passwordLoading ? <Loader2 className="animate-spin mr-2" /> : <Key className="w-4 h-4 mr-2" />}
            Change Password
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

// Main App Component
export default function BursarMateApp() {
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [schoolSettings, setSchoolSettings] = useState<SchoolSettings | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeModule, setActiveModule] = useState('dashboard');
  const { toast } = useToast();
  
  // Initialize app - check setup and stored session
  useEffect(() => {
    const initApp = async () => {
      // Check setup status
      try {
        const result = await api('/auth/setup');
        setNeedsSetup(result.needsSetup);
        
        if (!result.needsSetup && result.settings) {
          setSchoolSettings(result.settings);
        }
      } catch (err) {
        console.error('Failed to check setup:', err);
      }
      
      // Check for stored session
      const storedToken = localStorage.getItem('bursarmate_token');
      const storedUser = localStorage.getItem('bursarmate_user');
      
      if (storedToken && storedUser) {
        setToken(storedToken);
        setUser(JSON.parse(storedUser));
        
        // Validate session
        try {
          const result = await api('/auth/me', {}, storedToken);
          setUser(result.user);
        } catch {
          // Session invalid
          localStorage.removeItem('bursarmate_token');
          localStorage.removeItem('bursarmate_user');
          setToken(null);
          setUser(null);
        }
      }
    };
    
    initApp();
  }, []);
  
  const handleLogin = (loggedInUser: User, loggedInToken: string, settings?: SchoolSettings) => {
    setUser(loggedInUser);
    setToken(loggedInToken);
    localStorage.setItem('bursarmate_token', loggedInToken);
    localStorage.setItem('bursarmate_user', JSON.stringify(loggedInUser));
    
    if (settings) {
      setSchoolSettings(settings);
    }
  };
  
  const handleLogout = async () => {
    try {
      await api('/auth/logout', { method: 'POST' }, token || undefined);
    } catch (err) {
      // Ignore logout errors
    }
    
    localStorage.removeItem('bursarmate_token');
    localStorage.removeItem('bursarmate_user');
    setUser(null);
    setToken(null);
  };
  
  const handleSetupComplete = (setupUser: User, setupToken: string, settings: SchoolSettings) => {
    setUser(setupUser);
    setToken(setupToken);
    setSchoolSettings(settings);
    setNeedsSetup(false);
    localStorage.setItem('bursarmate_token', setupToken);
    localStorage.setItem('bursarmate_user', JSON.stringify(setupUser));
  };
  
  // Loading state
  if (needsSetup === null) {
    return (
      <div className="min-h-screen animated-gradient-bg flex items-center justify-center">
        <div className="gradient-spinner" />
      </div>
    );
  }
  
  // Setup wizard
  if (needsSetup) {
    return <SetupWizard onComplete={handleSetupComplete} />;
  }
  
  // Login page
  if (!user || !token) {
    return <LoginPage onLogin={handleLogin} onSetupNeeded={() => setNeedsSetup(true)} />;
  }
  
  // Main application
  const isAdmin = user.role.name === 'system_admin';
  const filteredNavItems = navItems.filter(item => !item.adminOnly || isAdmin);
  
  const renderModule = () => {
    switch (activeModule) {
      case 'dashboard':
        return <Dashboard token={token} />;
      case 'students':
        return <StudentFinancials token={token} />;
      case 'bookshop':
        return <BookshopModule token={token} />;
      case 'salary':
        return <StaffSalaryModule token={token} />;
      case 'expenses':
        return <ExpensesModule token={token} />;
      case 'assets':
        return <AssetsModule token={token} />;
      case 'reports':
        return <ReportsModule token={token} />;
      case 'audit':
        return <AuditTrailModule token={token} />;
      case 'users':
        return isAdmin ? <UserManagementModule token={token} /> : <Dashboard token={token} />;
      case 'settings':
        return <SettingsModule token={token} schoolSettings={schoolSettings} />;
      default:
        return <Dashboard token={token} />;
    }
  };
  
  return (
    <AppContext.Provider value={{ user, token, schoolSettings, login: handleLogin, logout: handleLogout, setSchoolSettings }}>
    <div className="min-h-screen animated-gradient-bg">
      {/* Sidebar */}
      <aside
        className={`fixed top-0 left-0 z-40 h-screen transition-all duration-300 ease-in-out ${
          sidebarOpen ? 'w-64' : 'w-16'
        }`}
      >
        <div className="h-full bg-[#0D1321] border-r border-[#2A3548] flex flex-col">
          {/* Logo Section */}
          <div className="p-4 flex items-center justify-between">
            <div className={`overflow-hidden transition-all duration-300 ${sidebarOpen ? 'opacity-100' : 'opacity-0 w-0'}`}>
              <h1 className="text-xl font-bold bg-gradient-to-r from-teal-400 to-purple-400 bg-clip-text text-transparent whitespace-nowrap">
                BursarMate
              </h1>
              <p className="text-xs text-gray-400 mt-1 whitespace-nowrap">{schoolSettings?.name || 'Cloud'}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="hover:bg-[#1A2634] text-gray-400 hover:text-white shrink-0"
            >
              {sidebarOpen ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
            </Button>
          </div>
          
          <Separator className="bg-[#2A3548]" />
          
          <ScrollArea className="flex-1">
            <nav className="p-2">
              {filteredNavItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setActiveModule(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg transition-all mb-1 ${
                    activeModule === item.id
                      ? 'bg-[#1A2634] text-teal-400'
                      : 'hover:bg-[#1A2634] text-gray-400 hover:text-white'
                  }`}
                  title={!sidebarOpen ? item.label : undefined}
                >
                  <item.icon className="w-5 h-5 shrink-0" />
                  <span className={`text-sm font-medium whitespace-nowrap transition-all duration-300 ${
                    sidebarOpen ? 'opacity-100' : 'opacity-0 w-0 overflow-hidden'
                  }`}>
                    {item.label}
                  </span>
                </button>
              ))}
            </nav>
          </ScrollArea>
          
          {/* User Section at Bottom */}
          <div className="p-3 border-t border-[#2A3548]">
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-[#1A2634] text-gray-400 hover:text-red-400 transition-all"
              title={!sidebarOpen ? 'Logout' : undefined}
            >
              <LogOut className="w-5 h-5 shrink-0" />
              <span className={`text-sm whitespace-nowrap transition-all duration-300 ${
                sidebarOpen ? 'opacity-100' : 'opacity-0 w-0 overflow-hidden'
              }`}>
                Logout
              </span>
            </button>
          </div>
        </div>
      </aside>
      
      {/* Main Content */}
      <main
        className="transition-all duration-300 ease-in-out"
        style={{ marginLeft: sidebarOpen ? '256px' : '64px' }}
      >
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-[#141B2D] border-b border-[#2A3548]">
          <div className="flex items-center justify-between px-6 py-3">
            <div className="flex items-center gap-4">
              
              <div className="flex items-center gap-2 text-sm text-gray-400">
                <span>{schoolSettings?.currentTerm}</span>
                <span>•</span>
                <span>{schoolSettings?.academicYear}</span>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="relative hover:bg-white/5">
                    <Bell className="w-5 h-5" />
                    <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full text-xs flex items-center justify-center">
                      0
                    </span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="bg-[#1A2236] border border-[#2A3548]">
                  <DropdownMenuLabel>Notifications</DropdownMenuLabel>
                  <DropdownMenuSeparator className="bg-[#2A3548]" />
                  <DropdownMenuItem>No new notifications</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="flex items-center gap-2 hover:bg-[#1A2634]">
                    <Avatar className="w-8 h-8">
                      <AvatarFallback className="bg-teal-500/20 text-teal-400">
                        {getInitials(user.firstName, user.lastName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="text-left hidden md:block">
                      <p className="text-sm font-medium">{user.firstName} {user.lastName}</p>
                      <p className="text-xs text-gray-400">{user.role.displayName}</p>
                    </div>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="bg-[#1A2236] border border-[#2A3548]">
                  <DropdownMenuLabel>My Account</DropdownMenuLabel>
                  <DropdownMenuSeparator className="bg-[#2A3548]" />
                  <DropdownMenuItem onClick={() => setActiveModule('settings')}>
                    <Settings className="w-4 h-4 mr-2" /> Settings
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleLogout} className="text-red-400">
                    <LogOut className="w-4 h-4 mr-2" /> Logout
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>
        
        {/* Page Content */}
        <div className="p-6 min-h-[calc(100vh-64px)]">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeModule}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {renderModule()}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>
    </div>
    </AppContext.Provider>
  );
}

