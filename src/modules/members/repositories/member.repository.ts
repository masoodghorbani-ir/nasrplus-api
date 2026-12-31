import fs from 'fs';
import path from 'path';
import { FilterQuery, Types, UpdateQuery } from 'mongoose';
import { Member } from '../models/member.model';
import { MemberAddress } from '../models/member-address.model';
import { MemberTelephone } from '../models/member-telephone.model';
import { MemberSkill } from '../models/member-skill.model';
import { SubMember } from '../models/sub-member.model';
import { AcademicQualification } from '../../lookup/models/academic-qualification.model';
import { IMember } from '../interfaces/member.interface';
import { IMemberAddress } from '../interfaces/member-address.interface';
import { IMemberTelephone } from '../interfaces/member-telephone.interface';
import { IMemberSkill, SkillVerificationStatus } from '../interfaces/member-skill.interface';
import { ISubMember, SubMemberType } from '../interfaces/sub-member.interface';
import { generateSubMemberCode } from '../utils/sub-member-code.util';
import {
  IAcademicQualification,
  QualificationVerificationStatus,
} from '../../lookup/interfaces/academic-qualification.interface';
import { ApiError } from '../../../common/utils/api-error';
import { assertNotReferenced } from '../../../common/utils/reference-guard';

export class MemberRepository {
  // --- Member Operations ---
  async create(data: Partial<IMember>): Promise<IMember> {
    return await Member.create(data);
  }

  async findById(id: string): Promise<IMember | null> {
    return await Member.findById(id)
      .populate('membershipTypeId')
      .populate('specializationId')
      .populate('rankId')
      .populate('natureOfMembership')
      .populate({
        path: 'latestAcademicQualifications',
        populate: [
          { path: 'academicField' },
          { path: 'degreeLevel' },
          { path: 'verifiedBy', select: 'username fullName type' },
        ],
      })
      .populate({
        path: 'academicQualifications',
        populate: [
          { path: 'academicField' },
          { path: 'degreeLevel' },
          { path: 'verifiedBy', select: 'username fullName type' },
          { path: 'verificationLogs.changedBy', select: 'username fullName type' },
        ],
      })
      .populate('companyInformation')
      .populate({
        path: 'addresses',
        populate: [
          { path: 'addressType' },
          { path: 'province' },
          { path: 'city' },
        ],
      })
      .populate('telephones')
      .populate({
        path: 'skills',
        populate: [
          { path: 'specializationId' },
          { path: 'verifiedBy', select: 'username fullName type' },
          { path: 'verificationLogs.changedBy', select: 'username fullName type' },
        ],
      })
      .populate({
        path: 'subMembers',
        options: { sort: { createdAt: -1 } },
      });
  }

  async find(filter: FilterQuery<IMember> = {}, skip = 0, limit = 20): Promise<IMember[]> {
    return await Member.find(filter)
      .populate('membershipTypeId')
      .populate('specializationId')
      .populate('rankId')
      .populate('natureOfMembership')
      .populate({
        path: 'latestAcademicQualifications',
        populate: [
          { path: 'academicField' },
          { path: 'degreeLevel' },
          { path: 'verifiedBy', select: 'username fullName type' },
        ],
      })
      .skip(skip)
      .limit(limit)
      .sort({ createdAt: -1 });
  }

  async count(filter: FilterQuery<IMember> = {}): Promise<number> {
    return await Member.countDocuments(filter);
  }

  async updateById(id: string, updateData: UpdateQuery<IMember>): Promise<IMember | null> {
    return await Member.findByIdAndUpdate(id, updateData, { new: true, runValidators: true });
  }

  async deleteById(id: string): Promise<IMember | null> {
    await assertNotReferenced(id, [
      { model: MemberAddress, field: 'membershipId', label: 'addresses' },
      { model: MemberTelephone, field: 'membershipId', label: 'telephones' },
      { model: AcademicQualification, field: 'memberId', label: 'academic qualifications' },
      { model: MemberSkill, field: 'memberId', label: 'skills' },
      { model: SubMember, field: 'memberId', label: 'sub-members' },
    ]);

    return await Member.findByIdAndDelete(id);
  }

  // --- Member Address Operations ---
  async findAddressesByMemberId(membershipId: string): Promise<IMemberAddress[]> {
    return await MemberAddress.find({ membershipId })
      .populate('addressType')
      .populate('province')
      .populate('city')
      .sort({ isPrimary: -1, createdAt: -1 });
  }

