import fs from 'fs';
import path from 'path';
import { Types } from 'mongoose';
import { Member } from '../models/member.model';
import { MemberSkill } from '../models/member-skill.model';
import { MemberPublicProfile } from '../models/member-public-profile.model';
import {
  IMemberPublicProfile,
  IPublicProfileFieldChange,
  IPublicProfileResumeModification,
  IPublicProfileSnapshot,
  IResumeItem,
  PublicProfileVerificationStatus,
  ResumeItemCategory,
} from '../interfaces/member-public-profile.interface';
import { ApiError } from '../../../common/utils/api-error';

const RESERVED_SLUGS = new Set([
  'admin',
  'api',
  'profile',
  'login',
  'register',
  'landing',
  'portal',
  'join',
  'inquiry',
  'member-inquiry',
  'estelam',
  'dashboard',
  'members',
  'desk',
  'companies',
  'lookups',
  'settings',
  'p',
  'cv',
]);

const VALID_CATEGORIES: ResumeItemCategory[] = ['WORK', 'PROJECT', 'EDUCATION', 'AWARD', 'OTHER'];

const TEXT_FIELD_LABELS: Array<{ key: keyof IPublicProfileSnapshot; label: string }> = [
  { key: 'activityTitle', label: 'عنوان فعالیت' },
  { key: 'shortDescription', label: 'توضیحات کوتاه فعالیت' },
  { key: 'fullDescription', label: 'توضیحات کامل فعالیت' },
  { key: 'slug', label: 'آدرس اختصاصی صفحه' },
  { key: 'city', label: 'شهر / موقعیت' },
  { key: 'contactEmail', label: 'ایمیل عمومی' },
  { key: 'website', label: 'وب‌سایت' },
];

const IMAGE_FIELD_LABELS: Array<{ key: 'bannerImage' | 'logoImage'; label: string }> = [
  { key: 'bannerImage', label: 'بنر هدر' },
  { key: 'logoImage', label: 'لوگو' },
];

function extractSnapshot(source: Partial<IMemberPublicProfile>): IPublicProfileSnapshot {
  const items: IResumeItem[] = Array.isArray(source.resumeItems)
    ? source.resumeItems.map((item: any, idx: number) => ({
        title: String(item.title || '').trim(),
        organization: String(item.organization || '').trim(),
        category: (item.category as ResumeItemCategory) || 'WORK',
        startDate: String(item.startDate || '').trim(),
        endDate: item.isCurrent ? '' : String(item.endDate || '').trim(),
        isCurrent: Boolean(item.isCurrent),
        description: String(item.description || '').trim(),
        order: typeof item.order === 'number' ? item.order : idx,
      }))
    : [];

  return {
    slug: String(source.slug || '').trim(),
    bannerImage: String(source.bannerImage || '').trim(),
    logoImage: String(source.logoImage || '').trim(),
    activityTitle: String(source.activityTitle || '').trim(),
    shortDescription: String(source.shortDescription || '').trim(),
    fullDescription: String(source.fullDescription || '').trim(),
    resumeItems: items,
    contactEmail: String(source.contactEmail || '').trim(),
    website: String(source.website || '').trim(),
    city: String(source.city || '').trim(),
  };
}

function resumeItemSignature(item: IResumeItem): string {
  return JSON.stringify({
    title: item.title || '',
    organization: item.organization || '',
    category: item.category || 'WORK',
    startDate: item.startDate || '',
    endDate: item.isCurrent ? '' : (item.endDate || ''),
    isCurrent: Boolean(item.isCurrent),
    description: item.description || '',
  });
}

