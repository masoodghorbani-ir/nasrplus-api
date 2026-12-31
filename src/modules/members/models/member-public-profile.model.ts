import { Schema, model } from 'mongoose';
import {
  IMemberPublicProfile,
  IPublicProfileVerificationLog,
  IResumeItem,
} from '../interfaces/member-public-profile.interface';

const resumeItemSchema = new Schema<IResumeItem>(
  {
    title: {
      type: String,
      required: [true, 'عنوان آیتم رزومه الزامی است'],
      trim: true,
      maxlength: [200, 'عنوان آیتم رزومه نمی‌تواند بیش از ۲۰۰ کاراکتر باشد'],
    },
    organization: {
      type: String,
      trim: true,
      default: '',
      maxlength: [200, 'نام سازمان یا کارفرما نمی‌تواند بیش از ۲۰۰ کاراکتر باشد'],
    },
    category: {
      type: String,
      enum: ['WORK', 'PROJECT', 'EDUCATION', 'AWARD', 'OTHER'],
      default: 'WORK',
    },
    startDate: {
      type: String,
      trim: true,
      default: '',
      maxlength: [40, 'تاریخ شروع نامعتبر است'],
    },
    endDate: {
      type: String,
      trim: true,
      default: '',
      maxlength: [40, 'تاریخ پایان نامعتبر است'],
    },
    isCurrent: {
      type: Boolean,
      default: false,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [2000, 'توضیحات آیتم رزومه نمی‌تواند بیش از ۲۰۰۰ کاراکتر باشد'],
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  { _id: true, timestamps: false }
);

const publicProfileVerificationLogSchema = new Schema<IPublicProfileVerificationLog>(
  {
    fromStatus: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED'],
      default: undefined,
    },
    toStatus: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED'],
      required: [true, 'وضعیت مقصد بررسی الزامی است'],
    },
    changedBy: {
      type: Schema.Types.ObjectId,
      ref: 'Admin',
      default: null,
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
    comment: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: true, timestamps: false }
);

const memberPublicProfileSchema = new Schema<IMemberPublicProfile>(
  {
    memberId: {
      type: Schema.Types.ObjectId,
      ref: 'Member',
      required: [true, 'شناسه عضو الزامی است'],
      unique: true,
      index: true,
    },
    slug: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    bannerImage: {
      type: String,
      trim: true,
      default: '',
    },
    logoImage: {
      type: String,
      trim: true,
      default: '',
    },
    activityTitle: {
      type: String,
      required: [true, 'عنوان فعالیت الزامی است'],
      trim: true,
      maxlength: [200, 'عنوان فعالیت نمی‌تواند بیش از ۲۰۰ کاراکتر باشد'],
    },
    shortDescription: {
      type: String,
      trim: true,
      default: '',
      maxlength: [350, 'توضیحات کوتاه نمی‌تواند بیش از ۳۵۰ کاراکتر باشد'],
    },
    fullDescription: {
      type: String,
      trim: true,
      default: '',
      maxlength: [10000, 'توضیحات کامل نمی‌تواند بیش از ۱۰۰۰۰ کاراکتر باشد'],
    },
    resumeItems: {
      type: [resumeItemSchema],
      default: [],
    },
    contactEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    website: {
      type: String,
      trim: true,
      default: '',
    },
    city: {
      type: String,
      trim: true,
      default: '',
    },
    verificationStatus: {
      type: String,
      enum: {
        values: ['PENDING', 'APPROVED', 'REJECTED'],
        message: 'وضعیت بررسی نامعتبر است',
      },
      default: 'PENDING',
      index: true,
    },
    verifiedBy: {
      type: Schema.Types.ObjectId,
      ref: 'Admin',
      default: null,
      index: true,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    verificationLogs: {
      type: [publicProfileVerificationLogSchema],
      default: [],
    },
    lastApprovedSnapshot: {
      type: Schema.Types.Mixed,
      default: null,
    },
    pendingChanges: {
      type: Schema.Types.Mixed,
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Validate rejection reason when status is REJECTED
memberPublicProfileSchema.pre('validate', function (next) {
  if (
    this.verificationStatus === 'REJECTED' &&
    (!this.rejectionReason || !this.rejectionReason.trim())
  ) {
    this.invalidate('rejectionReason', 'ذکر دلیل رد پروفایل عمومی الزامی است');
  }
  next();
});

// Partial unique index on slug when non-empty
memberPublicProfileSchema.index(
  { slug: 1 },
  {
    unique: true,
    partialFilterExpression: {
      slug: { $type: 'string', $gt: '' },
    },
  }
);

memberPublicProfileSchema.index({ verificationStatus: 1, updatedAt: -1 });

export const MemberPublicProfile = model<IMemberPublicProfile>(
  'MemberPublicProfile',
  memberPublicProfileSchema
);
