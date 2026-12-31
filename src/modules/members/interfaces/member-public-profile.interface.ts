import { Document, Types } from 'mongoose';
import { IAdmin } from '../../admin/interfaces/admin.interface';

export type PublicProfileVerificationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type ResumeItemCategory = 'WORK' | 'PROJECT' | 'EDUCATION' | 'AWARD' | 'OTHER';

export interface IResumeItem {
  _id?: Types.ObjectId;
  title: string;
  organization?: string;
  category: ResumeItemCategory;
  startDate?: string;
  endDate?: string;
  isCurrent?: boolean;
  description?: string;
  order?: number;
}

export interface IPublicProfileVerificationLog {
  _id?: Types.ObjectId;
  fromStatus?: PublicProfileVerificationStatus;
  toStatus: PublicProfileVerificationStatus;
  changedBy?: Types.ObjectId | IAdmin | string | null;
  changedAt: Date;
  comment?: string;
}

export interface IPublicProfileResumeModification {
  before: IResumeItem;
  after: IResumeItem;
}

export interface IPublicProfileFieldChange {
  field: string;
  label: string;
  type: 'text' | 'image' | 'resume';
  oldValue?: string;
  newValue?: string;
  resumeDiff?: {
    added: IResumeItem[];
    removed: IResumeItem[];
    modified: IPublicProfileResumeModification[];
  };
}

export interface IPublicProfileSnapshot {
  slug?: string;
  bannerImage?: string;
  logoImage?: string;
  activityTitle: string;
  shortDescription: string;
  fullDescription: string;
  resumeItems: IResumeItem[];
  contactEmail?: string;
  website?: string;
  city?: string;
}

export interface IMemberPublicProfile extends Document {
  memberId: Types.ObjectId;
  slug?: string;
  bannerImage?: string;
  logoImage?: string;
  activityTitle: string;
  shortDescription: string;
  fullDescription: string;
  resumeItems: IResumeItem[];
  contactEmail?: string;
  website?: string;
  city?: string;
  verificationStatus: PublicProfileVerificationStatus;
  verifiedBy?: Types.ObjectId | IAdmin | string | null;
  verifiedAt?: Date | null;
  rejectionReason?: string;
  verificationLogs: IPublicProfileVerificationLog[];
  lastApprovedSnapshot?: IPublicProfileSnapshot | null;
  pendingChanges: IPublicProfileFieldChange[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