function computeProfileChanges(
  baseline: IPublicProfileSnapshot,
  current: IPublicProfileSnapshot
): IPublicProfileFieldChange[] {
  const changes: IPublicProfileFieldChange[] = [];

  // 1. Compare text fields
  for (const { key, label } of TEXT_FIELD_LABELS) {
    const oldVal = String((baseline as any)[key] || '').trim();
    const newVal = String((current as any)[key] || '').trim();
    if (oldVal !== newVal) {
      changes.push({
        field: key,
        label,
        type: 'text',
        oldValue: oldVal,
        newValue: newVal,
      });
    }
  }

  // 2. Compare image fields
  for (const { key, label } of IMAGE_FIELD_LABELS) {
    const oldVal = String(baseline[key] || '').trim();
    const newVal = String(current[key] || '').trim();
    if (oldVal !== newVal) {
      changes.push({
        field: key,
        label,
        type: 'image',
        oldValue: oldVal,
        newValue: newVal,
      });
    }
  }

  // 3. Compare resume items
  const oldItems = baseline.resumeItems || [];
  const newItems = current.resumeItems || [];

  const oldSigs = oldItems.map(resumeItemSignature);
  const newSigs = newItems.map(resumeItemSignature);

  const matchedOld = new Set<number>();
  const matchedNew = new Set<number>();

  // Exact matches first
  for (let i = 0; i < oldItems.length; i++) {
    for (let j = 0; j < newItems.length; j++) {
      if (!matchedNew.has(j) && oldSigs[i] === newSigs[j]) {
        matchedOld.add(i);
        matchedNew.add(j);
        break;
      }
    }
  }

  const remainingOld = oldItems
    .map((item, idx) => ({ item, idx }))
    .filter(({ idx }) => !matchedOld.has(idx));
  const remainingNew = newItems
    .map((item, idx) => ({ item, idx }))
    .filter(({ idx }) => !matchedNew.has(idx));

  const modified: IPublicProfileResumeModification[] = [];
  const pairedOld = new Set<number>();
  const pairedNew = new Set<number>();

  // Pair modified items by same title or same index position
  for (const o of remainingOld) {
    const sameTitle = remainingNew.find(
      (n) => !pairedNew.has(n.idx) && n.item.title === o.item.title
    );
    if (sameTitle) {
      modified.push({ before: o.item, after: sameTitle.item });
      pairedOld.add(o.idx);
      pairedNew.add(sameTitle.idx);
    }
  }

  for (const o of remainingOld) {
    if (pairedOld.has(o.idx)) continue;
    const sameIndex = remainingNew.find((n) => !pairedNew.has(n.idx) && n.idx === o.idx);
    if (sameIndex) {
      modified.push({ before: o.item, after: sameIndex.item });
      pairedOld.add(o.idx);
      pairedNew.add(sameIndex.idx);
    }
  }

  const removed = remainingOld.filter((o) => !pairedOld.has(o.idx)).map((o) => o.item);
  const added = remainingNew.filter((n) => !pairedNew.has(n.idx)).map((n) => n.item);

  if (added.length > 0 || removed.length > 0 || modified.length > 0) {
    changes.push({
      field: 'resumeItems',
      label: 'آیتم‌های رزومه و سوابق',
      type: 'resume',
      resumeDiff: { added, removed, modified },
    });
  }

  return changes;
}

function safeDeleteUploadedFile(relativePath?: string | null) {
  if (!relativePath) return;
  try {
    const cleanRel = relativePath.replace(/^\/+/, '');
    if (!cleanRel.startsWith('uploads/')) return;
    const fullPath = path.join(process.cwd(), cleanRel);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch {
    // Non-fatal file cleanup
  }
}

function normalizeSlug(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/g, '');
}

function sanitizeResumeItems(rawItems: any): IResumeItem[] {
  if (!Array.isArray(rawItems)) return [];
  const sanitized: IResumeItem[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    if (!item || typeof item !== 'object') continue;
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    if (!title) continue;

    const category: ResumeItemCategory = VALID_CATEGORIES.includes(item.category)
      ? item.category
      : 'WORK';

    sanitized.push({
      title,
      organization: typeof item.organization === 'string' ? item.organization.trim() : '',
      category,
      startDate: typeof item.startDate === 'string' ? item.startDate.trim() : '',
      endDate: item.isCurrent ? '' : (typeof item.endDate === 'string' ? item.endDate.trim() : ''),
      isCurrent: Boolean(item.isCurrent),
      description: typeof item.description === 'string' ? item.description.trim() : '',
      order: typeof item.order === 'number' ? item.order : i,
    });
  }

  return sanitized;
}