  async findAddressById(addressId: string, membershipId: string): Promise<IMemberAddress | null> {
    return await MemberAddress.findOne({ _id: addressId, membershipId })
      .populate('addressType')
      .populate('province')
      .populate('city');
  }

  async createAddress(data: Partial<IMemberAddress>): Promise<IMemberAddress> {
    if (data.isPrimary) {
      // Unset other primary addresses for this member
      await MemberAddress.updateMany({ membershipId: data.membershipId }, { isPrimary: false });
    }
    const created = await MemberAddress.create(data);
    return await created.populate(['addressType', 'province', 'city']);
  }

  async updateAddress(
    addressId: string,
    membershipId: string,
    data: Partial<IMemberAddress>
  ): Promise<IMemberAddress | null> {
    if (data.isPrimary) {
      await MemberAddress.updateMany({ membershipId, _id: { $ne: addressId } }, { isPrimary: false });
    }
    return await MemberAddress.findOneAndUpdate({ _id: addressId, membershipId }, data, {
      new: true,
      runValidators: true,
    }).populate(['addressType', 'province', 'city']);
  }

  async deleteAddress(addressId: string, membershipId: string): Promise<IMemberAddress | null> {
    return await MemberAddress.findOneAndDelete({ _id: addressId, membershipId });
  }

  // --- Member Telephone Operations ---
  async findTelephonesByMemberId(membershipId: string): Promise<IMemberTelephone[]> {
    return await MemberTelephone.find({ membershipId }).sort({ isPrimary: -1, createdAt: -1 });
  }

  async findTelephoneById(telephoneId: string, membershipId: string): Promise<IMemberTelephone | null> {
    return await MemberTelephone.findOne({ _id: telephoneId, membershipId });
  }

  async createTelephone(data: Partial<IMemberTelephone>): Promise<IMemberTelephone> {
    if (data.isPrimary) {
      // Unset other primary telephones for this member
      await MemberTelephone.updateMany({ membershipId: data.membershipId }, { isPrimary: false });
    }
    return await MemberTelephone.create(data);
  }

  async updateTelephone(
    telephoneId: string,
    membershipId: string,
    data: Partial<IMemberTelephone>
  ): Promise<IMemberTelephone | null> {
    if (data.isPrimary) {
      await MemberTelephone.updateMany({ membershipId, _id: { $ne: telephoneId } }, { isPrimary: false });
    }
    return await MemberTelephone.findOneAndUpdate({ _id: telephoneId, membershipId }, data, {
      new: true,
      runValidators: true,
    });
  }

  async deleteTelephone(telephoneId: string, membershipId: string): Promise<IMemberTelephone | null> {
    return await MemberTelephone.findOneAndDelete({ _id: telephoneId, membershipId });
  }

  // --- Member Academic Qualification Operations ---
  async findQualificationsByMemberId(memberId: string): Promise<IAcademicQualification[]> {
    return await AcademicQualification.find({ memberId })
      .populate('academicField')
      .populate('degreeLevel')
      .populate('verifiedBy', 'username fullName type')
      .populate('verificationLogs.changedBy', 'username fullName type')
      .sort({ createdAt: -1 });
  }

  async findQualificationById(qualificationId: string, memberId: string): Promise<IAcademicQualification | null> {
    return await AcademicQualification.findOne({ _id: qualificationId, memberId })
      .populate('academicField')
      .populate('degreeLevel')
      .populate('verifiedBy', 'username fullName type')
      .populate('verificationLogs.changedBy', 'username fullName type');
  }

  async createQualification(
    data: Partial<IAcademicQualification>,
    adminId?: string
  ): Promise<IAcademicQualification> {
    const initialStatus: QualificationVerificationStatus = data.verificationStatus || 'PENDING';
    if (initialStatus === 'REJECTED' && (!data.rejectionReason || !data.rejectionReason.trim())) {
      throw ApiError.badRequest('Rejection reason is required when status is REJECTED');
    }

    const payload: Partial<IAcademicQualification> = {
      ...data,
      verificationStatus: initialStatus,
    };

    if (adminId && initialStatus !== 'PENDING') {
      payload.verifiedBy = new Types.ObjectId(adminId);
      payload.verifiedAt = new Date();
    }

    const initialComment = initialStatus === 'REJECTED'
      ? (data.rejectionReason?.trim() || 'ثبت اولیه مدرک - رد شده')
      : (initialStatus === 'APPROVED'
        ? 'ثبت اولیه مدرک - تایید شده'
        : 'ثبت اولیه مدرک - در انتظار تایید کارشناس');

    payload.verificationLogs = [
      {
        toStatus: initialStatus,
        changedBy: adminId ? new Types.ObjectId(adminId) : null,
        changedAt: new Date(),
        comment: initialComment,
      },
    ];

    const created = new AcademicQualification(payload);
    await created.save();

    return await created.populate([
      { path: 'academicField' },
      { path: 'degreeLevel' },
      { path: 'verifiedBy', select: 'username fullName type' },
      { path: 'verificationLogs.changedBy', select: 'username fullName type' },
    ]);
  }

