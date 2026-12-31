import { Document, Types } from 'mongoose';
import { IMember } from './member.interface';

export type SubMemberType = 'FAMILY' | 'EMPLOYEE';

export interface ISubMember extends Document {
  memberId: Types.ObjectId | IMember;
  type: SubMemberType;
  subMemberCode: string;
  firstName: string;
  lastName: string;
  fatherName?: string;
  nationalCode: string;
  birthDate?: Date | null;
  profileImage?: string;
  createdAt: Date;
  updatedAt: Date;

  readonly fullName: string;
}