export class MemberPublicProfileService {
  private populateProfileQuery(query: any) {
    return query
      .populate({
        path: 'memberId',
        select:
          'firstName lastName memberCode profileImage status membershipDate expiryDate membershipTypeId specializationId rankId natureOfMembership companyInformation',
        populate: [
          { path: 'membershipTypeId', select: 'title code' },
          { path: 'specializationId', select: 'title code' },
          { path: 'rankId', select: 'title code' },
          { path: 'natureOfMembership', select: 'title code' },
          { path: 'companyInformation', select: 'companyName brandName website' },
        ],
      })
      .populate('verifiedBy', 'firstName lastName username type')
      .populate('verificationLogs.changedBy', 'firstName lastName username type');
  }

  /**
   * Public endpoint: Get an APPROVED and ACTIVE public profile by slug or memberCode
   */
  async getPublicProfileByIdentifier(identifier: string) {
    const cleanId = (identifier || '').trim();
    if (!cleanId) {
      throw ApiError.badRequest('شناسه پروفایل عمومی الزامی است');
    }

    const lowerId = cleanId.toLowerCase();
    let profile: IMemberPublicProfile | null = null;

    // 1. Try matching by custom slug
    profile = await this.populateProfileQuery(
      MemberPublicProfile.findOne({
        slug: lowerId,
        verificationStatus: 'APPROVED',
        isActive: true,
      })
    );

    // 2. Try matching by memberCode
    if (!profile) {
      const member = await Member.findOne({ memberCode: cleanId }).select('_id');
      if (member) {
        profile = await this.populateProfileQuery(
          MemberPublicProfile.findOne({
            memberId: member._id,
            verificationStatus: 'APPROVED',
            isActive: true,
          })
        );
      }
    }

    // 3. Fallback: Try matching by valid ObjectId (memberId or profile _id)
    if (!profile && Types.ObjectId.isValid(cleanId)) {
      profile = await this.populateProfileQuery(
        MemberPublicProfile.findOne({
          $or: [{ memberId: cleanId }, { _id: cleanId }],
          verificationStatus: 'APPROVED',
          isActive: true,
        })
      );
    }

    if (!profile) {
      throw ApiError.notFound('پروفایل عمومی مورد نظر یافت نشد یا هنوز به تائید کارشناس نرسیده است');
    }

    const memberObj: any = profile.memberId;
    const memberObjectId = memberObj?._id || profile.memberId;

    // Fetch member's APPROVED skills to showcase on the public profile
    const approvedSkills = await MemberSkill.find({
      memberId: memberObjectId,
      verificationStatus: 'APPROVED',
      isActive: true,
    })
      .populate('specializationId', 'title code')
      .select('specializationId startDate selfAssessmentPercentage hasCertificate certificateTitle description')
      .sort({ selfAssessmentPercentage: -1 })
      .lean();

    const profileObj = profile.toObject();
    // Strip internal admin logs & diff metadata from public response
    const {
      verificationLogs: _logs,
      verifiedBy: _verifiedBy,
      rejectionReason: _reason,
      lastApprovedSnapshot: _snapshot,
      pendingChanges: _changes,
      contactPhone: _contactPhone,
      ...publicData
    } = profileObj as any;

    return {
      ...publicData,
      approvedSkills,
    };
  }

  /**
   * Get public profile for a specific member (used by Member Portal and Admin Member Drawer)
   */
  async getMemberPublicProfile(memberId: string) {
    if (!Types.ObjectId.isValid(memberId)) {
      throw ApiError.badRequest('شناسه عضو نامعتبر است');
    }

    const memberExists = await Member.exists({ _id: memberId });
    if (!memberExists) {
      throw ApiError.notFound('عضو مورد نظر یافت نشد');
    }

    const profile = await this.populateProfileQuery(
      MemberPublicProfile.findOne({ memberId })
    );

    return profile || null;
  }

