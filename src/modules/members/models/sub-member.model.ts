import { Schema, model } from 'mongoose';
import { ISubMember } from '../interfaces/sub-member.interface';

const subMemberSchema = new Schema<ISubMember>(
  {
    memberId: {
      type: Schema.Types.ObjectId,
      ref: 'Member',
      required: [true, 'Parent member reference is required'],
      index: true,
    },
    type: {
      type: String,
      enum: {
        values: ['FAMILY', 'EMPLOYEE'],
        message: 'Invalid sub-member type provided',
      },
      required: [true, 'Sub-member type is required'],
      index: true,
    },
    subMemberCode: {
      type: String,
      required: [true, 'Sub-member membership code is required'],
      unique: true,
      trim: true,
      index: true,
    },
    firstName: {
      type: String,
      required: [true, 'First name is required'],
      trim: true,
    },
    lastName: {
      type: String,
      required: [true, 'Last name is required'],
      trim: true,
    },
    fatherName: {
      type: String,
      trim: true,
      default: '',
    },
    nationalCode: {
      type: String,
      required: [true, 'National code is required'],
      trim: true,
      match: [/^[0-9]{10}$/, 'National code must be a 10-digit number'],
      index: true,
    },
    birthDate: {
      type: Date,
      default: null,
    },
    profileImage: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Full name virtual
subMemberSchema.virtual('fullName').get(function (this: ISubMember) {
  return `${this.firstName || ''} ${this.lastName || ''}`.trim();
});

// Prevent registering the same national code twice under the same parent member
subMemberSchema.index({ memberId: 1, nationalCode: 1 }, { unique: true });
subMemberSchema.index({ memberId: 1, type: 1 });

export const SubMember = model<ISubMember>('SubMember', subMemberSchema);
