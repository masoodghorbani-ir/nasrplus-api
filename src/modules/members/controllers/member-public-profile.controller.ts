import { Request, Response, NextFunction } from 'express';
import { MemberPublicProfileService } from '../services/member-public-profile.service';
import { ApiResponse } from '../../../common/utils/api-response';
import { ApiError } from '../../../common/utils/api-error';

export class MemberPublicProfileController {
  private service: MemberPublicProfileService;

  constructor() {
    this.service = new MemberPublicProfileService();
  }

  // --- Public View (No Auth Required) ---
  getPublicProfileByIdentifier = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const identifier = req.params.identifier as string;
      const profile = await this.service.getPublicProfileByIdentifier(identifier);
      res.json(ApiResponse.success(profile, 'پروفایل عمومی عضو با موفقیت دریافت شد'));
    } catch (error) {
      next(error);
    }
  };

  // --- Member Sub-Resource Handlers (Member Portal & Admin) ---
  getMemberPublicProfile = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const profile = await this.service.getMemberPublicProfile(memberId);
      res.json(ApiResponse.success(profile, 'اطلاعات پروفایل عمومی با موفقیت دریافت شد'));
    } catch (error) {
      next(error);
    }
  };

  upsertMemberPublicProfile = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const isAdmin = Boolean(req.admin);
      const adminId = req.admin?._id?.toString();

      const profile = await this.service.upsertMemberPublicProfile(memberId, req.body, {
        isAdmin,
        adminId,
      });

      const message = isAdmin
        ? 'پروفایل عمومی عضو با موفقیت ذخیره شد'
        : 'پروفایل عمومی ثبت شد و جهت بررسی و تائید به کارتابل کارشناس ارسال گردید';

      res.json(ApiResponse.success(profile, message));
    } catch (error) {
      next(error);
    }
  };

  uploadBanner = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      if (!req.file) {
        throw ApiError.badRequest('فایل تصویر بنر الزامی است');
      }
      const isAdmin = Boolean(req.admin);
      const adminId = req.admin?._id?.toString();

      const profile = await this.service.uploadPublicProfileImage(
        memberId,
        'banner',
        req.file,
        { isAdmin, adminId }
      );
      res.json(ApiResponse.success(profile, 'تصویر بنر هدر با موفقیت بارگذاری شد'));
    } catch (error) {
      next(error);
    }
  };

  deleteBanner = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const isAdmin = Boolean(req.admin);
      const adminId = req.admin?._id?.toString();

      const profile = await this.service.deletePublicProfileImage(memberId, 'banner', {
        isAdmin,
        adminId,
      });
      res.json(ApiResponse.success(profile, 'تصویر بنر هدر با موفقیت حذف شد'));
    } catch (error) {
      next(error);
    }
  };

  uploadLogo = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      if (!req.file) {
        throw ApiError.badRequest('فایل تصویر لوگو الزامی است');
      }
      const isAdmin = Boolean(req.admin);
      const adminId = req.admin?._id?.toString();

      const profile = await this.service.uploadPublicProfileImage(memberId, 'logo', req.file, {
        isAdmin,
        adminId,
      });
      res.json(ApiResponse.success(profile, 'تصویر لوگو با موفقیت بارگذاری شد'));
    } catch (error) {
      next(error);
    }
  };

  deleteLogo = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const isAdmin = Boolean(req.admin);
      const adminId = req.admin?._id?.toString();

      const profile = await this.service.deletePublicProfileImage(memberId, 'logo', {
        isAdmin,
        adminId,
      });
      res.json(ApiResponse.success(profile, 'تصویر لوگو با موفقیت حذف شد'));
    } catch (error) {
      next(error);
    }
  };

  verifyMemberPublicProfile = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const { status, rejectionReason, comment } = req.body;
      const adminId = req.admin?._id?.toString();

      const updated = await this.service.verifyPublicProfile(
        memberId,
        true,
        status,
        rejectionReason,
        adminId,
        comment
      );
      res.json(ApiResponse.success(updated, 'وضعیت بررسی پروفایل عمومی با موفقیت ثبت شد'));
    } catch (error) {
      next(error);
    }
  };

  deleteMemberPublicProfile = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const memberId = req.params.id as string;
      const deleted = await this.service.deleteMemberPublicProfile(memberId);
      res.json(ApiResponse.success(deleted, 'پروفایل عمومی عضو با موفقیت حذف شد'));
    } catch (error) {
      next(error);
    }
  };

  // --- Admin Global Kartabl Handlers ---
  getAllPublicProfiles = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { verificationStatus, isActive, memberId } = req.query as {
        verificationStatus?: string;
        isActive?: string;
        memberId?: string;
      };
      const items = await this.service.getAllPublicProfiles({
        verificationStatus,
        isActive,
        memberId,
      });
      res.json(ApiResponse.success(items, 'لیست پروفایل‌های عمومی با موفقیت دریافت شد'));
    } catch (error) {
      next(error);
    }
  };

  getPublicProfileByIdGlobal = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const id = req.params.id as string;
      const item = await this.service.getPublicProfileByIdGlobal(id);
      res.json(ApiResponse.success(item, 'اطلاعات پروفایل عمومی با موفقیت دریافت شد'));
    } catch (error) {
      next(error);
    }
  };

  updatePublicProfileGlobal = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const id = req.params.id as string;
      const adminId = req.admin?._id?.toString();
      const updated = await this.service.updatePublicProfileGlobal(id, req.body, adminId);
      res.json(ApiResponse.success(updated, 'پروفایل عمومی با موفقیت بروزرسانی شد'));
    } catch (error) {
      next(error);
    }
  };

  verifyPublicProfileGlobal = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const id = req.params.id as string;
      const { status, rejectionReason, comment } = req.body;
      const adminId = req.admin?._id?.toString();

      const updated = await this.service.verifyPublicProfile(
        id,
        false,
        status,
        rejectionReason,
        adminId,
        comment
      );
      res.json(ApiResponse.success(updated, 'وضعیت بررسی پروفایل عمومی با موفقیت ثبت شد'));
    } catch (error) {
      next(error);
    }
  };

  deletePublicProfileGlobal = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const id = req.params.id as string;
      const deleted = await this.service.deletePublicProfileGlobal(id);
      res.json(ApiResponse.success(deleted, 'پروفایل عمومی با موفقیت حذف شد'));
    } catch (error) {
      next(error);
    }
  };
}