  /**
   * Create or update a member's public profile
   */
  async upsertMemberPublicProfile(
    memberId: string,
    payload: Record<string, any>,
    actor: { isAdmin: boolean; adminId?: string }
  ) {
    if (!Types.ObjectId.isValid(memberId)) {
      throw ApiError.badRequest('شناسه عضو نامعتبر است');
    }

    const member = await Member.findById(memberId);
    if (!member) {
      throw ApiError.notFound('عضو مورد نظر یافت نشد');
    }

    const activityTitle =
      typeof payload.activityTitle === 'string' ? payload.activityTitle.trim() : '';
    if (!activityTitle) {
      throw ApiError.badRequest('عنوان فعالیت الزامی است');
    }

    // Slug validation
    let slug = '';
    if (payload.slug !== undefined) {
      slug = normalizeSlug(payload.slug);
      if (slug) {
        if (slug.length < 3 || slug.length > 60) {
          throw ApiError.badRequest('آدرس اختصاصی باید بین ۳ تا ۶۰ کاراکتر انگلیسی یا عدد باشد');
        }
        if (RESERVED_SLUGS.has(slug)) {
          throw ApiError.badRequest('این آدرس اختصاصی رزرو شده است و قابل استفاده نیست');
        }
        const existingSlug = await MemberPublicProfile.findOne({
          slug,
          memberId: { $ne: memberId },
        }).select('_id');
        if (existingSlug) {
          throw ApiError.conflict('این آدرس اختصاصی قبلاً توسط عضو دیگری ثبت شده است');
        }
      }
    }

    const existing = await MemberPublicProfile.findOne({ memberId });

    const shortDescription =
      typeof payload.shortDescription === 'string' ? payload.shortDescription.trim() : '';
    const fullDescription =
      typeof payload.fullDescription === 'string' ? payload.fullDescription.trim() : '';
    const contactEmail =
      typeof payload.contactEmail === 'string' ? payload.contactEmail.trim().toLowerCase() : '';
    const website = typeof payload.website === 'string' ? payload.website.trim() : '';
    const city = typeof payload.city === 'string' ? payload.city.trim() : '';
    const resumeItems =
      payload.resumeItems !== undefined
        ? sanitizeResumeItems(payload.resumeItems)
        : existing?.resumeItems || [];

    if (!existing) {
      // Creating new profile
      let initialStatus: PublicProfileVerificationStatus = 'PENDING';
      let rejectionReason = '';
      let verifiedBy: any = null;
      let verifiedAt: Date | null = null;
      let initialComment = 'ثبت اولیه پروفایل عمومی توسط عضو - در انتظار تائید کارشناس';

      if (actor.isAdmin) {
        const requestedStatus = payload.verificationStatus as PublicProfileVerificationStatus | undefined;
        initialStatus =
          requestedStatus && ['PENDING', 'APPROVED', 'REJECTED'].includes(requestedStatus)
            ? requestedStatus
            : 'APPROVED';
        rejectionReason =
          initialStatus === 'REJECTED' ? String(payload.rejectionReason || '').trim() : '';
        if (initialStatus !== 'PENDING' && actor.adminId) {
          verifiedBy = actor.adminId;
          verifiedAt = new Date();
        }
        initialComment =
          initialStatus === 'APPROVED'
            ? 'ایجاد و تائید مستقیم پروفایل عمومی توسط مدیر'
            : initialStatus === 'REJECTED'
              ? rejectionReason || 'ایجاد پروفایل عمومی - رد شده'
              : 'ایجاد پروفایل عمومی توسط مدیر - در انتظار بررسی';
      }

      const initialSnapshot =
        initialStatus === 'APPROVED'
          ? extractSnapshot({
              slug,
              bannerImage: '',
              logoImage: '',
              activityTitle,
              shortDescription,
              fullDescription,
              resumeItems,
              contactEmail,
              website,
              city,
            })
          : null;

      const created = await MemberPublicProfile.create({
        memberId,
        slug,
        activityTitle,
        shortDescription,
        fullDescription,
        resumeItems,
        contactEmail,
        website,
        city,
        isActive: actor.isAdmin && payload.isActive !== undefined ? Boolean(payload.isActive) : true,
        verificationStatus: initialStatus,
        verifiedBy,
        verifiedAt,
        rejectionReason,
        lastApprovedSnapshot: initialSnapshot,
        pendingChanges: [],
        verificationLogs: [
          {
            toStatus: initialStatus,
            changedBy: actor.isAdmin && actor.adminId ? actor.adminId : null,
            changedAt: new Date(),
            comment: initialComment,
          },
        ],
      });

      return this.populateProfileQuery(MemberPublicProfile.findById(created._id));
    }

    // Updating existing profile
    const previousStatus = existing.verificationStatus;
    const previousSnapshot = extractSnapshot(existing);

    existing.activityTitle = activityTitle;
    if (payload.slug !== undefined) existing.slug = slug;
    existing.shortDescription = shortDescription;
    existing.fullDescription = fullDescription;
    existing.resumeItems = resumeItems;
    existing.contactEmail = contactEmail;
    existing.website = website;
    existing.city = city;

    const updatedSnapshot = extractSnapshot(existing);

    if (!actor.isAdmin) {
      // Compute changes against lastApprovedSnapshot (if previously approved) or previousSnapshot
      const baseline = existing.lastApprovedSnapshot || previousSnapshot;
      existing.pendingChanges = computeProfileChanges(baseline, updatedSnapshot);
      existing.markModified('pendingChanges');

      // Member edit always sends back to PENDING for expert approval
      existing.verificationStatus = 'PENDING';
      existing.rejectionReason = '';
      existing.verifiedBy = null;
      existing.verifiedAt = null;
      existing.verificationLogs.push({
        fromStatus: previousStatus,
        toStatus: 'PENDING',
        changedBy: null,
        changedAt: new Date(),
        comment:
          previousStatus === 'REJECTED'
            ? 'اصلاح پروفایل عمومی توسط عضو و ارسال مجدد جهت بررسی کارشناس'
            : 'ویرایش پروفایل عمومی توسط عضو - در انتظار تائید کارشناس',
      } as any);
    } else {
      if (payload.isActive !== undefined) {
        existing.isActive = Boolean(payload.isActive);
      }

      const requestedStatus = payload.verificationStatus as PublicProfileVerificationStatus | undefined;
      if (
        requestedStatus &&
        ['PENDING', 'APPROVED', 'REJECTED'].includes(requestedStatus) &&
        requestedStatus !== previousStatus
      ) {
        if (requestedStatus === 'REJECTED' && !String(payload.rejectionReason || '').trim()) {
          throw ApiError.badRequest('ذکر دلیل رد پروفایل عمومی الزامی است');
        }
        existing.verificationStatus = requestedStatus;
        existing.rejectionReason =
          requestedStatus === 'REJECTED' ? String(payload.rejectionReason || '').trim() : '';
        existing.verifiedBy = requestedStatus === 'PENDING' ? null : ((actor.adminId as any) || null);
        existing.verifiedAt = requestedStatus === 'PENDING' ? null : new Date();
        if (requestedStatus === 'APPROVED') {
          existing.lastApprovedSnapshot = updatedSnapshot;
          existing.pendingChanges = [];
          existing.markModified('lastApprovedSnapshot');
          existing.markModified('pendingChanges');
        }
        existing.verificationLogs.push({
          fromStatus: previousStatus,
          toStatus: requestedStatus,
          changedBy: (actor.adminId as any) || null,
          changedAt: new Date(),
          comment:
            requestedStatus === 'APPROVED'
              ? 'ویرایش و تائید پروفایل عمومی توسط مدیر'
              : requestedStatus === 'REJECTED'
                ? existing.rejectionReason
                : 'تغییر وضعیت به در انتظار بررسی توسط مدیر',
        } as any);
      } else {
        if (existing.verificationStatus === 'APPROVED') {
          existing.lastApprovedSnapshot = updatedSnapshot;
          existing.pendingChanges = [];
          existing.markModified('lastApprovedSnapshot');
          existing.markModified('pendingChanges');
        }
        existing.verificationLogs.push({
          fromStatus: previousStatus,
          toStatus: existing.verificationStatus,
          changedBy: (actor.adminId as any) || null,
          changedAt: new Date(),
          comment: 'ویرایش اطلاعات پروفایل عمومی توسط مدیر سیستم',
        } as any);
      }
    }

    await existing.save();
    return this.populateProfileQuery(MemberPublicProfile.findById(existing._id));
  }

