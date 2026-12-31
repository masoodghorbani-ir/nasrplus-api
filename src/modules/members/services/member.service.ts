import path from 'path';
import fs from 'fs';
import { MemberRepository } from '../repositories/member.repository';
import { IMember } from '../interfaces/member.interface';
import { IMemberAddress } from '../interfaces/member-address.interface';
import { IMemberTelephone } from '../interfaces/member-telephone.interface';
import { IMemberSkill, SkillVerificationStatus } from '../interfaces/member-skill.interface';
import { ISubMember, SubMemberType } from '../interfaces/sub-member.interface';
import { SubMember } from '../models/sub-member.model';
import {
  canMemberRegisterEmployees,
  generateSubMemberCode,
  getAllowedSubMemberTypes,
  normalizeDigits,
  normalizeSubMemberNationalCode,
  parseSubMemberCode,
} from '../utils/sub-member-code.util';
import { Specialization } from '../../lookup/models/specialization.model';
import { MembershipType } from '../../lookup/models/membership-type.model';
import { Rank } from '../../lookup/models/rank.model';
import { AcademicQualification } from '../../lookup/models/academic-qualification.model';
import { CompanyInformation } from '../../company/models/company-information.model';
import {
  IAcademicQualification,
  QualificationVerificationStatus,
} from '../../lookup/interfaces/academic-qualification.interface';
import { Member } from '../models/member.model';
import { MemberSkill } from '../models/member-skill.model';
import { normalizeMemberCode } from '../utils/excel-parser.util';
import { JwtUtil } from '../../../common/utils/jwt.util';
import { ApiError } from '../../../common/utils/api-error';
import { FilterQuery, Types } from 'mongoose';

export interface MemberFilterOptions {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  membershipTypeId?: string;
  specializationId?: string;
  rankId?: string;
}

export class MemberService {
  private memberRepository: MemberRepository;

  constructor() {
    this.memberRepository = new MemberRepository();
  }