  async updateQualification(
    qualificationId: string,
    memberId: string,
    data: Partial<IAcademicQualification>,
    adminId?: string
  ): Promise<IAcademicQualification | null> {
    const item = await AcademicQualification.findOne({ _id: qualificationId, memberId });
    if (!item) {
      return null;
    }

    const previousStatus = item.verificationStatus;
    const isStatusChanging = data.verificationStatus && data.verificationStatus !== previousStatus;

    if (isStatusChanging) {
      if (data.verificationStatus === 'REJECTED' && !data.rejectionReason?.trim() && !item.rejectionReason?.trim()) {
        throw ApiError.badRequest('Rejection reason is required when status is REJECTED');
      }

      const toStatus = data.verificationStatus as QualificationVerificationStatus;
      const logComment = toStatus === 'REJECTED'
        ? (data.rejectionReason?.trim() || item.rejectionReason || 'رد مدرک تحصیلی')
        : (toStatus === 'APPROVED' ? 'تایید مدرک تحصیلی' : 'بازنشانی وضعیت به در انتظار بررسی');

      item.verificationLogs.push({
        fromStatus: previousStatus,
        toStatus,
        changedBy: adminId ? new Types.ObjectId(adminId) : null,
        changedAt: new Date(),
        comment: logComment,
      });

      item.verificationStatus = toStatus;
      item.verifiedAt = toStatus !== 'PENDING' ? new Date() : null;
      if (adminId) {
        item.verifiedBy = new Types.ObjectId(adminId);
      }
      if (toStatus === 'REJECTED') {
        item.rejectionReason = (data.rejectionReason || item.rejectionReason || '').trim();
      } else if (toStatus === 'APPROVED') {
        item.rejectionReason = '';
      }
    } else if (data.rejectionReason !== undefined) {
      item.rejectionReason = data.rejectionReason.trim();
    }

    const { verificationStatus, verifiedBy, verifiedAt, verificationLogs, ...otherFields } = data as any;
    Object.assign(item, otherFields);

    await item.save();

    return await item.populate([
      { path: 'academicField' },
      { path: 'degreeLevel' },
      { path: 'verifiedBy', select: 'username fullName type' },
      { path: 'verificationLogs.changedBy', select: 'username fullName type' },
    ]);
  }

  private removeUploadedFile(fileUrl?: string): void {
    if (!fileUrl) return;
    const uploadsIdx = fileUrl.indexOf('/uploads/');
    const relativePath =
      uploadsIdx !== -1
        ? fileUrl.slice(uploadsIdx + 1)
        : fileUrl.startsWith('uploads/')
        ? fileUrl
        : null;
    if (!relativePath) return;

    const diskPath = path.join(process.cwd(), relativePath);
    if (fs.existsSync(diskPath)) {
      try {
        fs.unlinkSync(diskPath);
      } catch {
        // Ignore file deletion error
      }
    }
  }

  async deleteQualification(qualificationId: string, memberId: string): Promise<IAcademicQualification | null> {
    const deleted = await AcademicQualification.findOneAndDelete({ _id: qualificationId, memberId });
    if (!deleted) {
      return null;
    }

    this.removeUploadedFile(deleted.certificateFile);

    // Reassign or clear latestAcademicQualifications if it referenced the deleted item
    const member = await Member.findById(memberId).select('latestAcademicQualifications');
    if (member && String(member.latestAcademicQualifications) === String(qualificationId)) {
      const nextLatest = await AcademicQualification.findOne({ memberId })
        .sort({ createdAt: -1 })
        .select('_id');
      await Member.findByIdAndUpdate(memberId, {
        latestAcademicQualifications: nextLatest ? nextLatest._id : null,
      });
    }

    return deleted;
  }

