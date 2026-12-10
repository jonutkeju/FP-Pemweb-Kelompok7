export type SessionUser = {
  id: number;
  name: string;
  email: string;
  role: "USER" | "TENANT" | "ADMIN";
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