  // --- Public Landing Page Statistics (Aggregate Counts Only) ---
  async getPublicStats() {
    const [
      statusAgg,
      typeAgg,
      subMemberAgg,
      totalCompanies,
      verifiedSkills,
      totalSpecializations,
      allTypes,
    ] = await Promise.all([
      Member.aggregate<{ _id: string; count: number }>([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Member.aggregate<{ _id: Types.ObjectId | null; count: number }>([
        { $group: { _id: '$membershipTypeId', count: { $sum: 1 } } },
      ]),
      SubMember.aggregate<{ _id: string; count: number }>([
        { $group: { _id: '$type', count: { $sum: 1 } } },
      ]),
      CompanyInformation.countDocuments(),
      MemberSkill.countDocuments({ verificationStatus: 'APPROVED' }),
      Specialization.countDocuments({ isActive: { $ne: false } }),
      MembershipType.find({ isActive: { $ne: false } }).select('_id title code').lean(),
    ]);

    let totalMembers = 0;
    let activeMembers = 0;
    for (const item of statusAgg) {
      totalMembers += item.count;
      if (item._id === 'ACTIVE') {
        activeMembers = item.count;
      }
    }

    const typeCountMap = new Map<string, number>();
    for (const item of typeAgg) {
      if (item._id) {
        typeCountMap.set(String(item._id), item.count);
      }
    }

    const membersByType = allTypes
      .map((t: any) => ({
        id: String(t._id),
        title: t.title || 'سایر',
        code: t.code || '',
        count: typeCountMap.get(String(t._id)) || 0,
      }))
      .sort((a, b) => b.count - a.count);

    let familiesCount = 0;
    let employeesCount = 0;
    for (const item of subMemberAgg) {
      if (item._id === 'FAMILY') {
        familiesCount = item.count;
      } else if (item._id === 'EMPLOYEE') {
        employeesCount = item.count;
      }
    }

    const totalSubMembers = familiesCount + employeesCount;
    const totalCoveredPeople = totalMembers + totalSubMembers;

    return {
      totalMembers,
      activeMembers,
      totalCompanies,
      verifiedSkills,
      totalSpecializations,
      subMembers: {
        total: totalSubMembers,
        families: familiesCount,
        employees: employeesCount,
      },
      totalCoveredPeople,
      membersByType,
    };
  }

  // --- Dashboard Analytics ---
  async getDashboardStats() {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const sixtyDaysAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);
    const thirtyDaysAhead = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    // Start of month 5 months ago (covers 6 calendar months including current)
    const sixMonthsStart = new Date(now.getFullYear(), now.getMonth() - 5, 1, 0, 0, 0, 0);

    const calcGrowthPercent = (current: number, previous: number): number | null => {
      if (previous === 0) {
        return current > 0 ? 100 : null;
      }
      return Math.round(((current - previous) / previous) * 100);
    };

    const [
      statusAgg,
      specAgg,
      typeAgg,
      rankAgg,
      monthlyAgg,
      newMembersLast30,
      prevMembers30,
      expiringSoonCount,
      totalCompanies,
      newCompaniesLast30,
      prevCompanies30,
      skillsAgg,
      qualificationsAgg,
      allSpecs,
      allTypes,
      allRanks,
      recentMembers,
      expiringMembers,
    ] = await Promise.all([
      Member.aggregate<{ _id: string; count: number }>([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Member.aggregate<{ _id: Types.ObjectId | null; count: number }>([
        { $match: { specializationId: { $ne: null } } },
        { $group: { _id: '$specializationId', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 8 },
      ]),
      Member.aggregate<{ _id: Types.ObjectId | null; count: number }>([
        { $group: { _id: '$membershipTypeId', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Member.aggregate<{ _id: Types.ObjectId | null; count: number }>([
        { $match: { rankId: { $ne: null } } },
        { $group: { _id: '$rankId', count: { $sum: 1 } } },
      ]),
      Member.aggregate<{ _id: { year: number; month: number }; count: number }>([
        { $match: { createdAt: { $gte: sixMonthsStart } } },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
      ]),
      Member.countDocuments({ createdAt: { $gte: thirtyDaysAgo } }),
      Member.countDocuments({ createdAt: { $gte: sixtyDaysAgo, $lt: thirtyDaysAgo } }),
      Member.countDocuments({
        status: 'ACTIVE',
        expiryDate: { $gte: now, $lte: thirtyDaysAhead },
      }),
      CompanyInformation.countDocuments(),
      CompanyInformation.countDocuments({ createdAt: { $gte: thirtyDaysAgo } }),
      CompanyInformation.countDocuments({ createdAt: { $gte: sixtyDaysAgo, $lt: thirtyDaysAgo } }),
      MemberSkill.aggregate<{ _id: string; count: number }>([
        { $group: { _id: '$verificationStatus', count: { $sum: 1 } } },
      ]),
      AcademicQualification.aggregate<{ _id: string; count: number }>([
        { $match: { memberId: { $ne: null } } },
        { $group: { _id: '$verificationStatus', count: { $sum: 1 } } },
      ]),
      Specialization.find().select('_id title').lean(),
      MembershipType.find().select('_id title').lean(),
      Rank.find().select('_id title level').sort({ level: 1, title: 1 }).lean(),
      Member.find()
        .populate('membershipTypeId', 'title')
        .populate('specializationId', 'title')
        .populate('rankId', 'title level')
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      Member.find({
        status: 'ACTIVE',
        expiryDate: { $gte: now, $lte: thirtyDaysAhead },
      })
        .select('memberCode firstName lastName expiryDate membershipTypeId')
        .populate('membershipTypeId', 'title')
        .sort({ expiryDate: 1 })
        .limit(5)
        .lean(),
    ]);

    const statusMap = new Map<string, number>();
    for (const item of statusAgg) {
      statusMap.set(item._id || 'PENDING', item.count);
    }

    const activeMembers = statusMap.get('ACTIVE') || 0;
    const pendingMembers = statusMap.get('PENDING') || 0;
    const suspendedMembers = statusMap.get('SUSPENDED') || 0;
    const expiredMembers = statusMap.get('EXPIRED') || 0;
    const rejectedMembers = statusMap.get('REJECTED') || 0;
    const totalMembers =
      activeMembers + pendingMembers + suspendedMembers + expiredMembers + rejectedMembers;

    const toVerificationCounts = (agg: Array<{ _id: string; count: number }>) => {
      const map = new Map<string, number>();
      for (const row of agg) {
        map.set(row._id || 'PENDING', row.count);
      }
      const pending = map.get('PENDING') || 0;
      const approved = map.get('APPROVED') || 0;
      const rejected = map.get('REJECTED') || 0;
      return {
        total: pending + approved + rejected,
        pending,
        approved,
        rejected,
      };
    };

    const skillsVerification = toVerificationCounts(skillsAgg);
    const qualificationsVerification = toVerificationCounts(qualificationsAgg);

    const specTitleMap = new Map(allSpecs.map((s) => [String(s._id), s.title]));
    const bySpecialization = specAgg
      .filter((row) => row._id && specTitleMap.has(String(row._id)))
      .map((row) => ({
        id: String(row._id),
        title: specTitleMap.get(String(row._id)) || 'نامشخص',
        count: row.count,
      }));

    const typeTitleMap = new Map(allTypes.map((t) => [String(t._id), t.title]));
    const byMembershipType = typeAgg
      .filter((row) => row._id && typeTitleMap.has(String(row._id)))
      .map((row) => ({
        id: String(row._id),
        title: typeTitleMap.get(String(row._id)) || 'نامشخص',
        count: row.count,
      }));

    const rankCountMap = new Map(rankAgg.map((row) => [String(row._id), row.count]));
    const byRank = allRanks
      .map((r) => ({
        id: String(r._id),
        title: r.title,
        level: r.level ?? null,
        count: rankCountMap.get(String(r._id)) || 0,
      }))
      .filter((r) => r.count > 0);

    // Build contiguous 6-month series
    const monthlyMap = new Map(
      monthlyAgg.map((row) => [`${row._id.year}-${row._id.month}`, row.count])
    );
    const monthlyRegistrations: Array<{ year: number; month: number; count: number }> = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const year = d.getFullYear();
      const month = d.getMonth() + 1;
      monthlyRegistrations.push({
        year,
        month,
        count: monthlyMap.get(`${year}-${month}`) || 0,
      });
    }

    const byStatus = (['ACTIVE', 'PENDING', 'SUSPENDED', 'EXPIRED', 'REJECTED'] as const).map(
      (status) => ({
        status,
        count: statusMap.get(status) || 0,
      })
    );

    return {
      summary: {
        totalMembers,
        activeMembers,
        pendingMembers,
        suspendedMembers,
        expiredMembers,
        rejectedMembers,
        expiringSoonMembers: expiringSoonCount,
        newMembersLast30Days: newMembersLast30,
        membersGrowthPercent: calcGrowthPercent(newMembersLast30, prevMembers30),
        totalCompanies,
        newCompaniesLast30Days: newCompaniesLast30,
        companiesGrowthPercent: calcGrowthPercent(newCompaniesLast30, prevCompanies30),
      },
      verifications: {
        skills: skillsVerification,
        qualifications: qualificationsVerification,
        totalPendingReviews: skillsVerification.pending + qualificationsVerification.pending,
      },
      bySpecialization,
      byMembershipType,
      byRank,
      byStatus,
      monthlyRegistrations,
      recentMembers,
      expiringMembers,
    };
  }

  // --- Member Profile Methods ---
  async getMemberById(id: string): Promise<IMember> {
    const member = await this.memberRepository.findById(id);
    if (!member) {
      throw ApiError.notFound(`Member with ID '${id}' was not found`);
    }
    return member;
  }

  async getMembers(options: MemberFilterOptions = {}) {
    const page = options.page && options.page > 0 ? options.page : 1;
    const limit = options.limit && options.limit > 0 ? options.limit : 20;
    const skip = (page - 1) * limit;

    const filter: FilterQuery<IMember> = {};

    if (options.status) {
      filter.status = options.status;
    }
    if (options.membershipTypeId) {
      filter.membershipTypeId = new Types.ObjectId(options.membershipTypeId);
    }
    if (options.specializationId) {
      filter.specializationId = new Types.ObjectId(options.specializationId);
    }
    if (options.rankId) {
      filter.rankId = new Types.ObjectId(options.rankId);
    }

    if (options.search) {
      const searchRegex = { $regex: options.search, $options: 'i' };
      filter.$or = [
        { memberCode: searchRegex },
        { nationalCode: searchRegex },
        { firstName: searchRegex },
        { lastName: searchRegex },
        { email: searchRegex },
      ];
    }

    const [items, total] = await Promise.all([
      this.memberRepository.find(filter, skip, limit),
      this.memberRepository.count(filter),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  private escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  private async assertUniqueMemberCode(memberCode: string, excludeMemberId?: string): Promise<void> {
    const filter: FilterQuery<IMember> = {
      memberCode: { $regex: new RegExp(`^${this.escapeRegex(memberCode)}$`, 'i') },
    };
    if (excludeMemberId) {
      filter._id = { $ne: excludeMemberId };
    }
    const duplicate = await Member.findOne(filter).select('_id');
    if (duplicate) {
      throw ApiError.conflict('کد عضویت صنف وارد شده قبلاً برای عضو دیگری ثبت شده است');
    }
  }

  private normalizeNationalCodeInput(value: unknown): string | undefined {
    if (value === null || value === undefined) return undefined;
    const cleaned = String(value)
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
      .trim();
    return cleaned || undefined;
  }

  private async assertUniqueNationalCodePerMembershipType(
    nationalCode: string | undefined,
    membershipTypeId: unknown,
    excludeMemberId?: string
  ): Promise<void> {
    if (!nationalCode || !membershipTypeId) return;

    const resolvedTypeId =
      typeof membershipTypeId === 'object' && membershipTypeId !== null && '_id' in membershipTypeId
        ? (membershipTypeId as { _id: Types.ObjectId | string })._id
        : membershipTypeId;

    if (!Types.ObjectId.isValid(String(resolvedTypeId))) return;

    const filter: FilterQuery<IMember> = {
      nationalCode,
      membershipTypeId: new Types.ObjectId(String(resolvedTypeId)),
    };
    if (excludeMemberId) {
      filter._id = { $ne: excludeMemberId };
    }

    const duplicate = await Member.findOne(filter).select('_id');
    if (duplicate) {
      throw ApiError.conflict('این کد ملی قبلاً برای همین نوع عضویت ثبت شده است');
    }
  }

  async createMember(data: Partial<IMember>): Promise<IMember> {
    const normalizedCode = normalizeMemberCode(data.memberCode);
    if (!normalizedCode) {
      throw ApiError.badRequest('کد عضویت صنف الزامی است');
    }
    await this.assertUniqueMemberCode(normalizedCode);
    data.memberCode = normalizedCode;

    const normalizedNationalCode = this.normalizeNationalCodeInput(data.nationalCode);
    if (normalizedNationalCode) {
      await this.assertUniqueNationalCodePerMembershipType(
        normalizedNationalCode,
        data.membershipTypeId
      );
      data.nationalCode = normalizedNationalCode;
    } else {
      delete data.nationalCode;
    }

    // Default portal password to nationalCode when not explicitly provided
    if (!data.password && data.nationalCode) {
      data.password = data.nationalCode;
    }
    return await this.memberRepository.create(data);
  }

  async updateMember(
    id: string,
    data: Partial<IMember>,
    options: { isSuperAdmin?: boolean } = {}
  ): Promise<IMember> {
    // Password changes must go through the dedicated change-password route
    const { password: _password, memberCode, nationalCode, ...rest } = data as Partial<IMember> & {
      password?: string;
    };
    const safeData: Partial<IMember> = { ...rest };

    let existing: IMember | null = null;
    const loadExisting = async (): Promise<IMember> => {
      if (!existing) {
        existing = await this.memberRepository.findById(id);
        if (!existing) {
          throw ApiError.notFound(`Member with ID '${id}' was not found`);
        }
      }
      return existing;
    };

    if (memberCode !== undefined) {
      const current = await loadExisting();
      const normalizedCode = normalizeMemberCode(memberCode);
      if (normalizedCode !== current.memberCode) {
        // Only superadmin can modify memberCode
        if (!options.isSuperAdmin) {
          throw ApiError.forbidden('فقط سوپر ادمین مجاز به ویرایش کد عضویت صنف است');
        }
        if (!normalizedCode) {
          throw ApiError.badRequest('کد عضویت صنف الزامی است');
        }
        await this.assertUniqueMemberCode(normalizedCode, id);
        safeData.memberCode = normalizedCode;
      }
    }

    if (nationalCode !== undefined || safeData.membershipTypeId !== undefined) {
      const current = await loadExisting();
      const normalizedNationalCode =
        nationalCode !== undefined
          ? this.normalizeNationalCodeInput(nationalCode)
          : current.nationalCode;
      const effectiveMembershipTypeId = safeData.membershipTypeId ?? current.membershipTypeId;

      if (normalizedNationalCode) {
        await this.assertUniqueNationalCodePerMembershipType(
          normalizedNationalCode,
          effectiveMembershipTypeId,
          id
        );
      }

      if (nationalCode !== undefined) {
        safeData.nationalCode = normalizedNationalCode;
      }
    }

    const updated = await this.memberRepository.updateById(id, safeData);
    if (!updated) {
      throw ApiError.notFound(`Member with ID '${id}' was not found`);
    }

    // Keep all sub-member membership codes synchronized if parent's memberCode changed
    if (safeData.memberCode) {
      await this.memberRepository.syncSubMemberCodesForParent(id, updated.memberCode);
    }

    return updated;
  }

  async deleteMember(id: string): Promise<IMember> {
    const member = await this.getMemberById(id);
    const deleted = await this.memberRepository.deleteById(id);
    if (!deleted) {
      throw ApiError.notFound(`Member with ID '${id}' was not found`);
    }

    if (member.profileImage && member.profileImage.startsWith('/uploads/')) {
      const diskPath = path.join(process.cwd(), member.profileImage.replace(/^\//, ''));
      if (fs.existsSync(diskPath)) {
        try {
          fs.unlinkSync(diskPath);
        } catch {
          // Ignore file deletion error
        }
      }
    }

    return deleted;
  }

  // --- Member Profile Photo Methods ---
  async uploadMemberPhoto(id: string, file: Express.Multer.File): Promise<IMember> {
    const member = await this.getMemberById(id);

    // Remove old local photo file if present
    if (member.profileImage && member.profileImage.startsWith('/uploads/')) {
      const oldDiskPath = path.join(process.cwd(), member.profileImage.replace(/^\//, ''));
      if (fs.existsSync(oldDiskPath)) {
        try {
          fs.unlinkSync(oldDiskPath);
        } catch {
          // Ignore file deletion error
        }
      }
    }

    const relativePath = `/uploads/members/photos/${file.filename}`;
    const updated = await this.memberRepository.updateById(id, { profileImage: relativePath });
    if (!updated) {
      throw ApiError.notFound(`Member with ID '${id}' was not found`);
    }
    return updated;
  }

  async deleteMemberPhoto(id: string): Promise<IMember> {
    const member = await this.getMemberById(id);

    if (member.profileImage && member.profileImage.startsWith('/uploads/')) {
      const diskPath = path.join(process.cwd(), member.profileImage.replace(/^\//, ''));
      if (fs.existsSync(diskPath)) {
        try {
          fs.unlinkSync(diskPath);
        } catch {
          // Ignore file deletion error
        }
      }
    }

    const updated = await this.memberRepository.updateById(id, { profileImage: '' });
    if (!updated) {
      throw ApiError.notFound(`Member with ID '${id}' was not found`);
    }
    return updated;
  }

  // --- Member Address Methods ---
  async getMemberAddresses(memberId: string): Promise<IMemberAddress[]> {
    await this.getMemberById(memberId); // ensure member exists
    return await this.memberRepository.findAddressesByMemberId(memberId);
  }

  async addMemberAddress(memberId: string, addressData: Partial<IMemberAddress>): Promise<IMemberAddress> {
    await this.getMemberById(memberId);
    return await this.memberRepository.createAddress({
      ...addressData,
      membershipId: new Types.ObjectId(memberId),
    });
  }

  async updateMemberAddress(
    memberId: string,
    addressId: string,
    addressData: Partial<IMemberAddress>
  ): Promise<IMemberAddress> {
    await this.getMemberById(memberId);
    const updated = await this.memberRepository.updateAddress(addressId, memberId, addressData);
    if (!updated) {
      throw ApiError.notFound(`Address with ID '${addressId}' not found for member '${memberId}'`);
    }
    return updated;
  }

  async deleteMemberAddress(memberId: string, addressId: string): Promise<IMemberAddress> {
    await this.getMemberById(memberId);
    const deleted = await this.memberRepository.deleteAddress(addressId, memberId);
    if (!deleted) {
      throw ApiError.notFound(`Address with ID '${addressId}' not found for member '${memberId}'`);
    }
    return deleted;
  }

  // --- Member Telephone Methods ---
  async getMemberTelephones(memberId: string): Promise<IMemberTelephone[]> {
    await this.getMemberById(memberId);
    return await this.memberRepository.findTelephonesByMemberId(memberId);
  }

  async addMemberTelephone(memberId: string, telephoneData: Partial<IMemberTelephone>): Promise<IMemberTelephone> {
    await this.getMemberById(memberId);
    return await this.memberRepository.createTelephone({
      ...telephoneData,
      membershipId: new Types.ObjectId(memberId),
    });
  }

  async updateMemberTelephone(
    memberId: string,
    telephoneId: string,
    telephoneData: Partial<IMemberTelephone>
  ): Promise<IMemberTelephone> {
    await this.getMemberById(memberId);
    const updated = await this.memberRepository.updateTelephone(telephoneId, memberId, telephoneData);
    if (!updated) {
      throw ApiError.notFound(`Telephone with ID '${telephoneId}' not found for member '${memberId}'`);
    }
    return updated;
  }

  async deleteMemberTelephone(memberId: string, telephoneId: string): Promise<IMemberTelephone> {
    await this.getMemberById(memberId);
    const deleted = await this.memberRepository.deleteTelephone(telephoneId, memberId);
    if (!deleted) {
      throw ApiError.notFound(`Telephone with ID '${telephoneId}' not found for member '${memberId}'`);
    }
    return deleted;
  }

  // --- Member Academic Qualification Methods ---
  async getMemberAcademicQualifications(memberId: string): Promise<IAcademicQualification[]> {
    await this.getMemberById(memberId);
    return await this.memberRepository.findQualificationsByMemberId(memberId);
  }

  private parseOptionalNumber(value: unknown): number | undefined {
    if (value === undefined || value === null || value === '') return undefined;
    const num = Number(value);
    return isNaN(num) ? undefined : num;
  }

  private removeLocalFileIfExists(fileUrl?: string): void {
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

  async addMemberAcademicQualification(
    memberId: string,
    data: Partial<IAcademicQualification> & { removeCertificate?: string | boolean },
    file?: Express.Multer.File,
    adminId?: string
  ): Promise<IAcademicQualification> {
    const member = await this.getMemberById(memberId);

    const payload: Partial<IAcademicQualification> = {
      ...data,
      startYear: this.parseOptionalNumber(data.startYear),
      graduationYear: this.parseOptionalNumber(data.graduationYear),
      gpa: this.parseOptionalNumber(data.gpa),
      memberId: new Types.ObjectId(memberId),
    };

    if (file) {
      payload.certificateFile = `/uploads/members/certificates/${file.filename}`;
    }

    const created = await this.memberRepository.createQualification(payload, adminId);

    // If member has no latestAcademicQualifications set, link this one
    if (!member.latestAcademicQualifications) {
      await this.memberRepository.updateById(memberId, {
        latestAcademicQualifications: created._id,
      });
    }

    return created;
  }

  async updateMemberAcademicQualification(
    memberId: string,
    qualificationId: string,
    data: Partial<IAcademicQualification> & { removeCertificate?: string | boolean },
    file?: Express.Multer.File,
    adminId?: string
  ): Promise<IAcademicQualification> {
    await this.getMemberById(memberId);

    const existing = await this.memberRepository.findQualificationById(qualificationId, memberId);
    if (!existing) {
      throw ApiError.notFound(
        `Academic qualification with ID '${qualificationId}' not found for member '${memberId}'`
      );
    }

    const { removeCertificate, ...rest } = data;
    const payload: Partial<IAcademicQualification> = { ...rest };

    if ('startYear' in rest) {
      payload.startYear = this.parseOptionalNumber(rest.startYear);
    }
    if ('graduationYear' in rest) {
      payload.graduationYear = this.parseOptionalNumber(rest.graduationYear);
    }
    if ('gpa' in rest) {
      payload.gpa = this.parseOptionalNumber(rest.gpa);
    }

    const shouldRemoveCert = removeCertificate === true || removeCertificate === 'true';
    if (file) {
      this.removeLocalFileIfExists(existing.certificateFile);
      payload.certificateFile = `/uploads/members/certificates/${file.filename}`;
    } else if (shouldRemoveCert) {
      this.removeLocalFileIfExists(existing.certificateFile);
      payload.certificateFile = '';
    }

    const updated = await this.memberRepository.updateQualification(
      qualificationId,
      memberId,
      payload,
      adminId
    );
    if (!updated) {
      throw ApiError.notFound(
        `Academic qualification with ID '${qualificationId}' not found for member '${memberId}'`
      );
    }
    return updated;
  }

  async deleteMemberAcademicQualification(
    memberId: string,
    qualificationId: string
  ): Promise<IAcademicQualification> {
    await this.getMemberById(memberId);
    const deleted = await this.memberRepository.deleteQualification(qualificationId, memberId);
    if (!deleted) {
      throw ApiError.notFound(
        `Academic qualification with ID '${qualificationId}' not found for member '${memberId}'`
      );
    }
    this.removeLocalFileIfExists(deleted.certificateFile);
    return deleted;
  }

  async verifyMemberAcademicQualification(
    memberId: string,
    qualificationId: string,
    status: QualificationVerificationStatus,
    rejectionReason?: string,
    adminId?: string,
    comment?: string
  ): Promise<IAcademicQualification> {
    await this.getMemberById(memberId);
    const item = await this.memberRepository.findQualificationById(qualificationId, memberId);
    if (!item) {
      throw ApiError.notFound(
        `Academic qualification with ID '${qualificationId}' not found for member '${memberId}'`
      );
    }

    if (!['PENDING', 'APPROVED', 'REJECTED'].includes(status)) {
      throw ApiError.badRequest('Invalid verification status. Allowed: PENDING, APPROVED, REJECTED');
    }

    if (status === 'REJECTED' && (!rejectionReason || !rejectionReason.trim())) {
      throw ApiError.badRequest('Rejection reason is required when status is REJECTED');
    }

    const fromStatus = item.verificationStatus;
    const statusTextFa = status === 'APPROVED' ? 'تایید شده' : (status === 'REJECTED' ? 'رد شده' : 'در انتظار بررسی');
    const finalComment = comment?.trim() || (status === 'REJECTED' ? rejectionReason!.trim() : `تغییر وضعیت به ${statusTextFa}`);

    item.verificationLogs.push({
      fromStatus,
      toStatus: status,
      changedBy: adminId ? new Types.ObjectId(adminId) : null,
      changedAt: new Date(),
      comment: finalComment,
    });

    item.verificationStatus = status;
    item.verifiedAt = status !== 'PENDING' ? new Date() : null;
    if (adminId) {
      item.verifiedBy = new Types.ObjectId(adminId);
    }
    if (status === 'REJECTED') {
      item.rejectionReason = rejectionReason!.trim();
    } else if (status === 'APPROVED') {
      item.rejectionReason = '';
    }

    await item.save();

    return await item.populate([
      { path: 'academicField' },
      { path: 'degreeLevel' },
      { path: 'verifiedBy', select: 'username fullName type' },
      { path: 'verificationLogs.changedBy', select: 'username fullName type' },
    ]);
  }

  // --- Member Skills Methods ---
  async getMemberSkills(memberId: string): Promise<IMemberSkill[]> {
    await this.getMemberById(memberId);
    return await this.memberRepository.findSkillsByMemberId(memberId);
  }

  async getMemberSkillById(memberId: string, skillId: string): Promise<IMemberSkill> {
    await this.getMemberById(memberId);
    const skill = await this.memberRepository.findSkillById(skillId, memberId);
    if (!skill) {
      throw ApiError.notFound(`Member skill with ID '${skillId}' not found for member '${memberId}'`);
    }
    return skill;
  }

  async addMemberSkill(
    memberId: string,
    data: any,
    file?: Express.Multer.File,
    adminId?: string
  ): Promise<IMemberSkill> {
    await this.getMemberById(memberId);

    // Validate specialization exists
    if (!data.specializationId || !Types.ObjectId.isValid(data.specializationId)) {
      throw ApiError.badRequest('Valid specialization reference ID is required');
    }
    const specialization = await Specialization.findById(data.specializationId);
    if (!specialization) {
      throw ApiError.notFound(`Specialization with ID '${data.specializationId}' was not found`);
    }

    // Validate start date
    if (!data.startDate) {
      throw ApiError.badRequest('Activity start date is required');
    }
    const parsedStartDate = new Date(data.startDate);
    if (isNaN(parsedStartDate.getTime())) {
      throw ApiError.badRequest('Invalid activity start date format');
    }

    // Validate self assessment percentage (1 to 100)
    const rawPercentage = data.selfAssessmentPercentage ?? data.skillLevel;
    if (rawPercentage === undefined || rawPercentage === null || rawPercentage === '') {
      throw ApiError.badRequest('Self-assessment percentage (1 to 100) is required');
    }
    const percentage = Number(rawPercentage);
    if (isNaN(percentage) || percentage < 1 || percentage > 100) {
      throw ApiError.badRequest('Self-assessment percentage must be a number between 1 and 100');
    }

    // Parse boolean hasCertificate
    let hasCert = data.hasCertificate;
    if (typeof hasCert === 'string') {
      hasCert = hasCert.toLowerCase() === 'true' || hasCert === '1';
    } else {
      hasCert = Boolean(hasCert);
    }

    // Handle certificate file
    let certificateFile = (data.certificateFile || '').trim();
    if (file) {
      certificateFile = `/uploads/members/certificates/${file.filename}`;
      hasCert = true;
    } else if (hasCert && !certificateFile) {
      throw ApiError.badRequest('Certificate file is required when certificate is claimed (hasCertificate is true)');
    }

    const payload: Partial<IMemberSkill> = {
      memberId: new Types.ObjectId(memberId),
      specializationId: new Types.ObjectId(data.specializationId),
      startDate: parsedStartDate,
      selfAssessmentPercentage: percentage,
      hasCertificate: hasCert,
      certificateFile,
      certificateTitle: (data.certificateTitle || '').trim(),
      description: (data.description || '').trim(),
      verificationStatus: data.verificationStatus || 'PENDING',
      rejectionReason: data.rejectionReason || '',
    };

    return await this.memberRepository.createSkill(payload, adminId);
  }

  async updateMemberSkill(
    memberId: string,
    skillId: string,
    data: any,
    file?: Express.Multer.File,
    adminId?: string
  ): Promise<IMemberSkill> {
    await this.getMemberById(memberId);
    const existing = await this.memberRepository.findSkillById(skillId, memberId);
    if (!existing) {
      throw ApiError.notFound(`Member skill with ID '${skillId}' not found for member '${memberId}'`);
    }

    const updatePayload: Partial<IMemberSkill> = {};

    if (data.specializationId) {
      if (!Types.ObjectId.isValid(data.specializationId)) {
        throw ApiError.badRequest('Invalid specialization ID format');
      }
      const specialization = await Specialization.findById(data.specializationId);
      if (!specialization) {
        throw ApiError.notFound(`Specialization with ID '${data.specializationId}' was not found`);
      }
      updatePayload.specializationId = new Types.ObjectId(data.specializationId);
    }

    if (data.startDate) {
      const parsedStartDate = new Date(data.startDate);
      if (isNaN(parsedStartDate.getTime())) {
        throw ApiError.badRequest('Invalid activity start date format');
      }
      updatePayload.startDate = parsedStartDate;
    }

    const rawPercentage = data.selfAssessmentPercentage ?? data.skillLevel;
    if (rawPercentage !== undefined && rawPercentage !== null && rawPercentage !== '') {
      const percentage = Number(rawPercentage);
      if (isNaN(percentage) || percentage < 1 || percentage > 100) {
        throw ApiError.badRequest('Self-assessment percentage must be a number between 1 and 100');
      }
      updatePayload.selfAssessmentPercentage = percentage;
    }

    if (data.hasCertificate !== undefined) {
      let hasCert = data.hasCertificate;
      if (typeof hasCert === 'string') {
        hasCert = hasCert.toLowerCase() === 'true' || hasCert === '1';
      } else {
        hasCert = Boolean(hasCert);
      }
      updatePayload.hasCertificate = hasCert;
    }

    if (data.certificateTitle !== undefined) {
      updatePayload.certificateTitle = data.certificateTitle.trim();
    }

    if (data.description !== undefined) {
      updatePayload.description = data.description.trim();
    }

    if (data.verificationStatus !== undefined) {
      updatePayload.verificationStatus = data.verificationStatus;
    }

    if (data.rejectionReason !== undefined) {
      updatePayload.rejectionReason = data.rejectionReason;
    }

    if (file) {
      // Remove old certificate file if present
      if (existing.certificateFile && existing.certificateFile.startsWith('/uploads/')) {
        const diskPath = path.join(process.cwd(), existing.certificateFile.replace(/^\//, ''));
        if (fs.existsSync(diskPath)) {
          try {
            fs.unlinkSync(diskPath);
          } catch {
            // Ignore file deletion error
          }
        }
      }
      updatePayload.certificateFile = `/uploads/members/certificates/${file.filename}`;
      updatePayload.hasCertificate = true;
    } else if (data.certificateFile !== undefined) {
      updatePayload.certificateFile = data.certificateFile.trim();
    }

    const updated = await this.memberRepository.updateSkill(
      skillId,
      memberId,
      updatePayload,
      adminId
    );
    if (!updated) {
      throw ApiError.notFound(`Member skill with ID '${skillId}' not found for member '${memberId}'`);
    }
    return updated;
  }

  async deleteMemberSkill(memberId: string, skillId: string): Promise<IMemberSkill> {
    await this.getMemberById(memberId);
    const deleted = await this.memberRepository.deleteSkill(skillId, memberId);
    if (!deleted) {
      throw ApiError.notFound(`Member skill with ID '${skillId}' not found for member '${memberId}'`);
    }
    return deleted;
  }

  async uploadSkillCertificate(
    memberId: string,
    skillId: string,
    file: Express.Multer.File,
    adminId?: string
  ): Promise<IMemberSkill> {
    await this.getMemberById(memberId);
    const skill = await this.memberRepository.findSkillById(skillId, memberId);
    if (!skill) {
      throw ApiError.notFound(`Member skill with ID '${skillId}' not found for member '${memberId}'`);
    }

    // Remove old certificate file if present
    if (skill.certificateFile && skill.certificateFile.startsWith('/uploads/')) {
      const diskPath = path.join(process.cwd(), skill.certificateFile.replace(/^\//, ''));
      if (fs.existsSync(diskPath)) {
        try {
          fs.unlinkSync(diskPath);
        } catch {
          // Ignore file deletion error
        }
      }
    }

    const relativePath = `/uploads/members/certificates/${file.filename}`;
    const previousStatus = skill.verificationStatus;

    skill.certificateFile = relativePath;
    skill.hasCertificate = true;
    skill.verificationStatus = 'PENDING';
    skill.verifiedAt = null;
    skill.verifiedBy = null;
    skill.rejectionReason = '';

    skill.verificationLogs.push({
      fromStatus: previousStatus,
      toStatus: 'PENDING',
      changedBy: adminId ? new Types.ObjectId(adminId) : null,
      changedAt: new Date(),
      comment: 'بارگذاری تصویر گواهینامه - در انتظار تایید کارشناس',
    });

    await skill.save();

    return await skill.populate([
      { path: 'specializationId' },
      { path: 'verifiedBy', select: 'username fullName type' },
      { path: 'verificationLogs.changedBy', select: 'username fullName type' },
    ]);
  }

  async deleteSkillCertificate(memberId: string, skillId: string): Promise<IMemberSkill> {
    await this.getMemberById(memberId);
    const skill = await this.memberRepository.findSkillById(skillId, memberId);
    if (!skill) {
      throw ApiError.notFound(`Member skill with ID '${skillId}' not found for member '${memberId}'`);
    }

    if (skill.certificateFile && skill.certificateFile.startsWith('/uploads/')) {
      const diskPath = path.join(process.cwd(), skill.certificateFile.replace(/^\//, ''));
      if (fs.existsSync(diskPath)) {
        try {
          fs.unlinkSync(diskPath);
        } catch {
          // Ignore file deletion error
        }
      }
    }

    skill.certificateFile = '';
    skill.hasCertificate = false;
    await skill.save();

    return await skill.populate([
      { path: 'specializationId' },
      { path: 'verifiedBy', select: 'username fullName type' },
      { path: 'verificationLogs.changedBy', select: 'username fullName type' },
    ]);
  }

  async verifyMemberSkill(
    memberId: string,
    skillId: string,
    status: SkillVerificationStatus,
    rejectionReason?: string,
    adminId?: string,
    comment?: string
  ): Promise<IMemberSkill> {
    await this.getMemberById(memberId);
    const item = await this.memberRepository.findSkillById(skillId, memberId);
    if (!item) {
      throw ApiError.notFound(`Member skill with ID '${skillId}' not found for member '${memberId}'`);
    }

    if (!['PENDING', 'APPROVED', 'REJECTED'].includes(status)) {
      throw ApiError.badRequest('Invalid verification status. Allowed: PENDING, APPROVED, REJECTED');
    }

    if (status === 'REJECTED' && (!rejectionReason || !rejectionReason.trim())) {
      throw ApiError.badRequest('Rejection reason is required when status is REJECTED');
    }

    const fromStatus = item.verificationStatus;
    const statusTextFa = status === 'APPROVED' ? 'تایید شده' : (status === 'REJECTED' ? 'رد شده' : 'در انتظار بررسی');
    const finalComment = comment?.trim() || (status === 'REJECTED' ? rejectionReason!.trim() : `تغییر وضعیت به ${statusTextFa}`);

    item.verificationLogs.push({
      fromStatus,
      toStatus: status,
      changedBy: adminId ? new Types.ObjectId(adminId) : null,
      changedAt: new Date(),
      comment: finalComment,
    });

    item.verificationStatus = status;
    item.verifiedAt = status !== 'PENDING' ? new Date() : null;
    if (adminId) {
      item.verifiedBy = new Types.ObjectId(adminId);
    }
    if (status === 'REJECTED') {
      item.rejectionReason = rejectionReason!.trim();
    } else if (status === 'APPROVED') {
      item.rejectionReason = '';
    }

    await item.save();

    return await item.populate([
      { path: 'specializationId' },
      { path: 'verifiedBy', select: 'username fullName type' },
      { path: 'verificationLogs.changedBy', select: 'username fullName type' },
    ]);
  }

  // --- Global Member Skills Methods (Expert Desk) ---
  async getAllSkills(filter: {
    memberId?: string;
    specializationId?: string;
    verificationStatus?: string;
  } = {}): Promise<IMemberSkill[]> {
    return await this.memberRepository.findAllSkills(filter);
  }

  async getSkillByIdGlobal(id: string): Promise<IMemberSkill> {
    const item = await this.memberRepository.findSkillByIdGlobal(id);
    if (!item) {
      throw ApiError.notFound(`Member skill with ID '${id}' was not found`);
    }
    return item;
  }

  async verifySkillGlobal(
    id: string,
    status: SkillVerificationStatus,
    rejectionReason?: string,
    adminId?: string,
    comment?: string
  ): Promise<IMemberSkill> {
    const item = await this.memberRepository.findSkillByIdGlobal(id);
    if (!item) {
      throw ApiError.notFound(`Member skill with ID '${id}' was not found`);
    }

    if (!['PENDING', 'APPROVED', 'REJECTED'].includes(status)) {
      throw ApiError.badRequest('Invalid verification status. Allowed: PENDING, APPROVED, REJECTED');
    }

    if (status === 'REJECTED' && (!rejectionReason || !rejectionReason.trim())) {
      throw ApiError.badRequest('Rejection reason is required when status is REJECTED');
    }

    const fromStatus = item.verificationStatus;
    const statusTextFa = status === 'APPROVED' ? 'تایید شده' : (status === 'REJECTED' ? 'رد شده' : 'در انتظار بررسی');
    const finalComment = comment?.trim() || (status === 'REJECTED' ? rejectionReason!.trim() : `تغییر وضعیت به ${statusTextFa}`);

    item.verificationLogs.push({
      fromStatus,
      toStatus: status,
      changedBy: adminId ? new Types.ObjectId(adminId) : null,
      changedAt: new Date(),
      comment: finalComment,
    });

    item.verificationStatus = status;
    item.verifiedAt = status !== 'PENDING' ? new Date() : null;
    if (adminId) {
      item.verifiedBy = new Types.ObjectId(adminId);
    }
    if (status === 'REJECTED') {
      item.rejectionReason = rejectionReason!.trim();
    } else if (status === 'APPROVED') {
      item.rejectionReason = '';
    }

    await item.save();

    return await item.populate([
      { path: 'memberId', select: 'memberCode nationalCode firstName lastName fullName status' },
      { path: 'specializationId' },
      { path: 'verifiedBy', select: 'username fullName type' },
      { path: 'verificationLogs.changedBy', select: 'username fullName type' },
    ]);
  }

  // --- Member Portal Authentication ---
  async portalLogin(
    memberCode: string,
    password: string
  ): Promise<{ token: string; member: IMember }> {
    if (!memberCode || !password) {
      throw ApiError.badRequest('کد عضویت و رمز عبور الزامی است');
    }

    const cleanMemberCode = String(memberCode)
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
      .trim();

    const cleanPassword = String(password)
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
      .trim();

    const member = await Member.findOne({
      memberCode: { $regex: new RegExp(`^${cleanMemberCode}$`, 'i') },
    }).select('+password');

    if (!member) {
      throw ApiError.notFound('عضوی با این کد عضویت در سامانه یافت نشد');
    }

    let isPasswordValid = false;

    if (member.password) {
      isPasswordValid = await member.comparePassword(cleanPassword);
    } else if (member.nationalCode) {
      // Legacy members without hashed password: accept nationalCode once, then persist hash
      const memberNational = String(member.nationalCode)
        .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
        .trim();

      if (memberNational === cleanPassword) {
        isPasswordValid = true;
        member.password = cleanPassword;
        await member.save();
      }
    }

    if (!isPasswordValid) {
      throw ApiError.unauthorized('رمز عبور وارد شده صحیح نیست');
    }

    const populated = await this.memberRepository.findById(member._id.toString());
    if (!populated) {
      throw ApiError.notFound('اطلاعات تفصیلی عضو یافت نشد');
    }

    const token = JwtUtil.sign({
      id: member._id.toString(),
      memberCode: member.memberCode,
      type: 'MEMBER',
    });

    return {
      token,
      member: populated,
    };
  }

  async changePassword(
    memberId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    if (!currentPassword || !newPassword) {
      throw ApiError.badRequest('رمز عبور فعلی و رمز عبور جدید الزامی است');
    }

    if (String(newPassword).trim().length < 6) {
      throw ApiError.badRequest('رمز عبور جدید باید حداقل ۶ کاراکتر باشد');
    }

    const member = await Member.findById(memberId).select('+password');
    if (!member) {
      throw ApiError.notFound('عضو یافت نشد');
    }

    const cleanCurrent = String(currentPassword)
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
      .trim();

    let isCurrentValid = false;

    if (member.password) {
      isCurrentValid = await member.comparePassword(cleanCurrent);
    } else if (member.nationalCode) {
      const memberNational = String(member.nationalCode)
        .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
        .trim();
      isCurrentValid = memberNational === cleanCurrent;
    }

    if (!isCurrentValid) {
      throw ApiError.unauthorized('رمز عبور فعلی صحیح نیست');
    }

    member.password = String(newPassword).trim();
    await member.save();
  }

  /** Admin reset: set a member portal password without the current password */
  async setPassword(memberId: string, newPassword: string): Promise<void> {
    const cleanNew = String(newPassword || '')
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
      .trim();

    if (cleanNew.length < 6) {
      throw ApiError.badRequest('رمز عبور جدید باید حداقل ۶ کاراکتر باشد');
    }

    const member = await Member.findById(memberId).select('+password');
    if (!member) {
      throw ApiError.notFound('عضو یافت نشد');
    }

    member.password = cleanNew;
    await member.save();
  }

  // =========================================================================
  // Member Sub-Members (Employees & Family) Methods
  // =========================================================================

  private removeLocalSubMemberFile(filePath?: string): void {
    if (filePath && filePath.startsWith('/uploads/')) {
      const diskPath = path.join(process.cwd(), filePath.replace(/^\//, ''));
      if (fs.existsSync(diskPath)) {
        try {
          fs.unlinkSync(diskPath);
        } catch {
          // Ignore file removal error
        }
      }
    }
  }

  private removeUploadedTempFile(file?: Express.Multer.File): void {
    if (file?.path && fs.existsSync(file.path)) {
      try {
        fs.unlinkSync(file.path);
      } catch {
        // Ignore file removal error
      }
    }
  }

  async getMemberSubMembers(
    memberId: string,
    type?: string
  ): Promise<{
    items: ISubMember[];
    allowedTypes: SubMemberType[];
    canAddEmployees: boolean;
  }> {
    const member = await this.getMemberById(memberId);
    const allowedTypes = getAllowedSubMemberTypes(member.membershipTypeId);
    const canAddEmployees = canMemberRegisterEmployees(member.membershipTypeId);

    const normalizedType =
      type && (type === 'FAMILY' || type === 'EMPLOYEE')
        ? (type as SubMemberType)
        : undefined;

    const items = await this.memberRepository.findSubMembersByMemberId(
      memberId,
      normalizedType
    );

    return { items, allowedTypes, canAddEmployees };
  }

  async getMemberSubMemberById(
    memberId: string,
    subMemberId: string
  ): Promise<ISubMember> {
    await this.getMemberById(memberId);
    const subMember = await this.memberRepository.findSubMemberById(subMemberId, memberId);
    if (!subMember) {
      throw ApiError.notFound('عضو زیرمجموعه مورد نظر یافت نشد');
    }
    return subMember;
  }

  async addMemberSubMember(
    memberId: string,
    data: Partial<ISubMember> & { birthDate?: string | Date | null },
    file?: Express.Multer.File
  ): Promise<ISubMember> {
    try {
      const member = await this.getMemberById(memberId);

      // 1. Validate sub-member type & parent eligibility
      const type = String(data.type || 'FAMILY').trim().toUpperCase() as SubMemberType;
      if (type !== 'FAMILY' && type !== 'EMPLOYEE') {
        throw ApiError.badRequest('نوع زیرمجموعه نامعتبر است. فقط خانواده یا کارکنان مجاز است');
      }

      if (type === 'EMPLOYEE' && !canMemberRegisterEmployees(member.membershipTypeId)) {
        throw ApiError.forbidden(
          'فقط اعضای با نوع عضویت «شرکت» یا «فروشگاه» مجاز به ثبت زیرمجموعه از نوع کارکنان هستند'
        );
      }

      // 2. Validate required identity fields
      const firstName = String(data.firstName || '').trim();
      const lastName = String(data.lastName || '').trim();
      if (!firstName) {
        throw ApiError.badRequest('نام عضو زیرمجموعه الزامی است');
      }
      if (!lastName) {
        throw ApiError.badRequest('نام خانوادگی عضو زیرمجموعه الزامی است');
      }

      const nationalCode = normalizeSubMemberNationalCode(data.nationalCode);
      if (!nationalCode) {
        throw ApiError.badRequest('کد ملی باید دقیقاً ۱۰ رقم عددی باشد');
      }

      // 3. Check duplicate nationalCode for this parent member
      const existingDuplicate = await SubMember.findOne({
        memberId: new Types.ObjectId(memberId),
        nationalCode,
      }).select('_id');

      if (existingDuplicate) {
        throw ApiError.conflict('این کد ملی قبلاً به عنوان زیرمجموعه این عضو ثبت شده است');
      }

      // 4. Generate deterministic reversible sub-member code
      const subMemberCode = generateSubMemberCode(member.memberCode, nationalCode);

      // Check global uniqueness of subMemberCode just in case
      const existingCode = await SubMember.findOne({ subMemberCode }).select('_id');
      if (existingCode) {
        throw ApiError.conflict('کد عضویت تولید شده برای این زیرمجموعه تکراری است');
      }

      // 5. Optional fields
      const fatherName = data.fatherName ? String(data.fatherName).trim() : '';
      let birthDate: Date | null = null;
      if (data.birthDate && String(data.birthDate).trim() !== '') {
        const parsedDate = new Date(data.birthDate);
        if (isNaN(parsedDate.getTime())) {
          throw ApiError.badRequest('فرمت تاریخ تولد نامعتبر است');
        }
        birthDate = parsedDate;
      }

      const profileImage = file ? `/uploads/members/sub-members/${file.filename}` : '';

      return await this.memberRepository.createSubMember({
        memberId: new Types.ObjectId(memberId) as any,
        type,
        subMemberCode,
        firstName,
        lastName,
        fatherName,
        nationalCode,
        birthDate,
        profileImage,
      });
    } catch (error) {
      this.removeUploadedTempFile(file);
      throw error;
    }
  }

  async updateMemberSubMember(
    memberId: string,
    subMemberId: string,
    data: Partial<ISubMember> & { birthDate?: string | Date | null; removePhoto?: boolean | string },
    file?: Express.Multer.File
  ): Promise<ISubMember> {
    try {
      const member = await this.getMemberById(memberId);
      const existing = await this.memberRepository.findSubMemberById(subMemberId, memberId);
      if (!existing) {
        throw ApiError.notFound('عضو زیرمجموعه مورد نظر یافت نشد');
      }

      const updatePayload: Partial<ISubMember> = {};

      // Type validation & eligibility
      if (data.type !== undefined) {
        const nextType = String(data.type).trim().toUpperCase() as SubMemberType;
        if (nextType !== 'FAMILY' && nextType !== 'EMPLOYEE') {
          throw ApiError.badRequest('نوع زیرمجموعه نامعتبر است. فقط خانواده یا کارکنان مجاز است');
        }
        if (nextType === 'EMPLOYEE' && !canMemberRegisterEmployees(member.membershipTypeId)) {
          throw ApiError.forbidden(
            'فقط اعضای با نوع عضویت «شرکت» یا «فروشگاه» مجاز به ثبت زیرمجموعه از نوع کارکنان هستند'
          );
        }
        updatePayload.type = nextType;
      }

      if (data.firstName !== undefined) {
        const firstName = String(data.firstName).trim();
        if (!firstName) {
          throw ApiError.badRequest('نام عضو زیرمجموعه الزامی است');
        }
        updatePayload.firstName = firstName;
      }

      if (data.lastName !== undefined) {
        const lastName = String(data.lastName).trim();
        if (!lastName) {
          throw ApiError.badRequest('نام خانوادگی عضو زیرمجموعه الزامی است');
        }
        updatePayload.lastName = lastName;
      }

      if (data.fatherName !== undefined) {
        updatePayload.fatherName = String(data.fatherName || '').trim();
      }

      if (data.nationalCode !== undefined) {
        const normalizedNationalCode = normalizeSubMemberNationalCode(data.nationalCode);
        if (!normalizedNationalCode) {
          throw ApiError.badRequest('کد ملی باید دقیقاً ۱۰ رقم عددی باشد');
        }

        if (normalizedNationalCode !== existing.nationalCode) {
          const duplicate = await SubMember.findOne({
            memberId: new Types.ObjectId(memberId),
            nationalCode: normalizedNationalCode,
            _id: { $ne: new Types.ObjectId(subMemberId) },
          }).select('_id');

          if (duplicate) {
            throw ApiError.conflict('این کد ملی قبلاً به عنوان زیرمجموعه این عضو ثبت شده است');
          }

          updatePayload.nationalCode = normalizedNationalCode;
          updatePayload.subMemberCode = generateSubMemberCode(
            member.memberCode,
            normalizedNationalCode
          );
        }
      }

      if (data.birthDate !== undefined) {
        if (!data.birthDate || String(data.birthDate).trim() === '') {
          updatePayload.birthDate = null;
        } else {
          const parsedDate = new Date(data.birthDate);
          if (isNaN(parsedDate.getTime())) {
            throw ApiError.badRequest('فرمت تاریخ تولد نامعتبر است');
          }
          updatePayload.birthDate = parsedDate;
        }
      }

      const shouldRemovePhoto = data.removePhoto === true || data.removePhoto === 'true';

      if (file) {
        this.removeLocalSubMemberFile(existing.profileImage);
        updatePayload.profileImage = `/uploads/members/sub-members/${file.filename}`;
      } else if (shouldRemovePhoto) {
        this.removeLocalSubMemberFile(existing.profileImage);
        updatePayload.profileImage = '';
      }

      const updated = await this.memberRepository.updateSubMember(
        subMemberId,
        memberId,
        updatePayload
      );
      if (!updated) {
        throw ApiError.notFound('عضو زیرمجموعه مورد نظر یافت نشد');
      }
      return updated;
    } catch (error) {
      this.removeUploadedTempFile(file);
      throw error;
    }
  }

  async deleteMemberSubMember(
    memberId: string,
    subMemberId: string
  ): Promise<ISubMember> {
    await this.getMemberById(memberId);
    const deleted = await this.memberRepository.deleteSubMember(subMemberId, memberId);
    if (!deleted) {
      throw ApiError.notFound('عضو زیرمجموعه مورد نظر یافت نشد');
    }
    return deleted;
  }

  async uploadSubMemberPhoto(
    memberId: string,
    subMemberId: string,
    file: Express.Multer.File
  ): Promise<ISubMember> {
    try {
      await this.getMemberById(memberId);
      const existing = await this.memberRepository.findSubMemberById(subMemberId, memberId);
      if (!existing) {
        throw ApiError.notFound('عضو زیرمجموعه مورد نظر یافت نشد');
      }

      this.removeLocalSubMemberFile(existing.profileImage);
      const relativePath = `/uploads/members/sub-members/${file.filename}`;
      const updated = await this.memberRepository.updateSubMember(subMemberId, memberId, {
        profileImage: relativePath,
      });
      if (!updated) {
        throw ApiError.notFound('عضو زیرمجموعه مورد نظر یافت نشد');
      }
      return updated;
    } catch (error) {
      this.removeUploadedTempFile(file);
      throw error;
    }
  }

  async deleteSubMemberPhoto(
    memberId: string,
    subMemberId: string
  ): Promise<ISubMember> {
    await this.getMemberById(memberId);
    const existing = await this.memberRepository.findSubMemberById(subMemberId, memberId);
    if (!existing) {
      throw ApiError.notFound('عضو زیرمجموعه مورد نظر یافت نشد');
    }

    this.removeLocalSubMemberFile(existing.profileImage);
    const updated = await this.memberRepository.updateSubMember(subMemberId, memberId, {
      profileImage: '',
    });
    if (!updated) {
      throw ApiError.notFound('عضو زیرمجموعه مورد نظر یافت نشد');
    }
    return updated;
  }

  // --- Global Admin Sub-Member Listing & Code Lookup ---
  async getAllSubMembers(options: {
    page?: number;
    limit?: number;
    search?: string;
    type?: string;
    memberId?: string;
  }) {
    const page = Math.max(1, options.page || 1);
    const limit = Math.min(100, Math.max(1, options.limit || 20));
    const skip = (page - 1) * limit;

    const filter: FilterQuery<ISubMember> = {};

    if (options.type && (options.type === 'FAMILY' || options.type === 'EMPLOYEE')) {
      filter.type = options.type;
    }

    if (options.memberId && Types.ObjectId.isValid(options.memberId)) {
      filter.memberId = new Types.ObjectId(options.memberId);
    }

    if (options.search && options.search.trim()) {
      const normalizedSearch = normalizeDigits(options.search);
      const escaped = normalizedSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');

      // Also find matching parent members so admin can search by parent memberCode or name
      const matchingParents = await Member.find({
        $or: [
          { memberCode: regex },
          { firstName: regex },
          { lastName: regex },
          { nationalCode: regex },
        ],
      })
        .select('_id')
        .limit(100)
        .lean();

      const parentIds = matchingParents.map((m) => m._id);

      const orConditions: FilterQuery<ISubMember>[] = [
        { firstName: regex },
        { lastName: regex },
        { fatherName: regex },
        { nationalCode: regex },
        { subMemberCode: regex },
      ];

      if (parentIds.length > 0) {
        orConditions.push({ memberId: { $in: parentIds } });
      }

      filter.$or = orConditions;
    }

    const [items, total] = await Promise.all([
      this.memberRepository.findAllSubMembers(filter, skip, limit),
      this.memberRepository.countSubMembers(filter),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Resolve a sub-member membership code to identify both the sub-member
   * and the parent member they belong to.
   */
  async lookupSubMemberByCode(
    rawCode: string,
    rawNationalCode?: string
  ): Promise<{
    subMember: Record<string, any>;
    parentMember: Record<string, any>;
    parsed: { parentMemberCode: string; nationalCode: string } | null;
  }> {
    const cleanCode = normalizeDigits(rawCode).replace(/\s+/g, '');
    if (!cleanCode) {
      throw ApiError.badRequest('کد عضویت زیرمجموعه الزامی است');
    }

    const subMemberDoc = await this.memberRepository.findSubMemberByCode(cleanCode);
    if (!subMemberDoc) {
      throw ApiError.notFound('زیرمجموعه‌ای با این کد عضویت در سامانه یافت نشد');
    }

    if (rawNationalCode !== undefined) {
      const cleanNational = normalizeSubMemberNationalCode(rawNationalCode);
      if (!cleanNational || subMemberDoc.nationalCode !== cleanNational) {
        throw ApiError.notFound('کد عضویت زیرمجموعه با کد ملی وارد شده مطابقت ندارد');
      }
    }

    const subObj = subMemberDoc.toObject() as Record<string, any>;
    const parentMember = subObj.memberId;

    if (!parentMember || typeof parentMember !== 'object') {
      throw ApiError.notFound('اطلاعات عضو اصلی مرتبط با این زیرمجموعه یافت نشد');
    }

    const parsed = parseSubMemberCode(subMemberDoc.subMemberCode);

    return {
      subMember: {
        _id: subObj._id,
        type: subObj.type,
        subMemberCode: subObj.subMemberCode,
        firstName: subObj.firstName,
        lastName: subObj.lastName,
        fullName: subObj.fullName,
        fatherName: subObj.fatherName,
        nationalCode: subObj.nationalCode,
        birthDate: subObj.birthDate,
        profileImage: subObj.profileImage,
        createdAt: subObj.createdAt,
        updatedAt: subObj.updatedAt,
      },
      parentMember,
      parsed,
    };
  }
}