  // --- Member Skill Operations ---
  async findSkillsByMemberId(memberId: string): Promise<IMemberSkill[]> {
    return await MemberSkill.find({ memberId })
      .populate('specializationId')
      .populate('verifiedBy', 'username fullName type')
      .populate('verificationLogs.changedBy', 'username fullName type')
      .sort({ createdAt: -1 });
  }

  async findSkillById(skillId: string, memberId: string): Promise<IMemberSkill | null> {
    return await MemberSkill.findOne({ _id: skillId, memberId })
      .populate('specializationId')
      .populate('verifiedBy', 'username fullName type')
      .populate('verificationLogs.changedBy', 'username fullName type');
  }

  async createSkill(
    data: Partial<IMemberSkill>,
    adminId?: string
  ): Promise<IMemberSkill> {
    const initialStatus: SkillVerificationStatus = data.verificationStatus || 'PENDING';
    if (initialStatus === 'REJECTED' && (!data.rejectionReason || !data.rejectionReason.trim())) {
      throw ApiError.badRequest('Rejection reason is required when status is REJECTED');
    }

    const payload: Partial<IMemberSkill> = {
      ...data,
      verificationStatus: initialStatus,
    };

    if (adminId && initialStatus !== 'PENDING') {
      payload.verifiedBy = new Types.ObjectId(adminId);
      payload.verifiedAt = new Date();
    }

    const initialComment = initialStatus === 'REJECTED'
      ? (data.rejectionReason?.trim() || 'ثبت اولیه مهارت - رد شده')
      : (initialStatus === 'APPROVED'
        ? 'ثبت اولیه مهارت - تایید شده'
        : 'ثبت اولیه مهارت - در انتظار تایید کارشناس');

    payload.verificationLogs = [
      {
        toStatus: initialStatus,
        changedBy: adminId ? new Types.ObjectId(adminId) : null,
        changedAt: new Date(),
        comment: initialComment,
      },
    ];

    const created = new MemberSkill(payload);
    await created.save();

    return await created.populate([
      { path: 'specializationId' },
      { path: 'verifiedBy', select: 'username fullName type' },
      { path: 'verificationLogs.changedBy', select: 'username fullName type' },
    ]);
  }

  async updateSkill(
    skillId: string,
    memberId: string,
    data: Partial<IMemberSkill>,
    adminId?: string
  ): Promise<IMemberSkill | null> {
    const item = await MemberSkill.findOne({ _id: skillId, memberId });
    if (!item) {
      return null;
    }

    const previousStatus = item.verificationStatus;
    const isStatusChanging = data.verificationStatus && data.verificationStatus !== previousStatus;

    if (isStatusChanging) {
      if (data.verificationStatus === 'REJECTED' && !data.rejectionReason?.trim() && !item.rejectionReason?.trim()) {
        throw ApiError.badRequest('Rejection reason is required when status is REJECTED');
      }

      const toStatus = data.verificationStatus as SkillVerificationStatus;
      const logComment = toStatus === 'REJECTED'
        ? (data.rejectionReason?.trim() || item.rejectionReason || 'رد مهارت و گواهینامه')
        : (toStatus === 'APPROVED' ? 'تایید مهارت و گواهینامه' : 'بازنشانی وضعیت به در انتظار بررسی');

      item.verificationLogs.push({
        fromStatus: previousStatus,
        toStatus,
        changedBy: adminId ? new Types.ObjectId(adminId) : null,
        changedAt: new Date(),
        comment: logComment,
      });

      item.verificationStatus = toStatus;
      item.verifiedAt = toStatus !== 'PENDING' ? new Date() : null;
      if (adminId) {
        item.verifiedBy = new Types.ObjectId(adminId);
      }
      if (toStatus === 'REJECTED') {
        item.rejectionReason = (data.rejectionReason || item.rejectionReason || '').trim();
      } else if (toStatus === 'APPROVED') {
        item.rejectionReason = '';
      }
    } else if (data.rejectionReason !== undefined) {
      item.rejectionReason = data.rejectionReason.trim();
    }

    const { verificationStatus, verifiedBy, verifiedAt, verificationLogs, ...otherFields } = data as any;
    Object.assign(item, otherFields);

    await item.save();

    return await item.populate([
      { path: 'specializationId' },
      { path: 'verifiedBy', select: 'username fullName type' },
      { path: 'verificationLogs.changedBy', select: 'username fullName type' },
    ]);
  }

  async deleteSkill(skillId: string, memberId: string): Promise<IMemberSkill | null> {
    const item = await MemberSkill.findOne({ _id: skillId, memberId });
    if (!item) {
      return null;
    }

    this.removeUploadedFile(item.certificateFile);

    return await MemberSkill.findOneAndDelete({ _id: skillId, memberId });
  }

