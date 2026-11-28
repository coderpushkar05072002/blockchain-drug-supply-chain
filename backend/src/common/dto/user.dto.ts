import { User } from '@/db/generated/client/client';

export interface UserDto {
  id: string;
  index?: number;
  email: string;
  name: string;
  role: User['role'];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function toUserDto(user: User | null | undefined): UserDto | null {
  if (!user) return null;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
