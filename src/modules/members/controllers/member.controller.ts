import { Request, Response, NextFunction } from 'express';
import { MemberService } from '../services/member.service';
import { ApiResponse } from '../../../common/utils/api-response';
import { ApiError } from '../../../common/utils/api-error';
import { AdminType } from '../../admin/interfaces/admin.interface';

export class MemberController {
  private memberService: MemberService;

  constructor() {
    this.memberService = new MemberService();
  }

  // --- Public Landing Statistics Handler ---
  getPublicStats = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const stats = await this.memberService.getPublicStats();
      res.json(ApiResponse.success(stats, 'Public landing statistics retrieved successfully'));
    } catch (error) {
      next(error);
    }
  };

  // --- Dashboard Analytics Handler ---
  getDashboardStats = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const stats = await this.memberService.getDashboardStats();
      res.json(ApiResponse.success(stats, 'Dashboard statistics retrieved successfully'));
    } catch (error) {
      next(error);
    }
  };

  // --- Member Core Handlers ---
  getMembers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
      const search = (req.query.search as string) || undefined;
      const status = (req.query.status as string) || undefined;
      const membershipTypeId = (req.query.membershipTypeId as string) || undefined;
      const specializationId = (req.query.specializationId as string) || undefined;
      const rankId = (req.query.rankId as string) || undefined;

      const result = await this.memberService.getMembers({
        page,
        limit,
        search,
        status,
        membershipTypeId,
        specializationId,
        rankId,
      });

      res.json(
        ApiResponse.success(result.items, 'Members retrieved successfully', {
          total: result.total,
          page: result.page,
          limit: result.limit,
          totalPages: result.totalPages,
        })
      );
    } catch (error) {
      next(error);
    }
  };

  getMemberById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      const member = await this.memberService.getMemberById(id);
      res.json(ApiResponse.success(member, 'Member details retrieved successfully'));
    } catch (error) {
      next(error);
    }
  };

  createMember = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const created = await this.memberService.createMember(req.body);
      res.status(201).json(ApiResponse.created(created, 'Member created successfully'));
    } catch (error) {
      next(error);
    }
  };

  updateMember = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      const isSuperAdmin = req.admin?.type === AdminType.SUPERADMIN;
      const updated = await this.memberService.updateMember(id, req.body, { isSuperAdmin });
      res.json(ApiResponse.success(updated, 'Member updated successfully'));
    } catch (error) {
      next(error);
    }
  };

  deleteMember = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      const deleted = await this.memberService.deleteMember(id);
      res.json(ApiResponse.success(deleted, 'Member deleted successfully'));
    } catch (error) {
      next(error);
    }
  };

  uploadMemberPhoto = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      if (!req.file) {
        throw ApiError.badRequest('Photo file is required');
      }
      const updated = await this.memberService.uploadMemberPhoto(id, req.file);
      res.json(ApiResponse.success(updated, 'Member photo uploaded successfully'));
    } catch (error) {
      next(error);
    }
  };

  deleteMemberPhoto = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      const updated = await this.memberService.deleteMemberPhoto(id);
      res.json(ApiResponse.success(updated, 'Member photo removed successfully'));
    } catch (error) {
      next(error);
    }
  };

  // --- Member Address Handlers ---
  getMemberAddresses = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const addresses = await this.memberService.getMemberAddresses(memberId);
      res.json(ApiResponse.success(addresses, 'Member addresses retrieved successfully'));
    } catch (error) {
      next(error);
    }
  };

  addMemberAddress = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const address = await this.memberService.addMemberAddress(memberId, req.body);
      res.status(201).json(ApiResponse.created(address, 'Address added successfully'));
    } catch (error) {
      next(error);
    }
  };

  updateMemberAddress = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const addressId = req.params.addressId as string;
      const address = await this.memberService.updateMemberAddress(memberId, addressId, req.body);
      res.json(ApiResponse.success(address, 'Address updated successfully'));
    } catch (error) {
      next(error);
    }
  };

  deleteMemberAddress = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const addressId = req.params.addressId as string;
      const deleted = await this.memberService.deleteMemberAddress(memberId, addressId);
      res.json(ApiResponse.success(deleted, 'Address deleted successfully'));
    } catch (error) {
      next(error);
    }
  };

  // --- Member Telephone Handlers ---
  getMemberTelephones = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const telephones = await this.memberService.getMemberTelephones(memberId);
      res.json(ApiResponse.success(telephones, 'Member telephones retrieved successfully'));
    } catch (error) {
      next(error);
    }
  };

  addMemberTelephone = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const telephone = await this.memberService.addMemberTelephone(memberId, req.body);
      res.status(201).json(ApiResponse.created(telephone, 'Telephone added successfully'));
    } catch (error) {
      next(error);
    }
  };

  updateMemberTelephone = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const telephoneId = req.params.telephoneId as string;
      const telephone = await this.memberService.updateMemberTelephone(memberId, telephoneId, req.body);
      res.json(ApiResponse.success(telephone, 'Telephone updated successfully'));
    } catch (error) {
      next(error);
    }
  };

  deleteMemberTelephone = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const telephoneId = req.params.telephoneId as string;
      const deleted = await this.memberService.deleteMemberTelephone(memberId, telephoneId);
      res.json(ApiResponse.success(deleted, 'Telephone deleted successfully'));
    } catch (error) {
      next(error);
    }
  };

  // --- Member Academic Qualification Handlers ---
  getMemberAcademicQualifications = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const items = await this.memberService.getMemberAcademicQualifications(memberId);
      res.json(ApiResponse.success(items, 'Member academic qualifications retrieved successfully'));
    } catch (error) {
      next(error);
    }
  };

  addMemberAcademicQualification = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const adminId = (req as any).admin?._id?.toString();
      const qualification = await this.memberService.addMemberAcademicQualification(
        memberId,
        req.body,
        req.file,
        adminId
      );
      res.status(201).json(ApiResponse.created(qualification, 'Academic qualification added successfully'));
    } catch (error) {
      next(error);
    }
  };

  updateMemberAcademicQualification = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const qualificationId = req.params.qualificationId as string;
      const adminId = (req as any).admin?._id?.toString();
      const qualification = await this.memberService.updateMemberAcademicQualification(
        memberId,
        qualificationId,
        req.body,
        req.file,
        adminId
      );
      res.json(ApiResponse.success(qualification, 'Academic qualification updated successfully'));
    } catch (error) {
      next(error);
    }
  };

  deleteMemberAcademicQualification = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const qualificationId = req.params.qualificationId as string;
      const deleted = await this.memberService.deleteMemberAcademicQualification(memberId, qualificationId);
      res.json(ApiResponse.success(deleted, 'Academic qualification deleted successfully'));
    } catch (error) {
      next(error);
    }
  };

  verifyMemberAcademicQualification = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const qualificationId = req.params.qualificationId as string;
      const { status, rejectionReason, comment } = req.body;
      const adminId = (req as any).admin?._id?.toString();

      const updated = await this.memberService.verifyMemberAcademicQualification(
        memberId,
        qualificationId,
        status,
        rejectionReason,
        adminId,
        comment
      );
      res.json(
        ApiResponse.success(updated, 'Academic qualification verification status updated successfully')
      );
    } catch (error) {
      next(error);
    }
  };

  // --- Member Skill Handlers ---
  getMemberSkills = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const items = await this.memberService.getMemberSkills(memberId);
      res.json(ApiResponse.success(items, 'Member skills retrieved successfully'));
    } catch (error) {
      next(error);
    }
  };

  getMemberSkillById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const skillId = req.params.skillId as string;
      const item = await this.memberService.getMemberSkillById(memberId, skillId);
      res.json(ApiResponse.success(item, 'Member skill retrieved successfully'));
    } catch (error) {
      next(error);
    }
  };

  addMemberSkill = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const adminId = (req as any).admin?._id?.toString();
      const skill = await this.memberService.addMemberSkill(
        memberId,
        req.body,
        req.file,
        adminId
      );
      res.status(201).json(ApiResponse.created(skill, 'Member skill added successfully'));
    } catch (error) {
      next(error);
    }
  };

  updateMemberSkill = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const skillId = req.params.skillId as string;
      const adminId = (req as any).admin?._id?.toString();
      const skill = await this.memberService.updateMemberSkill(
        memberId,
        skillId,
        req.body,
        req.file,
        adminId
      );
      res.json(ApiResponse.success(skill, 'Member skill updated successfully'));
    } catch (error) {
      next(error);
    }
  };

  deleteMemberSkill = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const skillId = req.params.skillId as string;
      const deleted = await this.memberService.deleteMemberSkill(memberId, skillId);
      res.json(ApiResponse.success(deleted, 'Member skill deleted successfully'));
    } catch (error) {
      next(error);
    }
  };

  uploadSkillCertificate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const skillId = req.params.skillId as string;
      if (!req.file) {
        throw ApiError.badRequest('Certificate file is required');
      }
      const adminId = (req as any).admin?._id?.toString();
      const updated = await this.memberService.uploadSkillCertificate(
        memberId,
        skillId,
        req.file,
        adminId
      );
      res.json(ApiResponse.success(updated, 'Skill certificate uploaded successfully'));
    } catch (error) {
      next(error);
    }
  };

  deleteSkillCertificate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const skillId = req.params.skillId as string;
      const updated = await this.memberService.deleteSkillCertificate(memberId, skillId);
      res.json(ApiResponse.success(updated, 'Skill certificate deleted successfully'));
    } catch (error) {
      next(error);
    }
  };

  verifyMemberSkill = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const skillId = req.params.skillId as string;
      const { status, rejectionReason, comment } = req.body;
      const adminId = (req as any).admin?._id?.toString();

      const updated = await this.memberService.verifyMemberSkill(
        memberId,
        skillId,
        status,
        rejectionReason,
        adminId,
        comment
      );
      res.json(
        ApiResponse.success(updated, 'Member skill verification status updated successfully')
      );
    } catch (error) {
      next(error);
    }
  };

  // --- Global Expert Desk Skill Handlers ---
  getAllSkills = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { memberId, specializationId, verificationStatus } = req.query as {
        memberId?: string;
        specializationId?: string;
        verificationStatus?: string;
      };
      const items = await this.memberService.getAllSkills({
        memberId,
        specializationId,
        verificationStatus,
      });
      res.json(ApiResponse.success(items, 'Member skills retrieved successfully'));
    } catch (error) {
      next(error);
    }
  };

  getSkillByIdGlobal = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      const item = await this.memberService.getSkillByIdGlobal(id);
      res.json(ApiResponse.success(item, 'Member skill retrieved successfully'));
    } catch (error) {
      next(error);
    }
  };

  verifySkillGlobal = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      const { status, rejectionReason, comment } = req.body;
      const adminId = (req as any).admin?._id?.toString();

      const updated = await this.memberService.verifySkillGlobal(
        id,
        status,
        rejectionReason,
        adminId,
        comment
      );
      res.json(
        ApiResponse.success(updated, 'Member skill verification status updated successfully')
      );
    } catch (error) {
      next(error);
    }
  };

  // --- Member Portal Login ---
  portalLogin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { memberCode, password, nationalCode } = req.body;
      // Accept nationalCode as password alias for backward compatibility
      const result = await this.memberService.portalLogin(
        memberCode,
        password || nationalCode
      );
      res.json(ApiResponse.success(result, 'ورود به پروفایل عضو با موفقیت انجام شد'));
    } catch (error) {
      next(error);
    }
  };

  // --- Member Portal Change Password ---
  changePassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.member?._id?.toString();
      if (!memberId) {
        throw ApiError.unauthorized('احراز هویت عضو الزامی است');
      }

      const { currentPassword, newPassword } = req.body;
      await this.memberService.changePassword(memberId, currentPassword, newPassword);
      res.json(ApiResponse.success(null, 'رمز عبور با موفقیت تغییر کرد'));
    } catch (error) {
      next(error);
    }
  };

  /** Admin sets a member portal password without the current password */
  setPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.admin) {
        throw ApiError.forbidden('فقط مدیر سامانه می‌تواند رمز عضو را تغییر دهد');
      }

      await this.memberService.setPassword(req.params.id as string, req.body?.newPassword);
      res.json(ApiResponse.success(null, 'رمز عبور عضو با موفقیت تغییر کرد'));
    } catch (error) {
      next(error);
    }
  };

  // --- Member Sub-Members Handlers ---
  getMemberSubMembers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const type = (req.query.type as string) || undefined;
      const result = await this.memberService.getMemberSubMembers(memberId, type);
      res.json(
        ApiResponse.success(result.items, 'اعضای زیرمجموعه با موفقیت دریافت شدند', {
          total: result.items.length,
          allowedTypes: result.allowedTypes,
          canAddEmployees: result.canAddEmployees,
        } as any)
      );
    } catch (error) {
      next(error);
    }
  };

  getMemberSubMemberById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const subMemberId = req.params.subMemberId as string;
      const item = await this.memberService.getMemberSubMemberById(memberId, subMemberId);
      res.json(ApiResponse.success(item, 'اطلاعات عضو زیرمجموعه دریافت شد'));
    } catch (error) {
      next(error);
    }
  };

  addMemberSubMember = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const created = await this.memberService.addMemberSubMember(memberId, req.body, req.file);
      res.status(201).json(ApiResponse.created(created, 'عضو زیرمجموعه با موفقیت ثبت شد'));
    } catch (error) {
      next(error);
    }
  };

  updateMemberSubMember = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const subMemberId = req.params.subMemberId as string;
      const updated = await this.memberService.updateMemberSubMember(
        memberId,
        subMemberId,
        req.body,
        req.file
      );
      res.json(ApiResponse.success(updated, 'اطلاعات عضو زیرمجموعه با موفقیت ویرایش شد'));
    } catch (error) {
      next(error);
    }
  };

  deleteMemberSubMember = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const subMemberId = req.params.subMemberId as string;
      const deleted = await this.memberService.deleteMemberSubMember(memberId, subMemberId);
      res.json(ApiResponse.success(deleted, 'عضو زیرمجموعه با موفقیت حذف شد'));
    } catch (error) {
      next(error);
    }
  };

  uploadSubMemberPhoto = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const subMemberId = req.params.subMemberId as string;
      if (!req.file) {
        throw ApiError.badRequest('فایل تصویر الزامی است');
      }
      const updated = await this.memberService.uploadSubMemberPhoto(
        memberId,
        subMemberId,
        req.file
      );
      res.json(ApiResponse.success(updated, 'تصویر پرسنلی زیرمجموعه با موفقیت بارگذاری شد'));
    } catch (error) {
      next(error);
    }
  };

  deleteSubMemberPhoto = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const subMemberId = req.params.subMemberId as string;
      const updated = await this.memberService.deleteSubMemberPhoto(memberId, subMemberId);
      res.json(ApiResponse.success(updated, 'تصویر پرسنلی زیرمجموعه حذف شد'));
    } catch (error) {
      next(error);
    }
  };

  getAllSubMembers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
      const search = (req.query.search as string) || undefined;
      const type = (req.query.type as string) || undefined;
      const memberId = (req.query.memberId as string) || undefined;

      const result = await this.memberService.getAllSubMembers({
        page,
        limit,
        search,
        type,
        memberId,
      });

      res.json(
        ApiResponse.success(result.items, 'لیست اعضای زیرمجموعه دریافت شد', {
          total: result.total,
          page: result.page,
          limit: result.limit,
          totalPages: result.totalPages,
        })
      );
    } catch (error) {
      next(error);
    }
  };

  lookupSubMemberByCode = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const code = (req.query.code as string) || (req.params.code as string) || '';
      const result = await this.memberService.lookupSubMemberByCode(code);
      res.json(ApiResponse.success(result, 'اطلاعات زیرمجموعه و عضو اصلی شناسایی شد'));
    } catch (error) {
      next(error);
    }
  };

  publicInquireSubMember = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const code =
        (req.query.subMemberCode as string) ||
        (req.query.code as string) ||
        (req.query.memberCode as string) ||
        '';
      const nationalCode = (req.query.nationalCode as string) || '';
      if (!nationalCode.trim()) {
        throw ApiError.badRequest('کد ملی برای استعلام الزامی است');
      }
      const result = await this.memberService.lookupSubMemberByCode(code, nationalCode);
      res.json(ApiResponse.success(result, 'استعلام عضو زیرمجموعه با موفقیت انجام شد'));
    } catch (error) {
      next(error);
    }
  };
}
