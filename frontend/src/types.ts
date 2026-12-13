export type UserRole = "USER" | "TENANT" | "ADMIN";
export type CanteenOperatingMode = "SCHEDULED" | "FORCE_OPEN" | "FORCE_CLOSED";

export type SessionUser = {
  id: number;
  name: string;
  email: string;
  role: UserRole;
};

export type DisplayTicket = {
  ticketId: string;
  tenantName: string;
  changedAt: string;
};

export type DisplayResponse = {
  processed: DisplayTicket[];
  ready: DisplayTicket[];
};

// ============================================================================
// TENANT TYPES
// ============================================================================

export type TenantProfile = {
  id: number;
  tenantId: string;
  prefix: string;
  name: string;
  description: string | null;
  isOpen: boolean;
  configuredIsOpen: boolean;
  canteenOpen: boolean;
  operatingMode: CanteenOperatingMode;
  operatingHours: string;
  owner: {
    id: number;
    name: string;
    email: string;
    status: string;
  };
};

export type GlobalCategory = {
  id: number;
  name: string;
  menuCount?: number;
  createdAt?: string;
  updatedAt?: string;
};

export type AddOnOption = {
  id?: number;
  name: string;
  extraPrice: number;
  isAvailable: boolean;
};

export type AddOnGroup = {
  id?: number;
  category: string;
  isAvailable: boolean;
  options: AddOnOption[];
};

export type TenantMenu = {
  id: number;
  tenantId: number;
  name: string;
  description: string | null;
  price: number;
  isAvailable: boolean;
  categories: Array<{ id: number; name: string }>;
  addonGroups: AddOnGroup[];
  createdAt: string;
  updatedAt: string;
};

export type OrderStatus = "Pending" | "Ordered" | "Processed" | "Ready" | "Canceled";

export type OrderItemAddon = {
  id: number;
  groupName: string;
  optionName: string;
  extraPrice: number;
};

export type OrderItem = {
  id: number;
  menuId: number | null;
  menuName: string;
  quantity: number;
  unitPrice: number;
  notes: string | null;
  selectedAddons: OrderItemAddon[];
};

export type OrderStatusHistoryItem = {
  id: number;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  reason: string | null;
  occurredAt: string;
  actor: {
    id: number;
    name: string;
    role: UserRole;
  } | null;
};

export type TenantOrder = {
  id: string;
  queueId: string;
  queueNumber: number | null;
  status: OrderStatus;
  totalPrice: number;
  cancellationReason: string | null;
  paidAt: string | null;
  processedAt: string | null;
  readyAt: string | null;
  canceledAt: string | null;
  createdAt: string;
  customer: {
    id: number;
    name: string;
    email: string;
  };
  itemCount?: number;
  items: OrderItem[];
  statusHistory?: OrderStatusHistoryItem[];
};

export type TenantFinanceRow = {
  orderId: string;
  queueId: string;
  queueSuffix: string;
  status: OrderStatus;
  customerName: string;
  menuName: string;
  quantity: number;
  unitPrice: number;
  addonUnitTotal: number;
  linePrice: number;
  orderTotalPrice: number;
  createdAt: string;
};

export type TenantFinanceResponse = {
  date: string;
  summary: {
    totalRevenue: number;
    totalOrders: number;
    totalItemsSold: number;
  };
  rows: TenantFinanceRow[];
};

// ============================================================================
// ADMIN DASHBOARD & CATEGORIES TYPES
// ============================================================================

export type AdminDashboardResponse = {
  date: string;
  canteen: {
    mode: CanteenOperatingMode;
    isOpen: boolean;
    operatingHours: string;
  };
  metrics: {
    pendingApplications: number;
    activeTenants: number;
    openTenants: number;
    suspendedTenants: number;
    activeCustomers: number;
    totalCategories: number;
    today: {
      validTransactions: number;
      revenue: number;
      byStatus: Record<OrderStatus, number>;
    };
    allTime: {
      validTransactions: number;
      revenue: number;
    };
  };
  recentAuditLogs: Array<{
    id: number;
    action: string;
    objectType: string;
    objectId: string;
    details: unknown;
    createdAt: string;
    admin: {
      id: number;
      name: string;
      email: string;
    };
  }>;
};

// ============================================================================
// CUSTOMER & ORDER TYPES (REKAN A)
// ============================================================================

export type CustomerTenantSummary = {
  id: number;
  tenantId: string;
  prefix: string;
  name: string;
  description: string | null;
  isOpen: boolean;
  configuredIsOpen: boolean;
  availableMenuCount: number;
  categories: Array<{ id: number; name: string }>;
};

export type CustomerMenu = {
  id: number;
  tenantId: number;
  name: string;
  description: string | null;
  price: number;
  isAvailable: boolean;
  categories: Array<{ id: number; name: string }>;
  addonGroups: Array<{
    id: number;
    category: string;
    isAvailable: boolean;
    options: Array<{
      id: number;
      name: string;
      extraPrice: number;
      isAvailable: boolean;
    }>;
  }>;
};

export type CustomerOrder = {
  id: string;
  queueId: string;
  queueNumber: number | null;
  status: OrderStatus;
  totalPrice: number;
  cancellationReason: string | null;
  qrExpiresAt: string | null;
  paidAt: string | null;
  processedAt: string | null;
  readyAt: string | null;
  canceledAt: string | null;
  createdAt: string;
  updatedAt: string;
  tenant: {
    id: number;
    tenantId: string;
    prefix: string;
    name: string;
  };
  itemCount: number;
  items: OrderItem[];
  statusHistory: OrderStatusHistoryItem[];
};

export type AdminMonitoringOrder = CustomerOrder & {
  customer: {
    id: number;
    name: string;
    email: string;
  };
};

export type AdminOrderFilterOptions = {
  tenants: Array<{
    id: number;
    tenantId: string;
    prefix: string;
    name: string;
  }>;
  statuses: OrderStatus[];
};