  /**
   * Upload banner or logo image for member's public profile
   */
  async uploadPublicProfileImage(
    memberId: string,
    type: 'banner' | 'logo',
    file: Express.Multer.File,
    actor: { isAdmin: boolean; adminId?: string }
  ) {
    if (!Types.ObjectId.isValid(memberId)) {
      safeDeleteUploadedFile(`/uploads/members/public-profiles/${file.filename}`);
      throw ApiError.badRequest('شناسه عضو نامعتبر است');
    }

    const profile = await MemberPublicProfile.findOne({ memberId });
    const newRelativePath = `/uploads/members/public-profiles/${file.filename}`;

    if (!profile) {
      safeDeleteUploadedFile(newRelativePath);
      throw ApiError.notFound('ابتدا اطلاعات پایه پروفایل عمومی را ثبت کنید و سپس تصویر را بارگذاری نمایید');
    }

    const previousSnapshot = extractSnapshot(profile);
    const oldPath = type === 'banner' ? profile.bannerImage : profile.logoImage;
    if (type === 'banner') {
      profile.bannerImage = newRelativePath;
    } else {
      profile.logoImage = newRelativePath;
    }

    const previousStatus = profile.verificationStatus;
    const label = type === 'banner' ? 'بنر هدر' : 'لوگو';

    if (!actor.isAdmin) {
      const baseline = profile.lastApprovedSnapshot || previousSnapshot;
      profile.pendingChanges = computeProfileChanges(baseline, extractSnapshot(profile));
      profile.markModified('pendingChanges');

      profile.verificationStatus = 'PENDING';
      profile.rejectionReason = '';
      profile.verifiedBy = null;
      profile.verifiedAt = null;
      profile.verificationLogs.push({
        fromStatus: previousStatus,
        toStatus: 'PENDING',
        changedBy: null,
        changedAt: new Date(),
        comment: `بارگذاری ${label} توسط عضو - در انتظار تائید کارشناس`,
      } as any);
    } else {
      if (profile.verificationStatus === 'APPROVED') {
        profile.lastApprovedSnapshot = extractSnapshot(profile);
        profile.markModified('lastApprovedSnapshot');
      }
      profile.verificationLogs.push({
        fromStatus: previousStatus,
        toStatus: profile.verificationStatus,
        changedBy: (actor.adminId as any) || null,
        changedAt: new Date(),
        comment: `بارگذاری ${label} توسط مدیر سیستم`,
      } as any);
    }

    await profile.save();
    const snapshotOldImg =
      type === 'banner'
        ? profile.lastApprovedSnapshot?.bannerImage
        : profile.lastApprovedSnapshot?.logoImage;
    if (oldPath && oldPath !== newRelativePath && oldPath !== snapshotOldImg) {
      safeDeleteUploadedFile(oldPath);
    }

    return this.populateProfileQuery(MemberPublicProfile.findById(profile._id));
  }

