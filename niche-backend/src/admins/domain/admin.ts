export type AdminRole = 'owner';
export type AdminStatus = 'active' | 'disabled';

export interface Admin {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  status: AdminStatus;
  passwordHash: string;
  lastLoginAt?: Date;
  createdAt: Date;
}