  async findAllSkills(filter: {
    memberId?: string;
    specializationId?: string;
    verificationStatus?: string;
  } = {}): Promise<IMemberSkill[]> {
    const query: Record<string, any> = {};
    if (filter.memberId) query.memberId = filter.memberId;
    if (filter.specializationId) query.specializationId = filter.specializationId;
    if (filter.verificationStatus) query.verificationStatus = filter.verificationStatus;

    return await MemberSkill.find(query)
      .populate('memberId', 'memberCode nationalCode firstName lastName fullName status')
      .populate('specializationId')
      .populate('verifiedBy', 'username fullName type')
      .populate('verificationLogs.changedBy', 'username fullName type')
      .sort({ createdAt: -1 });
  }

  async findSkillByIdGlobal(id: string): Promise<IMemberSkill | null> {
    return await MemberSkill.findById(id)
      .populate('memberId', 'memberCode nationalCode firstName lastName fullName status')
      .populate('specializationId')
      .populate('verifiedBy', 'username fullName type')
      .populate('verificationLogs.changedBy', 'username fullName type');
  }

  // --- Member Sub-Member Operations ---
  async findSubMembersByMemberId(
    memberId: string,
    type?: SubMemberType
  ): Promise<ISubMember[]> {
    const query: FilterQuery<ISubMember> = { memberId };
    if (type) {
      query.type = type;
    }
    return await SubMember.find(query).sort({ createdAt: -1 });
  }

  async findSubMemberById(
    subMemberId: string,
    memberId: string
  ): Promise<ISubMember | null> {
    return await SubMember.findOne({ _id: subMemberId, memberId });
  }

  async createSubMember(data: Partial<ISubMember>): Promise<ISubMember> {
    return await SubMember.create(data);
  }

  async updateSubMember(
    subMemberId: string,
    memberId: string,
    data: Partial<ISubMember>
  ): Promise<ISubMember | null> {
    return await SubMember.findOneAndUpdate(
      { _id: subMemberId, memberId },
      data,
      { new: true, runValidators: true }
    );
  }

  async deleteSubMember(
    subMemberId: string,
    memberId: string
  ): Promise<ISubMember | null> {
    const existing = await SubMember.findOne({ _id: subMemberId, memberId });
    if (!existing) {
      return null;
    }
    this.removeUploadedFile(existing.profileImage);
    return await SubMember.findOneAndDelete({ _id: subMemberId, memberId });
  }

  async syncSubMemberCodesForParent(
    memberId: string,
    newParentMemberCode: string
  ): Promise<void> {
    const subMembers = await SubMember.find({ memberId });
    if (subMembers.length === 0) return;

    const bulkOps = subMembers.map((sub) => ({
      updateOne: {
        filter: { _id: sub._id },
        update: {
          $set: {
            subMemberCode: generateSubMemberCode(newParentMemberCode, sub.nationalCode),
          },
        },
      },
    }));

    await SubMember.bulkWrite(bulkOps);
  }

  async findAllSubMembers(
    filter: FilterQuery<ISubMember> = {},
    skip = 0,
    limit = 20
  ): Promise<ISubMember[]> {
    return await SubMember.find(filter)
      .populate({
        path: 'memberId',
        select:
          'memberCode nationalCode firstName lastName status membershipTypeId natureOfMembership companyInformation profileImage expiryDate',
        populate: [
          { path: 'membershipTypeId', select: 'title code' },
          { path: 'natureOfMembership', select: 'title key' },
          { path: 'companyInformation', select: 'title' },
        ],
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);
  }

  async countSubMembers(filter: FilterQuery<ISubMember> = {}): Promise<number> {
    return await SubMember.countDocuments(filter);
  }

  async findSubMemberByCode(subMemberCode: string): Promise<ISubMember | null> {
    const escaped = subMemberCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return await SubMember.findOne({
      subMemberCode: new RegExp(`^${escaped}$`, 'i'),
    }).populate({
      path: 'memberId',
      populate: [
        { path: 'membershipTypeId' },
        { path: 'natureOfMembership' },
        { path: 'specializationId' },
        { path: 'rankId' },
        { path: 'companyInformation' },
        {
          path: 'addresses',
          populate: [
            { path: 'addressType' },
            { path: 'province' },
            { path: 'city' },
          ],
        },
      ],
    });
  }
}