  /**
   * Delete banner or logo image from member's public profile
   */
  async deletePublicProfileImage(
    memberId: string,
    type: 'banner' | 'logo',
    actor: { isAdmin: boolean; adminId?: string }
  ) {
    if (!Types.ObjectId.isValid(memberId)) {
      throw ApiError.badRequest('شناسه عضو نامعتبر است');
    }

    const profile = await MemberPublicProfile.findOne({ memberId });
    if (!profile) {
      throw ApiError.notFound('پروفایل عمومی برای این عضو یافت نشد');
    }

    const previousSnapshot = extractSnapshot(profile);
    const oldPath = type === 'banner' ? profile.bannerImage : profile.logoImage;
    if (type === 'banner') {
      profile.bannerImage = '';
    } else {
      profile.logoImage = '';
    }

    const previousStatus = profile.verificationStatus;
    const label = type === 'banner' ? 'بنر هدر' : 'لوگو';

    if (!actor.isAdmin) {
      const baseline = profile.lastApprovedSnapshot || previousSnapshot;
      profile.pendingChanges = computeProfileChanges(baseline, extractSnapshot(profile));
      profile.markModified('pendingChanges');

      if (previousStatus === 'APPROVED') {
        profile.verificationStatus = 'PENDING';
        profile.verifiedBy = null;
        profile.verifiedAt = null;
        profile.verificationLogs.push({
          fromStatus: previousStatus,
          toStatus: 'PENDING',
          changedBy: null,
          changedAt: new Date(),
          comment: `حذف ${label} توسط عضو - در انتظار تائید مجدد کارشناس`,
        } as any);
      }
    } else if (profile.verificationStatus === 'APPROVED') {
      profile.lastApprovedSnapshot = extractSnapshot(profile);
      profile.markModified('lastApprovedSnapshot');
    }

    await profile.save();
    const snapshotOldImg =
      type === 'banner'
        ? profile.lastApprovedSnapshot?.bannerImage
        : profile.lastApprovedSnapshot?.logoImage;
    if (oldPath && oldPath !== snapshotOldImg) {
      safeDeleteUploadedFile(oldPath);
    }

    return this.populateProfileQuery(MemberPublicProfile.findById(profile._id));
  }

  /**
   * Delete a member's public profile completely
   */
  async deleteMemberPublicProfile(memberId: string) {
    if (!Types.ObjectId.isValid(memberId)) {
      throw ApiError.badRequest('شناسه عضو نامعتبر است');
    }

    const profile = await MemberPublicProfile.findOneAndDelete({ memberId });
    if (!profile) {
      throw ApiError.notFound('پروفایل عمومی برای این عضو یافت نشد');
    }

    safeDeleteUploadedFile(profile.bannerImage);
    safeDeleteUploadedFile(profile.logoImage);

    return profile;
  }

  // =========================================================================
  // Admin Kartabl / Global Management Methods
  // =========================================================================

  async getAllPublicProfiles(filters?: {
    verificationStatus?: string;
    isActive?: string;
    memberId?: string;
  }) {
    const query: Record<string, any> = {};

    if (
      filters?.verificationStatus &&
      ['PENDING', 'APPROVED', 'REJECTED'].includes(filters.verificationStatus)
    ) {
      query.verificationStatus = filters.verificationStatus;
    }

    if (filters?.isActive === 'true') {
      query.isActive = true;
    } else if (filters?.isActive === 'false') {
      query.isActive = false;
    }

    if (filters?.memberId && Types.ObjectId.isValid(filters.memberId)) {
      query.memberId = filters.memberId;
    }

    return this.populateProfileQuery(
      MemberPublicProfile.find(query).sort({ updatedAt: -1 })
    );
  }

  async getPublicProfileByIdGlobal(profileId: string) {
    if (!Types.ObjectId.isValid(profileId)) {
      throw ApiError.badRequest('شناسه پروفایل عمومی نامعتبر است');
    }

    const profile = await this.populateProfileQuery(
      MemberPublicProfile.findById(profileId)
    );
    if (!profile) {
      throw ApiError.notFound('پروفایل عمومی مورد نظر یافت نشد');
    }

    return profile;
  }

  async verifyPublicProfile(
    profileIdOrMemberId: string,
    byMemberId: boolean,
    status: PublicProfileVerificationStatus,
    rejectionReason?: string,
    adminId?: string,
    comment?: string
  ) {
    if (!Types.ObjectId.isValid(profileIdOrMemberId)) {
      throw ApiError.badRequest('شناسه نامعتبر است');
    }

    if (!['PENDING', 'APPROVED', 'REJECTED'].includes(status)) {
      throw ApiError.badRequest('وضعیت بررسی نامعتبر است');
    }

    const trimmedReason = (rejectionReason || '').trim();
    if (status === 'REJECTED' && !trimmedReason) {
      throw ApiError.badRequest('ذکر دلیل رد پروفایل عمومی الزامی است');
    }

    const profile = byMemberId
      ? await MemberPublicProfile.findOne({ memberId: profileIdOrMemberId })
      : await MemberPublicProfile.findById(profileIdOrMemberId);

    if (!profile) {
      throw ApiError.notFound('پروفایل عمومی مورد نظر یافت نشد');
    }

    const previousStatus = profile.verificationStatus;
    const oldSnapshotBanner = profile.lastApprovedSnapshot?.bannerImage;
    const oldSnapshotLogo = profile.lastApprovedSnapshot?.logoImage;

    profile.verificationStatus = status;
    profile.rejectionReason = status === 'REJECTED' ? trimmedReason : '';
    profile.verifiedBy = status === 'PENDING' ? null : ((adminId as any) || null);
    profile.verifiedAt = status === 'PENDING' ? null : new Date();

    if (status === 'APPROVED') {
      profile.lastApprovedSnapshot = extractSnapshot(profile);
      profile.pendingChanges = [];
      profile.markModified('lastApprovedSnapshot');
      profile.markModified('pendingChanges');
    }

    const logComment =
      (comment || '').trim() ||
      (status === 'APPROVED'
        ? 'تائید پروفایل عمومی توسط کارشناس و انتشار عمومی'
        : status === 'REJECTED'
          ? trimmedReason
          : 'بازگشت وضعیت به در انتظار بررسی کارشناس');

    profile.verificationLogs.push({
      fromStatus: previousStatus,
      toStatus: status,
      changedBy: (adminId as any) || null,
      changedAt: new Date(),
      comment: logComment,
    } as any);

    await profile.save();

    if (status === 'APPROVED') {
      if (oldSnapshotBanner && oldSnapshotBanner !== profile.bannerImage) {
        safeDeleteUploadedFile(oldSnapshotBanner);
      }
      if (oldSnapshotLogo && oldSnapshotLogo !== profile.logoImage) {
        safeDeleteUploadedFile(oldSnapshotLogo);
      }
    }
    return this.populateProfileQuery(MemberPublicProfile.findById(profile._id));
  }

  async updatePublicProfileGlobal(
    profileId: string,
    payload: Record<string, any>,
    adminId?: string
  ) {
    if (!Types.ObjectId.isValid(profileId)) {
      throw ApiError.badRequest('شناسه پروفایل عمومی نامعتبر است');
    }

    const existing = await MemberPublicProfile.findById(profileId).select('memberId');
    if (!existing) {
      throw ApiError.notFound('پروفایل عمومی مورد نظر یافت نشد');
    }

    return this.upsertMemberPublicProfile(existing.memberId.toString(), payload, {
      isAdmin: true,
      adminId,
    });
  }

  async deletePublicProfileGlobal(profileId: string) {
    if (!Types.ObjectId.isValid(profileId)) {
      throw ApiError.badRequest('شناسه پروفایل عمومی نامعتبر است');
    }

    const profile = await MemberPublicProfile.findByIdAndDelete(profileId);
    if (!profile) {
      throw ApiError.notFound('پروفایل عمومی مورد نظر یافت نشد');
    }

    safeDeleteUploadedFile(profile.bannerImage);
    safeDeleteUploadedFile(profile.logoImage);

    return profile;
  }
}
